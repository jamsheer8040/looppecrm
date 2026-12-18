# Service Management — Tickets, AMC Contracts, Engineers & Customer Portal

Status: **All five phases built (25 Nov 2026).** Combined plan: the original helpdesk concept merged with the owner's inputs.

**Phase 1 as built:**
- **Data:** migration `20261125000000_tickets` (tables `ticket`, `ticketcomment`, `ticketevent`, `cannedreply`).
- **API:** `/api/tickets`, with an SLA job that runs every minute.
- **Pages:** Tickets (list and board), ticket detail, Settings → Service, and the dashboard card.
- **Buttons on related records:** Support ticket on customer and order pages; Site Visit on lead and deal pages; on POC pages, a POC ticket and its linked tickets; on order pages, the installation ticket offer.
- **Deferred to phase 2:** the AMC Call and Preventive Maintenance types are present but disabled until AMC contracts exist.
- **Board:** read-only. Status changes are made on the ticket, because some need a reason.

**Phase 2 as built:**
- **Data:** migration `20261125010000_amc_contracts` (tables `amccontract`, `amccontractasset`, `amcschedule`, `amcusage`, `amcevent`; tickets link to a contract and an asset).
- **AMC Contracts menu:** list and detail pages. A contract moves Draft → Active → Expired / Renewed / Cancelled.
- **What a contract records:** the covered equipment (can be imported from sales orders), its own SLA and coverage hours when needed, and the account owner and default engineer.
- **AMC Call tickets:** a contract is required. Calls count against the allowance when they are resolved. Once the allowance is used, a further call must be marked billable at the extra-call rate or overridden by a manager; billable calls never use up the allowance. An alert goes out at 80%.
- **Preventive visits:** spread evenly over the period when the contract is activated. Each visit's ticket is created N days ahead, or straight away with "Create ticket now". A visit is marked done when its ticket is resolved.
- **Renewals:** reminders at 60, 30 and 7 days, and automatic expiry. Renew creates a draft for the next period; unused calls do not carry over.
- **PDFs:** AMC Contract and Utilisation Statement, both added to Document Templates.
- **Other:** an AMC section in Settings → Service, an AMC card on the dashboard, and an AMC Contract button on customer pages.
- **Not yet built:** a renewal quote created from the contract. Quotes are linked to deals, so this needs a decision first.

**Phase 3 as built:**
- **Data:** migration `20261125020000_field_service` (tables `ticketvisit`, `ticketpart`, `ticketattachment`, `amccontractengineer`; role `EXTERNAL_ENGINEER`; `user.companyName`; `product.warrantyMonths`; ticket warranty fields).
- **Visits:** Schedule visit on a ticket (engineer, time, duration, with an overlap warning). Visits can be rescheduled or cancelled, and a ticket can have several visits.
- **My Jobs** (`/engineer`, works on a phone): on site now, today, coming up, missed, unscheduled and completed.
- **On-site job screen:** check in with location, before/after photos (private, max 20), parts used (covered or billable), work done, outcome (resolved or another visit needed), the customer's name and drawn signature, and check out.
- **What check-out does:** checking in moves the ticket to In Progress. Checking out with "resolved" resolves the ticket, which also counts AMC usage.
- **Service Report PDF:** per visit, with job details, work done, parts, up to 6 photos and the signature. It is a new type in Document Templates.
- **Dispatch** (`/dispatch`): a week grid of engineers by days, plus a list of open tickets waiting for a visit.
- **Warranty:** counted from installation, or the order date if not yet installed. It uses the product's warranty months, or the default in Settings → Service (12). Support tickets out of warranty are marked billable.
- **External engineers:**
  - Admins create them as users with a company name, and attach them on the contract page (Engineers with access); the default engineer is added automatically.
  - A sign-in guard limits them to the ticket, visit and job areas of the system. Every other area returns 403.
  - They see only active contracts they are attached to, with the site contact only, no internal notes and no sales links, and they cannot edit tickets.
  - Removing them from a contract, or the contract expiring, takes their access away immediately.

