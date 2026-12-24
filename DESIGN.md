# MyChamber — Design System & Clinical UX Contract (`DESIGN.md`)

**System Name:** MyChamber (Doctor Chamber Website & Clinical Queue Platform)  
**Target Locale:** Bilingual English (`en`, default) & Bangla (`bn`) with instant cookie-backed switching and stable shared URLs  
**Visual Philosophy:** **Calm & Coral (60–30–10)** — warm, dignified medical clarity for anxious patients, low-glare operational efficiency for chamber assistants, and distraction-free clinical composure for doctors.

---

## 1. Color System — 60–30–10 Calm & Coral Balance

MyChamber strictly budgets visual weight across every surface:
- **60% Warm Neutral Surfaces:** Warm White canvas (`#FFFCF8`) and crisp White cards (`#FFFFFF`) keep medical pages approachable instead of sterile or harsh.
- **30% Clinical Brand & Mint Tints:** Deep Primary (`#0F6E6E` default) for identity headers/trust chrome and Soft Mint (`#E6F4F1`) for live serial callouts, selected rows, and low-glare assistant workspaces.
- **10% Action & Semantic Signals:** Warm Coral (`#C2492F`) reserved **exclusively** for the single primary action on eligible screens, alongside restrained semantic status tokens.

### Base CSS Custom Properties (`apps/web/src/app/globals.css`)

> **Important shadcn/Tailwind Rule:** Never map Warm Coral to `--accent` or hover backgrounds. Hover states ALWAYS use `--muted` / `--accent-surface`. Warm Coral is explicitly isolated to `--action`.

| Token | Value (Default `teal`) | Role |
|---|---|---|
| `--background` | `#FFFCF8` | Warm White page canvas |
| `--surface` | `#FFFFFF` | Cards, forms, modals, tables |
| `--muted` | `#E6F4F1` | Soft Mint live serial boxes, selected rows, hover fills |
| `--accent-surface` | `#E6F4F1` | Interactive hover surface (never Coral) |
| `--foreground` | `#0B3B40` | Ink Teal headings and primary body copy |
| `--muted-foreground` | `#4A6366` | Secondary labels, dates, hints, metadata |
| `--border` | `#D5E5E2` | Hairline card edges and table dividers |
| `--primary` | `#0F6E6E` | Deep Medical Teal header, active tabs, trust badges |
| `--primary-foreground` | `#FFFFFF` | High-contrast text on `--primary` |
| `--action` | `#C2492F` | **Warm Coral — SOLE primary CTA token** |
| `--action-foreground` | `#FFFFFF` | High-contrast text on `--action` |
| `--success` | `#2E7D4F` | Calm Green — confirmed booking, consultation done |
| `--warning` | `#F2B441` | Amber — session delay, skipped patient (ALWAYS paired with `#0B3B40` text) |
| `--warning-foreground` | `#0B3B40` | Ink Teal text on Amber for WCAG AA contrast |
| `--danger` | `#B3261E` | Real errors, cancellations, no-shows only (never routine notices) |

---

## 2. Three Calibrated Doctor Theme Presets

Doctors choose one of **three calibrated clinical presets** in `/panel/content` (`doctor.theme.preset`, persisted to storage and synchronized via `data-theme="..."` on `<html>`). **Free color pickers are intentionally forbidden** so WCAG AA contrast and clinical dignity can never be broken.

**Invariant Rule:** Warm Coral (`--action: #C2492F`) NEVER changes across presets.

| Preset (`data-theme`) | Display Name (EN / BN) | `--primary` | `--muted` / `--accent-surface` | `--border` | `--action` (Invariant) |
|---|---|---|---|---|---|
| `teal` *(Default)* | Medical Teal / মেডিকেল টিল | `#0F6E6E` | `#E6F4F1` | `#D5E5E2` | `#C2492F` |
| `blue` | Clinical Blue / ক্লিনিক্যাল নীল | `#1F5A99` | `#E8F1FA` | `#D2E1F0` | `#C2492F` |
| `plum` | Royal Plum / রয়্যাল প্লাম | `#6B3F75` | `#F3ECF5` | `#E2D4E6` | `#C2492F` |

