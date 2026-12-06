// ── Tropical Futures Terminal · domain model ──────────────────────────────
// Plain business language throughout (the earlier theme-park metaphor was
// retired on 13 Oct 2026). Internal type names such as ParkData and Quest
// are kept so existing park-data.json syncs still import.

import type { AnalyticsSnapshot, IncomingStock } from '../analytics/types';
import type { ProductionRun } from './production';

export type Tier = 'red' | 'amber' | 'green';
export type RideState = 'THRIVING' | 'NORMAL' | 'QUIET' | 'SOLD OUT' | 'CLOSED';

// REPLENISH: a core item expected back in stock (caps). LIMITED: an
// intentional one-off run — selling out is the plan, not a fault.
// Absent: policy not set yet; a sellout is surfaced as a decision, not an alarm.
export type RestockPolicy = 'REPLENISH' | 'LIMITED';

export interface Product {
  id: string;
  name: string;
  drop: string;            // collection / drop name
  price: number;           // retail
  unitCost: number | null; // production cost per unit; null = not recorded at source
  stock: number;
  startInventory: number;
  sold7d: number;
  soldPrev7d: number;
  soldTotal: number;
  published: boolean;
  restockPolicy?: RestockPolicy;
  /** false = the source doesn't track stock for it (made to order / untracked): stock 0 is not a sellout. */
  tracked?: boolean;
}

export interface PipelineItem {
  id: string;
  name: string;            // upcoming production run
  kind: string;            // TEE / CAP / JERSEY...
  qty: number;             // units being produced
  unitCost: number;        // production cost per unit
  retail: number;          // planned retail price
  status: 'DESIGN' | 'SAMPLES' | 'PRODUCTION' | 'READY';
  etaWeeks: number;
  expectedSellThrough: number; // 0..1 based on comparable products
}

export interface ChannelStock {
  productId: string;
  allocated: number;       // units sent to this location
  sold: number;            // units sold through this location
}

export interface Channel {
  name: string;            // ONLINE STORE / stockist / pop-up
  location: string;
  type: 'ONLINE' | 'STOCKIST' | 'POPUP';
  revenue: number;         // over revenueDays (sync-defined period), not the UI range
  orders: number;
  /** Days the revenue/orders cover (e.g. 30 for the Shopify sync); absent = unknown period. */
  revenueDays?: number;
  stock: ChannelStock[];   // per-product allocation (empty for ONLINE — derived from products)
}

export interface Order {
  id: string;
  time: string;
  label: string;
  value: number;
  returning: boolean;
}

export interface Campaign {
  id: string;
  name: string;
  status: 'ACTIVE' | 'PAUSED';
  spend: number;
  revenue: number;
  clicks: number;
  impressions: number;
  frequency: number;
  dailySpend: number[];
}

export interface DayPoint {
  date: string;
  revenue: number;
  orders: number;
  spend?: number;          // ad spend; absent = ads not connected for this day
  sessions?: number;       // measured storefront sessions; absent = not collected
}

export interface Quest {
  id: string;
  scenario: string;
  goal: string;
  unit: string;
  target: number;
  current: number;
  daysLeft: number;
  reward: string;
}

export type CostCategory = 'SUBSCRIPTION' | 'PAYROLL' | 'PRODUCTION' | 'OPS';

export interface CostItem {
  id: string;
  name: string;
  category: CostCategory;
  amount: number;          // per cadence
  cadence: 'MONTHLY' | 'WEEKLY' | 'ONE-OFF';
  active: boolean;
  note?: string;
}

export interface Notice {
  id: string;
  tier: Tier;
  source: 'SHOP' | 'ADS' | 'BUSINESS';
  text: string;
  detail: string;
  time: string;
  desk: string;
}

// ── Bank & card (ERA) ─────────────────────────────────────────────────────
export type AccountKind = 'CHECKING' | 'SAVINGS' | 'CARD';

export interface BankAccount {
  id: string;
  name: string;
  mask: string;            // last 4 digits
  kind: AccountKind;
  /** CHECKING/SAVINGS: cash held (negative = overdrawn). CARD: amount owed. */
  balance: number;
  available?: number;
  creditLimit?: number;
  asOf: string;            // ISO — when the bank reported this balance
}

export type CashInKind = 'SHOPIFY_PAYOUTS' | 'PAYPAL' | 'OWNER_TRANSFERS' | 'OTHER_IN';
export type SpendKind = 'PRODUCTION' | 'SHIPPING' | 'ADS' | 'SOFTWARE' | 'ZELLE' | 'BANK_FEES' | 'OTHER';

/**
 * One calendar month of business cash movement across the synced accounts.
 * Moves between them (card payments, savings sweeps) are excluded, so card
 * spending counts once — when charged — not again when the card is paid.
 */
export interface CashMonth {
  month: string;           // YYYY-MM
  partial: boolean;        // the month isn't over (or coverage starts mid-month)
  cashIn: Partial<Record<CashInKind, number>>;
  spend: Partial<Record<SpendKind, number>>;
}

/**
 * Money that arrived in a business account and is not a Shopify or PayPal
 * payout: a transfer from the owner, a client or stockist payment, a refund.
 * The bank can't say which, so each one is tagged by hand (see DepositTag).
 */
export interface BankDeposit {
  id: string;              // stable across syncs (the bank feed's transaction id)
  date: string;            // YYYY-MM-DD
  amount: number;          // > 0
  kind: Extract<CashInKind, 'OWNER_TRANSFERS' | 'OTHER_IN'>;
  label: string;
  memo?: string;
}