**Phase 4 as built (customer portal at `/portal`):**
- **Data:** migration `20261125030000_customer_portal` (table `portalcontact`; ticket portal, confirmation and rating fields; replies and photos can come from a portal contact).
- **Access from the customer page:** the Customer portal access panel invites a contact. It creates a 7-day link that staff copy and send by email or WhatsApp, because the CRM has no email sending. The same panel gives a password-reset link and turns access on or off.
- **Sign-in:** password of at least 10 characters with letters and a number. The account locks for 15 minutes after 5 failed attempts, and there is a per-address limit as well.
- **Separate sessions:** portal sessions use their own signing key and claim, so they are rejected by the staff API, and staff sessions by the portal. Turning a contact off, or setting a new password, ends their sessions.
- **What the customer sees:** a home page with contracts and open requests. For each contract: calls included, used and remaining; the preventive-visit schedule; the equipment; attended calls with service reports; and the contract and usage-statement PDFs.
- **Raising requests:** support, or a maintenance call on an active contract with optional equipment, urgency and up to 5 photos. A call beyond the allowance is accepted as chargeable and marked billable. Requests route to the contract's default engineer or the round-robin, and staff are notified.
- **On a request:** customer-friendly status, engineer visits (first name only) with the service report, messages (internal notes hidden) and photos. The customer can confirm the fix (which closes it) and rate it 1–5, or reopen it while resolved or within 7 days of closing.
- **Staff ticket page:** shows "Raised in the customer portal by …", the customer's replies marked as Customer, and the confirmation with the rating.
- **Not built yet:** email notifications to customers (no mail server is set up). Customers see updates when they sign in.

**Phase 5 as built:**
- **Data:** migration `20261125040000_service_channels` (tables `servicerule` and `ticketemail`; `ticket.chatThreadId`; reply channel and sender name).
- **Routing rules** (Settings → Service):
  - Conditions: type, source, priority, keywords and customer.
  - Actions: raise the priority to at least a level, fill the category, assign when nobody was chosen, add an internal note, notify someone.
  - Ordering: rules run in order and can stop further rules.
  - Where they apply: tickets raised by staff, the portal, email and WhatsApp. Each ticket's history records which rules applied.
- **Email to ticket (Microsoft 365, through Microsoft Graph with the read-only Mail.Read app permission):**
  - Settings: tenant, client ID, secret (never shown again), mailbox, branch, how often to check, and whether unknown senders are accepted. There are Test connection and Check now buttons, and a log.
  - New mail becomes a support ticket matched to a customer by portal contact, customer or lead email.
  - Replies in the same conversation, or quoting the ticket number from the ticket's own customer, are added to that ticket with the quoted history removed.
  - Automatic, no-reply, own and duplicate mails are skipped.
- **WhatsApp:**
  - "Create ticket" from a chat (a support ticket for a customer, or a site visit for a lead) links the chat to the ticket.
  - New customer messages on that chat are added to its open ticket.
  - On the ticket, a reply can also be sent on WhatsApp (needs the chat send permission).
- **Service Reports** (`/service-reports`):
  - Volume by type, source, category and priority.
  - First-response and resolution times (average and median), and response and resolution SLA %.
  - Backlog by age, engineer workload (open, resolved, visits, hours on site, rating), repeat faults by customer and serial, and customer ratings.
  - AMC contracts: active, renewal rate, active value and per-contract use.
  - Date presets and CSV export.
- **Claude connector:** read-only tools `search_tickets`, `get_ticket`, `ticket_sla_summary` and `contract_utilisation`, scoped to the signed-in user.
- **Not verified live:** the Microsoft 365 mailbox, which needs the Azure app registration, and WhatsApp messages, because WhatsApp is not connected in the test CRM. Both are covered by automated tests with simulated responses.

---

## 1. Goals