Source of truth: `packages/shared/src/i18n/dictionary.ts` (`THEME_PRESETS`) and `apps/web/src/app/globals.css`.

---

## 3. Coral (`--action`) Restraint Matrix by Screen

Warm Coral works only because it is rare. Every route enforces a strict Coral budget verified by unit and Playwright E2E tests:

| Surface / Route | Leading Palette | Permitted Coral (`bg-[var(--action)]`) Elements | Forbidden Coral Uses |
|---|---|---|---|
| **Patient Home (`/`)** | Warm White + Deep Primary Header | **1 CTA:** `Get my serial` / `সিরিয়াল নিন` (mirrored in sticky 360px mobile bottom bar) | Nav links, badges, phone/WhatsApp links, FAQ toggles, secondary cards |
| **Online Booking (`/book`)** | Warm White + White cards | **1 CTA:** Final Step 3 `Confirm & Get My Serial` button | Step 1/2 Next buttons (use `--primary`), SMS preview drawer buttons |
| **Door QR Walk-In (`/door/[chamberSlug]`)** | Warm White + Primary chamber banner | **1 CTA:** `Request Walk-In Serial` submit button | Back link, live queue link |
| **Patient Info & Tracker (`/about`, `/services`, `/schedule`, `/card`, `/privacy`, `/booking/[token]`)** | Warm White + Soft Mint live box | **0** (or link back to `/book` on primary surfaces) | Cancel button uses `--danger`; Upload Report uses `--primary` |
| **Assistant Today Queue (`/panel/today`)** | Low-glare `#F5FAF8` + White + Soft Mint | **1 CTA:** `Next` / `পরবর্তী রোগী` button | Walk-in modal, Door QR Approve/Reject, Undo, Skip, Delay, End Session, Reminders |
| **Assistant Utility Views (`/panel/print`, `/panel/patients`, `/panel/cash`, `/panel/login`)** | White + Soft Mint | **0 Coral buttons** | Sign-in, Print, Search, CSV export all use `--primary` or neutral borders |
| **Doctor Dashboard & Studio (`/panel/doctor`, `/panel/schedule`, `/panel/leave`, `/panel/content`, `/panel/settings`)** | Ink Teal `#0B3B40` + White tabular cards | **0 interactive Coral buttons** | KPI cards, Save buttons, Theme selector cards, Leave controls (non-interactive preview swatch only) |
| **Waiting-Room TV Display (`/queue`)** | High-contrast Deep Primary + White | **0 Coral buttons** | Read-only display; no interactive sales chrome |

---

## 4. Appointment Status Discipline (Color + Icon + Text)

No status indicator in MyChamber may ever rely on color alone. Every badge rendered by `apps/web/src/components/shared/status-badge.tsx` combines **semantic tint/border + Lucide icon + localized EN/BN label**:

| Status (`AppointmentStatus`) | English Label | Bangla Label | Lucide Icon | Surface & Text Treatment |
|---|---|---|---|---|
| `booked` | Booked | বুকড | `CalendarCheck` | `bg-muted` + `text-primary` + `border-border` |
| `arrived` | Arrived | উপস্থিত | `UserCheck` | `bg-muted` + `text-foreground` + `border-primary/40` |
| `in_consultation` | In Consultation | চেম্বারে আছেন | `Stethoscope` | Solid `bg-primary` + `text-primary-foreground` |
| `done` | Done | সম্পন্ন | `CheckCircle2` | `#E8F5EE` tint + `--success` (`#2E7D4F`) text |
| `skipped` | Skipped | স্কিপ করা হয়েছে | `ClockAlert` | `--warning` (`#F2B441`) fill + Ink Teal `#0B3B40` text |
| `cancelled` | Cancelled | বাতিল | `XCircle` | `#FDECEC` tint + `--danger` (`#B3261E`) text |
| `no_show` | No Show | অনুপস্থিত | `UserX` | `#FDECEC` tint + `--danger` (`#B3261E`) text |

---

## 5. Typography & Bilingual Legibility

