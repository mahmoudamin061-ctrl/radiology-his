-- Radiology HIS — SBES150 Phase 2 schema (Postgres / Supabase)
-- Implements the agreed 16-entity Phase 1 design exactly.
-- Run in the Supabase SQL editor (or psql) on a fresh project, then 0002_seed.sql.

create table users (
  user_id       bigint generated always as identity primary key,
  username      text unique not null,
  email         text unique not null,
  password_hash text not null,
  role          text not null check (role in ('admin','doctor','technician','patient')),
  created_at    date not null default current_date
);

create table patients (
  patient_id    bigint generated always as identity primary key,
  user_id       bigint unique not null references users(user_id),   -- 1:1 profile
  full_name     text not null,
  date_of_birth date,
  gender        text check (gender in ('M','F')),
  phone         text,
  blood_type    text,
  address       text
);

create table doctors (
  doctor_id      bigint generated always as identity primary key,
  user_id        bigint unique not null references users(user_id),  -- 1:1 profile
  full_name      text not null,
  specialization text,
  license_no     text unique,
  phone          text
);

create table technicians (
  technician_id bigint generated always as identity primary key,
  user_id       bigint unique not null references users(user_id),   -- 1:1 profile
  full_name     text not null,
  shift         text,
  phone         text
);

create table equipment (
  equipment_id  bigint generated always as identity primary key,
  name          text not null,
  modality_type text not null check (modality_type in ('CT','MRI','X-Ray','Ultrasound')),
  manufacturer  text,
  model         text,
  room_no       text,
  status        text not null default 'active' check (status in ('active','maintenance','retired'))
  -- usage_count is a derived attribute: count of studies per equipment (view below)
);

create table exam_catalog (
  exam_id       bigint generated always as identity primary key,
  exam_name     text not null,
  modality_type text not null check (modality_type in ('CT','MRI','X-Ray','Ultrasound')),
  price         numeric(10,2) not null check (price >= 0),
  duration_min  int,
  description   text
);

create table doctor_schedules (
  schedule_id bigint generated always as identity primary key,
  doctor_id   bigint not null references doctors(doctor_id),
  day_of_week int not null check (day_of_week between 0 and 6),  -- 0=Sunday
  start_time  time not null,
  end_time    time not null,
  check (end_time > start_time),
  unique (doctor_id, day_of_week)
);

create table appointments (
  appointment_id bigint generated always as identity primary key,
  patient_id     bigint not null references patients(patient_id),
  doctor_id      bigint not null references doctors(doctor_id),
  equipment_id   bigint not null references equipment(equipment_id),
  exam_id        bigint not null references exam_catalog(exam_id),
  appt_date      date not null,
  appt_time      time not null,
  reason         text,
  status         text not null default 'booked'
                 check (status in ('booked','completed','cancelled')),
  unique (doctor_id, appt_date, appt_time),     -- no doctor double-booking
  unique (equipment_id, appt_date, appt_time)   -- no equipment double-booking
);

-- Bookings must fall inside doctor working hours (DOCTOR_SCHEDULE).
create or replace function check_doctor_hours() returns trigger as $$
begin
  if not exists (
    select 1 from doctor_schedules s
    where s.doctor_id = new.doctor_id
      and s.day_of_week = extract(dow from new.appt_date)::int
      and new.appt_time >= s.start_time
      and new.appt_time <  s.end_time
  ) then
    raise exception 'Appointment % % is outside the doctor working hours', new.appt_date, new.appt_time;
  end if;
  return new;
end;
$$ language plpgsql;

create trigger trg_doctor_hours
  before insert or update on appointments
  for each row execute function check_doctor_hours();

create table studies (
  study_id       bigint generated always as identity primary key,
  appointment_id bigint unique not null references appointments(appointment_id), -- 1:1
  equipment_id   bigint not null references equipment(equipment_id),
  technician_id  bigint not null references technicians(technician_id),
  body_part      text,
  study_date     date not null default current_date,
  status         text not null default 'performed'
                 check (status in ('performed','reported'))
  -- patient is reached through the appointment; no patient_id here by design
);

create table images (
  image_id    bigint generated always as identity primary key,
  study_id    bigint not null references studies(study_id),
  file_path   text not null,
  file_format text,
  uploaded_at date not null default current_date
);

create table reports (
  report_id   bigint generated always as identity primary key,
  study_id    bigint unique not null references studies(study_id),  -- 1:1
  doctor_id   bigint not null references doctors(doctor_id),
  findings    text,
  impression  text,
  report_date date not null default current_date,
  status      text not null default 'final' check (status in ('draft','final'))
);

create table ai_analyses (
  analysis_id  bigint generated always as identity primary key,
  study_id     bigint not null references studies(study_id),
  classification text,
  priority     text check (priority in ('routine','normal','urgent')),
  key_findings text,
  confidence   numeric(4,3) check (confidence between 0 and 1),
  model_name   text,
  analyzed_at  date not null default current_date
  -- assist record only; never a medical diagnosis
);

create table maintenance (
  maintenance_id   bigint generated always as identity primary key,
  equipment_id     bigint not null references equipment(equipment_id),
  maintenance_date date not null,
  type             text check (type in ('Preventive','Corrective')),
  description      text,
  cost             numeric(12,2) check (cost >= 0),
  next_due_date    date,
  status           text not null default 'scheduled'
                   check (status in ('scheduled','in_progress','done'))
);

create table chat_sessions (
  session_id bigint generated always as identity primary key,
  user_id    bigint not null references users(user_id),
  topic      text,
  started_at date not null default current_date
);

create table chat_messages (
  message_id   bigint generated always as identity primary key,
  session_id   bigint not null references chat_sessions(session_id),
  sender       text not null check (sender in ('user','assistant')),
  message_text text not null,
  sent_at      date not null default current_date
);

create table contact_messages (
  message_id   bigint generated always as identity primary key,
  sender_name  text not null,
  sender_email text not null,
  subject      text,
  message      text not null,
  sent_at      date not null default current_date
);

-- Derived attribute equipment.usage_count
create view equipment_usage as
select e.equipment_id, e.name, count(s.study_id) as usage_count
from equipment e left join studies s on s.equipment_id = e.equipment_id
group by e.equipment_id, e.name;
