# 0030. Fuel stock streams, the stock balance, and a model layout fallback for spreadsheets

- Status: Accepted
- Date: 2026-12-06

## Context

The Detailed Procedure, 5(8)(ii), defines fuel activity data as received − moved out +
opening stock − closing stock. The calendar had no stock streams, so the desk review could not
check consumption against stock movement, and rule `MB001` always received an empty list.
Worse, the extractor's rules placed a label such as "Coal receipts" or "Coal opening stock" in
`coal_quantity`, the consumption stream, and the legacy key `coal_stock_receipts` was aliased to
it. Receipts and stock were being counted as consumption.

The spreadsheet reader found a table only when a header row within the first 60 rows scored
highest and fit a layout. A sheet whose best-scoring row was a caption, whose header sat lower,
or whose date column had an unfamiliar heading failed with `layout_not_recognized`.

## Decision

1. **Stock is not production.** A new category `fuel_stock` holds four streams per solid fuel
   (coal, imported coal, petcoke): `<fuel>_opening_stock` (aggregation `first`: April's figure),
   `<fuel>_receipts` (`sum`), `<fuel>_transfer_out` (`sum`), `<fuel>_closing_stock` (`latest`:
   March's figure). A missing April or March leaves that annual figure empty rather than
   taking another month's stock. Consumption stays on `<fuel>_quantity`.
2. **The extractor's rules choose the figure by a kind token** within a fuel family: GCV first
   ("GCV as received" is a GCV), then opening, receipt/purchase, moved out/sold, closing,
   consumption. A label without a token takes a stock kind from its sheet title ("Imported coal
   receipts"). Two kinds, a bare "stock" or "balance", or a fuel without stock streams leave the
   label for the Mapper_Agent. A stock label never lands in consumption by rule.
3. **The calendar desk review gets a Fuel Stock Balance tab** computed by
   `computeStockBalances` in `backend/domain/calendar/stockBalance.ts`: per fuel, per month and
   for the year, implied consumption against recorded consumption, graded with MB001's bands,
   plus month-to-month opening/closing continuity.
4. **MB001 is fed** from the committed annual facts (`coal.openingStock` and the rest) and
   subtracts moved out. It stays silent for a fuel with a missing or doubled figure.
5. **The spreadsheet reader tries more**: up to five header candidates in score order, a
   200-row scan, and a units row under the header.
6. **When no sheet is readable by rule, the Layout_Agent proposes the layout**: a header row and
   column letters for sheets that hold numbers. `plan_from_proposal` checks the proposal
   against the sheet (cells exist, period headings parse) and drops it otherwise. The existing
   readers take every value from its cell. Each reading carries `llm_layout`, needs review and
   is capped at the model confidence of 0.7. With no key, no fitting proposal, or the pro forma
   layout requested, the request fails as before.

## Consequences

- Code still computes every number. The model's output is a row number and column letters,
  which never enter a calculation.
- The bands (0.5%, 2%), zero for an unrecorded moved out, and the three-fuel scope are product
  policy, recorded in the regulatory register, section 10.
- Unreadable sheets with numbers now cost one model call. Notes and cover sheets do not.
- A label that used to map silently to consumption ("Coal stock") is now unmapped and goes to
  the Mapper_Agent or the reviewer. This is intended.
- The legacy alias `coal_stock_receipts` now resolves to `coal_receipts`.
