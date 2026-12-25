# MyChamber — Pre-Handover Migration & Production Integration Guide

> **Purpose:** This document captures the **current local-first / demo architecture** of **MyChamber** and lists every **database, authentication, storage, third-party service, security, and compliance migration** required **before handing over the platform to a real doctor or deploying to production**.
>
> **Good news:** All business logic and UI already talk to clean **adapter interfaces** (`DataStore`, `AuthAdapter`, `FileStore`, `SmsAdapter`, `EmailAdapter`, `RealtimeBus`). Migrating to production means **swapping adapters inside `apps/web/src/server/context.ts`**, without rewriting domain services or frontend components.

---

## 1. Current Architecture Status (Snapshot as of `9d86c70`)

| Layer | Current Implementation | File | Status | Production Ready? |
| --- | --- | --- | --- | --- |
| **Database** | `LocalJsonStore` (`.data/mychamber-db.json` with FIFO mutex + atomic temp-file rename) | `apps/web/src/server/adapters/local-json-store.ts` | Persistent locally, auto-seeds demo data when missing | **No** (single-process only; cannot run on serverless or multi-instance hosts) |
| **Authentication** | `DemoAuthAdapter` (3 hardcoded demo accounts: `doctor`, `assistant-alshifa`, `assistant-careplus` + HMAC-SHA256 cookie `mychamber_session`) | `apps/web/src/server/adapters/auth-adapter.ts` | Role + chamber-scoped RBAC works end-to-end | **No** (no password/OTP login, no account management) |
| **File Storage** | `LocalFileStore` (`.data/uploads/` outside `public/`, path-traversal protection, magic-byte validation, 5 MB cap, 90-day `deleteAfter`) | `apps/web/src/server/adapters/local-file-store.ts` | Secure locally with HMAC-signed upload/download links | **No** (ephemeral disks on PaaS/serverless wipe files on redeploy) |
| **SMS & OTP** | `MockSmsAdapter` (stores OTP challenges + SMS outbox inside `.data/mychamber-db.json`) | `apps/web/src/server/adapters/sms-adapter.ts` | Works end-to-end with UI SMS Preview Drawer | **No** (no real carrier SMS sent) |
| **Email Service** | **Hybrid:** `MockEmailAdapter` (default local outbox) + **`ResendEmailAdapter`** (native `fetch` to Resend API) | `apps/web/src/server/adapters/email-adapter.ts` | Live-ready via env vars (`RESEND_API_KEY`, `EMAIL_FROM`) | **Ready** once Resend API key & verified domain are added |
| **Realtime Events (SSE)** | `SseRealtimeBus` (in-process `EventEmitter` partitioned by `doctorId`) | `apps/web/src/server/adapters/realtime-bus.ts` | Works cleanly on a single Node server | **Partial** (needs Redis / Supabase Realtime if scaled to multiple instances) |
| **Seed / Profile Data** | `Dr. Rafiqul Hasan (DEMO)`, BM&DC `A-00000-DEMO`, demo chambers & images | `apps/web/src/server/seed/demo-seed.ts` | Complete demo showcase (EN + BN) | **No** (must be replaced with real doctor credentials & verified info) |
| **SEO / Indexing** | `index: false, follow: false` across layouts & pages | `apps/web/src/app/**` | Safe for demo (prevents Google indexing fake doctor) | **No** (flip public pages to indexable only after real doctor verification) |

---

## 2. Priority Migration Roadmap (Before Handover)

Execute these phases in order before handing the platform to the doctor:

1. **Secrets & Environment Setup** (Section 3)
2. **PostgreSQL Database Migration** (Section 4)
3. **Real Authentication & Account Management** (Section 5)
4. **Private Cloud File Storage + Automated Retention Cleanup** (Section 6)
5. **Bangladesh SMS / OTP Gateway Integration** (Section 7)
6. **Live Email Delivery Verification (Resend)** (Section 8)
7. **Realtime Scaling & Cron Jobs** (Section 9)
8. **Real Doctor Profile, Branding, Domain & SEO Flip** (Section 10)
9. **PDPA 2026, BM&DC & Operational Handover Checks** (Section 11)

---

## 3. Security Secrets & Environment Variables

Before deploying anywhere (even staging), **never leave the local fallback secret active**.

