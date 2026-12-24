# MyChamber — Production Cloud Adapter Migration Guide

This guide documents how to swap MyChamber's local-first adapters (`apps/web/src/server/adapters/`) to the production cloud stack specified in `Doctor Website Platform Blueprint and System Design.md` **without changing any domain service (`BookingService`, `QueueService`, `ScheduleService`, `PatientFeeService`, `ContentService`, `ReportService`, `DoorQrService`, `ReminderService`) or Next.js UI component**.

---

## 1. Blueprint Single-Home Data Architecture

> **Core Rule:** Each piece of data has exactly **one home** — nothing is dual-written or synced between two databases.

| Concern | Local-First Adapter (Current) | Production Cloud Adapter (Blueprint) | Interface Contract |
|---|---|---|---|
| **Business Data & Transactions** | `LocalJsonStore` (`.data/mychamber-db.json` + FIFO `AsyncMutex`) | **MongoDB Atlas + Mongoose** (`MongoDataStore` / repositories) | `DataStore` (`apps/web/src/server/adapters/types.ts`) |
| **Private Medical Files** | `LocalFileStore` (`.data/uploads/` + path-traversal guard) | **Supabase Storage** private bucket (`SupabaseFileStore`) | `FileStore` (`apps/web/src/server/adapters/local-file-store.ts`) |
| **Staff Authentication** | `DemoAuthAdapter` (HMAC-signed `mychamber_session` cookie) | **Supabase Auth** JWT verification (`SupabaseJwtAuthAdapter`) | `AuthAdapter` (`apps/web/src/server/adapters/types.ts`) |
| **Live Queue Signals** | `SseRealtimeBus` (in-process `EventEmitter` -> `/api/v1/events/stream`) | **Supabase Realtime Broadcast** (`SupabaseRealtimeBus`) | `RealtimeBus` (`apps/web/src/server/adapters/types.ts`) |
| **OTP & Reminder SMS** | `MockSmsAdapter` (persists OTP & outbox into `DatabaseState`) | **Bangladeshi SMS Gateway + BullMQ/Redis Worker** (`BdSmsAdapter`) | `SmsAdapter` (`apps/web/src/server/adapters/types.ts`) |

Every record in `packages/shared/src/schemas/domain.ts` is already strictly tenant-scoped by `doctorId` so multi-doctor SaaS onboarding plugs directly into the same repositories.

---

## 2. Adapter-by-Adapter Production Swap

### 2.1 `LocalJsonStore` → MongoDB Atlas + Mongoose

**Current behavior:** `LocalJsonStore` serializes all mutations through an in-process FIFO `AsyncMutex` and performs atomic temp-file renames, guaranteeing zero duplicate serials and strict idempotency on a single Node host.

**Production migration:**
1. Create Mongoose schemas matching every Zod contract in `packages/shared/src/schemas/domain.ts` (`doctors`, `memberships`, `chambers`, `scheduleRules`, `scheduleExceptions`, `holidays`, `sessions`, `patients`, `appointments`, `doorRequests`, `visits`, `payments`, `reports`, `contents`, `notifications`, `auditLogs`).
2. Add the mandatory compound indexes (all prefixed with `doctorId` for tenant isolation):
   - `chambers`: `{ doctorId: 1, slug: 1 }` (unique)
   - `sessions`: `{ doctorId: 1, chamberId: 1, date: 1, startTime: 1 }` (unique)
   - `appointments`: `{ doctorId: 1, sessionId: 1, serial: 1 }` (unique), `{ doctorId: 1, idempotencyKey: 1 }` (unique sparse), `{ trackingToken: 1 }` (unique)
   - `patients`: `{ doctorId: 1, phone: 1 }`, `{ doctorId: 1, patientNo: 1 }` (unique)
   - `doorRequests`: `{ doctorId: 1, sessionId: 1, status: 1 }`
   - `reports`: `{ doctorId: 1, appointmentId: 1 }`, `{ deleteAfter: 1 }` (for retention cleanup worker)
   - `auditLogs`: `{ doctorId: 1, createdAt: -1 }`
3. **Atomic Serial Allocation (Horizontal Scaling):** Replace the in-process mutex with a MongoDB replica-set transaction (`session.withTransaction(...)`) + conditional atomic counter update:
   ```ts
   const updatedSession = await SessionModel.findOneAndUpdate(
     {
       _id: sessionId,
       doctorId,
       status: 'open',
       $expr: {
         $and: [
           { $lt: ['$booked', '$capacity'] },
           isOnline
             ? { $lt: ['$onlineBooked', '$onlineCapacity'] }
             : { $lt: ['$walkInBooked', '$walkInCapacity'] },
         ],
       },
     },
     {
       $inc: {
         booked: 1,
         lastSerial: 1,
         ...(isOnline ? { onlineBooked: 1 } : { walkInBooked: 1 }),
       },
     },
     { new: true, session: mongoSession },
   );
   ```
   If `updatedSession` is `null`, throw `DomainError('SESSION_FULL', ..., 409)` — preventing overbooking or duplicate serials even across multiple stateless API instances.
