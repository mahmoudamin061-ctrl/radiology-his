-- ============================================================================
-- RadFlow / Radiology HIS — Supabase Auth + Row Level Security
-- ----------------------------------------------------------------------------
-- Apply AFTER 0001_schema.sql and 0002_seed.sql, on Supabase Postgres
-- (auth + storage schemas and the anon / authenticated / service_role roles
-- must exist). Safe to re-run: policies are dropped and recreated, columns
-- and the bucket are created only if missing.
--
-- What this does
--   1. users.auth_id -> auth.users(id); the demo plaintext users.password
--      column is dropped. Supabase Auth owns credentials from here on.
--   2. Security-definer helper functions resolve the caller's app user /
--      role / patient / doctor / technician profile from auth.uid().
--   3. RLS is enabled on all 16 tables with per-role policies (below).
--   4. RPCs for the things RLS alone cannot express safely: busy slots
--      without patient data, public counters, patient self-registration,
--      performing a study atomically, adding study images.
--   5. Private 'scans' storage bucket policies, path studies/{study_id}/...
--
-- Linking the seeded demo users to Supabase Auth accounts
--   This migration does NOT create auth accounts (passwords must never live
--   in a migration). Create the Auth users first (Dashboard -> Authentication
--   -> Add user, or the Admin API) with the same emails as the seed
--   (admin@radiology.demo, sara@radiology.demo, hana@patient.demo, ...),
--   then link them once, as postgres in the SQL editor:
--
--     update public.users u
--        set auth_id = a.id
--       from auth.users a
--      where lower(a.email) = lower(u.email)
--        and u.auth_id is null;
--
--   New patients instead sign up through Supabase Auth and then call the
--   register_patient() RPC, which creates their users + patients rows with
--   the role fixed to 'patient'.
--
-- Notes / deliberate choices
--   * RLS is enabled but not FORCED: the table owner (postgres) and the
--     service_role key bypass RLS, which is what the security-definer
--     helpers/RPCs and the 0001 triggers rely on. Never expose the
--     service_role key to a browser.
--   * A users row with is_active = false resolves to "no app user" in every
--     helper, so a deactivated account can authenticate but read/write
--     nothing except the public visitor data.
--   * Cross-table policy checks go through appointments/studies (whose own
--     policies only use the scalar helper functions), so policy evaluation
--     cannot recurse.
--   * Direct writes that would bypass a workflow are not granted by policy:
--     studies/ai_analyses are created by perform_study(), patients/users by
--     register_patient() or an admin, appointments are completed by
--     perform_study() (patients may book/reschedule/cancel their own).
-- ============================================================================

begin;

-- ============================================================================
-- 1. USERS <-> SUPABASE AUTH
-- ============================================================================

alter table public.users
  add column if not exists auth_id uuid unique
    references auth.users (id) on delete cascade;

comment on column public.users.auth_id is
  'Supabase Auth identity (auth.users.id). NULL until the seeded/demo user is linked or the patient registers.';

-- Credentials now live in Supabase Auth; the demo plaintext column goes away.
alter table public.users drop column if exists password;

create index if not exists idx_users_auth_id on public.users (auth_id);

-- ============================================================================
-- 2. CALLER-IDENTITY HELPERS
--    Security definer + fixed search_path: they read users/profiles bypassing
--    RLS (otherwise the users policy would recurse into itself). They only
--    ever return facts about the caller, derived from auth.uid().
--    EXECUTE is granted to anon too: policies are evaluated for anon, and
--    for anon every helper simply returns NULL / false.
-- ============================================================================

create or replace function public.current_app_user_id()
returns bigint
language sql stable security definer
set search_path = public
as $$
  select u.user_id
  from public.users u
  where u.auth_id = auth.uid()
    and u.is_active;
$$;

create or replace function public.current_app_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select u.role
  from public.users u
  where u.auth_id = auth.uid()
    and u.is_active;
$$;

create or replace function public.current_patient_id()
returns bigint
language sql stable security definer
set search_path = public
as $$
  select p.patient_id
  from public.patients p
  join public.users u on u.user_id = p.user_id
  where u.auth_id = auth.uid()
    and u.is_active
    and u.role = 'patient';
$$;

create or replace function public.current_doctor_id()
returns bigint
language sql stable security definer
set search_path = public
as $$
  select d.doctor_id
  from public.doctors d
  join public.users u on u.user_id = d.user_id
  where u.auth_id = auth.uid()
    and u.is_active
    and u.role = 'doctor';
$$;

create or replace function public.current_technician_id()
returns bigint
language sql stable security definer
set search_path = public
as $$
  select t.technician_id
  from public.technicians t
  join public.users u on u.user_id = t.user_id
  where u.auth_id = auth.uid()
    and u.is_active
    and u.role = 'technician';
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() = 'admin', false);
$$;

-- Staff = anyone who works in the department (doctor, technician, admin).
create or replace function public.is_staff()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() in ('admin', 'doctor', 'technician'), false);
$$;

