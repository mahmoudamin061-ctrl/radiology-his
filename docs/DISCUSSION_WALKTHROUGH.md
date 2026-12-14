# Discussion Walkthrough — RadFlow (SBES150 Phase 2)

Team: Mahmoud Yossef 4250196 · Omar Ehab 4250185 · Abdelrahman Nagy 4250207
Biomedical and Healthcare Data Engineering Department, Faculty of Engineering, Cairo University

Live demo: https://radiology-his.vercel.app

This document is the full demo script for the two Phase 2 discussions —
online with the TA (Sunday) and in college with the doctor (Wednesday) —
plus short answers to the questions they are likely to ask. It is written so
any team member can present any part.

**Before you start (2 minutes, do this before the call):**

1. Open the live demo and click **Reset demo data** in the footer, so the
   seed is clean and every number below matches.
2. Keep this file and the README open in another tab.
3. Have one scan image ready on the desktop to upload as the technician
   (any PNG/JPG; a screenshot is fine — it is demo data).
4. Know the one-sentence summary: *"A Hospital Information System for the
   Radiology department, implementing our 16-entity Phase 1 design:
   visitors browse exams and prices, patients book inside doctor working
   hours with double-booking prevented, technicians perform studies and
   upload scans, an AI assist record prioritises the doctor's queue, doctors
   write reports, and the admin sees live statistics."*

Seed dates are generated relative to today, so "Dr. Sara's next working day"
is always upcoming — you never need to fix dates before a demo.

---

## Ready-made demo accounts

Sign-in accepts the username **or** the email. These accounts are not listed on the public site; type them at sign-in.

| Role | Name | Username | Email | Password |
|---|---|---|---|---|
| Admin | Department admin | `admin` | `admin@radiology.demo` | `admin123` |
| Doctor | Dr. Sara Nabil | `dr.sara` | `sara@radiology.demo` | `doctor123` |
| Doctor | Dr. Omar Fathy | `dr.omar` | `omar@radiology.demo` | `doctor123` |
| Doctor | Dr. Laila Hassan | `dr.laila` | `laila@radiology.demo` | `doctor123` |
| Technician | Karim Adel | `tech.karim` | `karim@radiology.demo` | `tech123` |
| Technician | Nour El Din | `tech.nour` | `nour@radiology.demo` | `tech123` |
| Technician | Mina George | `tech.mina` | `mina@radiology.demo` | `tech123` |
| Patient | Hana Adel | `hana` | `hana@patient.demo` | `patient123` |
| Patient | Youssef Samy | `youssef` | `youssef@patient.demo` | `patient123` |
| Patient | Mariam Khaled | `mariam` | `mariam@patient.demo` | `patient123` |
| Patient | Karim Nasser | `karim.patient` | `karim@patient.demo` | `patient123` |
| Patient | Salma Ibrahim | `salma` | `salma@patient.demo` | `patient123` |
| Patient (deactivated) | Tarek Aziz | `tarek` | `tarek@patient.demo` | `patient123` — login refused on purpose |

## 1. The system in plain language

Four kinds of signed-in users — **Admin, Doctor, Technician, Patient** —
plus **visitors** who browse without an account. One patient journey runs
through all of them:

**Visitor** sees exam + price → **Patient** books a free slot inside the
doctor's hours → **Technician** performs the study and uploads images → an
**AI assist record** flags a priority → **Doctor** reports critical-first →
**Patient** reads/prints the final report → **Admin** sees the statistics
move.

## 2. The 16 entities and how they connect (say this if asked about the design)

- **users** — one login table for everybody; `role` = admin / doctor /
  technician / patient; `is_active` lets the admin deactivate an account
  without deleting its history.
- **patients / doctors / technicians** — profile tables, each **1:1** with
  users (`user_id` unique). Admin has no profile table; admin is just a role.
- **exam_catalog** — the 11 exams we offer, each with **price**, modality,
  body part, duration, description and patient **preparation**.
- **equipment** — 7 machines (2× CT, MRI, X-Ray, 2× Ultrasound,
  Mammography). `usage_count` is a **derived attribute**: we count the
  studies done on each machine instead of storing it.
