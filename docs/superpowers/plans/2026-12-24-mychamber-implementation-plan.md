# MyChamber Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **MyChamber**, a bilingual (`en` default, `bn` switchable) single-doctor chamber website and full daily chamber management system for a clearly marked Demo Doctor, executed sequentially across Phases 1–5 with full multi-tenant & cloud-adapter compatibility.

**Architecture:** `pnpm` workspace monorepo containing `packages/shared` (Zod schemas, state machines, fee/schedule domain rules, i18n dictionary) and `apps/web` (Next.js App Router, Tailwind CSS + shadcn-style primitives, React Hook Form + TanStack Query, REST `/api/v1/*` route handlers, and pluggable server adapters `LocalJsonStore`, `LocalFileStore`, `SmsAdapter`, `AuthAdapter`, and `SseRealtimeBus`). Every phase updates `task.md` upon completion.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Zod, React Hook Form, TanStack Query, Lucide React, `qrcode`, Vitest, Playwright.

**Spec:** [2026-12-24-mychamber-design.md](../specs/2026-12-24-mychamber-design.md)

## Global Constraints

- **Color Budget (60-30-10):** `#FFFCF8` (`--background`), `#FFFFFF` (`--surface`), `#E6F4F1` (`--muted`), `#0B3B40` (`--foreground`), `#4A6366` (`--muted-foreground`), `#D5E5E2` (`--border`), `#0F6E6E` (`--primary`), `#C2492F` (`--action`), `#2E7D4F` (`--success`), `#F2B441` (`--warning`, paired with `#0B3B40` ink text), `#B3261E` (`--danger`).
- **Coral Restraint (`--action`):** Never use Coral for hover states (use `--muted`), menus, or Doctor Dashboard. Only ONE Coral CTA on Patient Site (`Get my serial`), ONE on Assistant Panel (`Next`), and NONE on Doctor Dashboard.
- **Three Theme Presets:** `teal` (`#0F6E6E`), `blue` (`#1F5A99`), `plum` (`#6B3F75`) — `--action` (`#C2492F`) never changes across presets.
- **Status Discipline:** Every appointment status (`booked`, `arrived`, `in_consultation`, `done`, `skipped`, `cancelled`, `no_show`) renders color + icon + localized text (never color alone).
- **Demo Integrity (Blueprint §2):** Visible `DEMO PROFILE / ডেমো প্রোফাইল` badge, fake BMDC `A-00000-DEMO`, `noindex, nofollow` metadata, zero unproven medical claims, testimonials off by default.
- **Bilingual & Fonts:** English (`en`) default with cookie-backed instant toggle to Bangla (`bn`) on shared URLs (`/book`, `/booking/[token]`, `/card`); load `Hind Siliguri` + `Plus Jakarta Sans`.
- **Mobile & Accessibility:** 360px mobile-first layout, 44px+ touch targets, 8px+ (`gap-2`) spacing, visible `focus-visible` rings, `prefers-reduced-motion`, preserve form inputs on validation/server errors.
- **Privacy & Multi-Tenancy:** Every persisted entity includes `doctorId`; waiting-room `/queue` displays serial numbers only (no patient names/phones); wait times explicitly marked as estimates.

## Review Focus

1. **Concurrent Booking & Idempotency Race:** Two simultaneous requests for the final `onlineCapacity` slot or duplicate submission with the same `idempotencyKey` -> tested in Task 3 (`BookingService.createOnlineBooking`).
2. **Guardian Consent & Booking Mode Boundaries:** Under-18 patient without guardian consent rejected; `quota` chamber rejects walk-in creation; `info_only` chamber rejects online booking -> tested in Task 2 & Task 3.
3. **Multi-Member Phone Sharing & Fee Suggestions:** Two family members sharing one phone keep distinct `patientNo`s and receive independent `new` / `follow_up` / `report` fee suggestions -> tested in Task 4.
4. **`Next` Arrival Guard & `End Session` Settlement Lock:** `Next` does not silently skip `arrived` or call `booked` without confirmation flag; `End Session` rejects locking until unsettled patients are resolved and records cash drawer variance -> tested in Task 4.
5. **Schedule Overlap / Short-Travel Conflict & Leave Impact:** Overlapping weekly slots or <30m travel gaps between chambers are flagged/blocked; leave/rule edits report exact affected bookings and support migrate vs cancel -> tested in Task 4 & Task 10.

