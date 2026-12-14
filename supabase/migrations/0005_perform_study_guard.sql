-- RadFlow migration 0005 — fix perform_study() blocked by guard trigger
--
-- Bug (found in external review after 0004): perform_study() is a
-- security-definer function that marks the appointment 'completed', but
-- guard_appointment_update() from 0004 only let definer updates pass when
-- the radflow.auto_assign GUC was on. perform_study does not set that GUC,
-- so the technician branch rejected the status change with
-- "Technicians may only change the machine before the study." and no study
-- could be recorded.
--
-- Fix: updates running as the function owner (current_user = 'postgres',
-- i.e. inside a trusted security-definer function such as perform_study,
-- book/reschedule auto-assignment, or change_appointment_machine) pass.
-- Direct updates by authenticated users still run as 'authenticated' and
-- keep the exact 0004 rules: admin unrestricted, technician machine-only
-- before the study, patient cancel-only.
--
-- Idempotent: safe to run even if this fix was already applied by hand in
-- the SQL Editor. Apply after 0001 + 0002 + 0003 + 0004.

begin;

create or replace function public.guard_appointment_update()
returns trigger language plpgsql set search_path = public as $$
begin
  -- updates made inside trusted security-definer functions
  if current_user = 'postgres' then return new; end if;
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

drop trigger if exists trg_guard_appointment_update on public.appointments;
create trigger trg_guard_appointment_update
  before update on public.appointments
  for each row execute function public.guard_appointment_update();

commit;