comment on function public.current_app_user_id() is 'users.user_id of the authenticated, active caller, else NULL.';
comment on function public.current_app_role() is 'users.role of the authenticated, active caller, else NULL.';
comment on function public.current_patient_id() is 'patients.patient_id of the caller when they are an active patient, else NULL.';
comment on function public.current_doctor_id() is 'doctors.doctor_id of the caller when they are an active doctor, else NULL.';
comment on function public.current_technician_id() is 'technicians.technician_id of the caller when they are an active technician, else NULL.';
comment on function public.is_admin() is 'True when the caller is an active admin.';
comment on function public.is_staff() is 'True when the caller is an active admin, doctor or technician.';

revoke all on function public.current_app_user_id()   from public;
revoke all on function public.current_app_role()      from public;
revoke all on function public.current_patient_id()    from public;
revoke all on function public.current_doctor_id()     from public;
revoke all on function public.current_technician_id() from public;
revoke all on function public.is_admin()              from public;
revoke all on function public.is_staff()              from public;

grant execute on function public.current_app_user_id()   to anon, authenticated;
grant execute on function public.current_app_role()      to anon, authenticated;
grant execute on function public.current_patient_id()    to anon, authenticated;
grant execute on function public.current_doctor_id()     to anon, authenticated;
grant execute on function public.current_technician_id() to anon, authenticated;
grant execute on function public.is_admin()              to anon, authenticated;
grant execute on function public.is_staff()              to anon, authenticated;

-- ============================================================================
-- 3. PROTECTED users COLUMNS
--    RLS already limits users UPDATE to admins, but keep a trigger as a
--    second wall: even if a future policy lets users update their own row,
--    role / is_active / auth_id / username / email can only be changed by an
--    admin, the service_role, or a direct database session (postgres in the
--    SQL editor / migrations, supabase_admin). auth.role() is NULL outside
--    PostgREST, hence the coalesce + session_user/current_user checks.
--    NOTE: this function is intentionally NOT security definer, otherwise
--    current_user would always be the function owner (postgres).
-- ============================================================================

create or replace function public.guard_users_protected_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if session_user in ('postgres', 'supabase_admin', 'service_role')
     or current_user in ('postgres', 'supabase_admin', 'service_role')
     or coalesce(auth.role(), '') = 'service_role'
     or public.is_admin()
  then
    return new;
  end if;

  if new.user_id   is distinct from old.user_id
     or new.role      is distinct from old.role
     or new.is_active is distinct from old.is_active
     or new.auth_id   is distinct from old.auth_id
     or new.username  is distinct from old.username
     or new.email     is distinct from old.email
  then
    raise exception 'Only an admin can change role, is_active, auth_id, username or email'
      using errcode = '42501';  -- insufficient_privilege
  end if;

  return new;
end;
$$;

revoke all on function public.guard_users_protected_columns() from public, anon, authenticated;

drop trigger if exists trg_guard_users_protected_columns on public.users;
create trigger trg_guard_users_protected_columns
  before update on public.users
  for each row execute function public.guard_users_protected_columns();

-- ============================================================================
-- 4. ENABLE RLS ON ALL 16 TABLES (and clear any previous policies)
-- ============================================================================

alter table public.users            enable row level security;
alter table public.patients         enable row level security;
alter table public.doctors          enable row level security;
alter table public.technicians      enable row level security;
alter table public.equipment        enable row level security;
alter table public.exam_catalog     enable row level security;
alter table public.doctor_schedules enable row level security;
alter table public.appointments     enable row level security;
alter table public.studies          enable row level security;
alter table public.images           enable row level security;
alter table public.reports          enable row level security;
alter table public.ai_analyses      enable row level security;
alter table public.maintenance      enable row level security;
alter table public.chat_sessions    enable row level security;
alter table public.chat_messages    enable row level security;
alter table public.contact_messages enable row level security;

do $$
declare
  r record;
begin
  for r in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('users','patients','doctors','technicians','equipment',
                        'exam_catalog','doctor_schedules','appointments','studies',
                        'images','reports','ai_analyses','maintenance',
                        'chat_sessions','chat_messages','contact_messages')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- ============================================================================
-- 5. POLICIES
--    Visitors (anon): read exam_catalog / doctors / equipment /
--      doctor_schedules, send contact_messages. Nothing else.
--    Patients: only their own profile, appointments, studies, images,
--      AI assist records, FINAL reports and chat. Never their role.
--    Doctors: appointments assigned to them and everything hanging off
--      those (patients, studies, images, AI, reports), own profile/schedule.
--    Technicians: the worklist (booked/completed appointments), all
--      studies/images/AI records, patients who have worklist appointments,
--      maintenance (read), own profile.
--    Admin: everything.
--    Authenticated extras the UI needs: maintenance (booking must see
--      blocking work), doctor names (public doctors table), technician
--      names for staff/admin (technicians select is staff-only, so patients
--      do not get technician phone numbers).
-- ============================================================================

-- ---- users: own row, staff directory, admin writes ------------------------
create policy users_select on public.users
  for select to authenticated
  using (user_id = public.current_app_user_id() or public.is_staff());

create policy users_insert on public.users
  for insert to authenticated
  with check (public.is_admin());