Look for the fallback string `'mychamber-demo-local-secret'` in:
- `apps/web/src/server/adapters/auth-adapter.ts`
- `apps/web/src/server/services/report-service.ts`

In production, throw a startup error if these secrets are missing rather than falling back to a hardcoded string.

### Required Production `.env` Checklist

```env
# --- Security (REQUIRED — generate with: openssl rand -hex 32) ---
MYCHAMBER_AUTH_SECRET=
MYCHAMBER_SIGNING_SECRET=

# --- Application URL (REQUIRED for email links & SEO) ---
NEXT_PUBLIC_APP_URL=https://doctor-domain.com

# --- Database (PostgreSQL) ---
DATABASE_URL=

# --- Authentication (if using external provider such as Supabase/Better Auth) ---
# NEXT_PUBLIC_SUPABASE_URL=
# NEXT_PUBLIC_SUPABASE_ANON_KEY=
# SUPABASE_SERVICE_ROLE_KEY=

# --- Private File Storage (S3 / Cloudflare R2 / Supabase Storage) ---
# STORAGE_ENDPOINT=
# STORAGE_BUCKET=
# STORAGE_ACCESS_KEY_ID=
# STORAGE_SECRET_ACCESS_KEY=

# --- Email Service (Already implemented in email-adapter.ts) ---
RESEND_API_KEY=
EMAIL_FROM="Dr. Name Chamber <noreply@doctor-domain.com>"

# --- SMS / OTP Gateway (To be integrated for Bangladesh) ---
# SMS_PROVIDER=ssl_wireless | alpha_sms | bulksmsbd | twilio
# SMS_API_KEY=
# SMS_SENDER_ID=

# --- Realtime Pub/Sub (Only if multi-instance / serverless) ---
# UPSTASH_REDIS_REST_URL=
# UPSTASH_REDIS_REST_TOKEN=

# --- Scheduled Job Protection (Reminders + 90-day report purge) ---
# CRON_SECRET=
```

---

## 4. Database Migration (JSON Store → PostgreSQL)

### Why migrate?
`LocalJsonStore` keeps state in `.data/mychamber-db.json` with an in-process mutex. It works great for local demos and single-process testing, but:
- Serverless hosts (Vercel, Cloud Run scale-to-zero) do **not** persist local disk files.
- Multiple workers/instances will overwrite each other's JSON file.
- Concurrent bookings across processes require **real ACID row-level transactions**.

### Recommended Third-Party Providers
- **Supabase Postgres** (recommended if also using Supabase Auth + Supabase Storage — single dashboard, Singapore region close to Bangladesh)
- **Neon Postgres** (serverless branching, fast cold starts)
- **Managed VPS Postgres** (if self-hosting via Docker / Coolify / Railway)

### What to implement
1. Create a Drizzle ORM or Prisma schema matching the 18 collections in `DatabaseState` (`apps/web/src/server/adapters/types.ts`) and Zod schemas in `packages/shared/src/schemas/domain.ts`:
   - `doctors`, `memberships`, `chambers`, `schedule_rules`, `schedule_exceptions`, `holidays`
   - `sessions`, `patients`, `appointments`, `door_requests`, `visits`, `payments`, `reports`
   - `contents`, `notifications`, `audit_logs`, `otp_challenges`, `undo_snapshots`
2. Implement critical constraints & indexes:
   - `UNIQUE (session_id, serial)` on `appointments`
   - `UNIQUE (doctor_id, tracking_token)` on `appointments`
   - `UNIQUE (doctor_id, idempotency_key)` on `appointments` (partial where not null)
   - `INDEX (doctor_id, session_id, queue_order)` on `appointments`
   - `INDEX (doctor_id, date)` on `sessions`
   - `INDEX (delete_after)` on `reports`
3. Wrap booking serial allocation (`session.last_serial += 1`, quota checks, door QR approval) inside real **`BEGIN ... SELECT ... FOR UPDATE ... COMMIT`** transactions.
4. Implement `PostgresDataStore implements DataStore` (`apps/web/src/server/adapters/postgres-store.ts`).
5. Swap `new LocalJsonStore(dbPath)` → `new PostgresDataStore(db)` inside `apps/web/src/server/context.ts`.
6. **Note on existing Turbopack warnings:** Once `LocalJsonStore` and `LocalFileStore` are swapped out for production builds (or marked dev-only), the 2 Turbopack dynamic `path.resolve` warnings will disappear.