/** What a deposit is, for the all-channel goal. Untagged deposits are never counted. */
export type DepositTag = 'STOCKIST' | 'CLIENT' | 'NOT_REVENUE';

/** Spending at one vendor by calendar month (software and uncategorised lines only). */
export interface VendorSpend {
  vendor: string;
  kind: SpendKind;
  byMonth: Record<string, number>; // YYYY-MM → amount charged, net of refunds
}

export type VendorMark = 'KEEP' | 'CUT';

/** Kinds of business cost the owner paid from personal accounts. */
export type PersonalCostKind = 'PRODUCTION' | 'LABOR' | 'SHIPPING' | 'OTHER';

/**
 * Business costs paid from the owner's personal accounts in one month, by
 * kind (dollars, > 0). They never touch the business bank, so the cash plan
 * leaves them out; the Money desk shows them so running costs aren't
 * understated. Owner-entered (from the company accounts workbook).
 */
export interface PersonalCost { id: string; month: string; kind: PersonalCostKind; amount: number; note?: string }

/**
 * Money owed to the business (an invoice, a stockist payout), in dollars,
 * with the date it is expected in the business accounts. Undated or overdue
 * receipts are not counted in the cash plan; received ones drop out.
 */
export interface ExpectedReceipt { id: string; from: string; what: string; amount: number; expected: string | null; received: boolean; note?: string }

/** How sure a stock count outside Shopify is. NO_COUNT means unknown, never zero. */
export type HeldStatus = 'COUNTED' | 'ESTIMATE' | 'NO_COUNT';
/** CONSIGNMENT: the business owns it, a stockist holds it. OWN: the business holds it somewhere Shopify doesn't track. */
export type HeldKind = 'CONSIGNMENT' | 'OWN';
/** One product line at a location. productId links it to Shopify (age, title); unitCost is in dollars, null if unknown. */
export interface HeldLine { productId: string | null; name: string; units: number; unitCost: number | null }
/**
 * Stock the business owns that Shopify doesn't count: stockist shelves and
 * untracked storerooms. Goods in production or in transit are production runs,
 * not this; wholesale stock (sold to the shop) isn't the business's.
 */
export interface HeldStock { id: string; location: string; kind: HeldKind; status: HeldStatus; countedOn: string | null; note?: string; lines: HeldLine[] }

// When the data in a snapshot is FROM, as opposed to when it was imported.
// All ISO 8601. Every field is optional because older syncs never sent it —
// a missing date renders as "unknown", never as "just now".
export interface SnapshotMeta {
  sample?: boolean;        // true only for the built-in fixture data
  coverageStart?: string;  // first day the snapshot's records cover
  coverageEnd?: string;    // last moment the snapshot's records cover
  extractedAt?: string;    // when the sync pulled the data from its sources
  sources?: { label: string; extractedAt?: string; coverageEnd?: string }[];
  /** Plain-language data-quality notes from the sync (shown in the import feed). */
  notes?: string[];
}

export interface ParkData {
  products: Product[];
  pipeline: PipelineItem[];
  channels: Channel[];
  orders: Order[];
  campaigns: Campaign[];
  days: DayPoint[];
  quests: Quest[];
  costs: CostItem[];
  /** Business cash (checking + savings): synced from the bank when accounts exist, else entered by hand. null = unknown — never treated as $0. */
  bankBalance: number | null;
  /** Planning input: monthly sales goal (shop currency); 0/absent = not set. */
  monthlySalesGoal?: number;
  repeatRate?: number;     // as reported by the source; absent = unavailable
  refundRate?: number;     // as reported by the source; absent = unavailable
  meta?: SnapshotMeta;
  /** Synced bank/card accounts; when present, the bank balance comes from these, not manual entry. */
  accounts?: BankAccount[];
  cashflow?: CashMonth[];
  /** Individual non-payout deposits behind cashflow's FROM OWNER and OTHER IN lines. */
  deposits?: BankDeposit[];
  /** Per-vendor monthly spend behind the recurring-charges list. */
  vendorSpend?: VendorSpend[];
  /** Manual: what each deposit is (keyed by deposit id). */
  depositTags?: Record<string, DepositTag>;
  /** Manual: keep/cut decision per recurring vendor. */
  vendorMarks?: Record<string, VendorMark>;
  /** Manual: stock on the way and the reorder lead time. */
  incomingStock?: IncomingStock[];
  leadTimeWeeks?: number | null;
  /** Manual: supplier orders with costs, stages, shipments and links (src/game/production.ts). */
  productionRuns?: ProductionRun[];
  /** Manual: Shopify product ids the owner marked Timeless (re-released designs that don't age). */
  timelessProducts?: string[];
  /** Manual: business costs the owner paid personally, by month and kind. */
  personalCosts?: PersonalCost[];
  /** Manual: money owed to the business, with when it is expected. */
  expectedReceipts?: ExpectedReceipt[];
  /** Manual: stock owned but outside Shopify (stockist shelves, untracked storerooms). */
  stockElsewhere?: HeldStock[];
  /** Normalized Shopify analytics records (variant grain, minor units) — see src/analytics/types.ts. */
  analytics?: AnalyticsSnapshot;
  grossMargin: number;
  targetRoas: number;
  growthTargetPct: number; // planning input: next production run's retail growth vs current pipeline
  wholesalePct: number;    // planning input: fraction of retail a stockist pays per sold unit (e.g. 0.6)
  nextDrop: { name: string; date: string } | null; // planning input: ISO date of the next drop
  annualBudget: number;    // planning input: 0 = unset; monthly allowance = budget ÷ 12
}
