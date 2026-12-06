// Stock the business owns outside Shopify: stockist shelves (consignment) and
// storerooms Shopify doesn't track. Owner counts, saved with the other manual
// entries; an import never changes them. Goods in production or in transit are
// production runs, not this; wholesale stock (sold to the shop) isn't ours.
import { useState } from 'react';
import { useTerminal } from '@/terminal/useTerminal';
import type { HeldKind, HeldLine, HeldStatus, HeldStock } from '@/game/types';
import { InlineNumber } from '@/components/InlineEdit';
import { money, plural } from '@/game/format';
import type { AnalyticsView } from '../analytics/useAnalytics';
import { KIND_LABEL, STATUS_LABEL, heldStatusText } from './held';

const field = 'bg-[var(--crt-dark)] border border-[var(--crt-line)] px-1.5 py-1 text-[0.8rem] min-w-0 w-full';
const btn = 'tap border border-[var(--crt-line)] px-2 py-0.5 font-display text-xs';

export function StockElsewhereEditor({ v }: { v: AnalyticsView }) {
  const { data, updateData } = useTerminal();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<HeldKind>('CONSIGNMENT');
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;
  const list = data.stockElsewhere ?? [];
  const patch = (id: string, f: (h: HeldStock) => HeldStock) => updateData((d) => ({ ...d, stockElsewhere: (d.stockElsewhere ?? []).map((h) => (h.id === id ? f(h) : h)) }));
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const loc = name.trim().slice(0, 120);
    if (!loc) return setError('NAME THE LOCATION.');
    if (list.some((h) => h.location.toLowerCase() === loc.toLowerCase())) return setError('THAT LOCATION IS ALREADY LISTED.');
    updateData((d) => ({ ...d, stockElsewhere: [...(d.stockElsewhere ?? []), { id: `hs-${Date.now()}`, location: loc, kind, status: 'NO_COUNT', countedOn: null, lines: [] }] }));
    setName(''); setError(null);
  };
  const units = list.filter((h) => h.status !== 'NO_COUNT').reduce((n, h) => n + h.lines.reduce((m, l) => m + l.units, 0), 0);
  const uncounted = list.filter((h) => h.status === 'NO_COUNT').length;
  return (
    <section className="window" aria-labelledby="se-h">
      <div className="window-head">
        <h2 id="se-h" className="wh-title">STOCK OUTSIDE SHOPIFY</h2>
        <span className="wh-note">{plural(list.length, 'LOCATION')} · {plural(units, 'UNIT')} COUNTED{uncounted ? ` · ${uncounted} NOT COUNTED` : ''}</span>
      </div>
      <div className="window-body space-y-3">
        <p className="stat-sub">
          STOCK YOU OWN THAT SHOPIFY DOESN'T COUNT: STOCKIST SHELVES (CONSIGNMENT) AND STOREROOMS SHOPIFY DOESN'T TRACK. IT SHOWS IN STOCK AT COST, STOCK BY AGE AND WHERE THE MONEY SITS — NOT IN RUN-OUT DATES, BECAUSE THE WEBSTORE CAN'T SELL IT.
          GOODS IN PRODUCTION OR IN TRANSIT BELONG ON THE PRODUCTION PAGE; WHOLESALE STOCK IS THE SHOP'S, NOT YOURS. A LOCATION WITH NO COUNT IS LEFT OUT OF THE TOTALS AND SHOWN AS UNKNOWN.
        </p>
        {list.length === 0 && <p className="stat-sub">NOTHING RECORDED.</p>}
        {list.map((h) => <Location key={h.id} h={h} v={v} patch={(f) => patch(h.id, f)}
          remove={() => updateData((d) => ({ ...d, stockElsewhere: (d.stockElsewhere ?? []).filter((x) => x.id !== h.id) }))} />)}
        <form onSubmit={add} className="grid grid-cols-1 gap-2 border-t border-[var(--crt-line)] pt-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_auto] sm:items-end" aria-label="Add a location">
          <label className="min-w-0"><span className="stat-label block">New location</span><input className={field} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
          <label className="min-w-0"><span className="stat-label block">Kind</span>
            <select className={field} value={kind} onChange={(e) => setKind(e.target.value as HeldKind)}>
              {(Object.keys(KIND_LABEL) as HeldKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </label>
          <button type="submit" className={`${btn} px-3 py-1 text-sm`}>ADD LOCATION</button>
        </form>
        {error && <p role="alert" className="text-[0.8rem] tier-red">▲ {error}</p>}
      </div>
    </section>
  );
}

function Location({ h, v, patch, remove }: { h: HeldStock; v: AnalyticsView; patch: (f: (h: HeldStock) => HeldStock) => void; remove: () => void }) {
  const products = v.products.filter((p) => p.inCatalog).sort((a, b) => a.title.localeCompare(b.title));
  const titleOf = new Map(v.products.map((p) => [p.productId, p.title]));
  // Shopify's unit cost (dollars) stands in when the line has none — the same rule as the stock figures
  const shopifyCost = new Map(v.products.map((p) => {
    const xs = p.variants.map((x) => x.variant.unitCost).filter((c): c is number => c !== null);
    return [p.productId, xs.length ? Math.max(...xs) / 100 : null];
  }));
  const unitOf = (l: HeldLine) => l.unitCost ?? (l.productId ? shopifyCost.get(l.productId) ?? null : null);
  const [productId, setProductId] = useState('');
  const [other, setOther] = useState('');
  const [count, setCount] = useState('');
  const [cost, setCost] = useState('');
  const [error, setError] = useState<string | null>(null);
  const setLine = (i: number, p: Partial<HeldLine>) => patch((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) }));
  const total = h.lines.reduce((n, l) => n + l.units, 0);
  const value = h.lines.reduce((n, l) => n + (unitOf(l) ?? 0) * l.units, 0);
  const addLine = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(count);
    const c = cost.trim() === '' ? null : Number(cost);
    const chosen = products.find((p) => p.productId === productId);
    const lineName = chosen?.title ?? other.trim().slice(0, 200);
    if (!lineName) return setError('CHOOSE A PRODUCT OR TYPE A NAME.');
    if (!Number.isInteger(n) || n < 0) return setError('UNITS MUST BE A WHOLE NUMBER.');
    if (c !== null && !(c >= 0)) return setError('UNIT COST MUST BE A NUMBER, IN DOLLARS.');
    patch((x) => ({ ...x, lines: [...x.lines, { productId: chosen?.productId ?? null, name: lineName, units: n, unitCost: c === null ? null : Math.round(c * 100) / 100 }] }));
    setProductId(''); setOther(''); setCount(''); setCost(''); setError(null);
  };
  return (
    <div className="border-t border-[var(--crt-line)] pt-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span>
          <span className="font-display text-base">{h.location.toUpperCase()}</span>
          <span className="stat-sub block">{KIND_LABEL[h.kind].toUpperCase()} · {heldStatusText(h.status, h.countedOn)}{h.status !== 'NO_COUNT' && ` · ${plural(total, 'UNIT')} · ${money(value)} AT COST`}</span>
          {h.note && <span className="stat-sub dim block">{h.note}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-1">
          <label className="flex items-center gap-1 stat-sub">FIGURE
            <select className={`${field} w-32`} value={h.status} aria-label={`How sure the ${h.location} figure is`}
              onChange={(e) => patch((x) => ({ ...x, status: e.target.value as HeldStatus }))}>
              {(Object.keys(STATUS_LABEL) as HeldStatus[]).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1 stat-sub">AS OF
            <input type="date" className={`${field} w-36`} value={h.countedOn ?? ''} aria-label={`Count date for ${h.location}`}
              onChange={(e) => patch((x) => ({ ...x, countedOn: e.target.value || null }))} />
          </label>
          <button className={btn} onClick={() => { if (window.confirm(`Remove ${h.location} and its ${h.lines.length} product lines?`)) remove(); }} aria-label={`Remove ${h.location}`}>REMOVE</button>
        </span>
      </div>
      {h.lines.length > 0 && (
        <div className="mt-1 overflow-x-auto">
          <table className="w-full min-w-[460px] text-[0.8rem]" style={{ fontVariantNumeric: 'tabular-nums' }}>
            <caption className="sr-only">Products at {h.location}</caption>
            <thead><tr className="stat-label text-left">
              <th scope="col" className="px-2 py-1 font-normal">Product</th>
              <th scope="col" className="px-2 py-1 text-right font-normal">Units</th>
              <th scope="col" className="px-2 py-1 text-right font-normal">Unit cost</th>
              <th scope="col" className="px-2 py-1 text-right font-normal">At cost</th>
              <th scope="col" className="px-2 py-1 font-normal"><span className="sr-only">Remove</span></th>
            </tr></thead>
            <tbody>
              {h.lines.map((l, i) => (
                <tr key={`${l.productId ?? l.name}-${i}`} className="border-t border-[var(--crt-mid)]">
                  <th scope="row" className="px-2 py-1 text-left font-normal">
                    {l.productId ? titleOf.get(l.productId) ?? l.name : l.name}
                    {!l.productId && <span className="stat-sub block">NOT LINKED TO A SHOPIFY PRODUCT — AGE UNKNOWN</span>}
                  </th>
                  <td className="px-2 py-1 text-right"><InlineNumber value={l.units} onCommit={(n) => setLine(i, { units: Math.max(0, Math.round(n)) })} title={`Edit units of ${l.name}`} /></td>
                  <td className="px-2 py-1 text-right"><InlineNumber value={l.unitCost} format={(n) => (n === null ? (unitOf(l) !== null ? `SHOPIFY ${money(unitOf(l)!, { cents: true })}` : 'NOT SET') : money(n, { cents: true }))} onCommit={(n) => setLine(i, { unitCost: n >= 0 ? Math.round(n * 100) / 100 : null })} title={`Edit unit cost of ${l.name}`} /></td>
                  <td className="px-2 py-1 text-right">{unitOf(l) === null ? 'NOT VALUED' : money(l.units * unitOf(l)!)}</td>
                  <td className="px-2 py-1 text-right"><button className={btn} onClick={() => patch((x) => ({ ...x, lines: x.lines.filter((_, j) => j !== i) }))} aria-label={`Remove ${l.name} from ${h.location}`}>REMOVE</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form onSubmit={addLine} className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_6rem_7rem_auto] lg:items-end" aria-label={`Add a product at ${h.location}`}>
        <label className="min-w-0"><span className="stat-label block">Shopify product</span>
          <select className={field} value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">— not in Shopify (type a name) —</option>
            {products.map((p) => <option key={p.productId} value={p.productId}>{p.title}</option>)}
          </select>
        </label>
        <label className="min-w-0"><span className="stat-label block">Or a name</span><input className={field} value={other} disabled={productId !== ''} maxLength={200} onChange={(e) => setOther(e.target.value)} /></label>
        <label className="min-w-0"><span className="stat-label block">Units</span><input className={field} type="number" min={0} step={1} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} /></label>
        <label className="min-w-0"><span className="stat-label block">Unit cost ($)</span><input className={field} type="number" min={0} step="0.01" inputMode="decimal" value={cost} placeholder="Shopify's" onChange={(e) => setCost(e.target.value)} /></label>
        <button type="submit" className={`${btn} px-3 py-1 text-sm`}>ADD</button>
      </form>
      {error && <p role="alert" className="text-[0.8rem] tier-red">▲ {error}</p>}
    </div>
  );
}
