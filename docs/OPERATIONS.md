# Piggyback — Operations

How to run, deploy, change the database, and recover. Production is **Vercel + Neon PostgreSQL**.

## 1. Local development (Windows, macOS, Linux)

You need Node.js 22+ and a Postgres database. The easiest Postgres is Docker:

```powershell
docker run -d --name pb-pg -e POSTGRES_PASSWORD=pbdev -e POSTGRES_DB=piggyback -p 55432:5432 postgres:16-alpine
docker exec pb-pg psql -U postgres -c "create database piggyback_test"
```

Copy `.env.example` to `.env` (its database addresses match the container above), then:

```powershell
npm install
npm run db:setup   # creates the tables in the LOCAL database and loads demo data
npm run dev        # http://localhost:3400  (phone: http://localhost:3400/phone)
npm test           # uses TEST_DATABASE_URL, which is wiped on every run
```

`db:setup` uses `prisma db push`, so only run it against your local database.

**Windows on ARM:** Prisma's query engine has no Windows ARM64 build. Run Node inside Docker
(`node:22-bookworm-slim`, with `WATCHPACK_POLLING=true` so file changes are noticed) or use an x64 PC.

## 2. Environment variables (Vercel → Settings → Environment Variables)

| Variable | Needed | What it does |
|---|---|---|
| `DATABASE_URL` | yes | Neon connection string (pooled) |
| `SESSION_SECRET`, `QR_SECRET` | yes | long random strings (`openssl rand -hex 32`) |
| `PUBLIC_URL` | yes | e.g. `https://piggyback-jmsz.vercel.app` (emails, invite and Stripe links) |
| `CRON_SECRET` | yes | protects `/api/cron`; Vercel Cron sends it automatically |
| `RESEND_API_KEY`, `EMAIL_FROM` | for real users | sends verification and reset codes |
| `DEMO_MODE` | demo only | `true` shows codes on screen when email isn't set up |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | for real money | empty = simulator |
| `ANTHROPIC_API_KEY` | optional | Claude reads screenshots |

## 3. Changing the database on Neon (read this first)

**Never run `prisma db push` against Neon.** Neon has tables Prisma doesn't manage (`zip_codes`,
`playing_with_neon`) and `db push` offers to drop them.

1. Change `prisma/schema.prisma`.
2. See what's different between Neon and the schema, without changing anything:
   ```powershell
   npx prisma migrate diff --from-url "<neon url>" --to-schema-datamodel prisma/schema.prisma --script
   ```
   Ignore any `DROP TABLE "zip_codes"` / `"playing_with_neon"` lines.
3. Save only the statements you want as `prisma/sql/<date>-<name>.sql` (additive changes:
   `CREATE TABLE IF NOT EXISTS`, `ALTER TABLE … ADD COLUMN IF NOT EXISTS`).
4. Run it in the Neon SQL editor, then deploy the code.

Pending: `prisma/sql/2026-11-30-upload-table.sql` (screenshots table). **Run it before deploying
this version**, or store orders will fail.

## 4. Scheduled jobs

`vercel.json` calls `/api/cron` every day at 15:00 UTC. It runs:
* request expiry (unpaid drafts closed; paid requests nobody took are refunded),
* Friday payouts (Fridays, once per day thanks to the JobRun table),
* backups (skipped on Postgres; see below).

Run it by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/cron`.
Off Vercel, the server runs the same jobs every 5 minutes (turn off with `SCHEDULER=off`).

## 5. Backups and restore

* **Production (Neon):** set *History retention* to at least 30 days (Neon → Project settings →
  Storage). Restore a point in time by creating a branch from that time, checking it, and then
  promoting it or copying data back. Neon encrypts data at rest.
* **Self-hosted SQLite only:** set `BACKUP_KEY` (64 hex chars) and `BACKUP_DIR`. Daily
  AES-256-GCM files are kept 35 days. Restore:
  `node scripts/restore-backup.mjs <file.db.enc> restored.db`.

## 6. Money operations (Admin)

* **Review queue:** fraud flags, payouts waiting for review, chargebacks.
* **Payouts:** approve or reject held payouts; "Run Friday payouts now".
* **Users → a user:** unlock, suspend, mark trusted/new, wallet adjustment (logged).
* Every admin action is written to the **Audit log**. Ledger rows are never edited or deleted.
