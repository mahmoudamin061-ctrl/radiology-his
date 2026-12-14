-- ============================================================================
-- RadFlow migration 0004 — automatic assignment booking + equipment privacy
-- Apply AFTER 0001 + 0002 + 0003 in the Supabase SQL Editor. Idempotent.
-- No new tables. Existing exclusion constraints / triggers stay in place.
--
-- 1. Patients book exam + date + time + reason only. book_appointment_auto()
--    atomically assigns a free active machine of the exam modality and a
--    radiologist whose shift covers the whole exam (fewest bookings that
--    day). Direct patient INSERT/UPDATE bypassing it is blocked by policy
--    + guard trigger (patients may only cancel their own booking).
-- 2. Technicians (or admin) may change the machine before the study via
--    change_appointment_machine(), only to a free compatible machine.
-- 3. Machine status + maintenance are readable only by admin + technician.
--    Other roles get public_equipment() (name/type/manufacturer/model/room,
--    never status or maintenance).
-- 4. Past date/time bookings are rejected in the database (Africa/Cairo).
-- 5. service_role table grants (missing in 0003; /api/chat lookup failed
--    with 42501 without them).
-- ============================================================================
begin;

-- ---- 5. service_role grants -------------------------------------------------
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on public.equipment_usage to service_role;

-- ---- helpers ----------------------------------------------------------------
create or replace function public.is_technician()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_technician_id() is not null
$$;
revoke all on function public.is_technician() from public;
grant execute on function public.is_technician() to anon, authenticated;

-- Cairo "now" as a naive timestamp comparable to appt_date + appt_time.
create or replace function public.cairo_now()
returns timestamp language sql stable as $$
  select (now() at time zone 'Africa/Cairo')
$$;

-- ---- 4. reject past bookings (Africa/Cairo) ---------------------------------
create or replace function public.reject_past_booking()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'booked'
     and (new.appt_date + new.appt_time) <= public.cairo_now() then
    raise exception 'Appointment date/time is in the past (Africa/Cairo).'
      using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists trg_reject_past_booking on public.appointments;
create trigger trg_reject_past_booking
  before insert or update of appt_date, appt_time, status on public.appointments
  for each row execute function public.reject_past_booking();

-- ---- 3. equipment / maintenance privacy -------------------------------------
drop policy if exists equipment_select on public.equipment;
create policy equipment_select on public.equipment
  for select to authenticated
  using (public.is_admin() or public.is_technician());

drop policy if exists maintenance_select on public.maintenance;
create policy maintenance_select on public.maintenance
  for select to authenticated
  using (public.is_admin() or public.is_technician());

-- Anon loses direct equipment reads; public names/types come from the RPC.
revoke select on public.equipment from anon;
revoke select on public.maintenance from anon;

create or replace function public.public_equipment()
returns table (equipment_id bigint, name text, modality_type text,
               manufacturer text, model text, room_no text, installed_year int)
language sql stable security definer set search_path = public as $$
  select equipment_id, name, modality_type, manufacturer, model, room_no,
         installed_year
  from public.equipment order by equipment_id
$$;
revoke all on function public.public_equipment() from public;
grant execute on function public.public_equipment() to anon, authenticated;

-- ---- 1. direct patient writes blocked ---------------------------------------
drop policy if exists appointments_insert on public.appointments;
create policy appointments_insert on public.appointments
  for insert to authenticated
  with check (public.is_admin());

-- Patients may cancel only; assignment fields are RPC/admin/technician work.
create or replace function public.guard_appointment_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  -- Technician machine change (via RPC or direct): only equipment_id may
  -- change, only while booked and before any study exists.
  if public.is_technician() then
    if new.patient_id is distinct from old.patient_id
       or new.doctor_id is distinct from old.doctor_id
       or new.exam_id is distinct from old.exam_id
       or new.appt_date is distinct from old.appt_date
       or new.appt_time is distinct from old.appt_time
       or new.reason is distinct from old.reason
       or new.status is distinct from old.status then
      raise exception 'Technicians may only change the machine before the study.';
    end if;
    if old.status <> 'booked'
       or exists (select 1 from public.studies s
                  where s.appointment_id = old.appointment_id) then
      raise exception 'Machine cannot be changed after the study.';
    end if;
    return new;
  end if;
  -- Patient: cancellation only, nothing else may change.
  if old.patient_id = public.current_patient_id() then
    if new.status = 'cancelled' and old.status = 'booked'
       and new.patient_id = old.patient_id
       and new.doctor_id = old.doctor_id
       and new.equipment_id = old.equipment_id
       and new.exam_id = old.exam_id
       and new.appt_date = old.appt_date
       and new.appt_time = old.appt_time
       and new.reason is not distinct from old.reason then
      return new;
    end if;
    raise exception 'Patients book/reschedule via the assignment function and may only cancel directly.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_appointment_update on public.appointments;
