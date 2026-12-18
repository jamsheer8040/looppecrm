# Lead management revamp: analysis and implementation plan

Prepared 22 October 2026. Status: 15 business decisions approved; integration into the existing CRM design confirmed. First implementation increment completed: lead identity/capture foundation. The separate mockup is superseded; remaining increments are pending.

## Inputs and interpretation

Reviewed the user-supplied Markdown functional reference and all 22 PDF pages, then compared the requirements with this workspace's Nuxt screens, Pinia store, Express services/routes, Prisma schema, permission definitions, and connected sales workflows. The PDF and Markdown describe substantially the same reference application.

The references describe another application's behavior, examples, recommendations, and known gaps. Their references to tenants, Developer roles, integer IDs, service catalogs, `/api/v1`, legacy Won conversion, commission, and historical migration scripts are not instructions to replace this CRM's architecture or evidence those features exist here. This plan adapts the business requirements to the current branch-based CRM, string IDs, `/api`, existing roles, products, and deal-based quotations.

Sources:

- `C:/Users/Looppe/Downloads/Lead_Management_Functional_Reference.md`
- `C:/Users/Looppe/Downloads/Lead_Management_Functional_Reference.pdf`

## Decisions confirmed by the owner

| Decision | Agreed behavior |
| --- | --- |
| Lead stages | New, Contacted, Qualified, Follow-up, Lost, Archived. Lost remains distinct from Archived. |
| Customer creation/linking | For the lead sales journey, create or link the customer when converting to a sales order. A lead, deal, or quotation alone must not create a customer. |
| Duplicate phone numbers | Block duplicate normalized phone numbers within a branch. The same number in a different branch is permitted, subject to branch access. |
| Requested offering | Use existing products and brands. Do not introduce a service catalog. |
| Commercial journey | Preserve Lead -> Deal -> Quotation -> Sales Order. No new direct lead-to-quotation workflow. |
| Default assignment | Assign a newly created lead to its creator. Allow authorised reassignment. Creator remains immutable. |
| Sales-order conversion outcome | Show a Converted badge, clear pending follow-up and scheduling fields, and remove the lead from active lead and due-follow-up queues. Preserve the lead and its history. |
| Lost/Archived reopening | Require a reason for closure; users authorised to reopen the lead may do so, with previous reasons and history preserved. Reopening is not restricted to SUPER/ADMIN by default. |
| Follow-up scheduling dates | Today or future dates only, evaluated in Asia/Dubai. Actual completed-contact timestamps may be historical but cannot be in the future. |
| Sales staff record access | Ordinary sales staff may view/edit only leads currently assigned to them. Creating a lead does not retain access after reassignment. Supervisory access is configured separately within authorised branches. |
| Assignment defaults | SUPER, ADMIN and MANAGER may assign/reassign eligible leads by default, subject to their branch access and lead-assignment permission. |
| Quotation sharing | Staff explicitly mark a quotation Sent after sharing it. Downloading a PDF does not set the sent marker or imply delivery. |
| Import failures | Reject the entire import if any row is invalid or duplicates a normalized phone within the branch. Show row errors; save no partial records. |
| Permanent deletion | Disabled for every role, including SUPER. Use Lost or Archived for closure and retain history. |
| Follow-up attachments | One optional PDF/JPEG/PNG/WebP file up to 10 MB, downloadable only by users with detail access to the parent lead. |

Existing role-default management policy remains SUPER and ADMIN, as previously agreed. No reference-only Developer or portal role is introduced.

## Main findings in this codebase

