# MyChamber — Doctor Chamber Website & Management System Design

**Date:** 24 December 2026  
**Source Blueprint:** [Doctor Website Platform Blueprint and System Design.md](../../../Doctor%20Website%20Platform%20Blueprint%20and%20System%20Design.md)  
**Target:** Single-doctor chamber execution (**MyChamber**) with full multi-tenant & backend compatibility for the broader platform blueprint.

---

## 1. Intent & Why

Doctors in Bangladesh often rely on chaotic phone calls, paper notebooks, or generic Facebook pages for chamber serials. Patients feel anxious not knowing where the doctor sits today, what the consultation fee is, when their serial will come, or whether their turn was skipped. Meanwhile, chamber assistants (compounders) manage long queues under pressure, and doctors want a calm, dignified online presence without unethical marketing hype.

**MyChamber** solves both sides simultaneously:
- **For Patients:** Calm, honest clarity above the fold—verified credentials (BMDC number, degrees, hospital posts, zero unproven claims), today's sitting location, transparent fees, under-60-second serial booking, and a live queue tracker so patients wait with peace of mind.
- **For Assistants & Doctors:** A purpose-built chamber workhouse that unites online, phone, and walk-in serials into one atomic number series, streamlines the queue with one **Next** button, enforces smart fee & follow-up rules, reconciles daily cash, and supports sitting across multiple weekly places.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Bilingual (Bangla & English):** Instant BN/EN language switcher across the patient site, booking flow, assistant panel, and doctor dashboard. Use `Hind Siliguri` (with `Noto Sans Bengali` fallback) for crisp Bangla legibility and `Plus Jakarta Sans` / `Inter` for English & tabular numerals.
2. **Clearly Marked Demo Doctor Profile (Blueprint §2):** Launch with a realistic Internal Medicine & Cardiology specialist demo profile—clearly labelled `DEMO PROFILE / ডেমো প্রোফাইল` with an obviously fake BMDC number (`BMDC Reg: A-00000-DEMO`) and `noindex, nofollow` metadata. Zero unproven claims ("25,000+ patients", "100% cure") and testimonials disabled by default.
3. **Psychological Trust & Pinned Color System:** Strict adherence to the **60% neutral, 30% teal/mint, 10% coral & status** balance, the three doctor theme presets (`teal`, `blue`, `plum`) where Warm Coral (`--action: #C2492F`) remains constant, and screen-specific Coral restraint.
4. **Complete Daily Chamber Lifecycle:** Online + phone + walk-in unified serials, separate online/walk-in quotas, 1-tap `Next`, `Undo`, `Skip` (re-queue after N patients), `Urgent Priority` (keeps serial, adjusts queue order with reason), `Delay` broadcast, `Cancel Day`, `End Session` settlement & lock, and browser-printable A4 list + patient slips (`/panel/print`).
5. **Multi-Place Weekly Schedule Compatibility:** Support a doctor sitting at Own Chamber + Diagnostic Centre + monthly out-of-district visit with per-place rules, booking modes (`full`, `quota`, `info_only`), conflict detection (overlapping time / insufficient travel buffer), and 30-day session generation.
6. **Patient History, Smart Fees & Daily Cash:** Separate family members sharing one phone number via unique `patientNo`, auto-suggested fees (New / Follow-up / Free Report) based on `lastVisitAt`, daily cash summary per chamber and combined, leave calendar, and CSV export.
7. **Blueprint Architecture Compatibility:** Build using **Approach 1** (Modular Next.js App Router + `packages/shared` Zod contracts + Repository/Adapter layer) so Phase 1–4 run immediately out-of-the-box locally with persistent storage and live SSE/BroadcastChannel updates, while keeping every data model, API contract, and service boundary directly swappable to Express + MongoDB Atlas + Supabase Auth/Storage/Realtime + BullMQ/Redis + BD SMS Gateway.

