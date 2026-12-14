# Discussion Walkthrough — Radiology HIS (SBES150 Phase 2)

Team: Mahmoud Yossef 4250196 · Omar Ehab 4250185 · Abdelrahman Nagy 4250207
Biomedical and Healthcare Data Engineering Department

This document explains the system in plain language and gives a step-by-step demo
script for the TA (online) and doctor (in college) discussions. Before the demo,
press **Reset demo data** in the footer so the seed is clean.

## 1. What the system is

A Hospital Information System for one department — **Radiology** — built on the
16-entity design from Phase 1. Four kinds of users: **Admin, Doctor, Technician,
Patient**, plus visitors who can browse exams, prices and doctors and send a contact
message without an account.

## 2. The 16 entities and how they connect

- **users** — one login table for everybody; `role` says admin/doctor/technician/patient.
- **patients / doctors / technicians** — profile tables, each 1:1 with users
  (`user_id` is unique). Admin has no profile table; admin is just a role.
- **exam_catalog** — every exam we offer with its **price**, modality and duration.
- **equipment** — the machines (CT, MRI, X-Ray, Ultrasound). `usage_count` is a
  **derived attribute**: we count the studies done on each machine instead of storing it.
- **doctor_schedules** — each doctor's working days and hours.
- **appointments** — the center of the system: one patient + one doctor + one machine
  + one exam + date + time. The price comes from the exam catalog through `exam_id`.
- **studies** — the actual scan, performed by a technician. **1:1 with appointments**
  (`appointment_id` unique). There is deliberately **no patient_id in studies** — the
  patient is reached through the appointment, exactly as in our ER diagram.
- **images** — uploaded scan files belonging to a study (many per study).
- **reports** — the doctor's written report, **1:1 with studies** (`study_id` unique).
- **ai_analyses** — an AI assist record per study: classification, priority,
  key_findings, confidence. It only assists; it is **not a diagnosis**.
- **maintenance** — service history per machine, with cost and next due date.
- **chat_sessions / chat_messages** — the assistant chatbot history per user.
- **contact_messages** — messages from the public contact form.

## 3. The constraints we enforce (the important part)

1. **Doctor working hours** — a booking outside `doctor_schedules` is rejected.
   In SQL this is a trigger; in the app the same check runs before saving.
2. **No doctor double-booking** — `UNIQUE(doctor_id, appt_date, appt_time)`.
3. **No equipment double-booking** — `UNIQUE(equipment_id, appt_date, appt_time)`.
4. **1:1 study per appointment** and **1:1 report per study** — unique foreign keys.
5. **Foreign keys everywhere** — you cannot book a doctor, machine or exam that
   does not exist; a machine under maintenance cannot be booked; the machine
   modality must match the exam (a CT exam needs a CT machine).

## 4. Demo script (about 5 minutes)

1. **Home page (visitor):** show the exam catalog with prices, doctors with working
   hours, machines with usage counts. Send a contact message.
2. **Patient `hana` / `patient123`:** book a CT Head with Dr. Sara on a Monday or
   Wednesday between 09:00 and 13:00 — booking succeeds and shows **1,800 EGP**.
3. **Show the rejections (this is the strong part):**
   - Same doctor, same date, same time again → rejected (doctor double-booking).
   - Same machine, same date, same time with the other doctor → rejected
     (equipment double-booking).
   - A Friday, or 15:00 → rejected (outside doctor working hours).
4. **Technician `tech.karim` / `tech123`:** perform the study for that appointment,
   upload a scan image. An AI assist record is created automatically.
5. **Doctor `dr.sara` / `doctor123`:** see the study waiting, write findings and
   impression, save the report.
6. **Patient again:** the report is now visible under My Reports.
7. **Admin `admin` / `admin123`:** statistics dashboard — patients, appointments,
   revenue from exam prices, appointments by modality, rows per table (all 16),
   equipment maintenance (add a record), AI analysis records, contact messages.
8. **Assistant chat:** ask "How much is an MRI?" — answer is stored in
   chat_sessions/chat_messages.

## 5. Questions they may ask, and short answers

- *Why is there no patient_id in studies?* Because a study belongs to exactly one
  appointment, and the appointment already knows the patient. Storing it twice would
  create redundancy and update anomalies.
- *How do you prevent double booking?* Two unique constraints — one on
  (doctor, date, time), one on (equipment, date, time) — plus the working-hours check.
- *Where does the price come from?* `exam_catalog.price`, reached through
  `appointments.exam_id`. Change the catalog price and future bookings use it.
- *Is usage_count stored?* No, it is derived: `COUNT(studies)` per equipment
  (a view in SQL), so it can never disagree with the studies table.
- *What does the AI do?* It stores an assist record (classification, priority,
  confidence) to help the doctor prioritize. It never replaces the doctor's report.
- *How are users and profiles related?* users is the supertype; patients, doctors and
  technicians are 1:1 subtype profiles. Admin is only a role value.
- *What database is it?* The schema is PostgreSQL (Supabase-ready, in
  `supabase/migrations/`). The demo build carries the same schema and rules in a
  seeded demo database so it runs anywhere; all data is sample data.

## 6. Demo accounts

Admin `admin/admin123` · Doctor `dr.sara/doctor123`, `dr.omar/doctor123` ·
Technician `tech.karim/tech123`, `tech.nour/tech123` ·
Patient `hana/patient123`, `youssef/patient123`, `mariam/patient123`.
Demo-only credentials for seeded data.
