-- ============================================================================
-- Radiology HIS — SBES150 Database Systems for Medical Data, Final Project
-- Phase 2 schema (PostgreSQL / Supabase)
-- Team: Mahmoud Yossef 4250196 · Omar Ehab 4250185 · Abdelrahman Nagy 4250207
-- Biomedical and Healthcare Data Engineering, Cairo University
-- ----------------------------------------------------------------------------
-- HOW TO RUN
--   1. Create a project at supabase.com (or use any PostgreSQL 13+ database).
--   2. Open the SQL Editor, paste this whole file, and press "Run".
--      (With the Supabase CLI instead:  supabase db push)
--   3. The 16 tables, constraints, triggers, indexes and the equipment_usage
--      view below are created. Insert your own seed rows afterwards; the
--      identity columns generate the primary keys.
--
-- HONEST NOTE ABOUT THE DEMO APP
--   The deployed demo (https://radiology-his.vercel.app) does NOT talk to a
--   live Supabase database. It ships with a seeded demo database in the
--   browser (localStorage) so it can be demonstrated anywhere with sample
--   data only — no real patient information. The demo data layer
--   (src/lib/core.js) uses exactly the same table names, column names and
--   rules as this file: same 16 entities, same unique constraints, same
--   doctor-hours / maintenance / modality checks. This SQL is the identical
--   design expressed for a real PostgreSQL deployment, where the database
--   itself (not just the application code) enforces the rules.
-- ============================================================================


-- ============================================================================
-- 1. USERS AND PROFILES
--    users is the login supertype; patients / doctors / technicians are 1:1
--    subtype profiles (user_id is UNIQUE in each). The admin has no profile
--    table: admin is only a role value, exactly as in the Phase 1 ER diagram.
-- ============================================================================

create table users (
  user_id    bigint generated always as identity primary key,
  username   text not null unique,
  email      text not null unique,
  -- Demo seed stores plain sample passwords; a production deployment must
  -- store a salted hash here (or use Supabase Auth and drop this column).
  password   text not null,
  role       text not null check (role in ('admin', 'doctor', 'technician', 'patient')),
  -- Deactivated accounts (is_active = false) cannot log in; the admin uses
  -- this instead of deleting accounts that already have history.
  is_active  boolean not null default true,
  created_at date not null default current_date
);
comment on table users is 'Login supertype for every role; admin is a role value, not a profile table.';

create table patients (
  patient_id        bigint generated always as identity primary key,
  user_id           bigint not null unique references users (user_id),  -- 1:1 profile
  full_name         text not null,
  date_of_birth     date,
  gender            text check (gender in ('M', 'F')),
  phone             text,
  blood_type        text,
  address           text,
  allergies         text,   -- e.g. 'Penicillin', 'Contrast dye — mild reaction 2022'
  emergency_contact text    -- name + phone of the emergency contact person
);
comment on table patients is 'Patient profile, 1:1 with users.';

create table doctors (
  doctor_id      bigint generated always as identity primary key,
  user_id        bigint not null unique references users (user_id),  -- 1:1 profile
  full_name      text not null,
  specialization text,
  license_no     text unique,
  phone          text,
  bio            text    -- short public biography shown on the visitor page
);
comment on table doctors is 'Radiologist profile, 1:1 with users.';

create table technicians (
  technician_id bigint generated always as identity primary key,
  user_id       bigint not null unique references users (user_id),  -- 1:1 profile
  full_name     text not null,
  shift         text,    -- e.g. 'Morning', 'Evening'
  phone         text,
  certification text     -- e.g. 'MRI safety certified'
);
comment on table technicians is 'Radiology technician profile, 1:1 with users.';


-- ============================================================================
-- 2. DEPARTMENT RESOURCES: EQUIPMENT, EXAM CATALOG, DOCTOR SCHEDULES
-- ============================================================================

create table equipment (
  equipment_id   bigint generated always as identity primary key,
  name           text not null,               -- e.g. 'CT Scanner 1'
  modality_type  text not null
                 check (modality_type in ('CT', 'MRI', 'X-Ray', 'Ultrasound', 'Mammography')),
  manufacturer   text,
  model          text,
  room_no        text,
  -- Only 'active' machines can be booked (enforced by trigger below).
  status         text not null default 'active'
                 check (status in ('active', 'maintenance', 'retired')),
  installed_year int check (installed_year between 1990 and 2100)
  -- usage_count is a DERIVED attribute (dashed oval in the ER diagram):
  -- it is COUNT(studies) per machine, exposed by the equipment_usage view
  -- at the end of this file. It is never stored, so it cannot disagree
  -- with the studies table.
);
comment on table equipment is 'Imaging machines. usage_count is derived (see equipment_usage view), never stored.';

create table exam_catalog (
  exam_id       bigint generated always as identity primary key,
  exam_name     text not null,                -- e.g. 'MRI Brain'
  modality_type text not null
                check (modality_type in ('CT', 'MRI', 'X-Ray', 'Ultrasound', 'Mammography')),
  body_part     text,                         -- e.g. 'Brain', 'Chest', 'Breast'
  -- The price lives here once; appointments reach it through exam_id, so a
  -- price change is a single-row update and revenue reports stay consistent.
  price         numeric(10, 2) not null check (price >= 0),   -- EGP
  duration_min  int check (duration_min > 0),
  description   text,
  preparation   text    -- patient instructions, e.g. 'Fast 6 hours.'
);
comment on table exam_catalog is 'Exams offered by the department, with price and patient preparation.';

create table doctor_schedules (
  schedule_id bigint generated always as identity primary key,
  doctor_id   bigint not null references doctors (doctor_id),
  day_of_week int not null check (day_of_week between 0 and 6),  -- 0 = Sunday .. 6 = Saturday
  start_time  time not null,
  end_time    time not null,
  check (end_time > start_time),
  -- One working-hours row per doctor per weekday; bookings must fall inside
  -- it (trigger trg_doctor_hours below).
  unique (doctor_id, day_of_week)
);
comment on table doctor_schedules is 'Weekly working hours per doctor; bookings must fall inside them.';


-- ============================================================================
-- 3. APPOINTMENTS — the centre of the system
--    One patient + one doctor + one machine + one exam + date + time.
-- ============================================================================

create table appointments (
  appointment_id bigint generated always as identity primary key,
  patient_id     bigint not null references patients (patient_id),
  doctor_id      bigint not null references doctors (doctor_id),
  equipment_id   bigint not null references equipment (equipment_id),
  exam_id        bigint not null references exam_catalog (exam_id),
  appt_date      date not null,
  appt_time      time not null,
  reason         text,
  status         text not null default 'booked'
                 check (status in ('booked', 'completed', 'cancelled'))
);

-- No double-booking, enforced by the database itself:
--   * a doctor cannot hold two appointments at the same date + time;
--   * a machine cannot be booked twice at the same date + time.
-- These are PARTIAL unique indexes (WHERE status <> 'cancelled') rather than
-- plain UNIQUE constraints, on purpose: cancelling an appointment must free
-- its slot so another patient can book the same doctor/machine/time, while
-- the cancelled row stays in the table as history. A plain
-- UNIQUE (doctor_id, appt_date, appt_time) would keep blocking the slot
-- forever, even after cancellation. The partial index ignores cancelled
-- rows, which is exactly the rule the demo app implements in core.js
-- (active appointments only) when it validates a booking.
create unique index uq_appointments_doctor_slot
  on appointments (doctor_id, appt_date, appt_time)
  where status <> 'cancelled';

create unique index uq_appointments_equipment_slot
  on appointments (equipment_id, appt_date, appt_time)
  where status <> 'cancelled';

-- Bookings must fall inside the doctor's working hours (DOCTOR_SCHEDULE).
-- A trigger is needed because the rule spans two tables, so no CHECK
-- constraint can express it. Cancelled rows are skipped: cancelling an old
-- appointment must never fail just because the schedule changed since.
create or replace function check_doctor_hours() returns trigger as $$
declare
  exam_minutes int;
begin
  -- Only new/rescheduled bookings are validated; completing or cancelling
  -- an existing appointment must never fail because hours changed since.
  if new.status <> 'booked' then
    return new;
  end if;
  select duration_min into exam_minutes from exam_catalog where exam_id = new.exam_id;
  if not exists (
    select 1
    from doctor_schedules s
    where s.doctor_id = new.doctor_id
      and s.day_of_week = extract(dow from new.appt_date)::int  -- 0 = Sunday
      and new.appt_time >= s.start_time
      and new.appt_time + make_interval(mins => coalesce(exam_minutes, 30)) <= s.end_time
  ) then
    raise exception 'Appointment on % at % is outside the doctor working hours',
      new.appt_date, new.appt_time;
  end if;
  return new;
end;
$$ language plpgsql;

create trigger trg_doctor_hours
  before insert or update on appointments
  for each row execute function check_doctor_hours();


-- ============================================================================
-- 4. STUDIES, IMAGES, REPORTS, AI ASSIST
-- ============================================================================

create table studies (
  study_id       bigint generated always as identity primary key,
  -- 1:1 with appointments: one performed study per appointment.
  -- There is deliberately NO patient_id here: the patient is reached through
  -- the appointment, exactly as in the Phase 1 ER diagram. Storing the
  -- patient twice would create redundancy and update anomalies.
  appointment_id bigint not null unique references appointments (appointment_id),
  equipment_id   bigint not null references equipment (equipment_id),
  technician_id  bigint not null references technicians (technician_id),
  body_part      text,
  study_date     date not null default current_date,
  status         text not null default 'performed'
                 check (status in ('performed', 'reported'))
);
comment on table studies is 'Performed scan, 1:1 with appointments; patient is reached via the appointment.';

create table images (
  image_id    bigint generated always as identity primary key,
  study_id    bigint not null references studies (study_id),  -- many images per study
  file_path   text not null,
  file_format text,                          -- e.g. 'DICOM', 'PNG', 'JPG'
  uploaded_at date not null default current_date,
  -- Demo uploads only: the browser demo stores an uploaded scan as a data
  -- URL so it can be previewed with no file server. In production this
  -- column stays NULL and the file lives in object storage (e.g. Supabase
  -- Storage), referenced by file_path.
  data_url    text
);
comment on table images is 'Uploaded scan files per study. data_url is for demo uploads only; production uses file storage.';

create table reports (
  report_id   bigint generated always as identity primary key,
  study_id    bigint not null unique references studies (study_id),  -- 1:1: one report per study
  doctor_id   bigint not null references doctors (doctor_id),
  findings    text,
  impression  text,
  report_date date not null default current_date,
  -- A report may start as a draft and later be finalized; only 'final'
  -- reports are shown to the patient as ready.
  status      text not null default 'final' check (status in ('draft', 'final'))
);
comment on table reports is 'Doctor report, 1:1 with studies. Draft first, then final.';

create table ai_analyses (
  analysis_id    bigint generated always as identity primary key,
  study_id       bigint unique not null references studies (study_id), -- one AI assist record per study
  classification text,    -- e.g. 'No acute finding flagged', 'Urgent review suggested'
  -- Phase 1 priority values; the doctor queue is ordered critical-first.
  priority       text check (priority in ('normal', 'abnormal', 'critical')),
  key_findings   text,
  confidence     numeric(4, 3) check (confidence between 0 and 1),
  model_name     text,
  analyzed_at    date not null default current_date
  -- Assist record only: it helps the doctor prioritise the queue and is
  -- NEVER a medical diagnosis. The doctor's report is the medical decision.
);
comment on table ai_analyses is 'AI assist record per study (classification, priority, key_findings, confidence). Never a diagnosis.';


-- ============================================================================
-- 5. MAINTENANCE, CHATBOT, CONTACT MESSAGES
-- ============================================================================

create table maintenance (
  maintenance_id   bigint generated always as identity primary key,
  equipment_id     bigint not null references equipment (equipment_id),
  maintenance_date date not null,
  type             text check (type in ('Preventive', 'Corrective', 'Calibration', 'Safety check')),
  description      text,
  cost             numeric(12, 2) check (cost >= 0),   -- EGP
  next_due_date    date,
  status           text not null default 'scheduled'
                   check (status in ('scheduled', 'in_progress', 'done'))
);
comment on table maintenance is 'Service history per machine; in-progress and same-day scheduled work block bookings.';

-- Maintenance / machine-state blocking for new bookings. The same three
-- rules run in core.js validateBooking():
--   1. the machine must be 'active' (not under maintenance / retired);
--   2. the machine modality must match the exam modality
--      (a CT exam needs a CT machine);
--   3. no blocking maintenance: work 'in_progress' blocks every booking,
--      and work 'scheduled' on the appointment date blocks that day only.
-- Only rows being booked/rescheduled (status = 'booked') are checked, so
-- completing or cancelling an existing appointment never fails here.
create or replace function check_equipment_bookable() returns trigger as $$
declare
  eq equipment%rowtype;
  exam_modality text;
begin
  if new.status <> 'booked' then
    return new;
  end if;

  select * into eq from equipment where equipment_id = new.equipment_id;
  if eq.status <> 'active' then
    raise exception '% is under maintenance and cannot be booked', eq.name;
  end if;

  select modality_type into exam_modality
  from exam_catalog where exam_id = new.exam_id;
  if eq.modality_type <> exam_modality then
    raise exception 'Exam modality % does not match machine % (%)',
      exam_modality, eq.name, eq.modality_type;
  end if;

  if exists (
    select 1
    from maintenance m
    where m.equipment_id = new.equipment_id
      and (m.status = 'in_progress'
           or (m.status = 'scheduled' and m.maintenance_date = new.appt_date))
  ) then
    raise exception '% has blocking maintenance and cannot be booked on %',
      eq.name, new.appt_date;
  end if;

  return new;
end;
$$ language plpgsql;

create trigger trg_equipment_bookable
  before insert or update on appointments
  for each row execute function check_equipment_bookable();

-- Duration-overlap double-booking guard (same rule as core.js): a booked
-- appointment blocks its doctor and machine for the whole exam duration,
-- not only at the exact start time. The partial unique indexes above cover
-- exact-start collisions; this trigger covers overlapping intervals.
create or replace function check_no_overlap() returns trigger as $$
declare
  exam_minutes int;
begin
  if new.status <> 'booked' then
    return new;
  end if;
  select duration_min into exam_minutes from exam_catalog where exam_id = new.exam_id;
  if exists (
    select 1
    from appointments a
    join exam_catalog e on e.exam_id = a.exam_id
    where a.appointment_id <> new.appointment_id
      and a.appt_date = new.appt_date
      and a.status = 'booked'
      and (a.doctor_id = new.doctor_id or a.equipment_id = new.equipment_id)
      and new.appt_time < a.appt_time + make_interval(mins => e.duration_min)
      and a.appt_time < new.appt_time + make_interval(mins => coalesce(exam_minutes, 30))
  ) then
    raise exception 'Overlapping booking for this doctor or machine on % at %',
      new.appt_date, new.appt_time;
  end if;
  return new;
end;
$$ language plpgsql;

create trigger trg_no_overlap
  before insert or update on appointments
  for each row execute function check_no_overlap();

-- Maintenance status keeps equipment.status in sync (same rule as core.js):
-- in-progress work flips the machine to 'maintenance'; when no in-progress
-- work remains it returns to 'active' (retired machines stay retired).
create or replace function sync_equipment_status() returns trigger as $$
declare
  eq_id bigint := coalesce(new.equipment_id, old.equipment_id);
begin
  update equipment e
  set status = case
    when e.status = 'retired' then 'retired'
    when exists (select 1 from maintenance m
                 where m.equipment_id = eq_id and m.status = 'in_progress')
      then 'maintenance'
    else 'active'
  end
  where e.equipment_id = eq_id;
  return coalesce(new, old);
end;
$$ language plpgsql;

create trigger trg_sync_equipment_status
  after insert or update or delete on maintenance
  for each row execute function sync_equipment_status();

create table chat_sessions (
  session_id bigint generated always as identity primary key,
  user_id    bigint not null references users (user_id),
  topic      text,
  started_at date not null default current_date
);
comment on table chat_sessions is 'Assistant chatbot sessions, one history per user.';

create table chat_messages (
  message_id   bigint generated always as identity primary key,
  session_id   bigint not null references chat_sessions (session_id),
  sender       text not null check (sender in ('user', 'assistant')),
  message_text text not null,
  sent_at      date not null default current_date
);
comment on table chat_messages is 'Chatbot messages; both the question and the assistant reply are stored.';

create table contact_messages (
  message_id   bigint generated always as identity primary key,
  sender_name  text not null,
  sender_email text not null,
  subject      text,
  message      text not null,
  sent_at      date not null default current_date,
  -- Admin inbox workflow: unread -> read -> resolved.
  status       text not null default 'unread'
               check (status in ('unread', 'read', 'resolved'))
);
comment on table contact_messages is 'Public contact-form messages; admin inbox with unread/read/resolved status.';


-- ============================================================================
-- 6. DERIVED ATTRIBUTE VIEW + HELPFUL INDEXES
-- ============================================================================

-- equipment.usage_count, the derived attribute from the ER diagram:
-- computed from studies every time, never stored.
create view equipment_usage as
select e.equipment_id,
       e.name,
       e.modality_type,
       e.status,
       count(s.study_id) as usage_count
from equipment e
left join studies s on s.equipment_id = e.equipment_id
group by e.equipment_id, e.name, e.modality_type, e.status;

comment on view equipment_usage is 'Derived equipment.usage_count = number of studies performed on each machine.';

-- Foreign-key and lookup indexes (the unique indexes above already cover
-- doctor/equipment slot lookups on appointments).
create index idx_patients_user          on patients (user_id);
create index idx_doctors_user           on doctors (user_id);
create index idx_technicians_user       on technicians (user_id);
create index idx_schedules_doctor       on doctor_schedules (doctor_id);
create index idx_appointments_patient   on appointments (patient_id);
create index idx_appointments_date      on appointments (appt_date);
create index idx_appointments_status    on appointments (status);
create index idx_appointments_exam      on appointments (exam_id);
create index idx_studies_equipment      on studies (equipment_id);
create index idx_studies_technician     on studies (technician_id);
create index idx_studies_status         on studies (status);
create index idx_images_study           on images (study_id);
create index idx_reports_doctor         on reports (doctor_id);
create index idx_reports_status         on reports (status);
create index idx_ai_study               on ai_analyses (study_id);
create index idx_ai_priority            on ai_analyses (priority);
create index idx_maintenance_equipment  on maintenance (equipment_id);
create index idx_maintenance_status     on maintenance (status);
create index idx_chat_sessions_user     on chat_sessions (user_id);
create index idx_chat_messages_session  on chat_messages (session_id);
create index idx_contact_status         on contact_messages (status);
create index idx_exam_modality          on exam_catalog (modality_type);
create index idx_equipment_modality     on equipment (modality_type);
create index idx_equipment_status       on equipment (status);

-- End of schema: 16 tables (users, patients, doctors, technicians, equipment,
-- appointments, studies, images, reports, contact_messages, ai_analyses,
-- chat_sessions, chat_messages, maintenance, exam_catalog, doctor_schedules),
-- 2 booking triggers, 2 partial unique indexes, 1 derived-attribute view.
