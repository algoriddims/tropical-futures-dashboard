# ERA (bank + card) sync

Status, 13 October 2026: first sync run and imported in a test browser, merged with the Shopify snapshot. Read-only, through the ERA MCP in a Claude session; the dashboard holds no bank credentials. Nothing in ERA was changed (no categories, tags, rules or visibility).

## Scope — owner-approved accounts only

The owner chose these on 13 Oct 2026; the converter refuses anything else (`allowedAccounts`):

| Account | Use |
|---|---|
| TROPICAL CHECKING ••9318 | business cash |
| TROPICAL SAVINGS ••2216 | business cash |
| Business card ••2670 (listed in ERA under the owner's name) | business spending |

ERA also shows personal checking, personal cards and brokerage accounts. They are never extracted, stored or shown. (Listing accounts to choose from is the only time they were seen.)

## How a sync works

1. **Extract (Claude session with ERA):** `accounts__check_account_balance` for each approved account, `transactions__list_transactions` per account (all pages), and `insights__get_cash_flow` per account by month for the checksum. Save as `data/private/era-extract-YYYY-MM-DD.json` in the `EraExtract` shape (`app/src/game/era.ts`). `data/private/` is gitignored.
2. **Build together with Shopify** (from `app/`):
   ```bash
   npx vite-node scripts/shopify-snapshot.ts ../data/private/shopify-extract-DATE.json ../data/private/park-data-DATE.json ../data/private/era-extract-DATE.json
   ```
   The converter checks every account-month of copied spending against ERA's own monthly totals (to the cent) and refuses unapproved accounts.
3. **Upload** the resulting file in the dashboard (IMPORT → UPLOAD on the hosted site, shared with every device).

To repeat it, say in a Claude session on this repo with ERA and Shopify connected: *"Run the Shopify and ERA syncs in docs/data/."*

## Definitions

- **Bank balance** = checking + savings, as reported by the bank via ERA (with its as-of time). When accounts are synced this replaces the manual bank entry (and is never saved as one).
- **Cash on hand** = bank balance − card owed. Card spending is counted when charged, so the balance owed is already-spent money. Runway, the cash forecast, the health score and the "cash is short" move all start from this figure; the overview shows both parts.
- **No bank data** = unknown, not $0: no runway, no forecast, and an amber "cash position unknown" prompt instead of a red alarm.
- **Cash flow** is our own classification, not ERA's categories (ERA files Shopify payouts as "Shopping and gear", so its cash-flow tool reports $0 income):
  - *In:* Shopify payouts, PayPal transfers, transfers from the owner, other (QuickBooks/Intuit deposits and Zelle payments received land here — they are income, not refunds of the Intuit or Zelle spend lines).
  - A transfer whose other side is *not* one of the approved accounts (`externalTransfer` in the extract) counts as from the owner, even though the bank words it like an internal transfer. Only that fact is stored, nothing about the other account.
  - *Spending:* production & suppliers (Peachy Print, Alipay, supplier wires), shipping & customs (Qwik Pack and Ship, UPS/DelBros), ads (Meta/Facebook billing), software & subscriptions, Zelle payments, bank fees, other.
  - Moves between the approved accounts (card payments, savings sweeps) are excluded, so card spending counts once — when charged.
  - Rules live in `RULES` in `era.ts`; anything unmatched is listed in the data notes as Other.
- **Money in vs out (overview)** = the all-channel goal, on a bank basis. *Received* = Shopify payouts + PayPal transfers + deposits the owner has tagged STOCKIST or CLIENT. Deposits tagged NOT REVENUE (own money, refunds, loans) and untagged deposits are never counted; while any deposit in the month is untagged the figure is shown as "at least". *Spent* = that month's spending line. Functions: `monthMoney`, `goalPace` in `app/src/game/moneyIn.ts`.
- **Deposits to tag** = every FROM OWNER / OTHER IN deposit, carried in the snapshot as `deposits` (id, date, amount, label, memo). The import check requires their monthly sums to equal those cash-flow lines to the cent. Tags are the owner's, keyed by the bank feed's transaction id (`EraTxn.id` — include it in the extract so tags survive re-syncs), saved with the other manual entries; an import can't set them.
- **Recurring charges** = a vendor charged in at least 3 of the last 6 complete months, from software and uncategorised spending only (`vendorSpend` in the snapshot). *Typical* is the median month. A vendor not charged in the last two complete months or the current one is listed as stopped and left out of the total. Vendors seen in only one or two months and adding up to $90+ are listed separately (annual plans, one-offs, new vendors). KEEP/CUT marks are notes only. Function: `recurringCharges`.
- **Monthly burn** = your cost lines if you've entered any; otherwise the average actual spending of the last 3 complete months (labelled as such). Never zero by default.
- **Runway** = cash on hand ÷ monthly burn; "SHORT" when cash on hand is negative.
- **Cash forecast** starts at cash on hand, prorates the rest of the current month, then runs 6 full months: 30-day Shopify net sales in (before fees and shipping — payouts differ), monthly burn out.

## Findings from the first sync (1 May – 13 Oct 2026)

- Checking ••9318 is **overdrawn (−$136.27)**; savings $41.00; the card owes **$1,431.18** (of $15,000). Bank cash: **−$95.27**; net of the card: **−$1,526.45**.
- **$102 of overdraft fees** in Sept–Oct (three × $34), plus a $95 card annual fee in May.
- Spending by month: May $1,564 · Jun $2,670 · Jul $2,160 · Aug $2,594 · Sep $1,158 · Oct (to 13th) $522. 3-month average (Jul–Sep): **$1,971**.
- Cash in by month: May $1,155 · Jun $910 · Jul $3,214 · Aug $819 · Sep $247 · Oct $344.
- **Transfers from the owner** with partner/design memos — "eastern margins design" $672.87, "dsm sales" $871.62, "shrub june sales" $74.83, "phase space" $163.90, "magenta house 1h sales" $914.55. These look like wholesale/consignment/design income routed through a personal account. They're shown as *from owner*, not as sales, until those partners have their own records.
- Largest spend lines: Peachy Print (production) $1,888 in June; Meta/Facebook billing $203–$890 a month; Qwik Pack and Ship most months; ~$300–$800/month of software and subscriptions.
- Unclassified (shown as Other): Sikand Media, Renato Aramburu, Ren Stocks.

## Second sync (16 Nov 2026, 1 May – 16 Nov)

- Every account-month of copied spending matched ERA's monthly totals to the cent (by transaction date; posted date does not match for the card).
- Checking ••9318 is positive again; two QuickBooks (Intuit) deposits arrived in November, each with an Intuit transfer fee, which is listed under Other.
- New vendor not yet classified (shown as Other): Alibaba.com on the card.
- Transfer memos are taken from the bank's text as-is, so they read slightly garbled.

## Limits

- Snapshot, not live: balances are as of the bank's last report to ERA.
- Classification is rule-based; check the Other line and tell Claude about new vendors.
- Card spending is counted when charged, so a month's spending is not the same as the cash that left checking that month.

## Third sync (30 Nov 2026, 1 May – 30 Nov)

- Every account-month of copied spending again matched ERA's monthly totals to the cent.
- Balances on 30 Nov: checking $4,677.44, savings $28.73, card owes $2,204.52, so net cash is **$2,501.65**. On 16 Nov it was $8,201.
- New since 16 Nov:
  - an **outgoing wire of $4,793.10** on 27 Nov, plus a $5 wire fee;
  - two more Alibaba card charges, $263.69 and $168.71;
  - a third Intuit deposit of $2,209.62 dated 11 Nov, which arrived after the last sync.
- Rules added:
  - `ALIBABA` → production (the cap supplier is paid through Alibaba).
  - `TRANSFER FEE` (Intuit's fee on each QuickBooks deposit) → bank fees, instead of Other.
- **Open question for the owner:** which production costs did the 27 Nov wire and the Alibaba charges pay? Until the runs are marked paid, the cash plan still subtracts them as owed, so it may count them twice.

## Fourth sync (6 Dec 2026, 1 May – 6 Dec)

- Every account-month of copied spending matched ERA's monthly totals to the cent. November's card total rose from $1,888.06 to $2,492.44 because charges dated late November posted after the 30 Nov read (Meta $508.19, Klaviyo $60, Bluehost $36.19).
- Balances on 6 Dec: checking $5,000.22, savings $28.73, card owes $3,024.20, so net cash is **$2,005.75**.
- All 11 deposit tags carried over by transaction id; the 14 Oct $2,260 transfer is still the only untagged deposit.
- With September–November as the basis months, the November client deposits ($6,609.62, tagged client money) lift the "plus tagged money" line to about $2,300 a month. That is one-off design income, so treat that line as optimistic; the verdict still comes from payouts only.
