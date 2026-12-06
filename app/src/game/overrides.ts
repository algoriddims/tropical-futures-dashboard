// ── Field ownership ───────────────────────────────────────────────────────
// Who owns each part of ParkData:
//
//   MANUAL (terminal)  bankBalance, costs, growthTargetPct, wholesalePct,
//                      nextDrop, annualBudget, monthlySalesGoal, depositTags,
//                      vendorMarks, incomingStock, leadTimeWeeks,
//                      productionRuns, timelessProducts, personalCosts,
//                      expectedReceipts, stockElsewhere — entered by hand, saved on the server
//                      (browser storage is a cache), re-applied over every
//                      import. The last eight come only from the manual store:
//                      an import can't set them.
//   SYNC (import)      everything else — products, pipeline, channels, orders,
//                      campaigns, days, quests, rates, meta. Replaced whole by
//                      each valid import.
//   SYNC + OVERRIDE    stockist/pop-up shelf counts (allocated, sold). The
//                      sync owns them, but a hand correction is recorded as a
//                      ShelfEdit with the sync value it replaced. A later
//                      import never silently overwrites an edit: if the sync
//                      value moved, the edit is flagged as a conflict for the
//                      user to resolve.

import type { CostItem, DepositTag, ExpectedReceipt, HeldStock, ParkData, PersonalCost, VendorMark } from './types';
import type { IncomingStock } from '../analytics/types';
import type { ProductionRun } from './production';
import { storedRuns } from './production';
import { syncedCash } from './engine';
import { validateParkData } from './validate';

export const FIELD_OWNERSHIP = {
  manual: ['bankBalance', 'costs', 'growthTargetPct', 'wholesalePct', 'nextDrop', 'annualBudget', 'monthlySalesGoal', 'depositTags', 'vendorMarks', 'incomingStock', 'leadTimeWeeks', 'productionRuns', 'timelessProducts', 'personalCosts', 'expectedReceipts', 'stockElsewhere'],
  syncWithOverride: ['channels[].stock[].allocated', 'channels[].stock[].sold'],
} as const;

export type ShelfField = 'allocated' | 'sold';

export interface ShelfEdit {
  channel: string;
  productId: string;
  field: ShelfField;
  value: number;
  /** The sync's value when the edit was made (null if the row had no sync value). */
  base: number | null;
  editedAt: string; // ISO
}

export interface ManualSlices {
  /** Hand-entered cash; only used when no bank accounts are synced. */
  bankBalance: number | null;
  costs: CostItem[];
  /** planning inputs — strategy is yours, not the sync's */
  growthTargetPct: number;
  wholesalePct: number;
  nextDrop: { name: string; date: string } | null;
  annualBudget: number;
  monthlySalesGoal: number;
  /** What each non-payout bank deposit is, keyed by deposit id. */
  depositTags: Record<string, DepositTag>;
  /** Keep/cut decision per recurring vendor. */
  vendorMarks: Record<string, VendorMark>;
  /** Stock on the way and the reorder lead time (weeks; null = not set). */
  incomingStock: IncomingStock[];
  leadTimeWeeks: number | null;
  productionRuns: ProductionRun[];
  /** Product ids marked Timeless: they never age into the sample-sale band. */
  timelessProducts: string[];
  personalCosts: PersonalCost[];
  expectedReceipts: ExpectedReceipt[];
  /** Stock owned but outside Shopify: stockist shelves, untracked storerooms. */
  stockElsewhere: HeldStock[];
  shelfEdits: ShelfEdit[];
}

const KEY = 'tfi-manual-v1';

const KINDS = ['PRODUCTION', 'LABOR', 'SHIPPING', 'OTHER'];
const money = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0;
const str = (s: unknown, max = 200) => typeof s === 'string' && s.length <= max;
export function validPersonalCost(x: unknown): x is PersonalCost {
  const c = x as PersonalCost;
  return !!c && str(c.id, 60) && typeof c.month === 'string' && /^\d{4}-\d{2}$/.test(c.month) && KINDS.includes(c.kind) && money(c.amount) && (c.note === undefined || str(c.note));
}
const ymd = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export function validHeld(x: unknown): x is HeldStock {
  const h = x as HeldStock;
  return !!h && str(h.id, 60) && str(h.location, 120) && h.location.trim() !== '' && ['CONSIGNMENT', 'OWN'].includes(h.kind)
    && ['COUNTED', 'ESTIMATE', 'NO_COUNT'].includes(h.status) && (h.countedOn === null || ymd(h.countedOn))
    && (h.note === undefined || str(h.note, 600)) && Array.isArray(h.lines) && h.lines.length <= 300
    && h.lines.every((l) => !!l && (l.productId === null || str(l.productId, 120)) && str(l.name) && l.name.trim() !== ''
      && Number.isInteger(l.units) && l.units >= 0 && l.units <= 100000 && (l.unitCost === null || (typeof l.unitCost === 'number' && Number.isFinite(l.unitCost) && l.unitCost >= 0)));
}
export function validReceipt(x: unknown): x is ExpectedReceipt {
  const r = x as ExpectedReceipt;
  return !!r && str(r.id, 60) && str(r.from, 120) && str(r.what) && money(r.amount) && typeof r.received === 'boolean'
    && (r.expected === null || (typeof r.expected === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.expected))) && (r.note === undefined || str(r.note));
}