| Area | Current implementation | Required change |
| --- | --- | --- |
| Capture | Company required; phone optional; optional first/last names, brand, location, source and notes | Add Person/Company classification, consistent display identity, required normalized phone, and optional requested product. Preserve useful existing fields. |
| Customer boundary | `lead.service.createLead` creates an UNAPPROVED customer immediately; `customer.service.createCustomer` creates a synthetic lead | Remove automatic customer creation from lead capture. Decouple customer identity from a compulsory lead and review direct customer creation so it does not silently manufacture enquiries. |
| Stages | NEW, CONTACTED, QUALIFIED, LOST, ARCHIVED; dedicated status action has a transition map | Add FOLLOW_UP and centralize stage rules across create, edit, drag/drop, conversion and integrations. General edit currently uses a separate path. |
| Follow-ups | General activities have scheduledAt/completedAt, with no single pending lead schedule or dedicated completed-contact model | Add one pending date per lead, completed contact records, schedule concurrency control, and transactional outcome handling. |
| Audit | Creation and status messages share the generic activity timeline; lead has no creator column | Add immutable creator, structured stage history and important-change audit. System notes must not count as completed contacts. |
| Permissions | Lead CRUD mainly uses authentication, branch checks and an AGENT ownership rule; configured granular lead actions are not consistently applied | Enforce action and record scope centrally. Add separate list/detail access without weakening branch checks. |
| Phone uniqueness | Phone is optional and has no database uniqueness constraint; create controller's P2002 response is not an actual phone uniqueness rule | Normalize consistently and enforce a database unique key on `(branchId, normalizedPhone)` to close concurrent-create races. |
| Customer relationship | `customer.leadId` is required and unique; customer timelines and order lookup assume a single origin lead | Add an explicit customer reference on leads and adapt consumers to the customer relationship. Preserve origin/provenance during migration. |
| Quotations | Quotations require a deal; approval states exist, but there is no sentAt field | Keep deal and approval behavior; add a separate sent marker/action and permission-filtered lead quote history through related deals. |
| Sales-order conversion | Accepted quotation conversion already creates/promotes a customer within a transaction | Make this the authoritative lead-to-customer boundary, with reuse, valid ownership and retry protection. Remove earlier customer creation. |
| List/board | List has server pagination and search already. Kanban groups the same current page of 20 rows | Keep pagination; add true stage totals and independent board loading so columns do not imply that one page is the complete pipeline. |
| Import/export | No lead workbook template, preview/confirm or Excel export route in the reviewed lead API | Implement bounded, permission-aware workbook import and full filtered export. |
| Reporting | Existing dashboard/report counts cover existing stages and lead-to-deal conversion | Add Follow-up/Lost/Archived semantics, due queues and distinct deal/order conversion metrics using the same record access rules. |
| Automation | Lead-created handler attempts a welcome WhatsApp message; deal/conversion services also write lead status directly | Inventory these writers. Route them through shared lifecycle rules and make outbound behavior explicit/configurable so revamp testing does not send unexpected messages. |

Primary source areas: `loope-crm-backend/src/services/{lead,activity,customer,conversion,deal,quote,dashboard,report}.service.js`, lead and conversion routes, `src/constants/permissions.constants.js`, `src/utils/permissionMap.js`, `prisma/schema.prisma`, and `loope-crm-frontend/{pages/leads,components/leads,stores/leads.store.ts}`.

## Target user experience

Extend the current lead module in place. The owner explicitly wants the approved functions incorporated into the existing design, rather than a replacement workbench. The earlier standalone mockup does not define the implementation layout.

- Retain the existing sidebar, header, branch selector, navigation routes, page spacing, typography, CRM colors, table/card styles, List/Kanban toggle, and New Lead action.
- Keep the current table and existing Created, Name, Company, Brand, Phone, Status, Score and Assigned To information. Add the B2B/B2C and Quote Sent/Converted indicators within existing identity/status cells. Show requested-product context within the existing brand/offering area and add a Next Follow-up column using existing table styling.
- Extend the current filter bar with due-state, source/product and Converted filtering as needed. Converted is a record-outcome filter, not a seventh working Kanban stage. Retain existing search, brand/assignee controls, Reset and pagination. Do not add the mockup's queue-tab strip or a new metric-card row to the lead page.
- Retain existing Kanban columns/cards, widths, collapse behavior, scrolling and drag/drop. Add Follow-up as the sixth working stage, due information and badges. Use server totals and independently paged stage data rather than the list's current page. Date/reason dialogs use the current modal design.
- Retain the detail page's current main/sidebar layout, Contact Information, Activity Timeline, Assignment, Quick Actions and Associated Deals sections. Add follow-up scheduling, creator information, stage/contact history and related quotation/order references within these sections or matching UiCard sections where necessary. Do not adopt the mockup's alternative split/stacked page layouts.
- Extend the existing create/edit modal with Company/Person, required normalized phone, requested product and authorised assignment using its current field grid, controls, error area and footer. Preserve existing brand/location/industry fields. New records default to Company.
- Keep general internal activities separate from completed follow-ups even when displayed in the same timeline. Reuse the existing activity entry style and modal components; completed-contact counts exclude system/internal notes.
- Place Import/Export beside existing header actions using UiButton. Use UiModal, UiTable and the existing error/notification conventions for preview and validation. Do not introduce a second component library or new theme.
- Add due/overdue reporting to the existing dashboard/report surfaces using their established components. Label count/filter semantics; no fabricated trend percentages.
- Remove permanent-delete controls as explicitly approved. Lost/Archive/Reopen actions replace deletion within the existing action areas.