---

## 5. Authentication Migration (`DemoAuthAdapter` → Real Auth)

### Current limitation
`DemoAuthAdapter` (`apps/web/src/server/adapters/auth-adapter.ts`) accepts one-click login into 3 hardcoded accounts (`doctor`, `assistant-alshifa`, `assistant-careplus`) with no password or OTP check. **Do NOT expose this on the public internet.**

### Recommended Options
- **Option A — Supabase Auth** (best if using Supabase Postgres + Storage): Email/password for doctor & assistants, MFA (TOTP) supported for doctor, magic link reset.
- **Option B — Better Auth / Auth.js (Credentials + Session DB)**: Full control in Next.js + Postgres with `scrypt`/`argon2` password hashing and DB-backed revocable sessions.
- **Option C — Phone OTP Login for Assistants** (via the same Bangladesh SMS gateway).

### What to implement
1. Remove hardcoded `DEMO_ACCOUNTS` one-click login from production UI (`apps/web/src/components/panel/panel-login-view.tsx`).
2. Add real login form (Email + Password, forgot password flow, optional MFA for Doctor).
3. Implement `ProductionAuthAdapter implements AuthAdapter` returning the exact same `Actor` shape (`accountId`, `authUserId`, `doctorId`, `role`, `name`, `chamberIds`).
4. Enforce cookie flags in production:
   - `HttpOnly: true`
   - `Secure: true`
   - `SameSite: 'lax'`
   - Add session expiry (`exp`) and server-side revocation support.
5. Add **rate limiting / account lockout** on `/api/v1/panel/auth/login` (e.g., Upstash Ratelimit or DB-backed attempts table).
6. Add a **Staff Management UI** under `/panel/settings` so the doctor can invite, deactivate, or change chamber assignments for assistants (without editing seed files).
7. Swap `new DemoAuthAdapter(store)` → `new ProductionAuthAdapter(...)` in `apps/web/src/server/context.ts`.

---

## 6. Private File Storage Migration (`LocalFileStore` → Cloud Object Storage)

### Why migrate?
Lab reports (`.pdf`, `.jpg`, `.png`, `.webp`, max 5 MB) and prescription photos currently save to `.data/uploads/` on local disk. On cloud hosts this directory is ephemeral and cannot be shared across instances.

### Recommended Third-Party Providers
- **Cloudflare R2** (zero egress fees, S3-compatible, private bucket)
- **Supabase Storage** (private bucket, integrates with Supabase Auth)
- **AWS S3** (region `ap-southeast-1` Singapore)

### What to implement
1. Create a **private bucket** (public access completely BLOCKED).
2. Implement `S3FileStore implements FileStore` (`save`, `read`, `remove`, `exists`) matching `apps/web/src/server/adapters/local-file-store.ts`.
3. Keep existing security guarantees intact:
   - Magic-byte MIME validation
   - 5 MB file size limit
   - 10-minute signed upload token (`/api/v1/public/uploads/sign`)
   - 5-minute signed download URL (`/api/v1/panel/reports/[id]`)
   - Mandatory `report_viewed` `AuditLog` entry on every doctor/assistant view
   - `canViewReports` permission check for assistants
4. Set up a **daily retention purge cron** that deletes expired files (`deleteAfter < NOW()`) from both the cloud bucket and the `reports` table (default **90 days** for PDPA 2026 compliance).
5. **Doctor backup rule:** Remind the doctor that patient-uploaded lab reports are retained for 90 days; critical files should be reviewed during consultation.

---

## 7. SMS & OTP Gateway Integration (Bangladesh)

### Current limitation
`MockSmsAdapter` (`apps/web/src/server/adapters/sms-adapter.ts`) generates OTP codes and saves SMS messages locally so the UI preview drawer works without a carrier. No real SMS reaches patients' phones.

### Recommended Third-Party Providers (Bangladesh)
- **SSL Wireless** (widely used in BD healthcare/enterprise, supports Masking + Bangla Unicode)
- **Alpha SMS / BulkSMSBD / ElitBuzz** (fast onboarding, non-masking/masking Sender ID)
- **Note:** Register a **Masking Sender ID** (e.g., `DRHASAN`) early — BTRC approval typically takes **3–7 business days**.

