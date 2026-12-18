// ============================================================================
// Technician dashboard — SBES150 RadFlow (Phase 2)
// ----------------------------------------------------------------------------
// The radiographer's workspace: the waiting worklist (booked appointments with
// no study yet), performing a study with multiple image uploads (creating the
// study 1:1 with its appointment plus its AI-assist record), own completed
// studies with extra image uploads, the equipment fleet and maintenance
// records (read-only here — maintenance writes are admin-only under RLS, so
// no add/start/done controls are offered to technicians), and an
// all-studies browser.
// All mutations go through core.js inside ctx.update(...) so the demo DB rules
// are always enforced; results are checked and flashed to the user.
// ============================================================================
import { useEffect, useMemo, useState } from 'react'
import {
  MODALITIES, today, usageCount, aiOfStudy, imagesOfStudy,
  patientOfAppointment, examOf,
} from '../lib/core'
import {
  Card, Field, inputCls, btnCls, btnGhost, btnRow, btnRowGhost, Empty, Badge, StatCard, DashNav, Avatar,
  WelcomeBanner,
  Table, fmtDate, nameOf, PriorityBadge, StatusBadge, Modal, ApptTable,
  isDisplayableImage, tabSlug,
} from '../components/ui'
import {
  NotificationBell, ViewShell, ShortcutTile, CirclesViz, HealthCard,
  ActivityRail, UpcomingList, QuickAction, Capped, type NotifItem,
} from '../components/dashboard'
import { supabase } from '../lib/supabase'

type Ctx = {
  db: any
  update: (fn: (draft: any) => any) => any
  flash: (msg: string, kind?: 'success' | 'error') => void
  go: (view: string) => void
  dashTab?: string | null
  setDashTab?: (slug: string) => void
  user: any
  profile: any
  reload?: () => Promise<void>
}

/** One queued upload before it is stored as an images row. */
type Upload = { file_path: string; file_format: string; data_url: string; file: File }

/** Read picked files into upload records (image previews via FileReader). */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024 // private Supabase Storage bucket limit for this demo
function readFiles(files: FileList | null): Promise<Upload[]> {
  if (!files?.length) return Promise.resolve([])
  const list = Array.from(files)
  if (list.length > 8) return Promise.reject(new Error('Please upload at most 8 files at a time (upload limit).'))
  const isDicom = (f: File) => /\.dcm$/i.test(f.name)
  const badType = list.find(f => !f.type.startsWith('image/') && !isDicom(f))
  if (badType) return Promise.reject(new Error(`"${badType.name}" is not an image or DICOM (.dcm) file.`))
  // DICOM files are registered by name only (no bytes stored), so the 2 MB
  // cap applies to inline images, not to DICOM registrations.
  const tooBig = list.find(f => f.size > MAX_UPLOAD_BYTES)
  if (tooBig) return Promise.reject(new Error(`"${tooBig.name}" is larger than 25 MB (upload limit).`))
  const totalInline = list.filter(f => !isDicom(f)).reduce((sum, f) => sum + f.size, 0)
  if (totalInline > 6 * 1024 * 1024) return Promise.reject(new Error('Those images total more than 6 MB — please upload fewer/smaller images (upload limit).'))
  return Promise.all(Array.from(files).map(file => new Promise<Upload>(resolve => {
    const ext = (file.name.split('.').pop() ?? '').toUpperCase()
    const base: Upload = {
      file_path: file.name,
      file_format: ext === 'DCM' ? 'DICOM' : ext || 'IMG',
      data_url: '',
      file,
    }
    // Only raster images get an inline preview; DICOM files stay as chips.
    if (!file.type.startsWith('image/')) { resolve(base); return }
    const reader = new FileReader()
    reader.onload = () => resolve({ ...base, data_url: String(reader.result ?? '') })
    reader.onerror = () => resolve(base)
    reader.readAsDataURL(file)
  })))
}

/** Upload scan files to the private bucket, then register image rows via RPC. */
async function uploadStudyFiles(studyId: number, uploads: Upload[]) {
  if (!supabase || !uploads.length) return []
  const registered: any[] = []
  for (const u of uploads) {
    const safe = u.file_path.replace(/[^A-Za-z0-9._-]/g, '_')
    const path = `studies/${studyId}/${Date.now()}-${safe}`
    const { error } = await supabase.storage.from('scans').upload(path, u.file, { upsert: false })
    if (error) throw new Error(error.message)
    registered.push({ file_path: path, file_format: u.file_format })
  }
  const { data, error } = await supabase.rpc('add_study_images', { p_study_id: studyId, p_uploads: registered })
  if (error) throw new Error(error.message)
  return data?.images ?? registered
}