### Existing-screen integration map

Paths below are relative to `loope-crm-frontend/`.

| Existing screen/component | In-place extension |
| --- | --- |
| `pages/leads/index.vue` | Preserve page/header/filter/table/pagination structure; add required tags, next-date column, permission-aware actions, due/Converted filters, sixth stage, and import/export entry points. |
| `components/leads/LeadFormModal.vue` | Extend the current UiModal and field grid with type, shared phone validation, requested product and authorised reassignment. Keep existing footer, loading/error behavior and useful fields. |
| `components/leads/LeadCard.vue` | Keep current card appearance and conversion action; add type, Quote Sent and due-date context. Preserve score and owner placement. |
| `components/ui/UiKanbanColumn.vue` | Reuse existing column/collapse/scroll behavior. Supply correct server totals and stage loading through the lead module; avoid changing unrelated boards. |
| `pages/leads/[id].vue` | Retain current two-column layout and section order; extend assignment, quick actions and associated sales records; include next follow-up and structured history with current UiCard/timeline styling. |
| `components/leads/ActivityFormModal.vue` | Preserve internal-note/activity capture. Add a distinct completed-follow-up dialog built with the same UiModal/UiInput/UiSelect/UiButton patterns, with actual time, outcome, next date and optional attachment. |
| `stores/leads.store.ts` | Add schedule/contact/history/board/summary/import actions and consistent refresh behavior behind the existing screens; preserve routes and branch selection. |
| `components/ui/UiBadge.vue` and existing CRM badge styles | Extend Follow-up, Quote Sent and Converted variants with existing CRM tokens. No palette, typography or global component restyling. |
| Existing quote/deal/order components | Keep the current sales journey and quote builder; add Mark Sent and conversion outcome feedback at their existing action points. |

New schedule/reason/follow-up/import dialogs may be introduced when needed, but they must be composed from the existing UI components. Functional additions must not turn into an application-wide layout redesign.

## Business rules to implement

### Identity, sources and duplicate prevention

Use one phone normalization and validation policy for manual create/edit, import, integration capture and WhatsApp links. Normalize supported UAE mobile variants to the same international value. Require an explicit international form for other countries when a local number cannot be interpreted safely. Store display/original input separately if needed.

Proposed shared limits: display name/contact person 150 characters, phone input 20 characters, email/business-source label 100 characters, general notes 20,000 characters, closure/contact notes 5,000 characters. Validate email shape and calendar dates on the server as well as in forms/import. Server-stamp creator, audit/scheduling timestamps and conversion metadata. Ordinary edits cannot transfer a record to another branch or overwrite these protected fields.

Duplicate checks include Lost and Archived records: archiving must not silently free a phone for another enquiry. Updating a lead's own unchanged phone succeeds. A duplicate lookup reveals record details only if the user can view them. Concurrent equivalent creates must yield one success and one controlled duplicate response, not two rows or an internal error.

Do not copy the reference's `0000` duplicate exemption: it contradicts the owner's selected strict per-branch policy. Reject placeholder contact numbers. A later repeat enquiry with the same phone must use the existing lead and its commercial history unless the owner changes this policy.

Keep capture mechanism separate from business source. Existing MANUAL/WHATSAPP/IMPORT/WEB values describe capture; Website/Referral/Meta Ads/etc. describe attribution. Add a validated business-source field with an initial defined set and preserve old capture values; a fully configurable source master can follow later if needed.

### Lifecycle and follow-ups

Recommended defaults for details not explicitly decided by the owner:

