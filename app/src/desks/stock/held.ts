// Labels for stock outside Shopify, shared by the editor and the location view.
import type { HeldKind, HeldStatus } from '@/game/types';

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase();

export const KIND_LABEL: Record<HeldKind, string> = { CONSIGNMENT: 'Consignment (stockist holds it)', OWN: 'Own storeroom (not in Shopify)' };
export const STATUS_LABEL: Record<HeldStatus, string> = { COUNTED: 'Counted', ESTIMATE: 'Estimate', NO_COUNT: 'No count yet' };

/** "COUNTED 14 NOV 2026", "ESTIMATE", "NO COUNT YET" — how sure a location's figure is. */
export function heldStatusText(status: HeldStatus, countedOn: string | null | undefined): string {
  if (status === 'NO_COUNT') return 'NO COUNT YET — UNKNOWN, NOT ZERO';
  if (status === 'ESTIMATE') return countedOn ? `ESTIMATE AS OF ${day(countedOn)}` : 'ESTIMATE';
  return countedOn ? `COUNTED ${day(countedOn)}` : 'COUNTED';
}