create policy users_update on public.users
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy users_delete on public.users
  for delete to authenticated
  using (public.is_admin());

-- ---- patients: own profile; assigned doctor / worklist technician --------
create policy patients_select on public.patients
  for select to authenticated
  using (
    patient_id = public.current_patient_id()
    or public.is_admin()
    or exists (
      select 1
      from public.appointments a
      where a.patient_id = patients.patient_id
        and (a.doctor_id = public.current_doctor_id()
             or (public.current_technician_id() is not null
                 and a.status in ('booked', 'completed')))
    )
  );

-- Created by register_patient() (security definer) or an admin.
create policy patients_insert on public.patients
  for insert to authenticated
  with check (public.is_admin());

create policy patients_update on public.patients
  for update to authenticated
  using (patient_id = public.current_patient_id() or public.is_admin())
  with check (
    (patient_id = public.current_patient_id()
     and user_id = public.current_app_user_id())
    or public.is_admin()
  );

create policy patients_delete on public.patients
  for delete to authenticated
  using (public.is_admin());

-- ---- doctors: public directory, own profile -------------------------------
create policy doctors_select on public.doctors
  for select to anon, authenticated
  using (true);

create policy doctors_insert on public.doctors
  for insert to authenticated
  with check (public.is_admin());

create policy doctors_update on public.doctors
  for update to authenticated
  using (user_id = public.current_app_user_id() or public.is_admin())
  with check (
    (doctor_id = public.current_doctor_id()
     and user_id = public.current_app_user_id())
    or public.is_admin()
  );

create policy doctors_delete on public.doctors
  for delete to authenticated
  using (public.is_admin());

-- ---- technicians: staff directory, own profile ----------------------------
create policy technicians_select on public.technicians
  for select to authenticated
  using (technician_id = public.current_technician_id() or public.is_staff());

create policy technicians_insert on public.technicians
  for insert to authenticated
  with check (public.is_admin());

create policy technicians_update on public.technicians
  for update to authenticated
  using (user_id = public.current_app_user_id() or public.is_admin())
  with check (
    (technician_id = public.current_technician_id()
     and user_id = public.current_app_user_id())
    or public.is_admin()
  );

create policy technicians_delete on public.technicians
  for delete to authenticated
  using (public.is_admin());

-- ---- equipment / exam_catalog: public read, admin writes ------------------
create policy equipment_select on public.equipment
  for select to anon, authenticated
  using (true);

create policy equipment_insert on public.equipment
  for insert to authenticated
  with check (public.is_admin());

create policy equipment_update on public.equipment
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy equipment_delete on public.equipment
  for delete to authenticated
  using (public.is_admin());

create policy exam_catalog_select on public.exam_catalog
  for select to anon, authenticated
  using (true);

create policy exam_catalog_insert on public.exam_catalog
  for insert to authenticated
  with check (public.is_admin());

create policy exam_catalog_update on public.exam_catalog
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy exam_catalog_delete on public.exam_catalog
  for delete to authenticated
  using (public.is_admin());

-- ---- doctor_schedules: public read, doctor manages own hours -------------
create policy doctor_schedules_select on public.doctor_schedules
  for select to anon, authenticated
  using (true);

create policy doctor_schedules_insert on public.doctor_schedules
  for insert to authenticated
  with check (doctor_id = public.current_doctor_id() or public.is_admin());

create policy doctor_schedules_update on public.doctor_schedules
  for update to authenticated
  using (doctor_id = public.current_doctor_id() or public.is_admin())
  with check (doctor_id = public.current_doctor_id() or public.is_admin());

create policy doctor_schedules_delete on public.doctor_schedules
  for delete to authenticated
  using (doctor_id = public.current_doctor_id() or public.is_admin());

-- ---- appointments ---------------------------------------------------------
-- Patient: own. Doctor: assigned. Technician: worklist (booked/completed).
-- Admin: all. Patients book/reschedule/cancel their own (the 0001 triggers
-- and exclusion constraints still validate hours, machine, overlap);
-- completing an appointment happens only inside perform_study().
create policy appointments_select on public.appointments
  for select to authenticated
  using (
    patient_id = public.current_patient_id()
    or doctor_id = public.current_doctor_id()
    or (public.current_technician_id() is not null
        and status in ('booked', 'completed'))
    or public.is_admin()
  );

create policy appointments_insert on public.appointments
  for insert to authenticated
  with check (
    (patient_id = public.current_patient_id() and status = 'booked')
    or public.is_admin()
  );

create policy appointments_update on public.appointments
  for update to authenticated
  using (
    (patient_id = public.current_patient_id() and status = 'booked')
    or public.is_admin()
  )
  with check (
    (patient_id = public.current_patient_id()
     and status in ('booked', 'cancelled'))
    or public.is_admin()
  );

create policy appointments_delete on public.appointments
  for delete to authenticated
  using (public.is_admin());