- All stage changes use one policy; allow intentional backward movement between active stages while retaining milestones/history. As confirmed by the owner, reopening Lost or Archived is explicit, permission-controlled and audited, with history preserved.
- Follow-up requires a valid calendar date. Lost and Archived require a nonblank reason of at most 5,000 characters and clear the pending schedule. Lost means a lost opportunity; Archived means removed from active pursuit. Never map Lost to Qualified.
- Completed contacts use Call, WhatsApp, Meeting or Email, actual event timestamp, nonblank outcome notes up to 5,000 characters, and optionally one supported attachment. Internal system notes remain separate.
- Completing the current schedule with a next date records one contact and remains in Follow-up. Without a next date it records one contact, becomes Qualified and clears scheduling fields.
- An unscheduled contact without a next date leaves the current active stage unchanged. With a next date it schedules Follow-up. Lost/Archived records must be reopened before new contact logging.
- Follow-up dates use Asia/Dubai calendar dates; actual contact times are stored as UTC timestamps. Reject future contact times. Due means today or earlier in Asia/Dubai; refresh the displayed business date without requiring a reload.
- As confirmed by the owner, scheduling requires today or a future date in Asia/Dubai. Historical completed-contact dates remain valid; past pending dates cannot be newly scheduled through manual entry or standard import. Previously scheduled dates can naturally become overdue.
- Preserve the server scheduling timestamp when resubmitting the unchanged date. Store a schedule version/revision in addition to the date, so moving a schedule away and back to the same date cannot let a stale client complete it.
- Activity creation, schedule completion/replacement, stage update and stage-history entry are one database transaction. Require an idempotency key so a network retry does not create a second contact. Return 409 for stale schedule revisions or conflicting repeated payloads.

Stage history is not the full audit log. Also record assignment changes, significant contact edits, conversion and reasons for closure/reopening.

As confirmed by the owner, permanent lead deletion is disabled for all roles, including SUPER, whether or not downstream records exist. Remove delete controls from lead screens and reject legacy DELETE requests without removing any lead, contact history or attachment. Use Lost or Archived for closure. Hide/disable the lead-delete capability in role settings and ignore any stale configured delete grant; retain compatibility when parsing old permission matrices without granting deletion.

### Customer and commercial boundaries

Preserve the existing deal-based quotation flow. Creating a lead, creating a deal, sending a quote, accepting a quote or logging a contact must not create a customer or sales order on its own. Accepted-quotation conversion creates/reuses a same-branch customer and creates the sales order together, recording conversion actor/time and the originating lead/deal/quote.

Retrying the same conversion must return the existing result or a clear controlled conflict, without duplicating the customer or order. Customer ownership/account manager is separate from lead assignment; retain an existing customer's owner and validate any new selection at conversion. Do not silently invent an owner or derive commission entitlement from lead activity.

The six chosen working stages have no Won stage. The owner confirmed that sales-order conversion shows a Converted badge, clears pending follow-up/scheduling fields and removes the lead from active lead and due-follow-up queues. Perform these changes in the same transaction as successful order/customer conversion. Preserve the lead and its stage/contact history; conversion is a completed sales outcome, not Lost or Archived. Represent converted completion explicitly so a record cannot remain an ordinary active Follow-up lead with no date. Converted records remain accessible through an explicit Converted filter/history view, subject to permissions. Define lead-to-deal and lead-to-order conversion separately in reporting. Order cancellation must not silently recreate a lead schedule; any return to active lead work needs a separately defined, authorised action.

Keep existing quotation approval states. Add `sentAt`/`sentById` and an authorised Mark Sent action rather than replacing approval states with the reference's state enum. As confirmed by the owner, staff use this action explicitly after sharing; PDF download alone never marks Sent. The action records manual sharing, not delivery. An editable quotation revision clears its own current sent marker; immutable audit/history preserves prior sharing. Other sent quotations can keep the lead's badge present. Accepted quotations remain protected by quotation policy.

## Proposed data changes

Use additive, reviewed migrations after `20261022000000_initial_baseline`; never rewrite the applied baseline or reset the local test database.

