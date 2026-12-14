// RadFlow — Supabase Auth + RLS integration test (scripts/test-rls.mjs)
//
// Verifies supabase/migrations/0003_supabase_auth_rls.sql (plus the 0004
// auto-assignment, 0005 perform-study guard and 0006 study-status sync /
// final-report lock checks in the full-flow section) against a real
// Supabase project that has the migrations applied and the seeded demo
// users linked to Supabase Auth accounts (see the header of 0003).
// Sections for a migration that is not applied yet print SKIP instead of
// failing (0004: missing RPC probe; 0006: study still 'performed' after
// the final report) — a SKIP means that migration was NOT verified live.
//
// Environment:
//   SUPABASE_URL            (or VITE_SUPABASE_URL)
//   SUPABASE_ANON_KEY       (or VITE_SUPABASE_ANON_KEY)
//   RLS_PATIENT_EMAIL       default hana@patient.demo     (demo only)
//   RLS_PATIENT_PASSWORD    default patient123            (demo only)
//   RLS_PATIENT2_EMAIL      default youssef@patient.demo  (demo only)
//   RLS_PATIENT2_PASSWORD   default patient123            (demo only)
//
// Without SUPABASE_URL / SUPABASE_ANON_KEY it prints SKIP and exits 0, so
// CI without a Supabase project stays green — but it also proves nothing.
// With them set, any failed check exits 1. The concurrency check books a
// real slot with two patient sessions and cancels the winner afterwards.

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.log(
    'SKIP test-rls: SUPABASE_URL / SUPABASE_ANON_KEY not set ' +
      '(or VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). ' +
      'RLS was NOT tested against a live Supabase project.'
  );
  process.exit(0);
}

const patient1 = {
  email: process.env.RLS_PATIENT_EMAIL || 'hana@patient.demo',
  password: process.env.RLS_PATIENT_PASSWORD || 'patient123',
};
const patient2 = {
  email: process.env.RLS_PATIENT2_EMAIL || 'youssef@patient.demo',
  password: process.env.RLS_PATIENT2_PASSWORD || 'patient123',
};

const { createClient } = await import('@supabase/supabase-js');

let passed = 0;
let failed = 0;

function check(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`  PASS ${name}${detail ? ` (${detail})` : ''}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? ` (${detail})` : ''}`);
  }
}

