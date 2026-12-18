# Fresh database setup

The selected deployment approach is a clean start: do not import old customers, invoices, users, or other records. Use a separate, newly created MySQL database. This process does not erase the old database.

## Database and schema

Create an empty MySQL database with `utf8mb4` encoding and a dedicated database account. Use a deployment account with schema privileges for initialization; use a separate application account with only the data privileges required at runtime. Keep MySQL off the public internet.

Set `DATABASE_URL` in the backend environment to the new database. Do not reuse the previous database name. Then, from the backend directory:

```powershell
npm ci
npm run db:generate
npm run db:validate
npm run db:init
npm run db:check
```

`db:init` refuses databases containing any tables. It applies the full `20261022000000_initial_baseline` migration and inserts no records. Run initialization once, without concurrent schema changes. MySQL schema changes are not fully transactional: if initialization fails midway, inspect the failure and migration status before recovery; do not reset a database containing valuable data.

`db:check` is read-only. It verifies connectivity, schema agreement with `schema.prisma`, and migration history. Connection failures and schema drift return a failing exit code. `db:validate` only checks the schema file; it does not prove a database is available.

## First administrator

The first account command requires a valid email, a name, and a private password of at least 16 characters (maximum 72 UTF-8 bytes). It refuses to run if any user already exists and never resets existing credentials. Supply the values through your deployment secret manager, or use this interactive PowerShell example:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = Read-Host 'Administrator email'
$env:BOOTSTRAP_ADMIN_NAME = Read-Host 'Administrator name'
$adminSecret = Read-Host 'Administrator password' -AsSecureString
$env:BOOTSTRAP_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $adminSecret).Password
try {
    npm run db:bootstrap-admin
} finally {
    Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD
    Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL
    Remove-Item Env:BOOTSTRAP_ADMIN_NAME
    $adminSecret.Dispose()
}
```

No password is printed or placed in command history. The command creates one active SUPER account with a hashed password and no branch assignment. After login, configure real branches, a default sales pipeline and its stages, execution templates, and staff allocations in the application before entering business records. No demo configuration is seeded automatically.

Do **not** run `prisma db seed` for production. The old `prisma/seed.js` contains example accounts, known passwords, and cleanup operations. It is retained only as legacy development material.

## Migration history

The previous partial branch SQL is preserved under `prisma/legacy-migrations/` outside the active migration directory. The full baseline is generated from the current schema. Future schema changes need new reviewed migrations; never edit an applied baseline.

For subsequent releases against this newly initialized database, review and back up first, then use `npm run db:deploy` and `npm run db:check`. `db:init` deliberately refuses reruns.

The lead-identity migration requires valid, unique normalized lead phones within each branch. `npm run db:lead-preflight` inspects existing records without changing them; `db:deploy` runs this check before applying migrations. Correct any reported invalid/colliding records before deployment. The migration normalizes stored phones and adds a required normalized-phone key plus branch uniqueness. Historical lead type and creator remain unknown rather than being guessed. Do not bypass this preflight for a populated database.

An existing database needs a separate baseline reconciliation process. Do not apply the initial SQL or mark it applied without verifying exact schema agreement and inspecting its existing `_prisma_migrations` history. No adoption or deletion of an existing database is performed by these commands.
