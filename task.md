# MyChamber — Readiness & Execution Tracker (`task.md`)

**Last Updated:** 2026-12-24  
**Current Stage:** All Phases Complete — 100% Ready

---

## Overall Readiness Summary

| Phase   | Name                                                                  | Status      | Progress                    |
| ------- | --------------------------------------------------------------------- | ----------- | --------------------------- |
| Phase 0 | Brainstorming, Design Spec & Implementation Plan                      | Done        | 100%                        |
| Phase 1 | Foundation, Design Tokens & Domain Core                               | Done        | 100%                        |
| Phase 2 | Patient Trust Site & Atomic Serial Booking                            | Done        | 100%                        |
| Phase 3 | Assistant Workhouse & Daily Chamber Operations                        | Done        | 100%                        |
| Phase 4 | Doctor Dashboard, Multi-Place Schedule, Studio & TV Queue             | Done        | 100%                        |
| Phase 5 | Release 2 (Reports, Prescriptions, Door QR, Reminders) & Verification | Done        | 100%                        |

---

## Phase 0 — Architecture & Design Readiness

- [x] Read and analyze `Doctor Website Platform Blueprint and System Design.md`
- [x] Align on Demo Doctor profile, Bilingual BN/EN, and 60-30-10 Calm/Coral design tokens
- [x] Select sequential Approach 1 (Local-first modular monorepo with production cloud adapters)
- [x] Write `docs/superpowers/specs/2026-12-24-mychamber-design.md` & run Builder Check review
- [x] Approve Design Doc (with English `en` default) & write step-by-step Implementation Plan (`writing-plans`)

## Phase 1 — Foundation, Design Tokens & Domain Core

- [x] Initialize `pnpm` workspace (`apps/web`, `packages/shared`) + Next.js App Router + TypeScript + Tailwind CSS
- [x] Configure 60-30-10 CSS design tokens (`--action` Warm Coral + `teal` / `blue` / `plum` presets) + `Hind Siliguri` & `Plus Jakarta Sans`
- [x] Build bilingual `en` (default) / `bn` dictionary & cookie-backed switcher with stable URLs
- [x] Implement `packages/shared` Zod schemas, status state machines, and fee/schedule rules
- [x] Implement `LocalJsonStore` (atomic mutex serial locking), `SmsAdapter`, `SseRealtimeBus`, `AuthAdapter`, and Demo Doctor seed (3 chambers, 2 chamber-scoped assistants, sample session & family patients)
- [x] Write & pass Phase 1 unit tests (concurrent booking, idempotency, queue transitions, fee suggestions)

## Phase 2 — Patient Trust Site & Booking Flow

- [x] Public Home `/` (verified credentials + local doctor portrait, `DEMO` badge + `noindex`, today's chamber clarity + live pulse serial preview, single Coral `Get my serial` CTA, Combination 1+2 Expanding Editorial Filmstrip & Live Patient Ticket Simulator with timestamped spines, animated 5-photo checkable preparation checklist queue with `All done!` + reset & direct assistance mini visiting card + `.vcf` save link, visual health awareness articles/videos filter with 3 matching editorial photos, interactive chamber gallery switcher, subtle `prefers-reduced-motion`-safe motion, sticky 360px bar)
- [x] `/about`, `/services`, `/services/[slug]`, `/articles`, `/articles/[slug]` (bilingual articles & educational videos with filter & disclaimer), `/schedule` (weekly multi-place view + area/place clarity), `/privacy`
- [x] `/book` 3-step OTP booking flow (age < 18 guardian consent, OTP preview drawer, idempotent booking)
- [x] `/booking/[token]` live SSE queue tracker (current serial, patients ahead, explicit estimate disclaimer, self-cancel)
- [x] `/card` scannable QR visiting card + `.vcf` Save Contact download

## Phase 3 — Assistant Workhouse & Daily Chamber Operations

- [x] `/panel/login` one-click Demo Role Sign-In + chamber-scoped `AuthAdapter`
- [x] `/panel/today` (White + Soft Mint UI, single Coral `Next` button, Walk-in/Phone booking, Undo, Skip, Urgent Priority, Delay/Cancel Day, End Session settlement + cash variance reconciliation)
- [x] `/panel/print` A4 full day list + per-patient serial slips (`@media print`)
- [x] `/panel/patients` family-aware search by phone/`patientNo`, visit history & smart fee suggestions
- [x] `/panel/cash` daily cash summary per chamber & combined, discount log, CSV export

## Phase 4 — Doctor Dashboard, Multi-Place Schedule, Studio & TV Queue

- [x] `/panel/doctor` Ink Teal & White analytical dashboard (counts, report flags, cash summary, private visit notes)
- [x] `/panel/schedule` weekly rules editor, overlap & short-travel conflict checks, lazy 30-day `SessionGenerator`
- [x] `/panel/leave` holiday/leave calendar with affected-booking count + migrate/cancel notification flow
- [x] `/panel/content` bilingual profile/services/articles/videos/FAQ editor + live `Teal` / `Blue` / `Plum` theme preset switcher
- [x] `/panel/settings` fee rules, late-skip offset, assistant permission toggles
- [x] `/queue` waiting-room TV screen (serial numbers only, zero patient names, auto-updating via SSE)

## Phase 5 — Release 2 Features & Final Verification

- [x] Patient report upload (`LocalFileStore`, size/MIME checks, signed private link, retention policy, view `auditLogs`)
- [x] Assistant prescription photo capture on visit records (permission-gated)
- [x] `/door/[chamberSlug]` Door QR walk-in self-registration + assistant approval queue
- [x] Follow-up & same-day reminder notification queue (`SmsAdapter` preview log)
- [x] Full Playwright E2E + Vitest suite + Impeccable UI/accessibility audit (360px & desktop) + `DESIGN.md` & Cloud Adapter handoff guide
