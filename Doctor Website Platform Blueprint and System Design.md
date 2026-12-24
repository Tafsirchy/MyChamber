# Doctor Website Platform: Blueprint and System Design

Prepared for Tafsir (BOONEC) · 22 December 2026

## 1. Product summary

One platform that runs many individual doctors’ websites. Each doctor gets their own branded site and domain, online serial booking, and a mobile panel for the chamber assistant. You maintain one codebase and add a doctor by adding data, not by copying a project.

| User              | What they need                                                              |
| ----------------- | --------------------------------------------------------------------------- |
| Patient           | Trust the doctor, find chamber time and fee, get a serial in under a minute |
| Assistant         | Today’s list, mark arrivals, add walk-ins, close a day                      |
| Doctor            | A respectable profile, fewer phone calls, patient reports before the visit  |
| You (super admin) | Create doctors, set plans, connect domains, support them                    |

## 2. Changes to the earlier Gemini plan

- **Drop unproven claims.** “25,000+ satisfied patients” and “accurate diagnosis” style lines are risky under medical advertising ethics. Show only facts the doctor can prove: degrees, BMDC number, posts, years.
- **Testimonials off by default.** Turn them on only for real, consented feedback after the doctor has checked BMDC rules.
- **Mark the demo clearly.** A fictional doctor must be labelled as a demo, with an obviously fake BMDC number and `noindex`.
- **Do not promise a top Google position.** Promise good SEO structure.

## 3. Scope

**Version 1 (sellable):** home, about, services, FAQ, chambers with map, serial booking, SMS confirmation, call and WhatsApp buttons, QR visiting card, assistant panel with walk-in and phone booking, live serial status, printed list and slip, end-of-day close, weekly schedule across several places, patient visit history, fee rules and daily cash summary, leave calendar, doctor content editor, super admin.

**Version 2:** private visit notes and prescription photos, chamber queue screen, door QR for walk-ins, report upload, follow-up and same-day reminders, health articles and videos, media gallery, Bangla and English switch.

**Later:** online fee payment (bKash, Nagad), video consultation, WhatsApp Business API, analytics. Digital prescription is a separate product; leave it out.

## 4. Architecture

```
Patient / Assistant / Doctor (mobile browser)
                 |
        Next.js web app (Vercel)
                 |  HTTPS, REST
        Express API (Node, TypeScript)
        |          |            |
   MongoDB      Supabase      Redis + BullMQ worker
   Atlas        - Auth             |
   (all app     - Storage     SMS / email provider
    data)       - Realtime
```

**The key rule: each piece of data has one home.** MongoDB holds all business data. Supabase handles staff login, private report files and live queue signals. Nothing is synced between two databases.

If you were not set on MERN, Supabase Postgres alone would be simpler and fits booking data well. The split above keeps MERN and still gives Supabase a clear job.

## 5. Tech stack

| Layer          | Choice                                               | Why                                    |
| -------------- | ---------------------------------------------------- | -------------------------------------- |
| Web            | Next.js (App Router), React, TypeScript              | Server rendering for SEO and speed     |
| UI             | Tailwind CSS, shadcn/ui, lucide icons                | Fast, consistent, themeable per doctor |
| Forms and data | React Hook Form, Zod, TanStack Query                 | One validation schema for web and API  |
| API            | Express, TypeScript                                  | Your MERN base                         |
| Database       | MongoDB Atlas, Mongoose                              | Primary store, transactions            |
| Auth           | Supabase Auth; API verifies the JWT                  | No hand-written password system        |
| Files          | Supabase Storage, private bucket                     | Short-lived signed links               |
| Live updates   | Supabase Realtime broadcast                          | “Now serving” number                   |
| Jobs           | BullMQ, Redis                                        | Reminders and retries                  |
| Messaging      | A Bangladeshi SMS gateway behind an adapter          | Easy to switch provider                |
| Quality        | Vitest, Playwright, ESLint, Prettier                 | Test booking end to end                |
| Operations     | GitHub Actions, Sentry, Pino logs                    | Catch failures early                   |
| Hosting        | Vercel (web); Render, Railway or a VPS (API, worker) | The worker must run continuously       |

## 6. Multi-doctor design