1. Every customer request is recorded once, owned by one person, and never lost. That covers installations, complaints, AMC calls, pre-sales site visits and POCs.
2. Customers get answers on time, with SLA timers, escalations and visible breaches.
3. AMC contracts are sold, delivered, measured and renewed, with call utilisation always visible to staff and to the customer.
4. Field work is dispatched to internal or external engineers and closed with proof: photos, a signature and a service report.
5. Each person sees only what they own or are assigned, based on their role.
6. Managers see workload, SLA performance, contract utilisation and repeat faults.

## 2. Current state (checked in the codebase)

| Area | State |
|---|---|
| Tickets | Not built. The dashboard has only a placeholder card "Support & Field Tickets — Ticketing & Dispatch Ready". |
| AMC contracts | Not built |
| POC | **Built** (`poc`, `pocevent`, `pocreminder`). It is linked into the service module, not rebuilt. |
| Ownership | `customer.accountManagerId`, `lead.assignedToId`, `deal.ownerId` |
| Roles | SUPER, ADMIN, MANAGER, AGENT, ENGINEER, plus role privileges and branch scoping |
| Reused modules | Customers, Sales Orders, Products, Quotes, Tasks, Notifications and Socket.io, WhatsApp threads, Company Settings, Document Templates (PDF), Claude connector, the Kanban drag code, the dashboard chart-switch cards |

---

## 3. Ticket types

| Type | Must link to | Behaviour |
|---|---|---|
| **New Installation** | Sales Order | Created from the order page, or automatically when an order is confirmed (setting). Closes with an installation report and the customer's sign-off. Warranty starts at the installation date. |
| **Support / Complaint (existing customer)** | Customer, plus product/serial (order optional) | Automatic warranty check. If the ticket is out of warranty and has no AMC, it is marked **billable**, and a quote can be created from it. |
| **AMC Call** | **AMC Contract** (pick the contract, then the covered asset) | Uses up the contract's allowance. The SLA comes from the contract. Expired or used-up contracts are blocked, or need an override. |
| **Preventive Maintenance (PPM)** | AMC Contract schedule | Generated automatically by the contract's preventive-visit schedule (section 6). |
| **Site Visit (Pre-sales)** | Lead or Deal | Survey and requirements visit. The visit report and photos attach to the lead or deal, and the next step can be a quote. |
| **POC** | POC record (existing module) | The ticket handles scheduling, the engineer and the visit. The POC's own status, events and reminders stay in the POC module. Creating a POC ticket opens an existing POC or creates one through the POC service. When the POC completes, closing its ticket is offered. |

Each type has its own required fields, default priority, SLA policy, default team and report template. All are set in **Settings → Service**.

Sub-categories are managed by an admin (for example Hardware / Software / Network). Each can carry a default priority and team.

---

## 4. Ticket lifecycle

```
NEW → ASSIGNED → SCHEDULED → IN_PROGRESS ⇄ ON_HOLD (waiting customer / parts / third party)
    → RESOLVED → CLOSED   (customer confirms in portal, or auto-close after N days)
RESOLVED → REOPENED → IN_PROGRESS      (customer or staff, within N days)
Any → CANCELLED (duplicate / invalid; reason required)  ·  Duplicate → MERGED into another ticket
```

- **Sources:** Phone, Email, WhatsApp, Walk-in, Portal, Internal, or Automatic (PPM schedule or order confirmation).
- **Priority:** Low / Medium / High / Critical.
- **Assignment:**
  - Manual by a manager or coordinator.
  - Or automatic: round-robin in the category's team, or the contract's default engineer for AMC and PPM tickets.
- **SLA:**
  - First-response and resolution targets come from the AMC contract when there is one; otherwise from the policy for the ticket's type and priority.
  - Measured in business hours. The clock pauses while a ticket is On Hold (configurable).
  - Warning at 75%. A breach escalates to the manager.
