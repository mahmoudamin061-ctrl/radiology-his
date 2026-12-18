// ============================================================================
// Admin dashboard — SBES150 RadFlow (Phase 2)
// ----------------------------------------------------------------------------
// Department management in eight tabs: Overview (live statistics + SVG/CSS
// charts), Appointments, Studies & Reports, Exams CRUD, Equipment &
// Maintenance CRUD, Users, Contact Inbox, and a Database browser over the 16
// Phase 1 tables with schema summaries and a demo reset. Every number is
// computed live from the tables via computeStats(db); every mutation goes
// through core.js inside ctx.update(...) so foreign-key and demo-account
// protections are enforced and their errors are shown, never swallowed.
// ============================================================================
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  TABLES, MODALITIES, today, computeStats, usageCount, aiOfStudy, reportOfStudy,
  patientOfAppointment, examOf, profileOf, cancelAppointment, saveExam, deleteExam,
  saveEquipment, deleteEquipment, addMaintenance,
  setMaintenanceStatus, setContactStatus, DEMO_USERNAMES,
} from '../lib/core'
import {
  Card, Field, inputCls, btnCls, btnGhost, btnDanger, btnRow, btnRowGhost, btnRowDanger, Empty, Badge, StatCard,
  Table, money, fmtDate, nameOf, ApptTable, PriorityBadge, StatusBadge, DashNav,
  WelcomeBanner, AnimatedNumber, tabSlug,
} from '../components/ui'
import { accessToken } from '../lib/supabase'
import {
  NotificationBell, ViewShell, ShortcutTile, CirclesViz, HealthCard, smoothPath,
  ActivityRail, UpcomingList, QuickAction, Capped, type NotifItem,
} from '../components/dashboard'
import { HoldToConfirm, SearchExpand } from '../components/micro'

type Ctx = {
  db: any
  update: (fn: (draft: any) => any) => any
  flash: (msg: string, kind?: 'success' | 'error') => void
  go: (view: string) => void
  dashTab?: string | null
  setDashTab?: (slug: string) => void
  user: any
  profile: any
  resetDemo?: () => void
  reload?: () => Promise<void>
}

const apptOfStudy = (db: any, study: any) =>
  db.appointments.find((a: any) => a.appointment_id === study?.appointment_id)

// ---------------------------------------------------------------------------
// Charts — plain CSS bars and one SVG trend, all fed by live table data
// ---------------------------------------------------------------------------

/** Vertical bar chart: gradient bars grow in with stagger; hovering a bar
 *  highlights it and shows a value tooltip above it. */
