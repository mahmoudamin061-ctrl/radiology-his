<p align="center">
  <img src="public/logo.svg" alt="RadFlow — Radiology Hospital Information System" width="420" />
</p>

# RadFlow — Radiology Hospital Information System

**SBES150 Database Systems for Medical Data — Final Project, Phase 2**
Biomedical and Healthcare Data Engineering (BDE), Faculty of Engineering, Cairo University

**Live site:** https://radiology-his.vercel.app

| Team member | Student ID | Role | LinkedIn |
|---|---|---|---|
| Mahmoud Yossef | 4250196 | Team Leader | [mahmoud-yusif](https://www.linkedin.com/in/mahmoud-yusif-623677329/) |
| Omar Ehab | 4250185 | Team member | [omar-ehab](https://www.linkedin.com/in/omar-ehab-54545637b/) |
| Abdelrahman Nagy | 4250207 | Team member | [aelnagdy](https://www.linkedin.com/in/aelnagdy/) |

> **Seeded demo data only — no real patient information.** All names, accounts
> and records are invented. The AI analysis and chatbot are *assistance only*;
> they never diagnose. The doctor's written report is the medical decision.

## Overview

RadFlow is a working web app for one hospital department — **Radiology** —
built on the 16-entity database designed in Phase 1 (ER + relation diagrams).
It follows one patient journey end to end:

1. A **visitor** browses the exam catalog (prices, preparation), the
   radiologists and their hours, and sends a contact message — no account.
2. A **patient** registers and books by picking an **exam, date, time and
   reason**; the system automatically assigns a free radiologist and machine,
   shows the catalog price first, and rejects clashes. Bookings can be
   cancelled (freeing the slot) or rescheduled (all rules re-checked).
3. A **technician** performs the study and uploads scan images; an **AI
   assist record** (priority, findings, confidence) is stored with it.
4. A **doctor** works a **critical-first** queue, views the images, and writes
   the one report per study (draft, then final).
5. The patient reads the final report (print view); the **admin** sees live
   statistics and manages catalog, machines, maintenance, users and inbox.
6. Every signed-in user gets an **assistant chat** (button on every
   dashboard) answering from live data; conversations are stored.

The interface is a calm blue hospital design with **dark mode**, animated
dashboards (count-ups, charts, a live department pipeline), expanding
modality panels on the home page, **live notifications with subtle sounds**
(bell + toasts, distinct alert tone), and hash routing so Back/refresh keep
your place.

## Screenshots

Current build, seeded sample data. Files in `public/screenshots/`
(listed in `docs/screenshots/README.md`).

| Visitor home | Exam catalog |
|---|---|
| ![Visitor home](https://radiology-his-mauve.vercel.app/screenshots/01-home.jpg) | ![Exam catalog](https://radiology-his-mauve.vercel.app/screenshots/02-catalog.jpg) |

| Sign in | Patient dashboard |
|---|---|
| ![Sign in](https://radiology-his-mauve.vercel.app/screenshots/03-login.jpg) | ![Patient dashboard](https://radiology-his-mauve.vercel.app/screenshots/04-patient.jpg) |

| Doctor dashboard | Technician dashboard |
|---|---|
| ![Doctor dashboard](https://radiology-his-mauve.vercel.app/screenshots/05-doctor.jpg) | ![Technician dashboard](https://radiology-his-mauve.vercel.app/screenshots/06-technician.jpg) |

| Admin statistics | Assistant chat |
|---|---|
| ![Admin statistics dashboard](https://radiology-his-mauve.vercel.app/screenshots/07-admin.jpg) | ![Assistant chat](https://radiology-his-mauve.vercel.app/screenshots/08-chat.jpg) |

| Mobile home | Project team |
|---|---|
| ![Mobile home](https://radiology-his-mauve.vercel.app/screenshots/09-mobile.jpg) | ![Project team page](https://radiology-his-mauve.vercel.app/screenshots/10-team.jpg) |

## Specification mapping

| Requirement | Implementation |
|---|---|
| Visitor home page | Home, exam catalog, doctors + hours, contact form — no login. |
| User categories | Four roles — admin, doctor, technician, patient — plus visitors. |
| Registration & login | Supabase Auth (passwords hashed server-side); patient self-registration via atomic `register_patient` RPC; deactivated accounts refused. |
| Own profile per user | 1:1 profile tables with an editable profile page per role + change password. |
| Static files & uploads | Photos in `public/images/`; scan uploads (images + DICOM `.dcm`/`.dicom`) to the private Storage bucket `scans`, previewed via signed URLs; DICOM is parsed in-browser (`src/lib/dicom.js`). |
| Appointments model | `appointments` links patient + doctor + equipment + exam + date + time; auto-assignment, cancel/reschedule, rules below. |
| Responsive framework "like Bootstrap" | **Tailwind CSS** instead of Bootstrap — same purpose: mobile-first responsive layouts on every screen. |
| Contact forms | Public form → `contact_messages`; admin inbox (unread → read → resolved). |
| Admin statistics dashboard | Revenue, bookings by modality/status, AI priority mix, equipment usage, trend — computed live from the tables. |
| Dynamic + documented code | Prices, slots, statistics and chat answers all come from the data (`src/lib/core.js`, commented); nothing hard-coded in the UI. |
| README | This file. |

Phase 1 features kept: `users` login supertype with 1:1 profiles (admin is a
role, no profile table); priced `exam_catalog`; `doctor_schedules` weekly
hours enforced on booking; anti-double-booking partial unique indexes +
duration-overlap exclusion constraints; one study per appointment and one
report per study; patient reached via appointment (`studies` has no
`patient_id`); `ai_analyses` assist record with critical-first queue;
`chat_sessions`/`chat_messages`; derived equipment `usage_count` (SQL view,
never stored); maintenance blocks bookings.

## User roles

| Role | Can do |
|---|---|
| **Visitor** | Browse home, catalog (search/filter), doctors + hours; send a contact message. |
| **Patient** | Register/login, edit profile, book/cancel/reschedule, view own appointments and final reports, assistant chat. |
| **Technician** | Worklist, perform studies, upload scan images, view machine/maintenance status, assistant chat. |
| **Doctor** | Critical-first queue, view images + AI assist, write/finalize reports, manage own schedule, assistant chat. |
| **Admin** | Statistics + charts, CRUD catalog/equipment, maintenance, activate/deactivate/delete users, contact inbox, all-16-tables database view, assistant chat. |

## Demo accounts

Seeded sample accounts (invented data; sign-in by **email**):

| Role | Name | Username | Email | Password | Notes |
|---|---|---|---|---|---|
| Admin | Department admin | `admin` | `admin@radiology.demo` | `admin123` | Full dashboard + CRUD |
| Doctor | Dr. Sara Nabil | `dr.sara` | `sara@radiology.demo` | `doctor123` | Mon/Wed 09:00–13:00, Sat 10:00–12:00 |
| Doctor | Dr. Omar Fathy | `dr.omar` | `omar@radiology.demo` | `doctor123` | Tue/Thu 10:00–14:00 |
| Doctor | Dr. Laila Hassan | `dr.laila` | `laila@radiology.demo` | `doctor123` | Sun/Tue 09:00–12:00 (breast imaging) |
| Technician | Karim Adel | `tech.karim` | `karim@radiology.demo` | `tech123` | Morning, CT & X-Ray |
| Technician | Nour El Din | `tech.nour` | `nour@radiology.demo` | `tech123` | Evening, MRI safety |
| Technician | Mina George | `tech.mina` | `mina@radiology.demo` | `tech123` | Morning, Ultrasound & Mammography |
| Patient | Hana Adel | `hana` | `hana@patient.demo` | `patient123` | Booked CT, a final report, a draft-report study |
| Patient | Youssef Samy | `youssef` | `youssef@patient.demo` | `patient123` | Penicillin allergy on profile |
| Patient | Mariam Khaled | `mariam` | `mariam@patient.demo` | `patient123` | Booked chest X-ray; MRI Brain (critical AI priority) |
| Patient | Karim Nasser | `karim.patient` | `karim@patient.demo` | `patient123` | Contrast-dye allergy on profile |
| Patient | Salma Ibrahim | `salma` | `salma@patient.demo` | `patient123` | Mammography + CT bookings |
| Patient | Tarek Aziz | `tarek` | `tarek@patient.demo` | `patient123` | **Deactivated** — login refused |

Accounts are created/linked by `scripts/seed-supabase.mjs` and are not listed
on the public site. Data lives in Postgres (shared across devices, no
browser reset); re-seeding is migrations + seed script.

## Architecture

- **Frontend:** React 18 + TypeScript + Vite, **Tailwind CSS** (instead of
  Bootstrap), hash routing (`#/dashboard/<tab>`), dark mode persisted per user.
- **Data:** Supabase Postgres is the only source of truth. `src/lib/remote.ts`
  loads what Row Level Security allows and diff-syncs writes;
  `src/lib/core.js` holds the business rules (re-enforced in SQL).
- **Backend:** Supabase Auth, RLS on all 16 tables, RPCs (auto-booking,
  registration, perform study, busy slots), private Storage bucket `scans`,
  Vercel functions `api/admin.js` (admin-verified, service_role) and
  `api/chat.js` (login required, context built server-side, keys server-only).
- **Notifications:** role-scoped live bell + toasts via Supabase Realtime
  with a polling fallback; subtle generated sounds (standard chime vs alert
  tone, mutable in the bell panel).
- **Images:** department/team JPGs are stored in Git as `*.jpg.b64` text and
  decoded by the `prebuild` step, so Git deploys keep them.

## Database schema — the 16 tables

| # | Table | Key columns | Relationships / constraints |
|---|---|---|---|
| 1 | `users` | `user_id` PK, `auth_id` UQ FK, `username` UQ, `email` UQ, `role`, `is_active` | Login supertype; no password column. |
| 2 | `patients` | `patient_id` PK, `user_id` UQ FK, name, DOB, gender, phone, blood type, address, allergies, emergency contact | 1:1 profile. |
| 3 | `doctors` | `doctor_id` PK, `user_id` UQ FK, name, specialization, `license_no` UQ, phone, bio | 1:1 profile. |
| 4 | `technicians` | `technician_id` PK, `user_id` UQ FK, name, shift, phone, certification | 1:1 profile. |
| 5 | `equipment` | `equipment_id` PK, name, modality, manufacturer, model, room, status, installed year | `usage_count` derived via view. |
| 6 | `appointments` | `appointment_id` PK, patient/doctor/equipment/exam FKs, date, time, reason, status | Partial unique indexes (doctor, date, time) + (equipment, date, time). |
| 7 | `studies` | `study_id` PK, `appointment_id` UQ FK, equipment/technician FKs, body part, date, status | 1:1 with appointment; no `patient_id`. |
| 8 | `images` | `image_id` PK, `study_id` FK, `file_path`, format, uploaded_at | Many per study; private Storage path. |
| 9 | `reports` | `report_id` PK, `study_id` UQ FK, doctor FK, findings, impression, date, status | 1:1 with study; draft/final. |
| 10 | `contact_messages` | `message_id` PK, sender name/email, subject, message, status | unread/read/resolved. |
| 11 | `ai_analyses` | `analysis_id` PK, `study_id` FK, classification, priority, findings, confidence, model | normal/abnormal/critical; assist only. |
| 12 | `chat_sessions` | `session_id` PK, `user_id` FK, topic, started_at | One history per user. |
| 13 | `chat_messages` | `message_id` PK, `session_id` FK, sender, text, sent_at | user/assistant. |
| 14 | `maintenance` | `maintenance_id` PK, equipment FK, date, type, description, cost, next due, status | scheduled/in_progress/done; blocks bookings. |
| 15 | `exam_catalog` | `exam_id` PK, name, modality, body part, price, duration, description, preparation | Price lives here once. |
| 16 | `doctor_schedules` | `schedule_id` PK, doctor FK, day_of_week, start/end time | `UNIQUE(doctor_id, day_of_week)`, end > start. |

## Booking rules

Enforced in `core.js` and mirrored in SQL (partial unique indexes,
exclusion constraints, triggers). The patient picks exam + date + time +
reason; `book_appointment_auto()` assigns a free active machine and the
radiologist with fewest bookings that day.

- Whole exam fits inside the assigned doctor's shift
  (`appt_time + duration_min ≤ end_time`); past bookings rejected.
- No doctor or machine double-booking, including duration overlap
  (`[start, start + duration)`), safe under concurrent inserts.
- Cancelling frees the slot (partial indexes ignore cancelled rows).
- Machine must be active, modality must match the exam, and maintenance
  blocks bookings (in-progress always; scheduled on its date).
- Price always from `exam_catalog`; rescheduling re-checks every rule and
  re-assigns doctor/machine; a failed reschedule changes nothing.
- Slots are generated (30-minute) from schedules, busy slots marked.
- One study per appointment, one report per study, study uses the booked
  machine, foreign-key-safe admin deletes, deactivated users cannot log in.

## AI assist and chatbot

- **AI analysis** is an *assist record*, generated deterministically in this
  demo (`DemoAssist v1 (record only)`) — **no model reads the images**. It
  exists to prioritise the doctor's queue; the doctor confirms or dismisses
  every flag.
- **Chatbot** (`api/chat.js`, login required, rate-limited, keys server-side)
  tries providers in order, grounded in live department data: **Gemini**
  (`GEMINI_API_KEY`) → **Meta Model API** (`MODEL_API_KEY`) → **local
  live-data assistant** (prices, preparation, schedules, report readiness
  read from the tables), so it never breaks without keys. The screen shows
  which provider answered. Neither feature diagnoses.

## How to run

Node.js 18+ and npm. Copy `.env.example` to `.env.local` with
`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (publishable key; the
service_role key is server-only, never a `VITE_` variable).

```bash
npm install
npm run dev        # dev server (open the printed URL)
npm test           # 157 automated checks, no browser needed
npm run build      # type-check + production build into dist/
```

`/api/*` functions need `vercel dev` locally (not served by `vite preview`).

## How to deploy

1. Supabase project: Email auth on, *Confirm email* off, private bucket `scans`.
2. Apply `supabase/migrations/0001`–`0006` in order (SQL Editor or
   `supabase db push`): schema, seed, auth/RLS, auto-assignment booking,
   perform-study guard, final-report lock.
3. Seed demo accounts:
   `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run seed:supabase`
4. Vercel env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` (secret), optional `GEMINI_API_KEY` /
   `MODEL_API_KEY`.
5. Verify: `npm run test:rls` (54 live RLS checks; needs Supabase env).
6. Deploy — `prebuild` decodes the `*.jpg.b64` images, so a plain Git deploy
   is complete; `npm run deploy:prod` also verifies images in `dist/`.

## Project structure

```
├── public/            # logo, images/ (photos), screenshots/ (README)
├── src/
│   ├── App.tsx        # shell, hash routing, session, theme
│   ├── components/    # ui.tsx (shared UI/charts), dashboard.tsx (shell, bell)
│   ├── pages/         # Visitor, Auth, Patient, Doctor, Technician, Admin, Chat
│   └── lib/           # core.js (rules), remote.ts (RLS load/sync), sound.ts
├── api/               # chat.js, admin.js (Vercel functions)
├── supabase/migrations/  # 0001–0006
├── scripts/           # tests, seed, image decode/check
└── docs/              # discussion walkthrough, screenshots list
```

## Testing

`npm test` — **177 checks passing** (129 booking/core + 28 chat endpoint + 20 DICOM):
booking rules and generated slots, cancel/reschedule, registration and
profile rules, admin CRUD with FK-safe deletes, maintenance blocking,
study/report 1:1s, statistics sanity, critical-first queue, chat history,
live-data answers, endpoint hardening (auth, rate limit, fallback), and
synthetic-DICOM parsing/rendering (no patient data).
`npm run test:rls` runs 54 checks against the live Supabase project,
including the full book → perform → final-report flow and concurrent
booking safety.

## Limitations and future work

- Seeded demo data and documented demo passwords — rotate/remove before real use.
- AI assist is a record, not a model; a validated model is future work (assist-only).
- DICOM preview covers the uncompressed transfer syntaxes (Implicit VR LE,
  Explicit VR LE/BE; 1/8/16-bit, grayscale + RGB/YBR, window/level, frames).
  Compressed syntaxes (JPEG, JPEG-LS, JPEG 2000, RLE, deflated) show parsed
  header metadata with a download fallback — no PACS integration yet.
- No payments/insurance checkout; prices and revenue reporting only.
- Fixed 30-minute slots; no waiting list, reminders, or multi-department support.
- Chat rate limiting is per serverless instance, not a shared store.
