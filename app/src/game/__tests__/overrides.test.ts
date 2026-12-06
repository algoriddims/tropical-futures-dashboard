import { beforeEach, describe, expect, it } from 'vitest';
import type { MemoryStorage } from './memoryStorage';
import { installStorage } from './memoryStorage';
import {
  applyManual, extractManual, applyShelfEdits, discardShelfEdit, exportBackup, loadImported, loadManual, loadPreviousSync,
  persistImported, rebaseShelfEdit, recordShelfEdit, saveManual, shelfKey,
} from '../overrides';
import type { ShelfEdit } from '../overrides';
import { fixtureData } from '../fixtures';
import type { ParkData } from '../types';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// TROPA (channel index 1), product p2: sync says allocated 30, sold 18.
const CH = 'TROPA';
const P = 'p2';
const withSold = (sold: number): ParkData => {
  const d = clone(fixtureData);
  d.channels[1].stock[1].sold = sold;
  return d;
};
const soldOf = (d: ParkData) => d.channels[1].stock[1].sold;

let store: MemoryStorage;
beforeEach(() => { store = installStorage(); });

describe('shelf edits (contract case 8, adapted to shelf counts)', () => {
  const at = new Date('2026-10-13T10:00:00Z');

  it('records the sync value it replaced and when', () => {
    const edits = recordShelfEdit([], withSold(18), { channel: CH, productId: P, field: 'sold', value: 20 }, at);
    expect(edits).toEqual([{ channel: CH, productId: P, field: 'sold', value: 20, base: 18, editedAt: at.toISOString() }]);
  });

  it('survives a reload', () => {
    const edits = recordShelfEdit([], withSold(18), { channel: CH, productId: P, field: 'sold', value: 20 }, at);
    saveManual({ shelfEdits: edits });
    const reloaded = loadManual().shelfEdits ?? [];
    expect(soldOf(applyShelfEdits(withSold(18), reloaded).data)).toBe(20);
  });

  it('an import with the old sync value does not overwrite the correction', () => {
    const edits = recordShelfEdit([], withSold(18), { channel: CH, productId: P, field: 'sold', value: 20 }, at);
    const r = applyShelfEdits(withSold(18), edits);
    expect(soldOf(r.data)).toBe(20);
    expect(r.status[0].state).toBe('applied');
  });

  it('an import that moved the value exposes a conflict and still shows the correction', () => {
    const edits = recordShelfEdit([], withSold(18), { channel: CH, productId: P, field: 'sold', value: 20 }, at);
    const r = applyShelfEdits(withSold(22), edits);
    expect(soldOf(r.data)).toBe(20);
    expect(r.status[0]).toMatchObject({ state: 'conflict', syncValue: 22 });
  });

  it('replaying the same correction changes nothing', () => {
    const edits = recordShelfEdit([], withSold(18), { channel: CH, productId: P, field: 'sold', value: 20 }, at);
    const again = recordShelfEdit(edits, withSold(18), { channel: CH, productId: P, field: 'sold', value: 20 }, new Date('2026-10-14T00:00:00Z'));
    expect(again).toBe(edits);
  });

  it('setting a cell back to the sync value retires the edit', () => {
    const edits = recordShelfEdit([], withSold(18), { channel: CH, productId: P, field: 'sold', value: 20 }, at);
    expect(recordShelfEdit(edits, withSold(18), { channel: CH, productId: P, field: 'sold', value: 18 }, at)).toEqual([]);
  });

  it('resolving: USE SYNC drops the edit; KEEP MINE re-bases it so the conflict clears', () => {
    const edits = recordShelfEdit([], withSold(18), { channel: CH, productId: P, field: 'sold', value: 20 }, at);
    const key = shelfKey(edits[0]);
    expect(soldOf(applyShelfEdits(withSold(22), discardShelfEdit(edits, key)).data)).toBe(22);
    const kept = rebaseShelfEdit(edits, withSold(22), key);
    const r = applyShelfEdits(withSold(22), kept);
    expect(soldOf(r.data)).toBe(20);
    expect(r.status[0].state).toBe('applied');
  });

  it('an edit whose row vanished from the sync is reported, not applied', () => {
    const edits: ShelfEdit[] = [{ channel: 'GONE', productId: P, field: 'sold', value: 3, base: 1, editedAt: at.toISOString() }];
    const r = applyShelfEdits(withSold(18), edits);
    expect(r.status[0].state).toBe('orphaned');
    expect(r.data.channels).toEqual(withSold(18).channels);
  });
});

describe('imported snapshot storage', () => {
  it('a stored snapshot that fails validation is reported, not rendered, and stays exportable', () => {
    const bad = clone(fixtureData) as unknown as { products: Record<string, unknown>[] };
    delete bad.products[0].price;
    store.setItem('tfi-data-v1', JSON.stringify({ savedAt: '2026-10-01T00:00:00Z', payload: bad }));
    const loaded = loadImported();
    expect(loaded?.status).toBe('invalid');
    const backup = JSON.parse(exportBackup(new Date('2026-10-13T00:00:00Z')));
    expect(backup.imported.payload.products[0].name).toBe(fixtureData.products[0].name);
  });

  it('a failed write leaves the previous snapshot in place and reports failure', () => {
    persistImported(clone(fixtureData), new Date('2026-10-01T00:00:00Z'));
    store.failWrites = true;
    const next = clone(fixtureData);
    next.bankBalance = 1;
    expect(persistImported(next)).toBeNull();
    store.failWrites = false;
    const loaded = loadImported();
    expect(loaded?.status === 'ok' && loaded.payload.bankBalance).toBe(fixtureData.bankBalance);
  });

  it('archives the previous valid snapshot for the delta briefing', () => {
    persistImported(clone(fixtureData), new Date('2026-10-01T00:00:00Z'));
    const next = clone(fixtureData);
    next.bankBalance = 1;
    persistImported(next, new Date('2026-10-02T00:00:00Z'));
    expect(loadPreviousSync()?.bankBalance).toBe(fixtureData.bankBalance);
  });
});