- **Conversation:**
  - **Customer-visible replies** and **internal notes** are kept strictly separate.
  - Saved replies (canned responses) and attachments.
- **Audit:** every status, assignee, priority, SLA and contract change is written to `ticketevent`.
- **Linking:** parent and child tickets, merging duplicates, and links to tasks.

---

## 5. Access — role and ownership

| User | Sees |
|---|---|
| Super Admin | Everything |
| Admin | Everything in their branches, plus configuration |
| Manager | All tickets and contracts in their branches; dispatch |
| Agent / Sales (account owner) | Only **customers they own** (`accountManagerId`) and leads or deals they own. That covers the tickets, contracts, site visits and POCs on those accounts. |
| Internal Engineer | Tickets assigned to them, plus the related customer and contract (no prices) |
| **External Engineer** | **Only the AMC contracts they are attached to**, and those contracts' tickets. No leads, deals, quotes, prices or other customers. |
| Customer (portal) | Only their own company's contracts, tickets and reports |

- Enforced on the server by **one shared scope helper**, used by every ticket, contract, visit and report query. Branch scoping works the same way as leads.
- New privilege modules:
  - `tickets`: view / create / edit / assign / close / delete / configure.
  - `contracts`: view / create / edit / renew / configure.

---

## 6. AMC Contracts (separate module)

### 6.1 Contract record
- **Identity and period:**
  - `AMC-2026-0001`, customer, site(s).
  - Type: comprehensive, or non-comprehensive (parts excluded).
  - Start and end dates.
  - Status: DRAFT → ACTIVE → EXPIRING → EXPIRED / RENEWED / CANCELLED.
- **Covered assets:** product, quantity and serials, picked from the customer's sales orders or entered by hand.
- **Entitlement:**
  - Preventive visits per period (e.g. 4 a year, one each quarter).
  - Breakdown calls allowed (number, or unlimited).
  - Response and resolution SLA, and coverage hours.
  - Optional limit on hours.
- **Commercials:**
  - Contract value, billing plan (one-time / quarterly / monthly), invoice references, payment status.
  - Extra-call rate for calls beyond the allowance.
- **People:**
  - Account owner (sales).
  - Default engineer(s), internal and/or external.
  - Customer contacts for the portal.
- **Documents:** signed contract PDF and attachments.

### 6.2 Utilisation management
- **Meter on every contract:**
  - Preventive visits done / due / overdue.
  - Calls used / remaining.
  - Hours spent and parts used.
  - Shown with list, pie and bar view switching like the dashboard cards.
- Every AMC call or PPM ticket is posted to the contract's utilisation ledger when it is **resolved**. Cancelled tickets don't count, and a reopened ticket doesn't count twice.
- At **80%** of the allowance the owner and manager are alerted.
- When the allowance is used up, a new call either:
  - needs a manager override, or
  - becomes billable at the extra-call rate.

### 6.3 Preventive maintenance scheduler
- When a contract is activated, its PPM schedule for the whole period is generated. Each due visit creates a PPM ticket N days ahead, which then shows on the dispatch calendar.
- Overdue PPMs are flagged on the contract, the dashboard and in reports.

### 6.4 Renewal follow-up
- Reminders at 60, 30 and 7 days before the end date go to the account owner and manager, along with an automatic renewal task.
- **Renewal quote** created from the contract (reuses Quotes and the quotation PDF).
- **Renew** copies the contract into a new period and links old to new. Carrying unused calls over is a setting.
- Expired contracts move to EXPIRED automatically. External engineers lose access when the contract expires.

### 6.5 Contract documents
- New types in **Settings → Document Templates**:
  - **AMC Contract**
  - **Utilisation Statement**
  - **Service Report**
- They share the company logo, address, TRN and bank details.

---

## 7. Field service and dispatch