-- ---- studies --------------------------------------------------------------
-- Patient/doctor reach a study through its appointment; technicians see the
-- whole worklist of studies. Writes only via perform_study() / admin.
create policy studies_select on public.studies
  for select to authenticated
  using (
    public.is_admin()
    or public.current_technician_id() is not null
    or exists (
      select 1
      from public.appointments a
      where a.appointment_id = studies.appointment_id
        and (a.patient_id = public.current_patient_id()
             or a.doctor_id = public.current_doctor_id())
    )
  );

create policy studies_insert on public.studies
  for insert to authenticated
  with check (public.is_admin());

create policy studies_update on public.studies
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy studies_delete on public.studies
  for delete to authenticated
  using (public.is_admin());

-- ---- images ---------------------------------------------------------------
create policy images_select on public.images
  for select to authenticated
  using (
    public.is_admin()
    or public.current_technician_id() is not null
    or exists (
      select 1
      from public.studies s
      join public.appointments a on a.appointment_id = s.appointment_id
      where s.study_id = images.study_id
        and (a.patient_id = public.current_patient_id()
             or a.doctor_id = public.current_doctor_id())
    )
  );

-- Technicians upload/manage scan images (also via add_study_images()).
create policy images_insert on public.images
  for insert to authenticated
  with check (public.current_technician_id() is not null or public.is_admin());

create policy images_update on public.images
  for update to authenticated
  using (public.current_technician_id() is not null or public.is_admin())
  with check (public.current_technician_id() is not null or public.is_admin());

create policy images_delete on public.images
  for delete to authenticated
  using (public.current_technician_id() is not null or public.is_admin());

-- ---- reports --------------------------------------------------------------
-- Patients see FINAL reports for their own studies only (never drafts).
-- Doctors read/write reports for studies on appointments assigned to them.
create policy reports_select on public.reports
  for select to authenticated
  using (
    public.is_admin()
    or doctor_id = public.current_doctor_id()
    or exists (
      select 1
      from public.studies s
      join public.appointments a on a.appointment_id = s.appointment_id
      where s.study_id = reports.study_id
        and (a.doctor_id = public.current_doctor_id()
             or (reports.status = 'final'
                 and a.patient_id = public.current_patient_id()))
    )
  );

create policy reports_insert on public.reports
  for insert to authenticated
  with check (
    public.is_admin()
    or (doctor_id = public.current_doctor_id()
        and exists (
          select 1
          from public.studies s
          join public.appointments a on a.appointment_id = s.appointment_id
          where s.study_id = reports.study_id
            and a.doctor_id = public.current_doctor_id()
        ))
  );

create policy reports_update on public.reports
  for update to authenticated
  using (doctor_id = public.current_doctor_id() or public.is_admin())
  with check (
    public.is_admin()
    or (doctor_id = public.current_doctor_id()
        and exists (
          select 1
          from public.studies s
          join public.appointments a on a.appointment_id = s.appointment_id
          where s.study_id = reports.study_id
            and a.doctor_id = public.current_doctor_id()
        ))
  );

create policy reports_delete on public.reports
  for delete to authenticated
  using (public.is_admin());

-- ---- ai_analyses ----------------------------------------------------------
-- Same audience as studies. Created by perform_study(); admin-only writes.
create policy ai_analyses_select on public.ai_analyses
  for select to authenticated
  using (
    public.is_admin()
    or public.current_technician_id() is not null
    or exists (
      select 1
      from public.studies s
      join public.appointments a on a.appointment_id = s.appointment_id
      where s.study_id = ai_analyses.study_id
        and (a.patient_id = public.current_patient_id()
             or a.doctor_id = public.current_doctor_id())
    )
  );

create policy ai_analyses_insert on public.ai_analyses
  for insert to authenticated
  with check (public.is_admin());

create policy ai_analyses_update on public.ai_analyses
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy ai_analyses_delete on public.ai_analyses
  for delete to authenticated
  using (public.is_admin());

-- ---- maintenance ----------------------------------------------------------
-- Every authenticated user can read it: patient booking must see blocking
-- maintenance before choosing a machine/day. Writes are admin-only (the
-- 0001 sync trigger then flips equipment.status as the admin).
create policy maintenance_select on public.maintenance
  for select to authenticated
  using (true);

create policy maintenance_insert on public.maintenance
  for insert to authenticated
  with check (public.is_admin());

create policy maintenance_update on public.maintenance
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy maintenance_delete on public.maintenance
  for delete to authenticated
  using (public.is_admin());

-- ---- chat_sessions / chat_messages: own history (+ admin) -----------------
create policy chat_sessions_select on public.chat_sessions
  for select to authenticated
  using (user_id = public.current_app_user_id() or public.is_admin());

create policy chat_sessions_insert on public.chat_sessions
  for insert to authenticated
  with check (user_id = public.current_app_user_id() or public.is_admin());

create policy chat_sessions_update on public.chat_sessions
  for update to authenticated
  using (user_id = public.current_app_user_id() or public.is_admin())
  with check (user_id = public.current_app_user_id() or public.is_admin());

create policy chat_sessions_delete on public.chat_sessions
  for delete to authenticated
  using (user_id = public.current_app_user_id() or public.is_admin());

create policy chat_messages_select on public.chat_messages
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.chat_sessions s
      where s.session_id = chat_messages.session_id
        and s.user_id = public.current_app_user_id()
    )
  );

