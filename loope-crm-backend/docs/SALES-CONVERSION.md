# Sales-order conversion and quotation Sent markers

Lead revamp increment 3 (plan step 6), implemented 24 November 2026 for local testing.

## Sales-order conversion

`PATCH /api/quotes/:id/convert-to-order` now requires the `quotes.convert_order` privilege. AGENT users may convert only quotations on deals they own, the same rule the quote list and detail endpoints already use.

One database transaction does all of the following:

1. **Claims the quotation.** `quote.orderedAt` is set with a conditional update (`status = ACCEPTED AND orderedAt IS NULL`). A second click, a network retry or a simultaneous request gets 409 and creates nothing.
2. **Checks the lead.** The lead must be in the quotation's branch, and Lost or Archived leads must be reopened first.
3. **Creates or reuses the customer.** If the lead already has a customer, that customer is reused and set to APPROVED. A customer belonging to another branch is refused. Otherwise one APPROVED customer is created from the lead. Leads, deals and quotations still never create customers on their own.
4. **Creates the sales order** with the existing items and execution stages.
5. **Marks the lead Converted** the first time only:
   - sets `lead.convertedAt` and `lead.convertedOrderId`;
   - clears the pending follow-up date;
   - moves Follow Up to Qualified (other stages are kept);
   - writes a `SALES_ORDER` stage-history row and a "Converted to Sales Order" activity.

   The write uses the lead revision check, so a lead edited at the same moment rolls back the whole conversion, including the customer and the order. Later orders for an already converted lead leave the original conversion untouched.
6. **Marks the deal Won**, as before.

If any step fails, nothing is saved: no customer, no order and no lead change.

## Converted leads

- The lead list (`GET /api/leads`) and every Kanban column exclude converted leads by default. Add `converted=true` to list them. The Leads page has an **Active leads / Converted** filter in List view.
- Converted leads show a green **Converted** badge instead of the stage selector. The detail page links to the sales order and hides Schedule follow-up, Log follow-up and Reopen.
- The server refuses stage, schedule or closure changes on a converted lead, including through edit, drag/drop and follow-up endpoints. Contact details, notes and assignment can still be edited. Cancelling an order does not reactivate the lead; any route back to active lead work needs a separately approved action.
- Lead history, contacts and attachments are kept.

## Quotation Sent markers

- `POST /api/quotes/:id/sent` with `{ channel: EMAIL | WHATSAPP | IN_PERSON | OTHER, note?, requestKey }` requires `quotes.edit`, branch access, and deal ownership for agents.
- A quotation can be marked Sent when it is APPROVED or ACCEPTED, or DRAFT with no approval needed. Pending-approval, rejected and expired quotations are refused.
- Each mark adds one `quoteevent` row (type `SENT`) and sets `quote.sentAt` and `sentById`. Retrying with the same `requestKey` returns the saved result without adding a second event. A quotation changed after it was loaded returns 409.
- Editing a quotation, or recalling it to Draft, clears the current Sent marker and records a `SENT_MARKER_CLEARED` event. The badge always describes the current content, and earlier events stay in the history.
- Marking Sent does not change the quotation status or the lead stage, and does not imply delivery, acceptance or payment. Downloading the PDF does not mark a quotation Sent.
- The interface shows a **Sent** badge on the quotation page, the quotation list and the lead's Quote History. The quotation page also has a **Mark as Sent** dialog and a Sharing History card.

## Migration

Migration: `prisma/migrations/20261124000000_sales_conversion`. It only adds new columns, a table and indexes, and then backfills existing data:

- quotations that already have a sales order get `orderedAt` from their earliest order;
- leads whose customer already has a sales order get `convertedAt` and `convertedOrderId` from the earliest order;
- for those leads, a pending follow-up is cleared (Follow Up becomes Qualified), with a `SALES_ORDER_BACKFILL` stage-history row written before the change.

No records are deleted.

Back up the database first, then apply with `npm run db:deploy` or `npm run db:init`. The new code reads the new columns, so deploy the migration before restarting the API on this code. The schema change before this increment is saved at `.local/backups/sales-conversion/schema.prisma`.

## Validation

- 326 backend tests pass, including 11 new tests in `test/sales-conversion.test.js` covering the conversion, retry and concurrency guards, rollback, reuse, branch and owner checks, the converted-lead lock, Sent marker rules and the list filter.
- `prisma validate` passes, and the frontend production build succeeds.
### Local deployment (24 November 2026)

1. **Backup.** `node scripts/backup-sales-conversion-local.js` saved a dump and record counts to `.local/backups/sales-conversion-2026-11-24T07-39-46.316Z`: 7 leads, 3 customers, 3 deals, 2 quotations, 2 orders, 37 stage-history rows.
2. **Rehearsal.** `node test/integration/sales-conversion.mysql.js` restored that backup into a disposable database and applied the pending migration. Schema drift was zero. It checked the backfill (2 leads Converted, 1 schedule cleared with history, 2 quotations claimed) and that no record counts changed. It then ran live checks on real MySQL: Sent replay, two simultaneous conversions of one quotation (exactly one order and one customer, with a 409 for the loser), the Converted filter and lock, and rollback of a refused conversion. The disposable database was dropped afterwards.
3. **Applied to `crm_local`** with `prisma migrate deploy`. Schema drift was zero. Record counts were unchanged, and stage history went from 37 to 38 rows.
4. **Browser check** against the compiled frontend:
   - the Active leads list shows 5 leads and the Converted filter shows the 2 converted ones;
   - the converted lead page shows the badge, a link to SO-2026-0002, "Converted" in the Next Follow-up card, and no follow-up actions;
   - Mark as Sent on QT-2026-0002 showed the Sent badge, the "Mark Sent Again" button, a Sharing History entry, and the Sent badge in the lead's Quote History. This left one real Sent event, with the note "Browser test of the Sent marker", on that local quotation.
5. **API checks:**
   - rescheduling a converted lead returns 400 and leaves its revision unchanged;
   - the Qualified Kanban column excludes the converted lead.

`npm run local:start` could not be used. Its saved LAN address (172.16.10.190) is no longer assigned to this computer, `control.json` is stale from an earlier session, and another application holds port 5000. For the check, MySQL ran on its usual loopback port 3319 with the same data directory, the API on 127.0.0.1:5005 and the frontend on 127.0.0.1:3196. The runner's files were not changed.

## Still pending in the revamp

Requested-product selection, separate list/detail access scopes, spreadsheet import/export, due-queue dashboards and reporting, and the review of direct customer creation (it still creates a Qualified lead record behind each customer).
