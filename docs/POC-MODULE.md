# POC (Proof of Concept)

## Confirmed workflow

The owner confirmed the POC name, planned start and end dates at creation, explicit manual start, elapsed-time graphics, existing customers and leads/prospects, creation from Lead/Deal/Quotation/Sales Order, and in-app reminders one day before and on the due date. POC follows the existing CRM design and is a separate option below Tasks.

Create a POC manually by selecting a customer or lead, a vendor from Brand Master, title, expected start, planned end, optional description and assignee. The creator is the default assignee. SUPER/ADMIN/MANAGER with assignment permission may assign someone else in the same branch. Voucher actions prefill and lock the source identity, retain the originating record reference and do not create customers or sales documents.

States: Planned → In Progress → Completed. Start POC records the actual start timestamp. The progress ring grows from actual start to the end of the planned end day in Asia/Dubai, caps at 100%, and never completes the POC automatically. Completion freezes the time graph at the actual completion timestamp; early completion may therefore display less than 100% elapsed.

Complete POC requires customer feedback, whole-number closing probability from 0 to 100, and either a future/today Dubai closing date or explicit Unspecified. Unspecified hides the picker and stores a null closing date. POC completion does not mark a deal Won or create an order. Comments remain available, attributed, timestamped and safe to retry. Start, date edits and completion use revision checks and transactional history.

Expected dates can be edited before starting; planned start is locked once started. Unchanged overdue dates remain valid during unrelated edits; changed dates must be today or later. Completed outcome fields are locked in this first increment. Comments may still be added. Permanent deletion and reopening are not exposed.

## Permissions and reminders

POC has configurable view/create/edit/assign permissions and OWN/ALL scope. Until explicitly configured, existing task permissions determine POC access after user overrides: ADMIN/MANAGER can view branch POCs, AGENT/ENGINEER assigned POCs only. Assignment also requires SUPER/ADMIN/MANAGER. Source records and customer/lead visibility are independently checked. Branches cannot be changed through POC edits.

The local server checks reminder deadlines every minute and on startup. Notifications go to the active assignee through the existing in-app notification system; clicking one opens the POC. Persistent keys prevent duplicate reminders across retries/restarts/workers. End-date edits establish a new deadline; completed POCs stop reminders. Due reminders missed during downtime are caught on startup, while past day-before alerts are not sent retrospectively. No email or WhatsApp reminders are sent. The local server must be running for notification delivery.

## Storage and verification

Additive migration: `20261023000000_poc`, adding poc, pocevent and pocreminder tables with foreign keys and indexes. Existing migrations and business records remain intact. Before deployment, a local SQL/schema backup and business-record inventory are recorded in `loope-crm-backend/.local/poc-backup.json` pointing to a unique backup folder.

Validation: frontend build; backend regression tests; disposable-MySQL schema agreement, all source types, customer/lead capture, branch/assignment and explicit permission denial, stale/concurrent Start, comment replay conflicts, completion outcomes, unchanged overdue edits, duplicate-safe reminder scheduling, and no automatic commercial conversion. Browser acceptance covers manual capture, Start, graph, comments, edits, both completion date modes, all four source launch buttons, source identity locking and mobile width. Test databases and records are removed after checks; live verification does not create sample POCs.

The underlying task module remains available. POC is designed for additional fields/workflows later; this increment does not add inventory allocation, supplier purchasing, attachments, cancellation or reopening.
