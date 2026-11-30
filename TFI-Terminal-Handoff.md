# Tropical Futures Terminal — current handoff

Updated **30 November 2026**. This note is written for a new Claude session on any computer. The session can carry on from here without the chat that wrote it. The 13 October handoff is archived at [docs/reference/TFI-Terminal-Handoff-2026-10-13.md](docs/reference/TFI-Terminal-Handoff-2026-10-13.md).

Read [CLAUDE.md](CLAUDE.md) first for the project rules. This note covers the current state, where everything is, how to do the routine jobs, and what's open.

## State at a glance

**Live site:** https://terminal-production-b3a0.up.railway.app. It is password-protected; the owner holds the password.

| Page (key) | State |
|---|---|
| Overview (S) | Redesigned in four tiers. Live. |
| Production (P) | Run timeline and run cards. Live. |
| Stock (I) | Four tiers, stock age bands, Timeless, money by product and by location. Live. |
| Money (C, was Costs) | One bank-basis cash plan (`app/src/game/cashPlan.ts`). **In [algoriddims/tropical-futures-dashboard#8](https://github.com/algoriddims/tropical-futures-dashboard/pull/8); live once merged.** |
| Planning (G), Shops (L), Orders (O), Ads (A), Alerts (N), Imports (F) | Not redesigned. See "Next work". |

**Data on the server:** the 30 Nov sync.
- Shopify sales run from 30 Nov 2025 to 29 Nov 2026; stock was read on 30 Nov.
- Bank and card data from ERA runs from 1 May to 30 Nov 2026.
- It was uploaded on 30 Nov at 13:41 UTC.

**Owner entries on the server:** manual store revision 4, last saved 17 Nov.
- Saved: three production runs.
- **Not set yet:** monthly goal, deposit tags (0 of 12), lead time, Timeless products, keep/cut marks on recurring charges, and incoming stock.

## Where everything lives

- **Code:** `algoriddims/tropical-futures-dashboard`, a private repository. The ABC Areal font licence requires it to stay private.
- **How code reaches the live site:**
  - Work happens on a `claude/…` branch, goes through a pull request and is merged to `main`.
  - Railway deploys `main` after CI passes ("Wait for CI"). The new build is usually live about 4–6 minutes after the merge.
  - Check by watching for the `assets/index-*.js` name to change on the live site.
- **Shared snapshot:** the server holds it at `/api/snapshot`. The last 21 uploads are kept, so an upload can be undone.
- **Owner entries:** the server holds them at `/api/manual`, versioned by revision. A save must send the current revision; an out-of-date save gets a 409.
  - The entries are goal, deposit tags, vendor marks, incoming stock, lead time, production runs and Timeless products.
  - An import never changes them.
- **Raw extracts:** they go in `data/private/`, which git ignores. **That folder only exists in the session that made it.** A cloud session's machine is temporary, so treat the server as the lasting copy and re-sync to rebuild raw files.

## Starting a session on another computer

1. **Cloud (recommended).**
   - Go to claude.ai/code or the Claude app and start a Claude Code session on this repository.
   - Choose the owner's **"yutu"** environment. It stores the dashboard login as a network secret for the live host, so `curl` requests to the site work without anyone typing the password into the chat.
   - The Shopify, ERA, Railway and GitHub connectors come with the owner's account. Confirm they show as connected.
2. **Local Claude Code.**
   - Clone the repository, then in `app/` run `npm ci`, then `npm run dev`.
   - Real data isn't in the repository. Download it from `/api/snapshot` with the owner's login, or use IMPORT on the site.
   - Never write the password into files or chat.

## Routine jobs (say these to Claude)

### "Re-sync Shopify and ERA, then upload"

Follow [docs/data/shopify-sync.md](docs/data/shopify-sync.md) and [docs/data/era-sync.md](docs/data/era-sync.md).

1. **Shopify** (read-only). Save every result into `data/private/raw-YYYY-MM-DD/`.
   - Run these queries through `graphql_query` → `shopifyqlQuery`, over 365 days ending **yesterday** in New York time:
     - `daily-by-channel`
     - `variant-daily`
     - `sessions`
   - Fetch `variants-p1…pN` until `hasNextPage` is false. There were 4 pages on 30 Nov.
   - Fetch the latest 25 orders, with the channel as `attribution { displayName }`.
   - Run 6 customer-window queries (30/14/7 days, each with its prior period) and the 90-day returning rate.
   - Write `meta.json` in the same shape as the previous one.
2. **ERA** (read-only). Use **only** the three approved accounts: checking ••9318, savings ••2216 and card ••2670.
   - Get each account's key by matching the last 4 digits in `accounts__list_financial_accounts`. Never extract other accounts.
   - For each account, get the balance, all pages of `list_transactions` from 1 May to today, and `get_cash_flow` by month as the checksum.
   - ERA allows **3 requests at once**, so send them in small batches.
   - Build `data/private/era-extract-YYYY-MM-DD.json`. Keep the transaction ids so deposit tags survive re-syncs. Flag transfers from accounts outside the approved list as `externalTransfer`.
3. **Build** from `app/`:
   ```
   npx vite-node scripts/shopify-snapshot.ts ../data/private/raw-DATE ../data/private/park-data-DATE.json ../data/private/era-extract-DATE.json
   ```
   - It refuses spending that doesn't match ERA's monthly totals to the cent.
   - It refuses accounts outside the approved list, and any file that fails import validation.
4. **Upload.** Send `PUT /api/snapshot` with the file. Then check `/api/snapshot/history` and confirm `/api/manual` still has its revision and runs.

**Saving big results:** when a connector result is too large, it's saved to a file in the session's `tool-results` folder. Copy that file. A small result comes back inline in the chat; recover it from the session transcript (`~/.claude/projects/…jsonl`) by tool-use id instead of retyping numbers.

### "Add or update a production run"

- On the site: Production → PASTE A RUN, or EDIT on a run card.
- Through the API (Claude): `GET /api/manual`, change `payload.productionRuns`, then `PUT {baseRevision, payload}`.
- For invoices, keep supplier contact details (phone, email) off the dashboard. Mark unknown amounts as `null`, never `0`.

### "Ship a change"

- Make a small change on the branch.
- Run the checks below. All must pass.
  ```
  cd app
  npx tsc -b
  npm test
  npm run lint
  node --test server.test.mjs
  npm run build
  ```
- Run the smoke check against `npx vite preview --port 4173`:
  ```
  PLAYWRIGHT_MODULE=$(npm root -g)/playwright node scripts/smoke-e2e.cjs
  ```
- Open the pull request, wait for CI, and merge **only when the owner says so**.

## Open questions for the owner

1. **The 27 Nov outgoing wire of $4,793.10 and the Alibaba charges** ($263.69 on 17 Nov, $168.71 on 19 Nov): which production costs did they pay?
   - The runs still list $2,780 (custom wash caps bulk) and $160 (air upgrade) as unpaid. If the wire paid them, mark those costs paid. Otherwise the cash plan subtracts them a second time.
   - On 30 Nov data, net cash is $2,502. If those costs really are still owed, it is −$438 after paying them.
2. **The 12 untagged deposits:** three Intuit deposits in November (about $6.6K), stockist-looking transfers, and the 14 Oct transfer of $2,260. Are they stockist money, client money, or the owner's own? This changes the cash forecast more than anything else.
3. **QuickBooks:** the owner plans to cancel it, but the Intuit deposits look like clients paying QuickBooks invoices. Arrange another way for those clients to pay before cancelling.
4. **Production runs:**
   - Washed Black reorder: ship dates and tracking.
   - Tees run (20 Oct): status, payment date, shipping amount.
   - Custom wash caps: samples 3 vs 5, the DDP freight amount, transit days.
   - Link run goods to Shopify products so Stock counts them as on the way.
5. **"Business Address"** in Shopify is the second stock location. Where is it physically? Renaming it in Shopify would fix the label.
6. **"TFI logo caps"** for the Timeless list: which Shopify products are they? They may not be listed yet.
7. **Unit costs:** 10 products have no unit cost in Shopify. Two Goodfight tees show a $75 cost against a $37.50 price.

## Next work (from the 18 Nov dashboard review)

1. **Merge #8** (the Money desk). Then check that the cash verdict reads sensibly once question 1 is answered.
2. **Cut to six pages:**
   - Remove the health score, the growth target and the duplicate goal panel on Planning.
   - Fold the Alerts page into the overview actions.
   - Remove the order tape and the Shops product table.
   - Move Imports into a menu.
3. **Fix the small contradictions:**
   - "Next to arrive": 150 units on the Overview vs 100 on Stock.
   - Purple tee: three different messages across pages.
   - "SLOW" on tees only 12 days old.
   - Margin shown when only 29% of revenue has a recorded cost.
4. **Rebuild Shops as Stockists**, from tagged deposits: who paid, how much, and the last payment.
5. **Ads:** connect Meta read-only only if the owner approves. Until then, show ad billing next to sales by month.

## Rules that stay in force

- Shopify, ERA and QuickBooks access is read-only. Make no changes in Shopify or Meta, publish nothing, and contact no partners.
- ERA: only the three approved business accounts, never personal or brokerage accounts.
- Never commit real data. It belongs in `data/private/` or the server only. Keep customer personal data and supplier contact details out of the dashboard.
- Never ask for the password in chat. Don't read Railway variables, because they would show it. Confirm before any destructive Railway action.
- Stop servers by process id, never with `pkill -f`.
- Unknown is not zero. Show coverage, freshness and assumptions.