| Entity | Proposed additions/changes |
| --- | --- |
| lead | Nullable legacy-safe leadType; immutable createdById; normalizedPhone; optional requested product; business source; nextFollowUpDate (DATE); followUpScheduledAt; schedule revision; record revision; closure reason; customerId; conversion actor/time. Keep existing assignedToId, branchId, company/contact and useful catalog/location fields. |
| lead_status | Add FOLLOW_UP; preserve existing LOST and ARCHIVED values. |
| lead status history | Lead, previous/new stage, actor, action source, closure reason, timestamp. Initial history at capture. |
| completed lead follow-up | Lead, channel, occurredAt, notes, actor, optional attachment reference, idempotency key/payload fingerprint, createdAt. Keep generic activities for system/internal notes. |
| protected attachment | Metadata and a private persistent file reference for the initial local deployment, accessed only through the authenticated parent-scoped download endpoint. Include private storage in backups; object storage can follow for hosted deployment. Never serve contact attachments through public `/uploads`. |
| lead audit | Important field changes and actor/time with appropriate retention and read permissions. |
| customer | Decouple from required one-to-one lead origin; allow lead.customerId links and preserve original acquisition provenance. Adapt customer timelines, order lookup and direct customer creation accordingly. |
| quote | Separate sent marker and actor; retain deal relation and approval lifecycle. |
| conversion guard | Unique source/idempotency constraint for repeated order-conversion requests and transaction-safe order numbering. |

Indexes should support `(branchId, normalizedPhone)` uniqueness, stage/assignee/due queues, creator scopes and chronological parent histories. Inspect query plans with representative data rather than adding indexes indiscriminately.

Do not infer historical creators from assignees or convert generic notes into completed contacts. Inventory any records created since local testing began; report malformed/duplicate phones and unknown creator/type data before migration. Clean-start approval does not mean deleting newly entered test records without review.

## Permissions and API adaptation

Retain current authentication and assigned-branch boundaries. SUPER can use its established cross-branch behavior; ordinary All scope means all permitted records within authorised branch context, never unrestricted application data.

Add distinct list/detail permissions and record scopes for created, assigned, created-or-assigned, all, and none. Use lead-specific per-action scope fields with a backward-compatible mapping from existing OWN/ALL and existing boolean actions. Define migration of existing role/default/custom matrices explicitly; do not silently broaden access. Preserve separate assign, convert_deal, quote and order permissions.

Confirmed role defaults: ordinary sales staff use currently-assigned scope for lead viewing/editing. Reassignment removes the original creator's access unless another explicitly configured scope grants it. SUPER, ADMIN and MANAGER receive assignment capability by default within their authorised scope; server-side permission and eligible-assignee checks still apply. Creator history remains immutable and is not itself an access grant.

Apply the same access predicate to list, detail, stage changes, follow-ups, attachment downloads, assignment, search choices, counters, dashboard, export and related-record queries. A list-only response must omit protected notes/history. Customer/quote/order permissions are evaluated independently; knowing a lead ID is not permission to read a commercial document. Validate assignees as active internal users with access to the lead's branch.

Suggested API shape keeps `/api` and string IDs:

| Operation | API adaptation |
| --- | --- |
| List/detail/create/edit | Retain `/api/leads` routes; use bounded pagination, validated filters, allowlisted fields, consistent DTOs and shared policy. |
| Legacy DELETE | Reject for every role, including SUPER; preserve all lead data and history. Remove UI controls and disable the lead-delete grant. |
| Stage/schedule | Extend the current status action to accept conditional reason/date/revision data; optionally give scheduling its own explicit endpoint. |
| Board/summary | Add independently paged board columns and summary aggregates using the same filters/access predicate. |
| Completed contacts | Add `/api/leads/:id/follow-ups`; keep `/activities` for compatible system/internal notes rather than mixing counts. |
| Attachments | Parent-scoped authenticated download endpoint with no-store/nosniff headers and no binary in normal JSON. |
| Assignment | Dedicated lead assignment action with assign permission and eligible staff lookup. |
| Workbook | Add static template/preview/confirm/export paths before `/:id` routes. Preserve string identifiers instead of copying the reference's positive-integer contract. |
| Deals/quotes/orders | Preserve existing journey endpoints; add sent action and lead-related summary endpoints that filter related documents by their own permissions. |