---

## Phase 1: Foundation, Design Tokens & Domain Core

### Task 1: Workspace Scaffold, Theme Tokens & Bilingual i18n

**Files:**

- Create: `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `tsconfig.base.json`
- Create: `apps/web/package.json`, `apps/web/next.config.ts`, `apps/web/tsconfig.json`, `apps/web/vitest.config.ts`
- Create: `apps/web/src/app/globals.css`, `apps/web/src/app/layout.tsx`
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/i18n/dictionary.ts`
- Create: `apps/web/src/components/providers/app-providers.tsx`
- Test: `packages/shared/src/i18n/dictionary.test.ts`

**Interfaces:**

- Produces: `Locale` (`'en' | 'bn'`), `DEFAULT_LOCALE = 'en'`, `ThemePreset` (`'teal' | 'blue' | 'plum'`), `getDictionary(locale: Locale)`, `THEME_PRESETS` token map.

- [ ] **Step 1: Initialize git & workspace manifests**

Create root `package.json`, `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `.gitignore` (ignore `node_modules`, `.next`, `.data`, `playwright-report`), and `tsconfig.base.json`. Initialize `git init`.

- [ ] **Step 2: Write failing test for bilingual dictionary parity & theme presets**

```ts
// packages/shared/src/i18n/dictionary.test.ts
import { describe, it, expect } from "vitest";
import { DEFAULT_LOCALE, getDictionary, THEME_PRESETS } from "./dictionary";

