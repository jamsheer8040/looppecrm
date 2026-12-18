# Claude connector (read-only)

Lets each CRM user connect Claude (claude.ai on the web, desktop and mobile apps, Cowork and Claude Code) to Loope CRM and ask questions about CRM data. Implemented 24 November 2026.

## What Claude can do

The connector is read-only. Every tool is annotated `readOnlyHint` and runs as the signed-in CRM user through the same services the app uses:
- branch scope applies;
- AGENT users see only their own records;
- module view permissions are checked, which is stricter than some app routes that only require sign-in;
- order prices are hidden without `orders.view_financials`.

| Tool | Purpose |
|---|---|
| `whoami`, `list_branches` | Connected account, role, accessible branches (IDs for the `branch` argument; `"all"` where allowed) |
| `dashboard_summary` | Lead stages, pipeline, orders, sales performance |
| `search_leads`, `get_lead` | Leads (converted excluded unless `converted=true`), contacts, stage history, deals |
| `list_due_followups` | Pending follow-ups: `overdue`, `today`, `week` (Dubai days) |
| `list_deals`, `get_deal` | Pipeline deals with quotes and tasks |
| `list_quotes`, `get_quote` | Quotations, items, Sent markers, sharing history, sales orders |
| `list_orders`, `get_order` | Sales orders, items, execution stages |
| `search_customers`, `list_tasks`, `list_pocs` | Customers, tasks, POCs |

Nothing can be created, changed or deleted.

## How sign-in works (OAuth 2.1)

1. Claude calls `POST /mcp` and receives `401` with `WWW-Authenticate: Bearer resource_metadata="…/.well-known/oauth-protected-resource/mcp"`.
2. Claude reads `/.well-known/oauth-protected-resource[/mcp]` and `/.well-known/oauth-authorization-server`.
3. Claude identifies itself in one of two ways:
   - with a **Client ID Metadata Document** hosted on an allowed host (`OAUTH_CLIENT_METADATA_HOSTS`, default `claude.ai`);
   - or by **Dynamic Client Registration** (`POST /oauth/register`). Registration accepts only `https://claude.ai/api/mcp/auth_callback` and loopback `http://localhost|127.0.0.1:<port>/callback` (Claude Code) as redirect addresses.
4. The user signs in on `/oauth/authorize`, a CRM page served by the API:
   - The page shows the return host and warns when it is a loopback address.
   - The request is HMAC-signed and expires in 15 minutes.
   - Sign-in uses the normal CRM password check.
   - Attempts are limited to 8 per email and 20 per IP per 15 minutes.
   - Cancel returns `access_denied`.
5. The page returns a single-use code (5 minutes; PKCE S256 required), plus `state` and `iss`.
6. `POST /oauth/token` (form-encoded) issues a 1-hour access token and a 30-day refresh token for scope `crm.read`.
   - Refresh tokens rotate on use.
   - Presenting an already-used refresh token revokes the whole connection, as protection against theft.
   - Only SHA-256 hashes of tokens and codes are stored.
7. A connection stops working immediately when any of these happen:
   - the user disconnects it in **Settings → Profile → Claude Access**;
   - the user is deactivated;
   - the token expires;
   - `POST /oauth/revoke` is called.

New tables: `oauthclient`, `oauthcode`, `oauthgrant`, `oauthtoken` (migration `20261124010000_claude_connector`, which only creates tables).

## Required before Claude on web or phone can connect

Anthropic connects from its own servers, so the CRM API must be reachable from the internet:

- **Public HTTPS on port 443 with a valid certificate**, for example `https://crm.yourcompany.com`. Claude does not accept custom ports or plain HTTP.
- **Set `PUBLIC_API_ORIGIN`** to that origin (no trailing slash) and restart the API. The connector address is `${PUBLIC_API_ORIGIN}/mcp`, and the Settings page shows it.
- **Serve the routes at the root of that origin:** `/mcp`, `/oauth/*` and `/.well-known/oauth-*`. When a reverse proxy serves the app and the API on one domain, forward these paths to the API in addition to `/api`.
- **Firewall:** if it limits inbound traffic, allow Anthropic's egress range `160.79.104.0/21` to reach these paths.
- **Recommended:** keep MySQL private, terminate TLS at the proxy, and keep `NODE_ENV=production`. Set Express `trust proxy` if the rate limiter should see real client IPs behind the proxy.

**Same-address serving.** The web app's own server can forward these paths, and `/api`, `/uploads` and `/socket.io`, to the API. To do that, set `CRM_API_PROXY_TARGET=http://127.0.0.1:5005` on the frontend server, plus `NUXT_PUBLIC_API_BASE=/api` and `NUXT_PUBLIC_SOCKET_URL=/`. The whole CRM then lives on one origin and the API can stay private on loopback. The API trusts `X-Forwarded-For` only from loopback (`trust proxy` = `loopback`). Socket.io works over HTTP long-polling through this forwarder; a reverse proxy such as nginx or Caddy in front of both can also carry WebSockets.

The local LAN instance uses this setup with `PUBLIC_API_ORIGIN=http://172.16.10.67:3196`, so the connector address is `http://172.16.10.67:3196/mcp`. Claude's hosted apps still cannot reach a LAN address.

## Adding it in Claude

1. Copy the connector address from **Settings → Profile → Claude Access**.
2. In Claude: **Customize / Settings → Connectors → Add custom connector**, then paste the address. On Team or Enterprise plans an Owner adds it under Organization settings, and each member clicks **Connect**.
3. Sign in on the CRM page and approve read-only access.

## Tests

- `test/claude-connector.test.js` (unit, part of `npm test`): redirect and client allowlists, registration rules, PKCE/scope/resource validation, tamper-proof sign-in form, discovery metadata.
- `node test/integration/claude-connector.mysql.js`: restores the latest backup into a disposable database, applies migrations, starts the API and drives the full flow over HTTP:
  - discovery and registration;
  - wrong password, cancel, PKCE mismatch and code reuse;
  - every tool, with agent scoping;
  - refresh rotation and reuse revocation;
  - revoking from Settings, and inactive users;
  - foreign clients and redirects refused.
