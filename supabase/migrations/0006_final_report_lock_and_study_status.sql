-- RadFlow migration 0006 — study status sync + final-report lock
-- Apply AFTER 0001 + 0002 + 0003 + 0004 + 0005 in the Supabase SQL Editor.
-- Idempotent: safe to re-run. No new tables or columns.
--
-- Bugs fixed:
--   2. studies.status stayed 'performed' after a final report. The doctor
--      UI also tried to update studies, but studies_update RLS is
--      admin-only, so that write silently matched zero rows; technicians
--      (who cannot read reports) kept seeing the study as awaiting a
--      report. A security-definer trigger on reports now owns the sync:
--      final report -> studies.status = 'reported' (the only other value
--      the studies check constraint allows), draft / no report ->
--      'performed'. Existing rows are backfilled once (idempotently).
--   3. The final-report lock was UI-only (core.js updateReport /
--      addStudyImages). Direct API calls could still edit a final report
--      and add/change/delete its image rows and scan files. Guard
--      triggers on reports + images and the storage write policy now
--      enforce it in the database.
--
-- Caller rule for the lock (deliberately NOT current_user):
--   add_study_images() / perform_study() are security-definer, so inside
--   them current_user is the function owner even when a technician called
--   them — a current_user check would wave technicians through. Instead:
--     * auth.uid() is null  -> service_role / SQL Editor / migration:
--       allowed (anon has no DML grants on reports/images and no storage
--       write policy, so this cannot be reached anonymously);
--     * public.is_admin()   -> admin: allowed;
--     * anyone else signed in (doctor, technician, patient): a final
--       report and its images/files are locked.
--   Creating a draft, editing a draft, and finalizing (draft -> final or
--   inserting directly as final) stay allowed for the assigned doctor
--   under the existing RLS policies; technicians may still perform a
--   study and add images/files before the report is final.

begin;

-- ============================================================================
-- 1. HELPER: does this study have a final report?
--    Security definer because technicians cannot read reports under RLS —
--    an invoker-rights EXISTS in a trigger/policy would see zero rows for
--    them and the lock would never engage. Not granted to anyone: only
--    the definer functions below (owned by postgres) call it, so it does
--    not expose report existence as a new RPC.
-- ============================================================================

create or replace function public.study_has_final_report(p_study_id bigint)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.reports r
    where r.study_id = p_study_id
      and r.status = 'final'
  );
$$;

comment on function public.study_has_final_report(bigint) is
  'True when the study has a final report. Internal: used by the 0006 final-lock guards and storage write policy; not callable by anon/authenticated.';

revoke all on function public.study_has_final_report(bigint)
  from public, anon, authenticated;

-- ============================================================================
-- 2. STUDY STATUS SYNC (bug 2)
--    After any report insert/update/delete, set the study status from the
--    report: final -> 'reported', draft or deleted -> 'performed'.
--    Security definer so the studies update is not filtered by the
--    admin-only studies_update policy when a doctor finalizes.
--    The WHERE ... is distinct guard means an already-correct study is
--    not rewritten (no spurious studies triggers / row churn).
-- ============================================================================

create or replace function public.sync_study_status_from_report()
returns trigger
language plpgsql volatile security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    -- Report gone (admin/service only): study is awaiting a report again,
    -- unless another final report exists (reports.study_id is unique, so
    -- this is just belt-and-braces).
    update public.studies s
       set status = 'performed'
     where s.study_id = old.study_id
       and s.status is distinct from 'performed'
       and not public.study_has_final_report(old.study_id);
    return old;
  end if;

  if tg_op = 'UPDATE' and old.study_id is distinct from new.study_id then
    -- Report moved to another study (admin): the old study loses it.
    update public.studies s
       set status = 'performed'
     where s.study_id = old.study_id
       and s.status is distinct from 'performed'
       and not public.study_has_final_report(old.study_id);
  end if;

  update public.studies s
     set status = case when new.status = 'final' then 'reported'
                       else 'performed' end
   where s.study_id = new.study_id
     and s.status is distinct from
         (case when new.status = 'final' then 'reported'
               else 'performed' end);
  return new;
end;
$$;

comment on function public.sync_study_status_from_report() is
  'Trigger: keeps studies.status in sync with its report (final -> reported, draft/none -> performed).';

revoke all on function public.sync_study_status_from_report()
  from public, anon, authenticated;

drop trigger if exists trg_sync_study_status_from_report on public.reports;
create trigger trg_sync_study_status_from_report
  after insert or update or delete on public.reports
  for each row execute function public.sync_study_status_from_report();

-- Backfill studies whose status disagrees with their report (e.g. final
-- report written before this migration while the doctor's studies update
-- was silently filtered by RLS). Idempotent: a second run matches no rows.
update public.studies s
   set status = case when public.study_has_final_report(s.study_id)
                     then 'reported' else 'performed' end
 where s.status is distinct from
       (case when public.study_has_final_report(s.study_id)
             then 'reported' else 'performed' end);

