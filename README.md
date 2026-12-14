# The Principal Cynthia Collections: admin

The private website for the host: orders, payment checks, products, settings, and Export and clear.
It shares one Turso database with the separate shop website.

This folder is generated from the main workspace by `npm run export-repos`. Make changes there, then export again.

## Run it on your computer

Needs Node 22.18 or newer.

```
npm ci
npm run setup
npm run admin:create
npm run dev
```

Open http://localhost:4311. `admin:create` asks for a username and a password of 12 or more characters.
Forgot the password? `npm run admin:create -- --reset`.

Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Put it online with Vercel

**Only this repository changes the database structure, and only by hand. Neither website migrates during a deployment, so they can never race.**

1. Put the live values in a local `.env` (never commit it).
2. Run `npm run db:migrate -- --yes` once, and again only when an update says so.
3. Run `npm run admin:create`.
4. Import this repository and set **Root Directory** to `apps/admin`.
5. Add these environment variables:

| Name | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | the `libsql://` address of the shared database |
| `TURSO_AUTH_TOKEN` | a token that can read and write that database |
| `SHOP_URL` | the web address of the shop, used for the View shop and customer order links |

For updates: migrate first, then deploy admin, then deploy the shop.
