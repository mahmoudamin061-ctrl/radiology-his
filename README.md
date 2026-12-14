# Radiology HIS — Hospital Information System (Radiology Department)

**SBES150 Database Systems for Medical Data — Final Project, Phase 2**

Team:
- Mahmoud Yossef — 4250196
- Omar Ehab — 4250185
- Abdelrahman Nagy — 4250207

Biomedical and Healthcare Data Engineering Department, Faculty of Engineering, Cairo University.

A working web application that implements the 16-entity database design from Phase 1.
Visitors browse exams and prices, patients register and book appointments, technicians
perform studies and upload scans, doctors write reports, and the admin sees statistics,
equipment maintenance, AI assist records and contact messages.

**Seeded demo data only — no real patient information.** The AI analysis and chatbot
features are assistance records only; they never diagnose. The doctor's report is the
medical decision.

## Run it

```bash
npm install
npm run dev      # open the printed URL
npm test         # booking-rule checks (15 tests)
npm run build    # production build into dist/
```

The app ships with a built-in demo database (browser localStorage) seeded with sample
patients, doctors, technicians, machines, exams and appointments, so it can be
demonstrated anywhere with no setup. The identical schema for a real Postgres/Supabase
deployment is in `supabase/migrations/0001_schema.sql` — same 16 tables, same unique
constraints, plus a trigger that enforces doctor working hours in the database itself.

## Demo accounts

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Doctor | `dr.sara` | `doctor123` |
| Doctor | `dr.omar` | `doctor123` |
| Technician | `tech.karim` | `tech123` |
| Technician | `tech.nour` | `tech123` |
| Patient | `hana` | `patient123` |
| Patient | `youssef` | `patient123` |
| Patient | `mariam` | `patient123` |

These are demo-only credentials for seeded sample data. Use **Reset demo data** in the
footer to restore the original seed before a discussion.

## The 16 entities

`users` (login supertype, admin = role) with 1:1 profiles `patients`, `doctors`,
`technicians`; `equipment` (usage_count is derived from studies); `exam_catalog` with
prices; `doctor_schedules` (day_of_week, start/end time); `appointments` linking
patient + doctor + equipment + exam; `studies` (1:1 with appointment — the patient is
reached through the appointment, there is no patient_id in studies); `images`;
`reports` (1:1 with study); `ai_analyses` (classification, priority, key_findings,
confidence); `maintenance`; `chat_sessions` + `chat_messages`; `contact_messages`.

## Booking rules (enforced in code and in SQL)

1. A booking must fall **inside the doctor's working hours** (`doctor_schedules`).
2. `UNIQUE(doctor_id, appt_date, appt_time)` — a doctor cannot be double-booked.
3. `UNIQUE(equipment_id, appt_date, appt_time)` — a machine cannot be double-booked.
4. The exam price is read from `exam_catalog` and shown before confirming.
5. Equipment under maintenance cannot be booked, and the machine modality must match
   the exam modality.

`npm test` proves each rule: valid booking succeeds with price; overlapping doctor
booking, overlapping equipment booking, outside-hours booking, non-working-day booking
and maintenance-machine booking are all rejected; technician study and doctor report
flows respect their 1:1 constraints.

## Project structure

- `src/App.tsx` — all screens (home, exam catalog, login/register, patient / doctor /
  technician / admin dashboards, assistant chat)
- `src/lib/core.js` — seed data + booking/study/report rules (mirrors the SQL)
- `scripts/test-booking.mjs` — automated rule checks
- `supabase/migrations/0001_schema.sql` — Postgres schema for Supabase deployment
- `docs/DISCUSSION_WALKTHROUGH.md` — how to present and defend the system

## Deploy

Static build (`dist/`) — deployable to Vercel/Netlify as-is. For the Supabase-backed
version, create a Supabase project, run `0001_schema.sql`, and point the data layer at
it; no code changes are needed to the screens or rules.