export function loadManual(): Partial<ManualSlices> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<ManualSlices>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function applyManual(base: ParkData, m: Partial<ManualSlices>): ParkData {
  return {
    ...base,
    // Synced bank accounts own the balance when present; manual entry is the fallback.
    bankBalance: syncedCash(base) ?? m.bankBalance ?? base.bankBalance ?? null,
    costs: m.costs ?? base.costs,
    growthTargetPct: m.growthTargetPct ?? base.growthTargetPct ?? 25,
    wholesalePct: m.wholesalePct ?? base.wholesalePct ?? 0.6,
    nextDrop: m.nextDrop !== undefined ? m.nextDrop : base.nextDrop ?? null,
    annualBudget: m.annualBudget ?? base.annualBudget ?? 0,
    monthlySalesGoal: m.monthlySalesGoal ?? base.monthlySalesGoal ?? 0,
    // owner decisions about synced records: never taken from an import
    depositTags: m.depositTags ?? {},
    vendorMarks: m.vendorMarks ?? {},
    incomingStock: m.incomingStock ?? [],
    leadTimeWeeks: m.leadTimeWeeks ?? null,
    // malformed runs (an old or hand-edited store) are left out rather than half-rendered
    productionRuns: storedRuns(m.productionRuns).runs,
    timelessProducts: Array.isArray(m.timelessProducts) ? [...new Set(m.timelessProducts.filter((x): x is string => typeof x === 'string'))] : [],
    // malformed entries (an old or hand-edited store) are left out rather than guessed at
    personalCosts: Array.isArray(m.personalCosts) ? m.personalCosts.filter(validPersonalCost) : [],
    expectedReceipts: Array.isArray(m.expectedReceipts) ? m.expectedReceipts.filter(validReceipt) : [],
    stockElsewhere: Array.isArray(m.stockElsewhere) ? m.stockElsewhere.filter(validHeld) : [],
  };
}

/**
 * The manual scalar slices of a ParkData (shelf edits live separately).
 * While bank accounts are synced, d.bankBalance is the bank's figure, not a
 * hand entry — it's left out so it can't be saved as one and resurface,
 * stale and undated, under a later sync without the bank.
 */
export function extractManual(d: ParkData): Partial<Omit<ManualSlices, 'shelfEdits'>> {
  return {
    ...(syncedCash(d) === null ? { bankBalance: d.bankBalance } : {}),
    costs: d.costs,
    growthTargetPct: d.growthTargetPct,
    wholesalePct: d.wholesalePct,
    nextDrop: d.nextDrop,
    annualBudget: d.annualBudget,
    monthlySalesGoal: d.monthlySalesGoal ?? 0,
    depositTags: d.depositTags ?? {},
    vendorMarks: d.vendorMarks ?? {},
    incomingStock: d.incomingStock ?? [],
    leadTimeWeeks: d.leadTimeWeeks ?? null,
    productionRuns: d.productionRuns ?? [],
    timelessProducts: d.timelessProducts ?? [],
    personalCosts: d.personalCosts ?? [],
    expectedReceipts: d.expectedReceipts ?? [],
    stockElsewhere: d.stockElsewhere ?? [],
  };
}

/** Returns false when storage is full/unavailable (the session still works, nothing persists). */
export function saveManual(m: Partial<ManualSlices>): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
    return true;
  } catch {
    return false;
  }
}

// ── Shelf edits ───────────────────────────────────────────────────────────

export type ShelfEditState = 'applied' | 'matches-sync' | 'conflict' | 'orphaned';

export interface ShelfEditStatus {
  edit: ShelfEdit;
  state: ShelfEditState;
  /** Current sync value for the cell (null when the row is gone from the sync). */
  syncValue: number | null;
}

