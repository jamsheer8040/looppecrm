# Lead revamp: first implementation increment

This increment extends the existing lead form, table and detail page. It does not substitute the separate review mockup or change the application shell/theme.

Implemented:

- Company/Person classification, displayed as B2B/B2C using the current UI styling.
- Required phone input, shared normalization for supported UAE mobile/international formats, and a required database phone key unique within each branch.
- Immutable server-stamped creator, creator display in the existing Assignment card, and creator-default assignment with active same-branch reassignment checks.
- Core lead create/view/edit privileges and current-assignee scope; permanent lead deletion disabled on the server and removed from lead screens.
- Lead creation no longer creates an UNAPPROVED customer. Existing accepted-quotation order conversion retains its customer-creation fallback.
- Lead creation and its system audit note commit together. Both general edits and dedicated stage changes validate the existing transition policy and create status audit notes atomically.
- Existing direct customer creation still uses its legacy synthetic-lead relationship pending the later customer-link integration. Its lead now uses the same phone uniqueness/creator rules, so this path cannot bypass the new key. Its create form reflects the required phone.
- Local automatic WhatsApp outreach is suppressed while testing. Existing .env files and credentials are retained.

Migration: `20261022010000_lead_identity`, following the original baseline. Before applying it to existing data, back up and run `npm run db:lead-preflight`; deploy with `npm run db:deploy`. The preflight refuses invalid or colliding phones and reports record IDs without contact values. Unknown historical creator/type remains null. The local database was backed up under `.local/backups/lead-foundation-2026-10-22T17-58-21-696Z/` before deployment.

Validation:

- `npm test`: 294 backend tests passed, including 27 new foundation checks.
- `node test/integration/lead-foundation.mysql.js`: real MySQL rehearsal using an isolated generated database, including populated migration/backfill, schema agreement, concurrent equivalent-phone rejection, atomic audit rollback, no automatic customer creation and scoped reads. The generated database is removed afterwards.
- `npm run build` in the frontend validates the existing component integration. It is not a full TypeScript check.
- Live browser verification at the LAN address passed: existing table/shell styling, Company/Person label changes, required phone/name errors, working superadmin login, and zero business records added by UI checks. The migrated local instance is running again at `http://172.16.10.190:3195`.

Not yet implemented in this increment: Follow-up as the sixth stage; the complete closure/reopening rules and structured stage history; completed-contact scheduling/attachments/idempotency; requested-product selection; independent list/detail scopes; quotation sent markers; the full customer relationship redesign and Converted queues; workbook import/export; new reporting. These remain in the approved revamp plan. The current transition enum/policy remains in use until the lifecycle increment is ready.
