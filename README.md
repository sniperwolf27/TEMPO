# Tempo

Tempo is a multi-business appointment platform. Customers find a business, choose a service, a professional and a free time, and book online. Each business runs its schedule, team, services, customers and numbers from its own dashboard. A platform admin approves and moderates businesses and manages users, categories and platform settings.

Built with **Next.js 16 (App Router, Cache Components)**, **React 19**, **TypeScript**, **Tailwind CSS 4**, Radix-based components, **Supabase** (Postgres, Auth, Storage and Row Level Security), **Zod** and **React Hook Form**.

---

## Quick start (local)

Requirements: Node 20+, and Docker (for the local Supabase stack).

```bash
npm install
npm run db:start          # starts local Supabase (Postgres, Auth, Storage, Mailpit)
npm run db:reset          # applies supabase/migrations and supabase/seed.sql
cp .env.example .env.local  # then paste the values from `npx supabase status -o env`
npm run dev               # http://localhost:3000
```

`npm run db:reset` can be run at any time to return to a clean, seeded database. The seed is large: about 8.5k appointments spread over a year, so the dashboards and analytics show realistic data.

### Demo accounts

All demo accounts use the password `Password123!`. The sign-in page lists them when `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=true`.

| Role | Email | Notes |
| --- | --- | --- |
| Platform admin | `admin@tempo.app` | Everything under `/admin` |
| Business owner | `owner@tempo.app` | Owns *Atelier Barber Co.* and *Studio Lumen* (the sidebar switcher moves between them) |
| Customer | `customer@tempo.app` | Has upcoming and past bookings |

The seed also contains a **pending** business (*Meridian Advisory*), so the approval queue has an entry, and a **suspended** business (*Glow Brow Bar*).

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` | ESLint / `tsc --noEmit` |
| `npm run db:start` / `db:stop` | Start / stop the local Supabase stack |
| `npm run db:reset` | Recreate the database from migrations and the seed |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` from the local schema |

Local service ports: API `54321`, Postgres `54322`, Mailpit (captured auth emails) `54324`.

---

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase API URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | Publishable (anon) key. Every query made with it is constrained by RLS |
| `SUPABASE_SECRET_KEY` | **server only** | Used only by platform-admin actions that call the Auth admin API, to block sign-in for deactivated users. Without it, deactivation still works at the data layer (RLS and the app refuse the account); `/admin/settings` shows whether it is configured |
| `NEXT_PUBLIC_SITE_URL` | public | Absolute app URL for auth redirects and calendar links |
| `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS` | public | `true` lists the demo accounts on `/login`. Use `false` in production |

Never commit `.env.local`. Only `.env.example` is tracked.

---

## What’s in the app

**Public:** the home page; `/businesses` (search and category filter); the business page `/b/[slug]` (services, team, hours, location, policies); the service page; the booking flow `/b/[slug]/book`; and `/for-business`.

**Booking flow:** service → professional (or *anyone available*) → date (only days with real availability are enabled) → time (live slots) → details → confirmation, with an `.ics` download. Booking requires an account. Slots come from the database and take into account business hours, closures, each employee's working hours and breaks, time off, existing appointments, service duration and buffer, minimum notice and the booking window. Everything is computed in the **business's time zone**.

**Customer (`/account`):** upcoming and past appointments. Customers can cancel and reschedule within the business's cut-off windows. Also notifications, profile and settings.

**Business (`/dashboard`):**
- Overview with today's schedule, setup checklist and performance for a chosen range.
- Appointments list with filters, search, a detail sheet, status changes and activity history.
- Calendar: day view per team member, plus week and month views. Drag to reschedule, click an empty slot to book, unavailable time is shaded.
- Services: categories, pricing, duration and buffer, which team members offer each one, and an active toggle.
- Team: profile, photo, colour, services, working hours, time off.
- Customers: directory, private notes, history.
- Analytics, business profile and settings (opening hours, closures, booking policies).