export function shelfKey(e: Pick<ShelfEdit, 'channel' | 'productId' | 'field'>): string {
  return `${e.channel}\u0000${e.productId}\u0000${e.field}`;
}

function syncValueOf(base: ParkData, e: Pick<ShelfEdit, 'channel' | 'productId' | 'field'>): number | null {
  const row = base.channels.find((c) => c.name === e.channel)?.stock.find((s) => s.productId === e.productId);
  return row ? row[e.field] : null;
}

/**
 * Record a hand correction. One active edit per cell: re-editing a cell
 * replaces its edit. Re-applying the same value is a no-op (returns the same
 * array), so replaying an edit changes nothing.
 */
export function recordShelfEdit(
  edits: ShelfEdit[],
  syncBase: ParkData,
  e: Omit<ShelfEdit, 'base' | 'editedAt'>,
  now: Date = new Date(),
): ShelfEdit[] {
  const key = shelfKey(e);
  const existing = edits.find((x) => shelfKey(x) === key);
  if (existing && existing.value === e.value) return edits;
  const base = syncValueOf(syncBase, e);
  const rest = edits.filter((x) => shelfKey(x) !== key);
  // Setting a cell back to exactly what the sync says retires the edit.
  if (base === e.value) return rest;
  return [...rest, { ...e, base, editedAt: now.toISOString() }];
}

/** Drop an edit — the sync's value wins. */
export function discardShelfEdit(edits: ShelfEdit[], key: string): ShelfEdit[] {
  return edits.filter((x) => shelfKey(x) !== key);
}

/** Keep the edit and accept that the sync moved: re-base it on the current sync value. */
export function rebaseShelfEdit(edits: ShelfEdit[], syncBase: ParkData, key: string): ShelfEdit[] {
  return edits.map((x) => (shelfKey(x) === key ? { ...x, base: syncValueOf(syncBase, x) } : x));
}

/**
 * Overlay shelf edits on sync data. An edit whose base no longer matches the
 * sync is still applied (the manual count is never silently lost) but is
 * reported as a conflict so the user can choose.
 */
export function applyShelfEdits(base: ParkData, edits: ShelfEdit[]): { data: ParkData; status: ShelfEditStatus[] } {
  const status: ShelfEditStatus[] = [];
  const byChannel = new Map<string, ShelfEdit[]>();
  for (const e of edits) {
    const syncValue = syncValueOf(base, e);
    if (syncValue === null) {
      status.push({ edit: e, state: 'orphaned', syncValue });
      continue;
    }
    const state: ShelfEditState =
      syncValue === e.value ? 'matches-sync' : syncValue === e.base ? 'applied' : 'conflict';
    status.push({ edit: e, state, syncValue });
    byChannel.set(e.channel, [...(byChannel.get(e.channel) ?? []), e]);
  }
  if (byChannel.size === 0) return { data: base, status };
  return {
    data: {
      ...base,
      channels: base.channels.map((c) => {
        const ce = byChannel.get(c.name);
        if (!ce) return c;
        return {
          ...c,
          stock: c.stock.map((s) => {
            const mine = ce.filter((e) => e.productId === s.productId);
            return mine.length ? mine.reduce((row, e) => ({ ...row, [e.field]: e.value }), s) : s;
          }),
        };
      }),
    },
    status,
  };
}

// ── Imported sync data ────────────────────────────────────────────────────
// A full ParkData snapshot produced externally (e.g. the Claude Code sync
// writing park-data.json) and pasted into the terminal's IMPORT modal.
// Stored whole; manual slices are re-applied on top. Each import also
// archives the previous snapshot so the terminal can brief you on what
// changed since the last sync.

const DATA_KEY = 'tfi-data-v1';
const PREV_KEY = 'tfi-data-prev-v1';

interface StoredSync {
  savedAt: string; // ISO timestamp of the import
  payload: ParkData;
}

export type LoadedSync =
  | { status: 'ok'; savedAt: string; payload: ParkData }
  | { status: 'invalid'; errors: string[] };

function readSync(key: string): LoadedSync | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: 'invalid', errors: ['stored snapshot is not valid JSON'] };
  }
  // current shape: wrapper with savedAt; legacy shape: bare ParkData
  const wrapped = parsed && typeof parsed === 'object' && 'payload' in parsed;
  const payload = wrapped ? (parsed as { payload: unknown }).payload : parsed;
  const savedAt = wrapped ? String((parsed as { savedAt?: unknown }).savedAt ?? '') : '';
  const v = validateParkData(payload);
  return v.ok ? { status: 'ok', savedAt, payload: v.data } : { status: 'invalid', errors: v.errors };
}