### What to implement
1. Implement `ProviderSmsAdapter implements SmsAdapter` (keep `MockSmsAdapter` for dev/tests via env flag `SMS_PROVIDER=mock`).
2. Add **strict rate limiting** on `POST /api/v1/public/otp`:
   - Max 3 OTP requests per phone per 15 minutes
   - Max 10 OTP requests per IP per hour
   - Optional Cloudflare Turnstile CAPTCHA if SMS abuse occurs
3. **CRITICAL:** Remove `previewCode` from the HTTP response of `POST /api/v1/public/otp` and disable/hide the **Simulated SMS Preview Drawer** in `apps/web/src/components/booking/booking-wizard.tsx` when running in live mode.
4. Confirm **Unicode/Bangla SMS segment pricing** with the doctor (Bangla SMS splits into 70 chars/segment vs 160 chars for English).
5. Store delivery status (`sent` / `failed` + provider message ID) in `notifications`.

---

## 8. Email Service Integration (Already Built — Just Connect Keys)

The email adapter (`apps/web/src/server/adapters/email-adapter.ts`) is **already production-ready** using Resend's REST API over native `fetch`.

### To activate live email
1. Create a [Resend](https://resend.com) account.
2. Add & verify the doctor's custom domain (DNS records: `SPF`, `DKIM`, optional `DMARC`).
3. Add environment variables:
   ```env
   RESEND_API_KEY=re_xxxxxxxxx
   EMAIL_FROM="Dr. Name Chamber <noreply@doctor-domain.com>"
   NEXT_PUBLIC_APP_URL=https://doctor-domain.com
   ```
4. Restart the app and go to `/panel/settings` → verify the status pill shows **`Resend Live`** (green) → click **`Send Test Email`** and check inbox + spam folder.
5. **Already wired events:**
   - Online booking confirmation (`booking_confirmed` → patient if email provided)
   - Booking cancellation (`booking_cancelled` → patient if email provided)
   - Lab report uploaded alert (`lab_report_uploaded` → doctor ONLY, **never attaches files or complaints**)
   - Session delayed / cancelled (`session_delayed`, `session_cancelled` + doctor summaries)
   - Daily closing summary (`session_closing_summary` → doctor)
   - Leave / holiday migration & cancellation notices (`holiday_rescheduled`, `holiday_cancelled`, `holiday_summary`)

---

## 9. Realtime Scaling & Scheduled Jobs

### Realtime Queue Updates (SSE)
- `SseRealtimeBus` (`apps/web/src/server/adapters/realtime-bus.ts`) uses an in-process `EventEmitter`.
- **Single VPS / single container:** Works out of the box.
- **Serverless (Vercel) or multi-instance:** Replace with **Upstash Redis Pub/Sub** or **Supabase Realtime** so an assistant's `Next` click on instance A immediately updates `/queue` TV and `/booking/[token]` on instance B.

### Automated Cron Jobs
Configure scheduled triggers (Vercel Cron, GitHub Actions, or system crontab) authenticated via `CRON_SECRET`:
1. **Same-day & Follow-up SMS/Email Reminders** — run daily around **8:00 AM Asia/Dhaka** calling `reminderService.processDue()` (currently triggered manually from `/panel/reminders`).
2. **90-Day Lab Report Retention Purge** — run daily around **3:00 AM Asia/Dhaka** calling `reportService.purgeExpired()`.
3. **Database Automated Backups** — enable daily automated Postgres backups with Point-in-Time Recovery (PITR) + test restore once before handover.

---

## 10. Real Doctor Data, Assets, Domain & SEO Flip

Before going live with a real physician:

1. **Replace Demo Identity (`apps/web/src/server/seed/demo-seed.ts` & `/panel/content`):**
   - Set `isDemo: false`
   - Real English & Bangla name, degrees, designation, specialty, experience years
   - **Verified BM&DC registration number** (replace `A-00000-DEMO`)
   - Real phone, WhatsApp, notification email
   - Real chamber addresses, Google Maps links, fees, follow-up & report-review windows, weekly schedule rules
2. **Replace Demo Images (`apps/web/public/images/`):**
   - Doctor's real professional portrait (3:4 vertical crop recommended)
   - Real consultation room & waiting lounge photos
   - Real educational article/video thumbnails (and add YouTube/video embed links if doctor records videos)
3. **Remove Demo-Only UI Elements:**
   - Remove `DEMO` amber pills once `isDemo: false`
   - Replace demo login buttons on `/panel/login`
   - Disable `Simulated SMS Preview Drawer` when `SMS_PROVIDER !== 'mock'`
   - Wipe `.data/mychamber-db.json` demo appointments/patients before go-live
4. **Domain, SSL & Hosting:**
   - Point custom domain (e.g., `drname.com` or `drname.com.bd`) with HTTPS/SSL enforced
   - Recommended hosting: **Vercel** (with external Postgres/R2/Upstash) OR **Single Docker VPS** (Coolify/Hetzner/DigitalOcean Singapore) for simpler SSE + low latency to Bangladesh
5. **SEO & Search Indexing:**
   - Add `apps/web/src/app/robots.ts` and `sitemap.ts`
   - Flip **public marketing pages** (`/`, `/about`, `/services`, `/services/[slug]`, `/articles`, `/articles/[slug]`, `/schedule`, `/privacy`) to `index: true, follow: true`
   - **KEEP `noindex, nofollow` permanently** on private/operational routes: `/panel/*`, `/booking/[token]`, `/door/*`, `/queue`, `/book` (optional)
6. **Analytics & Error Monitoring (Privacy-Safe):**
   - Add **Sentry** (error tracking — strip patient PII/phone/complaint in `beforeSend`)
   - Optional privacy-friendly analytics (e.g., **Plausible** / **Umami**) — do NOT send patient names, phones, or tracking tokens to analytics tools

---

## 11. Compliance & Final Pre-Handover Checklist

### Legal / Ethics Verification
- [ ] Doctor's **BM&DC number** verified directly by the doctor
- [ ] **Testimonials toggle** kept **OFF** by default (BM&DC ethics compliance)
- [ ] **Privacy Notice (`/privacy`)** reviewed with real doctor/clinic contact email & legal entity name (PDPA 2026 aligned)
- [ ] **Guardian consent** tested for age `< 18`
- [ ] Confirm **zero medical attachments or clinical complaints** inside SMS/Email templates
- [ ] Confirm **Waiting Room TV (`/queue`)** shows serial numbers only — never names or phones

### Technical Readiness
- [ ] `MYCHAMBER_AUTH_SECRET` & `MYCHAMBER_SIGNING_SECRET` generated (`openssl rand -hex 32`) & hardcoded fallback removed
- [ ] `PostgresDataStore` connected, migrations applied, concurrent booking stress test passed
- [ ] `ProductionAuthAdapter` live with doctor MFA + assistant accounts created + rate limiting enabled
- [ ] `S3FileStore` private bucket live + signed upload/download tested + 90-day purge cron verified
- [ ] Real Bangladesh SMS gateway connected + Masking Sender ID approved + OTP rate limiting active + `previewCode` removed from API response
- [ ] Resend live domain verified (`Resend Live` badge visible in `/panel/settings` + test email received)
- [ ] Daily reminder cron & automated DB backup active + one test restore confirmed
- [ ] HTTPS active on custom domain, `isDemo: false`, real photos & chamber data uploaded
- [ ] Public routes indexable; `/panel/*`, `/booking/*`, `/door/*`, `/queue` strictly `noindex, nofollow`
- [ ] Full check passed: `pnpm -r typecheck`, `pnpm -r test`, `pnpm --filter @mychamber/web build`, `pnpm --filter @mychamber/web test:e2e`

### Doctor & Assistant Handover Pack
- [ ] Admin login credentials transferred securely (password manager / one-time link — never plain chat/WhatsApp)
- [ ] 15-minute walkthrough completed with **Assistant** (`/panel/today`, Walk-in, Door QR approval, Late Skip, End Session Cash Count, `/panel/print`)
- [ ] 15-minute walkthrough completed with **Doctor** (`/panel/doctor`, Lab Report viewer, `/panel/schedule`, Leave migration, `/panel/settings` permissions & Email outbox, `/panel/content`)
- [ ] Printed **Door QR posters** generated for each `'full'` chamber (`/door/[chamberSlug]`)
- [ ] Emergency rollback / support contact documented

---

*Related docs:* [README.md](./README.md) · [task.md](./task.md) · [DESIGN.md](./DESIGN.md) · [.env.example](./.env.example)