Import baseline: one .xlsx up to 5 MB, 1,000 nonblank lead rows, 50 columns, reject formulas/duplicate normalized headers, validate exact calendar dates, normalize phones, validate branch products/brands/assignees, and return row errors. Phone cells remain text. Preview writes nothing; confirm reparses and validates current data and saves all rows plus histories atomically. Database uniqueness handles concurrent duplicates; one invalid row means no partial import. Do not trust previewed rows returned by the client as already validated.

Export the complete permitted filtered set, not the current page. Set an explicit 10,000-row bound with an actionable narrowing message; do not silently truncate. Revalidate supplied IDs and branch/record access. Omit detail-only fields for list-only users. Write literal cells to prevent spreadsheet formula injection. Export is not a backup of activities/attachments.

Attachment baseline: one PDF/JPEG/PNG/WebP up to 10 MB; extension/MIME/signature validation, generated storage names, permission check before parsing, private storage and cleanup on failed transactions. Runtime storage must be included in backup/restore planning.

## Implementation sequence and review gates

1. **Use the existing-design integration specification.** The owner approved the 15 business rules and confirmed the current CRM design as the visual baseline. Use the integration map above, capture existing screens for comparison, and finalize the field dictionary, stage/action table, DTOs and permission migration. The standalone mockup is not an implementation dependency or approval gate.
2. **Prepare schema and migration rehearsal.** Inventory current data; add lead identity/creator/phone/schedule/history fields and safe customer-link changes. Rehearse on a disposable database and a copy containing existing relationships. Verify phone collisions and preserve unknown provenance. Deliver migration and recovery notes.
3. **Implement core capture, access and customer boundary.** Enforce shared create/edit/assignment validation and permissions, required phone/unique key, immutable creator and initial history. Stop lead capture from creating customers. Update order conversion and customer lookup before enabling the new behavior. Gate: create a lead without customer side effects; produce exactly one customer/order at conversion.
4. **Implement lifecycle and follow-up engine.** Centralize all lead writers, stage/history transactions, schedule versions, idempotent completed contacts, private attachments and Dubai date rules. Gate: prove stale-write/retry/rollback behavior against real MySQL, including concurrent requests.
5. **Extend the existing lead screens.** Modify the current form/list/Kanban/detail components in place with accurate board totals, due controls, validation, permission-aware actions and matching loading/empty/error states. Reuse existing responsive behavior and UI components. Gate: demonstrate capture, repeated follow-ups, Lost/reopen and Archive/reopen in the existing design without losing history.
6. **Integrate quotations and sales orders.** Retain deal conversion and approval states, implement sent markers/history, order-conversion badges and atomic/idempotent customer handoff. Update customer journeys to use the new links. Gate: quote actions do not create customers; order conversion does, once.
7. **Add spreadsheets and reporting.** Implement import preview/confirm/template, protected filtered export, due/overdue dashboards and clearly defined lead/deal/order metrics. Audit automation capture for normalization, deduplication and outbound side effects. Gate: cross-branch/list-only access stays consistent across each surface.
8. **Run acceptance and release locally.** Run existing regressions plus new integration/browser scenarios; build and type-check the frontend; apply migrations only to the agreed test environment after backup. Rebuild/restart the LAN instance and demonstrate using separate admin/sales/list-only roles. Public hosting remains a separate deployment step.

Each increment should be reviewable before proceeding to the next. Do not present a new screen as complete while its server rules or customer/order dependencies are still bypassable.

## Acceptance checks

