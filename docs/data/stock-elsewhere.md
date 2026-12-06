# Stock outside Shopify (Stock desk)

Stock the business owns that Shopify doesn't count, entered by the owner as `stockElsewhere` (manual slice, `HeldStock` in `app/src/game/types.ts`). An import never changes it. Figures are in `app/src/analytics/stock.ts` (`stockAge`, `stockByLocation`), tests in `app/src/analytics/__tests__/stock.test.ts`.

## What belongs here

- **Consignment:** stock a stockist holds but the business still owns (Purveyr, Asero, Open Door…).
- **Own storeroom:** stock the business holds somewhere Shopify doesn't track.
- **Not here:**
  - Goods in production or in transit: they are production runs (Production page).
  - Wholesale stock: the shop bought it, so it isn't the business's.
  - A storeroom that *is* a Shopify location (for example "Business Address"): Shopify already counts it. Entering it again would count it twice.

## Each location

- **How sure the figure is:** `COUNTED` (a count or stockist report), `ESTIMATE` (worked out, for example deliveries less reported sales), or `NO_COUNT`.
- **As of:** the count or report date. Leave it blank if unknown.
- **`NO_COUNT` means unknown, not zero.** The location is listed as "units unknown" and adds nothing to the totals.
- **Lines:** a product, units and unit cost in dollars.
  - A line linked to a Shopify product takes that design's age band.
  - An unlinked line (not in Shopify) is "age unknown".
  - The line's unit cost wins over Shopify's. With no cost on the line, Shopify's cost is used; with neither, the units aren't valued.

## Where it shows

- **Stock at cost tile:** total = Shopify + owner counts. The sub-line says how much is at stockists and how many locations aren't counted.
- **Stock by age:** the units are added to their design's band, and each item says how many are at stockists.
- **Where the money sits → by location:** owner locations appear after the Shopify ones, each labelled with its kind and how sure the figure is. Uncounted locations come last.
- **Not in run-out dates, sales at risk or the size checks:** the webstore can't sell this stock.

## Source

The first entries (6 Dec 2026) came from the company accounts workbook's "Inventory by product" tab, which also notes the assumptions behind each count. Patricia's house was left out: it is Shopify's "Business Address" location, so Shopify already counts it. Its manual count (102 units on 19 Nov) differs from Shopify (116).
