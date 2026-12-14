// ============================================================================
// Shared UI kit for the Radiology HIS (SBES150 Phase 2).
// Every page (visitor / auth / patient / staff) builds on these primitives so
// the navy (#0a1628) + teal look stays consistent. Rows from core.js are
// loose records, so `any` is used deliberately for database rows.
// ============================================================================
import { useEffect, type ReactNode } from 'react'

/**
 * The context object App.tsx passes to every page as `{ ctx }`.
 * - db:      the whole demo database (16 tables, see core.js TABLES)
 * - update:  runs fn on a cloned draft, persists it, RETURNS fn's value —
 *            so pages can `const r = ctx.update(d => bookAppointment(d, b))`
 *            and then check `r.ok` / `r.error`.
 * - flash:   toast notification ('success' default, or 'error')
 * - go:      navigate to a view (home/exams/doctors/equipment/contact/
 *            login/register/dashboard/profile/chat)
 * - user:    signed-in users row (or null); profile: its 1:1 profile row
 *            (patients/doctors/technicians) or null for admin/visitor.
 */
export type Ctx = {
  db: any
  update: (fn: (draft: any) => any) => any
  flash: (msg: string, kind?: 'success' | 'error') => void
  go: (view: string) => void
  user: any
  profile: any
  resetDemo?: () => void
  bookIntent?: any
  setBookIntent?: (intent: any) => void
}

// ---------------------------------------------------------------------------
// Class-name constants — one source of truth for form controls and buttons.
// ---------------------------------------------------------------------------
export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 ' +
  'placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-100'
export const btnCls =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm ' +
  'font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50'
export const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 ' +
  'text-sm font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-50'
export const btnDanger =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm ' +
  'font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50'

// ---------------------------------------------------------------------------
// Formatting / lookup helpers
// ---------------------------------------------------------------------------
/** Money in Egyptian pounds, e.g. money(4500) -> "4,500 EGP". */
export const money = (n: any): string => `${Number(n || 0).toLocaleString()} EGP`

