# MyChamber

**MyChamber** is a bilingual (`EN` default, `বাংলা` instant switch) single-doctor chamber website and complete daily chamber management system built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, and Zod v4.

> **Demo Notice:** All doctor profiles, schedules, patients, phone numbers, and BMDC registration (`A-00000-DEMO`) included in this repository are clearly marked **DEMO** data for showcase and verification purposes only.

## Key Features

- **Public Patient Site:** Calm medical-trust home page with live interactive hero desk, chamber switcher, fee quick-check, editorial clinical focus areas with symptom filters, expanding visit filmstrip, checkable arrival checklist, health guides hub (`/articles`), schedule directory (`/schedule`), digital visiting card (`/card` + `.vcf` export), and Ink Teal closing footer with returning-patient serial tracker.
- **Online Booking & Live Queue Tracker:** 3-step OTP-verified booking wizard (`/book`) with demo SMS preview drawer, real-time SSE queue tracker (`/booking/[token]`) with wait-time disclaimers, and private lab report uploads (PDF/JPEG/PNG/WebP with magic-byte validation and signed URLs).
- **Door QR Walk-In Self-Registration:** Zero-OTP chamber entrance registration (`/door/[chamberSlug]`) routed directly to the assistant's approval strip.
- **Waiting-Room TV Display:** Privacy-safe `/queue` screen showing serial numbers only (never patient names or phone numbers).
- **Assistant Workhouse (`/panel/today`, `/panel/print`, `/panel/patients`, `/panel/cash`):** Chamber-scoped queue board with single Warm Coral `Next` action, walk-in entry, Door QR approval strip, reminder SMS outbox, A4 / serial slips / Door QR poster print modes, family-separated patient directory, permission-gated cash reconciliation, and UTF-8 CSV export.
- **Doctor Studio (`/panel/doctor`, `/panel/schedule`, `/panel/leave`, `/panel/content`, `/panel/settings`):** Cross-chamber overview with private visit notes, multi-place weekly/monthly schedule editor with conflict detection, leave & exception calendar, 3-preset theme studio (`teal`, `blue`, `plum` with invariant Warm Coral `#C2492F` action token), and chamber fee/permission controls.

## Color & Design System (60-30-10)

| Role | Token | Hex | Purpose |
| --- | --- | --- | --- |
| Background | `--background` | `#FFFCF8` | Warm white page ground |
| Surface | `--surface` | `#FFFFFF` | Cards, forms, tables |
| Soft surface | `--muted` | `#E6F4F1` | Live desk & selected rows |
| Ink text | `--foreground` | `#0B3B40` | Headings, body, footer anchor |
| Primary | `--primary` | `#0F6E6E` | Header, links, active states (presets: teal / `#1F5A99` / `#6B3F75`) |
| Action | `--action` | `#C2492F` | Invariant Warm Coral — strictly 1 primary action per patient/assistant screen |
| Success | `--success` | `#2E7D4F` | Confirmed & done |
| Warning | `--warning` | `#F2B441` | Delayed & skipped (paired with ink text) |
| Danger | `--danger` | `#B3261E` | Errors & cancellations |

## Repository Structure

- `packages/shared` — Zod v4 domain schemas, bilingual dictionary (`en`/`bn`), `Asia/Dhaka` date helper, queue state machine, smart fee calculator, and schedule conflict detector.
- `apps/web` — Next.js 16 App Router application with local JSON atomic store, SSE event bus, mock SMS adapter, REST API (`/api/v1/*`), patient site, staff panel, TV display, Vitest unit tests, and Playwright E2E suite.
- `DESIGN.md` — Design system tokens and screen-by-screen guidelines.
- `docs/cloud-migration-adapters.md` — Adapter mapping for MongoDB Atlas, Supabase Auth/Storage/Realtime, BullMQ/Redis, and BD SMS gateways.
- `task.md` — Project readiness and milestone tracker.

## Getting Started

```bash
pnpm install
pnpm --filter @mychamber/web dev
```

### Verification Commands

```bash
pnpm -r typecheck
pnpm -r test
pnpm --filter @mychamber/web build
pnpm --filter @mychamber/web test:e2e
```