create policy chat_messages_insert on public.chat_messages
  for insert to authenticated
  with check (
    public.is_admin()
    or exists (
      select 1 from public.chat_sessions s
      where s.session_id = chat_messages.session_id
        and s.user_id = public.current_app_user_id()
    )
  );

create policy chat_messages_update on public.chat_messages
  for update to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.chat_sessions s
      where s.session_id = chat_messages.session_id
        and s.user_id = public.current_app_user_id()
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.chat_sessions s
      where s.session_id = chat_messages.session_id
        and s.user_id = public.current_app_user_id()
    )
  );

create policy chat_messages_delete on public.chat_messages
  for delete to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.chat_sessions s
      where s.session_id = chat_messages.session_id
        and s.user_id = public.current_app_user_id()
    )
  );

-- ---- contact_messages -----------------------------------------------------
-- Anyone (visitor or signed-in) can send one, always starting 'unread';
-- only the admin inbox can read / triage / delete them. Because senders
-- have no SELECT access, the insert must not use RETURNING (in supabase-js:
-- .insert(...) without .select()).
create policy contact_messages_insert on public.contact_messages
  for insert to anon, authenticated
  with check (status = 'unread');

create policy contact_messages_select on public.contact_messages
  for select to authenticated
  using (public.is_admin());

create policy contact_messages_update on public.contact_messages
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy contact_messages_delete on public.contact_messages
  for delete to authenticated
  using (public.is_admin());

-- ============================================================================
-- 6. TABLE GRANTS (RLS above still decides which rows are visible/writable)
--    Start from nothing so Supabase default privileges cannot widen access.
-- ============================================================================

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;

grant usage on schema public to anon, authenticated;

-- Visitor surface.
grant select on public.exam_catalog, public.doctors,
                public.equipment, public.doctor_schedules
  to anon, authenticated;
grant insert on public.contact_messages to anon;

-- Signed-in surface: full DML privileges, row access decided by RLS
-- (admin needs DELETE everywhere; everyone else is filtered by policy).
grant select, insert, update, delete on
  public.users, public.patients, public.doctors, public.technicians,
  public.equipment, public.exam_catalog, public.doctor_schedules,
  public.appointments, public.studies, public.images, public.reports,
  public.ai_analyses, public.maintenance, public.chat_sessions,
  public.chat_messages, public.contact_messages
  to authenticated;

-- Derived usage_count view (security_invoker set in section 8, so counts
-- reflect the rows the caller may see; technicians/admin see full counts).
grant select on public.equipment_usage to authenticated;

-- Identity sequences: needed for inserts (contact form for anon).
grant usage, select on all sequences in schema public to authenticated;
grant usage on all sequences in schema public to anon;

-- ============================================================================
-- 7. RPCs
--    Security definer, fixed search_path, EXECUTE revoked from PUBLIC and
--    granted only where noted. They validate the caller themselves.
-- ============================================================================

-- Busy intervals for one doctor and/or machine on one day. No patient data:
-- only start time, duration, and which resource is busy. Booking UI uses
-- this because patients cannot (and must not) read other patients' rows.
create or replace function public.busy_slots(
  p_doctor_id    bigint,
  p_equipment_id bigint,
  p_date         date
)
returns table (
  appt_time    time,
  duration_min int,
  doctor_busy  boolean,
  machine_busy boolean
)
language plpgsql stable security definer
set search_path = public
as $$
begin
  if p_date is null or (p_doctor_id is null and p_equipment_id is null) then
    raise exception 'busy_slots needs a date and a doctor and/or equipment id';
  end if;

  return query
  select a.appt_time,
         a.duration_min,
         (p_doctor_id is not null and a.doctor_id = p_doctor_id),
         (p_equipment_id is not null and a.equipment_id = p_equipment_id)
  from public.appointments a
  where a.appt_date = p_date
    and a.status <> 'cancelled'
    and (a.doctor_id = p_doctor_id or a.equipment_id = p_equipment_id)
  order by a.appt_time;
end;
$$;

comment on function public.busy_slots(bigint, bigint, date) is
  'Non-cancelled busy intervals for a doctor/machine on a date. No patient data.';

-- Same idea for a calendar range (booking grid). Still no patient data:
-- no patient_id, no appointment_id, no reason.
create or replace function public.busy_slots_range(
  p_from date,
  p_to   date
)
returns table (
  doctor_id    bigint,
  equipment_id bigint,
  appt_date    date,
  appt_time    time,
  duration_min int
)
language plpgsql stable security definer
set search_path = public
as $$
begin
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'busy_slots_range needs p_from <= p_to';
  end if;
  if p_to - p_from > 92 then
    raise exception 'busy_slots_range range is limited to 92 days';
  end if;

  return query
  select a.doctor_id, a.equipment_id, a.appt_date, a.appt_time, a.duration_min
  from public.appointments a
  where a.appt_date between p_from and p_to
    and a.status <> 'cancelled'
  order by a.appt_date, a.appt_time;
end;
$$;