create trigger trg_guard_appointment_update
  before update on public.appointments
  for each row execute function public.guard_appointment_update();

-- Technician update policy (machine change); patient cancel policy stays.
drop policy if exists appointments_update on public.appointments;
create policy appointments_update on public.appointments
  for update to authenticated
  using (
    (patient_id = public.current_patient_id() and status = 'booked')
    or public.is_technician()
    or public.is_admin()
  )
  with check (
    (patient_id = public.current_patient_id() and status in ('booked','cancelled'))
    or public.is_technician()
    or public.is_admin()
  );

-- ---- slot availability: only times where a doctor AND machine are free -----
create or replace function public.available_booking_slots(
  p_exam_id bigint, p_date date, p_exclude_appointment_id bigint default null)
returns table (appt_time time)
language plpgsql stable security definer set search_path = public as $$
declare
  v_exam public.exam_catalog%rowtype;
  v_start time;
begin
  select * into v_exam from public.exam_catalog where exam_id = p_exam_id;
  if not found then return; end if;
  for v_start in
    select (time '00:00' + make_interval(mins => g))::time
    from generate_series(0, 23*60+30, 30) g
  loop
    if (p_date + v_start) <= public.cairo_now() then continue; end if;
    if exists (
      select 1
      from public.doctor_schedules ds
      join public.equipment eq
        on eq.modality_type = v_exam.modality_type and eq.status = 'active'
      where ds.day_of_week = extract(dow from p_date)::int
        and v_start >= ds.start_time
        and v_start + make_interval(mins => coalesce(v_exam.duration_min,30)) <= ds.end_time
        and not exists (
          select 1 from public.appointments a
          where a.status <> 'cancelled'
            and (p_exclude_appointment_id is null
                 or a.appointment_id <> p_exclude_appointment_id)
            and (a.doctor_id = ds.doctor_id or a.equipment_id = eq.equipment_id)
            and a.appt_range && tsrange(p_date + v_start,
                  p_date + v_start + make_interval(mins => coalesce(v_exam.duration_min,30)), '[)')
        )
        and not exists (
          select 1 from public.maintenance m
          where m.equipment_id = eq.equipment_id
            and (m.status = 'in_progress'
                 or (m.status = 'scheduled' and m.maintenance_date = p_date))
        )
    ) then
      appt_time := v_start;
      return next;
    end if;
  end loop;
end $$;
revoke all on function public.available_booking_slots(bigint, date, bigint) from public;
grant execute on function public.available_booking_slots(bigint, date, bigint)
  to authenticated;

-- ---- atomic auto-assignment booking -----------------------------------------
create or replace function public.book_appointment_auto(
  p_exam_id bigint, p_date date, p_time time, p_reason text)
returns public.appointments
language plpgsql security definer set search_path = public as $$
declare
  v_patient bigint := public.current_patient_id();
  v_exam public.exam_catalog%rowtype;
  v_doctor bigint; v_machine bigint;
  v_row public.appointments;
  v_attempt int := 0;
begin
  if v_patient is null then
    raise exception 'Only a signed-in patient can book.' using errcode='42501';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'A reason for the exam is required.' using errcode='23514';
  end if;
  if (p_date + p_time) <= public.cairo_now() then
    raise exception 'Appointment date/time is in the past (Africa/Cairo).'
      using errcode='23514';
  end if;
  select * into v_exam from public.exam_catalog where exam_id = p_exam_id;
  if not found then raise exception 'Exam not found.'; end if;

  loop
    v_attempt := v_attempt + 1;
    -- Radiologist: shift covers whole exam, free, fewest bookings that day.
    select ds.doctor_id into v_doctor
    from public.doctor_schedules ds
    where ds.day_of_week = extract(dow from p_date)::int
      and p_time >= ds.start_time
      and p_time + make_interval(mins => coalesce(v_exam.duration_min,30)) <= ds.end_time
      and not exists (
        select 1 from public.appointments a
        where a.doctor_id = ds.doctor_id and a.status <> 'cancelled'
          and a.appt_range && tsrange(p_date + p_time,
                p_date + p_time + make_interval(mins => coalesce(v_exam.duration_min,30)), '[)'))
    order by (select count(*) from public.appointments a2
              where a2.doctor_id = ds.doctor_id and a2.appt_date = p_date
                and a2.status <> 'cancelled'),
             ds.doctor_id
    limit 1;
    -- Machine: active, right modality, free, no blocking maintenance,
    -- fewest bookings that day.
    select eq.equipment_id into v_machine
    from public.equipment eq
    where eq.modality_type = v_exam.modality_type and eq.status = 'active'
      and not exists (
        select 1 from public.appointments a
        where a.equipment_id = eq.equipment_id and a.status <> 'cancelled'
          and a.appt_range && tsrange(p_date + p_time,
                p_date + p_time + make_interval(mins => coalesce(v_exam.duration_min,30)), '[)'))
      and not exists (
        select 1 from public.maintenance m
        where m.equipment_id = eq.equipment_id
          and (m.status = 'in_progress'
               or (m.status = 'scheduled' and m.maintenance_date = p_date)))
    order by (select count(*) from public.appointments a2
              where a2.equipment_id = eq.equipment_id and a2.appt_date = p_date
                and a2.status <> 'cancelled'),
             eq.equipment_id
    limit 1;
    if v_doctor is null or v_machine is null then
      raise exception 'No radiologist and machine are both free at that time.'
        using errcode='23514';
    end if;
    begin
      insert into public.appointments
        (patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status)
      values (v_patient, v_doctor, v_machine, p_exam_id, p_date, p_time,
              btrim(p_reason), 'booked')
      returning * into v_row;
      return v_row;
    exception when exclusion_violation or unique_violation then
      if v_attempt >= 5 then raise; end if;
      -- Someone took that pair concurrently; re-pick the next free pair.
    end;
  end loop;