Fonts are loaded via `next/font/google` in `apps/web/src/app/layout.tsx` with `display: 'swap'`:
- **English & Tabular Numerals:** `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) mapped to `--font-plus-jakarta` (`--font-sans`).
- **Bangla Script:** `Hind Siliguri` (`400`, `500`, `600`, `700`, `bengali` + `latin` subsets) mapped to `--font-hind-siliguri` (`--font-bengali`), automatically activated on `:lang(bn)`.
- **Tabular Numerals (`tabular-nums`):** Required on all serial numbers (`#04`), patient counts, queue wait estimates, phone numbers, BMDC numbers, and BDT (`৳`) fee/cash tables so digits never jitter during live SSE updates.
- **Locale Routing:** Active locale is persisted in the `mychamber_locale` cookie and SSR-rendered on `<html lang="en|bn">`. URLs remain canonical and language-agnostic (`/book`, `/booking/[token]`, `/card`, `/door/[chamberSlug]`) so printed QR posters and SMS links work seamlessly regardless of viewer language.

---

## 6. 360px Mobile-First, Accessibility & Print Standards

- **Zero Horizontal Overflow at 360px:** Every patient, door QR, login, assistant, and doctor screen is verified in Chromium at `360x800` with `document.documentElement.scrollWidth <= window.innerWidth + 1`.
- **Touch Targets & Spacing:** All interactive buttons, links, checkboxes, and inputs enforce `min-h-[44px]` (and `min-w-[44px]` for icon buttons) with at least `8px` (`gap-2`) separation so anxious patients on entry-level Android phones and busy assistants never mis-tap.
- **Keyboard & Focus Visibility:** Every interactive control uses visible high-contrast focus outlines (`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary` or `outline-white` on dark headers).
- **Input Preservation on Error:** Forms (`BookingWizard`, `DoorCheckinView`, `ScheduleEditor`, `ContentThemeStudio`, `SettingsView`, `DoctorDashboardView`) never clear user-entered data on validation, OTP, conflict (`409`), or network errors.
- **Reduced Motion:** `globals.css` disables animations and transitions cleanly under `@media (prefers-reduced-motion: reduce)`.
- **Print Stylesheets (`@media print`):** `/panel/print` renders clean black-on-white A4 portrait (`12mm` margin) full-day desk rosters, cuttable per-patient serial slips, and printable Door QR walk-in posters while hiding panel chrome (`print:hidden`).

---

## 7. Medical Ethics, Privacy & Demo Safeguards

1. **Unambiguous Demo Marking:** Demo profiles carry a persistent `DEMO` badge, clearly synthetic BMDC registration (`A-00000-DEMO`), and `robots: { index: false, follow: false }` so demo pages are never indexed as real clinical practices.
2. **Factual Credentials Only:** No exaggerated claims ("100% cure", "25,000+ patients cured", fake star ratings). Testimonials default to `showTestimonials: false` and carry an explicit BMDC ethical compliance reminder in `/panel/settings`.
3. **Waiting-Room TV Privacy (`/queue`):** Public queue displays show **serial numbers, chamber names, and delay status ONLY** — patient names, phone numbers, ages, and clinical complaints are never transmitted or rendered.
4. **Honest Wait-Time Estimates:** Live trackers (`/booking/[token]`) always pair `patientsAhead × avgConsultMinutes` with an explicit bilingual disclaimer: *"Estimated time only — actual consultation time varies by patient"* / *"এটি আনুমানিক সময় — প্রকৃত সময় রোগী ভেদে পরিবর্তিত হতে পারে"*.
5. **Data Minimization & Minor Consent:** Booking collects only clinically operational fields (never National ID / NID). Patients under 18 automatically require explicit parent/guardian consent before booking or Door QR check-in.
6. **Private Medical Media & Auditability:** Uploaded lab reports and prescription photos are stored outside `public/`, validated via MIME + magic bytes + 5 MB size cap, served via short-lived HMAC-signed links, auto-flagged with 90-day `deleteAfter` retention, and recorded in `auditLogs` on every view.