describe('manual records sync with the server', () => {
  it('reconciles local and server copies without losing edits', async () => {
    const { reconcileManual } = await import('../overrides');
    const local = { monthlySalesGoal: 2000 };
    expect(reconcileManual({}, { revision: null, dirty: false }, null)).toBe('none');
    expect(reconcileManual(local, { revision: null, dirty: true }, null)).toBe('push-local');      // first sync / migration
    expect(reconcileManual(local, { revision: 3, dirty: true }, { revision: 3 })).toBe('push-local'); // edits on the latest revision
    expect(reconcileManual(local, { revision: 2, dirty: true }, { revision: 3 })).toBe('conflict');   // another device saved first
    expect(reconcileManual(local, { revision: 2, dirty: false }, { revision: 3 })).toBe('adopt-server');
    expect(reconcileManual(local, { revision: 3, dirty: false }, { revision: 3 })).toBe('none');
  });

  it('a browser with entries but no sync marker treats them as unsaved', async () => {
    const { loadManualSync, saveManual } = await import('../overrides');
    localStorage.clear();
    expect(loadManualSync()).toEqual({ revision: null, dirty: false });
    saveManual({ monthlySalesGoal: 2000 });
    expect(loadManualSync()).toEqual({ revision: null, dirty: true });
  });
});

describe('owner decisions about synced records', () => {
  const decisions = {
    depositTags: { 'dep-1': 'STOCKIST' as const },
    vendorMarks: { 'Some Tool': 'CUT' as const },
    incomingStock: [{ id: 'in-1', productId: 'P1', variantId: null, units: 40, expectedDate: '2026-11-20' }],
    leadTimeWeeks: 8,
    timelessProducts: ['P1'],
    personalCosts: [{ id: 'pc-1', month: '2026-11', kind: 'LABOR' as const, amount: 800, note: 'Assistant' }],
    expectedReceipts: [{ id: 'rc-1', from: 'A stockist', what: 'Consignment payout', amount: 650, expected: '2027-01-04', received: false }],
    stockElsewhere: [{ id: 'hs-1', location: 'A stockist', kind: 'CONSIGNMENT' as const, status: 'COUNTED' as const, countedOn: '2026-11-14', lines: [{ productId: 'P1', name: 'Cap', units: 7, unitCost: 10 }] }],
  };

  it('are applied from the manual store and round-trip through extractManual', () => {
    const d = applyManual(clone(fixtureData), decisions);
    expect(d.depositTags).toEqual(decisions.depositTags);
    expect(d.leadTimeWeeks).toBe(8);
    expect(extractManual(d)).toMatchObject(decisions);
  });

  it('cannot be set by an import: a snapshot carrying them is ignored', () => {
    const imported = { ...clone(fixtureData), ...decisions } as ParkData;
    const d = applyManual(imported, {});
    expect(d.depositTags).toEqual({});
    expect(d.vendorMarks).toEqual({});
    expect(d.incomingStock).toEqual([]);
    expect(d.leadTimeWeeks).toBeNull();
    expect(d.timelessProducts).toEqual([]);
    expect(d.personalCosts).toEqual([]);
    expect(d.expectedReceipts).toEqual([]);
    expect(d.stockElsewhere).toEqual([]);
  });

  it('drops malformed personal costs and receipts instead of guessing', () => {
    const d = applyManual(clone(fixtureData), {
      personalCosts: [{ id: 'a', month: '2026-11', kind: 'LABOR', amount: 800 }, { id: 'b', month: 'Nov', kind: 'LABOR', amount: 800 }, { id: 'c', month: '2026-11', kind: 'LABOR', amount: -5 }] as never,
      expectedReceipts: [{ id: 'r', from: 'X', what: 'Y', amount: 10, expected: null, received: false }, { id: 's', from: 'X', what: 'Y', amount: 10, expected: '4 Jan', received: false }] as never,
    });
    expect(d.personalCosts!.map((x) => x.id)).toEqual(['a']);
    expect(d.expectedReceipts!.map((x) => x.id)).toEqual(['r']);
  });

  it('drops malformed stock-outside-Shopify entries', () => {
    const ok = { id: 'a', location: 'Stockist', kind: 'CONSIGNMENT', status: 'ESTIMATE', countedOn: null, lines: [{ productId: null, name: 'Sweater', units: 2, unitCost: null }] };
    const d = applyManual(clone(fixtureData), {
      stockElsewhere: [ok, { ...ok, id: 'b', status: 'MAYBE' }, { ...ok, id: 'c', lines: [{ productId: null, name: 'Cap', units: 1.5, unitCost: null }] },
        { ...ok, id: 'd', countedOn: '14 Nov' }, { ...ok, id: 'e', location: ' ' }] as never,
    });
    expect(d.stockElsewhere!.map((x) => x.id)).toEqual(['a']);
  });

  it('keeps only product ids in the Timeless list', () => {
    const d = applyManual(clone(fixtureData), { timelessProducts: ['P1', 'P1', 7 as unknown as string, 'P2'] });
    expect(d.timelessProducts).toEqual(['P1', 'P2']);
  });
});
