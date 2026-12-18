// ============================================================================
// Doctor dashboard — SBES150 RadFlow (Phase 2)
// ----------------------------------------------------------------------------
// The reporting radiologist's workspace: own appointments, the pending-studies
// queue (critical AI priority first), report writing (one report per study —
// draft or final), own reports with print view, weekly schedule management
// (doctor_schedules — bookings must fall inside these hours), patient lookup
// with full history, and personal statistics computed live from the tables.
// All mutations go through core.js inside ctx.update(...) so the demo DB
// rules (1:1 study/report, schedule uniqueness, ...) are always enforced.
// ============================================================================
import { useEffect, useMemo, useState } from 'react'
import {
  DAY_NAMES, today, pendingStudies, aiOfStudy, reportOfStudy, imagesOfStudy,
  patientOfAppointment, examOf, createReport, updateReport, addSchedule, removeSchedule,
} from '../lib/core'
import {
  Card, Field, inputCls, btnCls, btnGhost, btnDanger, btnRow, btnRowGhost, btnRowDanger, Empty, Badge, StatCard, DashNav, Avatar,
  WelcomeBanner, ProgressRing,
  Table, money, fmtDate, nameOf, ApptTable, PriorityBadge, StatusBadge, Modal,
  isDisplayableImage, tabSlug,
} from '../components/ui'
import {
  NotificationBell, ViewShell, ShortcutTile, CirclesViz, HealthCard,
  ActivityRail, UpcomingList, QuickAction, Capped, type NotifItem,
} from '../components/dashboard'
import { HoldToConfirm } from '../components/micro'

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

// ---------------------------------------------------------------------------
// Small local helpers (rows are loose records mirroring the SQL tables)
// ---------------------------------------------------------------------------

/** Age in whole years from an ISO date of birth; '—' when unknown. */
const ageOf = (dob: string) => {
  if (!dob) return '—'
  const b = new Date(dob + 'T12:00:00')
  const now = new Date()
  let age = now.getFullYear() - b.getFullYear()
  if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) age--
  return age
}

const apptOfStudy = (db: any, study: any) =>
  db.appointments.find((a: any) => a.appointment_id === study?.appointment_id)

/** True when the patient has a recorded allergy worth flagging (not "none"). */
const hasAllergy = (p: any) =>
  !!p?.allergies && !/^none/i.test(String(p.allergies).trim())

