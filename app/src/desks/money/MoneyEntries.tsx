// Owner entries for the Money desk: money owed to the business (with when it
// is expected) and business costs paid from personal accounts. Both are saved
// with the other manual entries; an import never changes them.
import { useState } from 'react';
import { useTerminal } from '@/terminal/useTerminal';
import type { ExpectedReceipt, PersonalCost, PersonalCostKind } from '@/game/types';
import { money } from '@/game/format';
import { PERSONAL_KIND_LABEL } from './labels';

const field = 'bg-[var(--crt-dark)] border border-[var(--crt-line)] px-1.5 py-1 text-[0.8rem] min-w-0 w-full';
const btn = 'tap border border-[var(--crt-line)] px-2 py-0.5 font-display text-xs';
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase();
const monthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase();

export function ReceiptsEditor() {
  const { data, updateData } = useTerminal();
  const [from, setFrom] = useState('');
  const [what, setWhat] = useState('');
  const [amount, setAmount] = useState('');
  const [expected, setExpected] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;
  const list = [...(data.expectedReceipts ?? [])].sort((a, b) => Number(a.received) - Number(b.received) || (a.expected ?? '9999').localeCompare(b.expected ?? '9999'));
  const patch = (id: string, p: Partial<ExpectedReceipt>) => updateData((d) => ({ ...d, expectedReceipts: (d.expectedReceipts ?? []).map((r) => (r.id === id ? { ...r, ...p } : r)) }));
  const remove = (id: string) => updateData((d) => ({ ...d, expectedReceipts: (d.expectedReceipts ?? []).filter((r) => r.id !== id) }));
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!from.trim() || !what.trim()) return setError('SAY WHO OWES IT AND WHAT FOR.');
    if (!(n > 0)) return setError('AMOUNT MUST BE MORE THAN 0, IN DOLLARS.');
    const entry = { from: from.trim().slice(0, 120), what: what.trim().slice(0, 200), amount: Math.round(n * 100) / 100, expected: /^\d{4}-\d{2}-\d{2}$/.test(expected) ? expected : null, received: false };
    updateData((d) => ({ ...d, expectedReceipts: [...(d.expectedReceipts ?? []), { ...entry, id: `rc-${Date.now()}` }] }));
    setFrom(''); setWhat(''); setAmount(''); setExpected(''); setError(null);
  };
  return (
    <section className="window" aria-labelledby="rcv-h">
      <div className="window-head"><h2 id="rcv-h" className="wh-title">MONEY OWED TO YOU</h2></div>
      <div className="window-body space-y-2">
        <p className="stat-sub">
          INVOICES AND STOCKIST PAYOUTS YOU EXPECT, IN DOLLARS. EACH COUNTS IN THE CASH OUTLOOK IN THE MONTH IT SHOULD REACH THE BUSINESS ACCOUNT. NO DATE, OR A DATE THAT HAS PASSED, AND IT ISN'T COUNTED. MARK IT RECEIVED WHEN IT ARRIVES — THE BANK SYNC THEN SHOWS IT AS A DEPOSIT TO TAG.
        </p>
        {list.length === 0 ? <p className="stat-sub">NOTHING RECORDED.</p> : (
          <ul className="space-y-1 text-[0.8rem]" aria-label="Money owed to you">
            {list.map((r) => (
              <li key={r.id} className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[var(--crt-mid)] pt-1 ${r.received ? 'opacity-50' : ''}`}>
                <span className="min-w-0 flex-1">
                  <span className="warm">{r.from}</span> · {r.what} · <strong className="text-[var(--vhs-white)]">{money(r.amount, { cents: true })}</strong>
                  {r.note && <span className="dim"> · {r.note}</span>}
                  <span className="stat-sub block">{r.received ? 'RECEIVED' : r.expected ? `EXPECTED ${day(r.expected)}` : 'NO DATE — NOT COUNTED'}</span>
                </span>
                <span className="flex items-center gap-1">
                  {!r.received && (
                    <label className="flex items-center gap-1 stat-sub">EXPECTED
                      <input type="date" className={`${field} w-36`} value={r.expected ?? ''} aria-label={`Expected date for ${r.from}`}
                        onChange={(e) => patch(r.id, { expected: e.target.value || null })} />
                    </label>
                  )}
                  <button className={btn} onClick={() => patch(r.id, { received: !r.received })} aria-pressed={r.received}>{r.received ? 'NOT RECEIVED' : 'RECEIVED'}</button>
                  <button className={btn} onClick={() => remove(r.id)} aria-label={`Remove ${r.from} ${r.what}`}>REMOVE</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={add} className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_7rem_10rem_auto] lg:items-end" aria-label="Add money owed to you">
          <label className="min-w-0"><span className="stat-label block">Who owes it</span><input className={field} value={from} maxLength={120} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="min-w-0"><span className="stat-label block">What for</span><input className={field} value={what} maxLength={200} onChange={(e) => setWhat(e.target.value)} /></label>
          <label className="min-w-0"><span className="stat-label block">Amount ($)</span><input className={field} type="number" min={0} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label className="min-w-0"><span className="stat-label block">Expected (optional)</span><input className={field} type="date" value={expected} onChange={(e) => setExpected(e.target.value)} /></label>
          <button type="submit" className={`${btn} px-3 py-1 text-sm`}>ADD</button>
        </form>
        {error && <p role="alert" className="text-[0.8rem] tier-red">▲ {error}</p>}
      </div>
    </section>
  );
}

export function PersonalCostsEditor() {
  const { data, updateData } = useTerminal();
  const [month, setMonth] = useState('');
  const [kind, setKind] = useState<PersonalCostKind>('LABOR');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;
  const list = [...(data.personalCosts ?? [])].sort((a, b) => b.month.localeCompare(a.month) || a.kind.localeCompare(b.kind));
  const months = [...new Set(list.map((x) => x.month))];
  const remove = (id: string) => updateData((d) => ({ ...d, personalCosts: (d.personalCosts ?? []).filter((x) => x.id !== id) }));
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!/^\d{4}-\d{2}$/.test(month)) return setError('CHOOSE THE MONTH.');
    if (!(n > 0)) return setError('AMOUNT MUST BE MORE THAN 0, IN DOLLARS.');
    const entry: Omit<PersonalCost, 'id'> = { month, kind, amount: Math.round(n * 100) / 100, ...(note.trim() ? { note: note.trim().slice(0, 200) } : {}) };
    updateData((d) => ({ ...d, personalCosts: [...(d.personalCosts ?? []), { ...entry, id: `pc-${Date.now()}` }] }));
    setAmount(''); setNote(''); setError(null);
  };
  return (
    <section className="window" aria-labelledby="pc-h">
      <div className="window-head"><h2 id="pc-h" className="wh-title">COSTS YOU PAID PERSONALLY</h2></div>
      <div className="window-body space-y-2">
        <p className="stat-sub">
          TROPICAL FUTURES COSTS PAID FROM YOUR OWN ACCOUNTS (PAY, SUPPLIER ORDERS, ERRANDS), BY MONTH. THEY NEVER TOUCH THE BUSINESS BANK, SO THE CASH OUTLOOK LEAVES THEM OUT; THE TYPICAL MONTH SHOWS THEM SO RUNNING COSTS AREN'T UNDERSTATED. THE COMPANY ACCOUNTS WORKBOOK ("OUTSIDE THE BANK FEED") HAS THE DETAIL.
        </p>
        {months.length === 0 ? <p className="stat-sub">NOTHING RECORDED.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-[0.8rem]" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <caption className="sr-only">Costs paid personally, by month and kind</caption>
              <thead><tr className="stat-label text-left">
                <th scope="col" className="px-2 py-1 font-normal">Month</th>
                <th scope="col" className="px-2 py-1 font-normal">Kind</th>
                <th scope="col" className="px-2 py-1 text-right font-normal">Amount</th>
                <th scope="col" className="px-2 py-1 font-normal">Note</th>
                <th scope="col" className="px-2 py-1 font-normal"><span className="sr-only">Remove</span></th>
              </tr></thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.id} className="border-t border-[var(--crt-mid)]">
                    <th scope="row" className="px-2 py-1 text-left font-normal">{monthName(x.month)}</th>
                    <td className="px-2 py-1">{PERSONAL_KIND_LABEL[x.kind]}</td>
                    <td className="px-2 py-1 text-right">{money(x.amount, { cents: true })}</td>
                    <td className="px-2 py-1 dim">{x.note ?? ''}</td>
                    <td className="px-2 py-1 text-right"><button className={btn} onClick={() => remove(x.id)} aria-label={`Remove ${x.month} ${x.kind}`}>REMOVE</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <form onSubmit={add} className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[9rem_minmax(0,2fr)_7rem_minmax(0,3fr)_auto] lg:items-end" aria-label="Add a cost you paid personally">
          <label className="min-w-0"><span className="stat-label block">Month</span><input className={field} type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
          <label className="min-w-0"><span className="stat-label block">Kind</span>
            <select className={field} value={kind} onChange={(e) => setKind(e.target.value as PersonalCostKind)}>
              {(Object.keys(PERSONAL_KIND_LABEL) as PersonalCostKind[]).map((k) => <option key={k} value={k}>{PERSONAL_KIND_LABEL[k]}</option>)}
            </select>
          </label>
          <label className="min-w-0"><span className="stat-label block">Amount ($)</span><input className={field} type="number" min={0} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label className="min-w-0"><span className="stat-label block">Note (optional)</span><input className={field} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></label>
          <button type="submit" className={`${btn} px-3 py-1 text-sm`}>ADD</button>
        </form>
        {error && <p role="alert" className="text-[0.8rem] tier-red">▲ {error}</p>}
      </div>
    </section>
  );
}