/** ISO date -> friendly date, e.g. "Mon, 15 Dec 2026". Empty stays "—". */
export function fmtDate(s: any): string {
  if (!s) return '—'
  const d = new Date(String(s) + 'T12:00:00')
  if (isNaN(d.getTime())) return String(s)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * Display name of a row in any table: full_name (people) or name (equipment),
 * falling back to "#id" so a broken foreign key is visible, never blank.
 */
export function nameOf(db: any, table: string, idKey: string, id: any): string {
  const row = (db?.[table] || []).find((r: any) => r[idKey] === id)
  return row?.full_name ?? row?.name ?? `#${id}`
}

// ---------------------------------------------------------------------------
// Layout primitives
// ---------------------------------------------------------------------------
/** White card with optional title/subtitle header and a right-side action. */
export function Card({ title, subtitle, children, action }: {
  title?: ReactNode; subtitle?: ReactNode; children: ReactNode; action?: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h3 className="text-base font-bold text-[#0a1628]">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** Labelled form field wrapper; `hint` renders small helper text below. */
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

/** Inline error banner; renders nothing when msg is empty. */
export function Err({ msg }: { msg?: string | null }) {
  if (!msg) return null
  return (
    <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-800">
      {msg}
    </div>
  )
}

/** Friendly empty state with an optional call-to-action node. */
export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
      <p className="font-semibold text-slate-700">{title}</p>
      {text && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Small pill label. Tones map to the department palette. */
export function Badge({ tone = 'slate', children }: {
  tone?: 'slate' | 'teal' | 'navy' | 'green' | 'amber' | 'rose' | 'sky'; children: ReactNode
}) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-700',
    teal: 'bg-teal-100 text-teal-800',
    navy: 'bg-[#0a1628] text-white',
    green: 'bg-emerald-100 text-emerald-800',
    amber: 'bg-amber-100 text-amber-800',
    rose: 'bg-rose-100 text-rose-800',
    sky: 'bg-sky-100 text-sky-800',
  }
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone] || tones.slate}`}>
      {children}
    </span>
  )
}

/** Big-number stat tile used on dashboards and the home page. */
export function StatCard({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-2xl font-extrabold text-[#0a1628]">{value}</div>
      <div className="mt-0.5 text-sm font-semibold text-slate-600">{label}</div>
      {sub && <div className="text-xs text-slate-400">{sub}</div>}
    </div>
  )
}

/** Section heading with a small teal kicker above a navy title. */
export function SectionTitle({ kicker, title, text }: { kicker?: string; title: string; text?: string }) {
  return (
    <div className="mb-5">
      {kicker && <p className="text-xs font-bold uppercase tracking-widest text-teal-600">{kicker}</p>}
      <h2 className="mt-1 text-2xl font-extrabold text-[#0a1628]">{title}</h2>
      {text && <p className="mt-1 max-w-2xl text-sm text-slate-500">{text}</p>}
    </div>
  )
}

/**
 * Simple responsive table. `head` is the header labels; `rows` is an array of
 * cell arrays (ReactNodes). Scrolls horizontally on small screens.
 */
export function Table({ head, rows }: { head: ReactNode[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-[#0a1628] text-left text-white">
          <tr>{head.map((h, i) => <th key={i} className="px-3 py-2.5 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map((cells, i) => (
            <tr key={i} className="hover:bg-teal-50/50">
              {cells.map((c, j) => <td key={j} className="px-3 py-2.5 align-top text-slate-700">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Overlay modal; clicking the backdrop or the ✕ closes it. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  // Escape closes the modal (backdrop click and the ✕ button also close it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0a1628]/60 p-4" onClick={onClose}>
      <div
        className="my-8 w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={title}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold text-[#0a1628]">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close"
            className="rounded-full px-2 py-0.5 text-lg leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Domain badges — one place that knows what each status/priority means.
// ---------------------------------------------------------------------------
/** AI-assist priority (normal / abnormal / critical) from ai_analyses. */
export function PriorityBadge({ priority }: { priority?: string }) {
  const tone = priority === 'critical' ? 'rose' : priority === 'abnormal' ? 'amber' : 'green'
  const label = priority === 'critical' ? 'Critical — urgent review'
    : priority === 'abnormal' ? 'Abnormal — review suggested' : 'Normal'
  return <Badge tone={tone as any}>{label}</Badge>
}

/** Generic status pill: appointments, studies, reports, equipment, inbox… */
export function StatusBadge({ status }: { status?: string }) {
  const tones: Record<string, string> = {
    booked: 'sky', completed: 'green', cancelled: 'rose',
    performed: 'amber', reported: 'green',
    final: 'green', draft: 'amber',
    active: 'green', maintenance: 'rose', inactive: 'slate',
    scheduled: 'sky', in_progress: 'amber', done: 'green',
    unread: 'amber', read: 'sky', resolved: 'green',
  }
  const label = String(status || '—').replace(/_/g, ' ')
  return <Badge tone={(tones[String(status)] || 'slate') as any}>{label}</Badge>
}

// ---------------------------------------------------------------------------
// Appointments table — shared by patient/doctor/technician/admin screens.
// Columns: date/time, patient, doctor, exam (+price), machine, status,
// and an optional actions column rendered by the caller per appointment.
// ---------------------------------------------------------------------------
export function ApptTable({ db, appts, actions }: {
  db: any; appts: any[]; actions?: (appt: any) => ReactNode
}) {
  if (!appts.length) return <Empty title="No appointments" text="Nothing matches this filter yet." />
  const examOf = (a: any) => db.exam_catalog.find((x: any) => x.exam_id === a.exam_id)
  const head: ReactNode[] = ['Date & time', 'Patient', 'Doctor', 'Exam', 'Machine', 'Status']
  if (actions) head.push('Actions')
  const rows = appts.map((a: any) => {
    const exam = examOf(a)
    const cells: ReactNode[] = [
      <span key="d"><span className="font-semibold text-slate-800">{fmtDate(a.appt_date)}</span><br />
        <span className="text-slate-500">{a.appt_time}</span></span>,
      nameOf(db, 'patients', 'patient_id', a.patient_id),
      nameOf(db, 'doctors', 'doctor_id', a.doctor_id),
      <span key="e">{exam?.exam_name ?? `#${a.exam_id}`}
        {exam && <><br /><span className="text-xs text-slate-500">{exam.modality_type} · {money(exam.price)}</span></>}
        {a.reason && <><br /><span className="text-xs italic text-slate-400">“{a.reason}”</span></>}</span>,
      nameOf(db, 'equipment', 'equipment_id', a.equipment_id),
      <StatusBadge key="s" status={a.status} />,
    ]
    if (actions) cells.push(<div key="a" className="flex flex-wrap gap-2">{actions(a)}</div>)
    return cells
  })
  return <Table head={head} rows={rows} />
}
