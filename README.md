# Loope CRM

The workspace contains a Nuxt 4 / Vue 3 frontend and an Express 5 / Prisma 5 backend using MySQL. Node.js 24 is the runtime used for local verification.

## Local setup

For a separate clean Windows test environment with a generated owner login, see [isolated local testing](loope-crm-backend/docs/LOCAL-TESTING.md). It uses its own MySQL data directory and leaves existing environment files unchanged.

Run these commands from the corresponding project directory. Keep local `.env` files private.

Backend (`loope-crm-backend`):

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Set DATABASE_URL and a private JWT_SECRET in .env before starting.
npm run db:generate
npm run db:validate
npm run dev
```

Copy the example only when `.env` does not already exist. The API defaults to port 5000 and exposes `/api/health`. Database generation and validation do not apply migrations or alter database records. A compatible MySQL database is required for login and CRM operations. See [database setup](loope-crm-backend/docs/DATABASE-SETUP.md) for the fresh database baseline and initial SUPER account.

Frontend (`loope-crm-frontend`), in another terminal:

```powershell
npm ci --include=optional
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Open `http://localhost:3195`. Copy the example only when `.env` does not already exist. Set `NUXT_PUBLIC_API_BASE` (default `http://localhost:5000/api`) and `NUXT_PUBLIC_SOCKET_URL` (default `http://localhost:5000`) to browser-accessible addresses when using another machine or a reverse proxy. The socket plugin uses the configured URL directly.

If an existing installation is missing Windows native bindings, run `npm install --include=optional` from the frontend directory, then retry the build. Retain the lockfile so dependency versions remain reproducible.

## Verification and production build

```powershell
# Backend directory
npm test
npm run db:validate

# Frontend directory
npm run build
node .output/server/index.mjs
```

The automated backend suite includes local HTTP tests with isolated database stubs and real multipart/file-storage tests in temporary directories. Test files run sequentially because parallel execution reproduced a test-runner serialization failure on the tested Windows/Node runtime. The suite does not establish that a live MySQL installation matches the schema. The frontend build compiles the application; it is not a full TypeScript type check.

## Avatar uploads

`PUT /api/users/:id/avatar` accepts one `avatar` multipart file: PNG, JPEG, GIF, or WebP, up to 2 MB. Account authorization runs before parsing. The backend checks the image signature, generates the stored filename, and creates `loope-crm-backend/uploads` when needed. The profile stores a relative `/uploads/...` URL; the frontend resolves it against the API origin.

Uploaded files are runtime data and are ignored by Git. Preserve this directory when moving or deploying the backend. A failed profile update removes the newly uploaded file; existing avatar files are retained.