comment on function public.busy_slots_range(date, date) is
  'Non-cancelled busy intervals in a date range (max 92 days). No patient data.';

-- Visitor-page counters. Aggregate only, safe for anon.
create or replace function public.public_stats()
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'patients',      (select count(*) from public.patients),
    'studies',       (select count(*) from public.studies),
    'final_reports', (select count(*) from public.reports where status = 'final')
  );
$$;

comment on function public.public_stats() is
  'Aggregate public counters: patients, studies, final reports.';

-- Patient self-registration. The caller must already have a Supabase Auth
-- account; email and identity come from auth.users, never from parameters,
-- and the role is fixed to 'patient'. Atomic: users + patients rows are
-- created together or not at all. Idempotent for an already-registered
-- patient (safe retry after a network failure). If an unlinked seeded
-- patient row exists for a CONFIRMED auth email, it is linked instead of
-- duplicated.
create or replace function public.register_patient(
  p_username          text,
  p_full_name         text,
  p_date_of_birth     date default null,
  p_gender            text default null,
  p_phone             text default null,
  p_blood_type        text default null,
  p_address           text default null,
  p_allergies         text default null,
  p_emergency_contact text default null
)
returns jsonb
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_auth_id   uuid := auth.uid();
  v_email     text;
  v_confirmed timestamptz;
  v_user      public.users%rowtype;
  v_patient   public.patients%rowtype;
begin
  if v_auth_id is null then
    raise exception 'Authentication required to register'
      using errcode = '42501';
  end if;

  select a.email, a.email_confirmed_at
    into v_email, v_confirmed
  from auth.users a
  where a.id = v_auth_id;

  if v_email is null then
    raise exception 'No Supabase Auth account found for this session'
      using errcode = '42501';
  end if;

  -- Already registered? Return the existing profile (retry-safe), unless
  -- this auth account belongs to a staff/admin user.
  select * into v_user from public.users where auth_id = v_auth_id;
  if found then
    if v_user.role <> 'patient' then
      raise exception 'This account is already registered as %', v_user.role
        using errcode = '42501';
    end if;
    select * into v_patient from public.patients where user_id = v_user.user_id;
    return jsonb_build_object('user', to_jsonb(v_user),
                              'patient', to_jsonb(v_patient));
  end if;

  -- Seeded patient row with this email but not linked yet: link it, but
  -- only when Supabase has confirmed the caller owns the email address.
  select * into v_user
  from public.users
  where lower(email) = lower(v_email)
    and auth_id is null;
  if found then
    if v_user.role <> 'patient' then
      raise exception 'This email belongs to a staff account; ask an admin to link it'
        using errcode = '42501';
    end if;
    if v_confirmed is null then
      raise exception 'Confirm your email address before linking an existing patient record'
        using errcode = '42501';
    end if;
    update public.users set auth_id = v_auth_id
     where user_id = v_user.user_id
     returning * into v_user;
    select * into v_patient from public.patients where user_id = v_user.user_id;
    return jsonb_build_object('user', to_jsonb(v_user),
                              'patient', to_jsonb(v_patient));
  end if;

  if nullif(trim(p_username), '') is null then
    raise exception 'Username is required';
  end if;
  if nullif(trim(p_full_name), '') is null then
    raise exception 'Full name is required';
  end if;
  if p_gender is not null and upper(p_gender) not in ('M', 'F') then
    raise exception 'Gender must be M or F';
  end if;
  if p_date_of_birth is not null
     and (p_date_of_birth > current_date or p_date_of_birth < date '1900-01-01') then
    raise exception 'Date of birth is out of range';
  end if;

  insert into public.users (username, email, auth_id, role, is_active)
  values (trim(p_username), lower(v_email), v_auth_id, 'patient', true)
  returning * into v_user;

  insert into public.patients (
    user_id, full_name, date_of_birth, gender, phone,
    blood_type, address, allergies, emergency_contact
  )
  values (
    v_user.user_id, trim(p_full_name), p_date_of_birth,
    upper(nullif(trim(p_gender), '')), nullif(trim(p_phone), ''),
    nullif(trim(p_blood_type), ''), nullif(trim(p_address), ''),
    nullif(trim(p_allergies), ''), nullif(trim(p_emergency_contact), '')
  )
  returning * into v_patient;

  return jsonb_build_object('user', to_jsonb(v_user),
                            'patient', to_jsonb(v_patient));
end;
$$;

comment on function public.register_patient(text, text, date, text, text, text, text, text, text) is
  'Creates the caller''s users+patients rows with role fixed to patient, from their Supabase Auth identity.';

-- Internal: insert image rows from an uploads JSON array. Each element is
-- either a file_path string or an object
-- {file_path|path, file_format|format, data_url}. Not callable directly.
create or replace function public.insert_study_images_internal(
  p_study_id bigint,
  p_uploads  jsonb
)
returns jsonb
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_elem      jsonb;
  v_path      text;
  v_format    text;
  v_data_url  text;
  v_image     public.images%rowtype;
  v_result    jsonb := '[]'::jsonb;
