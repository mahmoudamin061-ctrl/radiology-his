<p align="center">
  <img src="public/logo.svg" alt="RadFlow — Radiology Hospital Information System" width="420" />
</p>

# RadFlow — Radiology Hospital Information System :

**SBES150 Database Systems for Medical Data — Final Project, Phase 2**
Biomedical and Healthcare Data Engineering (BDE), Faculty of Engineering, Cairo University

**Live site:** https://radiology-his.vercel.app

| Team member | Student ID | Role | LinkedIn |
|---|---|---|---|
| Mahmoud Yossef | 4250196 | Team Leader | [mahmoud-yusif](https://www.linkedin.com/in/mahmoud-yusif-623677329/) |
| Omar Ehab | 4250185 | Team member | [omar-ehab](https://www.linkedin.com/in/omar-ehab-54545637b/) |
| Abdelrahman Nagy | 4250207 | Team member | [aelnagdy](https://www.linkedin.com/in/aelnagdy/) |

> **Seeded demo data only — no real patient information.** Every name, account
> and medical record in this system is invented sample data. The AI analysis
> and chatbot features are *assistance records only*; they never diagnose.
> The doctor's written report is the medical decision.

---

## Overview

RadFlow is a working web application for one hospital department —
**Radiology** — implementing the 16-entity database design from Phase 1
(ER diagram + relation diagram). It follows one patient journey end to end:

1. A **visitor** browses the exam catalog (with prices and preparation
   instructions), the radiologists and their working hours, and the imaging
   machines, and can send a contact message — no account needed.
2. A **patient** registers, signs in, and books an appointment. The system
   only offers free 30-minute slots **inside the chosen doctor's working
   hours**, shows the exam price from the catalog before confirming, and
   rejects double bookings of either the doctor or the machine. Bookings can
   be cancelled (which frees the slot) or rescheduled (with every rule
   re-checked).
3. A **technician** performs the study for a booked appointment and uploads
   the scan images. An **AI assist record** (classification, priority,
   key findings, confidence) is created with the study to help the doctor
   prioritise — it is not a diagnosis.
4. A **doctor** works a reporting queue ordered **critical-first** by AI
   priority, views the uploaded images, and writes the report (draft first,
   then final). One study per appointment and one report per study are
   enforced.
5. The patient sees the final report under **My Reports**, with a print view.
6. The **admin** sees a statistics dashboard computed live from the tables
   (revenue from catalog prices, appointments by modality/status, AI priority
   mix, equipment usage, booking trend), manages the exam catalog, machines,
   maintenance, user accounts and the contact inbox, and can inspect all
   16 database tables with their row counts.
7. Every signed-in user can ask the **assistant chatbot** about exam prices,
   preparation, doctor schedules and whether their report is ready. Answers
   are read from the live data, and the conversation is stored in
   `chat_sessions` / `chat_messages`.

## Screenshots

Captured from the current build (seeded sample data only). The same images
live in `docs/screenshots/` and are served by the live site under
`/screenshots/`, which is what the embeds below use.

| Visitor home | Exam catalog |
|---|---|
| ![Visitor home](https://radiology-his.vercel.app/screenshots/01-home.jpg) | ![Exam catalog](https://radiology-his.vercel.app/screenshots/02-catalog.jpg) |

| Sign in | Patient dashboard |
|---|---|
| ![Sign in](https://radiology-his.vercel.app/screenshots/03-login.jpg) | ![Patient dashboard](https://radiology-his.vercel.app/screenshots/04-patient.jpg) |

| Doctor dashboard | Technician worklist |
|---|---|
| ![Doctor dashboard](https://radiology-his.vercel.app/screenshots/05-doctor.jpg) | ![Technician worklist](https://radiology-his.vercel.app/screenshots/06-technician.jpg) |

| Admin statistics | RadFlow assistant (Gemini) |
|---|---|
| ![Admin statistics dashboard](https://radiology-his.vercel.app/screenshots/07-admin.jpg) | ![Assistant chat answered by Gemini](https://radiology-his.vercel.app/screenshots/08-chat.jpg) |

| Mobile home | Project team |
|---|---|
| ![Mobile home](https://radiology-his.vercel.app/screenshots/09-mobile.jpg) | ![Project team page](https://radiology-his.vercel.app/screenshots/10-team.jpg) |

## Features mapped to the project specification

### Essential functionalities (Final Project spec)

| Requirement | Where it is implemented |
|---|---|
| Home page for visitors | Visitor home: department overview, doctors + working hours, machines, exam catalog, contact form — no login required. |
| Different user categories, each can do different things | Four roles — **admin, doctor, technician, patient** — each with its own screens and permissions (see roles table below); visitors get the public pages. |
| User registration and login for secure access | Supabase Auth email login (passwords hashed server-side, never in our tables); patient self-registration via atomic `register_patient` RPC; deactivated accounts are refused and banned. |
| Each user has his own profile | 1:1 profile tables (`patients`, `doctors`, `technicians`) with an editable profile page per role, including allergies/emergency contact (patient), bio/specialization (doctor), shift/certification (technician), plus change-password with current-password check. |
| Static file serving and file uploads (e.g. patient scans) | Department photos served from `public/images/`; technicians upload one or more scan images per study to the private Supabase Storage bucket `scans`, previewed in doctor/patient views via signed URLs. |
| Appointments model between doctors and patients | `appointments` links patient + doctor + equipment + exam + date + time, with generated slots, cancel/reschedule, and the booking rules listed below. |
| Responsive design using a framework like Bootstrap | **Tailwind CSS** is used instead of Bootstrap — the equivalent utility framework: responsive breakpoints, grid/flex layouts and mobile-first classes throughout, so every screen works on phone and desktop. |
| Contact forms for user inquiries and requests | Public contact form → `contact_messages`; admin inbox with unread → read → resolved workflow. |
| Statistical analysis dashboard for administrative users | Admin dashboard: totals, revenue (from `exam_catalog` prices), completed revenue, appointments by status/modality, revenue by modality, AI priority mix, equipment usage, bookings trend, maintenance cost, unread contacts — all computed live from the tables (`computeStats`). |
| Dynamic as much as possible; documented, readable code | Every screen reads/writes the same data layer (`src/lib/core.js`, heavily commented); prices, slots, statistics and chatbot answers all come from the data, never hard-coded in the UI. |
| README describing the project and how to run it | This file. |

### Phase 1 design features carried into Phase 2

| Phase 1 feature | Implementation |
|---|---|
| `USER` login supertype, 1:1 profiles, admin = role | `users` + `patients`/`doctors`/`technicians` with unique `user_id`; admin is a role value with no profile table. |
| `EXAM_CATALOG` with prices | 11 exams (CT, MRI, X-Ray, Ultrasound, Mammography) with price, duration, body part, description, preparation; `appointments.exam_id` is the foreign key (no free-text exam type). |
| `DOCTOR_SCHEDULE` (day_of_week, start/end time) | Weekly hours per doctor; bookings must fall inside them — checked in `core.js` and by a SQL trigger. Doctors can add/remove their schedule rows (duplicate day rejected). |
| Anti-double-booking | `UNIQUE(doctor_id, appt_date, appt_time)` and `UNIQUE(equipment_id, appt_date, appt_time)` — as **partial** unique indexes in SQL (`WHERE status <> 'cancelled'`) so cancelling frees the slot. |
| 1:1 study per appointment, 1:1 report per study | Unique `studies.appointment_id` and unique `reports.study_id`; second study/report is rejected with a clear message. |
| Patient reached via appointment | `studies` has **no `patient_id`** by design — the patient is reached through `studies.appointment_id → appointments.patient_id`. |
| `AI_ANALYSIS` (classification, priority, key_findings, confidence) | One assist record created with each study; priority ∈ {`normal`, `abnormal`, `critical`}; doctor queue is critical-first. Assist only, never a diagnosis. |
| AI chatbot for patient + doctor | `chat_sessions` + `chat_messages`; provider chain Gemini → Meta Model API → local live-data answers (prices, preparation, schedules, report readiness, machines), keys server-side in `api/chat.js`. |
| Equipment `usage_count` (derived attribute) + `MAINTENANCE` | `usage_count` is computed as `COUNT(studies)` per machine (SQL view `equipment_usage`), never stored. Maintenance records block bookings: in-progress work blocks everything, scheduled work blocks its date. |

## User roles

| Role | Can do |
|---|---|
| **Visitor** (no account) | Browse home page, exam catalog (search/filter), doctors + hours, machines; send a contact message. |
| **Patient** | Register/login; edit profile; book/cancel/reschedule appointments in free slots inside doctor hours; view own appointments and final reports (print view); ask the assistant. |
| **Technician** | View booked appointments; perform a study (1:1 per appointment); upload/add scan images; view performed studies. |
| **Doctor** | Critical-first reporting queue; view images + AI assist record; write/edit/finalize the one report per study; manage own weekly schedule. |
| **Admin** | Statistics dashboard + charts; CRUD exam catalog and equipment (foreign-key-safe deletes); maintenance records and status; activate/deactivate/delete users (demo accounts protected); contact inbox; database view of all 16 tables. |

## Demo accounts

Seeded sample accounts (demo-only credentials for invented data):

| Role | Name | Username | Email | Password | Notes |
|---|---|---|---|---|---|
| Admin | Department admin | `admin` | `admin@radiology.demo` | `admin123` | Full dashboard + CRUD |
| Doctor | Dr. Sara Nabil | `dr.sara` | `sara@radiology.demo` | `doctor123` | Mon/Wed 09:00–13:00, Sat 10:00–12:00 |
| Doctor | Dr. Omar Fathy | `dr.omar` | `omar@radiology.demo` | `doctor123` | Tue/Thu 10:00–14:00 |
| Doctor | Dr. Laila Hassan | `dr.laila` | `laila@radiology.demo` | `doctor123` | Sun/Tue 09:00–12:00 (breast imaging) |
| Technician | Karim Adel | `tech.karim` | `karim@radiology.demo` | `tech123` | Morning shift, CT & X-Ray |
| Technician | Nour El Din | `tech.nour` | `nour@radiology.demo` | `tech123` | Evening shift, MRI safety |
| Technician | Mina George | `tech.mina` | `mina@radiology.demo` | `tech123` | Morning shift, Ultrasound & Mammography |
| Patient | Hana Adel | `hana` | `hana@patient.demo` | `patient123` | Has a booked CT, a final report and a draft-report study |
| Patient | Youssef Samy | `youssef` | `youssef@patient.demo` | `patient123` | Penicillin allergy on profile |
| Patient | Mariam Khaled | `mariam` | `mariam@patient.demo` | `patient123` | Booked chest X-ray; completed MRI Brain (critical AI priority) |
| Patient | Karim Nasser | `karim.patient` | `karim@patient.demo` | `patient123` | Contrast-dye allergy on profile |
| Patient | Salma Ibrahim | `salma` | `salma@patient.demo` | `patient123` | Mammography + CT bookings |
| Patient | Tarek Aziz | `tarek` | `tarek@patient.demo` | `patient123` | **Deactivated** (`is_active = false`) — login is refused; demonstrates admin deactivation |

Sign-in is by **email** (Supabase Auth). Accounts are created/linked by `scripts/seed-supabase.mjs`.
These accounts are intentionally **not** listed on the public site.

Data lives in Postgres and is shared across devices; there is no browser
reset. Re-seeding is a database operation (migrations + seed script below).

## Architecture

- **Frontend:** React 18 + TypeScript + Vite, styled with **Tailwind CSS**
  (responsive utility framework, used instead of Bootstrap — same purpose:
  mobile-first responsive layouts without hand-written CSS per component).
- **Data layer:** Supabase Postgres is the only source of truth.
  `src/lib/remote.ts` loads the rows RLS allows the session to see and
  writes mutations back with a diff sync; `src/lib/core.js` holds the
  business rules the UI validates with (re-enforced by Postgres
  constraints/triggers). Screens stay thin.
- **Backend:** Supabase Auth (email login), Postgres with Row Level
  Security on all 16 tables, RPCs for busy slots / registration /
  performing a study, private Storage bucket `scans` with signed URLs, and
  Vercel serverless functions `api/admin.js` (service_role, admin-verified)
  and `api/chat.js` (login required, context built server-side).
- **Static files:** department photos in `public/images/` are served as
  static assets by Vite/Vercel.
- **File uploads:** technician scan uploads go to the private `scans`
  bucket under `studies/{study_id}/…`; `images.file_path` stores the object
  path and the UI previews via short-lived signed URLs. `data_url` is legacy
  and stays NULL for new uploads.

## Database schema — the 16 tables

| # | Table | Key columns | Relationships / constraints |
|---|---|---|---|
| 1 | `users` | `user_id` PK, `auth_id` UQ FK → `auth.users`, `username` UQ, `email` UQ, `role`, `is_active`, `created_at` | Login supertype linked to Supabase Auth; no password column. `role` ∈ admin/doctor/technician/patient. |
| 2 | `patients` | `patient_id` PK, `user_id` UQ FK, `full_name`, `date_of_birth`, `gender`, `phone`, `blood_type`, `address`, `allergies`, `emergency_contact` | 1:1 profile of `users`. |
| 3 | `doctors` | `doctor_id` PK, `user_id` UQ FK, `full_name`, `specialization`, `license_no` UQ, `phone`, `bio` | 1:1 profile of `users`. |
| 4 | `technicians` | `technician_id` PK, `user_id` UQ FK, `full_name`, `shift`, `phone`, `certification` | 1:1 profile of `users`. |
| 5 | `equipment` | `equipment_id` PK, `name`, `modality_type`, `manufacturer`, `model`, `room_no`, `status`, `installed_year` | Modality ∈ CT/MRI/X-Ray/Ultrasound/Mammography; `usage_count` derived via view. |
| 6 | `appointments` | `appointment_id` PK, `patient_id` FK, `doctor_id` FK, `equipment_id` FK, `exam_id` FK, `appt_date`, `appt_time`, `reason`, `status` | Status ∈ booked/completed/cancelled; partial unique indexes on (doctor, date, time) and (equipment, date, time). |
| 7 | `studies` | `study_id` PK, `appointment_id` UQ FK, `equipment_id` FK, `technician_id` FK, `body_part`, `study_date`, `status` | 1:1 with appointment; **no `patient_id`** (reached via appointment). |
| 8 | `images` | `image_id` PK, `study_id` FK, `file_path`, `file_format`, `uploaded_at`, `data_url` | Many images per study; `file_path` is the private Storage object path. |
| 9 | `reports` | `report_id` PK, `study_id` UQ FK, `doctor_id` FK, `findings`, `impression`, `report_date`, `status` | 1:1 with study; status ∈ draft/final. |
| 10 | `contact_messages` | `message_id` PK, `sender_name`, `sender_email`, `subject`, `message`, `sent_at`, `status` | Status ∈ unread/read/resolved, default unread. |
| 11 | `ai_analyses` | `analysis_id` PK, `study_id` FK, `classification`, `priority`, `key_findings`, `confidence`, `model_name`, `analyzed_at` | Priority ∈ normal/abnormal/critical; assist record only. |
| 12 | `chat_sessions` | `session_id` PK, `user_id` FK, `topic`, `started_at` | One chat history per user. |
| 13 | `chat_messages` | `message_id` PK, `session_id` FK, `sender`, `message_text`, `sent_at` | Sender ∈ user/assistant; both sides stored. |
| 14 | `maintenance` | `maintenance_id` PK, `equipment_id` FK, `maintenance_date`, `type`, `description`, `cost`, `next_due_date`, `status` | Status ∈ scheduled/in_progress/done; blocks bookings (see rules). |
| 15 | `exam_catalog` | `exam_id` PK, `exam_name`, `modality_type`, `body_part`, `price`, `duration_min`, `description`, `preparation` | Price lives here once; appointments reference it. |
| 16 | `doctor_schedules` | `schedule_id` PK, `doctor_id` FK, `day_of_week`, `start_time`, `end_time` | `UNIQUE(doctor_id, day_of_week)`, `end_time > start_time`; 0 = Sunday. |

## Booking rules

Enforced in `src/lib/core.js` (`validateBooking`) and mirrored in SQL
(partial unique indexes + exclusion constraints + triggers):

1. **Inside doctor working hours** — the date's weekday must exist in
   `doctor_schedules` for that doctor, and the **whole exam must fit inside
   the shift**: `start_time ≤ appt_time` and
   `appt_time + duration_min ≤ end_time`. Starting before the shift ends is
   not enough if the exam would run past it.
2. **No doctor double-booking** — exact-start
   `UNIQUE(doctor_id, appt_date, appt_time)` over non-cancelled
   appointments, **plus duration overlap**: an appointment blocks
   `[appt_time, appt_time + duration_min)`, so a 09:05 booking clashes with
   a 09:00–09:20 exam. In SQL this is an **exclusion constraint**
   (`excl_doctor_no_overlap`, GiST over a generated `appt_range`), which —
   unlike a check-then-insert trigger — also rejects two overlapping
   bookings inserted concurrently.
3. **No equipment double-booking** — same pair of guards for the machine
   (`excl_equipment_no_overlap`).
4. **Cancelling frees the slot** — cancelled rows are history only; another
   patient can immediately book the same doctor/machine/time. (This is why
   the SQL uses partial unique indexes instead of plain `UNIQUE`.)
5. **Machine must be active** — equipment with `status <> 'active'`
   (e.g. Ultrasound 1, under maintenance in the seed) cannot be booked.
6. **Modality must match** — a CT exam needs a CT machine, an MRI exam an
   MRI machine, etc.
7. **Maintenance blocks bookings** — `in_progress` maintenance blocks all
   bookings on that machine; `scheduled` maintenance blocks bookings on
   that exact date only. Finishing the work reactivates the machine.
8. **Price from the catalog** — the price shown before confirming (and used
   in revenue statistics) is read from `exam_catalog.price` via `exam_id`;
   it is never typed in by hand.
9. **Reschedule re-checks everything** — moving an appointment runs the full
   validation again (excluding itself), so it cannot land in a clash or
   outside working hours; a failed reschedule leaves the appointment unchanged.
10. **Slots are generated, not typed** — the UI offers 30-minute slots
    generated from `doctor_schedules`, marking doctor-busy and machine-busy
    slots unavailable.

Related integrity rules: one study per appointment, one report per study,
**a study must use the machine booked for its appointment** (app check in
`createStudy`; SQL trigger `trg_study_machine`, plus
`trg_appointment_machine_locked` so the machine cannot be changed after a
study exists), foreign-key-safe admin deletes (an exam/machine/user with
history cannot be deleted — deactivate or edit instead), unique
username/email, and deactivated accounts cannot log in.

**Demo/SQL parity, precisely:** the schema, table/column names and the
rules above are mirrored. Intentional differences: (a) the app also rejects
bookings in the past — a booking-time rule, not a data rule, so SQL does not
enforce it (historical rows must stay insertable); (b) at perform time the
app requires the appointment to still be `booked` and the machine `active`,
while SQL enforces the permanent rules (booked machine matches, not
cancelled) so historical `completed` seed rows load; (c) SQL snapshots
`duration_min` onto the appointment row so the exclusion constraint can use
it — the demo reads it from `exam_catalog` each time.

## AI assist and chatbot — what they are (and are not)

- **AI analysis** is an *assist record*: when a technician performs a study,
  the system stores a classification, a priority
  (`normal` / `abnormal` / `critical`), key findings, a confidence value and
  the model name (`DemoAssist v1 (record only)`). In this demo the record is
  generated deterministically — **no real AI model reads the images**. Its
  purpose in the design is queue prioritisation: the doctor sees critical
  studies first and confirms or dismisses every flag in the report.
- **Chatbot** is a **provider chain** behind one serverless endpoint
  (`api/chat.js`, keys server-side only), grounded with live department
  context (exam catalog, doctor schedules, the signed-in user's summary):
  1. **Gemini** (`GEMINI_API_KEY`, model `gemini-3.5-flash-lite` by default,
     override with `GEMINI_MODEL`) — tried first.
  2. **Meta Model API** (`MODEL_API_KEY`, model `muse-ember-1.1` by
     default, override with `MODEL_API_MODEL`; never a Contributor variant,
     those train on data) — tried if Gemini has no key/quota.
  3. **Local rule-based assistant** — answers read from the **live tables**
     (prices/preparation from `exam_catalog`, hours from
     `doctor_schedules`, report readiness from `studies`/`reports`, machine
     status from `equipment`), so the demo/discussion never breaks.
  The chat screen shows which provider answered. Change a price in the
  admin catalog and every provider quotes the new price.
- **Chat endpoint hardening:** `/api/chat` requires a signed-in Supabase
  user (Bearer JWT verified server-side), ignores any client-supplied
  context, and builds context from Postgres itself. Cross-origin browser
  calls are rejected (403), each IP is rate-limited (20 requests /
  5 minutes per serverless instance), and messages are capped at 1,000
  characters. Honest scope: the in-memory limit is per instance; a shared
  rate-limit store is future work.
- Neither feature diagnoses, and the UI says so. Medical questions are
  directed to the doctor; the doctor's final report is the decision.

### Activating the AI chatbot providers (keys)

Keys are **never** in frontend code, this repo, or chat — only in Vercel
environment variables.

**Gemini (can be added anytime):**

1. Open [Google AI Studio](https://aistudio.google.com) → **Get API key**.
2. Copy the **"Default Gemini API Key"** from **Default Gemini Project**
   (clean free tier). Ignore the Gemini Project key until its
   payments-account issue is resolved.
3. Vercel → project `radiology-his` → **Settings → Environment Variables**
   → add `GEMINI_API_KEY` (Production).
4. Redeploy.

**Meta Model API:**

1. [dev.meta.ai](https://dev.meta.ai) → **Billing** → add a payment method
   (the dashboard blocks API use without one) and optionally set a spend
   limit.
2. **API keys** tab → copy the existing **"Playground"** key, or create a
   dedicated `radiology-his` key (copy it once).
3. Vercel → project `radiology-his` → **Settings → Environment Variables**
   → add `MODEL_API_KEY` (Production).
4. Redeploy.

Until a key is added (or if quota/billing blocks a provider), the chatbot
seamlessly uses the local live-data assistant.

## How to run

Requirements: Node.js 18+ and npm.

```bash
npm install        # install dependencies
npm run dev        # start the dev server, open the printed URL
npm test           # run the automated rule checks (no browser needed)
npm run build      # type-check + production build into dist/
npm run preview    # preview the production build locally
```

Backend setup is required — copy `.env.example` to `.env.local` and set
`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (publishable key). The
service_role key is server-only (`SUPABASE_SERVICE_ROLE_KEY` in Vercel /
local seed env) and must never be a `VITE_` variable. Locally, `/api/*`
serverless functions are not served by `vite preview`; use `vercel dev`
for chat/admin actions.

## How to deploy

> **Status:** merged to `main` (Supabase merge `0239b81`, auto-assignment merge `3c159a2`, images `de713b2`) and deployed to
> production at https://radiology-his.vercel.app with the Supabase project
> `radflow` (Frankfurt) as the only source of truth. Department/team JPG
> photos are not in Git history (snapshot-push limitation), so production
> deploys include `public/images/` via base64 text in Git + prebuild decode
> (a plain Git deploy previously returned 404 for those JPGs).

1. Supabase project (already created: `radflow`, Frankfurt): Email auth on,
   *Confirm email* off, private Storage bucket `scans`.
2. Apply migrations in order in the SQL Editor (or `supabase db push`):
   `0001_schema.sql`, `0002_seed.sql`, `0003_supabase_auth_rls.sql`,
   `0004_auto_assignment_booking.sql` (auto-assignment booking, equipment
   privacy, past-booking rejection, service_role grants),
   `0005_perform_study_guard.sql` (lets trusted security-definer updates
   such as perform_study() pass the appointment guard trigger; idempotent),
   `0006_final_report_lock_and_study_status.sql` (final-report lock +
   study status sync; applied live 2026-12-15).
3. Seed Auth demo accounts (idempotent; reads keys from env only):
   `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run seed:supabase`
4. Vercel env vars (Production + Preview): `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (Secret,
   server-only), plus optional `GEMINI_API_KEY` / `MODEL_API_KEY`.
5. Verify with `npm run test:rls` (needs `SUPABASE_URL` +
   `SUPABASE_ANON_KEY` env).
6. Deploy: JPGs are stored in Git as base64 text (`*.jpg.b64`) and the
   `prebuild` step (`scripts/decode-images.mjs`) restores the real `.jpg`
   files, so Git deploys keep the images. `npm run deploy:prod` also checks
   all 8 JPGs in `public/` and `dist/` and fails if any is missing.

## Project structure

```
radiology-his-app/
├── index.html                  # Title, meta description, favicon
├── public/
│   ├── logo.svg / logo-mark.svg / favicon.svg   # RadFlow brand assets
│   ├── images/                 # Department photos + team/ member photos
│   └── screenshots/            # README screenshots, served by the live site
├── src/
│   ├── main.tsx                # React entry point
│   ├── App.tsx                 # App shell: routing between role screens, session
│   ├── index.css               # Tailwind directives, base, print styles
│   ├── components/
│   │   └── ui.tsx              # Shared UI components (cards, badges, charts, …)
│   ├── pages/
│   │   ├── Visitor.tsx         # Home, catalog, doctors, contact, project team
│   │   ├── Auth.tsx            # Login / patient registration / profile
│   │   ├── Patient.tsx         # Booking slots, my appointments, my reports
│   │   ├── Doctor.tsx          # Critical-first queue, report editor, schedule
│   │   ├── Technician.tsx      # Worklist, perform study, image uploads
│   │   ├── Admin.tsx           # Dashboard charts, CRUD, inbox, database view
│   │   └── Chat.tsx            # Assistant chatbot screen
│   └── lib/
│       ├── core.js             # Business rules validated by the UI
│       ├── supabase.ts         # Browser Supabase client (public key only)
│       └── remote.ts           # Load from Postgres (RLS) + diff-sync writes
│       └── core.d.ts           # TypeScript declarations for core.js
├── scripts/
│   ├── test-booking.mjs        # Automated rule checks (npm test)
│   ├── test-chat-api.mjs       # Chat endpoint checks (npm test)
│   ├── test-rls.mjs            # Live RLS checks (npm run test:rls)
│   └── seed-supabase.mjs       # Create/link Auth demo accounts
├── supabase/
│   └── migrations/
│       ├── 0001_schema.sql     # PostgreSQL/Supabase schema (16 tables)
│       ├── 0002_seed.sql       # Seed rows + identity-sequence restart
│       ├── 0003_supabase_auth_rls.sql  # Auth link, RLS, RPCs, Storage policies
│       ├── 0004_auto_assignment_booking.sql  # Auto-assignment, equipment privacy
│       ├── 0005_perform_study_guard.sql  # perform_study guard fix (idempotent)
│       └── 0006_final_report_lock_and_study_status.sql  # final lock + status sync
├── api/
│   ├── chat.js                 # Serverless chatbot (login + server context)
│   └── admin.js                # Admin actions (service_role, admin-verified)
└── docs/
    ├── DISCUSSION_WALKTHROUGH.md  # Demo script + likely discussion questions
    └── screenshots/            # Screenshot JPGs embedded above
```

## Testing

`npm test` runs the suites against the real data layer and chat endpoint —
**157 checks, all passing** (129 booking/core checks in
`scripts/test-booking.mjs` + 28 chat checks in
`scripts/test-chat-api.mjs`), plus live RLS checks in
`scripts/test-rls.mjs` (`npm run test:rls`, needs Supabase env) — covering:

- the original booking rules (valid booking + catalog price, doctor clash,
  equipment clash, outside hours, non-working day, maintenance machine,
  study/report 1:1s);
- generated slots (working day, booked slot unavailable, non-working day empty);
- cancel frees the slot and rebooking succeeds; reschedule success, clash
  and outside-hours rejection;
- registration/profile rules, duplicate username/email rejection, no
  password stored on user rows, busy-slot intervals blocking slots;
- admin CRUD with foreign-key-safe deletes (exams, equipment, users),
  activate/deactivate, contact inbox workflow;
- chatbot history storage and live-data answers (MRI Brain price, doctor
  schedule, report readiness);
- maintenance blocking (in-progress and scheduled-on-date) and reactivation;
- study creation with multi-image uploads + AI record, draft-report
  finalization, doctor schedule add/remove/duplicate rejection;
- statistics sanity (revenue > 0, 16 table counts, AI priorities sum) and
  critical-first doctor queue ordering;
- chat hardening: unauthenticated/invalid JWT rejected (401), client
  context ignored, server-built context, cross-origin rejection, per-IP
  rate limit, local fallback replies from DB rows.

The SQL was additionally executed against a real local PostgreSQL during
development: schema + seed load cleanly, an overlapping booking is rejected
by the exclusion constraint even with the friendly trigger dropped, two
concurrent overlapping inserts result in exactly one commit, a study on the
wrong machine is rejected, and cancelling frees the interval for rebooking.

Each mutating group starts from a fresh `seed()` copy, and seed dates are
relative to today, so the suite passes on any day.

## Limitations and future work

- **Live verification done 2026-12-14/15.** Migrations 0001–0003 applied
  to the live Supabase project (16 tables, RLS 16/16, 64 + 4 policies,
  no password column, private `scans` bucket), 13 Auth demo accounts
  linked, merged and deployed. `npm run test:rls` against live:
  **18 passed, 0 failed** (anon catalog/doctors, anon denied patients,
  patient own-only, role change blocked, busy slots without patient data,
  exactly one of two simultaneous overlapping bookings succeeds, cleanup
  cancelled). Separate-session check: patient booked appointment #17 and
  the assigned doctor in a separate session saw it; visitor contact
  insert works; admin login works; deactivated account sees no rows;
  unauthenticated chat returns 401.
- **Auto-assignment booking (merged + deployed, migration 0004 applied
  live 2026-12-15).** Patient
  booking is exam + date + time + required reason only;
  `book_appointment_auto()` assigns a free active machine + radiologist
  (fewest bookings that day), direct patient inserts are blocked, past
  bookings are rejected (Africa/Cairo), technicians can change the machine
  before the study, and machine status/maintenance are admin+technician
  only — there is no public Equipment page/nav/section/counter, no machine
  names on visitor/patient/doctor screens, anon equipment access is revoked
  and `public_equipment()` is dropped. After login, Home is role-specific
  (patient next appointment + preparation + ready reports; doctor pending
  critical-first + today + weekly schedule; technician today worklist +
  machine status + studies awaiting upload; admin statistics + unread
  messages + maintenance alerts); the public home is visitors only.
  Migration 0004 also added the missing `service_role` grants that had
  made logged-in `/api/chat` return 401 `lookup_error:42501`. Final live
  verification 2026-12-15 after applying 0004: `npm run test:rls`
  **30 passed, 0 failed** (no 0004 SKIP; concurrent auto-bookings exactly
  one succeeded, winner cancelled), logged-in demo-patient chat returned
  200 `source=gemini` with a grounded CT preparation reply while
  unauthenticated chat stayed 401, and an auto-booking (CT Head,
  2026-12-16 09:30) was assigned a CT machine + a radiologist whose
  09:00-13:00 shift covers the 20-minute exam, then cancelled for cleanup.
  `npm test` **156 passed, 0 failed**; build clean.
- **Migration 0005 (perform_study guard fix).** External review found that
  after 0004, `perform_study()` failed with "Technicians may only change
  the machine before the study" because the guard trigger blocked the
  security-definer status change to `completed` — no study could be
  recorded. Reproduced live 2026-12-15 by the new full-flow `test:rls`
  coverage (34 passed, 1 failed: exactly that error; test booking cleaned
  up). `0005_perform_study_guard.sql` lets trusted definer updates
  (`current_user = 'postgres'`) pass while direct technician/patient edits
  keep the 0004 rules; it is idempotent if applied by hand first.
  Verified locally on embedded Postgres (PGlite): old guard blocks perform,
  0005 applied twice, perform completes, direct technician status change
  and patient machine change still blocked (5 passed, 0 failed). Migration
  0005 was then applied live in the SQL Editor (guard verified with the
  postgres pass-through present), and final live verification 2026-12-15:
  `npm run test:rls` **37 passed, 0 failed**, including the full flow —
  patient auto-books, patient direct machine change blocked, technician
  performs the study (appointment completed), assigned doctor finalizes
  the report, patient sees the final report, test data cleaned up — plus
  concurrent overlapping auto-bookings exactly one succeeding (winner
  cancelled). `npm test` **156 passed, 0 failed**; build clean.
- **Reliability fixes (merged to `main` and deployed; migration 0006
  applied live 2026-12-15).** Technician Equipment & Maintenance is
  read-only (admin writes); registration retry finishes an interrupted
  sign-up and deactivated accounts stay out; DICOM uploads show as file
  chips; null AI confidence is hidden; visitor/patient screens no longer
  imply choosing a doctor or show machine/technician details. Migration
  0006 syncs `studies.status` from reports (trigger + backfill) and locks
  final reports/images/scan files against doctor/technician edits (admin
  and SQL Editor keep their rights). Live verification after applying
  0006: `npm run test:rls` **54 passed, 0 failed**, including the full
  book → perform → final report flow, study status sync to `reported`,
  and final-report/image/scan locks; `npm test` **157 passed, 0 failed**
  (129 + 28); build clean, all 8 production JPGs present in `dist/`.
- **Seeded sample data only.** Demo accounts/passwords are documented
  above for invented data; rotate/remove them before any real use.
- **AI assist is a record, not a model.** No image is actually analysed;
  integrating a validated model (with proper clinical governance) is future
  work, and it must remain assist-only.
- **No DICOM viewer.** Uploaded DICOM files are shown as file chips, not previews;
  DICOM parsing/windowing (e.g. Cornerstone.js) and PACS integration are
  future work.
- **No payments/insurance.** Prices are shown and revenue is reported, but
  there is no checkout, invoicing or insurance claim flow.
- **Fixed 30-minute slots.** Slot length does not yet vary by exam duration,
  and there is no waiting list, reminders (SMS/email), or multi-department
  support — the design is one department, as specified.