const apptOfStudy = (db: any, study: any) =>
  db.appointments.find((a: any) => a.appointment_id === study?.appointment_id)

const hasAllergy = (p: any) =>
  !!p?.allergies && !/^none/i.test(String(p.allergies).trim())

/** Contrast-allergy patients need extra care on contrast exams. */
const contrastRisk = (patient: any, exam: any) =>
  !!patient && /contrast/i.test(String(patient.allergies ?? '')) &&
  /contrast/i.test(String(exam?.exam_name ?? ''))

/** Study images: uploaded pictures render inline, DICOM/seed files as chips. */
function Gallery({ db, studyId }: { db: any; studyId: number }) {
  const images = imagesOfStudy(db, studyId)
  if (!images.length)
    return <p className="text-sm text-slate-500">No images attached yet — add some below.</p>
  return (
    <div className="flex flex-wrap gap-3">
      {images.map((img: any) =>
        (isDisplayableImage(img) && (img.signed_url || img.data_url)) ? (
          <figure key={img.image_id} className="w-32">
            <img src={img.data_url || img.signed_url} alt={img.file_path}
              className="h-24 w-32 rounded-xl border border-slate-200 object-cover" />
            <figcaption className="mt-1 truncate text-xs text-slate-500" title={img.file_path}>
              {img.file_path}
            </figcaption>
          </figure>
        ) : (
          <span key={img.image_id}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span className="badge badge-teal rounded-full px-2 py-0.5 font-semibold">
              {img.file_format || 'IMG'}
            </span>
            {img.file_path}
          </span>
        ),
      )}
    </div>
  )
}