- **Dispatch calendar:** by engineer and day/week. Drag to schedule, with conflict and leave warnings. Filter by branch, team and type.
- **Engineer app** (a mobile-friendly area of the CRM):
  - Today's and upcoming jobs, with navigation to the site.
  - Accept or decline a job.
  - **Check-in / check-out** with time and GPS.
  - Work notes, parts used, before/after photos.
  - Set Resolved or On Hold with a reason.
  - **Customer's name and signature** on screen.
- **Service / Job Report PDF:**
  - Generated at check-out.
  - Sent by email or WhatsApp.
  - Available in the portal.
- **Parts used:** recorded per visit. Billable parts can feed a quote. A link to purchasing and stock comes later.
- **Warranty:** checked from the installation or order date and the product's warranty period. The result shows on the ticket.

### External engineers (subcontractors)
- An Admin creates them as users with the new **`EXTERNAL_ENGINEER`** role, plus their company name, and attaches them to one or more AMC contracts.
- They use the same engineer app, limited to those contracts' tickets.
- Their access stops automatically when the contract expires or they are removed from it.
- Every action is audited.
- Whether they can see the customer's contact phone, or only the site and a site contact, is a setting.

---

## 8. Customer portal

- Served on the same origin under `/portal`, with a separate session type and the same scope helper.
- **Portal contacts:**
  - Invited by staff by email.
  - The customer sets their own password, or signs in with a one-time code.
  - Each contact is tied to one customer, and can be disabled at any time.
- **My contracts:**
  - Period and covered assets.
  - PPM schedule (done / upcoming).
  - **Calls allowed / used / remaining.**
  - **Attended calls:** date, engineer and downloadable service report.
- **My tickets:**
  - Raise a ticket: support/complaint, or an AMC call against a chosen contract and asset, with photos.
  - Track status, scheduled visit and engineer name.
  - See only customer-visible replies.
- **Close the loop:**
  - Confirm a resolution, or reopen within N days.
  - Rate the service (CSAT 1–5, with a comment).
- **Downloads:** service reports, contract PDF, utilisation statement.

---

## 9. Channels and automation

- **Email-to-ticket:**
  - A support mailbox is read in read-only mode (Microsoft 365 / IMAP).
  - Replies thread onto the same ticket.
  - Unknown senders become new tickets.
- **WhatsApp:**
  - Create a ticket from a chat.
  - Messages from a customer with an open ticket attach to it.
- **Rules engine:** "if type/category/customer = X → priority Y, team Z, engineer W", plus escalation on a breach.
- **Auto-close:** resolved tickets close after N days, with a CSAT request.
- **Background job** (every minute, the same pattern as the POC reminders) handles:
  - SLA warnings and breaches
  - PPM ticket generation
  - contract expiry and renewal reminders
  - auto-close

---

## 10. Reporting and insight

- **Dashboard:**
  - The placeholder card becomes live: Open / Due today / Breached / Unassigned, with list, pie and bar views.
  - Plus an **AMC card**: Active / Expiring in 30 days / Overdue PPM.
- **Reports:**
  - Ticket volume by type and category.
  - First-response and resolution times, and SLA compliance.
  - Backlog age.
  - Engineer workload and utilisation (internal vs external).
  - Repeat faults per customer, product or serial.
  - CSAT.
  - Contract utilisation, expiring contracts, renewal rate, AMC revenue vs cost (hours + parts).
- **Claude connector (read-only):**
  - `search_tickets`
  - `get_ticket`
  - `ticket_sla_summary`
  - `contract_utilisation`

---

## 11. Data model