- **doctor_schedules** — each doctor's weekly working days and hours.
- **appointments** — the centre: one patient + one doctor + one machine +
  one exam + date + time + status (booked / completed / cancelled). The
  price is reached through `exam_id`, never stored on the appointment.
- **studies** — the actual performed scan, by a technician. **1:1 with
  appointments** (`appointment_id` unique). Deliberately **no `patient_id`**
  — the patient is reached through the appointment, as in our ER diagram.
- **images** — uploaded scan files, many per study.
- **reports** — the doctor's report, **1:1 with studies** (`study_id`
  unique), draft first then final.
- **ai_analyses** — AI assist record per study: classification, priority
  (normal / abnormal / critical), key_findings, confidence. Assist only —
  **never a diagnosis**.
- **maintenance** — service history per machine (type, cost, next due date,
  status scheduled / in_progress / done); it also *blocks bookings*.
- **chat_sessions / chat_messages** — assistant chatbot history per user.
- **contact_messages** — public contact form, admin inbox
  (unread / read / resolved).

## 3. The constraints we enforce (the strong part — emphasise these)

1. **Doctor working hours** — a booking outside `doctor_schedules` is
   rejected. SQL: a trigger. App: the same check before saving, and the UI
   only offers generated 30-minute slots inside the hours.
2. **No doctor double-booking** — `UNIQUE(doctor_id, appt_date, appt_time)`.
3. **No equipment double-booking** — `UNIQUE(equipment_id, appt_date, appt_time)`.
4. **Cancelling frees the slot** — in SQL these are *partial* unique indexes
   (`WHERE status <> 'cancelled'`), so a cancelled row stays as history but
   no longer blocks the slot.
5. **1:1 study per appointment** and **1:1 report per study** — unique FKs.
6. **Machine rules** — only `active` machines can be booked; the machine
   modality must match the exam (CT exam → CT machine); in-progress
   maintenance blocks all bookings, scheduled maintenance blocks its date.
7. **Foreign keys everywhere** — you cannot book a doctor/machine/exam that
   does not exist, and the admin cannot delete an exam, machine or patient
   that already has history (the delete is FK-blocked with a clear message).

`npm test` proves all of this: **142 automated checks** (120 data-layer
+ 22 chat-endpoint), all passing.

---

## 4. Full demo script (≈10–12 minutes)

Timings are cumulative. If time is short, do the starred ★ steps only
(≈5 minutes): visitor catalog → patient booking + one rejection →
technician perform → doctor report → admin dashboard.

### Step 0 — Reset (0:00)

Click **Reset demo data** in the footer. Say: *"The demo ships with a seeded
sample database — invented patients only — so it runs anywhere. Reset
restores the original seed."*

### Step 1 — Visitor: home, catalog search/filter, contact (0:30–2:00) ★

1. On the **home page**, point at: hero photo (static file from
   `public/images/`), the three radiologists with specializations and
   working hours (Dr. Sara Mon/Wed 09:00–13:00 + Sat 10:00–12:00;
   Dr. Omar Tue/Thu 10:00–14:00; Dr. Laila Sun/Tue 09:00–12:00), and the
   machines with status — note **Ultrasound 1 is under maintenance** and
   each machine shows its derived usage count.