### Non-Goals (Out of Scope for Current Release)
- Full digital prescription writing / e-Rx drug database (explicitly excluded per Blueprint §3).
- Online payment gateways (bKash/Nagad), live video consultation, or WhatsApp Business API integration (deferred to Later).
- Multi-doctor SaaS onboarding & billing UI (`/admin/doctors`, `/admin/plans`), though `doctorId` scoping is enforced in every data model and repository call so multi-tenancy plugs in cleanly later.
- Actual paid SMS carrier delivery in demo mode (modeled behind an `SmsAdapter` that logs/simulates OTP and notifications in-app, ready for a Bangladeshi SMS gateway).

### Anti-Goals (Must Never Happen)
- **No Coral Sprawl:** Never put Warm Coral on menus, badges, secondary buttons, or Doctor Dashboard KPIs. In shadcn/ui, keep hover background on `--muted` / `--accent-surface` and name Coral `--action`.
- **No Color-Only Statuses:** Every appointment status badge and waiting indicator MUST combine color + icon + text label (in active locale).
- **No Alarming Red Surfaces:** Keep `--danger` (`#B3261E`) strictly for real errors, cancellations, and no-shows—never large red banners for routine notices.
- **No Overbooking or Duplicate Serials:** Serial allocation must be atomic and idempotent even under concurrent requests.
- **No Patient Names on Public Queue Displays:** Any public/waiting-room status view shows serial numbers only, never patient names or phone numbers.
- **No Misleading Wait Promises:** Approximate wait time (`patientsAhead × avgConsultMins`) must always be explicitly labeled as an estimate, never a guarantee.

---

## 3. Design System & Psychological UX Rules