- Person/Company identity is correct; required phone and optional contact/product fields validate consistently.
- Equivalent normalized phone submissions in the same branch cannot both commit, including concurrent API calls and overlapping import/manual capture. Different branches remain independent.
- Creator is immutable; creator assignment default works; only eligible assignees can be chosen.
- Lost and Archived remain separate; reasons persist in history after reopening; neither silently becomes Qualified.
- Permanent DELETE requests are denied for SUPER and every other role, including with stale delete permission grants. UI and role settings cannot enable deletion; Lost/Archived retain all lead/contact history.
- Dates are evaluated correctly around Dubai midnight; future contact timestamps fail; unchanged scheduling does not reset progress.
- Schedule creation/rescheduling adds no completed contact. Completion adds exactly one; stale revisions and network retries cannot inflate counts.
- Failure during contact/history/schedule work rolls back the entire action; failed attachment storage leaves no claimed saved contact or public file.
- One optional supported attachment up to 10 MB is accepted; unsupported, oversized, multiple or signature-mismatched files fail. Downloads enforce parent lead-detail permissions and reject list-only, foreign-branch and mismatched-parent access.
- List-only, created-only, assigned-only and created-or-assigned access is tested independently of branch membership and commercial-document access.
- Every Kanban column count/loading result is independent of the list's current page; failed drag actions recover visibly.
- A lead/deal/quote creates no customer. Sales-order conversion creates or reuses the correct customer in the same branch exactly once, shows Converted, clears the pending follow-up and removes the lead from active/due queues atomically. Converted history remains accessible; failed conversion leaves the lead and schedule unchanged. Existing customer ownership and all old links/history are retained.
- Quote sent badge reflects authorised document sharing markers and revisions without altering lead stage or implying delivery/payment.
- Import errors save nothing; confirmation checks current data again; workbook date/phone/formula/size/row rules are exercised.
- Export includes filtered rows beyond one page, respects access scopes, and does not expose protected notes or formulas.
- Existing branch, session, user privilege, lead/deal conversion, quotation approval, order, avatar and authentication regressions continue to pass.
- Visual comparison confirms that the existing application shell, List/Kanban layout, detail-page structure and shared UI styles are preserved. All changes correspond to approved functional additions or removal of permanent deletion; the standalone mockup is not substituted for the current screens.
- Tests use isolated fixtures. No historical customer/invoice import, fabricated follow-up history, commission redesign, telephony/email integration, arbitrary task scheduler or full quotation-PDF redesign is included in this revamp.

## Delivery status

The owner approved the business rules and subsequently clarified that the module must be incorporated into the existing CRM design. This document now specifies in-place component changes. The separate interactive prototype is superseded and must not be treated as an approved replacement layout.

The first implementation increment extends the existing lead form/list/detail components with Company/Person identity, required normalized phone, B2B/B2C labels and immutable creator display. A new migration enforces phone uniqueness within a branch. Core lead privileges/assignment checks are enforced; permanent deletion is disabled; lead capture no longer creates customers; capture/status audit notes commit with their writes. See `loope-crm-backend/docs/LEAD-FOUNDATION.md` for exact delivered scope and remaining work.

Validation for this increment: 294 backend tests, real MySQL populated migration/backfill and concurrent-write/rollback rehearsal, schema agreement, and a frontend production build. The local test database was backed up before migration. The six-stage follow-up engine, private contact attachments, requested-product integration, complete customer/Converted workflow, quotation sent markers, spreadsheets and reporting remain pending. Prototype interaction checks are not evidence those pending features have been implemented.

The migrated LAN instance was restarted successfully. A live browser check confirmed the existing shell/table layout, Company/Person form labels and required phone/name validation with the current superadmin account, without adding business records.

The second increment implements the six-stage lifecycle, Dubai follow-up scheduling, completed-contact records, closure/reopening history, transaction/retry guards and private contact attachments in the existing screens. Kanban columns now paginate and count independently. The lifecycle migration has been applied to the backed-up local database. Details, evidence and remaining integration work are in `loope-crm-backend/docs/LEAD-LIFECYCLE.md`; the earlier pending-work paragraph describes the first increment only.

Owner change on 2026-10-23: remove the B2B/B2C feature from lead creation and listing. This supersedes the Company/Person classification requirement. Creation/editing now uses a neutral Lead Name without a type selector; type badges are removed from the listing and detail page, and new lead writes no longer classify a lead. Existing records remain intact.

Increment 3 (24 November 2026, plan step 6): sales-order conversion now claims the quotation atomically, creates or reuses the lead's customer in the same branch exactly once, and marks the lead Converted, clearing its pending follow-up and removing it from the active list and Kanban queues. An explicit Converted filter shows converted leads. Quotations have staff-recorded Sent markers with sharing history; editing or recalling clears the current marker. Details, the migration and validation are in `loope-crm-backend/docs/SALES-CONVERSION.md`. The migration was rehearsed on a restored backup, then applied to the backed-up local database, and the result was checked in the browser.
