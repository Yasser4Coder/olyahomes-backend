# Olyahome backend

Node (ESM) + Express + Sequelize + MySQL. Auth, listings, bookings, Stripe, and admin features will plug into this layout incrementally.

## Folder layout

| Path | Purpose |
|------|--------|
| `src/server.js` | HTTP server bootstrap, DB connect |
| `src/app.js` | Express app factory (middleware + routes) |
| `src/config/` | Environment, DB singleton, shared constants |
| `src/models/` | Sequelize models + associations |
| `src/middlewares/` | Cross-cutting HTTP middleware |
| `src/routes/` | Route registration (`/api/v1/...`) |
| `src/controllers/` | Request → response orchestration (thin) |
| `src/services/` | Business rules, transactions |
| `src/validators/` | Request schemas (e.g. Zod) when added |
| `src/utils/` | Small helpers, `AppError`, async handler |
| `src/jobs/` | Background / cron workers (future) |
| `src/scripts/` | One-off CLI (e.g. dev `db:sync`) |

## Roles

- **`client`** — books stays, pays, manages own bookings.
- **`owner`** — owns `Property` rows; listing content and availability (logic later).
- **`admin`** — full dashboard: properties, bookings, users.

## Bookings & dates

- `check_in` and `check_out` use **MySQL `DATE`** (night-stay model).
- Convention: **`check_out` is exclusive** (guest departs on that calendar day; last night is `check_out - 1 day`). Enforce non-overlap in the booking service when implemented.

## Security baseline (already wired)

- `helmet` — security headers  
- `cors` — allowlist via `CORS_ORIGIN`  
- `express-rate-limit` — global API throttling  
- JSON body size cap  
- Centralized error handler (no stack traces to clients in production)

## Setup

1. Copy `.env.example` → `.env` and fill MySQL + secrets.
2. Create the database: `CREATE DATABASE olyahome CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
3. `npm install`
4. **Development tables** (optional): `DB_SYNC=true npm run db:sync` — uses `sequelize.sync({ alter: true })`. **Do not** enable `DB_SYNC` in production; use migrations when you add them.

## Scripts

- `npm run dev` — watch mode  
- `npm start` — production-style run  
- `npm run db:sync` — sync models to DB (respects `DB_SYNC` in `.env`)

## API

- `GET /api/v1/health` — liveness (DB ping when models are loaded)
