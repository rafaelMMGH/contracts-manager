# Contracts Manager

A rental management app for the Mexican market, with a Spanish UI. Property managers (*gestores*) use it to keep track of owners, properties, tenants, and leases, generate the lease PDF, and catch leases before they expire.

## Main flow

1. Register an **owner**.
2. Add their **property** (address, photos, map location).
3. Register a **tenant**.
4. Create a **contract** linking the property and tenant. It starts as a draft, and a free property shows as *Apartado*.
5. Print the **lease PDF**, sign it on paper, then choose **Marcar como firmado**. This locks the terms, stores the PDF, and marks the property as rented once the lease starts.
6. Follow the **expiry queue** on the home page: sign drafts, renew, or end the lease when the tenant leaves. Signed leases are never deleted; correcting one needs a reason and keeps the earlier PDF.

## Pages

| Route | Purpose |
|---|---|
| `/login` | Email and password access |
| `/` | KPIs, recent activity, properties, and leases that need attention: overdue, expiring within 60 days, unsigned, or missing |
| `/contracts` | All leases, filtered by urgency or owner, plus history |
| `/api/contracts/[id]/pdf` | Lease PDF, opened in a new tab |
| `/houses`, `/houses/[id]` | Property list and detail, where contracts are also managed |
| `/tenants`, `/owners` | Lists, with create and edit |
| `/api/mobile/*` | JWT API for the planned iOS app; turned off for now (`MOBILE_API_ENABLED` in `src/lib/mobileAuth.ts`) |
| `/api/mcp` | MCP server for Claude and ChatGPT, read-only, with OAuth. Each gestor allows it at `/consent` and disconnects it at `/connections`; `npm run mcp:access -- email on` opens it for an account. Tools in `src/lib/mcp` |

Desktop and mobile web have separate layouts. The native iOS app is not in this repo.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 3, shadcn, Base UI, Headless UI |
| Database | PostgreSQL with Prisma 5 |
| Auth | Better Auth (web, and OAuth for the MCP), JWT (mobile API) |
| Photos | Vercel Blob |
| Maps | MapLibre, geocoding with Nominatim (OpenStreetMap) |
| PDF | `@react-pdf/renderer` |
| Tests | Vitest |

## Data model

```
User
├── Owner ──< House ──< Contract >── Tenant
│               └──< HouseImage
│               Contract ──< ContractDocument (PDF of each signing)
└── DeviceToken, ContractNotification (mobile reminders)
```

Owners, houses, tenants, and contracts all belong to one user, and each user sees only their own data.

## Project structure

```
prisma/              Schema, migrations, and seed
src/app/(dashboard)  Signed-in pages and their server actions
src/app/api          PDF, photo upload, geocoding, and mobile API routes
src/components       Shared UI, plus desktop/ and mobile/ layouts
src/lib              Business rules, queries, auth, and PDF template
```

## Getting started

You need Node.js 24 and PostgreSQL 14 or later.

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create your environment file and fill it in:
   ```bash
   cp .env.example .env
   ```

   | Variable | Purpose |
   |---|---|
   | `DATABASE_URL` | Database connection used by the app |
   | `DATABASE_URL_UNPOOLED` | Direct connection used by migrations; same value as above for local Postgres |
   | `NEXTAUTH_SECRET` | Signs web sessions and encrypts the MCP's signing keys. If you change it, empty the `Jwks` table. (The name is from the earlier library) |
   | `NEXTAUTH_URL` | App URL, `http://localhost:3000` locally. Must be the exact public address in production: logins and the MCP depend on it |
   | `MOBILE_JWT_SECRET` | Signs mobile API tokens; not needed while the mobile API is off |
   | `BLOB_READ_WRITE_TOKEN` | Vercel Blob token; only needed to upload photos |

3. Run the migrations and create the first user:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
   There is no public signup, so a new database needs the seed. It creates `admin@contratos.com` with password `admin123`. Use these credentials for local development only.

4. Start the app and open [http://localhost:3000](http://localhost:3000):
   ```bash
   npm run dev
   ```

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run the tests; set `TEST_DATABASE_URL` to a disposable, migrated database to include the database tests |
| `npm run db:migrate` | Create and apply migrations in development |
| `npm run db:deploy` | Apply existing migrations |
| `npm run db:studio` | Open Prisma Studio |
| `npm run db:seed` | Create the first user |
| `npm run db:backfill-pdfs` | Store a PDF for leases signed before PDFs were kept; safe to repeat |

## Deployment

GitHub Actions deploys to Vercel after lint, tests, and build pass:

- Push to `master`: production
- Push to any other branch: preview

Pull requests to `master` run the same checks. Vercel's own Git deployments are turned off in `vercel.json`.

Builds on Vercel apply pending migrations automatically, **including preview builds**, so give previews their own database. Set `RUN_SEED=1` to also run the seed.

To set the GitHub secrets the workflows need, run `vercel link` and then `scripts/setup-github-secrets.sh`.

## Known limitations

- Push notifications are not sent yet. Expiry alerts only appear in the app.
- There are no team accounts.

## More documentation

- [PRODUCT.md](PRODUCT.md): users, goals, and scope
- [DESIGN.md](DESIGN.md): design system
- [PRD-ios-mobile-app.md](PRD-ios-mobile-app.md): iOS app plan