-- ============================================================================
-- 3. FINAL REPORT LOCK (bug 3): reports table
--    Non-admin signed-in callers may not update or delete a report that
--    is already final. Insert is untouched: creating a draft and
--    finalizing (including inserting directly as final) remain governed
--    by the existing reports_insert / reports_update RLS policies.
-- ============================================================================

create or replace function public.guard_final_report_lock()
returns trigger
language plpgsql volatile security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if old.status = 'final' then
    raise exception 'A final report is locked and cannot be edited or deleted.'
      using errcode = '42501';  -- insufficient_privilege
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

comment on function public.guard_final_report_lock() is
  'Trigger: only an admin (or service_role/SQL Editor, auth.uid() null) may update/delete a final report.';

revoke all on function public.guard_final_report_lock()
  from public, anon, authenticated;

drop trigger if exists trg_guard_final_report_lock on public.reports;
create trigger trg_guard_final_report_lock
  before update or delete on public.reports
  for each row execute function public.guard_final_report_lock();

-- ============================================================================
-- 4. FINAL REPORT LOCK (bug 3): image rows
--    Non-admin signed-in callers may not insert, update or delete image
--    rows belonging to a study with a final report. This also covers
--    add_study_images(): it is security definer, but auth.uid() still
--    identifies the calling technician, so the insert it performs is
--    rejected and the whole RPC rolls back. perform_study() inserts
--    images for a brand-new study (no report yet), so it is unaffected.
--    UPDATE checks both sides so an image cannot be moved into or out
--    of a final-reported study.
-- ============================================================================

create or replace function public.guard_final_study_images_lock()
returns trigger
language plpgsql volatile security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  -- Serialize against a concurrent finalize: the sync trigger updates
  -- (locks) the studies row, so locking it here first means the final
  -- check below either runs strictly before that finalize commits
  -- (image lands pre-final) or waits and then sees the final report.
  perform 1
     from public.studies s
    where s.study_id in (case when tg_op in ('UPDATE', 'DELETE')
                              then old.study_id end,
                         case when tg_op in ('INSERT', 'UPDATE')
                              then new.study_id end)
    order by s.study_id
      for update;
  if (tg_op in ('UPDATE', 'DELETE')
        and public.study_has_final_report(old.study_id))
     or (tg_op in ('INSERT', 'UPDATE')
        and public.study_has_final_report(new.study_id)) then
    raise exception 'The report for this study is final, so its image set is locked.'
      using errcode = '42501';  -- insufficient_privilege
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

comment on function public.guard_final_study_images_lock() is
  'Trigger: only an admin (or service_role/SQL Editor, auth.uid() null) may add/change/delete image rows of a study with a final report.';

revoke all on function public.guard_final_study_images_lock()
  from public, anon, authenticated;

drop trigger if exists trg_guard_final_study_images_lock on public.images;
create trigger trg_guard_final_study_images_lock
  before insert or update or delete on public.images
  for each row execute function public.guard_final_study_images_lock();

-- ============================================================================
-- 5. FINAL REPORT LOCK (bug 3): scan files in the private 'scans' bucket
--    Storage writes are governed by the scans_insert/update/delete
--    policies from 0003, which all delegate to can_write_study_file().
--    Tighten that definer helper: technicians may write only while the
--    study has no final report; admins keep full write access;
--    service_role bypasses storage RLS as before. The policies are
--    dropped/recreated with their exact 0003 definitions so the lock is
--    wired even if the live policies drifted. (No trigger on
--    storage.objects: that table is owned by the storage service and
--    policies are the supported enforcement point.)
-- ============================================================================

create or replace function public.can_write_study_file(p_name text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.study_id_from_scan_path(p_name) is not null
     and (public.is_admin()
          or (public.current_technician_id() is not null
              and not public.study_has_final_report(
                    public.study_id_from_scan_path(p_name))))
     and exists (
       select 1 from public.studies s
       where s.study_id = public.study_id_from_scan_path(p_name)
     );
$$;

comment on function public.can_write_study_file(text) is
  'True when the caller may write scan objects under this existing study: admin always; technician only before the study''s report is final (0006).';

revoke all on function public.can_write_study_file(text) from public, anon;
grant execute on function public.can_write_study_file(text) to authenticated;

drop policy if exists scans_insert on storage.objects;
drop policy if exists scans_update on storage.objects;
drop policy if exists scans_delete on storage.objects;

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

-- End of 0006: reports trigger syncs studies.status (final -> reported,
-- draft/none -> performed) with an idempotent backfill; final reports,
-- their image rows and their scan files are locked against non-admin
-- signed-in callers (doctor/technician), while draft creation/editing,
-- finalizing, pre-final technician uploads, admin and
-- service_role/SQL Editor access keep working.