4. Keep `idempotencyKey` checked inside the same transaction so double-taps or network retries return the existing appointment instead of allocating a second serial.

---

### 2.2 `LocalFileStore` → Supabase Storage (Private Bucket)

**Current behavior:** `LocalFileStore` writes validated PDF/JPG/PNG/WebP buffers (`<= 5 MB`, magic-byte verified in `ReportService.verifyMagicBytes`) under gitignored `.data/uploads/` and serves them via HMAC-signed tokens (`/api/v1/public/uploads/[uploadToken]`, `/api/v1/panel/reports/[id]`, `/api/v1/panel/prescriptions/[visitId]`).

**Production migration:**
1. Provision a **private** Supabase Storage bucket (e.g., `mychamber-clinical-private`, public access **disabled**).
2. Implement `SupabaseFileStore implements FileStore`:
   - `save(relativePath, buffer)` → `supabase.storage.from(bucket).upload(relativePath, buffer, { upsert: true, contentType })`
   - `read(relativePath)` → `supabase.storage.from(bucket).download(relativePath)` (or issue a short-lived 5-minute `createSignedUrl(relativePath, 300)` after verifying actor role, `chamberIds`, `assistantPermissions`, and logging to `auditLogs`).
   - `remove(relativePath)` → `supabase.storage.from(bucket).remove([relativePath])`
   - `exists(relativePath)` → check object metadata via `list` / `info`.
3. Keep storage paths strictly scoped by tenant: `{doctorId}/reports/{appointmentId}/{reportId}.{ext}` and `{doctorId}/prescriptions/{visitId}/{fileId}.{ext}`.
4. Retain `ReportService`'s magic-byte verification, 5 MB limit, and `auditLogs` entry on every report view.

---

### 2.3 `DemoAuthAdapter` → Supabase Auth (JWT Verification)

**Current behavior:** `DemoAuthAdapter` signs a local `mychamber_session` HttpOnly cookie and resolves `memberships` from `DataStore`.

**Production migration:**
1. Enable Supabase Auth (email/password or phone OTP for doctors & chamber assistants — never hand-roll password hashing).
2. Implement `SupabaseJwtAuthAdapter implements AuthAdapter`:
   - Extract the Bearer JWT (or Supabase SSR HttpOnly auth cookie) in `getSession(req)`.
   - Verify the JWT signature and expiry via Supabase JWKS (`jose.jwtVerify`) or `supabase.auth.getUser(jwt)`.
   - Resolve the verified `sub` (`authUserId`) against MongoDB `memberships` (`{ authUserId, active: true }`) to obtain `{ doctorId, role, chamberIds, name }`.
   - Return `Actor | null`. All existing route guards (`requireActor`, chamber scoping, `assistantPermissions`) continue working unchanged.
3. Disable `/panel/login`'s one-click demo buttons whenever `NODE_ENV === 'production'` and `MYCHAMBER_DEMO_MODE !== 'true'`.

---

### 2.4 `SseRealtimeBus` → Supabase Realtime Broadcast

**Current behavior:** `SseRealtimeBus` emits tenant-partitioned events (`doctor:{doctorId}`) via Node's `EventEmitter` to `/api/v1/events/stream`.

**Production migration:**
1. Implement `SupabaseRealtimeBus implements RealtimeBus`:
   - `publish(doctorId, event)` → send a broadcast payload to Supabase Realtime channel `doctor:${doctorId}` (or `queue:${doctorId}:${sessionId}`) via Supabase REST/Realtime broadcast API.
   - **Privacy Invariant:** Broadcast payloads MUST contain **only** `{ type, sessionId, chamberId, currentSerial, delayMinutes, status, at }` — NEVER patient names, phone numbers, or clinical notes, so `/queue` waiting-room TV screens and public `/booking/[token]` pages stay strictly PII-free.
2. Clients (`LiveQueueTracker`, `WaitingRoomQueueView`, `TodayQueueBoard`) can either keep consuming `/api/v1/events/stream` backed by Supabase Realtime or subscribe directly to the public serial-only broadcast channel.

---

### 2.5 `MockSmsAdapter` → Bangladeshi SMS Gateway + BullMQ / Redis Worker

**Current behavior:** `MockSmsAdapter` generates 4-digit OTP challenges (5-minute TTL, max 5 attempts) and persists `notifications` in `DatabaseState` for in-app preview.