/** Horizontal CSS bars from live counts — used for the personal statistics. */
function Bars({ data }: { data: [string, number][]; color?: string }) {
  const max = Math.max(1, ...data.map(([, v]) => v))
  if (!data.length) return <p className="text-sm text-slate-500">No data yet.</p>
  return (
    <div className="space-y-4">
      {data.map(([label, value], i) => (
        <div key={label} className="group text-sm" title={`${label}: ${value}`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="min-w-0 font-medium capitalize leading-snug text-slate-600">{label}</span>
            <span className="shrink-0 tabular-nums">
              <span className="font-bold text-[#0f2a5c]">{value}</span>
              <span className="ml-2 text-xs text-slate-400">{Math.round((value / max) * 100)}%</span>
            </span>
          </div>
          <div className="h-3 w-full rounded-full bg-[#e3ecfa]">
            <div className="bar-glow glow-blue h-full origin-left animate-grow-x rounded-full bg-gradient-to-r from-[#2563eb] to-[#06b6d4] transition-all duration-300 group-hover:brightness-110"
              style={{ width: `${Math.max(value ? 4 : 0, Math.round((value / max) * 100))}%`, animationDelay: `${i * 80}ms` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Study images: uploaded pictures render inline, DICOM/seed files as chips. */
function Gallery({ db, studyId }: { db: any; studyId: number }) {
  const images = imagesOfStudy(db, studyId)
  if (!images.length)
    return <p className="text-sm text-slate-500">No images attached to this study yet.</p>
  return (
    <div className="flex flex-wrap gap-3">
      {images.map((img: any) =>
        (isDisplayableImage(img) && (img.signed_url || img.data_url)) ? (
          <figure key={img.image_id} className="w-36">
            <img src={img.data_url || img.signed_url} alt={img.file_path}
              className="h-28 w-36 rounded-xl border border-slate-200 object-cover" />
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

/** AI-assist record box: classification, priority, findings, confidence bar. */
function AiBox({ db, studyId }: { db: any; studyId: number }) {
  const ai = aiOfStudy(db, studyId)
  if (!ai) return <p className="text-sm text-slate-500">No AI-assist record for this study.</p>
  const hasConfidence = ai.confidence != null && Number.isFinite(Number(ai.confidence))
  const pct = hasConfidence ? Math.round(Number(ai.confidence) * 100) : null
  const barColor = ai.priority === 'critical' ? 'bg-red-500 glow-rose'
    : ai.priority === 'abnormal' ? 'bg-amber-500 glow-amber' : 'bg-teal-500 glow-sky'
  return (
    <div className="rounded-2xl border border-teal-100 bg-teal-50/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wide text-teal-700">AI assist</span>
        <PriorityBadge priority={ai.priority} />
        <span className="font-semibold text-[#0f2a5c]">{ai.classification}</span>
      </div>
      <p className="mt-2 text-sm text-slate-700">{ai.key_findings}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
        {pct != null && (
          <>
            <span className="shrink-0">Confidence {pct}%</span>
            <div className="h-2.5 min-w-[80px] flex-1 rounded bg-white">
              <div className={`bar-glow h-full rounded ${barColor}`} style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
        <span className="shrink-0">{ai.model_name} · {fmtDate(ai.analyzed_at)}</span>
      </div>
      <p className="mt-2 text-xs italic text-slate-500">
        Assist only — this record supports triage and is never a diagnosis. The reporting
        doctor makes the final judgement.
      </p>
    </div>
  )
}

/** A patient's full department history: appointments, studies, reports, AI. */
function PatientHistory({ db, patient }: { db: any; patient: any }) {
  const appts = db.appointments
    .filter((a: any) => a.patient_id === patient.patient_id)
    .sort((a: any, b: any) => b.appt_date.localeCompare(a.appt_date))
  if (!appts.length)
    return <Empty title="No history yet" text={`${patient.full_name} has no appointments in the department.`} />
  return (
    <div className="space-y-3">
      {appts.map((a: any) => {
        const study = db.studies.find((s: any) => s.appointment_id === a.appointment_id)
        const report = study ? reportOfStudy(db, study.study_id) : undefined
        const ai = study ? aiOfStudy(db, study.study_id) : undefined
        return (
          <div key={a.appointment_id} className="rounded-2xl border border-slate-200 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#0f2a5c]">{examOf(db, a)?.exam_name ?? 'Exam'}</span>
              <StatusBadge status={a.status} />
              {ai && <PriorityBadge priority={ai.priority} />}
              {report && <Badge tone={report.status === 'final' ? 'green' : 'amber'}>report: {report.status}</Badge>}
            </div>
            <p className="mt-1 text-slate-600">
              {fmtDate(a.appt_date)} {a.appt_time} · {nameOf(db, 'doctors', 'doctor_id', a.doctor_id)} ·{' '}
              reason: {a.reason || '—'}
            </p>
            {report && (
              <p className="mt-1 text-slate-600">
                <span className="font-medium text-slate-700">Impression:</span> {report.impression}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Patient summary strip used in the study detail view. */
function PatientFacts({ patient }: { patient: any }) {
  if (!patient) return null
  const facts: [string, any][] = [
    ['Age', ageOf(patient.date_of_birth)],
    ['Gender', patient.gender || '—'],
    ['Blood type', patient.blood_type || '—'],
    ['Phone', patient.phone || '—'],
    ['Allergies', patient.allergies || 'None known'],
    ['Emergency contact', patient.emergency_contact || '—'],
  ]
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
            <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
            <div className="text-sm font-medium text-[#0f2a5c]">{value}</div>
          </div>
        ))}
      </div>
      {hasAllergy(patient) && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Allergy warning: {patient.allergies}. Check before any contrast study.
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Report writing form — creates the study's one report, or edits its draft.
// ---------------------------------------------------------------------------
function ReportForm({ ctx, study, onDone }: { ctx: Ctx; study: any; onDone?: () => void }) {
  const { db } = ctx
  const existing = reportOfStudy(db, study.study_id)
  const [findings, setFindings] = useState(existing?.findings ?? '')
  const [impression, setImpression] = useState(existing?.impression ?? '')
  const [error, setError] = useState('')

  // One report per study (UNIQUE study_id): a draft is updated in place,
  // a final report is locked, otherwise a new report row is created.
  const save = (status: 'draft' | 'final') => {
    if (!findings.trim() || !impression.trim()) {
      setError('Findings and impression are both required.')
      return
    }
    const res = ctx.update((draft: any) =>
      existing
        ? updateReport(draft, existing.report_id, {
            findings: findings.trim(), impression: impression.trim(),
            status, report_date: today(),
          }, ctx.profile?.doctor_id)
        : createReport(draft, {
            study_id: study.study_id, doctor_id: ctx.profile?.doctor_id,
            findings: findings.trim(), impression: impression.trim(),
            report_date: today(), status,
          }),
    )
    if (!res?.ok) {
      setError(res?.error ?? 'Could not save the report.')
      ctx.flash(res?.error ?? 'Could not save the report.', 'error')
      return
    }
    setError('')
    ctx.flash(status === 'final'
      ? `Report finalized for study #${study.study_id}. The patient can now see it.`
      : `Draft saved for study #${study.study_id}.`)
    if (status === 'final') onDone?.() // draft stays open so writing can continue
  }

  if (existing?.status === 'final')
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <p className="font-semibold">Final report already written ({fmtDate(existing.report_date)}).</p>
        <p className="mt-1"><span className="font-medium">Findings:</span> {existing.findings}</p>
        <p className="mt-1"><span className="font-medium">Impression:</span> {existing.impression}</p>
      </div>
    )

  return (
    <div className="space-y-3">
      {existing && (
        <p className="text-sm text-amber-700">
          A draft already exists for this study — saving updates that same report
          (one report per study).
        </p>
      )}
      <Field label="Findings">
        <textarea className={inputCls} rows={4} value={findings}
          onChange={e => setFindings(e.target.value)}
          placeholder="Systematic description of what the images show…" />
      </Field>
      <Field label="Impression">
        <textarea className={inputCls} rows={2} value={impression}
          onChange={e => setImpression(e.target.value)}
          placeholder="Conclusion / diagnosis in one or two lines…" />
      </Field>
      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={btnGhost} onClick={() => save('draft')}>Save as draft</button>
        <HoldToConfirm label="Hold to finalize report" holdLabel="Finalizing…" className={btnCls}
          title="Press and hold to finalize — a final report is locked, the patient can read it, and it cannot be edited or reopened"
          onConfirm={() => save('final')} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main doctor dashboard
// ---------------------------------------------------------------------------
const TABS = ['Overview', 'Appointments', 'Pending Studies', 'My Reports', 'Schedule', 'Patients'] as const

export function DoctorDash({ ctx, home = false }: { ctx: Ctx; home?: boolean }) {
  const { db, profile } = ctx
  const [tab, setTabState] = useState<(typeof TABS)[number]>(
    () => TABS.find(t => tabSlug(t) === ctx.dashTab) ?? 'Overview')
  /* Tab clicks push #/dashboard/<slug>; Back/Forward restore via ctx.dashTab. */
  const setTab = (t: (typeof TABS)[number]) => { setTabState(t); ctx.setDashTab?.(tabSlug(t)) }
  useEffect(() => {
    setTabState(TABS.find(t => tabSlug(t) === ctx.dashTab) ?? 'Overview')
  }, [ctx.dashTab])
  const [apptFilter, setApptFilter] = useState('all')
  const [apptSearch, setApptSearch] = useState('')
  const [selectedStudyId, setSelectedStudyId] = useState<number | null>(null)
  const [detailStudyId, setDetailStudyId] = useState<number | null>(null)
  const [patientSearch, setPatientSearch] = useState('')
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null)
  const [schedDay, setSchedDay] = useState('1')
  const [schedStart, setSchedStart] = useState('09:00')
  const [schedEnd, setSchedEnd] = useState('13:00')
  const [schedError, setSchedError] = useState('')
  const [printReportId, setPrintReportId] = useState<number | null>(null)
  // Opening a report form (inline expand) smooth-scrolls it into view.
  useEffect(() => {
    if (selectedStudyId == null || tab !== 'Pending Studies') return
    const raf = requestAnimationFrame(() => {
      document.getElementById(`report-form-${selectedStudyId}`)?.scrollIntoView({
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      })
    })
    return () => cancelAnimationFrame(raf)
  }, [selectedStudyId, tab])

  const myAppts = useMemo(
    () => db.appointments
      .filter((a: any) => a.doctor_id === profile?.doctor_id)
      .sort((a: any, b: any) => (a.appt_date + a.appt_time).localeCompare(b.appt_date + b.appt_time)),
    [db, profile],
  )
  const pending = useMemo(() => pendingStudies(db, profile?.doctor_id), [db, profile])
  const myReports = useMemo(
    () => db.reports
      .filter((r: any) => r.doctor_id === profile?.doctor_id)
      .sort((a: any, b: any) => b.report_date.localeCompare(a.report_date)),
    [db, profile],
  )
  const mySchedules = useMemo(
    () => db.doctor_schedules
      .filter((s: any) => s.doctor_id === profile?.doctor_id)
      .sort((a: any, b: any) => a.day_of_week - b.day_of_week),
    [db, profile],
  )

  const t = today()
  const stats = {
    today: myAppts.filter((a: any) => a.appt_date === t && a.status === 'booked').length,
    upcoming: myAppts.filter((a: any) => a.appt_date >= t && a.status === 'booked').length,
    pendingReports: pending.length,
    finalReports: myReports.filter((r: any) => r.status === 'final').length,
    patientsSeen: new Set(myAppts.filter((a: any) => a.status === 'completed').map((a: any) => a.patient_id)).size,
  }

  // Personal statistics for the Overview mini-bars.
  const reportsByStatus: [string, number][] = [
    ['Final', myReports.filter((r: any) => r.status === 'final').length],
    ['Draft', myReports.filter((r: any) => r.status === 'draft').length],
  ]
  const apptsByModality = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const a of myAppts) {
      const m = examOf(db, a)?.modality_type ?? '—'
      counts[m] = (counts[m] ?? 0) + 1
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]) as [string, number][]
  }, [db, myAppts])

  const filteredAppts = myAppts.filter((a: any) => {
    if (apptFilter === 'today' && a.appt_date !== t) return false
    if (apptFilter === 'upcoming' && !(a.appt_date >= t && a.status === 'booked')) return false
    if (['completed', 'cancelled', 'booked'].includes(apptFilter) && a.status !== apptFilter) return false
    const q = apptSearch.trim().toLowerCase()
    if (q) {
      const patient = patientOfAppointment(db, a)?.full_name ?? ''
      const exam = examOf(db, a)?.exam_name ?? ''
      if (!patient.toLowerCase().includes(q) && !exam.toLowerCase().includes(q)) return false
    }
    return true
  })

  const foundPatients = db.patients.filter((p: any) => {
    const q = patientSearch.trim().toLowerCase()
    return !q || p.full_name.toLowerCase().includes(q) || String(p.phone).includes(q)
  })
  const selectedPatient = db.patients.find((p: any) => p.patient_id === selectedPatientId)
  const detailStudy = db.studies.find((s: any) => s.study_id === detailStudyId)
  const printReport = db.reports.find((r: any) => r.report_id === printReportId)

  const addMySchedule = () => {
    if (!schedStart || !schedEnd) {
      setSchedError('Choose a start and an end time.')
      return
    }
    const res = ctx.update((draft: any) =>
      addSchedule(draft, profile?.doctor_id, Number(schedDay), schedStart, schedEnd))
    if (!res?.ok) {
      setSchedError(res?.error ?? 'Could not add the schedule row.')
      ctx.flash(res?.error ?? 'Could not add the schedule row.', 'error')
      return
    }
    setSchedError('')
    ctx.flash(`Working hours added: ${DAY_NAMES[Number(schedDay)]} ${schedStart}–${schedEnd}.`)
  }

  const removeMySchedule = (row: any) => {
    if (!window.confirm(`Remove your ${DAY_NAMES[row.day_of_week]} ${row.start_time}–${row.end_time} hours? Patients will no longer be able to book that day.`)) return
    const res = ctx.update((draft: any) => removeSchedule(draft, row.schedule_id))
    if (!res?.ok) ctx.flash(res?.error ?? 'Could not remove the schedule row.', 'error')
    else ctx.flash(`${DAY_NAMES[row.day_of_week]} hours removed.`)
  }

  const notifItems: NotifItem[] = [
    ...pending.slice(0, 10).map((s: any) => {
      const a = apptOfStudy(db, s)
      const ai = aiOfStudy(db, s.study_id)
      return {
        id: `pending-${s.study_id}`, view: 'Pending Studies',
        title: ai?.priority === 'critical' ? 'Critical study awaiting report' : 'Study awaiting report',
        text: `${a ? patientOfAppointment(db, a)?.full_name : 'Patient'} · ${a ? examOf(db, a)?.exam_name : s.body_part} · ${fmtDate(s.study_date)}`,
        time: s.study_date, status: s.status,
      }
    }),
    ...myAppts.filter((a: any) => a.status === 'booked' && a.appt_date >= t).slice(0, 8).map((a: any) => ({
      id: `appt-${a.appointment_id}-booked`, view: 'Appointments',
      title: 'Booked appointment',
      text: `${patientOfAppointment(db, a)?.full_name ?? 'Patient'} · ${examOf(db, a)?.exam_name ?? ''} on ${fmtDate(a.appt_date)} at ${a.appt_time}.`,
      time: a.appt_date, status: a.status,
    })),
    ...myAppts.filter((a: any) => a.status === 'cancelled').slice(-4).map((a: any) => ({
      id: `appt-${a.appointment_id}-cancelled`, view: 'Appointments',
      title: 'Appointment cancelled',
      text: `${patientOfAppointment(db, a)?.full_name ?? 'Patient'} · ${examOf(db, a)?.exam_name ?? ''} on ${fmtDate(a.appt_date)}.`,
      time: a.appt_date, status: a.status,
    })),
  ].sort((x, y) => String(y.time).localeCompare(String(x.time))).slice(0, 20)
  const reportSeries = (() => {
    const byDate: Record<string, number> = {}
    for (const r of myReports) if (r.status === 'final') byDate[r.report_date] = (byDate[r.report_date] ?? 0) + 1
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
          text={`${home ? 'Welcome back · ' : ''}${profile.specialization} · Licence ${profile.license_no} · ${profile.phone}`}
          action={<>
            <NotificationBell items={notifItems} tables={['appointments', 'studies', 'reports']}
              channelKey={`doctor-${profile.doctor_id}`} reload={ctx.reload}
              onNavigate={(v) => setTab(v as (typeof TABS)[number])} />
            <button className="inline-flex min-h-[44px] items-center justify-center gap-2 btn-on-gradient rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift active:scale-[.97]" onClick={() => ctx.go('chat')}>Assistant chat</button>
            <button className="inline-flex min-h-[44px] items-center justify-center gap-2 btn-on-gradient rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift active:scale-[.97]" onClick={() => ctx.go('profile')}>Edit profile</button>
          </>} />
        {profile.bio && <p className="mb-4 mt-4 max-w-2xl text-sm leading-relaxed text-slate-600">{profile.bio}</p>}
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <DashNav dark label="Doctor sections" active={tab} onSelect={(k) => setTab(k as (typeof TABS)[number])}
          items={TABS.map(name => ({ key: name, label: name, badge: name === 'Pending Studies' ? pending.length : 0 }))} />
        <ViewShell viewKey={tab}>

      {/* ------------------------------ Overview ------------------------------ */}
      {tab === 'Overview' && (
        <div className="grid items-start gap-8 min-[1400px]:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-8">
            <div className="stagger grid grid-cols-2 gap-4 sm:gap-6 xl:grid-cols-4">
              <StatCard label="Appointments today" value={stats.today} sub={fmtDate(t)} />
              <StatCard label="Upcoming booked" value={stats.upcoming} sub="from today onwards" />
              <StatCard label="Pending reports" value={stats.pendingReports} sub="studies awaiting a final report" />
              <StatCard label="Final reports written" value={stats.finalReports} sub="by you" />
            </div>
            <div className="stagger grid gap-8 lg:grid-cols-2">
              <CirclesViz title="Reporting queue" subtitle="Pending, signed and booked work"
                items={[
                  { label: 'Pending reports', value: stats.pendingReports },
                  { label: 'Final reports', value: stats.finalReports, sub: 'written by you' },
                  { label: 'Upcoming booked', value: stats.upcoming },
                ]} />
              <HealthCard title="Report completion"
                pct={(stats.finalReports + stats.pendingReports) ? (stats.finalReports / (stats.finalReports + stats.pendingReports)) * 100 : 100}
                label={`${stats.finalReports} final · ${stats.pendingReports} pending studies`}
                series={reportSeries.length > 1 ? reportSeries : [0, stats.finalReports]}
                onClick={() => setTab('Pending Studies')} />
            </div>
            <div className="stagger grid gap-6 sm:grid-cols-2">
              <ShortcutTile title="Pending Studies" summary="Critical AI priority first — report these next" count={pending.length} onClick={() => setTab('Pending Studies')} />
              <ShortcutTile title="Appointments" summary={`${stats.today} today · ${stats.upcoming} upcoming booked`} onClick={() => setTab('Appointments')} />
              <ShortcutTile title="My Reports" summary={`${stats.finalReports} final · ${reportsByStatus[1][1]} drafts`} onClick={() => setTab('My Reports')} />
              <ShortcutTile title="Schedule" summary={mySchedules.length ? mySchedules.map((s: any) => `${DAY_NAMES[s.day_of_week]} ${s.start_time}–${s.end_time}`).join(' · ') : 'No working hours set yet'} onClick={() => setTab('Schedule')} />
              <ShortcutTile title="Patients" summary={`${stats.patientsSeen} patients seen · search full histories`} onClick={() => setTab('Patients')} />
              <ShortcutTile title="Department shortcuts" summary="Exam catalog & prices · Our doctors" onClick={() => ctx.go('exams')} />
            </div>
          </div>
          <div className="stagger space-y-8">
            <ActivityRail title="Pending studies queue" subtitle="Critical AI priority first"
              emptyText="Every performed study has a final report."
              actionLabel="Open queue" onAction={() => setTab('Pending Studies')}
              items={pending.slice(0, 6).map((s: any) => {
                const a = apptOfStudy(db, s)
                const ai = aiOfStudy(db, s.study_id)
                return {
                  id: `q-${s.study_id}`,
                  title: a ? patientOfAppointment(db, a)?.full_name ?? 'Patient' : 'Patient',
                  sub: `${a ? examOf(db, a)?.exam_name : ''} · ${s.body_part}${ai ? ` · AI ${ai.priority}` : ''}`,
                  status: s.status, time: s.study_date,
                  onClick: () => { setSelectedStudyId(s.study_id); setTab('Pending Studies') },
                }
              })} />
            <UpcomingList title="Next appointments" subtitle="Today first, then soonest booked"
              emptyText="You have no upcoming booked appointments."
              actionLabel="View all" onAction={() => setTab('Appointments')}
              items={myAppts.filter((a: any) => a.status === 'booked' && a.appt_date >= t).slice(0, 4).map((a: any) => ({
                id: `u-${a.appointment_id}`,
                dateLabel: fmtDate(a.appt_date).replace(/^\w+, /, ''),
                title: patientOfAppointment(db, a)?.full_name ?? 'Patient',
                sub: `${a.appt_time} · ${examOf(db, a)?.exam_name ?? ''}`,
                status: a.status, onClick: () => setTab('Appointments'),
              }))} />
            <QuickAction title="Department team" summary="Radiologists and technicians on the roster"
              people={[...db.doctors.map((d: any) => d.full_name), ...db.technicians.map((x: any) => x.full_name)]}
              buttonLabel="Assistant chat" onClick={() => ctx.go('chat')} />
          </div>
        </div>
      )}

      {/* ---------------------------- Appointments ---------------------------- */}
      {tab === 'Appointments' && (
        <div className="space-y-7">
        <Card title="My appointments by modality" subtitle="All of your appointments, every status">
          <Bars data={apptsByModality} color="bg-teal-500" />
        </Card>
        <Card title="My appointments" subtitle="Filter by period or status, search by patient or exam">
          <div className="mb-4 flex flex-wrap gap-3">
            <div className="flex flex-wrap gap-2">
              {[['all', 'All'], ['today', 'Today'], ['upcoming', 'Upcoming'],
                ['completed', 'Completed'], ['cancelled', 'Cancelled']].map(([value, label]) => (
                <button key={value} onClick={() => setApptFilter(value)}
                  className={`chip-btn rounded-full px-3.5 py-1.5 text-sm ${apptFilter === value ? 'chip-btn-active' : ''}`}>
                  {label}
                </button>
              ))}
            </div>
            <input className={`${inputCls} max-w-xs`} value={apptSearch}
              onChange={e => setApptSearch(e.target.value)}
              placeholder="Search patient or exam…" aria-label="Search appointments" />
          </div>
          {filteredAppts.length === 0 ? (
            <Empty title="No appointments match"
              text="Try another filter or clear the search."
              action={<button className={btnGhost} onClick={() => { setApptFilter('all'); setApptSearch('') }}>Reset filters</button>} />
          ) : (
            <ApptTable db={db} appts={filteredAppts} />
          )}
        </Card>
        </div>
      )}

      {/* --------------------------- Pending studies -------------------------- */}
      {tab === 'Pending Studies' && (
        <div className="space-y-7">
          <p className="text-sm text-slate-600">
            Studies without a final report, ordered critical AI priority first. Open a study
            for the full patient picture, then write the report — one report per study,
            saved as a draft or finalized for the patient.
          </p>
          {pending.length === 0 ? (
            <Card title="Pending studies">
              <Empty title="Queue clear" text="Every performed study already has a final report." />
            </Card>
          ) : <Capped>{pending.map((s: any) => {
            const a = apptOfStudy(db, s)
            const patient = a ? patientOfAppointment(db, a) : undefined
            const exam = a ? examOf(db, a) : undefined
            const draft = reportOfStudy(db, s.study_id)
            const open = selectedStudyId === s.study_id
            return (
              <Card key={s.study_id}
                title={`${patient?.full_name ?? 'Patient'} — ${exam?.exam_name ?? 'Study'}`}
                subtitle={`Study #${s.study_id} · ${s.body_part} · performed ${fmtDate(s.study_date)} · technician ${nameOf(db, 'technicians', 'technician_id', s.technician_id)}${a ? ` · referring doctor ${nameOf(db, 'doctors', 'doctor_id', a.doctor_id)}` : ''}`}
                action={
                  <div className="flex flex-wrap gap-2">
                    {draft?.status === 'draft' && <Badge tone="amber">draft exists</Badge>}
                    <button className={btnRowGhost} onClick={() => setDetailStudyId(s.study_id)}>Patient details</button>
                    <button className={btnRow}
                      onClick={() => setSelectedStudyId(open ? null : s.study_id)}>
                      {open ? 'Close report form' : draft ? 'Continue draft' : 'Write report'}
                    </button>
                  </div>
                }>
                <div className="space-y-4">
                  {patient && hasAllergy(patient) && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      Allergy warning: {patient.allergies}
                    </p>
                  )}
                  <Gallery db={db} studyId={s.study_id} />
                  <AiBox db={db} studyId={s.study_id} />
                  {open && (
                    <div id={`report-form-${s.study_id}`} className="scroll-mt-28 border-t border-slate-100 pt-4">
                      <ReportForm ctx={ctx} study={s}
                        onDone={() => setSelectedStudyId(null)} />
                    </div>
                  )}
                </div>
              </Card>
            )
          })}</Capped>}
        </div>
      )}

      {/* ------------------------------ My reports ----------------------------- */}
      {tab === 'My Reports' && (
        <div className="space-y-7">
          <div className="grid gap-7 lg:grid-cols-2">
            <Card title="My reports by status" subtitle="Drafts still need your final review">
              <Bars data={reportsByStatus} />
            </Card>
            <Card title="Report completion" subtitle="Final reports against studies still pending">
              <div className="flex flex-wrap items-center justify-center gap-8 py-2">
                <ProgressRing value={stats.finalReports} max={Math.max(1, stats.finalReports + stats.pendingReports)} label="Reports signed" />
                <div className="space-y-2 text-sm">
                  <p className="flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[#2563eb]" />Final reports <span className="ml-auto pl-6 font-bold tabular-nums text-[#0f2a5c]">{stats.finalReports}</span></p>
                  <p className="flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[#e3ecfa]" />Pending studies <span className="ml-auto pl-6 font-bold tabular-nums text-[#0f2a5c]">{stats.pendingReports}</span></p>
                </div>
              </div>
            </Card>
          </div>
          {myReports.length === 0 ? (
            <Card title="My reports">
              <Empty title="No reports yet"
                text="Reports you write from the pending queue will appear here."
                action={<button className={btnCls} onClick={() => setTab('Pending Studies')}>Open pending queue</button>} />
            </Card>
          ) : <Capped>{myReports.map((r: any) => {
            const study = db.studies.find((s: any) => s.study_id === r.study_id)
            const a = study ? apptOfStudy(db, study) : undefined
            const patient = a ? patientOfAppointment(db, a) : undefined
            return (
              <Card key={r.report_id}
                title={`${patient?.full_name ?? 'Patient'} — ${a ? examOf(db, a)?.exam_name : 'Study'}`}
                subtitle={`Report #${r.report_id} · study #${r.study_id} · ${fmtDate(r.report_date)}`}
                action={
                  <div className="flex items-center gap-2">
                    <Badge tone={r.status === 'final' ? 'green' : 'amber'}>{r.status}</Badge>
                    <button className={btnRowGhost} onClick={() => setPrintReportId(r.report_id)}>
                      Print view
                    </button>
                  </div>
                }>
                {r.status === 'draft' && study ? (
                  <ReportForm ctx={ctx} study={study} />
                ) : (
                  <div className="space-y-2 text-sm text-slate-700">
                    <p><span className="font-semibold text-[#0f2a5c]">Findings:</span> {r.findings}</p>
                    <p><span className="font-semibold text-[#0f2a5c]">Impression:</span> {r.impression}</p>
                  </div>
                )}
              </Card>
            )
          })}</Capped>}
        </div>
      )}

      {/* ------------------------------- Schedule ------------------------------ */}
      {tab === 'Schedule' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="My weekly working hours"
            subtitle="One row per weekday — patient bookings must fall inside these hours">
            {mySchedules.length === 0 ? (
              <Empty title="No hours set" text="Add your first working day using the form." />
            ) : (
              <Table compact
                head={['Day', 'Start', 'End', '']}
                rows={mySchedules.map((s: any) => [
                  DAY_NAMES[s.day_of_week], s.start_time, s.end_time,
                  <button key="rm" className={btnRowDanger} onClick={() => removeMySchedule(s)}>Remove</button>,
                ])}
              />
            )}
          </Card>
          <Card title="Add working hours" subtitle="To change a day, remove its row first, then add it again">
            <div className="space-y-3">
              <Field label="Day of week">
                <select className={inputCls} value={schedDay} onChange={e => setSchedDay(e.target.value)}>
                  {DAY_NAMES.map((name, i) => <option key={name} value={i}>{name}</option>)}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start time">
                  <input type="time" className={inputCls} value={schedStart}
                    onChange={e => setSchedStart(e.target.value)} />
                </Field>
                <Field label="End time">
                  <input type="time" className={inputCls} value={schedEnd}
                    onChange={e => setSchedEnd(e.target.value)} />
                </Field>
              </div>
              {schedError && <p className="text-sm font-medium text-red-600">{schedError}</p>}
              <button className={btnCls} onClick={addMySchedule}>Add hours</button>
            </div>
          </Card>
        </div>
      )}

      {/* ------------------------------- Patients ------------------------------ */}
      {tab === 'Patients' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Patient lookup" subtitle="Search by name or phone, then open the full history">
            <input className={`${inputCls} mb-4`} value={patientSearch}
              onChange={e => setPatientSearch(e.target.value)}
              placeholder="Search patients by name or phone…" aria-label="Search patients" />
            {foundPatients.length === 0 ? (
              <Empty title="No patients match" text="Try a different name or phone number." />
            ) : (
              <div className="space-y-2">
                {foundPatients.map((p: any) => (
                  <button key={p.patient_id} onClick={() => setSelectedPatientId(p.patient_id)}
                    className={`select-card flex w-full flex-wrap items-center gap-2 rounded-2xl border p-3 text-left text-sm transition-all duration-200 ${selectedPatientId === p.patient_id ? 'is-selected' : ''}`}>
                    <span className="font-semibold text-[#0f2a5c]">{p.full_name}</span>
                    <span className="text-slate-500">
                      age {ageOf(p.date_of_birth)} · {p.gender} · {p.blood_type} · {p.phone}
                    </span>
                    {hasAllergy(p) && <Badge tone="amber">allergy: {p.allergies}</Badge>}
                  </button>
                ))}
              </div>
            )}
          </Card>
          <Card title={selectedPatient ? selectedPatient.full_name : 'Patient history'}
            subtitle={selectedPatient
              ? 'Appointments, studies, AI priorities and reports in this department'
              : 'Select a patient on the left to see their history'}>
            {selectedPatient ? (
              <div className="space-y-4">
                <PatientFacts patient={selectedPatient} />
                <PatientHistory db={db} patient={selectedPatient} />
              </div>
            ) : (
              <Empty title="No patient selected" text="Pick a patient from the lookup list." />
            )}
          </Card>
        </div>
      )}

      {/* ------------------------- Study detail modal -------------------------- */}
      {detailStudy && (() => {
        const a = apptOfStudy(db, detailStudy)
        const patient = a ? patientOfAppointment(db, a) : undefined
        const exam = a ? examOf(db, a) : undefined
        return (
          <Modal title={`Study #${detailStudy.study_id} — ${exam?.exam_name ?? 'Study'}`}
            onClose={() => setDetailStudyId(null)}>
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                {detailStudy.body_part} · performed {fmtDate(detailStudy.study_date)}{' '}
                by{' '}
                {nameOf(db, 'technicians', 'technician_id', detailStudy.technician_id)}
                {a && <> · appointment {fmtDate(a.appt_date)} {a.appt_time} · reason: {a.reason || '—'}
                  {exam && <> · price {money(exam.price)}</>}</>}
              </p>
              {patient && (
                <>
                  <h4 className="font-semibold text-[#0f2a5c]">{patient.full_name}</h4>
                  <PatientFacts patient={patient} />
                </>
              )}
              <Gallery db={db} studyId={detailStudy.study_id} />
              <AiBox db={db} studyId={detailStudy.study_id} />
              {patient && (
                <>
                  <h4 className="font-semibold text-[#0f2a5c]">Patient history</h4>
                  <PatientHistory db={db} patient={patient} />
                </>
              )}
              <button className={btnCls}
                onClick={() => {
                  setSelectedStudyId(detailStudy.study_id)
                  setDetailStudyId(null)
                  setTab('Pending Studies')
                }}>
                Write / continue report
              </button>
            </div>
          </Modal>
        )
      })()}

      {/* --------------------------- Print view modal -------------------------- */}
      {printReport && (() => {
        const study = db.studies.find((s: any) => s.study_id === printReport.study_id)
        const a = study ? apptOfStudy(db, study) : undefined
        const patient = a ? patientOfAppointment(db, a) : undefined
        return (
          <Modal title={`Radiology report #${printReport.report_id}`}
            onClose={() => setPrintReportId(null)}>
            <div className="print-sheet space-y-3 text-sm text-slate-800">
              <p className="text-lg font-bold">Radiology Department — Report #{printReport.report_id}</p>
              <p><span className="font-semibold">Patient:</span> {patient?.full_name ?? '—'}
                {patient && <> · age {ageOf(patient.date_of_birth)} · {patient.gender} · {patient.blood_type}</>}</p>
              <p><span className="font-semibold">Exam:</span> {a ? examOf(db, a)?.exam_name : '—'}
                {study && <> · {study.body_part} · {fmtDate(study.study_date)}</>}</p>
              <p><span className="font-semibold">Reporting doctor:</span> {profile.full_name}
                {' '}({profile.specialization}, licence {profile.license_no})</p>
              <p><span className="font-semibold">Report date:</span> {fmtDate(printReport.report_date)}
                {' '}· <span className="font-semibold">Status:</span> {printReport.status}</p>
              <div>
                <p className="font-semibold">Findings</p>
                <p>{printReport.findings}</p>
              </div>
              <div>
                <p className="font-semibold">Impression</p>
                <p>{printReport.impression}</p>
              <p className="pt-8 text-slate-500">Signature / stamp: ______________________</p>
              </div>
              <div className="flex gap-2 pt-2 print:hidden">
                <button className={btnCls} onClick={() => window.print()}>Print report</button>
                <button className={btnGhost} onClick={() => setPrintReportId(null)}>Close</button>
              </div>
            </div>
          </Modal>
        )
      })()}
        </ViewShell>
      </div>
    </div>
  )
}