function BarChart({ data, format = (v: number) => String(v) }: {
  data: [string, number][]
  format?: (v: number) => string
  color?: string
}) {
  const max = Math.max(1, ...data.map(([, v]) => v))
  const gradients = [
    'from-[#2563eb] to-[#38bdf8] glow-blue', 'from-[#06b6d4] to-[#2dd4bf] glow-teal',
    'from-[#6366f1] to-[#38bdf8] glow-purple', 'from-[#0ea5e9] to-[#818cf8] glow-sky',
    'from-[#0891b2] to-[#34d399] glow-green', 'from-[#3b82f6] to-[#06b6d4] glow-cyan',
  ]
  const dotColors = ['#2563eb', '#06b6d4', '#6366f1', '#0ea5e9', '#0891b2', '#3b82f6']
  if (!data.length) return <p className="text-sm text-slate-500">No data yet.</p>
  return (
    <div className="flex h-48 items-end gap-3 pt-6">
      {data.map(([label, value], i) => (
        <div key={label} className="group relative flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <span className="chart-tip pointer-events-none absolute -top-6 z-10 flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold opacity-0 transition-all duration-200 group-hover:-translate-y-1 group-hover:opacity-100">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: dotColors[i % dotColors.length] }} />
            {label}: {format(value)}
          </span>
          <span className="text-xs font-bold tabular-nums text-[#0f2a5c] transition-transform duration-200 group-hover:-translate-y-0.5">{format(value)}</span>
          <div className={`bar-glow w-full max-w-12 origin-bottom animate-grow-bar rounded-t-xl bg-gradient-to-t transition-all duration-300 group-hover:brightness-110 ${gradients[i % gradients.length]}`}
            style={{ height: `${Math.max(8, Math.round((value / max) * 118))}px`, animationDelay: `${i * 80}ms` }}
            title={`${label}: ${format(value)}`} />
          <span className="w-full break-words text-center text-[11px] font-medium capitalize leading-tight text-slate-500" title={label}>
            {label}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Horizontal bars — better for long labels such as machine names.
 *  Gradient fill grows in; share of the maximum shown at the right. */
function HBarChart({ data }: { data: [string, number][]; color?: string }) {
  const max = Math.max(1, ...data.map(([, v]) => v))
  if (!data.length) return <p className="text-sm text-slate-500">No data yet.</p>
  return (
    <div className="space-y-4">
      {data.map(([label, value], i) => (
        <div key={label} className="group text-sm" title={`${label}: ${value}`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="min-w-0 font-medium leading-snug text-slate-600">{label}</span>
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

/** AI priority distribution: animated donut sweep, centre total, and
 *  legend hover that highlights the matching segment. */
function AiPriorityChart({ counts }: { counts: Record<string, number> }) {
  const rows: [string, string][] = [
    ['normal', '#10b981'], ['abnormal', '#f59e0b'], ['critical', '#e11d48'],
  ]
  const total = rows.reduce((a, [k]) => a + (counts[k] ?? 0), 0)
  const denom = Math.max(1, total)
  const R = 52
  const C = 2 * Math.PI * R
  const [on, setOn] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true))
    return () => cancelAnimationFrame(t)
  }, [])
  let offset = 0
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative shrink-0">
        <svg viewBox="0 0 140 140" className="h-40 w-40 -rotate-90" role="img"
          aria-label="AI priority distribution">
          <circle cx="70" cy="70" r={R} fill="none" stroke="#e3ecfa" strokeWidth="17" />
          {rows.map(([label, stroke]) => {
            const value = counts[label] ?? 0
            const len = (value / denom) * C
            const seg = (
              <circle key={label} cx="70" cy="70" r={R} fill="none" stroke={stroke}
                strokeWidth={hover === label ? 22 : 17} strokeLinecap="round"
                strokeDasharray={`${on ? Math.max(0, len - 3) : 0} ${C}`}
                strokeDashoffset={-offset}
                className="cursor-pointer transition-all duration-700"
                style={{ opacity: hover && hover !== label ? 0.3 : 1, filter: `drop-shadow(0 2px 3px ${stroke}59)` }}
                onMouseEnter={() => setHover(label)} onMouseLeave={() => setHover(null)}>
                <title>{`${label}: ${value} (${Math.round((value / denom) * 100)}%)`}</title>
              </circle>
            )
            offset += len
            return seg
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold tabular-nums leading-none text-[#0f2a5c]">
            <AnimatedNumber value={hover ? counts[hover] ?? 0 : total} />
          </span>
          <span className="mt-1 text-[11px] font-semibold capitalize text-slate-400">{hover ?? 'AI records'}</span>
        </div>
      </div>
      <ul className="min-w-40 flex-1 space-y-1.5 text-sm">
        {rows.map(([label, stroke]) => (
          <li key={label} onMouseEnter={() => setHover(label)} onMouseLeave={() => setHover(null)}
            className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 transition-all duration-200 ${hover === label ? 'bg-[#eff6ff] shadow-sm' : ''}`}>
            <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: stroke, boxShadow: `0 2px 5px -2px ${stroke}99` }} />
            <span className="capitalize text-slate-600">{label}</span>
            <span className="ml-auto font-bold tabular-nums text-[#0f2a5c]">{counts[label] ?? 0}</span>
            <span className="w-10 text-right text-xs tabular-nums text-slate-400">
              {Math.round(((counts[label] ?? 0) / denom) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Bookings-per-date trend: gradient area, line draws itself in, hover
 *  points enlarge with a value tooltip. */
function TrendChart({ trend }: { trend: { date: string; count: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  if (!trend.length) return <p className="text-sm text-slate-500">No appointments yet.</p>
  const width = 640
  const height = 190
  const pad = 30
  const max = Math.max(1, ...trend.map(p => p.count))
  const step = trend.length > 1 ? (width - pad * 2) / (trend.length - 1) : 0
  const pts = trend.map((p, i) => [
    pad + i * step,
    height - 36 - ((height - 78) * p.count) / max,
  ] as const)
  const line = smoothPath(pts, 14, height - 36)
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${height - 36} L${pts[0][0].toFixed(1)},${height - 36} Z`
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img"
      aria-label="Appointments per date">
      <defs>
        <linearGradient id="trend-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.03" />
        </linearGradient>
        <linearGradient id="trend-line" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map(f => (
        <line key={f} x1={pad} x2={width - pad}
          y1={height - 36 - (height - 78) * f} y2={height - 36 - (height - 78) * f}
          stroke="#e3ecfa" strokeDasharray="3 5" />
      ))}
      <path className="chart-area" d={area} fill="url(#trend-area)" />
      <path className="chart-line line-glow glow-blue" d={line} pathLength={1} fill="none" stroke="url(#trend-line)"
        strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {trend.map((p, i) => (
        <g key={p.date} className="chart-dot" style={{ animationDelay: `${500 + i * 70}ms` }}
          onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
          <circle cx={pts[i][0]} cy={pts[i][1]} r={hover === i ? 15 : 10} fill="transparent" className="cursor-pointer" />
          <circle cx={pts[i][0]} cy={pts[i][1]} r={hover === i ? 6.5 : 4.5} fill="#ffffff"
            stroke="#2563eb" strokeWidth="3" className="pointer-events-none transition-all duration-200">
            <title>{`${fmtDate(p.date)}: ${p.count} appointment(s)`}</title>
          </circle>
          {hover === i && (
            <g className="pointer-events-none">
              <rect x={pts[i][0] - 52} y={pts[i][1] - 42} width="104" height="26" rx="13" className="chart-tip-rect" />
              <circle cx={pts[i][0] - 38} cy={pts[i][1] - 29} r="3.5" fill="#2563eb" />
              <text x={pts[i][0] + 6} y={pts[i][1] - 25} textAnchor="middle" fontSize="11"
                fontWeight="700" className="chart-tip-text">{p.count} · {p.date.slice(5)}</text>
            </g>
          )}
          <text x={pts[i][0]} y={height - 18} textAnchor="middle" fontSize="10.5"
            fontWeight="600" fill="#84a0c4">
            {p.date.slice(5)}
          </text>
        </g>
      ))}
    </svg>
  )
}

/** Department pipeline funnel (appointments -> studies -> final reports),
 *  blue shades narrowing stage by stage, widths animate in. */
function PipelineFunnel({ stages }: { stages: [string, number][] }) {
  const max = Math.max(1, ...stages.map(([, v]) => v))
  const shades = ['from-[#1d4ed8] to-[#2563eb] glow-blue', 'from-[#2563eb] to-[#0ea5e9] glow-sky', 'from-[#06b6d4] to-[#2dd4bf] glow-teal']
  return (
    <div className="space-y-4 py-1">
      {stages.map(([label, value], i) => (
        <div key={label} className="group" title={`${label}: ${value}`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="text-xl font-extrabold tabular-nums leading-none text-[#0f2a5c]"><AnimatedNumber value={value} /></span>
              <span className="whitespace-nowrap text-sm font-semibold text-slate-600">{label}</span>
            </span>
            <span className="shrink-0 text-xs font-bold tabular-nums text-slate-400">
              {Math.round((value / max) * 100)}%
            </span>
          </div>
          <div className="h-9 w-full rounded-2xl bg-[#eef4ff]">
            <div className={`bar-glow h-full origin-left animate-grow-x rounded-2xl bg-gradient-to-r transition-all duration-300 group-hover:brightness-110 ${shades[i % shades.length]}`}
              style={{ width: `${Math.max(value ? 10 : 0, Math.round((value / max) * 100))}%`, animationDelay: `${i * 140}ms` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Phase 1 schema summaries for the Database tab (PK / FK / UNIQUE / derived)
// ---------------------------------------------------------------------------
const SCHEMA: Record<string, string> = {
  users: 'PK user_id · UNIQUE username, email · role CHECK (admin/doctor/technician/patient) · is_active flag',
  patients: 'PK patient_id · FK user_id → users (1:1 profile) · demographics, blood type, allergies, emergency contact',
  doctors: 'PK doctor_id · FK user_id → users (1:1 profile) · specialization, licence number, bio',
  technicians: 'PK technician_id · FK user_id → users (1:1 profile) · shift, certification',
  equipment: 'PK equipment_id · modality, manufacturer/model, room, status (active/maintenance/retired) · usage_count is DERIVED = COUNT(studies)',
  appointments: 'PK appointment_id · FK patient_id, doctor_id, equipment_id, exam_id · UNIQUE(doctor_id, appt_date, appt_time) · UNIQUE(equipment_id, appt_date, appt_time) · must fall inside doctor_schedules hours',
  studies: 'PK study_id · FK appointment_id UNIQUE (1:1 with appointment) · FK equipment_id, technician_id · body part, date, status',
  images: 'PK image_id · FK study_id (many images per study) · file path/format, uploaded_at',
  reports: 'PK report_id · FK study_id UNIQUE (1:1 with study) · FK doctor_id · findings, impression, status draft/final',
  contact_messages: 'PK message_id · sender name/email, subject, message · status unread/read/resolved',
  ai_analyses: 'PK analysis_id · FK study_id (1:1 assist record) · classification, priority normal/abnormal/critical, key findings, confidence',
  chat_sessions: 'PK session_id · FK user_id · topic, started_at (one user, many sessions)',
  chat_messages: 'PK message_id · FK session_id · sender user/assistant, message text, sent_at',
  maintenance: 'PK maintenance_id · FK equipment_id · type, cost, next due date, status scheduled/in_progress/done (in-progress blocks booking)',
  exam_catalog: 'PK exam_id · exam name, modality, body part, price, duration, description, preparation',
  doctor_schedules: 'PK schedule_id · FK doctor_id · UNIQUE(doctor_id, day_of_week) · start/end working hours',
}

/** Columns never shown in the generic table preview. */
const HIDDEN_COLUMNS = ['data_url', 'auth_id', 'signed_url', 'appt_range']

/** Next-step buttons for a maintenance record (scheduled → in progress → done). */
function MaintenanceActions({ ctx, row }: { ctx: Ctx; row: any }) {
  const set = (status: string, label: string) => {
    const res = ctx.update((draft: any) => setMaintenanceStatus(draft, row.maintenance_id, status))
    if (!res?.ok) ctx.flash(res?.error ?? 'Could not update maintenance.', 'error')
    else ctx.flash(`Maintenance #${row.maintenance_id} ${label}.`)
  }
  return (
    <span className="flex flex-nowrap gap-1.5">
      {row.status === 'scheduled' && (
        <button className={btnRowGhost} onClick={() => set('in_progress', 'started — machine blocks booking')}>
          Start work
        </button>
      )}
      {row.status === 'in_progress' && (
        <button className={btnRow} onClick={() => set('done', 'finished — machine active again')}>
          Mark done
        </button>
      )}
      {row.status === 'done' && <span className="text-sm text-slate-400">closed</span>}
    </span>
  )
}

/** Add-maintenance form (same rules as the technician screen). */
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
// Main admin dashboard
// ---------------------------------------------------------------------------
const TABS = [
  'Overview', 'Analytics', 'Appointments', 'Studies & Reports', 'Exams',
  'Equipment & Maintenance', 'Users', 'Contact Inbox', 'Database',
] as const

const blankExam = {
  exam_id: null as number | null, exam_name: '', modality_type: 'CT', body_part: '',
  price: '', duration_min: '20', description: '', preparation: '',
}
const blankEquipment = {
  equipment_id: null as number | null, name: '', modality_type: 'CT', manufacturer: '',
  model: '', room_no: '', status: 'active', installed_year: String(new Date().getFullYear()),
}

export function AdminDash({ ctx, home = false }: { ctx: Ctx; home?: boolean }) {
  const { db } = ctx
  const [tab, setTabState] = useState<(typeof TABS)[number]>(
    () => TABS.find(t => tabSlug(t) === ctx.dashTab) ?? 'Overview')
  /* Tab clicks push #/dashboard/<slug>; Back/Forward restore via ctx.dashTab. */
  const setTab = (t: (typeof TABS)[number]) => { setTabState(t); ctx.setDashTab?.(tabSlug(t)) }
  /* Delete collapse: row folds away, then the delete actually runs;
     if the DB rejects it the row reappears with the error toast. */
  const [collapsing, setCollapsing] = useState<Set<string>>(new Set())
  const collapseThen = (key: string, fn: () => void) => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { fn(); return }
    setCollapsing(prev => new Set(prev).add(key))
    setTimeout(() => {
      fn()
      setCollapsing(prev => { const n = new Set(prev); n.delete(key); return n })
    }, 390)
  }
  const collapseCls = (key: string) => collapsing.has(key) ? 'delete-collapse' : ''
  /* Drag lift: inbox cards reorder locally (visual triage order only) */
  const [inboxOrder, setInboxOrder] = useState<number[]>([])
  const [draggingId, setDraggingId] = useState<number | null>(null)
  useEffect(() => {
    setTabState(TABS.find(t => tabSlug(t) === ctx.dashTab) ?? 'Overview')
  }, [ctx.dashTab])
  // Appointments tab
  const [apptSearch, setApptSearch] = useState('')
  const [apptStatus, setApptStatus] = useState('all')
  const [apptModality, setApptModality] = useState('all')
  // Studies & reports tab
  const [studySearch, setStudySearch] = useState('')
  const [viewReportId, setViewReportId] = useState<number | null>(null)
  // Findings panel lives at the top of the tab; every "View findings"
  // click (even re-clicking the same report) smooth-scrolls to it.
  const [viewReportNonce, setViewReportNonce] = useState(0)
  const findingsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (viewReportId == null) return
    const raf = requestAnimationFrame(() => {
      findingsRef.current?.scrollIntoView({
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      })
    })
    return () => cancelAnimationFrame(raf)
  }, [viewReportId, viewReportNonce])
  // Exams tab
  const [examForm, setExamForm] = useState({ ...blankExam })
  const [examSearch, setExamSearch] = useState('')
  const [examError, setExamError] = useState('')
  // Equipment tab
  const [eqForm, setEqForm] = useState({ ...blankEquipment })
  const [eqError, setEqError] = useState('')
  // Users tab
  const [roleFilter, setRoleFilter] = useState('all')
  const [userSearch, setUserSearch] = useState('')
  const [staffForm, setStaffForm] = useState({ role: 'doctor', full_name: '', username: '', email: '', password: '', specialization: '', shift: 'Morning', phone: '', license_no: '' })
  const [staffError, setStaffError] = useState('')
  // Staff account actions need the service_role key, so they go through
  // api/admin.js, which verifies this caller is an admin server-side.
  const adminApi = async (payload: any) => {
    const token = await accessToken()
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => null)
    // api/admin.js returns { error: <code>, message: <human text> } — show
    // the message, never the code.
    if (!res.ok || data?.ok === false) throw new Error(data?.message || data?.error || 'Admin action failed.')
    await ctx.reload?.()
    return data
  }
  const submitStaff = async () => {
    try {
      await adminApi({ action: 'create_staff', ...staffForm })
    } catch (e: any) { setStaffError(e?.message ?? 'Could not create the staff account.'); return }
    setStaffError('')
    ctx.flash(`Staff account created: ${staffForm.username} (${staffForm.role}). They can sign in now.`)
    setStaffForm({ role: 'doctor', full_name: '', username: '', email: '', password: '', specialization: '', shift: 'Morning', phone: '', license_no: '' })
  }
  // Inbox tab
  const [inboxFilter, setInboxFilter] = useState('all')
  // Database tab
  const [previewTable, setPreviewTable] = useState<string | null>(null)

  const stats = useMemo(() => computeStats(db), [db])
  const sortedAppts = useMemo(
    () => [...db.appointments]
      .sort((a: any, b: any) => (b.appt_date + b.appt_time).localeCompare(a.appt_date + a.appt_time)),
    [db],
  )
  const pendingList = useMemo(
    () => db.studies.filter((s: any) => {
      const r = reportOfStudy(db, s.study_id)
      return !r || r.status !== 'final'
    }),
    [db],
  )
  const unread = db.contact_messages.filter((m: any) => m.status === 'unread')

  const filteredAppts = sortedAppts.filter((a: any) => {
    if (apptStatus !== 'all' && a.status !== apptStatus) return false
    if (apptModality !== 'all' && examOf(db, a)?.modality_type !== apptModality) return false
    const q = apptSearch.trim().toLowerCase()
    if (!q) return true
    const hay = [
      patientOfAppointment(db, a)?.full_name ?? '',
      nameOf(db, 'doctors', 'doctor_id', a.doctor_id),
      examOf(db, a)?.exam_name ?? '',
    ].join(' ').toLowerCase()
    return hay.includes(q)
  })

  const cancelAppt = (appt: any) => {
    const patient = patientOfAppointment(db, appt)?.full_name ?? 'the patient'
    if (!window.confirm(`Cancel the ${fmtDate(appt.appt_date)} ${appt.appt_time} appointment for ${patient}? The doctor and machine slot will be freed.`)) return
    const res = ctx.update((draft: any) => cancelAppointment(draft, appt.appointment_id))
    if (!res?.ok) ctx.flash(res?.error ?? 'Could not cancel the appointment.', 'error')
    else ctx.flash(`Appointment #${appt.appointment_id} cancelled — slot freed.`)
  }

  const filteredStudies = db.studies
    .filter((s: any) => {
      const q = studySearch.trim().toLowerCase()
      if (!q) return true
      const a = apptOfStudy(db, s)
      const hay = [
        a ? patientOfAppointment(db, a)?.full_name ?? '' : '',
        a ? examOf(db, a)?.exam_name ?? '' : '',
        s.body_part, s.status,
      ].join(' ').toLowerCase()
      return hay.includes(q)
    })
    .sort((a: any, b: any) => b.study_date.localeCompare(a.study_date))
  const filteredReports = db.reports
    .filter((r: any) => {
      const q = studySearch.trim().toLowerCase()
      if (!q) return true
      const study = db.studies.find((s: any) => s.study_id === r.study_id)
      const a = study ? apptOfStudy(db, study) : undefined
      const hay = [
        a ? patientOfAppointment(db, a)?.full_name ?? '' : '',
        nameOf(db, 'doctors', 'doctor_id', r.doctor_id),
        r.status, r.impression,
      ].join(' ').toLowerCase()
      return hay.includes(q)
    })
    .sort((a: any, b: any) => b.report_date.localeCompare(a.report_date))
  const viewReport = db.reports.find((r: any) => r.report_id === viewReportId)

  // ---- Exams CRUD ---------------------------------------------------------
  const submitExam = () => {
    if (!examForm.exam_name.trim()) { setExamError('Exam name is required.'); return }
    if (examForm.price === '' || Number(examForm.price) < 0) {
      setExamError('Price must be 0 EGP or more.')
      return
    }
    const res = ctx.update((draft: any) => saveExam(draft, {
      ...examForm, price: Number(examForm.price),
      duration_min: Number(examForm.duration_min) || 15,
    }))
    if (!res?.ok) {
      setExamError(res?.error ?? 'Could not save the exam.')
      ctx.flash(res?.error ?? 'Could not save the exam.', 'error')
      return
    }
    setExamError('')
    setExamForm({ ...blankExam })
    ctx.flash(examForm.exam_id
      ? `Exam "${res.exam.exam_name}" updated — patients now see the new details and price.`
      : `Exam "${res.exam.exam_name}" added to the catalog.`)
  }
  const removeExam = (exam: any) => {
    // Hold-to-confirm button is the confirmation.
    const res = ctx.update((draft: any) => deleteExam(draft, exam.exam_id))
    if (!res?.ok) ctx.flash(res?.error ?? 'Could not delete the exam.', 'error')
    else ctx.flash(`Exam "${exam.exam_name}" deleted.`)
  }
  const shownExams = db.exam_catalog.filter((x: any) => {
    const q = examSearch.trim().toLowerCase()
    return !q || x.exam_name.toLowerCase().includes(q) ||
      x.modality_type.toLowerCase().includes(q) || x.body_part.toLowerCase().includes(q)
  })

  // ---- Equipment CRUD -----------------------------------------------------
  const submitEquipment = () => {
    if (!eqForm.name.trim()) { setEqError('Machine name is required.'); return }
    const res = ctx.update((draft: any) => saveEquipment(draft, {
      ...eqForm, installed_year: Number(eqForm.installed_year) || new Date().getFullYear(),
    }))
    if (!res?.ok) {
      setEqError(res?.error ?? 'Could not save the equipment.')
      ctx.flash(res?.error ?? 'Could not save the equipment.', 'error')
      return
    }
    setEqError('')
    setEqForm({ ...blankEquipment })
    ctx.flash(eqForm.equipment_id
      ? `${res.equipment.name} updated.`
      : `${res.equipment.name} added to the fleet.`)
  }
  const removeEquipment = (eq: any) => {
    // Hold-to-confirm button is the confirmation.
    const res = ctx.update((draft: any) => deleteEquipment(draft, eq.equipment_id))
    if (!res?.ok) ctx.flash(res?.error ?? 'Could not delete the equipment.', 'error')
    else ctx.flash(`${eq.name} deleted.`)
  }

  // ---- Users --------------------------------------------------------------
  const shownUsers = db.users.filter((u: any) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false
    const q = userSearch.trim().toLowerCase()
    if (!q) return true
    const profileName = profileOf(db, u)?.full_name ?? ''
    return u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) ||
      profileName.toLowerCase().includes(q)
  })
  const toggleUser = async (u: any) => {
    const next = u.is_active === false
    try { await adminApi({ action: 'set_active', user_id: u.user_id, is_active: next }) }
    catch (e: any) { ctx.flash(e?.message ?? 'Could not change the account state.', 'error'); return }
    ctx.flash(next
      ? `Account ${u.username} reactivated — they can sign in again.`
      : `Account ${u.username} deactivated — sign-in is now blocked.`)
  }
  const removeUser = async (u: any) => {
    // Hold-to-confirm button is the confirmation.
    try { await adminApi({ action: 'delete_user', user_id: u.user_id }) }
    catch (e: any) { ctx.flash(e?.message ?? 'Could not delete the account.', 'error'); return }
    ctx.flash(`Account ${u.username} deleted.`)
  }

  // ---- Contact inbox ------------------------------------------------------
  const shownMessages = [...db.contact_messages]
    .filter((m: any) => inboxFilter === 'all' || m.status === inboxFilter)
    .sort((a: any, b: any) => {
      const ia = inboxOrder.indexOf(a.message_id)
      const ib = inboxOrder.indexOf(b.message_id)
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
      return b.sent_at.localeCompare(a.sent_at)
    })
  const setMessage = (m: any, status: string, label: string) => {
    const res = ctx.update((draft: any) => setContactStatus(draft, m.message_id, status))
    if (!res?.ok) ctx.flash(res?.error ?? 'Could not update the message.', 'error')
    else ctx.flash(`Message from ${m.sender_name} marked ${label}.`)
  }

  // ---- Database reload (data lives in Postgres now) ----------------------
  const resetDemo = () => { ctx.reload?.(); ctx.flash('Data reloaded from the database.') }

  const notifItems: NotifItem[] = [
    ...unread.slice(0, 8).map((m: any) => ({
      id: `msg-${m.message_id}-unread`, view: 'Contact Inbox',
      title: 'Unread contact message', text: `${m.subject} — ${m.sender_name}`,
      time: m.sent_at, status: m.status,
    })),
    ...pendingList.slice(0, 8).map((s: any) => {
      const a = apptOfStudy(db, s)
      const ai = aiOfStudy(db, s.study_id)
      return {
        id: `pending-${s.study_id}`, view: 'Studies & Reports',
        title: ai?.priority === 'critical' ? 'Critical study pending report' : 'Study pending report',
        text: `${a ? patientOfAppointment(db, a)?.full_name : 'Patient'} · ${a ? examOf(db, a)?.exam_name : s.body_part} · ${fmtDate(s.study_date)}`,
        time: s.study_date, status: s.status,
      }
    }),
    ...sortedAppts.slice(0, 8).map((a: any) => ({
      id: `appt-${a.appointment_id}-${a.status}`, view: 'Appointments',
      title: a.status === 'cancelled' ? 'Appointment cancelled' : 'Appointment booked',
      text: `${patientOfAppointment(db, a)?.full_name ?? 'Patient'} · ${examOf(db, a)?.exam_name ?? ''} on ${fmtDate(a.appt_date)} at ${a.appt_time}.`,
      time: a.appt_date, status: a.status,
    })),
    ...db.maintenance.filter((m: any) => m.status !== 'done').slice(0, 6).map((m: any) => ({
      id: `maint-${m.maintenance_id}-${m.status}`, view: 'Equipment & Maintenance',
      title: 'Maintenance open',
      text: `${nameOf(db, 'equipment', 'equipment_id', m.equipment_id)} · ${String(m.status).replace(/_/g, ' ')} · ${fmtDate(m.maintenance_date)}`,
      time: m.maintenance_date, status: m.status,
    })),
  ].sort((x, y) => String(y.time).localeCompare(String(x.time))).slice(0, 20)

  const tabBadges: Record<string, number> = {
    'Studies & Reports': stats.pendingReports,
    'Contact Inbox': stats.unreadContacts,
  }

  return (
    <div className="space-y-6">
      <div>
        <WelcomeBanner title={home ? "Admin home" : "Department administration"}
          text="Today's bookings, studies and reports across the department."
          action={<>
            <NotificationBell items={notifItems}
              tables={['appointments', 'studies', 'reports', 'contact_messages', 'maintenance']}
              channelKey="admin" reload={ctx.reload}
              onNavigate={(v) => setTab(v as (typeof TABS)[number])} />
            <button className="inline-flex min-h-[44px] items-center justify-center gap-2 btn-on-gradient rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift active:scale-[.97]" onClick={() => ctx.go('chat')}>Assistant chat</button>
            <button className="inline-flex min-h-[44px] items-center justify-center gap-2 btn-on-gradient rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift active:scale-[.97]" onClick={() => ctx.go('exams')}>Public exam catalog</button></>} />
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <DashNav dark label="Admin sections" active={tab} onSelect={(k) => setTab(k as (typeof TABS)[number])}
          items={TABS.map(name => ({ key: name, label: name, badge: tabBadges[name] || 0 }))} />
        <ViewShell viewKey={tab}>

      {/* ------------------------------- Overview ------------------------------ */}
      {tab === 'Overview' && (
        <div className="grid items-start gap-8 min-[1400px]:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-8">
            <div className="stagger grid grid-cols-2 gap-4 sm:gap-6 xl:grid-cols-4">
              <StatCard label="Revenue (booked + completed)" value={money(stats.revenue)}
                sub="cancelled appointments excluded" />
              <StatCard label="Appointments" value={stats.appointments} sub={`${stats.patients} patients · ${stats.doctors} doctors`} />
              <StatCard label="Pending reports" value={stats.pendingReports}
                sub="studies awaiting a final report" />
              <StatCard label="Unread contact messages" value={stats.unreadContacts}
                sub="waiting in the inbox" />
            </div>
            <div className="stagger grid gap-8 lg:grid-cols-2">
              <CirclesViz title="Department pipeline" subtitle="Appointments become studies, studies become signed reports"
                items={[
                  { label: 'Appointments', value: stats.appointments },
                  { label: 'Studies', value: stats.studies },
                  { label: 'Final reports', value: stats.finalReports },
                ]} />
              <HealthCard title="Report completion"
                pct={stats.studies ? (stats.finalReports / stats.studies) * 100 : 100}
                label={`${stats.finalReports} of ${stats.studies} studies signed · ${stats.pendingReports} pending`}
                series={stats.bookingsTrend.map((p: any) => p.count)}
                onClick={() => setTab('Analytics')} />
            </div>
            <div className="stagger grid gap-6 sm:grid-cols-2">
              <ShortcutTile title="Analytics" summary="Charts, funnel, trend and equipment usage" onClick={() => setTab('Analytics')} />
              <ShortcutTile title="Appointments" summary={`${stats.appointments} total · search and manage`} onClick={() => setTab('Appointments')} />
              <ShortcutTile title="Studies & Reports" summary={`${stats.studies} studies · ${stats.pendingReports} pending reports`} count={stats.pendingReports} onClick={() => setTab('Studies & Reports')} />
              <ShortcutTile title="Exams" summary={`${db.exam_catalog.length} exams in the catalog`} onClick={() => setTab('Exams')} />
              <ShortcutTile title="Equipment & Maintenance" summary={`${stats.openMaintenance} open maintenance · ${money(stats.maintenanceCost)} total cost`} count={stats.openMaintenance} onClick={() => setTab('Equipment & Maintenance')} />
              <ShortcutTile title="Users" summary={`${stats.patients} patients · ${stats.doctors} doctors · ${stats.technicians} technicians`} onClick={() => setTab('Users')} />
              <ShortcutTile title="Contact Inbox" summary={`${stats.unreadContacts} unread messages`} count={stats.unreadContacts} onClick={() => setTab('Contact Inbox')} />
              <ShortcutTile title="Database" summary="Browse the 16 Phase 1 tables" onClick={() => setTab('Database')} />
            </div>
          </div>
          <div className="stagger space-y-8">
            <ActivityRail title="Recent activity" subtitle="Latest appointments, messages and alerts"
              emptyText="Bookings and messages will appear here."
              actionLabel="Analytics" onAction={() => setTab('Analytics')}
              items={notifItems.slice(0, 6).map(n => ({
                id: n.id, title: n.title, sub: n.text, status: n.status, time: n.time,
                onClick: () => setTab(n.view as (typeof TABS)[number]),
              }))} />
            <UpcomingList title="Recent appointments" subtitle="Latest dates first"
              emptyText="Bookings will appear here."
              actionLabel="Manage" onAction={() => setTab('Appointments')}
              items={sortedAppts.slice(0, 4).map((a: any) => ({
                id: `r-${a.appointment_id}`,
                dateLabel: fmtDate(a.appt_date).replace(/^\w+, /, ''),
                title: patientOfAppointment(db, a)?.full_name ?? 'Patient',
                sub: `${a.appt_time} · ${examOf(db, a)?.exam_name ?? ''} · ${nameOf(db, 'equipment', 'equipment_id', a.equipment_id)}`,
                status: a.status, onClick: () => setTab('Appointments'),
              }))} />
            <QuickAction title="Department team" summary="Doctors and technicians on the roster"
              people={[...db.doctors.map((d: any) => d.full_name), ...db.technicians.map((x: any) => x.full_name)]}
              buttonLabel="Manage users" onClick={() => setTab('Users')} />
          </div>
        </div>
      )}

      {/* ------------------------------- Analytics ------------------------------ */}
      {tab === 'Analytics' && (
        <div className="space-y-8">
          <div className="stagger grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-4">
            <StatCard label="Revenue (booked + completed)" value={money(stats.revenue)}
              sub="cancelled appointments excluded" />
            <StatCard label="Completed revenue" value={money(stats.completedRevenue)}
              sub="performed visits only" />
            <StatCard label="Pending reports" value={stats.pendingReports}
              sub="studies awaiting a final report" />
            <StatCard label="Unread contact messages" value={stats.unreadContacts}
              sub="waiting in the inbox" />
          </div>

          <div className="stagger grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-4">
            <StatCard label="Patients" value={stats.patients} />
            <StatCard label="Doctors" value={stats.doctors} />
            <StatCard label="Technicians" value={stats.technicians} />
            <StatCard label="Appointments" value={stats.appointments} />
            <StatCard label="Studies" value={stats.studies} />
            <StatCard label="Final reports" value={stats.finalReports}
              sub={`of ${stats.reports} reports written`} />
            <StatCard label="Open maintenance" value={stats.openMaintenance}
              sub="scheduled or in progress" />
            <StatCard label="Maintenance cost" value={money(stats.maintenanceCost)}
              sub="all records, all machines" />
          </div>

          <div className="stagger grid items-start gap-8 lg:grid-cols-2 [&>section:nth-child(3)]:lg:col-span-2 [&>section:nth-child(7)]:lg:col-span-2">
            <Card title="Appointments by status" subtitle="Booked, completed and cancelled visits">
              <BarChart data={Object.entries(stats.byStatus) as [string, number][]} />
            </Card>
            <Card title="Appointments by modality" subtitle="Demand per imaging modality">
              <BarChart data={Object.entries(stats.byModality) as [string, number][]}
                color="bg-teal-500" />
            </Card>
            <Card title="Revenue by modality" subtitle="Booked + completed appointments, catalog prices">
              <BarChart data={Object.entries(stats.revenueByModality) as [string, number][]}
                format={v => money(v)} color="bg-teal-400" />
            </Card>
            <Card title="AI priority distribution"
              subtitle="Assist records only — normal, abnormal and critical flags">
              <AiPriorityChart counts={stats.aiPriority} />
            </Card>
            <Card title="Equipment usage" subtitle="Derived usage_count: studies performed per machine">
              <HBarChart data={stats.equipmentUsage.map((e: any) =>
                [`${e.name} (${e.status})`, e.usage] as [string, number])} />
            </Card>
            <Card title="Department pipeline" subtitle="Appointments become studies, studies become signed reports">
              <PipelineFunnel stages={[
                ['Appointments', stats.appointments],
                ['Studies', stats.studies],
                ['Final reports', stats.finalReports],
              ]} />
            </Card>
            <Card title="Bookings trend" subtitle="Appointments per date (month-day)">
              <TrendChart trend={stats.bookingsTrend} />
            </Card>
          </div>

          <div className="stagger grid items-start gap-8 lg:grid-cols-2">
            <Card title="Maintenance alerts" subtitle="Open work and machines that cannot be booked"
              action={<button className={btnGhost} onClick={() => setTab('Equipment & Maintenance')}>Equipment & maintenance</button>}>
              {db.maintenance.filter((m: any) => m.status !== 'done').length === 0 &&
               db.equipment.filter((e: any) => e.status !== 'active').length === 0
                ? <Empty title="No maintenance alerts" text="All machines are active and no work is open." />
                : <div className="space-y-2 text-sm">
                    {db.equipment.filter((e: any) => e.status !== 'active').map((e: any) => (
                      <p key={e.equipment_id} className="rounded-xl border border-[#e11d48]/40 bg-[#fff1f2] px-3 py-2">
                        <span className="font-semibold">{e.name}</span> is {e.status} and cannot be booked.
                      </p>))}
                    {db.maintenance.filter((m: any) => m.status !== 'done').slice(0, 5).map((m: any) => (
                      <p key={m.maintenance_id} className="rounded-2xl border border-[#e3ecfa] bg-[#f4f8ff] p-3 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#eff6ff] hover:shadow-card">
                        <span className="font-medium">{nameOf(db, 'equipment', 'equipment_id', m.equipment_id)}</span>
                        <span className="text-slate-500"> · {String(m.status).replace(/_/g, ' ')} · {fmtDate(m.maintenance_date)}</span>
                      </p>))}
                  </div>}
            </Card>
            <Card title="Recent appointments" subtitle="Latest dates first"
              action={<button className={btnGhost} onClick={() => setTab('Appointments')}>Manage</button>}>
              {sortedAppts.length === 0
                ? <Empty title="No appointments" text="Bookings will appear here." />
                : <ul className="divide-y divide-[#eef4ff]">
                    {sortedAppts.slice(0, 5).map((a: any) => (
                      <li key={a.appointment_id} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
                        <span className="chip-date shrink-0 rounded-xl px-2.5 py-1.5 text-center text-[11px] font-extrabold leading-tight">
                          {fmtDate(a.appt_date).replace(/^\w+, /, '')}
                          <span className="block font-semibold text-[#2563eb]/70">{a.appt_time}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold leading-snug text-[#0f2a5c]">
                            {patientOfAppointment(db, a)?.full_name ?? 'Patient'}
                          </span>
                          <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                            {nameOf(db, 'doctors', 'doctor_id', a.doctor_id)} · {examOf(db, a)?.exam_name ?? ''} · {nameOf(db, 'equipment', 'equipment_id', a.equipment_id)}
                          </span>
                        </span>
                        <StatusBadge status={a.status} />
                      </li>
                    ))}
                  </ul>}
            </Card>
            <Card title="Pending reports" subtitle="Studies without a final report"
              action={<button className={btnGhost} onClick={() => setTab('Studies & Reports')}>View studies</button>}>
              {pendingList.length === 0 ? (
                <Empty title="All reported" text="Every study has a final report." />
              ) : (
                <div className="space-y-2 text-sm">
                  {pendingList.slice(0, 5).map((s: any) => {
                    const a = apptOfStudy(db, s)
                    const ai = aiOfStudy(db, s.study_id)
                    return (
                      <div key={s.study_id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#e3ecfa] bg-[#f4f8ff] p-3 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#eff6ff] hover:shadow-card">
                        {ai && <PriorityBadge priority={ai.priority} />}
                        <span className="font-medium text-[#0f2a5c]">
                          {a ? patientOfAppointment(db, a)?.full_name : 'Patient'}
                        </span>
                        <span className="text-slate-500">
                          {a ? examOf(db, a)?.exam_name : ''} · {fmtDate(s.study_date)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
            <Card title="Unread contact messages" subtitle="From the public contact form"
              action={<button className={btnGhost} onClick={() => setTab('Contact Inbox')}>Open inbox</button>}>
              {unread.length === 0 ? (
                <Empty title="Inbox zero" text="No unread messages right now." />
              ) : (
                <div className="space-y-2 text-sm">
                  {unread.slice(0, 5).map((m: any) => (
                    <div key={m.message_id} className="rounded-2xl border border-[#e3ecfa] bg-[#f4f8ff] p-3 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#eff6ff] hover:shadow-card">
                      <p className="font-medium text-[#0f2a5c]">{m.subject}</p>
                      <p className="text-slate-500">{m.sender_name} · {fmtDate(m.sent_at)}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* ----------------------------- Appointments ---------------------------- */}
      {tab === 'Appointments' && (
        <Card title="All appointments" subtitle="Search patient, doctor or exam; cancel frees the slot">
          <div className="mb-4 flex flex-wrap gap-3">
            <SearchExpand value={apptSearch} onChange={setApptSearch}
              placeholder="Search patient, doctor or exam…" ariaLabel="Search appointments" />
            <select className={`${inputCls} max-w-[180px]`} value={apptStatus}
              onChange={e => setApptStatus(e.target.value)} aria-label="Filter by status">
              <option value="all">All statuses</option>
              <option value="booked">Booked</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select className={`${inputCls} max-w-[180px]`} value={apptModality}
              onChange={e => setApptModality(e.target.value)} aria-label="Filter by modality">
              <option value="all">All modalities</option>
              {MODALITIES.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          {filteredAppts.length === 0 ? (
            <Empty title="No appointments match"
              text="Try another search or filter."
              action={<button className={btnGhost}
                onClick={() => { setApptSearch(''); setApptStatus('all'); setApptModality('all') }}>
                Reset filters</button>} />
          ) : (
            <ApptTable db={db} appts={filteredAppts}
              actions={(appt: any) => appt.status === 'booked'
                ? <button className={btnRowDanger} onClick={() => cancelAppt(appt)}>Cancel</button>
                : <span className="text-sm text-slate-400">—</span>} />
          )}
        </Card>
      )}

      {/* --------------------------- Studies & reports ------------------------- */}
      {tab === 'Studies & Reports' && (
        <div className="space-y-6">
          {/* Findings panel: opened from the reports table below, the page
              smooth-scrolls up to it (scroll-mt clears the sticky navbar). */}
          {viewReport && (() => {
            const study = db.studies.find((s: any) => s.study_id === viewReport.study_id)
            const a = study ? apptOfStudy(db, study) : undefined
            const patient = a ? patientOfAppointment(db, a) : undefined
            const ai = study ? aiOfStudy(db, study.study_id) : undefined
            return (
              <div ref={findingsRef} className="animate-pop scroll-mt-28">
                <Card title={`Report #${viewReport.report_id} — ${patient?.full_name ?? 'Patient'}`}
                  action={
                    <button type="button" onClick={() => setViewReportId(null)} aria-label="Close findings"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-[#eff6ff] hover:text-[#1d4ed8]">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  }>
                  <div className="space-y-3 text-sm text-slate-700">
                    <p>
                      {a ? examOf(db, a)?.exam_name : 'Study'} · study #{viewReport.study_id} ·{' '}
                      doctor {nameOf(db, 'doctors', 'doctor_id', viewReport.doctor_id)} ·{' '}
                      {fmtDate(viewReport.report_date)}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Badge tone={viewReport.status === 'final' ? 'green' : 'amber'}>
                        {viewReport.status}
                      </Badge>
                      {ai && <PriorityBadge priority={ai.priority} />}
                    </div>
                    <div>
                      <p className="font-semibold text-[#0f2a5c]">Findings</p>
                      <p>{viewReport.findings}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#0f2a5c]">Impression</p>
                      <p>{viewReport.impression}</p>
                    </div>
                    {ai && (
                      <p className="rounded-xl border border-teal-100 bg-teal-50/60 px-3 py-2">
                        AI assist: {ai.classification} — {ai.key_findings}
                        {ai.confidence != null && Number.isFinite(Number(ai.confidence))
                          ? <> ({Math.round(Number(ai.confidence) * 100)}% confidence; assist only, not a diagnosis)</>
                          : <> (assist only, not a diagnosis)</>}
                      </p>
                    )}
                    <button className={btnGhost} onClick={() => setViewReportId(null)}>Close</button>
                  </div>
                </Card>
              </div>
            )
          })()}
          <Card title="Studies & reports"
            subtitle="One search covers both tables — patient, exam, doctor or impression">
            <input className={`${inputCls} max-w-md`} value={studySearch}
              onChange={e => setStudySearch(e.target.value)}
              placeholder="Search studies and reports…" aria-label="Search studies and reports" />
          </Card>
          <Card title={`Studies (${filteredStudies.length})`}
            subtitle="Performed imaging, with AI priority and report state">
            {filteredStudies.length === 0 ? (
              <Empty title="No studies match" text="Try another search." />
            ) : (
              <Table
                head={['Study', 'Patient', 'Exam', 'Machine', 'Technician', 'Date', 'Status', 'AI priority', 'Report']}
                rows={filteredStudies.map((s: any) => {
                  const a = apptOfStudy(db, s)
                  const ai = aiOfStudy(db, s.study_id)
                  const report = reportOfStudy(db, s.study_id)
                  return [
                    `#${s.study_id}`,
                    <span key="p" className="whitespace-nowrap font-medium text-slate-800">{a ? patientOfAppointment(db, a)?.full_name ?? '—' : '—'}</span>,
                    a ? examOf(db, a)?.exam_name ?? '—' : '—',
                    <span key="m" className="whitespace-nowrap">{nameOf(db, 'equipment', 'equipment_id', s.equipment_id)}</span>,
                    <span key="t" className="whitespace-nowrap">{nameOf(db, 'technicians', 'technician_id', s.technician_id)}</span>,
                    <span key="d" className="whitespace-nowrap">{fmtDate(s.study_date)}</span>,
                    <StatusBadge key="st" status={s.status} />,
                    ai ? <PriorityBadge key="ai" priority={ai.priority} /> : '—',
                    report ? report.status : 'awaiting',
                  ]
                })}
              />
            )}
          </Card>
          <Card title={`Reports (${filteredReports.length})`}
            subtitle="Doctor reports — open one to read findings and impression">
            {filteredReports.length === 0 ? (
              <Empty title="No reports match" text="Try another search." />
            ) : (
              <Table
                head={['Report', 'Patient', 'Doctor', 'Status', 'Date', '']}
                rows={filteredReports.map((r: any) => {
                  const study = db.studies.find((s: any) => s.study_id === r.study_id)
                  const a = study ? apptOfStudy(db, study) : undefined
                  return [
                    `#${r.report_id}`,
                    <span key="p" className="whitespace-nowrap font-medium text-slate-800">{a ? patientOfAppointment(db, a)?.full_name ?? '—' : '—'}</span>,
                    <span key="dr" className="whitespace-nowrap">{nameOf(db, 'doctors', 'doctor_id', r.doctor_id)}</span>,
                    <Badge key="st" tone={r.status === 'final' ? 'green' : 'amber'}>{r.status}</Badge>,
                    <span key="d" className="whitespace-nowrap">{fmtDate(r.report_date)}</span>,
                    <button key="view" className={btnRowGhost}
                      onClick={() => { setViewReportId(r.report_id); setViewReportNonce(n => n + 1) }}>
                      View findings
                    </button>,
                  ]
                })}
              />
            )}
          </Card>
        </div>
      )}

      {/* --------------------------------- Exams ------------------------------- */}
      {tab === 'Exams' && (
        <div className="space-y-6">
          <Card title={examForm.exam_id ? `Edit exam #${examForm.exam_id}` : 'Add exam to catalog'}
            subtitle="Patients book from this catalog — price and preparation show before they confirm">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Exam name">
                <input className={inputCls} value={examForm.exam_name}
                  onChange={e => setExamForm({ ...examForm, exam_name: e.target.value })}
                  placeholder="e.g. CT Head without contrast" />
              </Field>
              <Field label="Modality">
                <select className={inputCls} value={examForm.modality_type}
                  onChange={e => setExamForm({ ...examForm, modality_type: e.target.value })}>
                  {MODALITIES.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Body part">
                <input className={inputCls} value={examForm.body_part}
                  onChange={e => setExamForm({ ...examForm, body_part: e.target.value })}
                  placeholder="e.g. Head" />
              </Field>
              <Field label="Price (EGP)">
                <input type="number" min="0" className={inputCls} value={examForm.price}
                  onChange={e => setExamForm({ ...examForm, price: e.target.value })} placeholder="0" />
              </Field>
              <Field label="Duration (minutes)">
                <input type="number" min="1" className={inputCls} value={examForm.duration_min}
                  onChange={e => setExamForm({ ...examForm, duration_min: e.target.value })} />
              </Field>
              <Field label="Description">
                <input className={inputCls} value={examForm.description}
                  onChange={e => setExamForm({ ...examForm, description: e.target.value })}
                  placeholder="What this exam assesses" />
              </Field>
            </div>
            <div className="mt-3">
              <Field label="Preparation instructions">
                <textarea className={inputCls} rows={2} value={examForm.preparation}
                  onChange={e => setExamForm({ ...examForm, preparation: e.target.value })}
                  placeholder="Fasting, metal removal, bladder filling…" />
              </Field>
            </div>
            {examError && <p className="mt-3 text-sm font-medium text-red-600">{examError}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button className={btnCls} onClick={submitExam}>
                {examForm.exam_id ? 'Save exam changes' : 'Add exam'}
              </button>
              {examForm.exam_id && (
                <button className={btnGhost}
                  onClick={() => { setExamForm({ ...blankExam }); setExamError('') }}>
                  Cancel editing
                </button>
              )}
            </div>
          </Card>

          <Card title={`Exam catalog (${shownExams.length})`}
            subtitle="Deleting an exam that appointments already use is rejected by the foreign key">
            <input className={`${inputCls} mb-4 max-w-xs`} value={examSearch}
              onChange={e => setExamSearch(e.target.value)}
              placeholder="Search exams…" aria-label="Search exams" />
            {shownExams.length === 0 ? (
              <Empty title="No exams match" text="Try another search, or add a new exam above." />
            ) : (
              <Table rowClassName={(i) => collapseCls(`exam-${shownExams[i]?.exam_id}`)}
                head={['Exam', 'Modality', 'Body part', 'Price', 'Duration', 'Preparation', '']}
                rows={shownExams.map((x: any) => [
                  <span key="n" className="font-medium text-slate-800">{x.exam_name}</span>, x.modality_type, x.body_part, <span key="pr" className="whitespace-nowrap">{money(x.price)}</span>,
                  `${x.duration_min} min`, x.preparation,
                  <span key="act" className="flex flex-nowrap gap-2">
                    <button className={btnRowGhost} onClick={() => {
                      setExamForm({
                        exam_id: x.exam_id, exam_name: x.exam_name,
                        modality_type: x.modality_type, body_part: x.body_part,
                        price: String(x.price), duration_min: String(x.duration_min),
                        description: x.description, preparation: x.preparation,
                      })
                      setExamError('')
                    }}>Edit</button>
                    <HoldToConfirm label="Hold to delete" holdLabel="Deleting…" className={btnRowDanger} onConfirm={() => collapseThen(`exam-${x.exam_id}`, () => removeExam(x))} title={`Press and hold to delete "${x.exam_name}" from the exam catalog`} />
                  </span>,
                ])}
              />
            )}
          </Card>
        </div>
      )}

      {/* ------------------------- Equipment & maintenance --------------------- */}
      {tab === 'Equipment & Maintenance' && (
        <div className="space-y-6">
          <Card title={eqForm.equipment_id ? `Edit machine #${eqForm.equipment_id}` : 'Add machine'}
            subtitle="Only active machines whose modality matches the exam can be booked">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Machine name">
                <input className={inputCls} value={eqForm.name}
                  onChange={e => setEqForm({ ...eqForm, name: e.target.value })}
                  placeholder="e.g. CT Scanner 3" />
              </Field>
              <Field label="Modality">
                <select className={inputCls} value={eqForm.modality_type}
                  onChange={e => setEqForm({ ...eqForm, modality_type: e.target.value })}>
                  {MODALITIES.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <select className={inputCls} value={eqForm.status}
                  onChange={e => setEqForm({ ...eqForm, status: e.target.value })}>
                  <option value="active">Active</option>
                  <option value="maintenance">Maintenance (not bookable)</option>
                  <option value="retired">Retired (not bookable)</option>
                </select>
              </Field>
              <Field label="Manufacturer">
                <input className={inputCls} value={eqForm.manufacturer}
                  onChange={e => setEqForm({ ...eqForm, manufacturer: e.target.value })}
                  placeholder="e.g. Siemens" />
              </Field>
              <Field label="Model">
                <input className={inputCls} value={eqForm.model}
                  onChange={e => setEqForm({ ...eqForm, model: e.target.value })}
                  placeholder="e.g. SOMATOM go.Now" />
              </Field>
              <Field label="Room">
                <input className={inputCls} value={eqForm.room_no}
                  onChange={e => setEqForm({ ...eqForm, room_no: e.target.value })}
                  placeholder="e.g. R-108" />
              </Field>
              <Field label="Installed year">
                <input type="number" className={inputCls} value={eqForm.installed_year}
                  onChange={e => setEqForm({ ...eqForm, installed_year: e.target.value })} />
              </Field>
            </div>
            {eqError && <p className="mt-3 text-sm font-medium text-red-600">{eqError}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button className={btnCls} onClick={submitEquipment}>
                {eqForm.equipment_id ? 'Save machine changes' : 'Add machine'}
              </button>
              {eqForm.equipment_id && (
                <button className={btnGhost}
                  onClick={() => { setEqForm({ ...blankEquipment }); setEqError('') }}>
                  Cancel editing
                </button>
              )}
            </div>
          </Card>

          <Card title="Equipment fleet"
            subtitle="Usage is the derived count of studies; machines in use cannot be deleted">
            <Table rowClassName={(i) => collapseCls(`eq-${db.equipment[i]?.equipment_id}`)}
              head={['Machine', 'Modality', 'Manufacturer / model', 'Room', 'Installed', 'Status', 'Studies (usage)', '']}
              rows={db.equipment.map((e: any) => [
                <span key="n" className="whitespace-nowrap font-medium text-slate-800">{e.name}</span>, e.modality_type, `${e.manufacturer} ${e.model}`.trim(), e.room_no,
                e.installed_year,
                <StatusBadge key="st" status={e.status} />,
                usageCount(db, e.equipment_id),
                <span key="act" className="flex flex-nowrap gap-2">
                  <button className={btnRowGhost} onClick={() => {
                    setEqForm({
                      equipment_id: e.equipment_id, name: e.name,
                      modality_type: e.modality_type, manufacturer: e.manufacturer,
                      model: e.model, room_no: e.room_no, status: e.status,
                      installed_year: String(e.installed_year),
                    })
                    setEqError('')
                  }}>Edit</button>
                  <HoldToConfirm label="Hold to delete" holdLabel="Deleting…" className={btnRowDanger} onConfirm={() => collapseThen(`eq-${e.equipment_id}`, () => removeEquipment(e))} title={`Press and hold to delete ${e.name} from the equipment list`} />
                </span>,
              ])}
            />
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Log maintenance"
              subtitle="Starting work blocks booking on that machine until it is marked done">
              <MaintenanceForm ctx={ctx} />
            </Card>
            <Card title="Maintenance records" subtitle="Scheduled → in progress → done">
              {db.maintenance.length === 0 ? (
                <Empty title="No maintenance records" text="Log the first record with the form." />
              ) : (
                <div className="space-y-3">
                  {[...db.maintenance]
                    .sort((a: any, b: any) => b.maintenance_date.localeCompare(a.maintenance_date))
                    .map((m: any) => (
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
                          {m.cost > 0 && <> · cost {money(m.cost)}</>}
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

      {/* --------------------------------- Users ------------------------------- */}
      {tab === 'Users' && (
        <Card title="User accounts"
          subtitle="Staff accounts (doctors, technicians, admin) are managed here; patients self-register. Deactivating blocks sign-in; seeded accounts cannot be deleted.">
          <div className="mb-5 rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
            <h3 className="mb-1 font-bold text-[#0f2a5c]">Create staff account</h3>
            <p className="mb-3 text-sm text-slate-600">Doctors and technicians do not self-register — the admin creates their account and 1:1 profile here. A new doctor then adds working hours from their own Schedule tab.</p>
            {staffError && <p className="mb-3 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{staffError}</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Role"><select className={inputCls} value={staffForm.role} onChange={e => setStaffForm({ ...staffForm, role: e.target.value })}><option value="doctor">Doctor</option><option value="technician">Technician</option></select></Field>
              <Field label="Full name"><input className={inputCls} value={staffForm.full_name} onChange={e => setStaffForm({ ...staffForm, full_name: e.target.value })} placeholder="Dr. … / name" /></Field>
              <Field label="Username"><input className={inputCls} value={staffForm.username} onChange={e => setStaffForm({ ...staffForm, username: e.target.value })} placeholder="dr.name" /></Field>
              <Field label="Email"><input className={inputCls} type="email" value={staffForm.email} onChange={e => setStaffForm({ ...staffForm, email: e.target.value })} /></Field>
              <Field label="Temporary password" hint="At least 8 characters."><input className={inputCls} type="password" value={staffForm.password} onChange={e => setStaffForm({ ...staffForm, password: e.target.value })} /></Field>
              {staffForm.role === 'doctor' ? (<>
                <Field label="Specialization"><input className={inputCls} value={staffForm.specialization} onChange={e => setStaffForm({ ...staffForm, specialization: e.target.value })} placeholder="Diagnostic Radiology" /></Field>
                <Field label="Licence no. (optional)"><input className={inputCls} value={staffForm.license_no} onChange={e => setStaffForm({ ...staffForm, license_no: e.target.value })} placeholder="Auto-generated if empty" /></Field>
              </>) : (
                <Field label="Shift"><select className={inputCls} value={staffForm.shift} onChange={e => setStaffForm({ ...staffForm, shift: e.target.value })}><option>Morning</option><option>Evening</option><option>Night</option></select></Field>
              )}
              <Field label="Phone"><input className={inputCls} value={staffForm.phone} onChange={e => setStaffForm({ ...staffForm, phone: e.target.value })} /></Field>
            </div>
            <button className={`${btnCls} mt-3`} onClick={submitStaff}>Create staff account</button>
          </div>
          <div className="mb-4 flex flex-wrap gap-3">
            <input className={`${inputCls} max-w-xs`} value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
              placeholder="Search username, email or name…" aria-label="Search users" />
            <select className={`${inputCls} max-w-[180px]`} value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)} aria-label="Filter by role">
              <option value="all">All roles</option>
              <option value="admin">Admin</option>
              <option value="doctor">Doctors</option>
              <option value="technician">Technicians</option>
              <option value="patient">Patients</option>
            </select>
          </div>
          {shownUsers.length === 0 ? (
            <Empty title="No users match" text="Try another search or role filter." />
          ) : (
            <Table rowClassName={(i) => collapseCls(`user-${shownUsers[i]?.user_id}`)}
              head={['Username', 'Email', 'Role', 'Profile name', 'Created', 'State', '']}
              rows={shownUsers.map((u: any) => [
                <span key="u" className="font-medium text-[#0f2a5c]">
                  {u.username}
                  {DEMO_USERNAMES.includes(u.username) && (
                    <span className="ml-2"><Badge tone="navy">seeded</Badge></span>
                  )}
                </span>,
                <span key="e" className="whitespace-nowrap">{u.email}</span>,
                <Badge key="r" tone="teal">{u.role}</Badge>,
                <span key="n" className="whitespace-nowrap">{profileOf(db, u)?.full_name ?? '—'}</span>,
                <span key="d" className="whitespace-nowrap">{fmtDate(u.created_at)}</span>,
                <Badge key="s" tone={u.is_active === false ? 'rose' : 'green'}>
                  {u.is_active === false ? 'deactivated' : 'active'}
                </Badge>,
                <span key="act" className="flex flex-nowrap gap-2">
                  <button className={btnRowGhost} onClick={() => toggleUser(u)}>
                    {u.is_active === false ? 'Activate' : 'Deactivate'}
                  </button>
                  <HoldToConfirm label="Hold to delete" holdLabel="Deleting…" className={btnRowDanger} onConfirm={() => collapseThen(`user-${u.user_id}`, () => removeUser(u))} title={`Press and hold to delete account ${u.username} (${u.role}) — this cannot be undone`} />
                </span>,
              ])}
            />
          )}
        </Card>
      )}

      {/* ----------------------------- Contact inbox --------------------------- */}
      {tab === 'Contact Inbox' && (
        <Card title="Contact inbox" subtitle="Messages from the public contact form">
          <div className="mb-4 flex flex-wrap gap-2">
            {[['all', 'All'], ['unread', 'Unread'], ['read', 'Read'], ['resolved', 'Resolved']]
              .map(([value, label]) => (
                <button key={value} onClick={() => setInboxFilter(value)}
                  className={`chip-btn rounded-full px-3.5 py-1.5 text-sm ${inboxFilter === value ? 'chip-btn-active' : ''}`}>
                  {label}
                  {value === 'unread' && stats.unreadContacts > 0 && ` (${stats.unreadContacts})`}
                </button>
              ))}
          </div>
          {shownMessages.length === 0 ? (
            <Empty title="No messages here"
              text={inboxFilter === 'all'
                ? 'Nobody has used the contact form yet.'
                : `No ${inboxFilter} messages right now.`} />
          ) : (
            <div className="space-y-3">
              <p className="mb-1 text-xs text-slate-400">Drag a message card to reorder your triage list (this device only).</p>
              <Capped>{shownMessages.map((m: any) => (
                <div key={m.message_id} draggable
                  title="Drag to reorder"
                  onDragStart={(e) => { setDraggingId(m.message_id); e.dataTransfer.effectAllowed = 'move' }}
                  onDragEnd={() => setDraggingId(null)}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (draggingId == null || draggingId === m.message_id) return
                    const ids = shownMessages.map((x: any) => x.message_id)
                    const from = ids.indexOf(draggingId)
                    const to = ids.indexOf(m.message_id)
                    ids.splice(to, 0, ids.splice(from, 1)[0])
                    setInboxOrder(ids)
                  }}
                  className={`drag-lift drag-part rounded-2xl border border-slate-200 bg-white p-4 text-sm ${draggingId === m.message_id ? 'is-dragging' : ''}`}>
                  <span aria-hidden className="float-right select-none text-slate-300" title="Drag to reorder">⠿</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#0f2a5c]">{m.subject}</span>
                    <StatusBadge status={m.status} />
                    <span className="text-slate-500">
                      {m.sender_name} · {m.sender_email} · {fmtDate(m.sent_at)}
                    </span>
                  </div>
                  <p className="mt-2 text-slate-700">{m.message}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a className={btnRowGhost}
                      href={`mailto:${m.sender_email}?subject=${encodeURIComponent('Re: ' + m.subject)}`}>
                      Reply by email
                    </a>
                    {m.status === 'unread' && (
                      <button className={btnRowGhost} onClick={() => setMessage(m, 'read', 'read')}>
                        Mark read
                      </button>
                    )}
                    {m.status !== 'resolved' && (
                      <button className={btnRow} onClick={() => setMessage(m, 'resolved', 'resolved')}>
                        Resolve
                      </button>
                    )}
                    {m.status === 'resolved' && (
                      <button className={btnRowGhost} onClick={() => setMessage(m, 'read', 'reopened')}>
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              ))}</Capped>
            </div>
          )}
        </Card>
      )}

      {/* ------------------------------- Database ------------------------------ */}
      {tab === 'Database' && (
        <div className="space-y-6">
          <Card title="Database — 16 Phase 1 tables"
            subtitle="Click a table to preview its rows. The same schema and constraints exist as SQL for Postgres/Supabase."
            action={
              <button className={btnDanger} onClick={resetDemo}>Reload data</button>
            }>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {TABLES.map(table => (
                <button key={table} onClick={() => setPreviewTable(table)}
                  className={`select-card rounded-2xl border p-3 text-left transition-all duration-200 ${previewTable === table ? 'is-selected' : ''}`}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0f2a5c]">{table}</span>
                    <Badge tone="navy">{db[table].length} rows</Badge>
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                    {SCHEMA[table]}
                  </span>
                </button>
              ))}
            </div>
          </Card>

          {previewTable && (() => {
            const rows = db[previewTable] as any[]
            const columns = rows.length
              ? Object.keys(rows[0]).filter(c => !HIDDEN_COLUMNS.includes(c))
              : []
            const cell = (value: any) => {
              if (value === null || value === undefined || value === '') return '—'
              const text = String(value)
              return text.length > 60 ? text.slice(0, 60) + '…' : text
            }
            return (
              <Card title={`${previewTable} — first ${Math.min(rows.length, 10)} of ${rows.length} rows`}
                subtitle={`${SCHEMA[previewTable]} · passwords and image data are never shown`}
                action={<button className={btnGhost} onClick={() => setPreviewTable(null)}>Close preview</button>}>
                {rows.length === 0 ? (
                  <Empty title="Table is empty" text={`No rows in ${previewTable} yet.`} />
                ) : (
                  <div className="overflow-x-auto">
                    <Table
                      head={columns}
                      rows={rows.slice(0, 10).map(row => columns.map(c => cell(row[c])))}
                    />
                  </div>
                )}
              </Card>
            )
          })()}
        </div>
      )}

        </ViewShell>
      </div>
    </div>
  )
}
