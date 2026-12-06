# Tropical Futures Terminal — current handoff

Updated **30 November 2026** (owner entries revised 16:03 UTC). This note is written for a new Claude session on any computer. The session can carry on from here without the chat that wrote it. The 13 October handoff is archived at [docs/reference/TFI-Terminal-Handoff-2026-10-13.md](docs/reference/TFI-Terminal-Handoff-2026-10-13.md).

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

**Data on the server:** the 6 Dec sync (uploaded 6 Dec, 14:29 UTC; the 30 Nov upload is kept in the history).
- Shopify sales run from 6 Dec 2025 to 5 Dec 2026; stock was read on 6 Dec, so it includes the 100 New York caps delivered 4 Dec.
- Bank and card data from ERA runs from 1 May to 6 Dec 2026. Net cash on 6 Dec: $2,005 (bank $5,029 − card $3,024).

**Owner entries on the server:** manual store revision 23, saved 6 Dec (details below; the list under it is from 30 Nov).
- **Production runs (4):** wash caps (16 Nov), Washed Black reorder (3 Nov), tees/ringers/socks (20 Oct), and Parallel Dimensions (invoice paid by the 27 Nov wire). The wash-cap balance ($2,780) and the air upgrade ($160) are still unpaid and have no due date.
- **Deposit tags:** 11 of 12 are tagged.
  - The three November Intuit deposits ($6,609.62) are tagged client money.
  - The memo transfers and Sari-sari Zelles are tagged stockist money.
  - The 14 Oct $2,260 transfer is untagged.
- **Keep/cut marks:**
  - Keep: Adobe, Klaviyo, Shopify, Google Workspace.
  - Cut: QuickBooks (unsubscribing).
  - Moved to the owner's personal card: Cursor, Google One, Anthropic. These are marked cut because they leave the business card.
- **Not set yet:** monthly goal, lead time, Timeless products, incoming stock.
- **6 Dec additions:** production runs updated from the production tracker sheet (rev 22): order numbers, ship and delivery dates, tracking, the tees order's $6,609 total and shipping, the samples order, and an earlier completed run (Tropical Jazz Fusion tees). Money owed and personal costs loaded (manual store rev 21). Stock outside Shopify from the workbook: Purveyr 158 counted, Asero 51, Open Door 51 and Homebody 11 estimated, DSM 0. JOS Mundo, Shrub, Magenta House and the Parañaque warehouse have no count yet. Patricia's house is Shopify's "Business Address" location, so it is not entered again.
- **5 Dec additions:**
  - Money owed to you: Asero TFI-1022 $653.33, expected 4 Jan 2027; Asero TFI-1020 $910.57 sitting in Wise, no date yet.
  - Costs paid personally, Jan–Nov 2026: 17 entries, $19,619.46, from the workbook's "Outside the bank feed" tab (PHP converted at 61.5 per USD, the 25 Nov Wise rate). Bea's pay is an $800/month estimate.

## Where everything lives

- **Code:** `algoriddims/tropical-futures-dashboard`, a private repository. The ABC Areal font licence requires it to stay private.
- **How code reaches the live site:**
  - Work happens on a `claude/…` branch, goes through a pull request and is merged to `main`.
  - Railway deploys `main` after CI passes ("Wait for CI"). The new build is usually live about 4–6 minutes after the merge.
  - Check by watching for the `assets/index-*.js` name to change on the live site.
- **Shared snapshot:** the server holds it at `/api/snapshot`. The last 21 uploads are kept, so an upload can be undone.
- **Owner entries:** the server holds them at `/api/manual`, versioned by revision. A save must send the current revision; an out-of-date save gets a 409.
  - The entries are goal, deposit tags, vendor marks, incoming stock, lead time, production runs, Timeless products, money owed to you (`expectedReceipts`), costs paid personally (`personalCosts`) and stock outside Shopify (`stockElsewhere`, see [docs/data/stock-elsewhere.md](docs/data/stock-elsewhere.md)).
  - **A new owner slice must be loaded only after the build that knows it is live.** An older page drops fields it doesn't know when it saves.
- **Company accounts workbook:** `data/private/books/2026/` (git-ignored, this session only). The owner keeps the master copy.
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

1. **Parallel Dimensions payment schedule** (about $13,003, due to be sent by 11 Dec). It has no date, so the cash plan counts it as owed now; this one date decides the shortfall month.
2. **New cap styles:** bulk is not ordered. The $2,780 cost-sheet lines are dated 16 Feb 2027 (the samples' latest delivery date). Change them when bulk is confirmed, especially if only the 3 sampled styles go ahead. The other 2 styles are undecided.
3. **The 14 Oct $2,260 transfer:** this is the only untagged deposit left.
4. **Production runs (updated 6 Dec from the production tracker sheet, manual store rev 22):**
   - Tees order (28 Oct, $6,609): it is $1,191 more than the 20 Oct invoice lines plus shipping, and ships 850 pieces against the invoice's 700. What do the extra lines cover?
   - The 50 Philippines caps from the 3 Nov reorder are unaccounted for (the run is marked received for the New York part).
   - The 17 Nov Alibaba charge ($263.69) is likely the $250 samples order plus fees. The 19 Nov charge ($168.71) was the $160 air upgrade plus fees, now recorded.
   - Link run goods to Shopify products once they're listed, so Stock counts them as on the way.
5. **"Business Address"** in Shopify is Patricia's house (from the workbook). Renaming it in Shopify would fix the label. Patricia's 19 Nov count (102 units) differs from Shopify (116), so one of them needs correcting.
6. **"TFI logo caps"** for the Timeless list: which Shopify products are they? They may not be listed yet.
7. **Unit costs:** 10 products have no unit cost in Shopify. Two Goodfight tees show a $75 cost against a $37.50 price.

## Task: reconcile 2026 accounts and move off QuickBooks

The owner asked for this on 30 Nov and is unsubscribing from QuickBooks now. Nothing has been done yet.

1. **Before the subscription ends**, export from QuickBooks:
   - the 2026 profit and loss, balance sheet and general ledger;
   - all invoices and customers;
   - the bank and card transaction register.

   Keep the exports in `data/private/` or the owner's own storage, never in the repository.
2. **Client payments:** the three November Intuit deposits ($6,609.62) were clients paying QuickBooks invoices. Choose another way to invoice and get paid before those clients need to pay again.
3. **Reconcile 2026 (Jan–Dec):**
   - Match bank and card transactions (ERA, business accounts only) to Shopify payouts, tagged deposits and production runs.
   - List the unmatched items for the owner.
   - Note: ERA data in the dashboard starts 1 May 2026, so January–April needs an earlier pull.
4. **Decide where the books live from now on.** A separate "banking sheet" chat was proposed earlier; it should use the same definitions as `docs/data/era-sync.md` and `docs/data/cash-plan.md`.

## Next work (from the 18 Nov dashboard review)

1. **Money desk follow-ups:**
   - The "Cash by" tile reads awkwardly when both numbers are negative ("−$3,821–−$33").
   - Fix the intermittent server test: `savedAt` should be strictly increasing (see the comment on #8).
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