- Every record carries `doctorId`. The API takes it from the logged-in membership, never from the request body.
- `proxy.ts` (middleware in older Next.js) reads the hostname, such as `drname.yourbrand.com` or a custom domain, and loads that doctor’s site.
- Each doctor has a theme (colour, photo, section order) stored as data.
- Public pages are cached and revalidated when the doctor edits content.

| Role        | Access                                                                     |
| ----------- | -------------------------------------------------------------------------- |
| super_admin | All tenants and plans; patient reports only through a logged support grant |
| doctor      | Own site, chambers, appointments, reports                                  |
| assistant   | Own doctor’s queue and schedule; reports only if the doctor allows         |
| patient     | No account; phone OTP plus a private booking link                          |

## 7. Data model (MongoDB)

| Collection    | Main fields                                                                                | Index                                           |
| ------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| doctors       | slug, domains, name, degrees, bmdcNo, theme, plan, status                                  | unique slug, domains                            |
| memberships   | authUserId, doctorId, role                                                                 | unique (authUserId, doctorId)                   |
| chambers      | doctorId, name, address, geo, fees, weeklySlots                                            | doctorId                                        |
| sessions      | doctorId, chamberId, date, start, end, capacity, booked, lastSerial, currentSerial, status | unique (chamberId, date, start)                 |
| appointments  | doctorId, sessionId, serial, patient {name, age, phone}, isNew, status, consent            | unique (sessionId, serial); (doctorId, phone)   |
| reports       | appointmentId, storagePath, type, size, deleteAfter                                        | appointmentId                                   |
| contents      | doctorId, type (service, faq, article, video, gallery), locale, body, published            | (doctorId, type)                                |
| notifications | appointmentId, channel, template, sendAt, status, attempts                                 | (status, sendAt)                                |
| auditLogs     | actorId, action, target, at                                                                | (doctorId, at)                                  |
| patients      | doctorId, patientNo, name, age, phone, lastVisitAt, noShowCount                            | unique (doctorId, patientNo); (doctorId, phone) |
| visits        | patientId, appointmentId, doctorNote, prescriptionPath, followUpDate                       | (patientId, createdAt)                          |
| payments      | doctorId, appointmentId, amount, type, discountReason, receivedBy                          | (doctorId, createdAt)                           |
| holidays      | doctorId, chamberId, from, to, message                                                     | (chamberId, from)                               |

## 8. Booking flow

1. Patient picks a chamber and an open date.
2. Enters name, age, phone, new or returning, and accepts the privacy notice.
3. Verifies the phone with an OTP.
4. API checks an idempotency key, then in one MongoDB transaction: increments `booked` and `lastSerial` only if the session is open and below capacity, and inserts the appointment with that serial.
5. Screen shows the serial; the worker sends the SMS.

Step 4 stops two people getting the same serial or overfilling a day. Test it with many parallel requests.

Statuses: `booked → arrived → in_consultation → done`, plus `cancelled` and `no_show`. Closing a day sets the session to `closed` and queues an SMS to everyone booked.

## 9. API outline

| Method and path                            | Purpose                         |
| ------------------------------------------ | ------------------------------- |
| GET /v1/public/sites/:host                 | Site content and chambers       |
| GET /v1/public/sessions?chamberId=         | Open dates and remaining places |
| POST /v1/public/otp                        | Send code                       |
| POST /v1/public/appointments               | Book                            |
| POST /v1/public/appointments/:token/cancel | Cancel by private link          |
| POST /v1/public/uploads/sign               | Signed report upload            |
| GET /v1/panel/sessions/today               | Assistant queue                 |
| PATCH /v1/panel/appointments/:id           | Change status                   |
| POST /v1/panel/sessions/:id/close          | Close a day                     |
| CRUD /v1/panel/content, /chambers          | Editor                          |
| CRUD /v1/admin/doctors                     | Onboarding                      |

## 10. Pages

**Public:** `/`, `/about`, `/services`, `/services/[slug]`, `/book`, `/booking/[token]`, `/articles`, `/card` (QR card with save contact), `/privacy`.

**Panel:** `/panel/today`, `/panel/schedule`, `/panel/content`, `/panel/settings`.

**Admin:** `/admin/doctors`, `/admin/plans`.

Design for a 360 px phone first: large buttons, readable Bangla font (Hind Siliguri or Noto Sans Bengali), sticky call and book bar.

## 11. Repository layout

