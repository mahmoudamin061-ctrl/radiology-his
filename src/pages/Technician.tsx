// ============================================================================
// Technician dashboard — SBES150 RadFlow (Phase 2)
// ----------------------------------------------------------------------------
// The radiographer's workspace: the waiting worklist (booked appointments with
// no study yet), performing a study with multiple image uploads (creating the
// study 1:1 with its appointment plus its AI-assist record), own completed
// studies with extra image uploads, the equipment fleet with maintenance
// logging (in-progress maintenance blocks booking), and an all-studies browser.
// All mutations go through core.js inside ctx.update(...) so the demo DB rules
// are always enforced; results are checked and flashed to the user.
// ============================================================================
import { useMemo, useState } from 'react'
import {
  MODALITIES, today, usageCount, aiOfStudy, reportOfStudy, imagesOfStudy,
  patientOfAppointment, examOf,
  addMaintenance, setMaintenanceStatus,
} from '../lib/core'
import {
  Card, Field, inputCls, btnCls, btnGhost, Empty, Badge, StatCard,
  Table, fmtDate, nameOf, PriorityBadge, StatusBadge, Modal, ApptTable,
} from '../components/ui'
import { supabase } from '../lib/supabase'

type Ctx = {
  db: any
  update: (fn: (draft: any) => any) => any
  flash: (msg: string, kind?: 'success' | 'error') => void
  go: (view: string) => void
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
        (img.signed_url || img.data_url) ? (
          <figure key={img.image_id} className="w-32">
            <img src={img.signed_url || img.data_url} alt={img.file_path}
              className="h-24 w-32 rounded-lg border border-slate-200 object-cover" />
            <figcaption className="mt-1 truncate text-xs text-slate-500" title={img.file_path}>
              {img.file_path}
            </figcaption>
          </figure>
        ) : (
          <span key={img.image_id}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span className="rounded bg-[#0e1f38] px-1.5 py-0.5 font-semibold text-white">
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
              className="h-24 w-32 rounded-lg border border-slate-200 object-cover" />
          ) : (
            <div className="flex h-24 w-32 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2 text-center text-xs font-semibold text-slate-600">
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

/** Maintenance status pill + the next-step action buttons for a record. */
function MaintenanceActions({ ctx, row }: { ctx: Ctx; row: any }) {
  const set = (status: string, label: string) => {
    const res = ctx.update((draft: any) => setMaintenanceStatus(draft, row.maintenance_id, status))
    if (!res?.ok) ctx.flash(res?.error ?? 'Could not update maintenance.', 'error')
    else ctx.flash(`Maintenance #${row.maintenance_id} ${label}.`)
  }
  return (
    <span className="flex flex-wrap gap-1">
      {row.status === 'scheduled' && (
        <button className={btnGhost} onClick={() => set('in_progress', 'started — machine now blocks booking')}>
          Start work
        </button>
      )}
      {row.status === 'in_progress' && (
        <button className={btnCls} onClick={() => set('done', 'finished — machine is active again')}>
          Mark done
        </button>
      )}
      {row.status === 'done' && <span className="text-sm text-slate-400">closed</span>}
    </span>
  )
}

/** Add-maintenance form, shared by the equipment section. */
function MaintenanceForm({ ctx }: { ctx: Ctx }) {
  const { db } = ctx
  const [equipmentId, setEquipmentId] = useState(String(db.equipment[0]?.equipment_id ?? ''))
  const [type, setType] = useState('Preventive')
  const [date, setDate] = useState(today())
  const [nextDue, setNextDue] = useState('')
  const [cost, setCost] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState('scheduled')
  const [error, setError] = useState('')

  const submit = () => {
    if (!equipmentId) { setError('Choose a machine.'); return }
    if (!description.trim()) { setError('Describe the maintenance work.'); return }
    if (cost && Number(cost) < 0) { setError('Cost cannot be negative.'); return }
    const res = ctx.update((draft: any) => addMaintenance(draft, {
      equipment_id: Number(equipmentId), type, maintenance_date: date || today(),
      next_due_date: nextDue, cost: Number(cost) || 0,
      description: description.trim(), status,
    }))
    if (!res?.ok) {
      setError(res?.error ?? 'Could not add the maintenance record.')
      ctx.flash(res?.error ?? 'Could not add the maintenance record.', 'error')
      return
    }
    setError('')
    setDescription('')
    setCost('')
    ctx.flash(status === 'in_progress'
      ? 'Maintenance logged and started — the machine is now blocked for booking.'
      : 'Maintenance record added.')
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Machine">
          <select className={inputCls} value={equipmentId} onChange={e => setEquipmentId(e.target.value)}>
            {db.equipment.map((e: any) => (
              <option key={e.equipment_id} value={e.equipment_id}>
                {e.name} ({e.modality_type}, {e.room_no})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Type">
          <select className={inputCls} value={type} onChange={e => setType(e.target.value)}>
            <option>Preventive</option>
            <option>Corrective</option>
            <option>Calibration</option>
            <option>Safety check</option>
          </select>
        </Field>
        <Field label="Maintenance date">
          <input type="date" className={inputCls} value={date} onChange={e => setDate(e.target.value)} />
        </Field>
        <Field label="Next due date">
          <input type="date" className={inputCls} value={nextDue} onChange={e => setNextDue(e.target.value)} />
        </Field>
        <Field label="Cost (EGP)">
          <input type="number" min="0" className={inputCls} value={cost}
            onChange={e => setCost(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Status" hint="In-progress work blocks booking on that machine">
          <select className={inputCls} value={status} onChange={e => setStatus(e.target.value)}>
            <option value="scheduled">Scheduled</option>
            <option value="in_progress">In progress (blocks booking)</option>
            <option value="done">Done</option>
          </select>
        </Field>
      </div>
      <Field label="Description">
        <textarea className={inputCls} rows={2} value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="What work is being done on the machine?" />
      </Field>
      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      <button className={btnCls} onClick={submit}>Add maintenance record</button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main technician dashboard
// ---------------------------------------------------------------------------
const TABS = ['Home', 'Worklist', 'My Studies', 'Equipment & Maintenance', 'All Studies'] as const

export function TechDash({ ctx, home = false }: { ctx: Ctx; home?: boolean }) {
  const { db, profile } = ctx
  const [tab, setTab] = useState<(typeof TABS)[number]>(home ? 'Home' : 'Worklist')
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
    try {
      // Atomic in Postgres: study + AI-assist record + appointment completed.
      const { data, error } = await supabase.rpc('perform_study', {
        p_appointment_id: performAppt.appointment_id,
        p_body_part: bodyPart.trim(),
        p_uploads: [],
      })
      if (error) throw new Error(error.message)
      const study = data?.study ?? data
      const images = await uploadStudyFiles(study.study_id, uploads)
      await ctx.reload?.()
      setPerformError('')
      setLastCreated({ study, images, ai: data?.ai ?? data?.ai_analysis })
      ctx.flash(`Study #${study.study_id} completed with ${images.length} image(s).`)
    } catch (e: any) {
      setPerformError(e?.message ?? 'Could not complete the study.')
      ctx.flash(e?.message ?? 'Could not complete the study.', 'error')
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
      {/* Header + headline numbers */}
      <Card
        title={profile.full_name}
        subtitle={`Radiology technician · ${profile.shift} shift · ${profile.certification} · ${profile.phone}`}
        action={
          <div className="flex gap-2">
            <button className={btnGhost} onClick={() => ctx.go('profile')}>Edit profile</button>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Waiting worklist" value={worklist.length} sub="booked, not yet performed" />
          <StatCard label="Studies I performed" value={myStudies.length} sub="all time" />
          <StatCard label="Images I uploaded" value={myImageCount} sub="across my studies" />
          <StatCard label="Machines active / down" value={`${activeMachines} / ${downMachines}`}
            sub={downMachines ? 'down machines cannot be booked' : 'whole fleet available'} />
        </div>
      </Card>

      {/* Tab bar */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Technician sections">
        {TABS.map(name => (
          <button key={name} role="tab" aria-selected={tab === name}
            onClick={() => setTab(name)}
            className={tab === name
              ? 'min-h-[44px] rounded-full bg-gradient-to-b from-navy-700 to-navy-900 px-5 py-2.5 text-sm font-bold text-white shadow-card'
              : 'rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:border-teal-500 hover:text-teal-700'}>
            {name}
            {name === 'Worklist' && worklist.length > 0 && (
              <span className="ml-2 rounded-full bg-teal-500 px-2 py-0.5 text-xs font-bold text-white">
                {worklist.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'Home' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Today's worklist" subtitle="Booked today, not yet performed"
            action={<button className={btnCls} onClick={() => setTab('Worklist')}>Open worklist</button>}>
            {todayWorklist.length === 0
              ? <Empty title="Nothing booked today" text="Today's waiting appointments will appear here." />
              : <ApptTable db={db} showMachine appts={todayWorklist} />}
          </Card>
          <Card title="Machine status" subtitle="Admin and technician only"
            action={<button className={btnGhost} onClick={() => setTab('Equipment & Maintenance')}>Equipment & maintenance</button>}>
            <div className="space-y-2 text-sm">
              {db.equipment.map((e: any) => (
                <div key={e.equipment_id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-4 py-2.5">
                  <span className="font-semibold">{e.name}</span>
                  <span className="text-slate-500">{e.modality_type}</span>
                  <StatusBadge status={e.status} />
                </div>))}
            </div>
          </Card>
          <Card title="Studies awaiting upload" subtitle="Performed studies with no images yet"
            action={<button className={btnGhost} onClick={() => setTab('My Studies')}>My studies</button>}>
            {awaitingUpload.length === 0
              ? <Empty title="No studies awaiting upload" text="Every performed study has images." />
              : <ul className="space-y-2 text-sm">{awaitingUpload.slice(0, 5).map((s: any) => (
                  <li key={s.study_id} className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                    Study #{s.study_id} · {s.body_part} · {fmtDate(s.study_date)} · {nameOf(db, 'equipment', 'equipment_id', s.equipment_id)}
                  </li>))}</ul>}
          </Card>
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
                    className="rounded-xl border border-slate-200 p-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#0e1f38]">{patient?.full_name ?? 'Patient'}</span>
                      <Badge tone="teal">{exam?.modality_type ?? '—'}</Badge>
                      <span className="font-medium">{exam?.exam_name ?? 'Exam'}</span>
                      <span className="text-slate-500">
                        {fmtDate(a.appt_date)} {a.appt_time}
                      </span>
                      <button className={`${btnCls} ml-auto`} onClick={() => openPerform(a)}>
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
                      <p className={`mt-2 rounded-lg border px-3 py-2 ${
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
          ) : myStudies.map((s: any) => {
            const a = apptOfStudy(db, s)
            const patient = a ? patientOfAppointment(db, a) : undefined
            const ai = aiOfStudy(db, s.study_id)
            const report = reportOfStudy(db, s.study_id)
            return (
              <Card key={s.study_id}
                title={`${patient?.full_name ?? 'Patient'} — ${a ? examOf(db, a)?.exam_name : 'Study'}`}
                subtitle={`Study #${s.study_id} · ${s.body_part} · ${fmtDate(s.study_date)} · ${nameOf(db, 'equipment', 'equipment_id', s.equipment_id)}`}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={s.status} />
                    {ai && <PriorityBadge priority={ai.priority} />}
                    <Badge tone={report?.status === 'final' ? 'green' : 'amber'}>
                      {report ? `report: ${report.status}` : 'awaiting report'}
                    </Badge>
                  </div>
                }>
                <div className="space-y-3">
                  <Gallery db={db} studyId={s.study_id} />
                  {report?.status === 'final'
                    ? <p className="text-xs italic text-slate-400">Report is final — the image set is locked.</p>
                    : <label className={`${btnGhost} inline-block cursor-pointer`}>
                    Add more images
                    <input type="file" multiple accept="image/*,.dcm" className="hidden"
                      onChange={e => { addImages(s, e.target.files); e.target.value = '' }} />
                  </label>}
                </div>
              </Card>
            )
          })}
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
            <Card title="Log maintenance"
              subtitle="Starting work flips the machine to maintenance and blocks new bookings">
              <MaintenanceForm ctx={ctx} />
            </Card>
            <Card title="Maintenance records" subtitle="Newest first">
              {maintenance.length === 0 ? (
                <Empty title="No maintenance records" text="Log the first record with the form." />
              ) : (
                <div className="space-y-3">
                  {maintenance.map((m: any) => (
                    <div key={m.maintenance_id} className="rounded-xl border border-slate-200 p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#0e1f38]">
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
                      <div className="mt-2"><MaintenanceActions ctx={ctx} row={m} /></div>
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
                const report = reportOfStudy(db, s.study_id)
                return [
                  `#${s.study_id}`,
                  a ? patientOfAppointment(db, a)?.full_name ?? '—' : '—',
                  a ? examOf(db, a)?.exam_name ?? '—' : '—',
                  s.body_part,
                  fmtDate(s.study_date),
                  nameOf(db, 'technicians', 'technician_id', s.technician_id),
                  <StatusBadge key="st" status={s.status} />,
                  ai ? <PriorityBadge key="ai" priority={ai.priority} /> : '—',
                  report ? report.status : 'awaiting',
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
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900">
                Study completed on {fmtDate(lastCreated.study.study_date)} with{' '}
                {lastCreated.images.length} image(s) attached. The appointment is now
                completed and the study is in the doctors' reporting queue.
              </p>
              <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-teal-700">
                    AI assist record created
                  </span>
                  <PriorityBadge priority={lastCreated.ai.priority} />
                  <span className="font-semibold text-[#0e1f38]">{lastCreated.ai.classification}</span>
                </div>
                <p className="mt-2">{lastCreated.ai.key_findings}</p>
                <p className="mt-1 text-slate-500">
                  Confidence {Math.round(lastCreated.ai.confidence * 100)}% · {lastCreated.ai.model_name}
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
                  <p className={`rounded-lg border px-3 py-2 text-sm ${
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
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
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
    </div>
  )
}