begin
  if p_uploads is null then
    return v_result;
  end if;
  if jsonb_typeof(p_uploads) <> 'array' then
    raise exception 'uploads must be a JSON array';
  end if;
  if jsonb_array_length(p_uploads) > 50 then
    raise exception 'At most 50 images per upload batch';
  end if;

  for v_elem in select value from jsonb_array_elements(p_uploads)
  loop
    if jsonb_typeof(v_elem) = 'string' then
      v_path := v_elem #>> '{}';
      v_format := null;
      v_data_url := null;
    elsif jsonb_typeof(v_elem) = 'object' then
      v_path := coalesce(v_elem ->> 'file_path', v_elem ->> 'path');
      v_format := coalesce(v_elem ->> 'file_format', v_elem ->> 'format');
      v_data_url := v_elem ->> 'data_url';
    else
      raise exception 'Each upload must be a file path string or an object';
    end if;

    if nullif(trim(v_path), '') is null then
      raise exception 'Each upload needs a file_path';
    end if;
    if v_data_url is not null and length(v_data_url) > 15000000 then
      raise exception 'data_url is too large; upload the file to storage instead';
    end if;

    v_format := coalesce(
      nullif(trim(v_format), ''),
      upper(substring(trim(v_path) from '\.([A-Za-z0-9]+)$'))
    );

    insert into public.images (study_id, file_path, file_format, data_url)
    values (p_study_id, trim(v_path), v_format, v_data_url)
    returning * into v_image;

    v_result := v_result || to_jsonb(v_image);
  end loop;

  return v_result;
end;
$$;

revoke all on function public.insert_study_images_internal(bigint, jsonb)
  from public, anon, authenticated;