/** The stored snapshot, or why it can't be used. Invalid snapshots are left in storage for export. */
export function loadImported(): LoadedSync | null {
  return readSync(DATA_KEY);
}

export function loadPreviousSync(): ParkData | null {
  const prev = readSync(PREV_KEY);
  return prev?.status === 'ok' ? prev.payload : null;
}

/**
 * Store a validated snapshot. Returns the import timestamp, or null when
 * storage failed — in which case the previous snapshot is left untouched.
 */
export function persistImported(d: ParkData, now: Date = new Date()): string | null {
  try {
    const existingRaw = localStorage.getItem(DATA_KEY);
    const existing = readSync(DATA_KEY);
    const savedAt = now.toISOString();
    localStorage.setItem(DATA_KEY, JSON.stringify({ savedAt, payload: d } satisfies StoredSync));
    // Archive only a snapshot that was itself valid; an invalid one stays
    // recoverable via export until this point, then is replaced.
    if (existing?.status === 'ok' && existingRaw) {
      try {
        localStorage.setItem(PREV_KEY, existingRaw);
      } catch {
        // the delta briefing is a convenience; the new snapshot is saved
      }
    }
    return savedAt;
  } catch {
    return null;
  }
}

export function clearImported(): void {
  try {
    localStorage.removeItem(DATA_KEY);
    localStorage.removeItem(PREV_KEY);
  } catch {
    // non-fatal
  }
}

/**
 * Everything this browser holds, exactly as stored (including a snapshot
 * that fails validation), so it can be saved before clearing or re-importing.
 */
export function exportBackup(now: Date = new Date()): string {
  const get = (k: string): unknown => {
    try {
      const raw = localStorage.getItem(k);
      if (raw === null) return null;
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    } catch {
      return null;
    }
  };
  return JSON.stringify(
    {
      exportedAt: now.toISOString(), imported: get(DATA_KEY), previous: get(PREV_KEY), manual: get(KEY),
      // entries that lost to a newer save from another device
      conflicts: (() => {
        try { return Object.keys(localStorage).filter((k) => k.startsWith('tfi-manual-conflict-')).map((k) => ({ key: k, manual: get(k) })); } catch { return []; }
      })(),
    },
    null,
    2,
  );
}

// ── Server sync of manual records ─────────────────────────────────────────

const SYNC_KEY = 'tfi-manual-sync-v1';

/** Which server revision this browser's manual records are based on, and whether it has unsaved edits. */
export interface ManualSyncMeta { revision: number | null; dirty: boolean }

export function loadManualSync(): ManualSyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    const p = raw ? JSON.parse(raw) : null;
    if (p && typeof p === 'object' && typeof p.dirty === 'boolean' && (p.revision === null || Number.isInteger(p.revision))) return p;
  } catch { /* fall through */ }
  // Never synced: entries typed before server sync existed count as unsaved,
  // so they're uploaded (or stashed on a clash) instead of silently replaced.
  return { revision: null, dirty: Object.keys(loadManual()).length > 0 };
}

export function saveManualSync(m: ManualSyncMeta): void {
  try { localStorage.setItem(SYNC_KEY, JSON.stringify(m)); } catch { /* storage blocked: sync state only for this session */ }
}

/** Keep a copy of local edits that lost to another device's newer save. */
export function stashManual(m: Partial<ManualSlices>): void {
  try { localStorage.setItem(`tfi-manual-conflict-${Date.now()}`, JSON.stringify(m)); } catch { /* best effort */ }
}

export type ManualDecision = 'adopt-server' | 'push-local' | 'conflict' | 'none';

/**
 * Reconcile this browser's manual records with the server's on load.
 *  - nothing on the server: push local entries if there are any (first sync / migration)
 *  - unsaved local edits based on the server's current revision: push them
 *  - unsaved local edits based on an older revision: conflict — server wins, local is stashed
 *  - otherwise: adopt the server's records
 */
export function reconcileManual(local: Partial<ManualSlices>, meta: ManualSyncMeta, server: { revision: number } | null): ManualDecision {
  const hasLocal = Object.keys(local).length > 0;
  if (!server) return hasLocal ? 'push-local' : 'none';
  if (meta.dirty) return meta.revision === server.revision ? 'push-local' : 'conflict';
  return meta.revision === server.revision ? 'none' : 'adopt-server';
}