/** Preview strip for files queued in the perform-study form. */
function UploadPreviews({ uploads, onRemove }: {
  uploads: Upload[]; onRemove: (index: number) => void
}) {
  if (!uploads.length)
    return <p className="text-sm text-slate-500">No files selected yet.</p>
  return (
    <div className="flex flex-wrap gap-3">
      {uploads.map((u, i) => (
        <div key={`${u.file_path}-${i}`} className="w-32">
          {u.data_url ? (
            <img src={u.data_url} alt={u.file_path}
              className="h-24 w-32 rounded-xl border border-slate-200 object-cover" />
          ) : (
            <div className="flex h-24 w-32 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2 text-center text-xs font-semibold text-slate-600">
              {u.file_format} file
            </div>
          )}
          <p className="mt-1 truncate text-xs text-slate-500" title={u.file_path}>{u.file_path}</p>
          <button type="button" className="text-xs font-medium text-red-600 hover:underline"
            onClick={() => onRemove(i)}>
            Remove file
          </button>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main technician dashboard
// ---------------------------------------------------------------------------
const TABS = ['Home', 'Worklist', 'My Studies', 'Equipment & Maintenance', 'All Studies'] as const

export function TechDash({ ctx, home = false }: { ctx: Ctx; home?: boolean }) {
  const { db, profile } = ctx
  const [tab, setTabState] = useState<(typeof TABS)[number]>(
    () => TABS.find(t => tabSlug(t) === ctx.dashTab) ?? 'Home')
  /* Tab clicks push #/dashboard/<slug>; Back/Forward restore via ctx.dashTab. */
  const setTab = (t: (typeof TABS)[number]) => { setTabState(t); ctx.setDashTab?.(tabSlug(t)) }
  useEffect(() => {
    setTabState(TABS.find(t => tabSlug(t) === ctx.dashTab) ?? 'Home')
  }, [ctx.dashTab])
  const [dateFilter, setDateFilter] = useState('')
  const [modalityFilter, setModalityFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [performApptId, setPerformApptId] = useState<number | null>(null)
  const [bodyPart, setBodyPart] = useState('')
  const [uploads, setUploads] = useState<Upload[]>([])
  const [performError, setPerformError] = useState('')
  const [lastCreated, setLastCreated] = useState<any>(null)
  const [studySearch, setStudySearch] = useState('')
  const [studyStatus, setStudyStatus] = useState('all')

  // Worklist: booked appointments that have no study yet (1:1 appointment:study).
  const worklist = useMemo(
    () => db.appointments
      .filter((a: any) => a.status === 'booked' &&
        !db.studies.some((s: any) => s.appointment_id === a.appointment_id))
      .sort((a: any, b: any) => (a.appt_date + a.appt_time).localeCompare(b.appt_date + b.appt_time)),
    [db],
  )
  const myStudies = useMemo(
    () => db.studies
      .filter((s: any) => s.technician_id === profile?.technician_id)
      .sort((a: any, b: any) => b.study_date.localeCompare(a.study_date)),
    [db, profile],
  )
  const myImageCount = myStudies.reduce(
    (sum: number, s: any) => sum + imagesOfStudy(db, s.study_id).length, 0)
  const activeMachines = db.equipment.filter((e: any) => e.status === 'active').length
  const downMachines = db.equipment.length - activeMachines

  const todayWorklist = worklist.filter((a: any) => a.appt_date === today())
  const awaitingUpload = db.studies.filter((s: any) =>
    s.status === 'performed' && imagesOfStudy(db, s.study_id).length === 0)
  const filteredWorklist = worklist.filter((a: any) => {
    if (dateFilter && a.appt_date !== dateFilter) return false
    const exam = examOf(db, a)
    if (modalityFilter !== 'all' && exam?.modality_type !== modalityFilter) return false
    const q = search.trim().toLowerCase()
    if (q) {
      const patient = patientOfAppointment(db, a)?.full_name ?? ''
      if (!patient.toLowerCase().includes(q) &&
          !(exam?.exam_name ?? '').toLowerCase().includes(q)) return false
    }
    return true
  })

  const performAppt = db.appointments.find((a: any) => a.appointment_id === performApptId)

  const openPerform = (appt: any) => {
    setPerformApptId(appt.appointment_id)
    setBodyPart(examOf(db, appt)?.body_part ?? '')
    setUploads([])
    setPerformError('')
    setLastCreated(null)
  }

  const completeStudy = async () => {
    if (!performAppt) return
    if (!bodyPart.trim()) { setPerformError('Body part is required.'); return }
    if (performAppt.appt_date !== today() &&
        !window.confirm(`This appointment is booked for ${fmtDate(performAppt.appt_date)}, not today. Perform it now anyway (perform it outside its booked day)?`)) return
    if (uploads.length === 0 &&
        !window.confirm('Complete this study with NO images attached? The reporting doctor will have nothing to review. You can add images afterwards from My Studies.')) return
    if (!supabase) { setPerformError('Supabase is not configured.'); return }
    let data: any
    let study: any
    try {
      // Atomic in Postgres: study + AI-assist record + appointment completed.
      const res = await supabase.rpc('perform_study', {
        p_appointment_id: performAppt.appointment_id,
        p_body_part: bodyPart.trim(),
        p_uploads: [],
      })
      if (res.error) throw new Error(res.error.message)
      data = res.data
      study = data?.study ?? data
    } catch (e: any) {
      setPerformError(e?.message ?? 'Could not complete the study.')
      ctx.flash(e?.message ?? 'Could not complete the study.', 'error')
      return
    }
    // The study is saved at this point; an upload failure must not read as
    // "study failed" — images can still be added from the My Studies tab.
    let images: any[] = []
    let uploadError = ''
    try {
      images = await uploadStudyFiles(study.study_id, uploads)
    } catch (e: any) {
      uploadError = e?.message ?? 'Image upload failed.'
    }
    await ctx.reload?.()
    setPerformError('')
    setLastCreated({ study, images, ai: data?.ai ?? data?.ai_analysis, uploadError })
    if (uploadError) {
      ctx.flash(`Study #${study.study_id} saved, but the image upload failed: ${uploadError} You can add the images from My Studies.`, 'error')
    } else {
      ctx.flash(`Study #${study.study_id} completed with ${images.length} image(s).`)
    }
  }

  const addImages = async (study: any, files: FileList | null) => {
    let picked: Upload[]
    try { picked = await readFiles(files) } catch (e: any) { ctx.flash(e.message, 'error'); return }
    if (!picked.length) return
    try {
      const images = await uploadStudyFiles(study.study_id, picked)
      await ctx.reload?.()
      ctx.flash(`${images.length} image(s) added to study #${study.study_id}.`)
    } catch (e: any) { ctx.flash(e?.message ?? 'Could not add images.', 'error') }
  }

  const filteredStudies = db.studies
    .filter((s: any) => {
      if (studyStatus !== 'all' && s.status !== studyStatus) return false
      const q = studySearch.trim().toLowerCase()
      if (!q) return true
      const a = apptOfStudy(db, s)
      const patient = a ? patientOfAppointment(db, a)?.full_name ?? '' : ''
      const exam = a ? examOf(db, a)?.exam_name ?? '' : ''
      return patient.toLowerCase().includes(q) || exam.toLowerCase().includes(q) ||
        s.body_part.toLowerCase().includes(q)
    })
    .sort((a: any, b: any) => b.study_date.localeCompare(a.study_date))

  const maintenance = [...db.maintenance]
    .sort((a: any, b: any) => b.maintenance_date.localeCompare(a.maintenance_date))

  const notifItems: NotifItem[] = [
    ...worklist.slice(0, 10).map((a: any) => ({
      id: `work-${a.appointment_id}`, view: 'Worklist',
      title: a.appt_date === today() ? 'Waiting today' : 'Booked on worklist',
      text: `${patientOfAppointment(db, a)?.full_name ?? 'Patient'} · ${examOf(db, a)?.exam_name ?? ''} on ${fmtDate(a.appt_date)} at ${a.appt_time}.`,
      time: a.appt_date, status: a.status,
    })),
    ...awaitingUpload.slice(0, 6).map((s: any) => ({
      id: `upload-${s.study_id}`, view: 'My Studies',
      title: 'Study awaiting upload',
      text: `Study #${s.study_id} · ${s.body_part} · ${fmtDate(s.study_date)} has no images yet.`,
      time: s.study_date, status: s.status,
    })),
    ...maintenance.filter((m: any) => m.status !== 'done').slice(0, 6).map((m: any) => ({
      id: `maint-${m.maintenance_id}-${m.status}`, view: 'Equipment & Maintenance',
      title: 'Maintenance open',
      text: `${nameOf(db, 'equipment', 'equipment_id', m.equipment_id)} · ${String(m.status).replace(/_/g, ' ')} · ${fmtDate(m.maintenance_date)}`,
      time: m.maintenance_date, status: m.status,
    })),
    ...db.equipment.filter((e: any) => e.status !== 'active').map((e: any) => ({
      id: `equip-${e.equipment_id}-${e.status}`, view: 'Equipment & Maintenance',
      title: 'Machine down',
      text: `${e.name} (${e.modality_type}) is ${e.status} and cannot be booked.`,
      status: e.status,
    })),
  ].sort((x, y) => String(y.time ?? '').localeCompare(String(x.time ?? ''))).slice(0, 20)
  const studySeries = (() => {
    const byDate: Record<string, number> = {}
    for (const s of myStudies) byDate[s.study_date] = (byDate[s.study_date] ?? 0) + 1
    let run = 0
    return Object.keys(byDate).sort().map(d => (run += byDate[d]))
  })()

  if (!profile) {
    return (
      <Card title="Staff profile not found">
        <p className="mb-4 text-sm text-slate-500">This dashboard needs a staff profile row. Ask the admin to check your account, or contact the department admin.</p>
        <button type="button" className={btnCls} onClick={() => ctx.go('login')}>Sign in</button>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Greeting header + headline numbers */}
      <div>
        <WelcomeBanner
          title={<span className="flex items-center gap-4"><Avatar name={profile.full_name} className="h-14 w-14 text-base ring-4 ring-white/25" />{profile.full_name}</span>}
          text={`Radiology technician · ${profile.shift} shift · ${profile.certification} · ${profile.phone}`}
          action={<>
            <NotificationBell items={notifItems} tables={['appointments', 'studies', 'maintenance', 'equipment']}
              channelKey={`technician-${profile.technician_id}`} reload={ctx.reload}
              onNavigate={(v) => setTab(v as (typeof TABS)[number])} />
            <button className="inline-flex min-h-[44px] items-center justify-center gap-2 btn-on-gradient rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift active:scale-[.97]" onClick={() => ctx.go('chat')}>Assistant chat</button>
            <button className="inline-flex min-h-[44px] items-center justify-center gap-2 btn-on-gradient rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift active:scale-[.97]" onClick={() => ctx.go('profile')}>Edit profile</button></>} />
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <DashNav dark label="Technician sections" active={tab} onSelect={(k) => setTab(k as (typeof TABS)[number])}
          items={TABS.map(name => ({ key: name, label: name, badge: name === 'Worklist' ? worklist.length : 0 }))} />
        <ViewShell viewKey={tab}>

      {tab === 'Home' && (
        <div className="grid items-start gap-8 min-[1400px]:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-8">
            <div className="stagger grid grid-cols-2 gap-4 sm:gap-6 xl:grid-cols-4">
              <StatCard label="Waiting worklist" value={worklist.length} sub="booked, not yet performed" />
              <StatCard label="Studies I performed" value={myStudies.length} sub="all time" />
              <StatCard label="Images I uploaded" value={myImageCount} sub="across my studies" />
              <StatCard label="Machines active / down" value={`${activeMachines} / ${downMachines}`}
                sub={downMachines ? 'down machines cannot be booked' : 'whole fleet available'} />
            </div>
            <div className="stagger grid gap-8 lg:grid-cols-2">
              <CirclesViz title="Shift at a glance" subtitle="Waiting, performed and fleet"
                items={[
                  { label: 'Waiting worklist', value: worklist.length },
                  { label: 'Studies performed', value: myStudies.length, sub: 'by you' },
                  { label: 'Machines active', value: activeMachines, sub: `${downMachines} down` },
                ]} />
              <HealthCard title="Fleet availability"
                pct={db.equipment.length ? (activeMachines / db.equipment.length) * 100 : 100}
                label={`${activeMachines} of ${db.equipment.length} machines ready to be booked`}
                series={studySeries.length > 1 ? studySeries : [0, myStudies.length]}
                onClick={() => setTab('Equipment & Maintenance')} />
            </div>
            <div className="stagger grid gap-6 sm:grid-cols-2">
              <ShortcutTile title="Worklist" summary={`${todayWorklist.length} booked today · ${worklist.length} waiting`} count={worklist.length} onClick={() => setTab('Worklist')} />
              <ShortcutTile title="My Studies" summary={`${myStudies.length} performed · ${awaitingUpload.length} awaiting upload`} count={awaitingUpload.length} onClick={() => setTab('My Studies')} />
              <ShortcutTile title="Equipment & Maintenance" summary={`${activeMachines} active · ${downMachines} down · maintenance records`} onClick={() => setTab('Equipment & Maintenance')} />
              <ShortcutTile title="All Studies" summary="Search every study in the department" onClick={() => setTab('All Studies')} />
              <ShortcutTile title="Assistant chat" summary="Ask about exams and preparation" onClick={() => ctx.go('chat')} />
              <ShortcutTile title="Edit profile" summary="Your details and account information" onClick={() => ctx.go('profile')} />
            </div>
          </div>
          <div className="stagger space-y-8">
            <ActivityRail title="Machine status" subtitle="Admin and technician only"
              emptyText="No machines registered yet."
              actionLabel="Equipment" onAction={() => setTab('Equipment & Maintenance')}
              items={db.equipment.slice(0, 6).map((e: any) => ({
                id: `m-${e.equipment_id}`, title: e.name, sub: e.modality_type, status: e.status,
                onClick: () => setTab('Equipment & Maintenance'),
              }))} />
            <UpcomingList title="Today's worklist" subtitle="Booked today, not yet performed"
              emptyText="Today's waiting appointments will appear here."
              actionLabel="Open worklist" onAction={() => setTab('Worklist')}
              items={todayWorklist.slice(0, 4).map((a: any) => ({
                id: `t-${a.appointment_id}`,
                dateLabel: fmtDate(a.appt_date).replace(/^\w+, /, ''),
                title: patientOfAppointment(db, a)?.full_name ?? 'Patient',
                sub: `${a.appt_time} · ${examOf(db, a)?.exam_name ?? ''} · ${nameOf(db, 'equipment', 'equipment_id', a.equipment_id)}`,
                status: a.status, onClick: () => setTab('Worklist'),
              }))} />
            <QuickAction title="Department team" summary="Radiologists reporting your studies"
              people={db.doctors.map((d: any) => d.full_name)}
              buttonLabel="Open worklist" onClick={() => setTab('Worklist')} />
          </div>
        </div>
      )}

      {/* ------------------------------- Worklist ------------------------------ */}
      {tab === 'Worklist' && (
        <Card title="Waiting worklist"
          subtitle="Booked appointments with no study yet, soonest first. Perform a study to send it to the doctors' reporting queue.">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Field label="Date">
              <input type="date" className={inputCls} value={dateFilter}
                onChange={e => setDateFilter(e.target.value)} />
            </Field>
            <Field label="Modality">
              <select className={inputCls} value={modalityFilter}
                onChange={e => setModalityFilter(e.target.value)}>
                <option value="all">All modalities</option>
                {MODALITIES.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Search">
              <input className={inputCls} value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Patient or exam…" aria-label="Search worklist" />
            </Field>
            {(dateFilter || modalityFilter !== 'all' || search) && (
              <button className={btnGhost}
                onClick={() => { setDateFilter(''); setModalityFilter('all'); setSearch('') }}>
                Reset filters
              </button>
            )}
          </div>
          {filteredWorklist.length === 0 ? (
            <Empty title="Worklist is clear"
              text={worklist.length
                ? 'No waiting appointments match these filters.'
                : 'Every booked appointment already has a performed study.'} />
          ) : (
            <div className="space-y-3">
              {filteredWorklist.map((a: any) => {
                const patient = patientOfAppointment(db, a)
                const exam = examOf(db, a)
                return (
                  <div key={a.appointment_id}
                    className="rounded-2xl border border-slate-200 p-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#0f2a5c]">{patient?.full_name ?? 'Patient'}</span>
                      <Badge tone="teal">{exam?.modality_type ?? '—'}</Badge>
                      <span className="font-medium">{exam?.exam_name ?? 'Exam'}</span>
                      <span className="text-slate-500">
                        {fmtDate(a.appt_date)} {a.appt_time}
                      </span>
                      <button className={`${btnRow} ml-auto`} onClick={() => openPerform(a)}>
                        Perform study
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <label className="text-slate-600">Machine
                        <select className={`${inputCls} ml-2 w-auto`} value={a.equipment_id}
                          aria-label="Change machine before study"
                          onChange={async (e) => {
                            const { error } = await supabase!.rpc('change_appointment_machine', {
                              p_appointment_id: a.appointment_id,
                              p_equipment_id: Number(e.target.value),
                            })
                            if (error) { ctx.flash(error.message, 'error'); return }
                            await ctx.reload?.(); ctx.flash('Machine changed.')
                          }}>
                          {db.equipment.filter((e: any) => e.modality_type === exam?.modality_type).map((e: any) => (
                            <option key={e.equipment_id} value={e.equipment_id} disabled={e.status !== 'active'}>
                              {e.name} · {e.status}
                            </option>))}
                        </select>
                      </label>
                    </div>
                    <p className="mt-2 text-slate-600">
                      Doctor: {nameOf(db, 'doctors', 'doctor_id', a.doctor_id)} ·
                      Reason: {a.reason || '—'}
                      {exam?.preparation && <> · Preparation: {exam.preparation}</>}
                    </p>
                    {patient && hasAllergy(patient) && (
                      <p className={`mt-2 rounded-xl border px-3 py-2 ${
                        contrastRisk(patient, exam)
                          ? 'border-red-200 bg-red-50 font-medium text-red-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                        Allergy warning: {patient.allergies}
                        {contrastRisk(patient, exam) &&
                          ' — this is a contrast exam. Confirm with the doctor before injecting contrast.'}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      )}

      {/* ------------------------------ My studies ----------------------------- */}
      {tab === 'My Studies' && (
        <div className="space-y-4">
          {myStudies.length === 0 ? (
            <Card title="My completed studies">
              <Empty title="No studies yet"
                text="Studies you perform from the worklist will appear here."
                action={<button className={btnCls} onClick={() => setTab('Worklist')}>Open worklist</button>} />
            </Card>
          ) : <Capped>{myStudies.map((s: any) => {
            const a = apptOfStudy(db, s)
            const patient = a ? patientOfAppointment(db, a) : undefined
            const ai = aiOfStudy(db, s.study_id)
            // Report state comes from studies.status: technicians cannot rely
            // on reading the reports table, so it is not consulted here.
            const reported = s.status === 'reported'
            return (
              <Card key={s.study_id}
                title={`${patient?.full_name ?? 'Patient'} — ${a ? examOf(db, a)?.exam_name : 'Study'}`}
                subtitle={`Study #${s.study_id} · ${s.body_part} · ${fmtDate(s.study_date)} · ${nameOf(db, 'equipment', 'equipment_id', s.equipment_id)}`}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={s.status} />
                    {ai && <PriorityBadge priority={ai.priority} />}
                    <Badge tone={reported ? 'green' : 'amber'}>
                      {reported ? 'reported' : 'awaiting report'}
                    </Badge>
                  </div>
                }>
                <div className="space-y-3">
                  <Gallery db={db} studyId={s.study_id} />
                  {reported
                    ? <p className="text-xs italic text-slate-400">Report is final — the image set is locked.</p>
                    : <label className={`${btnRowGhost} inline-flex cursor-pointer`}>
                    Add more images
                    <input type="file" multiple accept="image/*,.dcm" className="hidden"
                      onChange={e => { addImages(s, e.target.files); e.target.value = '' }} />
                  </label>}
                </div>
              </Card>
            )
          })}</Capped>}
        </div>
      )}

      {/* ------------------------ Equipment & maintenance ---------------------- */}
      {tab === 'Equipment & Maintenance' && (
        <div className="space-y-6">
          <Card title="Equipment fleet"
            subtitle="Usage count is the derived number of studies performed on each machine">
            <Table
              head={['Machine', 'Modality', 'Room', 'Manufacturer / model', 'Status', 'Studies (usage)']}
              rows={db.equipment.map((e: any) => [
                e.name, e.modality_type, e.room_no,
                `${e.manufacturer} ${e.model}`.trim(),
                <StatusBadge key="st" status={e.status} />,
                usageCount(db, e.equipment_id),
              ])}
            />
          </Card>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Maintenance is managed by the admin"
              subtitle="Read-only for technicians">
              <p className="text-sm text-slate-600">
                Adding maintenance records and starting or finishing work are
                admin-only. Ask the department admin to log or update
                maintenance — in-progress work blocks new bookings on that
                machine. The current records are shown here for reference.
              </p>
            </Card>
            <Card title="Maintenance records" subtitle="Newest first · read-only">
              {maintenance.length === 0 ? (
                <Empty title="No maintenance records" text="The admin has not logged any maintenance yet." />
              ) : (
                <div className="space-y-3">
                  {maintenance.map((m: any) => (
                    <div key={m.maintenance_id} className="rounded-2xl border border-slate-200 p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#0f2a5c]">
                          {nameOf(db, 'equipment', 'equipment_id', m.equipment_id)}
                        </span>
                        <Badge tone="navy">{m.type}</Badge>
                        <StatusBadge status={m.status} />
                      </div>
                      <p className="mt-1 text-slate-600">{m.description}</p>
                      <p className="mt-1 text-slate-500">
                        {fmtDate(m.maintenance_date)}
                        {m.next_due_date && <> · next due {fmtDate(m.next_due_date)}</>}
                        {m.cost > 0 && <> · cost {Number(m.cost).toLocaleString()} EGP</>}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* ------------------------------ All studies ---------------------------- */}
      {tab === 'All Studies' && (
        <Card title="All studies in the department" subtitle="Search by patient, exam or body part">
          <div className="mb-4 flex flex-wrap gap-3">
            <input className={`${inputCls} max-w-xs`} value={studySearch}
              onChange={e => setStudySearch(e.target.value)}
              placeholder="Search studies…" aria-label="Search studies" />
            <select className={`${inputCls} max-w-[200px]`} value={studyStatus}
              onChange={e => setStudyStatus(e.target.value)} aria-label="Filter by study status">
              <option value="all">All statuses</option>
              <option value="performed">Performed (awaiting report)</option>
              <option value="reported">Reported</option>
            </select>
          </div>
          {filteredStudies.length === 0 ? (
            <Empty title="No studies match" text="Try another search or status filter." />
          ) : (
            <Table
              head={['Study', 'Patient', 'Exam', 'Body part', 'Date', 'Technician', 'Status', 'AI priority', 'Report']}
              rows={filteredStudies.map((s: any) => {
                const a = apptOfStudy(db, s)
                const ai = aiOfStudy(db, s.study_id)
                return [
                  `#${s.study_id}`,
                  <span key="p" className="whitespace-nowrap font-medium text-slate-800">{a ? patientOfAppointment(db, a)?.full_name ?? '—' : '—'}</span>,
                  a ? examOf(db, a)?.exam_name ?? '—' : '—',
                  s.body_part,
                  <span key="d" className="whitespace-nowrap">{fmtDate(s.study_date)}</span>,
                  <span key="t" className="whitespace-nowrap">{nameOf(db, 'technicians', 'technician_id', s.technician_id)}</span>,
                  <StatusBadge key="st" status={s.status} />,
                  ai ? <PriorityBadge key="ai" priority={ai.priority} /> : '—',
                  s.status === 'reported' ? 'reported' : 'awaiting',
                ]
              })}
            />
          )}
        </Card>
      )}

      {/* --------------------------- Perform study modal ----------------------- */}
      {performAppt && (
        <Modal
          title={lastCreated
            ? `Study #${lastCreated.study.study_id} completed`
            : `Perform study — ${patientOfAppointment(db, performAppt)?.full_name ?? 'Patient'}`}
          onClose={() => { setPerformApptId(null); setLastCreated(null) }}>
          {lastCreated ? (
            <div className="space-y-3 text-sm text-slate-700">
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900">
                Study completed on {fmtDate(lastCreated.study.study_date)} with{' '}
                {lastCreated.images.length} image(s) attached. The appointment is now
                completed and the study is in the doctors' reporting queue.
              </p>
              {lastCreated.uploadError && (
                <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                  The study was saved, but the image upload failed: {lastCreated.uploadError}{' '}
                  You can add the images from My Studies.
                </p>
              )}
              <div className="rounded-2xl border border-teal-100 bg-teal-50/60 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-teal-700">
                    AI assist record created
                  </span>
                  <PriorityBadge priority={lastCreated.ai.priority} />
                  <span className="font-semibold text-[#0f2a5c]">{lastCreated.ai.classification}</span>
                </div>
                <p className="mt-2">{lastCreated.ai.key_findings}</p>
                <p className="mt-1 text-slate-500">
                  {lastCreated.ai.confidence != null && Number.isFinite(Number(lastCreated.ai.confidence))
                    ? <>Confidence {Math.round(Number(lastCreated.ai.confidence) * 100)}% · </>
                    : null}
                  {lastCreated.ai.model_name}
                </p>
                <p className="mt-2 text-xs italic text-slate-500">
                  Assist only — never a diagnosis. The reporting doctor decides.
                </p>
              </div>
              <div className="flex gap-2">
                <button className={btnCls}
                  onClick={() => { setPerformApptId(null); setLastCreated(null); setTab('My Studies') }}>
                  View my studies
                </button>
                <button className={btnGhost}
                  onClick={() => { setPerformApptId(null); setLastCreated(null) }}>
                  Back to worklist
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                {examOf(db, performAppt)?.exam_name} ·{' '}
                {nameOf(db, 'equipment', 'equipment_id', performAppt.equipment_id)} ·{' '}
                {fmtDate(performAppt.appt_date)} {performAppt.appt_time} · doctor{' '}
                {nameOf(db, 'doctors', 'doctor_id', performAppt.doctor_id)} · reason:{' '}
                {performAppt.reason || '—'}
              </p>
              {(() => {
                const patient = patientOfAppointment(db, performAppt)
                const exam = examOf(db, performAppt)
                return patient && hasAllergy(patient) ? (
                  <p className={`rounded-xl border px-3 py-2 text-sm ${
                    contrastRisk(patient, exam)
                      ? 'border-red-200 bg-red-50 font-medium text-red-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                    Allergy warning: {patient.allergies}
                    {contrastRisk(patient, exam) &&
                      ' — contrast exam: confirm with the doctor before injecting.'}
                  </p>
                ) : null
              })()}
              <Field label="Body part" hint="Prefilled from the exam catalog">
                <input className={inputCls} value={bodyPart}
                  onChange={e => setBodyPart(e.target.value)} />
              </Field>
              <Field label="Study images"
                hint="Select multiple image or DICOM (.dcm) files — previews appear below">
                <input type="file" multiple accept="image/*,.dcm" className={inputCls}
                  onChange={async e => {
                    let picked: Upload[]
                    try { picked = await readFiles(e.target.files) } catch (err: any) { ctx.flash(err.message, 'error'); return }
                    setUploads(prev => [...prev, ...picked])
                    e.target.value = ''
                  }} />
              </Field>
              <UploadPreviews uploads={uploads}
                onRemove={i => setUploads(prev => prev.filter((_, j) => j !== i))} />
              {uploads.length === 0 && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  No images selected. You can still complete the study, but you will be
                  asked to confirm — the doctor needs images to write the report.
                </p>
              )}
              {performError && <p className="text-sm font-medium text-red-600">{performError}</p>}
              <div className="flex flex-wrap gap-2">
                <button className={btnCls} onClick={completeStudy}>
                  Complete study{uploads.length ? ` with ${uploads.length} image(s)` : ''}
                </button>
                <button className={btnGhost} onClick={() => setPerformApptId(null)}>Cancel</button>
              </div>
            </div>
          )}
        </Modal>
      )}
        </ViewShell>
      </div>
    </div>
  )
}