| Table | Purpose |
|---|---|
| `ticket` | `ticketNumber`, type, category, title, description, priority, status, source, customer, contact, site, `salesOrderId?`, `leadId?`, `dealId?`, `pocId?`, `contractId?`, `contractAssetId?`, product and serial, branch, assignee and team, SLA policy, response/resolution due and met timestamps, breach flags, billable, warranty status, `parentTicketId?`, created by |
| `ticketcomment` | Body, `isInternal`, author (staff, engineer or portal contact), attachments |
| `ticketevent` | Audit trail |
| `ticketattachment` | Private files and photos |
| `ticketvisit` | Engineer, schedule, check-in/out and GPS, work done, signature, photos, report file |
| `ticketpart` | Parts used per visit (billable flag) |
| `amccontract` | Section 6.1 fields |
| `amccontractasset` | Covered products and serials |
| `amcschedule` | Planned PPM visits (due date, ticket link, state) |
| `amcutilisation` | Ledger of calls, visits and hours used per contract |
| `amccontractengineer` | Engineer ↔ contract access (internal and external) |
| `amcevent` | Contract audit, renewals, reminders |
| `portalcontact` | Portal users (customer, name, email, credential, active) |
| `slapolicy`, `businesshours`, `ticketcategory`, `supportteam`, `cannedreply`, `servicerule` | Configuration |

Changes to existing tables:
- New `user_role` value `EXTERNAL_ENGINEER`, plus `user.companyName`.
- Back-links from customer, sales order, lead, deal, POC and chat thread to their tickets; `task.ticketId`.

## 12. API outline

```
Tickets      GET/POST /api/tickets · GET/PATCH /api/tickets/:id · POST :id/status · :id/assign · :id/comments · :id/merge
Visits       GET/POST /api/tickets/:id/visits · PATCH /api/visits/:vid (check-in/out, signature, parts)
Reports      GET /api/tickets/:id/report.pdf · GET /api/tickets/stats
Contracts    GET/POST /api/contracts · GET/PATCH /:id · POST /:id/activate · /:id/renew · /:id/engineers · GET /:id/utilisation · /:id/pdf
Engineer     GET /api/engineer/jobs (scoped to the signed-in engineer)
Portal       /api/portal/auth/* · /api/portal/contracts · /api/portal/tickets (scoped to the portal contact's customer)
Settings     /api/settings/service/* (types, categories, SLA, hours, teams, canned replies, rules)
```

---

## 13. Delivery phases

| Phase | Contents | Depends on |
|---|---|---|
| **1. Core tickets** | Model and migration; all ticket types (POC and Site Visit linked); lifecycle; assignment; ownership scope helper; SLA job and notifications; list, Kanban and detail pages; canned replies; Settings → Service; live dashboard card | — |
| **2. AMC contracts** | Contract module, assets, entitlement, utilisation ledger and meter, PPM scheduler, renewals and renewal quote, over-use rules, contract and statement PDFs, AMC dashboard card | 1 |
| **3. Field service** | Dispatch calendar, engineer app, visits, GPS, photos, signature, parts, Service Report PDF, warranty check, **external engineers** | 1, 2 |
| **4. Customer portal** | Portal contacts and login, contracts and utilisation view, raise/track tickets, downloads, confirm/reopen, CSAT | 1–3 |
| **5. Channels and insight** | Email-to-ticket, WhatsApp linking, rules engine, auto-close, full reports, Claude connector tools | 1–4 |

Every phase ships with:
- unit tests (the existing node:test suite);
- a MySQL integration script;
- a check in the browser before it's called done.

## 14. Decisions (confirmed 25 Nov 2026)
1. **SLA and business hours:** configurable per contract.
   - Each AMC contract sets its own response and resolution targets per priority, and its own coverage hours.
   - Tickets without a contract use the default SLA policy in Settings → Service, which is also editable.
   - Starting values until the owner edits them: Critical 1h→8h, High 4h→1 day, Medium 8h→3 days, Low 1 day→5 days; UAE Mon–Sat 9:00–18:00.
2. **AMC entitlement:** counts breakdown calls and preventive visits only, with no hours cap. Unused calls lapse at renewal; there is no carry-over.
3. **New Installation ticket:** when a sales order is confirmed, staff are offered a pre-filled 'Create installation ticket'. It is not automatic.
4. **External engineers:** see the site address and site contact only, never the customer's main phone or email.
5. **Customer portal sign-in:** email + password, set by the customer through an emailed invite link.