```
apps/
  web/      Next.js: (site) (panel) (admin)
  api/      Express: modules/{booking,chambers,content,auth}
  worker/   reminders, SMS, file cleanup
packages/
  shared/   Zod schemas and types
  ui/       shared components
  config/   tsconfig, eslint, tailwind
```

Use pnpm workspaces with Turborepo.

## 12. Security and patient data

Bangladesh’s Personal Data Protection Act 2026 applies to patient data. [BD Advocacy’s guide](https://bdadvocacy.com/guides/personal-data-protection-act-2026-compliance-bangladesh/) says the core duties are already in force, while fines start later.

- Clear notice and consent at booking; guardian consent for anyone under 18.
- Collect only what booking needs. No NID.
- Private files, signed links, size and type checks, auto-delete after a set period.
- Rate limits and bot protection on OTP and booking.
- Audit log for every report view; tested backups; a written breach plan.
- A data processing agreement with each doctor and vendor.

**Check before launch:** where data may be stored. Atlas and Supabase are foreign clouds, and published readings of the Act’s localisation rules differ. Ask a lawyer. Keep storage behind an adapter so it can move to a local server if required.

## 13. Build plan

Rough estimate for one developer working steadily; adjust to your hours.

| Phase                            | Weeks | Done when                                                                |
| -------------------------------- | ----- | ------------------------------------------------------------------------ |
| Setup, auth, tenancy             | 1–2   | Two test doctors cannot see each other’s data                            |
| Public site and editor           | 3–4   | A doctor’s site is filled from the panel                                 |
| Booking and assistant panel      | 5–9   | Parallel booking test passes; SMS, live serial, print and day close work |
| Domains, QR card, security, demo | 10–11 | Demo is ready to show doctors                                            |
| Version 2 features               | 12–15 | Reports and reminders work                                               |

Show the demo to three to five doctors after week 11 and build version 2 around what they ask for.

## 14. Selling it

Charge a one-time setup fee plus a monthly or yearly care plan covering hosting, support and updates. Bill SMS by usage. State in the contract that the doctor’s content and patient data can be exported if they leave.

## 15. Chamber day: patient, assistant and doctor

The serial system must cover the whole day, from booking to closing, not only the booking.

### Patient

| Concern                  | Rule in the system                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| Can I get a serial?      | Online, by phone through the assistant, or walk-in. All share one number series per session     |
| When should I come?      | Private link shows my serial, the serial now inside, how many are ahead and an approximate time |
| Doctor is late or absent | Assistant sends a delay or cancel SMS in one tap                                                |
| I arrived late           | Marked skipped, then seen after a set number of patients (doctor chooses, for example 2)        |
| I cannot use a website   | Call the chamber; OTP is not needed when the assistant books                                    |
| My privacy               | Any waiting-room screen shows serial numbers only                                               |

### Assistant or compounder

| Concern                       | Rule in the system                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| Today’s list                  | Serial, name, age, phone, new, follow-up or report visit, fee paid, status            |
| Print                         | Full day list on A4 and a small serial slip per patient, using browser print styles   |
| Updating as patients are seen | One **Next** button marks the current patient done and calls the next                 |
| Mistakes                      | Undo the last action; every change is logged                                          |
| Urgent patient                | Move up with a reason; the serial number stays the same, only the queue order changes |
| Online against walk-in        | Set places for each per session, so online booking cannot fill the whole day          |
| Internet is down              | Print the list at the start; the panel keeps a read-only copy; enter changes later    |

### Doctor

| Concern            | Rule in the system                                           |
| ------------------ | ------------------------------------------------------------ |
| No extra work      | The assistant runs everything; the doctor only needs to view |
| How many are left? | Counts of booked, arrived, seen and waiting                  |
| Report visits      | Flagged so the doctor can fit them between new patients      |
| Follow-up          | Assistant enters the return date given by the doctor         |
| End of day         | Summary of seen, no-show, cancelled and fees collected       |

### Ending a session

**Cancel day** and **End session** are separate buttons. Cancel day informs everyone booked. End session asks the assistant to settle anyone left: no-show, move to another date, or cancel. It then locks the list and saves the summary.

### Technical additions

- Statuses: `booked → arrived → in_consultation → done`, plus `skipped`, `cancelled` and `no_show`.
- Appointment fields: `source`, `visitType`, `queueOrder`, `priorityReason`, `feePaid`, `followUpDate`, `calledAt`, `doneAt`.
- Session fields: `onlineCapacity`, `walkInCapacity`, `delayMinutes`, `endedAt`.
- Endpoints: `POST /v1/panel/appointments` (walk-in or phone), `POST /v1/panel/sessions/:id/next`, `/undo`, `/delay`, `/end`, `GET /v1/public/queue/:token`.
- Pages: `/booking/[token]` shows live status; `/panel/print` prints the list and slips.
- Approximate time = patients ahead × average consultation minutes. Show it as an estimate, never a promise.

## 16. Features for a doctor’s own chamber

In their own chamber the doctor is also the owner, so the system should cover patients, money and staff as well as serials.

| Feature                           | What it does                                                                                          | Release |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- | ------- |
| Patient history                   | Search by phone or patient number; see past visits. Family members sharing a phone stay separate      | 1       |
| Fee rules                         | Suggests new, follow-up or free report fee from the last visit date; doctor sets the days and amounts | 1       |
| Daily cash summary                | Total collected, discounts and free visits, matched with the assistant at closing                     | 1       |
| Leave calendar                    | Blocks dates for leave, Eid or conferences and sends SMS to anyone already booked                     | 1       |
| Staff access                      | Each assistant has a login; doctor chooses who sees income and reports                                | 1       |
| Visit note and prescription photo | Doctor adds a private note; assistant photographs the paper prescription                              | 2       |
| Chamber queue screen              | A TV or tablet shows the current and next serial numbers                                              | 2       |
| Door QR for walk-ins              | Patient scans, enters details, assistant approves                                                     | 2       |
| No-show control                   | Reminder SMS; repeated no-shows are flagged to the assistant                                          | 2       |
| Doctor’s phone dashboard          | New against returning patients, busy days, no-show rate, monthly collection                           | 2       |

### How it works in the chamber

- Most doctors sit in several places (section 17). The chamber picker is hidden only when there is one.
- Visit notes and prescriptions are private to the doctor, unless the doctor grants an assistant access.
- The doctor can export patients and payments to CSV at any time.
- New panel pages: `/panel/patients`, `/panel/cash` and `/panel/leave`.

### Effect on the build plan

Release 1 features here add roughly 2 weeks for one developer. The demo moves from week 8 to about week 10 (week 11 with section 17), and release 2 follows it.

## 17. Weekly schedule across several places

One doctor may sit in different places on different days, so the week is organised by place.

### Example week

| Day                         | Place             | Time       | Serial handled by                      |
| --------------------------- | ----------------- | ---------- | -------------------------------------- |
| Saturday, Monday, Wednesday | Own chamber       | 5–9 pm     | This system                            |
| Sunday, Tuesday             | Diagnostic centre | 4–7 pm     | This system, quota or information only |
| First Friday of the month   | Another district  | 10 am–2 pm | This system                            |

### Rules

| Need                            | Rule in the system                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------ |
| Patient finds the doctor        | Home page shows where the doctor sits today and this week; filter by area                        |
| Each place differs              | Own address, map, phone, fee, serial limit, assistant and late-patient rule                      |
| Place has its own serial desk   | Choose per place: full booking, a fixed online quota, or only show the phone number              |
| Repeating visits                | Weekly, every two weeks, or a chosen week of the month                                           |
| One-off change                  | Change, add or cancel a single date without touching the weekly pattern                          |
| Time clash                      | The system refuses overlapping sessions and warns when travel time is too short                  |
| Assistants                      | Each sees only the places assigned to them                                                       |
| Money                           | Cash summary per place and combined for the doctor                                               |
| Patient history                 | One record per patient across all places, visible by role                                        |
| Booked date changes             | Before saving, show how many are booked; then SMS them the new date or place, or a cancel notice |
| Patient goes to the wrong place | Every SMS, slip and booking link shows the place name, time and map                              |

### Technical additions

- `chambers` gains `bookingMode`, `contactPhone` and `rules`.
- A new `scheduleRules` collection holds `chamberId`, weekday, week of month, start, end and capacity.
- A new `scheduleExceptions` collection holds changed, added and cancelled dates.
- A daily job creates `sessions` for the coming 30 days from these rules, without duplicates.
- `memberships` gains `chamberIds`.
- New pages: `/schedule` (public week view) and `/panel/schedule` (weekly editor).

These add about 1 week to release 1.