### 3.1 Color Tokens & Theme Presets
Base CSS custom properties (with `--action` kept distinct from shadcn's hover `accent`):

```css
:root {
  --background: #FFFCF8;        /* Warm White - less clinical than pure white */
  --surface: #FFFFFF;           /* Cards, forms, tables */
  --muted: #E6F4F1;             /* Soft Mint - live serial box, selected rows */
  --foreground: #0B3B40;        /* Ink Teal - headings & body */
  --muted-foreground: #4A6366;  /* Hints, dates, secondary labels */
  --border: #D5E5E2;            /* Card edges, dividers */
  --primary: #0F6E6E;           /* Deep Teal (default preset) */
  --primary-foreground: #FFFFFF;
  --action: #C2492F;            /* Warm Coral - ONLY primary CTA */
  --action-foreground: #FFFFFF;
  --success: #2E7D4F;           /* Calm Green - confirmed, done */
  --warning: #F2B441;           /* Amber - delay, skipped (paired with Ink Teal #0B3B40 text) */
  --danger: #B3261E;            /* Cancel, no-show, errors */
}
```

**Three Doctor Theme Presets** (stored in `doctor.theme.preset`; Coral `--action` never changes):
1. `teal` (Default): `--primary: #0F6E6E`, `--muted: #E6F4F1`, `--border: #D5E5E2`
2. `blue`: `--primary: #1F5A99`, `--muted: #E8F1FA`, `--border: #D2E1F0`
3. `plum`: `--primary: #6B3F75`, `--muted: #F3ECF5`, `--border: #E2D4E6`

### 3.2 Screen-by-Screen Restraint
| Screen | Leading Surface | Coral (`--action`) Rule | Design Mode |
|---|---|---|---|
| **Patient Site** (`/`, `/book`, `/schedule`, `/services`, `/about`, `/card`, `/booking/[token]`) | Warm White `#FFFCF8` + Deep Primary Header | **One** Coral button: `Get my serial` / `সিরিয়াল নিন` | Persuade + Operate (calm editorial trust, 360px mobile-first) |
| **Assistant Panel** (`/panel/today`, `/panel/patients`, `/panel/cash`, `/panel/print`) | White `#FFFFFF` & Soft Mint `#E6F4F1` (low eye strain) | **One** Coral button: `Next` / `পরবর্তী রোগী` | Operate (high scanability, 44px+ touch targets, 8px+ button gaps) |
| **Doctor Dashboard** (`/panel/doctor`, `/panel/schedule`, `/panel/content`, `/panel/settings`) | Ink Teal `#0B3B40` & White `#FFFFFF`, mostly calm tabular numbers | **None** | Operate + Read |

### 3.3 Appointment Status System (Color + Icon + Text)
| Status | Visual Treatment | Icon |
|---|---|---|
| `booked` | Primary Teal outline/tint (`#0F6E6E` text, `#E6F4F1` bg) | `CalendarCheck` |
| `arrived` | Soft Mint bg (`#E6F4F1`), Ink Teal text (`#0B3B40`), crisp border | `UserCheck` |
| `in_consultation` | Solid Primary (`#0F6E6E` bg, `#FFFFFF` text) | `Stethoscope` |
| `done` | Calm Green (`#2E7D4F` tint/badge) | `CheckCircle2` |
| `skipped` | Amber (`#F2B441` bg, Ink Teal `#0B3B40` text) | `ClockAlert` |
| `cancelled` / `no_show` | Danger Red (`#B3261E` subtle tint & text) | `XCircle` / `UserX` |

---

## 4. Architecture & Approaches

### Chosen Approach: Approach 1 — Blueprint-Compatible Sequential Modular Monorepo
We run locally / on a single stateful Node host during sequential Phase 1–5 development so every feature works end-to-end immediately with zero cloud blockers, while isolating persistence, auth, files, realtime, and SMS behind clean adapters ready for MongoDB Atlas, Supabase, Express, and BullMQ.

We structure the repository cleanly using `pnpm` workspaces:
```
apps/
  web/                  # Next.js (App Router, React, TypeScript, Tailwind CSS, shadcn/ui primitives)
    src/app/
      (site)/           # Public patient site: /, /about, /services, /services/[slug], /schedule, /book, /booking/[token], /card, /privacy, /queue, /door/[chamberSlug]
      (panel)/          # Assistant & Doctor workspace: /panel/login, /panel/today, /panel/patients, /panel/cash, /panel/schedule, /panel/leave, /panel/content, /panel/settings, /panel/doctor, /panel/print
    src/server/
      adapters/         # LocalJsonStore, LocalFileStore, SmsAdapter, RealtimeBus (SSE), AuthAdapter
      services/         # BookingService, QueueService, ScheduleService, PatientFeeService, ContentService, ReportService
      api/              # Route handlers mirroring Blueprint §9, §15, §16, §17 REST endpoints (/api/v1/...)
packages/
  shared/               # Zod schemas, TypeScript domain types, status state machines, BN/EN helpers
```

**Why Approach 1 over Approach 2 (Immediate Express + MongoDB + Supabase + Redis):**
- Approach 1 runs immediately on a single developer's machine with zero external cloud credentials required, while enforcing every Blueprint §6–§17 invariant (`doctorId` scoping, atomic serial locking with mutex/transaction semantics, idempotency keys, audit logs, Zod contracts, REST API shape).
- Sequential phases deliver V1 + TV Queue first cleanly, then layer Release 2 (Report upload, Prescription photo, Door QR, Follow-up reminders) and production cloud adapters (`MongoRepository`, `SupabaseStorageAdapter`, `SupabaseJwtAuthAdapter`, `BdSmsAdapter`) without rewriting UI or domain logic.

---

## 5. Domain Model & Core Workflows

### 5.1 Demo Doctor Seed Profile
- **Name (EN / BN):** Dr. Rafiqul Hasan (DEMO) / ডা. রফিকুল হাসান (ডেমো)
- **Qualifications:** MBBS (DMC), FCPS (Medicine), MD (Cardiology) — *Clearly labeled Demo*
- **BMDC No:** `A-00000-DEMO`
- **Chambers (Multi-Place Blueprint §17):**
  1. **Al-Shifa Personal Chamber (Own Chamber)** — Sat, Mon, Wed 5:00 PM – 9:00 PM | `bookingMode: 'full'` | Online quota: 20, Walk-in quota: 10 | Avg consult: 10 min | Fees: New 1000 BDT, Follow-up 600 BDT (within 14 days), Report 0 BDT (within 7 days)
  2. **CarePlus Diagnostic Centre** — Sun, Tue 4:00 PM – 7:00 PM | `bookingMode: 'quota'` | Online quota: 10, Walk-in quota: 0 (diagnostic centre manages its own walk-in desk externally; MyChamber manages only the fixed online allocation) | Avg consult: 8 min | Fees: New 1200 BDT, Follow-up 700 BDT
  3. **Cumilla Medical Camp (Monthly Visit)** — 1st Friday 10:00 AM – 2:00 PM | `bookingMode: 'info_only'` (shows phone & map without online serials, demonstrating all 3 booking modes)
- **Sample Staff & Active Seed:** Pre-seeded with Doctor account (`doctor`) plus two Assistant accounts scoped by `chamberIds` (`assistant-alshifa` assigned to Al-Shifa; `assistant-careplus` assigned to CarePlus), today's open session containing a realistic mix of `done`, `in_consultation`, `arrived`, `booked`, and `skipped` patients, and multi-visit family records so every screen is immediately rich and testable.

### 5.2 Key Functional Rules & Settled Decisions
1. **Locale & Routing (Approved Adjustment):**
   - Default locale is **English (`en`)** with an instant **EN / বাংলা** toggle persisted via cookie + SSR context. URLs stay clean and shared (`/book`, `/booking/[token]`, `/card`, `/panel/today`) so SMS links and QR codes never break across language switches.
2. **Authentication & Multi-Assistant Scoping (Our Call):**
   - `/panel/*` routes enforce `AuthAdapter` session validation. In demo mode, `/panel/login` provides one-click role sign-in (**Doctor**, **Assistant: Al-Shifa**, **Assistant: CarePlus**) plus a discreet **Demo Switcher** banner for seamless testing. Assistants only see chambers in their `chamberIds` and only view cash totals or private visit notes if `doctor.assistantPermissions` permits it.
3. **Booking Mode Semantics (Blueprint §17):**
   - `full`: Manages online + phone + walk-in serials in one shared series (`onlineCapacity` + `walkInCapacity`).
   - `quota`: Holds a fixed `onlineCapacity` (`walkInCapacity = 0`); assistant panel allows checking off/marking arrival & completion for MyChamber's online-booked patients without colliding with the diagnostic centre's own walk-in desk.
   - `info_only`: Public site shows chamber address, map, schedule, and phone number; no online serial booking.
4. **Atomic Booking & Idempotency:**
   - Patient selects chamber + open date → enters name, age, phone, `visitType` (`new` / `follow_up` / `report`), guardian consent checkbox if `age < 18`, privacy consent → verifies 4-digit OTP (in demo mode, OTP appears in a simulated SMS preview drawer so anyone can test without a carrier).
   - Server checks `idempotencyKey`, validates `onlineBooked < onlineCapacity` (and `booked < capacity`) inside an async mutex transaction, assigns `lastSerial + 1`, creates or links `patient` (`patientNo`), and issues a private tracking `token` (`/booking/[token]`).
   - Assistant walk-in/phone bookings (in `full` chambers) skip OTP and draw from `walkInCapacity` while sharing the same sequential `serial` counter.
5. **Queue State Machine, `Next`, Cash & End Session (Our Call):**
   - Valid transitions: `booked → arrived → in_consultation → done`, plus `skipped`, `cancelled`, `no_show`.
   - **`Next` action:** Marks current `in_consultation` as `done`, then calls the next `arrived` patient ordered by `queueOrder`. If no `arrived` patient is waiting but `booked` patients remain, it prompts the assistant before calling a `booked` patient directly.
   - **Undo / Skip / Urgent Priority:** Reversible snapshot stack for 1-step `Undo` with `auditLogs`; `Skip` shifts `queueOrder` down by `doctor.lateSkipOffset` (default 2); `Urgent Priority` moves patient to the front of waiting `queueOrder` with mandatory `priorityReason` while keeping their `serial` unchanged.
   - **Fee Timing & Reconciliation:** Fee can be recorded at check-in (`arrived`) or completion (`done`). `End Session` requires settling all remaining `booked`/`arrived`/`in_consultation`/`skipped` patients (`no_show`, `cancelled`, or rollover to next open session with capacity-override confirmation) and prompts the assistant to enter **actual counted cash** (recording any variance against system expected cash) before locking (`status: 'ended'`).
6. **Smart Fee Suggestion:**
   - Lookup patient by `(doctorId, phone)` — family members sharing a phone stay distinct via `patientNo`. Auto-suggests `report` (within `reportFreeDays`), `follow_up` (within `followUpDays`), or `new` fee, supporting discounts with `discountReason`.
7. **Lazy 30-Day Session Generation & Schedule Conflict Handling (Our Call):**
   - An idempotent `SessionGenerator` runs lazily on schedule/booking reads and whenever rules/exceptions save, ensuring sessions exist for the next 30 days without requiring a background cron in Phase 1–4.
   - Editing a rule or adding leave checks existing active bookings first, displays the exact affected count, and lets the doctor choose **Migrate bookings to new slot** (for time changes) or **Cancel & notify booked patients** (for closures/leave).

---

## 6. Sequential Phased Execution Plan

| Phase | Scope | Definition of Done |
|---|---|---|
| **Phase 1: Foundation, Design Tokens & Domain Core** | Monorepo (`apps/web`, `packages/shared`), Tailwind + shadcn tokens (`--action` Coral + 3 presets), `Hind Siliguri` + `Plus Jakarta Sans`, BN/EN dictionary, Zod schemas, atomic `LocalJsonStore` + `SmsAdapter` + `SseRealtimeBus` + `AuthAdapter`, Demo Doctor & multi-assistant seed | App boots cleanly; TypeScript & Vitest unit tests pass for atomic concurrent booking, fee calculation, and queue transitions |
| **Phase 2: Patient Trust Site & Booking Flow** | Public `/` (verified credentials, Today's Chamber clarity, Live Serial teaser, 1 Coral `Get my serial` CTA, sticky 360px mobile bar), `/about`, `/services`, `/services/[slug]`, `/schedule`, `/book` (3-step OTP booking), `/booking/[token]` (live SSE tracker + self-cancel), `/card` (QR + `.vcf`), `/privacy` | Mobile (360px) & desktop views pass visual/a11y checks; patient can book a serial in <60s and watch live serial updates |
| **Phase 3: Assistant Workhouse & Daily Operations** | `/panel/login`, `/panel/today` (White/Mint UI, Coral `Next` button, Walk-in/Phone modal, Undo, Skip, Urgent Priority, Delay/Cancel Day, End Session settlement + cash count), `/panel/print` (A4 list + thermal slips via `@media print`), `/panel/patients` (family-aware history & fee suggestion), `/panel/cash` (daily summary & CSV export) | Assistant can run a full chamber day end-to-end, print A4/slips, handle late/urgent/rollover patients, and close the day |
| **Phase 4: Doctor Dashboard, Multi-Place Schedule, Studio & TV Queue** | `/panel/doctor` (Ink Teal & White calm metrics, chamber breakdown, private visit notes), `/panel/schedule` (weekly rules, overlap/travel conflict detection, 30-day session generator), `/panel/leave` (holiday block + affected count + notify), `/panel/content` (bilingual service/FAQ editor + live `Teal`/`Blue`/`Plum` theme preset switcher), `/panel/settings` (fee/late rules & assistant permissions), `/queue` (waiting-room TV display showing serial numbers only, zero patient names) | Doctor can switch theme presets, edit bilingual content, manage multi-place rules without overlap, inspect metrics, and run waiting-room TV screen |
| **Phase 5: Release 2 Features (Reports, Prescriptions, Door QR, Reminders) & Production Readiness** | Patient report upload & signed private serving (`LocalFileStore` + size/type checks + `auditLogs` + retention policy), assistant prescription photo capture on visit records, `/door/[chamberSlug]` walk-in Door QR self-registration with assistant approval queue, follow-up & same-day reminder queue, Playwright E2E + Impeccable audit, `DESIGN.md`, and MongoDB/Supabase/Express/BD-SMS production adapter documentation | All V1 + Release 2 features work end-to-end; automated tests, lint, build, and browser verification pass; `task.md` reaches 100% readiness |

---

## 7. Left to the Builder

- Exact spacing tokens, responsive breakpoints, and component composition within the pinned 60-30-10 color budget and 44px+ mobile touch rules.
- Choice of lightweight QR library (`qrcode` / SVG) and `.vcf` generator implementation for `/card`.
- Exact storage file path (e.g., `.data/mychamber-db.json` gitignored) and in-process async mutex implementation for atomic serial locking.