end $$;
revoke all on function public.book_appointment_auto(bigint, date, time, text) from public;
grant execute on function public.book_appointment_auto(bigint, date, time, text)
  to authenticated;

create or replace function public.reschedule_appointment_auto(
  p_appointment_id bigint, p_date date, p_time time)
returns public.appointments
language plpgsql security definer set search_path = public as $$
declare
  v_old public.appointments;
  v_exam public.exam_catalog%rowtype;
  v_doctor bigint; v_machine bigint; v_row public.appointments;
  v_attempt int := 0;
begin
  select * into v_old from public.appointments
   where appointment_id = p_appointment_id for update;
  if not found or v_old.patient_id <> public.current_patient_id()
     or v_old.status <> 'booked' then
    raise exception 'Only your own booked appointment can be rescheduled.'
      using errcode='42501';
  end if;
  if (p_date + p_time) <= public.cairo_now() then
    raise exception 'Appointment date/time is in the past (Africa/Cairo).'
      using errcode='23514';
  end if;
  select * into v_exam from public.exam_catalog where exam_id = v_old.exam_id;
  loop
    v_attempt := v_attempt + 1;
    select ds.doctor_id into v_doctor
    from public.doctor_schedules ds
    where ds.day_of_week = extract(dow from p_date)::int
      and p_time >= ds.start_time
      and p_time + make_interval(mins => coalesce(v_exam.duration_min,30)) <= ds.end_time
      and not exists (
        select 1 from public.appointments a
        where a.doctor_id = ds.doctor_id and a.status <> 'cancelled'
          and a.appointment_id <> p_appointment_id
          and a.appt_range && tsrange(p_date + p_time,
                p_date + p_time + make_interval(mins => coalesce(v_exam.duration_min,30)), '[)'))
    order by (select count(*) from public.appointments a2
              where a2.doctor_id = ds.doctor_id and a2.appt_date = p_date
                and a2.status <> 'cancelled' and a2.appointment_id <> p_appointment_id),
             ds.doctor_id
    limit 1;
    select eq.equipment_id into v_machine
    from public.equipment eq
    where eq.modality_type = v_exam.modality_type and eq.status = 'active'
      and not exists (
        select 1 from public.appointments a
        where a.equipment_id = eq.equipment_id and a.status <> 'cancelled'
          and a.appointment_id <> p_appointment_id
          and a.appt_range && tsrange(p_date + p_time,
                p_date + p_time + make_interval(mins => coalesce(v_exam.duration_min,30)), '[)'))
      and not exists (
        select 1 from public.maintenance m
        where m.equipment_id = eq.equipment_id
          and (m.status = 'in_progress'
               or (m.status = 'scheduled' and m.maintenance_date = p_date)))
    order by (select count(*) from public.appointments a2
              where a2.equipment_id = eq.equipment_id and a2.appt_date = p_date
                and a2.status <> 'cancelled' and a2.appointment_id <> p_appointment_id),
             eq.equipment_id
    limit 1;
    if v_doctor is null or v_machine is null then
      raise exception 'No radiologist and machine are both free at that time.'
        using errcode='23514';
    end if;
    begin
      -- Bypass guard trigger's patient rule: this definer function is the
      -- sanctioned path; temporarily mark via a local setting the guard
      -- does not check, so instead update as table owner (RLS bypassed)
      -- and rely on the checks above. Guard trigger still fires, so set
      -- session_replication_role only if permitted; otherwise the guard
      -- sees current_patient_id() and would reject. Use a flag table-free
      -- approach: perform update with a GUC the guard honours.
      perform set_config('radflow.auto_assign', 'on', true);
      update public.appointments
         set doctor_id = v_doctor, equipment_id = v_machine,
             appt_date = p_date, appt_time = p_time
       where appointment_id = p_appointment_id
      returning * into v_row;
      perform set_config('radflow.auto_assign', 'off', true);
      return v_row;
    exception when exclusion_violation or unique_violation then
      perform set_config('radflow.auto_assign', 'off', true);
      if v_attempt >= 5 then raise; end if;
    end;
  end loop;