**Admin (`/admin`):** overview with the approval queue and platform charts, businesses (approve, suspend, reactivate, deactivate with a reason, and the owner is notified), users (role, activate or deactivate), categories, analytics, an audit-log activity feed, and platform settings (business sign-up on/off, approval required, defaults).

---

## Architecture

```
src/
  app/            routes (App Router). Pages render dynamic data inside <Suspense>
  actions/        server actions; every mutation is validated with Zod and re-checks the caller
  components/     ui/ (design-system primitives), layout/, booking/, dashboard/, admin/, charts/
  lib/
    supabase/     server, browser, public (cookie-less, cacheable) and admin clients, plus generated types
    queries/      server-only read models (public catalog, account, business, admin)
    validation/   Zod schemas shared by forms and actions
  proxy.ts        refreshes the Supabase session and guards /account, /dashboard, /admin
supabase/
  migrations/     schema, RLS and security, scheduling engine, customer views, admin and audit
  seed.sql        demo data
```

- **Rendering and caching:** `cacheComponents` is on. The public catalog (business pages, categories, platform settings) is served with `"use cache"` and tagged, so mutations call `updateTag(...)` and the change is visible at once. Authenticated pages are dynamic and stream behind skeletons.
- **The scheduling engine lives in Postgres** (`20261221000003_scheduling.sql`). Slot generation, booking, rescheduling, cancelling and status changes are `SECURITY DEFINER` functions that check authorization, policies and availability in one transaction. The UI only renders what the database returns, so there are no hard-coded slots.
- **Double booking is impossible by construction:** an exclusion constraint (`btree_gist`) on `(employee_id, tstzrange(starts_at, blocked_until))` (the appointment plus its buffer) for pending and confirmed appointments rejects any overlap, including concurrent bookings that race each other.

## Security model

- **Authentication:** Supabase Auth (email and password, password reset), with the session in HTTP-only cookies refreshed by `src/proxy.ts`.
- **Authorization at the data layer:** RLS is enabled on every table.
  - Customers read only their own appointments and profile.
  - Business members (owner or staff) read and write only their own business's rows.
  - The public can read only *active* businesses and their active services and team.
  - Admin-only tables (e.g. `audit_log`) are not readable by anyone else.
- **Tenant isolation:** composite foreign keys (`business_id` + id) stop an appointment from referencing another business's service or employee. Guard triggers stop clients from changing protected columns (role, business status, ownership).
- **Server-side checks:** server actions re-verify the session and role, and validate input with Zod, before every mutation. The UI hiding a button is never the only protection.
- **Audit log:** triggers record business status changes, role changes, user activation, sign-ups and category/settings edits.
- **Customer data:** business notes about a customer are private to that business. Contact details are visible only to businesses the customer has booked with.
- The secret key is only read in `src/lib/supabase/admin.ts`, which is `server-only`.

## Assumptions and limitations

- **Email:** auth emails (confirmation and password reset) use Supabase Auth's email sender. Locally, they are captured by Mailpit at http://127.0.0.1:54324. For production, configure custom SMTP in the Supabase dashboard (Authentication → Emails → SMTP). Booking notifications are **in-app** (the bell in the header). Transactional booking emails and SMS reminders are not sent. They would need a provider (e.g. Resend or Twilio) plus a worker that listens to the `notifications` table, which isn't included.
- **Payments** are not processed. Prices are shown and used for revenue analytics only.
- **Platform GMV** in admin analytics adds prices across businesses and assumes a single currency (the platform default).
- Email confirmation is disabled locally for convenience (`supabase/config.jsonc`). Enable it in production.

## Deploying

1. Create a Supabase project. Then link it and push the migrations: `npx supabase link --project-ref <ref>`, then `npx supabase db push`. Don't run the seed in production.
2. In Supabase Auth settings, set the Site URL and redirect URLs to your domain (`https://your-domain/**`). Enable email confirmation and configure SMTP.
3. Create the first admin. Sign up normally, then run in the SQL editor: `update public.profiles set role = 'admin' where id = '<user id>';`.
4. Deploy the Next.js app (e.g. Vercel) with the environment variables above, `NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=false`.