**Production migration:**
1. Implement `BdSmsAdapter implements SmsAdapter` targeting a Bangladeshi BTRC-compliant SMS gateway (e.g., SSL Wireless, BulkSMSBD, Alpha SMS, or ElitBuzz) using Masking/Non-Masking sender IDs and Unicode Bangla (`UCS-2`) support.
2. **Async Queueing via BullMQ + Redis:**
   - `sendOtp`: dispatch immediately with strict per-IP & per-phone rate limits (Redis sliding window) + Cloudflare Turnstile / bot challenge on `/api/v1/public/otp`.
   - `queueSms`: persist the `Notification` record (`status: 'queued'`) in MongoDB and enqueue a BullMQ job keyed by `notification.id` (exponential backoff retries, dead-letter tracking, status transitions `queued → sent | failed`).
3. **Scheduled Background Worker (`worker/`):**
   - **Same-day & Follow-up Reminders:** Run `ReminderService.processDueReminders()` on a BullMQ repeatable schedule (e.g., 08:00 AM `Asia/Dhaka`). Idempotency keys (`same_day_reminder`, `follow_up_reminder`) guarantee zero duplicate SMS.
   - **Report Retention Cleanup:** Nightly job querying `reports` where `deleteAfter <= now`, deleting objects via `fileStore.remove(storagePath)`, and writing an `auditLogs` retention entry.

---

## 3. Environment & Factory Wiring (`apps/web/src/server/context.ts`)

`createServerContext()` is the single composition root. Select adapters via environment variables without touching route handlers or services:

| Variable | Local-First Default | Production Cloud Example |
|---|---|---|
| `MYCHAMBER_STORAGE_DRIVER` | `local` | `mongodb` |
| `MYCHAMBER_DB_PATH` | `.data/mychamber-db.json` | *(unused in `mongodb` mode)* |
| `MONGODB_URI` | *(unset)* | `mongodb+srv://...` |
| `MYCHAMBER_FILE_DRIVER` | `local` | `supabase` |
| `MYCHAMBER_UPLOADS_DIR` | `.data/uploads` | *(unused in `supabase` mode)* |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | *(unset)* | Supabase project credentials |
| `SUPABASE_STORAGE_BUCKET` | *(unset)* | `mychamber-clinical-private` |
| `MYCHAMBER_AUTH_DRIVER` | `demo` | `supabase` |
| `MYCHAMBER_AUTH_SECRET` | local dev secret | *(unused when JWT verified via JWKS)* |
| `MYCHAMBER_REALTIME_DRIVER` | `sse` | `supabase` |
| `MYCHAMBER_SMS_DRIVER` | `mock` | `bd_sms` |
| `REDIS_URL` | *(unset)* | `rediss://...` (BullMQ worker) |
| `BD_SMS_API_URL` / `BD_SMS_API_KEY` / `BD_SMS_SENDER_ID` | *(unset)* | Bangladeshi SMS provider credentials |

---

## 4. Bangladesh PDPA 2026 & Data Localization Checklist

Before onboarding live doctors and real patients under **Bangladesh's Personal Data Protection Act 2026**, complete every item below:

- [ ] **Legal Review of Data Localization:** Confirm with qualified Bangladeshi legal counsel whether patient health records and reports may reside in foreign cloud regions (e.g., MongoDB Atlas Singapore / Supabase Singapore) or must be hosted on in-country Bangladeshi infrastructure. Because persistence (`DataStore`) and files (`FileStore`) sit behind clean adapters, switching to a Dhaka-hosted MongoDB + S3-compatible MinIO instance requires **zero application rewrite**.
- [ ] **Notice & Explicit Consent:** Preserve the mandatory `/privacy` notice link and booking/Door-QR consent checkboxes; store consent timestamps on appointment records.
- [ ] **Minor / Guardian Consent (< 18):** Keep mandatory `guardianConsent` enforcement for all patients with `age < 18` across both online booking (`/book`) and Door QR (`/door/[chamberSlug]`).
- [ ] **Strict Data Minimization (No NID):** Collect only name, age, optional gender, phone, visit type, and optional short complaint. Never request National ID (NID) or unrelated personal identifiers.
- [ ] **Private Media & Auto-Deletion:** Enforce private buckets, short-lived signed URLs (`<= 5 min`), MIME + magic-byte checks, 5 MB file caps, and automated retention purging via `deleteAfter` (default 90 days).
- [ ] **Mandatory Audit Trail:** Log every private lab report view, prescription download, queue undo, and session override in `auditLogs` (`doctorId`, `actorId`, `action`, `targetId`, timestamp).
- [ ] **Rate Limiting & Bot Protection:** Protect `/api/v1/public/otp`, `/api/v1/public/appointments`, and `/api/v1/public/door/[chamberSlug]` with Redis rate limits and Turnstile/bot defense to prevent SMS pumping.
- [ ] **Data Processing Agreements (DPA) & Portability:** Execute DPAs with each chamber doctor and SMS/hosting sub-processor; guarantee full patient & content export (CSV/JSON) upon contract termination.
- [ ] **Backups & Incident Response:** Configure automated encrypted daily MongoDB snapshots with tested restore drills and a documented breach notification runbook.
