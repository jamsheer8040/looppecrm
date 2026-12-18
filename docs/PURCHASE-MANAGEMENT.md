# Purchase Management

Implemented for local testing on 4 November 2026, using the existing CRM components and navigation.

## Confirmed scope

- Separate, branch-specific Supplier Master: name, contact person, email, phone, address and active flag.
- Manual purchase orders or creation from a Sales Order.
- Approval by SUPER, ADMIN or MANAGER.
- Partial and full goods receipts, outstanding quantities and permanent history.

## Workflow

Purchases → Suppliers to create a supplier, then New Purchase Order. Alternatively use Create Purchase Order on a Sales Order. Sales Order line descriptions and quantities are copied; purchase cost starts at zero because sales prices are not purchase costs. Product Master selection prefills its unit cost; manual items are also supported.

Drafts can be edited and submitted. Pending approval can be approved or returned to draft with a reason. Approved purchases accept receipts. A partial receipt leaves the remaining quantities open; receiving all quantities marks the order Received. Cancellation requires a reason and is available only before any receipt; cancelling an approved purchase requires approval authority. No permanent deletion or receipt reversal is provided.

New purchases use a company-wide yearly number sequence, `PO-YYYY-00001`, using the Dubai calendar year. The creation form shows a read-only next-number preview; the final number is allocated transactionally on save, with the unique database index and fresh-transaction retries protecting simultaneous saves. Opening or cancelling a form does not consume a number. Existing PO numbers are retained; cancelled saved purchases retain their number. The draft editor displays its saved number.

An optional Quote Ref field beside PO Number accepts up to 200 characters. It is saved with the purchase, editable or clearable on drafts, and shown in Purchase Details. Existing purchases have a blank reference. Migration `20261104010000_purchase_quote_ref` adds the nullable field.

The purchase list is a detailed table with PO/date/creator, supplier, quotation and sales-order references, expected delivery, status, receipt progress, amount and tax. The right-side Actions column stays visible during horizontal scrolling. Edit opens a draft editor directly in the list and refreshes the row after saving; non-draft Edit is disabled under the existing approval policy. PDF downloads are available to users allowed to view that purchase, using the authenticated `/api/purchases/:id/pdf` endpoint. PDFs use snapshotted supplier details and include branch, PO/status, dates, references, item costs/tax, totals, notes and page numbers, with repeating table headers. PDFKit and an embedded DejaVu Sans font generate the file without an external conversion service.

On 5 November 2026, the PDF layout was mapped to the supplied Looppe invoice reference. The embedded logo was extracted from that document; company name/address/phone/TRN/website are recorded in `assets/purchase-issuer.json`. The layout uses the reference's teal rule, company heading, supplier/PO metadata columns, dark item header, VAT amount column, amount in words, highlighted total, notes panel and page footer. Invoice-specific payment requests, bank details and supply-date clauses are not copied into the purchase order. Quote Ref, expected delivery, status and optional Sales Order reference use actual PO values. Existing sequential numbering and PDF access checks are unchanged. Sample: `output/pdf/purchase-order-format.pdf` at workspace root; one-page and four-page rendering/text checks passed along with the purchase browser integration suite.

## Email draft

Email beside PDF opens a prefilled composer. From is the authenticated user's current email (locked and resolved again on the server); To defaults to the current Supplier Master email and can be entered if missing. Subject and body include the PO number, Quote Ref when present, expected delivery, total and user signature, and are editable before download. Download Email Draft creates an Outlook-compatible `.eml` with `X-Unsent: 1`, UTF-8 content and the current PO PDF attached. Open that file in a configured email app to review and send; the sender account must exist in that app. This workflow was explicitly selected instead of direct CRM sending. Downloading a draft does not send an email or mark the PO as sent. No SMTP credentials are required or stored. Preview and draft endpoints enforce the same parent purchase visibility/branch scope as PDF downloads, reject sender overrides and validate message headers and recipient input.

**Open Email App** now uses the installed Windows helper to open the prepared message and PDF directly in classic Outlook. A two-minute single-use ticket hands off only that draft; user session credentials are not exposed to Windows. Outlook's matching sender account is selected explicitly, and the compose window is displayed without sending. When classic Outlook automation is unavailable, the helper opens the `.eml` in the default email app. The download fallback remains available. Install per computer/Windows user; see `tools/email-helper/README.md`. The helper has been validated against the real API in no-GUI validation mode; email delivery is performed only after the user reviews and sends in their configured email app. Backend suite: 315 passing tests.

Supplier details are snapshotted on draft save so later master edits do not rewrite approved order details. Quantity is a positive integer, matching existing sales order quantities. Prices and tax rates accept two decimal places; totals are calculated on the server using decimal arithmetic and per-line tax rounding. Currency defaults to AED; each purchase uses one currency. Dates are Dubai calendar dates.

Goods receipts are purchase fulfilment records. This version does not add stock balances, stock valuation, supplier bills, payments or automatic changes to sales-order delivery status. Existing customer, sales, POC and task records remain independent.

## Access and consistency

The `purchases` permission group has view, create, edit/submit, approve/return, receive and manage-suppliers actions, plus OWN/ALL scope. SUPER has full access. ADMIN and MANAGER default to all purchase actions within assigned branches. Other roles start without purchase access and can receive explicit permissions; the server still restricts approval to the three confirmed roles. OWN scope limits purchase orders to their creator. Supplier records are shared within a branch with separate management permission.

Mutations use revision checks and transactional updates. Concurrent actions cannot both apply against the same revision. Receipts use a request key and payload fingerprint so retries do not duplicate quantities; altered payloads using the same key are rejected. Receipts cannot exceed an item's remaining quantity or target another purchase's items. Financial totals and received quantities are never accepted directly from clients.

## Verification and deployment

- Backend test suite: 311 passing tests.
- `test/integration/purchase.mysql.js --browser`: isolated disposable MySQL database; all migrations and schema comparison, access boundaries, approval races, partial/full receipts, idempotent retries, over-receipt checks, supplier snapshots and Sales Order linkage.
- Edge browser: supplier creation, purchase creation/editing/submission/approval, partial/full receipts, Sales Order shortcut, mobile layout and JavaScript errors.
- Frontend production build passed.
- Additive migration: `20261104000000_purchase`.
- Local backup pointer: `loope-crm-backend/.local/purchase-backup.json`; backup contains SQL, pre-change schema and existing record counts. No test purchase or supplier is inserted into the live database by the integration suite.

Runtime uses the established local supervisor. Refresh the browser after deployment to load the Purchases navigation item.