describe("i18n & theme presets", () => {
  it("defaults to English and has exact key parity between en and bn", () => {
    expect(DEFAULT_LOCALE).toBe("en");
    const enKeys = Object.keys(getDictionary("en")).sort();
    const bnKeys = Object.keys(getDictionary("bn")).sort();
    expect(enKeys).toEqual(bnKeys);
  });

  it("keeps Warm Coral action constant across teal, blue, and plum presets", () => {
    expect(Object.keys(THEME_PRESETS)).toEqual(["teal", "blue", "plum"]);
    for (const preset of Object.values(THEME_PRESETS)) {
      expect(preset.action).toBe("#C2492F");
    }
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm --filter @mychamber/shared test`
Expected: FAIL with missing module `./dictionary`

- [ ] **Step 4: Scaffold `apps/web` & `packages/shared`, CSS tokens, fonts, and `dictionary.ts`**

Install Next.js, React, Tailwind v4, Lucide, Zod, React Hook Form, TanStack Query, Vitest. Define exact CSS variables in `apps/web/src/app/globals.css` (`--background`, `--surface`, `--muted`, `--foreground`, `--muted-foreground`, `--border`, `--primary`, `--action`, `--success`, `--warning`, `--danger`) with `[data-theme="teal"|"blue"|"plum"]`, load `Hind Siliguri` + `Plus Jakarta Sans` in `layout.tsx`, and implement `getDictionary(locale)` + cookie-backed `I18nProvider` + `QueryClientProvider`.

- [ ] **Step 5: Run tests & typecheck to verify Task 1 passes**

Run: `pnpm --filter @mychamber/shared test && pnpm --filter @mychamber/web typecheck`
Expected: PASS

- [ ] **Step 6: Commit**

`git add -A && git commit -m "chore: scaffold monorepo, 60-30-10 design tokens, and en/bn i18n"`

---

### Task 2: Domain Schemas, Status State Machine & Fee/Schedule Rules (`packages/shared`)

**Files:**

- Create: `packages/shared/src/schemas/domain.ts`
- Create: `packages/shared/src/rules/queue-machine.ts`
- Create: `packages/shared/src/rules/fee-calculator.ts`
- Create: `packages/shared/src/rules/schedule-conflicts.ts`
- Create: `packages/shared/src/index.ts`
- Test: `packages/shared/src/rules/domain-rules.test.ts`

**Interfaces:**

- Produces: Zod schemas (`DoctorSchema`, `ChamberSchema`, `SessionSchema`, `AppointmentSchema`, `PatientSchema`, `VisitSchema`, `PaymentSchema`, `ScheduleRuleSchema`, `HolidaySchema`, `ReportSchema`, `ContentItemSchema`, `AuditLogSchema`), `canTransitionStatus(from, to)`, `suggestVisitFee(chamber, lastVisitAt, requestedType, now)`, `detectScheduleConflicts(rules, candidate)`.

- [ ] **Step 1: Write failing tests for state machine, under-18 guardian rule, fee calculation & schedule conflicts**

```ts
// packages/shared/src/rules/domain-rules.test.ts
describe("domain rules", () => {
  it("requires guardianConsent when patient age < 18", () => {
    /* assert OnlineBookingInputSchema fails without guardianConsent */
  });
  it("enforces valid queue status transitions", () => {
    /* booked->arrived->in_consultation->done allowed; done->booked rejected */
  });
  it("suggests report (0 BDT), follow_up, or new fee based on lastVisitAt days", () => {
    /* test 5d->0, 12d->followUpFee, 30d->newFee */
  });
  it("flags overlapping slots and <30m inter-chamber travel gaps", () => {
    /* test same weekday overlap and 15m gap across two chambers */
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/shared test`
Expected: FAIL

- [ ] **Step 3: Implement Zod schemas and pure domain rule functions**

Implement all Blueprint §7, §15, §16, §17 entities with `doctorId` on every tenant record, `bookingMode: 'full' | 'quota' | 'info_only'`, `OnlineBookingInputSchema` (enforcing `guardianConsent === true` when `age < 18` and `privacyConsent === true`), status transition guards, fee suggestion calculator, and weekday/monthly-week conflict detector.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @mychamber/shared test`
Expected: PASS

- [ ] **Step 5: Commit**

`git add packages/shared && git commit -m "feat(shared): add Zod domain schemas, queue machine, fee and conflict rules"`

---

### Task 3: Server Adapters, Demo Seed & Atomic `BookingService`

**Files:**

- Create: `apps/web/src/server/adapters/types.ts`
- Create: `apps/web/src/server/adapters/local-json-store.ts`
- Create: `apps/web/src/server/adapters/sms-adapter.ts`
- Create: `apps/web/src/server/adapters/realtime-bus.ts`
- Create: `apps/web/src/server/adapters/auth-adapter.ts`
- Create: `apps/web/src/server/seed/demo-seed.ts`
- Create: `apps/web/src/server/services/booking-service.ts`
- Test: `apps/web/src/server/services/booking-service.test.ts`

**Interfaces:**

- Consumes: `@mychamber/shared` schemas
- Produces: `store.withTransaction(fn)` (async mutex + atomic JSON write), `smsAdapter.sendOtp / queueSms`, `realtimeBus.publish(doctorId, event)`, `authAdapter.getSession(req)`, `bookingService.requestOtp / createOnlineBooking / createPanelBooking / cancelByToken`.

- [ ] **Step 1: Write failing tests for concurrency, idempotency & booking modes**

```ts
// apps/web/src/server/services/booking-service.test.ts
it("prevents overbooking and assigns unique sequential serials under 10 concurrent booking requests", async () => {
  /* onlineCapacity=3, Promise.all(10) -> 3 succeed with serials 1,2,3; 7 fail */
});
it("returns the existing appointment for duplicate idempotencyKey without consuming another slot", async () => {
  /* assert same serial & booked count */
});
it("blocks walk-in creation on quota chambers and online booking on info_only chambers", async () => {
  /* assert DomainError */
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement adapters, realistic Demo Doctor seed & `BookingService`**

Implement `LocalJsonStore` with in-process `AsyncMutex` + atomic temp-file rename persistence, `MockSmsAdapter` (stores OTPs + outbox messages inspectable in demo UI), `SseRealtimeBus` (`EventEmitter` channels per `doctorId`/`sessionId`), `DemoAuthAdapter` (signed/cookie demo session supporting `doctor`, `assistant-alshifa` [`chamberIds: ['ch-alshifa']`], `assistant-careplus` [`chamberIds: ['ch-careplus']`]), rich `demo-seed.ts` (3 chambers, bilingual services/FAQs, today's active session with `done`/`in_consultation`/`arrived`/`booked`/`skipped` mix, family patients sharing phone `01711000001`), and `BookingService`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @mychamber/web test`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web/src/server && git commit -m "feat(server): implement atomic store, adapters, demo seed, and BookingService"`

---

### Task 4: `QueueService`, `PatientFeeService`, `ScheduleService` & API v1 Routes

**Files:**

- Create: `apps/web/src/server/services/queue-service.ts`
- Create: `apps/web/src/server/services/patient-fee-service.ts`
- Create: `apps/web/src/server/services/schedule-service.ts`
- Create: `apps/web/src/server/services/content-service.ts`
- Create: `apps/web/src/app/api/v1/[...route]/route.ts` (or structured route handlers under `apps/web/src/app/api/v1/...`)
- Test: `apps/web/src/server/services/queue-schedule.test.ts`

**Interfaces:**

- Consumes: `store`, `smsAdapter`, `realtimeBus`, `authAdapter`, `bookingService`
- Produces:
  - `queueService.next(sessionId, actor, { callBookedAnyway? })`, `undo(sessionId, actor)`, `skip(appointmentId, actor)`, `setPriority(appointmentId, reason, actor)`, `delaySession(sessionId, minutes, actor)`, `cancelSession(sessionId, message, actor)`, `endSession(sessionId, { settlements, countedCash }, actor)`
  - `patientFeeService.searchByPhoneOrNo(doctorId, query)`, `recordPayment(input, actor)`, `getDailyCashSummary(doctorId, date, chamberId?)`
  - `scheduleService.ensureUpcomingSessions(doctorId, days=30)`, `saveWeeklyRule(...)`, `addHoliday(...)`
  - REST endpoints under `/api/v1/public/*`, `/api/v1/panel/*`, `/api/v1/events/stream`.

- [ ] **Step 1: Write failing tests for queue `Next`/arrival guard, `Undo`, `Skip`, `End Session` cash variance, family lookup & lazy 30-day generator**

Test:

1. `Next` marks active `in_consultation` `done`, picks lowest `queueOrder` among `arrived`; throws `NO_ARRIVED_PATIENTS` if only `booked` exist unless `callBookedAnyway: true`.
2. `Undo` restores previous snapshot and appends an `auditLog`.
3. `End Session` rejects if any patient is unsettled; accepts settlements (`no_show`, `cancelled`, `reschedule` with capacity+1 rollover), records `cashVariance = countedCash - expectedCash`, locks session.
4. `ensureUpcomingSessions` is idempotent across repeated calls and `addHoliday` returns exact `affectedBookings` count before confirmation.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement services and `/api/v1/*` route handlers**

Keep all routes verifying `doctorId` from server context (`DemoDoctor` for public routes, `authAdapter` for `/panel/*`) and validating inputs with `packages/shared` Zod schemas. Update `task.md` Phase 1 checklist.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web task.md && git commit -m "feat(server): complete Phase 1 services, REST v1 routes, and update task.md"`

---

## Phase 2: Patient Trust Site & Atomic Serial Booking

### Task 5: Public Patient Layout, Theme Provider & Trust Pages

**Files:**

- Create: `apps/web/src/components/site/site-header.tsx`
- Create: `apps/web/src/components/site/site-footer.tsx`
- Create: `apps/web/src/components/site/sticky-mobile-bar.tsx`
- Create: `apps/web/src/components/site/demo-banner.tsx`
- Create: `apps/web/src/components/shared/status-badge.tsx`
- Create: `apps/web/src/app/(site)/layout.tsx`
- Create: `apps/web/src/app/(site)/page.tsx`
- Create: `apps/web/src/app/(site)/about/page.tsx`
- Create: `apps/web/src/app/(site)/services/page.tsx`
- Create: `apps/web/src/app/(site)/services/[slug]/page.tsx`
- Create: `apps/web/src/app/(site)/schedule/page.tsx`
- Create: `apps/web/src/app/(site)/privacy/page.tsx`
- Test: `apps/web/src/components/shared/status-badge.test.tsx`

**Interfaces:**

- Consumes: `contentService`, `scheduleService`, `getDictionary`
- Produces: Public SSR/RSC pages with `robots: { index: false, follow: false }` (demo safeguard), `StatusBadge` (always color + Lucide icon + localized label), `SiteHeader` (EN/বাংলা toggle + subtle Demo Role Switcher pill), `StickyMobileBar` (360px sticky Call / WhatsApp / single Coral `Get my serial`).

- [ ] **Step 1: Write failing component test for `StatusBadge` & single-Coral CTA rule**

Assert `StatusBadge` renders both an accessible text label and icon for all 7 statuses (never color-only), and warning/skipped uses `#0B3B40` ink text on `#F2B441`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Build Patient Site layout, Home (`/`), About, Services, Schedule & Privacy**

Craft `/` with calm editorial trust: Demo notice + verified BMDC `A-00000-DEMO` + Degrees/Posts (no hype claims), **"Where the Doctor Sits Today"** live card (chamber, timing, fee breakdown, live serial box in Soft Mint `#E6F4F1`, single Coral `Get my serial` CTA), Services overview, Weekly Multi-Place Schedule filterable by area, FAQ accordion, and PDPA 2026 `/privacy`.

- [ ] **Step 4: Run test & build check**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web build`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web && git commit -m "feat(site): add bilingual patient trust pages and 60-30-10 UI shell"`

---

### Task 6: 3-Step OTP Serial Booking (`/book`), Live Tracker (`/booking/[token]`) & QR Card (`/card`)

**Files:**

- Create: `apps/web/src/app/(site)/book/page.tsx`
- Create: `apps/web/src/components/booking/booking-wizard.tsx`
- Create: `apps/web/src/components/booking/sms-preview-drawer.tsx`
- Create: `apps/web/src/app/(site)/booking/[token]/page.tsx`
- Create: `apps/web/src/components/booking/live-queue-tracker.tsx`
- Create: `apps/web/src/app/(site)/card/page.tsx`
- Create: `apps/web/src/app/api/v1/public/card/vcf/route.ts`
- Test: `apps/web/src/components/booking/booking-wizard.test.tsx`

**Interfaces:**

- Consumes: `POST /api/v1/public/otp`, `POST /api/v1/public/appointments`, `GET /api/v1/public/queue/[token]`, `POST /api/v1/public/appointments/[token]/cancel`, `/api/v1/events/stream`.

- [ ] **Step 1: Write failing test for booking wizard validation & input preservation**

Verify form retains entered name/age/phone on OTP/server error (never resets form), displays guardian consent field dynamically when `age < 18`, and disables online booking on `info_only` chambers.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement `/book`, `/booking/[token]`, and `/card`**

- `/book`: Step 1 Chamber & open date -> Step 2 Patient info + visitType + privacy & under-18 guardian consent -> Step 3 4-digit OTP (with Demo SMS Preview Drawer showing simulated SMS) -> Instant Serial Ticket + link to `/booking/[token]`.
- `/booking/[token]`: Live SSE updates (`currentSerial`, `patientsAhead`, estimated wait explicitly marked _"Estimated time, not a guarantee"_, doctor delay banner, chamber map/address, 1-tap self-cancel).
- `/card`: Printable/shareable QR visiting card linking to the site + `Save Contact (.vcf)` endpoint. Update `task.md` Phase 2 checklist.

- [ ] **Step 4: Run test & typecheck**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web task.md && git commit -m "feat(booking): add 3-step OTP booking, SSE live tracker, QR card, and update task.md"`

---

## Phase 3: Assistant Workhouse & Daily Chamber Operations

### Task 7: Panel Auth (`/panel/login`), Scoped Shell & Assistant Today Queue (`/panel/today`)

**Files:**

- Create: `apps/web/src/app/(panel)/panel/login/page.tsx`
- Create: `apps/web/src/app/(panel)/panel/layout.tsx`
- Create: `apps/web/src/components/panel/panel-shell.tsx`
- Create: `apps/web/src/app/(panel)/panel/today/page.tsx`
- Create: `apps/web/src/components/panel/today-queue-board.tsx`
- Create: `apps/web/src/components/panel/walk-in-modal.tsx`
- Create: `apps/web/src/components/panel/end-session-modal.tsx`
- Test: `apps/web/src/components/panel/today-queue-board.test.tsx`

**Interfaces:**

- Consumes: `/api/v1/panel/auth/*`, `/api/v1/panel/sessions/today`, `/api/v1/panel/sessions/[id]/next|undo|delay|cancel|end`, `/api/v1/panel/appointments`.

- [ ] **Step 1: Write failing test for Coral `Next` button exclusivity & chamber scoping**

Verify `/panel/today` uses White/Soft Mint surface with `Next` as the sole Coral `--action` button, renders separate `Online` vs `Walk-in` quota meters (`walk-in` hidden on `quota` chambers), and scopes chambers to the signed-in assistant's `chamberIds`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement `/panel/login`, `PanelShell`, and `/panel/today`**

Include 1-tap `Next` (with confirmation dialog if no `arrived` patient is waiting), `Undo` banner, `Walk-in / Phone Booking` modal (no OTP), `Skip` (re-queue +2), `Urgent Priority` modal (requires reason, keeps serial), `Delay` SMS notice modal, `Cancel Day`, and `End Session` settlement + cash count variance modal.

- [ ] **Step 4: Run test & typecheck**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web && git commit -m "feat(panel): add demo auth, scoped panel shell, and assistant Today queue"`

---

### Task 8: Print View (`/panel/print`), Patient History (`/panel/patients`) & Cash Summary (`/panel/cash`)

**Files:**

- Create: `apps/web/src/app/(panel)/panel/print/page.tsx`
- Create: `apps/web/src/app/(panel)/panel/patients/page.tsx`
- Create: `apps/web/src/app/(panel)/panel/cash/page.tsx`
- Create: `apps/web/src/app/api/v1/panel/export/csv/route.ts`
- Test: `apps/web/src/app/(panel)/panel/cash/cash-permissions.test.tsx`

- [ ] **Step 1: Write failing test for permission-gated cash visibility & family member separation**

Assert assistant with `canViewCash: false` sees a clear restricted state on `/panel/cash` instead of doctor revenue totals, and searching `01711000001` displays distinct family member cards by `patientNo`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement `/panel/print`, `/panel/patients`, `/panel/cash`, and CSV export**

- `/panel/print`: Toggle between **A4 Full Day List** and **Small Serial Slips** with dedicated `@media print` CSS (`page-break-inside: avoid`, chamber name/time/serial).
- `/panel/patients`: Search by phone or `patientNo`, view visit timeline, add new family member under same phone, see smart fee suggestion badge (`New` / `Follow-up` / `Free Report`).
- `/panel/cash`: Daily cash summary per chamber & combined, discount breakdown with reasons, closing variance log, and CSV download. Update `task.md` Phase 3 checklist.

- [ ] **Step 4: Run test & build check**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web build`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web task.md && git commit -m "feat(panel): add print sheets, family patient history, cash summary, and update task.md"`

---

## Phase 4: Doctor Dashboard, Multi-Place Schedule, Studio & TV Queue

### Task 9: Doctor Dashboard (`/panel/doctor`) & Waiting-Room TV Queue (`/queue`)

**Files:**

- Create: `apps/web/src/app/(panel)/panel/doctor/page.tsx`
- Create: `apps/web/src/app/(site)/queue/page.tsx`
- Test: `apps/web/src/app/(site)/queue/queue-privacy.test.tsx`

- [ ] **Step 1: Write failing test for `/queue` privacy & Doctor Dashboard zero-Coral rule**

Assert `/queue` renders active serial numbers (`currentSerial` and next 3 serials) and NEVER outputs patient names or phone numbers in DOM/text; assert `/panel/doctor` renders calm Ink Teal & White metrics with zero `--action` Coral buttons.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement `/panel/doctor` & `/queue`**

- `/panel/doctor`: Live patient funnel (`booked`, `arrived`, `waiting`, `done`, `no_show`), flagged report-review patients, chamber-by-chamber cash & visit comparison, and private visit notes drawer (hidden from assistants unless `canViewNotes` enabled).
- `/queue`: High-contrast full-screen waiting-room display showing chamber name, doctor delay notice (if any), **Now Serving Serial**, **Next Up Serials**, and auto-updating via SSE.

- [ ] **Step 4: Run test & typecheck**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web && git commit -m "feat(doctor): add Ink Teal doctor dashboard and privacy-safe /queue TV screen"`

---

### Task 10: Weekly Multi-Place Schedule Editor (`/panel/schedule`) & Leave Calendar (`/panel/leave`)

**Files:**

- Create: `apps/web/src/app/(panel)/panel/schedule/page.tsx`
- Create: `apps/web/src/app/(panel)/panel/leave/page.tsx`
- Test: `apps/web/src/app/(panel)/panel/schedule/schedule-editor.test.tsx`

- [ ] **Step 1: Write failing test for overlap warning & leave affected-booking prompt**

Test that submitting an overlapping rule displays the conflict error and preserves form inputs, and selecting a leave range with active bookings surfaces the exact affected count + migrate/cancel choice before confirming.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement `/panel/schedule` & `/panel/leave`**

Support weekly/biweekly/monthly-week rules per chamber, `bookingMode` (`full` / `quota` / `info_only`), capacity split, one-off session exceptions, 30-day preview, and leave calendar with simulated SMS outbox notices.

- [ ] **Step 4: Run test & typecheck**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web && git commit -m "feat(schedule): add multi-place weekly rules editor and leave calendar"`

---

### Task 11: Content & Theme Studio (`/panel/content`) & Settings (`/panel/settings`)

**Files:**

- Create: `apps/web/src/app/(panel)/panel/content/page.tsx`
- Create: `apps/web/src/app/(panel)/panel/settings/page.tsx`
- Test: `apps/web/src/app/(panel)/panel/content/theme-studio.test.tsx`

- [ ] **Step 1: Write failing test for theme preset persistence (`teal`/`blue`/`plum`)**

Verify switching preset updates `doctor.theme.preset`, triggers public layout revalidation, and keeps `--action: #C2492F`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement `/panel/content` & `/panel/settings`**

- `/panel/content`: Live `Teal` / `Blue` / `Plum` preset previewer, bilingual profile bio, services, and FAQ editor (strictly ethical fields, testimonials disabled toggle with BMDC notice).
- `/panel/settings`: Per-chamber fees, `followUpDays`, `reportFreeDays`, `lateSkipOffset`, `avgConsultMins`, and assistant permission toggles (`canViewCash`, `canViewReports`, `canViewNotes`). Update `task.md` Phase 4 checklist.

- [ ] **Step 4: Run test & build check**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web build`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web task.md && git commit -m "feat(studio): add bilingual content/theme studio, chamber settings, and update task.md"`

---

## Phase 5: Release 2 Features & Final Verification

### Task 12: Private Report Uploads & Assistant Prescription Photo Capture

**Files:**

- Create: `apps/web/src/server/adapters/local-file-store.ts`
- Create: `apps/web/src/server/services/report-service.ts`
- Create: `apps/web/src/app/api/v1/public/uploads/sign/route.ts`
- Create: `apps/web/src/app/api/v1/panel/reports/[id]/route.ts`
- Modify: `apps/web/src/app/(site)/booking/[token]/page.tsx`, `apps/web/src/app/(panel)/panel/patients/page.tsx`, `apps/web/src/app/(panel)/panel/doctor/page.tsx`
- Test: `apps/web/src/server/services/report-service.test.ts`

- [ ] **Step 1: Write failing tests for file type/size validation, signed token expiry & view audit logging**

Test rejecting files > 5 MB or non-PDF/JPG/PNG MIME types, rejecting expired/invalid signed tokens, and appending an `auditLog` entry whenever a report or prescription photo is viewed.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement `LocalFileStore`, `ReportService`, upload/view routes & UI**

Patients can attach lab reports from `/booking/[token]`; assistants (when `canViewReports` enabled) or doctors can attach paper prescription photos on visit records; auto-retention `deleteAfter` timestamp stored and enforced.

- [ ] **Step 4: Run test & typecheck**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web && git commit -m "feat(release2): add signed private report uploads, prescription photos, and view audit logs"`

---

### Task 13: Door QR Walk-In Self-Registration (`/door/[chamberSlug]`) & Reminder Queue

**Files:**

- Create: `apps/web/src/app/(site)/door/[chamberSlug]/page.tsx`
- Create: `apps/web/src/server/services/reminder-service.ts`
- Modify: `apps/web/src/app/(panel)/panel/today/page.tsx`, `apps/web/src/app/(site)/card/page.tsx`
- Test: `apps/web/src/server/services/reminder-service.test.ts`

- [ ] **Step 1: Write failing tests for Door QR pending approval & follow-up/same-day reminders**

Test that Door QR creates a `pending_door` request that does not consume `walkInCapacity` until the assistant approves it, and `reminderService.processDue(now)` queues same-day and follow-up SMS notifications idempotently.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @mychamber/web test`
Expected: FAIL

- [ ] **Step 3: Implement `/door/[chamberSlug]`, Assistant Door Approval strip & `ReminderService`**

Render printable Door QR poster link from `/panel/print` or `/card`, let walk-in patients scan and submit details without OTP, and surface due reminders in the simulated SMS outbox drawer.

- [ ] **Step 4: Run test & typecheck**

Run: `pnpm --filter @mychamber/web test && pnpm --filter @mychamber/web typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

`git add apps/web && git commit -m "feat(release2): add Door QR walk-in queue and follow-up reminder service"`

---

### Task 14: E2E Playwright Verification, Impeccable Polish, `DESIGN.md` & Cloud Adapter Guide

**Files:**

- Create: `apps/web/e2e/mychamber.spec.ts`, `apps/web/playwright.config.ts`
- Create: `DESIGN.md`, `docs/cloud-migration-adapters.md`
- Modify: `task.md`

- [ ] **Step 1: Write Playwright E2E test covering the full Patient → Assistant → Doctor lifecycle**

Test at `360x800` and `1280x800`: switch `EN <-> বাংলা`, book serial via `/book` OTP drawer, track on `/booking/[token]`, verify `/queue` shows serial only, sign in as Assistant on `/panel/today`, click `Next`, add walk-in, approve Door QR, settle `End Session` cash count, switch Doctor theme preset in `/panel/content`, upload report.

- [ ] **Step 2: Run full Vitest, Playwright, Typecheck, Lint & Production Build**

Run: `pnpm -r test && pnpm --filter @mychamber/web typecheck && pnpm --filter @mychamber/web lint && pnpm --filter @mychamber/web build && pnpm --filter @mychamber/web test:e2e`
Expected: ALL PASS with zero horizontal overflow at 360px and zero console/hydration errors.

- [ ] **Step 3: Write `DESIGN.md`, `docs/cloud-migration-adapters.md`, and mark `task.md` 100% Complete**

Document the implemented MyChamber design system tokens (`DESIGN.md`) and exact swap instructions for MongoDB Atlas, Supabase Auth/Storage/Realtime, Express, BullMQ/Redis, and Bangladeshi SMS gateways. Update `task.md` to 100% readiness.

- [ ] **Step 4: Final Commit**

`git add -A && git commit -m "chore: verify full E2E suite, add DESIGN.md, cloud guide, and complete task.md"`
