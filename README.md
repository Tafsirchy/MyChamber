<div align="center">

# MyChamber

**Calm, bilingual (`EN` / `বাংলা`) single-doctor website & complete daily chamber management platform.**

Built for independent physicians who want patient trust on the front door and a fast, paper-free assistant & doctor desk behind it.

[![Live Demo](https://img.shields.io/badge/Live_Demo-mychamber--eta.vercel.app-C2492F?style=flat-square&logo=vercel&logoColor=white)](https://mychamber-eta.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16-0B3B40?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-0F6E6E?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-0F6E6E?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-0F6E6E?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Tests](https://img.shields.io/badge/Unit_Tests-121_Passing-2E7D4F?style=flat-square)](#verification)
[![E2E](https://img.shields.io/badge/Playwright_E2E-6%2F6_Passing-2E7D4F?style=flat-square)](#verification)

[Live Demo](https://mychamber-eta.vercel.app) · [Demo Roles](#-instant-demo-access) · [Architecture](#-system-architecture) · [Quick Start](#-getting-started) · [Pre-Handover Guide](./MIGRATE.md) · [Design System](./DESIGN.md)

</div>

---

> **Demo Data Notice:** All doctor profiles (`Dr. Rafiqul Hasan (DEMO)`), BM&DC registration (`A-00000-DEMO`), schedules, patients, phone numbers, and uploaded previews in this repository are clearly marked **DEMO** fixtures for evaluation and verification only. Private/operational routes and demo pages are configured with `noindex, nofollow`.

<div align="center">

<table>
  <tr>
    <td align="center" width="50%">
      <img src="apps/web/public/images/demo-chamber-consultation.jpg" alt="MyChamber consultation room preview" width="100%" />
      <sub><b>Consultation Environment</b> — Calm & Coral design language</sub>
    </td>
    <td align="center" width="50%">
      <img src="apps/web/public/images/demo-chamber-waiting.jpg" alt="MyChamber waiting lounge preview" width="100%" />
      <sub><b>Waiting Lounge</b> — Privacy-safe serial-only TV queue</sub>
    </td>
  </tr>
</table>

</div>

---

## Why MyChamber?

Independent specialist chambers in Bangladesh often juggle phone calls, paper serial books, crowded waiting rooms, and scattered WhatsApp lab reports. **MyChamber** replaces that friction with one cohesive, mobile-first platform built around **two core principles**:

1. **Patient trust without alarm:** A calm 60–30–10 visual system (*warm white, deep teal, soft mint*) with strictly **one Warm Coral CTA** per screen so patients never hunt for the next step.
2. **Adapter-first architecture:** Runs 100% locally out of the box with persistent atomic storage and simulated SMS/email outboxes—while cleanly separating domain logic from PostgreSQL, Supabase/Auth, S3/R2 storage, BD SMS gateways, and Resend email for zero-rewrite production handover.

---

## Key Capabilities

| Area | Highlights |
| --- | --- |
| **Public Patient Site** | Bilingual (`EN` default, instant `বাংলা` switch), live interactive hero desk, chamber switcher, fee quick-check, editorial clinical focus areas, health guides hub (`/articles`), weekly schedule agenda (`/schedule`), digital visiting card (`/card` + `.vcf` export), and returning-patient footer tracker. |
| **Online Booking & Live Tracker** | 3-step OTP-verified serial wizard (`/book`) with `age < 18` guardian consent, optional email receipt, idempotency protection, simulated SMS preview drawer, real-time SSE queue tracking (`/booking/[token]`), and private lab report uploads. |
| **Door QR Walk-In Flow** | Zero-OTP chamber entrance self-registration (`/door/[chamberSlug]`) that routes pending requests to the assistant desk without consuming capacity until approved. |
| **Waiting-Room TV Display** | Zero-scroll, privacy-safe `/queue` screen designed for `1280×720` and `1920×1080` displays—shows serial numbers and delays only, **never patient names or phone numbers**. |
| **Assistant Workhouse** | Chamber-scoped queue board (`/panel/today`) with single Warm Coral `Next` action, walk-in entry, late-skip re-insertion, priority override, undo, Door QR approval strip, end-of-session cash reconciliation, A4/slip/QR poster print views (`/panel/print`), family-separated directory (`/panel/patients`), and UTF-8 CSV export (`/panel/cash`). |
| **Doctor Studio** | Cross-chamber overview (`/panel/doctor`), private visit notes, signed lab report viewer with audit logging, weekly/monthly schedule editor with conflict detection (`/panel/schedule`), leave & patient migration workflows (`/panel/leave`), 3-preset theme studio (`teal` / `blue` / `plum` with invariant Coral CTA at `/panel/content`), and granular assistant permissions + email outbox (`/panel/settings`). |
| **Email Service (Ready)** | Zero-dependency adapter supporting both local `MockEmailAdapter` and live `ResendEmailAdapter` (via native `fetch`). Automatically sends booking confirmations, cancellations, PDPA-safe lab report alerts (no attachments), delay/leave notices, and daily closing summaries. |

---

## Instant Demo Access

**Live Deployment:** **[https://mychamber-eta.vercel.app](https://mychamber-eta.vercel.app)**

No username or password is required in **demo mode**. Open the live links below directly (or run locally):

> **Note:** On the live Vercel preview, demo data is stored in ephemeral serverless `/tmp` storage and resets automatically on cold starts. See [MIGRATE.md](./MIGRATE.md) before connecting real patient data.

### Staff Portal ([`/panel/login`](https://mychamber-eta.vercel.app/panel/login) — One-Click Role Sign-In)

| Role | Demo Account | Scope |
| --- | --- | --- |
| **Doctor** | `Dr. Rafiqul Hasan (DEMO)` | All 3 chambers, dashboard, private notes, reports, schedule, leave, theme studio, settings & email outbox |
| **Assistant (Personal)** | `Karim Uddin (Al-Shifa Desk)` | `Al-Shifa Personal Chamber` (`full` mode: live queue, walk-ins, Door QR approval, cash reconciliation) |
| **Assistant (Diagnostic)** | `Nusrat Jahan (CarePlus Desk)` | `CarePlus Diagnostic Centre` (`quota` mode: online quota queue & print slips) |

### Patient & Public Preview Routes

| Flow | Live Link | Notes |
| --- | --- | --- |
| **Home & Trust Site** | [`/`](https://mychamber-eta.vercel.app) · [`/about`](https://mychamber-eta.vercel.app/about) · [`/services`](https://mychamber-eta.vercel.app/services) · [`/articles`](https://mychamber-eta.vercel.app/articles) · [`/schedule`](https://mychamber-eta.vercel.app/schedule) · [`/privacy`](https://mychamber-eta.vercel.app/privacy) | Toggle `EN` / `বাংলা` from the header |
| **Book a Serial + OTP** | [`/book`](https://mychamber-eta.vercel.app/book) | OTP code appears inside the **Simulated SMS Preview Drawer** |
| **Live Serial Tracker & Report Upload** | [`/booking/DEMO-TRK-0003`](https://mychamber-eta.vercel.app/booking/DEMO-TRK-0003) | Seeded tokens: `DEMO-TRK-0001` through `DEMO-TRK-0006` |
| **Door QR Walk-In (Zero-OTP)** | [`/door/al-shifa-dhanmondi`](https://mychamber-eta.vercel.app/door/al-shifa-dhanmondi) | Submits directly to the assistant's approval strip |
| **Waiting-Room TV Kiosk** | [`/queue`](https://mychamber-eta.vercel.app/queue) | Serial-only privacy display with fullscreen toggle |
| **Digital Visiting Card** | [`/card`](https://mychamber-eta.vercel.app/card) | Includes one-tap `.vcf` contact export |

---

## System Architecture

All domain services depend strictly on adapter interfaces inside `apps/web/src/server/adapters/types.ts`. Swapping local adapters for managed cloud services happens in **one wiring file** (`apps/web/src/server/context.ts`).

```mermaid
flowchart TB
    subgraph Clients["Client Surfaces (Next.js 16 App Router)"]
        P["Patient Site & Booking\n/ · /book · /booking/[token]"]
        Q["Door QR & TV Kiosk\n/door/[slug] · /queue"]
        S["Staff Portal (RBAC)\n/panel/today · /panel/doctor · /panel/settings"]
    end

    subgraph Core["Application Layer (apps/web/src/server)"]
        API["REST API (/api/v1/*) & SSE Stream"]
        SVC["Domain Services\nBooking · Queue · Schedule · Report\nPatientFee · Content · DoorQR · Reminder"]
        SH["@mychamber/shared\nZod v4 Schemas · i18n · Queue Rules\nSmart Fee Engine · Conflict Detector"]
    end

    subgraph Adapters["Swappable Adapters (Demo Today → Cloud at Handover)"]
        DB["DataStore\nLocalJsonStore → PostgreSQL"]
        AU["AuthAdapter\nDemoAuthAdapter → Supabase / Better Auth"]
        FS["FileStore\nLocalFileStore → S3 / R2 / Supabase Storage"]
        SM["SmsAdapter\nMockSmsAdapter → BD SMS Gateway"]
        EM["EmailAdapter\nMockEmailAdapter ↔ ResendEmailAdapter"]
        RT["RealtimeBus\nSseRealtimeBus → Redis Pub/Sub"]
    end

    P --> API
    Q --> API
    S --> API
    API --> SVC
    SVC --> SH
    SVC --> DB
    SVC --> AU
    SVC --> FS
    SVC --> SM
    SVC --> EM
    SVC --> RT
```

> **Production & Handover Ready?** See **[MIGRATE.md](./MIGRATE.md)** for the complete pre-handover checklist covering PostgreSQL, real authentication/MFA, private cloud storage, Bangladesh SMS gateways, Resend verification, secrets rotation, cron jobs, and SEO indexing flip.

---

## Design System (60–30–10 Calm & Coral)

| Role | Token | Hex | Screen Usage |
| --- | --- | --- | --- |
| Background | `--background` | `#FFFCF8` | Warm white page ground (less clinical than pure `#FFFFFF`) |
| Surface | `--surface` | `#FFFFFF` | Cards, forms, tables |
| Soft surface | `--muted` | `#E6F4F1` | Live serial box, selected rows |
| Text | `--foreground` | `#0B3B40` | Ink teal headings, body text, staff login & footer anchor |
| Primary | `--primary` | `#0F6E6E` | Header, links, active states (presets: `teal`, `blue #1F5A99`, `plum #6B3F75`) |
| Action | `--action` | `#C2492F` | **Invariant Warm Coral** — strictly 1 CTA (`Get my serial` / `Next`) |
| Success | `--success` | `#2E7D4F` | Confirmed & completed |
| Warning | `--warning` | `#F2B441` | Delayed & skipped (paired with `#0B3B40` ink text) |
| Danger | `--danger` | `#B3261E` | Errors & cancellations |

Status badges always combine **color + Lucide icon + localized text** (never color alone). Interactive controls enforce `≥ 44px` touch targets, `360px` zero horizontal overflow, and full form input preservation on errors.

---

## Security & Privacy Highlights

- **PDPA 2026 Aligned:** Explicit patient privacy consent + mandatory guardian consent for minors (`age < 18`).
- **Private Medical Uploads:** Stored outside `public/` with magic-byte MIME validation (`.pdf`, `.jpg`, `.png`, `.webp`, max 5 MB), 10-minute signed upload tokens, 5-minute signed download URLs, 90-day retention policy (`deleteAfter`), and mandatory `report_viewed` audit logs.
- **Zero-Leak Notifications:** Emails and SMS never attach medical files or include patient chief complaints.
- **Waiting-Room Privacy:** `/queue` displays serial numbers only—zero names, ages, or phone numbers.
- **BM&DC Ethics Default:** Public patient testimonials are **OFF** by default and carry an explicit ethics notice in `/panel/settings`.
- **RBAC Enforcement:** Assistant access is chamber-scoped and gated by doctor-configurable permissions (`canViewCash`, `canViewReports`, `canViewPrivateNotes`, `canCapturePrescription`).

---

## Getting Started

### Prerequisites

- **Node.js** `20+` (LTS recommended)
- **pnpm** `9+`

### Local Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/Tafsirchy/MyChamber.git
   cd MyChamber
   ```

2. **Install dependencies**
   ```bash
   pnpm install
   ```

3. **Optional: Configure environment variables**
   ```bash
   cp .env.example apps/web/.env.local
   ```
   > **No env file is required for local demo mode.** Set `RESEND_API_KEY` and `EMAIL_FROM` only when you want live email delivery via Resend.

4. **Start the development server**
   ```bash
   pnpm dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser. Demo data auto-seeds cleanly into `.data/mychamber-db.json` on first run.

---

## Verification

Run the full quality gate across the monorepo:

```bash
pnpm -r typecheck                  # TypeScript check (packages/shared + apps/web)
pnpm -r test                       # Vitest unit & component tests (121 passing)
pnpm --filter @mychamber/web build # Production Next.js build (Turbopack)
pnpm --filter @mychamber/web test:e2e # Playwright end-to-end suite (6/6 passing)
```

---

## Repository Structure

```text
MyChamber/
├── apps/web/
│   ├── src/app/                   # Next.js 16 App Router (public site, staff panel, API v1)
│   ├── src/components/            # Modular UI (site, booking, panel, shared, providers)
│   ├── src/server/
│   │   ├── adapters/              # LocalJsonStore, DemoAuth, LocalFileStore, SMS, Email, SSE
│   │   ├── services/              # Core business logic & transaction orchestration
│   │   ├── seed/demo-seed.ts      # Auto-seeded bilingual demo doctor & chamber fixtures
│   │   └── context.ts             # Single wiring point for all adapters & services
│   ├── e2e/                       # Playwright full-lifecycle E2E tests
│   └── public/images/             # Chamber & health guide visual assets
├── packages/shared/
│   └── src/                       # Zod v4 schemas, EN/BN dictionary, Dhaka date, queue & fee rules
├── docs/                          # Design specs, implementation plan, cloud adapter mapping
├── .env.example                   # Optional Resend / production env template
├── DESIGN.md                      # 60–30–10 Calm & Coral design token specification
├── MIGRATE.md                     # Pre-handover production migration & third-party checklist
└── task.md                        # Milestone & readiness tracker
```

---

## Handover Roadmap

- [x] Bilingual patient website, booking wizard, live SSE tracker & waiting-room TV kiosk
- [x] Door QR walk-in self-registration & assistant approval workflow
- [x] Assistant workhouse, cash reconciliation, print sheets & CSV export
- [x] Doctor studio, schedule conflict engine, leave migration & 3-preset theme studio
- [x] Adapter-based email service (`Mock` + `Resend` live integration)
- [ ] Swap `LocalJsonStore` → PostgreSQL (Supabase / Neon) with ACID transactions *(see [MIGRATE.md](./MIGRATE.md#4-database-migration-json-store--postgresql))*
- [ ] Swap `DemoAuthAdapter` → real password/MFA auth + staff management UI *(see [MIGRATE.md](./MIGRATE.md#5-authentication-migration-demoauthadapter--real-auth))*
- [ ] Swap `LocalFileStore` → private S3 / R2 / Supabase Storage + 90-day purge cron *(see [MIGRATE.md](./MIGRATE.md#6-private-file-storage-migration-localfilestore--cloud-object-storage))*
- [ ] Integrate Bangladesh SMS/OTP gateway & flip `isDemo: false` with verified doctor data *(see [MIGRATE.md](./MIGRATE.md#7-sms--otp-gateway-integration-bangladesh))*

---

## Documentation Index

- **[MIGRATE.md](./MIGRATE.md)** — Complete pre-handover production migration & third-party integration guide
- **[DESIGN.md](./DESIGN.md)** — Color tokens, typography, and screen-by-screen UI guidelines
- **[docs/cloud-migration-adapters.md](./docs/cloud-migration-adapters.md)** — Detailed cloud adapter mapping reference
- **[task.md](./task.md)** — Readiness checklist & milestone progress log

---

## License & Author

Built by **[Tafsirchy](https://github.com/Tafsirchy)**.

No open-source license file is currently attached to this repository; please contact the repository owner regarding reuse, deployment, or commercial licensing.