-- Perform a booked appointment: creates the study (on the booked machine,
-- by the calling technician), its images and a deterministic AI-assist
-- record, then marks the appointment completed. All or nothing.
-- The AI record is an honest placeholder: no diagnostic inference runs
-- here, it only queues the study for doctor review (same spirit as the
-- seed's "DemoAssist v1 (record only)").
create or replace function public.perform_study(
  p_appointment_id bigint,
  p_body_part      text,
  p_uploads        jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_technician_id bigint := public.current_technician_id();
  v_appt          public.appointments%rowtype;
  v_study         public.studies%rowtype;
  v_ai            public.ai_analyses%rowtype;
  v_images        jsonb;
  v_machine_status text;
  v_exam_body_part text;
begin
  if v_technician_id is null then
    raise exception 'Only a technician can perform a study'
      using errcode = '42501';
  end if;

  -- Lock the appointment so two technicians cannot perform it twice.
  select * into v_appt
  from public.appointments
  where appointment_id = p_appointment_id
  for update;

  if not found then
    raise exception 'Appointment % not found', p_appointment_id
      using errcode = 'P0002';  -- no_data_found
  end if;
  if v_appt.status <> 'booked' then
    raise exception 'Appointment % is %, not booked', p_appointment_id, v_appt.status;
  end if;

  select status into v_machine_status
  from public.equipment
  where equipment_id = v_appt.equipment_id;
  if v_machine_status <> 'active' then
    raise exception 'Booked machine is % and cannot be used', v_machine_status;
  end if;

  select body_part into v_exam_body_part
  from public.exam_catalog
  where exam_id = v_appt.exam_id;

  -- equipment_id comes from the appointment itself, so the study always
  -- uses the booked machine (the 0001 trigger double-checks this).
  insert into public.studies (appointment_id, equipment_id, technician_id, body_part, status)
  values (
    v_appt.appointment_id,
    v_appt.equipment_id,
    v_technician_id,
    coalesce(nullif(trim(p_body_part), ''), v_exam_body_part),
    'performed'
  )
  returning * into v_study;

  v_images := public.insert_study_images_internal(
    v_study.study_id, coalesce(p_uploads, '[]'::jsonb));

  insert into public.ai_analyses (
    study_id, classification, priority, key_findings, confidence, model_name
  )
  values (
    v_study.study_id,
    'Awaiting doctor review',
    'normal',
    'Deterministic assist record created when the study was performed; '
      || 'no diagnostic inference was run. Doctor review required.',
    null,
    'RadFlow deterministic assist (record only)'
  )
  returning * into v_ai;

  update public.appointments
     set status = 'completed'
   where appointment_id = v_appt.appointment_id
   returning * into v_appt;

  return jsonb_build_object(
    'study',       to_jsonb(v_study),
    'images',      v_images,
    'ai_analysis', to_jsonb(v_ai),
    'appointment', to_jsonb(v_appt)
  );
end;
$$;

comment on function public.perform_study(bigint, text, jsonb) is
  'Technician-only: study + images + deterministic AI-assist record for a booked appointment, appointment completed, atomically.';

-- Add more images to an existing study (technician or admin).
create or replace function public.add_study_images(
  p_study_id bigint,
  p_uploads  jsonb
)
returns jsonb
language plpgsql volatile security definer
set search_path = public
as $$
begin
  if public.current_technician_id() is null and not public.is_admin() then
    raise exception 'Only a technician or admin can add study images'
      using errcode = '42501';
  end if;
  if not exists (select 1 from public.studies where study_id = p_study_id) then
    raise exception 'Study % not found', p_study_id
      using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'study_id', p_study_id,
    'images', public.insert_study_images_internal(
                p_study_id, coalesce(p_uploads, '[]'::jsonb))
  );
end;
$$;

comment on function public.add_study_images(bigint, jsonb) is
  'Technician/admin: append image rows to an existing study from an uploads JSON array.';

revoke all on function public.busy_slots(bigint, bigint, date) from public, anon;
revoke all on function public.busy_slots_range(date, date)      from public, anon;
revoke all on function public.register_patient(text, text, date, text, text, text, text, text, text)
  from public, anon;
revoke all on function public.perform_study(bigint, text, jsonb) from public, anon;
revoke all on function public.add_study_images(bigint, jsonb)    from public, anon;
revoke all on function public.public_stats()                     from public;

grant execute on function public.busy_slots(bigint, bigint, date) to authenticated;
grant execute on function public.busy_slots_range(date, date)      to authenticated;
grant execute on function public.register_patient(text, text, date, text, text, text, text, text, text)
  to authenticated;
grant execute on function public.perform_study(bigint, text, jsonb) to authenticated;
grant execute on function public.add_study_images(bigint, jsonb)    to authenticated;
grant execute on function public.public_stats()                     to anon, authenticated;

-- ============================================================================
-- 8. equipment_usage VIEW: run with the caller's rights (PostgreSQL 15+)
--    Without this the view would run as its owner and leak full usage
--    counts past RLS. With security_invoker, counts cover only studies the
--    caller may read (full counts for technicians/admin).
-- ============================================================================

do $$
begin
  if current_setting('server_version_num')::int >= 150000 then
    execute 'alter view public.equipment_usage set (security_invoker = true)';
  end if;
end $$;

-- ============================================================================
-- 9. STORAGE: private 'scans' bucket, path studies/{study_id}/{filename}
--    Read: admin, any technician, the assigned doctor, the owning patient.
--    Write/delete: technician or admin, and only under an existing study.
--    The study id is parsed with a strict regex inside CASE, so a malformed
--    path yields NULL instead of a cast error (AND is not guaranteed to
--    short-circuit in Postgres, CASE is).
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('scans', 'scans', false)
on conflict (id) do update set public = false;

create or replace function public.study_id_from_scan_path(p_name text)
returns bigint
language sql immutable
set search_path = public
as $$
  select case
           when p_name ~ '^studies/[0-9]{1,18}/[^/]+$'
            and split_part(p_name, '/', 3) not in ('.', '..')
           then split_part(p_name, '/', 2)::bigint
         end;
$$;

comment on function public.study_id_from_scan_path(text) is
  'Parses studies/{study_id}/{filename} scan paths; NULL for anything else.';

create or replace function public.can_read_study_file(p_name text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.study_id_from_scan_path(p_name) is not null
     and exists (
       select 1
       from public.studies s
       join public.appointments a on a.appointment_id = s.appointment_id
       where s.study_id = public.study_id_from_scan_path(p_name)
         and (public.is_admin()
              or public.current_technician_id() is not null
              or a.doctor_id = public.current_doctor_id()
              or a.patient_id = public.current_patient_id())
     );
$$;

comment on function public.can_read_study_file(text) is
  'True when the caller may read the scan object at this studies/{study_id}/... path.';

create or replace function public.can_write_study_file(p_name text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.study_id_from_scan_path(p_name) is not null
     and (public.is_admin() or public.current_technician_id() is not null)
     and exists (
       select 1 from public.studies s
       where s.study_id = public.study_id_from_scan_path(p_name)
     );
$$;

comment on function public.can_write_study_file(text) is
  'True when the caller (technician/admin) may write scan objects under this existing study.';

revoke all on function public.study_id_from_scan_path(text) from public, anon;
revoke all on function public.can_read_study_file(text)     from public, anon;
revoke all on function public.can_write_study_file(text)    from public, anon;
grant execute on function public.study_id_from_scan_path(text) to authenticated;
grant execute on function public.can_read_study_file(text)     to authenticated;
grant execute on function public.can_write_study_file(text)    to authenticated;

drop policy if exists scans_select on storage.objects;
drop policy if exists scans_insert on storage.objects;
drop policy if exists scans_update on storage.objects;
drop policy if exists scans_delete on storage.objects;

create policy scans_select on storage.objects
  for select to authenticated
  using (bucket_id = 'scans' and public.can_read_study_file(name));

create policy scans_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'scans' and public.can_write_study_file(name));

create policy scans_update on storage.objects
  for update to authenticated
  using (bucket_id = 'scans' and public.can_write_study_file(name))
  with check (bucket_id = 'scans' and public.can_write_study_file(name));

create policy scans_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'scans' and public.can_write_study_file(name));

commit;

-- End of 0003: auth_id link, password column dropped, identity helpers,
-- protected-column trigger, RLS + policies on all 16 tables, grants,
-- busy_slots / busy_slots_range / public_stats / register_patient /
-- perform_study / add_study_images RPCs, security_invoker usage view,
-- private 'scans' bucket policies.
