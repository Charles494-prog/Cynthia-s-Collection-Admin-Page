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

1. Import this repository. Leave every build setting as it is, with Root Directory empty.
2. Add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. Both websites use the same values.
3. Deploy.

The website adds any missing tables by itself the first time it opens. It never removes existing data.

Optional: add `SHOP_URL` with the shop's web address to get links to the shop inside the admin.

Create the live admin account once, from this folder, with the same two values in `.env`:

```bash
npm run admin:create
```