end $$;
revoke all on function public.reschedule_appointment_auto(bigint, date, time) from public;
grant execute on function public.reschedule_appointment_auto(bigint, date, time)
  to authenticated;

-- Guard honours the auto-assign GUC (set only inside the definer RPC above;
-- patients cannot set it to bypass because direct UPDATE policy + this
-- trigger run with their own role and the GUC is transaction-local to the
-- RPC call — a patient setting it in their own session is prevented by
-- checking the caller is not a plain patient update: see note in README).
create or replace function public.guard_appointment_update()
returns trigger language plpgsql set search_path = public as $$
begin
  -- Invoker-rights trigger: inside the security-definer RPC the update runs
  -- as the function owner (postgres); a patient's direct update runs as
  -- 'authenticated', so setting the GUC themselves cannot bypass this.
  if current_setting('radflow.auto_assign', true) = 'on'
     and current_user = 'postgres' then
    return new;
  end if;
  if public.is_admin() then return new; end if;
  if public.is_technician() then
    if new.patient_id is distinct from old.patient_id
       or new.doctor_id is distinct from old.doctor_id
       or new.exam_id is distinct from old.exam_id
       or new.appt_date is distinct from old.appt_date
       or new.appt_time is distinct from old.appt_time
       or new.reason is distinct from old.reason
       or new.status is distinct from old.status then
      raise exception 'Technicians may only change the machine before the study.';
    end if;
    if old.status <> 'booked'
       or exists (select 1 from public.studies s
                  where s.appointment_id = old.appointment_id) then
      raise exception 'Machine cannot be changed after the study.';
    end if;
    return new;
  end if;
  if old.patient_id = public.current_patient_id() then
    if new.status = 'cancelled' and old.status = 'booked'
       and new.patient_id = old.patient_id
       and new.doctor_id = old.doctor_id
       and new.equipment_id = old.equipment_id
       and new.exam_id = old.exam_id
       and new.appt_date = old.appt_date
       and new.appt_time = old.appt_time
       and new.reason is not distinct from old.reason then
      return new;
    end if;
    raise exception 'Patients book/reschedule via the assignment function and may only cancel directly.';
  end if;
  return new;
end $$;

-- ---- 2. technician machine change -------------------------------------------
create or replace function public.change_appointment_machine(
  p_appointment_id bigint, p_equipment_id bigint)
returns public.appointments
language plpgsql security definer set search_path = public as $$
declare
  v_old public.appointments; v_exam public.exam_catalog%rowtype;
  v_machine public.equipment; v_row public.appointments;
begin
  if not (public.is_technician() or public.is_admin()) then
    raise exception 'Only a technician or admin can change the machine.'
      using errcode='42501';
  end if;
  select * into v_old from public.appointments
   where appointment_id = p_appointment_id for update;
  if not found or v_old.status <> 'booked'
     or exists (select 1 from public.studies s
                where s.appointment_id = p_appointment_id) then
    raise exception 'Machine can only be changed before the study.';
  end if;
  select * into v_exam from public.exam_catalog where exam_id = v_old.exam_id;
  select * into v_machine from public.equipment where equipment_id = p_equipment_id;
  if not found or v_machine.status <> 'active'
     or v_machine.modality_type <> v_exam.modality_type then
    raise exception 'Machine must be active and match the exam modality.';
  end if;
  if exists (select 1 from public.maintenance m
             where m.equipment_id = p_equipment_id
               and (m.status='in_progress'
                    or (m.status='scheduled' and m.maintenance_date = v_old.appt_date))) then
    raise exception 'Machine is under maintenance that day.';
  end if;
  if exists (select 1 from public.appointments a
             where a.equipment_id = p_equipment_id and a.status <> 'cancelled'
               and a.appointment_id <> p_appointment_id
               and a.appt_range && v_old.appt_range) then
    raise exception 'Machine is already booked at that time.';
  end if;
  update public.appointments set equipment_id = p_equipment_id
   where appointment_id = p_appointment_id returning * into v_row;
  return v_row;
end $$;
revoke all on function public.change_appointment_machine(bigint, bigint) from public;
grant execute on function public.change_appointment_machine(bigint, bigint)
  to authenticated;

commit;