2. Open the **exam catalog**. Type `MRI` in search → MRI Brain 4,500 EGP,
   MRI Lumbar Spine 4,200, MRI Knee 3,800. Clear it, filter modality =
   **Mammography** → Screening Mammography 1,200 EGP. Open one exam and
   read its **preparation** (e.g. CT Abdomen: *"Fast 6 hours. Tell staff
   about contrast allergy…"*). Say: *"Prices and preparation live once, in
   `exam_catalog`."*
3. Scroll to the **contact form** and send a message:
   name `Demo Visitor`, email `visitor@example.com`, subject
   `MRI appointment question`, message `Do you have MRI slots on Thursdays?`
   → success message. Say: *"This lands in `contact_messages`; the admin
   will see it as unread in Step 6."*

### Step 2 — Patient hana: book a slot, cancel, reschedule (2:00–4:30) ★

1. **Sign in** as `hana` / `patient123`. Show her dashboard: a booked
   **CT Head with Dr. Sara** on her next Mon/Wed at 09:00, completed visits,
   and reports waiting.
2. Open **Book Appointment**. Choose exam **CT Head without contrast**
   (1,800 EGP), doctor **Dr. Sara Nabil**, machine **CT Scanner 1**, and
   pick her next Monday/Wednesday. Point at the generated slots:
   **09:00, 10:00 and 10:30 are disabled** (already booked, including the
   40-minute MRI that overlaps 10:30 — overlap is by exam duration, not
   just exact start time), the other slots are free. Say: *"Slots are generated
   from `doctor_schedules`; booked doctor/machine slots are marked
   unavailable, so a double booking cannot even be selected — and the data
   layer and SQL reject it anyway if attempted."*
3. Book **11:00**, reason `Follow-up headache`. Confirm the success message
   shows the **1,800 EGP** price from the catalog.
4. **Show the rejections:** the busy slots above cannot even be selected,
   and picking a **Friday** shows "Dr. Sara does not work on Fridays" with
   her working days. Say: *"The UI prevents it, and the data layer + SQL
   reject it anyway — `npm test` proves the rejection messages for double
   booking, outside hours, past dates and modality mismatch."* State
   constraints 1–3 from §3 here.
5. In **My Appointments**, **reschedule** the new 11:00 booking to **11:30**
   → succeeds (all rules re-checked). Then **cancel** it → status becomes
   cancelled. Say: *"Cancelling frees the doctor and machine slot
   immediately — in SQL that is exactly why the unique indexes are partial,
   `WHERE status <> 'cancelled'`."* (Optionally re-book 11:30 to prove it.)
6. Open **My Reports**: one **final** chest X-ray report (normal) is ready;
   her pelvic ultrasound study still shows as waiting (its report is a
   draft). Open the final report and click **Print** to show the clean
   print view (header/footer/buttons hidden). Close the print dialog.
7. Optional, 20 seconds: open her **profile** — allergies, emergency
   contact, blood type are editable; password change asks for the current
   password first.

### Step 3 — Patient chat (4:30–5:00)

Open the **Assistant** and ask, one at a time:

- `How much is MRI Brain?` → *"MRI Brain costs 4,500 EGP…"* (read live from
  `exam_catalog`).
- `When does Dr. Sara work?` → Monday/Wednesday/Saturday hours (from
  `doctor_schedules`).
- `Is my report ready?` → 1 final report ready, 1 study still waiting
  (from her own `studies`/`reports`).

Say: *"The chat tries Gemini first, then the Meta Model API, through a
serverless endpoint with the keys kept server-side — grounded with the live
catalog and schedules. If no provider answers, a local assistant reads the
same live tables, so it never breaks. Both sides of the conversation are
stored in `chat_sessions`/`chat_messages`, and the screen shows which
provider answered. Information only — never a diagnosis."*

### Step 4 — Technician: perform + multi-upload (5:00–6:30) ★

1. Sign out, sign in as `tech.karim` / `tech123`.
2. Show the **worklist** of booked appointments. Pick **Hana's CT Head**
   (Dr. Sara, 09:00 on her working day) and click **Perform study**.
   (For the demo we perform the booked appointment now; in production the
   technician performs it when the patient arrives.)
3. **Upload two images** (the prepared PNG/JPG, twice or two files) →
   the study is created, the appointment flips to **completed**, the images
   are stored under the study, and an **AI assist record** appears with a
   priority badge. Say: *"One study per appointment is enforced — trying to
   perform it again is rejected. The AI record only prioritises; the doctor
   decides."*
4. Point at a performed study's image thumbnails to show uploads preview.

### Step 5 — Doctor: critical-first queue, write + finalize, schedule (6:30–8:30) ★

1. Sign out, sign in as `dr.sara` / `doctor123`.
2. Show **her assigned reporting queue** (only studies from her own
   appointments — other doctors cannot report them), ordered
   **critical-first**: the seeded **MRI Brain (Mariam, critical)** is at
   the top, then the study just performed in Step 4. Point at the AI priority
   badge, classification and confidence on each card. Say: *"This ordering
   is `ai_analyses.priority`; it helps the doctor triage, it does not
   diagnose."*
3. Open the study you just performed (or the critical MRI Brain), view the
   uploaded image(s), and write the report:
   findings `Brain parenchyma appears normal. No focal lesion. Ventricles
   normal in size.` impression `No acute intracranial finding.`
   Save as **draft** first, show it stays in the queue, then **finalize** →
   it leaves the queue and the study becomes `reported`. Say: *"One report
   per study — a second report is rejected; you edit the existing one.
   Draft → final is the `reports.status` workflow; patients only see final."*
4. Show **My Schedule**: Mon/Wed 09:00–13:00, Sat 10:00–12:00. Add
   **Friday 09:00–12:00** → succeeds; try adding Friday again → rejected
   (*already scheduled* — `UNIQUE(doctor_id, day_of_week)`). Remove the
   Friday row again so the seed stays clean.

### Step 6 — Admin: charts, CRUD, users, inbox, database (8:30–11:00) ★

1. Sign out, sign in as `admin` / `admin123`.
2. **Dashboard:** walk the cards/charts — patients/doctors/technicians,
   appointments, studies, final vs pending reports, **revenue** (sum of
   catalog prices over non-cancelled appointments) and completed revenue,
   appointments **by modality** and **by status**, revenue by modality,
   **AI priority mix**, **equipment usage** (derived counts), **bookings
   trend**, maintenance cost, unread contacts. Say: *"Everything is
   computed live from the tables — book or cancel something and these
   numbers move. Nothing is hard-coded."*
3. **Exam catalog CRUD:** add a new exam (e.g. `CT Sinus`, CT, Sinus,
   1,500 EGP, 15 min) → it appears in the visitor catalog and the chatbot
   can quote it. Edit its price to 1,600. Then try to **delete CT Head**
   → FK-blocked (*appointments already use this exam*). Delete your new
   CT Sinus → succeeds (unused).
4. **Equipment + maintenance:** show Ultrasound 1 in `maintenance` status
   with its in-progress corrective record. Add a **scheduled** maintenance
   record for CT Scanner 1 on a near date and note bookings that day would
   be blocked; or mark the Ultrasound 1 work **done** and watch the machine
   flip back to `active` (then reset data afterwards). Try deleting
   CT Scanner 1 → FK-blocked.
5. **Users:** show the account list with roles and active flags. Note
   **tarek is deactivated** — he cannot log in. Deactivate and reactivate a
   sample patient; try deleting `admin` or `hana` → refused (*demo accounts
   cannot be deleted — deactivate instead*).
6. **Contact inbox:** the message you sent as a visitor in Step 1 is there
   as **unread**; mark it **read**, then **resolved**.
7. **Database view:** all **16 tables** with live row counts — walk the list
   against the Phase 1 ER diagram (users 13, patients 6, doctors 3,
   technicians 3, equipment 7, appointments 14+, studies 7+, images 9+,
   reports 5+, contact_messages 4+, ai_analyses 7+, chat_sessions 2+,
   chat_messages 2+, maintenance 5+, exam_catalog 11, doctor_schedules 7 —
   counts grow as you demo). Say: *"This is the Phase 1 design, running."*
8. Finish with **Reset demo data** so the next discussion starts clean.

### Closing line (11:00–12:00)

*"Phase 1 designed 16 entities; Phase 2 implements all of them with the
constraints enforced in the data layer and mirrored in PostgreSQL
(`supabase/migrations/0001_schema.sql`), 142 automated checks,
role-based screens, uploads, statistics and a data-driven
assistant. The demo database is seeded sample data in the browser so it
runs anywhere; the SQL file is the production schema."*

---

## 5. Likely questions and short answers

**Why is there no `patient_id` in `studies`?**
Because a study belongs to exactly one appointment, and the appointment
already knows the patient. Storing the patient again in studies would be
redundancy: two places could disagree (update anomaly). We reach the patient
by joining `studies → appointments → patients`, exactly as drawn in Phase 1.

**How do you prevent double booking?**
Two layers. Exact start time: partial unique indexes on
`(doctor_id, appt_date, appt_time)` and `(equipment_id, appt_date,
appt_time)`. Duration overlap — a 09:05 booking inside a 09:00–09:20 exam —
is blocked by the interval check in the data layer, and in PostgreSQL by
**exclusion constraints** over a generated `appt_range`. The UI also only
offers free generated slots, but the rule does not depend on the UI.

**What if two patients book overlapping slots at the same moment?**
That is exactly why SQL uses an exclusion constraint instead of only a
trigger. A trigger that SELECTs for a clash first has a race: two
transactions can both see "free" and both commit. The exclusion constraint
is index-enforced, so the second insert waits and then fails. We verified
this with two concurrent inserts against a real PostgreSQL: one committed,
the other was rejected by `excl_doctor_no_overlap`.

**Must the study use the booked machine?**
Yes. The app rejects a study whose `equipment_id` differs from the
appointment's booked machine, and SQL enforces the same rule with the
`trg_study_machine` trigger; once a study exists, the appointment's machine
is locked too. A study for a cancelled appointment is also rejected.

**Does a booking only need to start before the doctor's shift ends?**
No — the whole exam must fit: start at or after `start_time` **and**
`appt_time + duration_min` at or before `end_time`, in both the app and the
SQL doctor-hours trigger.

**Is the login real security? What stops someone becoming admin?**
In this demo, honestly, nothing — and we state that. Passwords are plain
sample credentials checked in the browser, and editing `localStorage` can
change a role. It is a sample-data teaching demo. Production would use
Supabase Auth with server-side salted hashing, server authorization and Row
Level Security; hashing in the browser would be theatre, not security.

**Why localStorage instead of a real database? Is data shared?**
The demo is seeded sample data in one browser so it runs anywhere with zero
setup; data does **not** sync across devices or users, which is why we demo
patient → technician → doctor in the same browser. The PostgreSQL schema in
`supabase/migrations/` is the same 16-table design with the rules enforced
by the database; connecting live Supabase is wiring, not redesign.

**Can anyone abuse the chatbot endpoint / burn the API quota?**
It is a public endpoint because the demo has no server auth, so it has
layers: cross-origin browser calls are rejected, per-IP rate limiting
(20/5 min per instance, then the local assistant answers), a 1,000-character
message cap, and the client context is allowlisted with instruction-like
lines stripped — the model is told context is data, not instructions.
Honest limit: header spoofing by a non-browser caller is still possible;
production adds real auth plus a shared rate-limit store.

**Why partial unique indexes instead of plain `UNIQUE`?**
Because cancelling must free the slot. A plain unique constraint would keep
blocking that doctor/machine/time forever, even though the appointment is
cancelled. `WHERE status <> 'cancelled'` ignores cancelled history rows, so
the slot can be rebooked while the cancelled row remains for records.

**Is `usage_count` stored?**
No — it is the derived attribute from our ER diagram (dashed oval). It is
`COUNT(studies)` per machine: a view (`equipment_usage`) in SQL, a computed
function in the app. Derived values are never stored, so they can never
disagree with the studies table.

**How does maintenance blocking work?**
Three layers: a machine whose `status` is not `active` cannot be booked;
`in_progress` maintenance blocks all bookings on that machine (and flips it
to `maintenance` status); `scheduled` maintenance blocks bookings on that
exact date only. Marking the work `done` reactivates the machine. In SQL
this is the `trg_equipment_bookable` trigger; in the app it is the same
check in `validateBooking`.

**What does the AI do? Is it a real model?**
Honestly: in this demo the AI analysis is an *assist record* generated
deterministically when a study is performed — no real model reads the
images, and we label it `DemoAssist v1 (record only)`. The design point is
the schema and workflow: classification, priority, key findings and
confidence stored per study, doctor queue ordered critical-first, doctor
confirms or dismisses. It never diagnoses; the report is the decision.
The chatbot is a provider chain (Gemini → Meta Model API → local
rule-based fallback) behind `api/chat.js`, grounded with live catalog /
schedule / account context; the local fallback reads the same live tables,
so answers stay correct even with no API key or quota.

**What database is it — is this really PostgreSQL/Supabase?**
The schema is PostgreSQL, in `supabase/migrations/0001_schema.sql`, ready to
run in the Supabase SQL editor: 16 tables, partial unique indexes, two
booking triggers, the usage view. The deployed demo build carries the
*mirrored* schema and rules in a seeded browser demo database
(`localStorage`) so it can be demonstrated anywhere with sample data and no
setup — we state this openly in the README rather than pretend a live
backend is connected. Table names, column names and rules match one-to-one,
so moving to live Supabase is wiring, not redesign.

**How are users and profiles related? Why not one table per role?**
`users` is the supertype (login, role, is_active); `patients`, `doctors`,
`technicians` are 1:1 subtype profiles with their own attributes (allergies
vs license number vs shift). One login mechanism, no duplicated credential
columns, and admin needs no profile — it is only a role value. This is the
Phase 1 ER design.

**Where does the price come from? What if prices change?**
`exam_catalog.price`, reached through `appointments.exam_id`. The booking
screen, revenue statistics and chatbot all read the same row, so an admin
price edit is a single-row update and everything stays consistent. We never
store the price on the appointment (that would be redundancy) — the
trade-off is that historical revenue reflects current catalog prices, which
is acceptable for this scope; a billing system would snapshot the charged
price on an invoice table.

**Is the schema normalized?**
Yes — designed to 3NF: every non-key attribute depends on the whole key of
its table. Exam facts live in `exam_catalog`, not repeated per appointment;
patient facts live in `patients`, reached via appointments; doctor hours
live in `doctor_schedules`, not repeated per booking; `usage_count` is
derived, not stored. The one deliberate repetition is none — even the
chatbot reads prices from the catalog instead of copying them.

**Why Tailwind and not Bootstrap?**
The spec says "a framework *like* Bootstrap". Tailwind CSS is the equivalent
responsive utility framework — breakpoints, grid/flex, mobile-first classes
— and it is what the team knows best. Every screen is responsive on phone
and desktop.

**How do uploads work? Where are the files?**
Technicians upload scan images in the browser; in the demo they are stored
as data URLs in `images.data_url` and previewed immediately, with
`file_path`/`file_format` recorded. Static department photos are served
from `public/images/`. In production the files would go to object storage
(Supabase Storage) referenced by `file_path`, and `data_url` would stay
NULL — the column exists precisely to mark that demo/production boundary.

**What stops a patient from seeing another patient's reports?**
Screens only ever query the signed-in patient's own appointments/studies/
reports (patient identity comes from the session profile, not from a typed
ID). Honestly, in the demo this is application-level filtering over sample
data; production enforcement would be Supabase Auth + Row Level Security
policies per role, which the schema is shaped for.

**What happens if two patients book the same slot at the same moment?**
In the demo there is one browser database, so requests are sequential and
the second is rejected. In PostgreSQL the database itself is the arbiter:
partial unique indexes for the exact start time, exclusion constraints for
overlapping durations — one insert succeeds, the other fails, even when
they arrive concurrently (verified against a real PostgreSQL).

**Why 30-minute slots when exams have different durations?**
Slots are generated uniformly from doctor hours for simplicity and
predictability; `duration_min` is stored and shown to the patient. Making
slot length exam-dependent is listed as future work in the README.

**Can the admin delete anything?**
Only rows with no history: an unused exam/machine, or a new patient with no
appointments. Anything referenced by appointments/studies is FK-blocked
with an explanatory message — edit it or deactivate it instead. Core demo
accounts are additionally protected so a discussion cannot break itself.

**How did you test it?**
`npm test` — 142 automated checks (120 data-layer + 22 chat) covering booking
rules, slots, cancel/reschedule, auth/profile, admin CRUD with FK blocks,
chatbot live answers, maintenance blocking, uploads, report finalization,
schedules, statistics and queue ordering. Each group starts from a fresh
seed, and seed dates are relative to today, so it passes any day.

## 6. Troubleshooting during the demo

| Problem | Fix |
|---|---|
| Numbers/accounts don't match this script | Click **Reset demo data** in the footer — someone (maybe you, rehearsing) changed the seed. |
| A booking you expect to succeed is rejected | Check the day: Dr. Sara Mon/Wed/Sat, Dr. Omar Tue/Thu, Dr. Laila Sun/Tue; times must be inside their hours; the machine must match the exam modality and be `active` (Ultrasound 1 is under maintenance in the seed — use Ultrasound 2). |
| Login fails for a demo account | Reset demo data (a password may have been changed or the account deactivated while rehearsing). `tarek` failing is *correct* — he is the deactivated example. |
| Report not visible to the patient | It is probably still a **draft** — finalize it as the doctor; patients only see final reports. |
| Study cannot be performed | That appointment already has a study (1:1), or it is cancelled. Pick a different booked appointment. |
| Page looks stale after a change | Hard-refresh (Ctrl/Cmd+Shift+R). Demo data persists per browser; a different browser/incognito window starts from a fresh seed. |
| No internet in the room | Run locally: `npm install && npm run dev`, then open the printed URL. Everything, including the demo database, works offline. |

## 7. Demo accounts (quick reference)

Admin `admin/admin123` ·
Doctors `dr.sara`, `dr.omar`, `dr.laila` / `doctor123` ·
Technicians `tech.karim`, `tech.nour`, `tech.mina` / `tech123` ·
Patients `hana`, `youssef`, `mariam`, `karim.patient`, `salma` / `patient123` ·
`tarek/patient123` is deactivated on purpose.
Demo-only credentials for seeded sample data.


## Update — automatic assignment booking (branch auto-assignment-booking)

- Patient picks **exam, date, time and reason only**. The database function
  `book_appointment_auto()` assigns a free active machine of the right
  modality and a radiologist whose shift covers the whole exam (fewest
  bookings that day). Only slots where both are free are shown
  (`available_booking_slots()`), rescheduling re-assigns the same way, and
  direct patient inserts/updates bypassing the function are blocked
  (patients may only cancel).
- Past date/time bookings are rejected in the database (Africa/Cairo).
- **Equipment and maintenance are admin + technician only** (RLS + grants):
  no public Equipment page/nav/section/counter, no machine names on
  visitor/patient/doctor screens, anon access revoked, `public_equipment()`
  dropped. After login Home is role-specific (patient next appointment +
  preparation + ready reports; doctor pending critical-first + today +
  weekly schedule; technician today worklist + machine status + studies
  awaiting upload; admin statistics + unread + maintenance alerts); the
  public home is visitors only. Technicians can change the machine before
  the study to a free compatible one (`change_appointment_machine()`).
- No new tables; the 16-table relation diagram is unchanged — appointments
  still reference patient + doctor + equipment + exam, the assignment is
  just chosen by the function instead of the patient.
- Migration `0004_auto_assignment_booking.sql` is applied live
  (2026-12-15, after 0001–0003). It grants `service_role` table
  privileges, fixing logged-in chat lookup (42501): final verification
  `npm run test:rls` 37 passed / 0 failed (after 0005, incl. full flow), logged-in chat 200
  `source=gemini`, unauthenticated chat 401, auto-booking assigned a
  compatible machine + in-shift radiologist and was cancelled after.
- Migration `0005_perform_study_guard.sql` fixes a critical bug found in
  external review: after 0004 the appointment guard trigger blocked
  `perform_study()` from marking the appointment `completed`, so a
  technician could not record any study. The guard now lets trusted
  security-definer updates (`current_user = 'postgres'`) pass; direct
  technician edits stay machine-only-before-study and patients stay
  cancel-only. `test:rls` now covers the full live flow (patient books →
  technician performs → doctor finalizes report → patient sees it, with
  cleanup). Reproduced live before 0005 (34 passed, 1 failed with exactly
  that error); local embedded-Postgres check passes (5/5). Migration 0005
  was applied live in the SQL Editor, and final live verification
  2026-12-15: `npm run test:rls` **37 passed, 0 failed** including the
  full flow with cleanup; `npm test` 156 passed, build clean.
- Migration `0006_final_report_lock_and_study_status.sql` (reliability
  fixes, merged to `main` and deployed): technician Equipment &
  Maintenance is read-only; a security-definer trigger on reports syncs
  `studies.status` (final report → `reported`, with idempotent backfill)
  so technician screens read report state from the study; final reports
  and their images/scan files are locked against doctor/technician
  edits in the database (caller identified by `auth.uid()`/`is_admin()`,
  admin and SQL Editor keep their rights); registration retry finishes
  an interrupted sign-up without letting deactivated accounts in; DICOM
  uploads show as file chips; null AI confidence, patient-facing
  technician numbers and visitor booking counts are hidden. Applied live
  2026-12-15; live verification `npm run test:rls` **54 passed, 0
  failed** including final-report/image/scan locks and the full flow;
  `npm test` **157 passed, 0 failed**; build clean with all 8 JPGs.