function newClient() {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Calendar-date helpers in UTC so day-of-week matches the stored appt_date
// (doctor_schedules.day_of_week: 0 = Sunday .. 6 = Saturday).
function addDays(date, days) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}
function fmtDate(d) {
  return d.toISOString().slice(0, 10);
}
function toMinutes(hhmmss) {
  const [h, m] = hhmmss.split(':').map(Number);
  return h * 60 + m;
}
function fmtTime(minutes) {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}:00`;
}

async function login(client, who, label) {
  const { data, error } = await client.auth.signInWithPassword(who);
  check(`${label} can sign in (${who.email})`, !error && !!data?.user,
    error ? error.message : '');
  return !error;
}

async function ownPatient(client, label) {
  const { data, error } = await client.from('patients').select('*');
  check(`${label} reads own patient profile`, !error && data?.length === 1,
    error ? error.message : `rows=${data?.length ?? 0}`);
  return data?.[0] ?? null;
}

// ---------------------------------------------------------------- anon ----
console.log('Anonymous visitor:');
const anon = newClient();
{
  const { data, error } = await anon.from('exam_catalog').select('exam_id, exam_name');
  check('anon can read exam_catalog', !error && data.length > 0,
    error ? error.message : `rows=${data?.length ?? 0}`);

  const { data: doctors, error: doctorsError } = await anon
    .from('doctors')
    .select('doctor_id, full_name');
  check('anon can read doctors', !doctorsError && doctors.length > 0,
    doctorsError ? doctorsError.message : `rows=${doctors?.length ?? 0}`);

  const { data: patients, error: patientsError } = await anon
    .from('patients')
    .select('patient_id');
  check('anon cannot read patients (denied or empty)',
    !!patientsError || patients.length === 0,
    patientsError ? patientsError.message : `rows=${patients.length}`);

  const { data: stats, error: statsError } = await anon.rpc('public_stats');
  check('anon public_stats() returns counters',
    !statsError && typeof stats?.patients === 'number',
    statsError ? statsError.message : JSON.stringify(stats));
}

// ------------------------------------------------------------- patient 1 --
console.log(`Patient session (${patient1.email}):`);
const c1 = newClient();
let me1 = null;
if (await login(c1, patient1, 'patient 1')) {
  const { data: me, error: meError } = await c1
    .from('users')
    .select('user_id, username, email, role, is_active')
    .eq('email', patient1.email)
    .maybeSingle();
  check('patient reads own users row', !meError && !!me,
    meError ? meError.message : `role=${me?.role}`);
  me1 = me;

  const profile = await ownPatient(c1, 'patient 1');

  if (profile) {
    const { data: others, error: othersError } = await c1
      .from('patients')
      .select('patient_id')
      .neq('patient_id', profile.patient_id);
    check('patient sees no other patients',
      !othersError && others.length === 0,
      othersError ? othersError.message : `rows=${others?.length ?? 0}`);

    const { data: appts, error: apptsError } = await c1
      .from('appointments')
      .select('appointment_id, patient_id, status');
    check('patient appointments are all their own',
      !apptsError && appts.every((a) => a.patient_id === profile.patient_id),
      apptsError ? apptsError.message : `rows=${appts?.length ?? 0}`);
  }

  // Role escalation must fail (RLS filters the update to zero rows, and the
  // guard trigger would reject it even if a policy allowed the row).
  if (me1) {
    const { data: updated, error: updateError } = await c1
      .from('users')
      .update({ role: 'admin' })
      .eq('user_id', me1.user_id)
      .select('user_id, role');
    const { data: after } = await c1
      .from('users')
      .select('role')
      .eq('user_id', me1.user_id)
      .maybeSingle();
    check('patient cannot change own role',
      (!!updateError || (updated?.length ?? 0) === 0) && after?.role === 'patient',
      updateError ? updateError.message : `role after=${after?.role}`);
  }

  const today = new Date();
  const { data: busy, error: busyError } = await c1.rpc('busy_slots_range', {
    p_from: fmtDate(addDays(today, 0)),
    p_to: fmtDate(addDays(today, 30)),
  });
  check('busy_slots_range returns intervals', !busyError && Array.isArray(busy),
    busyError ? busyError.message : `rows=${busy?.length ?? 0}`);
  check('busy_slots_range exposes no patient data',
    Array.isArray(busy) &&
      busy.every((r) => !('patient_id' in r) && !('appointment_id' in r) && !('reason' in r)),
    busy?.length ? `keys=${Object.keys(busy[0]).join(',')}` : 'no rows in range');
}


// --------------------------------------- migration 0004 checks (skip pre-0004) --
console.log('Auto-assignment + equipment privacy (migration 0004):');
{
  const probe = await c1.rpc('available_booking_slots', {
    p_exam_id: 1, p_date: fmtDate(addDays(new Date(), 7)),
  });
  if (probe.error && /function|schema cache/i.test(probe.error.message)) {
    console.log('  SKIP 0004 not applied yet (available_booking_slots missing)');
  } else {
    check('available_booking_slots returns times', !probe.error && Array.isArray(probe.data),
      probe.error ? probe.error.message : `slots=${probe.data.length}`);
    const direct = await c1.from('appointments').insert({
      patient_id: 1, doctor_id: 1, equipment_id: 1, exam_id: 1,
      appt_date: fmtDate(addDays(new Date(), 7)), appt_time: '11:00:00',
      reason: 'direct bypass attempt', status: 'booked',
    }).select('appointment_id');
    check('patient direct insert blocked (must use auto RPC)',
      !!direct.error || (direct.data?.length ?? 0) === 0,
      direct.error ? direct.error.message : 'inserted!');
    const past = await c1.rpc('book_appointment_auto', {
      p_exam_id: 1, p_date: '2020-01-06', p_time: '11:00:00', p_reason: 'past',
    });
    check('auto booking rejects past date/time (Africa/Cairo)', !!past.error,
      past.error ? past.error.message : 'booked in past!');
    const noReason = await c1.rpc('book_appointment_auto', {
      p_exam_id: 1, p_date: fmtDate(addDays(new Date(), 7)),
      p_time: '11:00:00', p_reason: '  ',
    });
    check('auto booking requires reason', !!noReason.error,
      noReason.error ? noReason.error.message : 'booked without reason!');
    const eq = await c1.from('equipment').select('equipment_id,status');
    check('patient cannot read machine status',
      !!eq.error || (eq.data?.length ?? 0) === 0,
      eq.error ? eq.error.message : `rows=${eq.data.length}`);
    const maint = await c1.from('maintenance').select('maintenance_id');
    check('patient cannot read maintenance',
      !!maint.error || (maint.data?.length ?? 0) === 0,
      maint.error ? maint.error.message : `rows=${maint.data.length}`);
    const anonEq = await anon.from('equipment').select('equipment_id');
    check('anon cannot read equipment at all',
      !!anonEq.error || (anonEq.data?.length ?? 0) === 0,
      anonEq.error ? anonEq.error.message : `rows=${anonEq.data.length}`);
    const pub = await anon.rpc('public_equipment');
    check('public_equipment RPC removed',
      !!pub.error, pub.error ? pub.error.message : 'RPC still exists!');
    const tech = newClient();
    const tok = await login(tech, { email: 'karim@radiology.demo', password: 'tech123' }, 'technician');
    if (tok) {
      const teq = await tech.from('equipment').select('equipment_id,status');
      check('technician can read machine status', !teq.error && teq.data.length > 0,
        teq.error ? teq.error.message : `rows=${teq.data.length}`);
      const tm = await tech.from('maintenance').select('maintenance_id');
      check('technician can read maintenance', !tm.error,
        tm.error ? tm.error.message : `rows=${tm.data.length}`);
      await tech.auth.signOut();
    }
  }
}

// ---------------- full flow: book -> perform -> report -> patient sees it --
// Regression for the 0004 guard bug fixed in 0005: perform_study() marks the
// appointment completed inside a security-definer function; the guard
// trigger must let that pass while direct patient edits stay blocked.
// Also covers migration 0006: finalizing syncs studies.status to
// 'reported' (technicians cannot read reports, so this is their only
// signal) and locks the final report + its image rows + scan files
// against doctor/technician edits, while admin keeps full rights.
// Pre-0006 the study stays 'performed' after finalizing; that probe
// prints SKIP for the 0006 checks instead of failing (same pattern as
// the 0004 section above), so this file stays honest before 0006 is
// applied live and becomes a hard check afterwards.
console.log('Full flow (book -> perform -> final report -> patient):');
{
  let appt = null;
  let studyId = null;
  let reportId = null;
  let imageId = null;
  let storagePath = null;
  let tech = null;
  let doc = null;
  let admin = null;
  let migration0006 = false;
  try {
    // Find a real available slot in the next 21 days for exam 1.
    let booked = null;
    for (let offset = 1; offset <= 21 && !booked; offset += 1) {
      const date = fmtDate(addDays(new Date(), offset));
      const { data: slots, error: slotsError } = await c1.rpc(
        'available_booking_slots', { p_exam_id: 1, p_date: date });
      if (slotsError) throw new Error(`available_booking_slots: ${slotsError.message}`);
      for (const slot of slots ?? []) {
        const time = typeof slot === 'string' ? slot : slot.appt_time ?? slot.slot_time;
        if (!time) continue;
        const rpc = await c1.rpc('book_appointment_auto', {
          p_exam_id: 1, p_date: date, p_time: time,
          p_reason: 'RLS full-flow test (0005/0006)',
        });
        if (!rpc.error) { booked = rpc.data; break; }
      }
    }
    appt = Array.isArray(booked) ? booked[0] : booked;
    check('patient auto-books for full flow', !!appt?.appointment_id,
      appt ? `appointment_id=${appt.appointment_id} doctor_id=${appt.doctor_id}` : 'no slot booked');

    if (appt) {
      // Patient still cannot change the machine directly.
      const hack = await c1.from('appointments')
        .update({ equipment_id: appt.equipment_id + 1000 })
        .eq('appointment_id', appt.appointment_id)
        .select('appointment_id, equipment_id');
      check('patient cannot change machine directly',
        !!hack.error || (hack.data?.length ?? 0) === 0,
        hack.error ? hack.error.message : 'machine changed!');

      tech = newClient();
      if (await login(tech, { email: 'karim@radiology.demo', password: 'tech123' },
          'technician (perform)')) {
        const perf = await tech.rpc('perform_study', {
          p_appointment_id: appt.appointment_id,
          p_body_part: '', p_uploads: [],
        });
        studyId = perf.data?.study?.study_id ?? null;
        check('technician performs study (0005 guard fix)',
          !perf.error && !!studyId &&
            perf.data?.appointment?.status === 'completed',
          perf.error ? perf.error.message
            : `study_id=${studyId} status=${perf.data?.appointment?.status}`);
      }

      if (studyId && tech) {
        const st = await tech.from('studies')
          .select('study_id, status').eq('study_id', studyId).maybeSingle();
        check('new study is performed (awaiting report)',
          !st.error && st.data?.status === 'performed',
          st.error ? st.error.message : `status=${st.data?.status}`);

        // Pre-final uploads must keep working: scan file, then image row.
        storagePath = `studies/${studyId}/rls-0006-pre.txt`;
        const up = await tech.storage.from('scans').upload(
          storagePath, new Blob(['rls 0006 pre-final scan'], { type: 'text/plain' }),
          { contentType: 'text/plain', upsert: false });
        check('technician uploads scan file before final report',
          !up.error, up.error ? up.error.message : storagePath);
        const add = await tech.rpc('add_study_images', {
          p_study_id: studyId,
          p_uploads: [{ file_path: storagePath, file_format: 'TXT' }],
        });
        imageId = add.data?.images?.[0]?.image_id ?? null;
        check('technician adds image row before final report',
          !add.error && !!imageId,
          add.error ? add.error.message : `image_id=${imageId}`);
      }

      if (studyId) {
        // The assigned doctor drafts the report (try demo doctors; only
        // the assigned one passes RLS). Keep that session for the
        // draft-edit / finalize / final-lock checks below.
        for (const email of ['sara@radiology.demo', 'omar@radiology.demo',
                             'laila@radiology.demo']) {
          const candidate = newClient();
          const { error: loginError } = await candidate.auth.signInWithPassword(
            { email, password: 'doctor123' });
          if (loginError) continue;
          const ins = await candidate.from('reports').insert({
            study_id: studyId, doctor_id: appt.doctor_id,
            findings: 'RLS full-flow draft findings.',
            impression: 'RLS full-flow draft impression.', status: 'draft',
          }).select('report_id, status').single();
          if (!ins.error) { reportId = ins.data.report_id; doc = candidate; break; }
          await candidate.auth.signOut();
        }
        check('assigned doctor creates draft report', !!reportId,
          reportId ? `report_id=${reportId}` : 'no doctor could insert');

        if (reportId && doc) {
          const stDraft = await tech.from('studies')
            .select('status').eq('study_id', studyId).maybeSingle();
          check('draft report keeps study performed',
            !stDraft.error && stDraft.data?.status === 'performed',
            stDraft.error ? stDraft.error.message : `status=${stDraft.data?.status}`);

          const edit = await doc.from('reports')
            .update({ findings: 'RLS full-flow test findings.' })
            .eq('report_id', reportId)
            .select('report_id, status');
          check('doctor edits own draft report',
            !edit.error && edit.data?.length === 1 && edit.data[0].status === 'draft',
            edit.error ? edit.error.message : `rows=${edit.data?.length ?? 0}`);

          const fin = await doc.from('reports')
            .update({ status: 'final', impression: 'RLS full-flow test impression.' })
            .eq('report_id', reportId)
            .select('report_id, status');
          check('assigned doctor finalizes report',
            !fin.error && fin.data?.length === 1 && fin.data[0].status === 'final',
            fin.error ? fin.error.message : `rows=${fin.data?.length ?? 0}`);
        }

        const seen = await c1.from('reports')
          .select('report_id, status, impression')
          .eq('study_id', studyId);
        check('patient sees own final report',
          !seen.error && seen.data?.length === 1 &&
            seen.data[0].status === 'final',
          seen.error ? seen.error.message : `rows=${seen.data?.length ?? 0}`);

        // ---- migration 0006 probe + final-lock checks ----
        // Technicians cannot read reports; studies.status is their only
        // signal. 'reported' here proves the 0006 sync trigger is live.
        const stFinal = await tech.from('studies')
          .select('status').eq('study_id', studyId).maybeSingle();
        migration0006 = !stFinal.error && stFinal.data?.status === 'reported';
        if (!migration0006) {
          console.log('  SKIP 0006 not applied yet (study still ' +
            `'${stFinal.data?.status ?? 'unknown'}' after final report); ` +
            'final-status sync + final-lock checks NOT tested live.');
        } else {
          check('0006: final report syncs study to reported (technician view)',
            true, `status=${stFinal.data.status}`);

          const docEdit = await doc.from('reports')
            .update({ findings: 'tampered after final' })
            .eq('report_id', reportId)
            .select('report_id, findings');
          const docAfter = await doc.from('reports')
            .select('findings, status').eq('report_id', reportId).maybeSingle();
          check('0006: doctor cannot edit final report',
            (!!docEdit.error || (docEdit.data?.length ?? 0) === 0) &&
              docAfter.data?.findings === 'RLS full-flow test findings.' &&
              docAfter.data?.status === 'final',
            docEdit.error ? docEdit.error.message
              : `findings after=${docAfter.data?.findings}`);

          const docDel = await doc.from('reports')
            .delete().eq('report_id', reportId).select('report_id');
          const docStill = await doc.from('reports')
            .select('report_id').eq('report_id', reportId);
          check('0006: doctor cannot delete final report',
            (!!docDel.error || (docDel.data?.length ?? 0) === 0) &&
              docStill.data?.length === 1,
            docDel.error ? docDel.error.message : `rows left=${docStill.data?.length ?? 0}`);

          const techAdd = await tech.rpc('add_study_images', {
            p_study_id: studyId,
            p_uploads: [{ file_path: `studies/${studyId}/rls-0006-late.txt`, file_format: 'TXT' }],
          });
          check('0006: technician add_study_images after final blocked',
            !!techAdd.error,
            techAdd.error ? techAdd.error.message : 'image added after final!');

          const techIns = await tech.from('images').insert({
            study_id: studyId, file_path: `studies/${studyId}/rls-0006-late.txt`,
            file_format: 'TXT',
          }).select('image_id');
          check('0006: technician direct image insert after final blocked',
            !!techIns.error || (techIns.data?.length ?? 0) === 0,
            techIns.error ? techIns.error.message : 'image inserted after final!');

          if (imageId) {
            const techUpd = await tech.from('images')
              .update({ file_path: `studies/${studyId}/rls-0006-moved.txt` })
              .eq('image_id', imageId).select('image_id, file_path');
            const techDel = await tech.from('images')
              .delete().eq('image_id', imageId).select('image_id');
            const imgAfter = await tech.from('images')
              .select('image_id, file_path').eq('image_id', imageId).maybeSingle();
            check('0006: technician cannot change/delete image row after final',
              (!!techUpd.error || (techUpd.data?.length ?? 0) === 0) &&
                (!!techDel.error || (techDel.data?.length ?? 0) === 0) &&
                imgAfter.data?.file_path === storagePath,
              `update: ${techUpd.error?.message ?? 'ok'}; ` +
                `delete: ${techDel.error?.message ?? 'ok'}; ` +
                `file_path after=${imgAfter.data?.file_path}`);
          }

          const lateUp = await tech.storage.from('scans').upload(
            `studies/${studyId}/rls-0006-late.txt`,
            new Blob(['late scan'], { type: 'text/plain' }),
            { contentType: 'text/plain', upsert: false });
          check('0006: technician scan upload after final blocked',
            !!lateUp.error,
            lateUp.error ? lateUp.error.message : 'file uploaded after final!');

          const upsert = await tech.storage.from('scans').upload(
            storagePath, new Blob(['overwritten'], { type: 'text/plain' }),
            { contentType: 'text/plain', upsert: true });
          check('0006: technician scan overwrite (upsert) after final blocked',
            !!upsert.error,
            upsert.error ? upsert.error.message : 'file overwritten after final!');

          const techRemove = await tech.storage.from('scans').remove([storagePath]);
          const listed = await tech.storage.from('scans').list(`studies/${studyId}`);
          check('0006: technician cannot delete scan file after final',
            (listed.data ?? []).some((f) => f.name === 'rls-0006-pre.txt'),
            `remove error=${techRemove.error?.message ?? 'none'} ` +
              `removed=${techRemove.data?.length ?? 0} ` +
              `listed=${(listed.data ?? []).map((f) => f.name).join(',')}`);

          // Admin keeps full rights over the final report (file delete
          // is asserted in cleanup below).
          admin = newClient();
          const { error: adminLoginError } = await admin.auth.signInWithPassword(
            { email: 'admin@radiology.demo', password: 'admin123' });
          if (adminLoginError) {
            check('0006: admin can edit final report', false, adminLoginError.message);
            admin = null;
          } else {
            const adminEdit = await admin.from('reports')
              .update({ findings: 'RLS full-flow test findings. (admin correction)' })
              .eq('report_id', reportId)
              .select('report_id, findings');
            check('0006: admin can edit final report',
              !adminEdit.error && adminEdit.data?.length === 1,
              adminEdit.error ? adminEdit.error.message : 'admin edit blocked!');
          }
        }
      }
    }
  } catch (err) {
    check('full flow completes without exception', false, err.message);
  } finally {
    // Cleanup as admin: scan file -> report -> ai -> images -> study ->
    // appointment. Admin storage delete after final is itself a 0006
    // check (admin keeps rights); pre-0006 it is plain cleanup.
    if (appt) {
      if (!admin) {
        admin = newClient();
        const { error: adminError } = await admin.auth.signInWithPassword(
          { email: 'admin@radiology.demo', password: 'admin123' });
        if (adminError) {
          check('cleanup: full-flow test data removed', false, adminError.message);
          admin = null;
        }
      }
      if (admin) {
        if (storagePath) {
          const removed = await admin.storage.from('scans').remove([storagePath]);
          const listed = await admin.storage.from('scans').list(`studies/${studyId}`);
          check(migration0006
              ? '0006: admin can delete scan file after final (cleanup)'
              : 'cleanup: full-flow scan file removed',
            !removed.error &&
              !(listed.data ?? []).some((f) => f.name === 'rls-0006-pre.txt'),
            removed.error ? removed.error.message
              : `listed=${(listed.data ?? []).map((f) => f.name).join(',')}`);
        }
        if (reportId) await admin.from('reports').delete().eq('report_id', reportId);
        if (studyId) {
          await admin.from('ai_analyses').delete().eq('study_id', studyId);
          await admin.from('images').delete().eq('study_id', studyId);
          await admin.from('studies').delete().eq('study_id', studyId);
        }
        const del = await admin.from('appointments').delete()
          .eq('appointment_id', appt.appointment_id)
          .select('appointment_id');
        check('cleanup: full-flow test data removed',
          !del.error && (del.data?.length ?? 0) === 1,
          del.error ? del.error.message : `appointment_id=${appt.appointment_id}`);
      }
    }
    await Promise.allSettled([
      tech?.auth.signOut(), doc?.auth.signOut(), admin?.auth.signOut(),
    ].filter(Boolean));
  }
}

// ------------------------------------------- concurrent overlapping booking --
console.log('Concurrent overlapping bookings (two patient sessions):');
const c2 = newClient();
try {
  const ok1 = !!me1;
  const ok2 = await login(c2, patient2, 'patient 2');
  const profile1 = ok1 ? await ownPatient(c1, 'patient 1 (booking)') : null;
  const profile2 = ok2 ? await ownPatient(c2, 'patient 2') : null;

  if (!profile1 || !profile2) {
    check('both patient profiles available for booking race', false,
      'login/profile failed above');
  } else {
    // Pick a real future slot with capacity exactly 1 (one free doctor
    // whose shift covers the exam AND one free compatible machine), so
    // two simultaneous auto-bookings cannot both be assigned. Equipment
    // and maintenance are staff-only after 0004, so read them as the
    // technician; schedules/exams/busy intervals as the patient.
    const tech = newClient();
    await login(tech, { email: 'karim@radiology.demo', password: 'tech123' },
      'technician (slot search)');
    const [{ data: schedules }, { data: exams }, { data: machines },
           { data: maintenance }] = await Promise.all([
      c1.from('doctor_schedules').select('*'),
      c1.from('exam_catalog').select('*'),
      tech.from('equipment').select('*').eq('status', 'active'),
      tech.from('maintenance').select('*'),
    ]);
    await tech.auth.signOut();
    const today = new Date();
    const { data: busy } = await c1.rpc('busy_slots_range', {
      p_from: fmtDate(addDays(today, 1)),
      p_to: fmtDate(addDays(today, 60)),
    });
    const clash = (dateStr, start, duration, key, id) => (busy ?? []).some(
      (b) => b.appt_date === dateStr && b[key] === id &&
        start < toMinutes(b.appt_time) + b.duration_min &&
        toMinutes(b.appt_time) < start + duration);

    let slot = null;
    for (let offset = 1; offset <= 60 && !slot; offset += 1) {
      const date = addDays(today, offset);
      const dateStr = fmtDate(date);
      const dow = date.getUTCDay();
      for (const exam of exams ?? []) {
        if (slot) break;
        const duration = exam.duration_min ?? 30;
        for (let start = 0; start + duration <= 24 * 60 && !slot; start += 15) {
          const freeDoctors = (schedules ?? []).filter((schedule) =>
            schedule.day_of_week === dow &&
            start >= toMinutes(schedule.start_time) &&
            start + duration <= toMinutes(schedule.end_time) &&
            !clash(dateStr, start, duration, 'doctor_id', schedule.doctor_id));
          const freeMachines = (machines ?? []).filter((machine) =>
            machine.modality_type === exam.modality_type &&
            !(maintenance ?? []).some((m) =>
              m.equipment_id === machine.equipment_id &&
              (m.status === 'in_progress' ||
                (m.status === 'scheduled' && m.maintenance_date === dateStr))) &&
            !clash(dateStr, start, duration, 'equipment_id', machine.equipment_id));
          if (freeDoctors.length === 1 && freeMachines.length === 1) {
            slot = {
              doctor_id: freeDoctors[0].doctor_id,
              equipment_id: freeMachines[0].equipment_id,
              exam_id: exam.exam_id,
              appt_date: dateStr,
              appt_time: fmtTime(start),
            };
          }
        }
      }
    }

    check('found a free future slot from schedules/exams/equipment', !!slot,
      slot ? JSON.stringify(slot) : 'no slot in next 60 days');

    if (slot) {
      const attempt = async (client, patientId) => {
        const rpc = await client.rpc('book_appointment_auto', {
          p_exam_id: slot.exam_id, p_date: slot.appt_date,
          p_time: slot.appt_time, p_reason: 'RLS concurrency test',
        });
        if (!rpc.error) return { data: rpc.data, error: null };
        if (/function|schema cache/i.test(rpc.error.message)) {
          return client.from('appointments').insert({
            ...slot, patient_id: patientId,
            reason: 'RLS concurrency test', status: 'booked',
          }).select('appointment_id, patient_id, status').single();
        }
        return { data: null, error: rpc.error };
      };

      const [r1, r2] = await Promise.all([
        attempt(c1, profile1.patient_id),
        attempt(c2, profile2.patient_id),
      ]);
      const winners = [r1, r2].filter((r) => !r.error && r.data);
      const losers = [r1, r2].filter((r) => r.error);
      check('exactly one overlapping booking succeeds',
        winners.length === 1 && losers.length === 1,
        `successes=${winners.length} errors=${losers.length}` +
          (losers[0] ? ` loser: ${losers[0].error.message}` : ''));

      // Cleanup: cancel the winner so the slot is free again.
      if (winners.length === 1) {
        const winner = winners[0].data;
        const winnerClient =
          winner.patient_id === profile1.patient_id ? c1 : c2;
        const { data: cancelled, error: cancelError } = await winnerClient
          .from('appointments')
          .update({ status: 'cancelled' })
          .eq('appointment_id', winner.appointment_id)
          .select('appointment_id, status')
          .single();
        check('cleanup: winning booking cancelled',
          !cancelError && cancelled?.status === 'cancelled',
          cancelError ? cancelError.message : `appointment_id=${winner.appointment_id}`);
      }
    }
  }
} finally {
  await Promise.allSettled([c1.auth.signOut(), c2.auth.signOut()]);
}

console.log(`\ntest-rls: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
