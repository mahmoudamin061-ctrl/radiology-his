// ============================================================================
// Shared UI kit for RadFlow — Radiology Hospital Information System (SBES150 Phase 2).
// Every page (visitor / auth / patient / staff) builds on these primitives so
// the mint/teal CRM-style look stays consistent. Rows from core.js are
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
 * - go:      navigate to a view (home/exams/doctors/contact/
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
  reload?: () => Promise<void>
  bookIntent?: any
  setBookIntent?: (intent: any) => void
}

// ---------------------------------------------------------------------------
// Class-name constants — one source of truth for form controls and buttons.
// ---------------------------------------------------------------------------
export const inputCls =
  'min-h-[44px] w-full rounded-2xl border border-slate-200 bg-[#f7fbfa] px-4 py-2.5 text-sm text-slate-900 shadow-[inset_0_1px_2px_rgba(23,49,44,.04)] ' +
  'transition placeholder:text-slate-400 hover:border-teal-300 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-100 disabled:bg-slate-100'
export const btnCls =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-teal-400 via-teal-500 to-teal-700 px-5 py-2.5 text-sm ' +
  'font-bold text-white shadow-glow transition hover:from-teal-600 hover:to-teal-800 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none'
export const btnGhost =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-teal-200 bg-white px-5 py-2.5 ' +
  'text-sm font-bold text-teal-800 shadow-sm transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-700 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50'
export const btnDanger =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-rose-700 px-5 py-2.5 text-sm ' +
  'font-bold text-white shadow-sm transition hover:from-rose-600 hover:to-rose-800 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50'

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

/**
 * True when an images row can render in an <img>: a raster format (from
 * file_format, falling back to the file_path extension) or an inline
 * data_url (only raster uploads get one). DICOM and other non-image files
 * also receive signed URLs, so callers must show those as file chips.
 */
const IMAGE_FORMATS = new Set(['JPG', 'JPEG', 'PNG', 'GIF', 'WEBP', 'BMP', 'SVG', 'AVIF'])
export function isDisplayableImage(img: any): boolean {
  if (img?.data_url) return true
  const fmt = String(img?.file_format ?? '').trim().toUpperCase()
  if (IMAGE_FORMATS.has(fmt)) return true
  const ext = String(img?.file_path ?? '').split('.').pop()?.toUpperCase() ?? ''
  return IMAGE_FORMATS.has(ext)
}

// ---------------------------------------------------------------------------
// Layout primitives
// ---------------------------------------------------------------------------
/** White card with optional title/subtitle header and a right-side action. */
export function Card({ title, subtitle, children, action }: {
  title?: ReactNode; subtitle?: ReactNode; children: ReactNode; action?: ReactNode
}) {
  return (
    <section className="min-w-0 rounded-[1.75rem] border border-[#dcebe6] bg-white/95 p-5 shadow-card sm:p-6">
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className="text-lg font-extrabold tracking-tight text-[#17312c]">{title}</h3>}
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
    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
      {msg}
    </div>
  )
}

/** Friendly empty state with an optional call-to-action node. */
export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="rounded-[1.75rem] border border-dashed border-teal-200 bg-teal-50/70 px-6 py-10 text-center">
      <div aria-hidden className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-teal-100 text-teal-700">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <circle cx="12" cy="12" r="8" /><path d="M12 8v4M12 16h.01" />
        </svg>
      </div>
      <p className="font-bold text-slate-700">{title}</p>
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
    navy: 'bg-teal-100 text-teal-800',
    green: 'bg-emerald-100 text-emerald-800',
    amber: 'bg-amber-100 text-amber-800',
    rose: 'bg-rose-100 text-rose-800',
    sky: 'bg-teal-50 text-teal-800',
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ring-black/5 ${tones[tone] || tones.slate}`}>
      {children}
    </span>
  )
}

/** Big-number stat tile used on dashboards and the home page. */
export function StatCard({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-[1.75rem] border border-[#dcebe6] bg-white/95 p-5 shadow-card">
      <div className="flex items-start gap-3.5">
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-100 text-teal-700">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 19V10M10 19V5M16 19v-8M22 19H2" />
          </svg>
        </span>
        <div className="min-w-0">
          <div className="text-[28px] font-extrabold leading-none tabular-nums tracking-tight text-[#17312c]">{value}</div>
          <div className="mt-1.5 text-sm font-semibold text-slate-600">{label}</div>
          {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
        </div>
      </div>
    </div>
  )
}

/** Section heading with a mint pill kicker above a deep teal-ink title. */
export function SectionTitle({ kicker, title, text }: { kicker?: string; title: string; text?: string }) {
  return (
    <div className="mb-5">
      {kicker && (
        <p className="inline-flex items-center gap-2 rounded-full bg-teal-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[.16em] text-teal-700">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-teal-500" />{kicker}
        </p>
      )}
      <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#17312c]">{title}</h2>
      {text && <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-slate-500">{text}</p>}
    </div>
  )
}

/**
 * Simple responsive table. `head` is the header labels; `rows` is an array of
 * cell arrays (ReactNodes). Scrolls horizontally on small screens.
 */
export function Table({ head, rows }: { head: ReactNode[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-[1.5rem] border border-[#dcebe6] bg-white shadow-card">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-teal-50 text-left text-teal-900">
          <tr>{head.map((h, i) => <th key={i} className="whitespace-nowrap px-4 py-3 text-[11px] font-extrabold uppercase tracking-[.12em] text-slate-500">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map((cells, i) => (
            <tr key={i} className="transition hover:bg-teal-50/80">
              {cells.map((c, j) => <td key={j} className="px-4 py-3 align-top text-slate-700">{c}</td>)}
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
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#06302c]/55 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="fade-in my-8 w-full max-w-lg rounded-[2rem] border border-[#dcebe6] bg-white p-6 shadow-lift"
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={title}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold text-[#17312c]">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-teal-50 hover:text-teal-800">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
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
// Columns: date/time, patient, doctor, exam (+price), status (machine only
// when showMachine — admin/technician),
// and an optional actions column rendered by the caller per appointment.
// ---------------------------------------------------------------------------
export function ApptTable({ db, appts, actions, showMachine = false }: {
  db: any; appts: any[]; actions?: (appt: any) => ReactNode
  /** Machine names are admin+technician only; other roles never see them. */
  showMachine?: boolean
}) {
  if (!appts.length) return <Empty title="No appointments" text="Nothing matches this filter yet." />
  const examOf = (a: any) => db.exam_catalog.find((x: any) => x.exam_id === a.exam_id)
  const head: ReactNode[] = ['Date & time', 'Patient', 'Doctor', 'Exam', ...(showMachine ? ['Machine'] : []), 'Status']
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
      ...(showMachine ? [nameOf(db, 'equipment', 'equipment_id', a.equipment_id)] : []),
      <StatusBadge key="s" status={a.status} />,
    ]
    if (actions) cells.push(<div key="a" className="flex flex-wrap gap-2">{actions(a)}</div>)
    return cells
  })
  return <Table head={head} rows={rows} />
}

/** RadFlow logo mark — CT scanner ring arcs + pulse line (from RadFlow_Logo.html).
 *  `dark` renders the white-ring / bright-teal variant for dark backgrounds. */
export function LogoMark({ className = 'h-10 w-10', dark = false }: { className?: string; dark?: boolean }) {
  const ring = dark ? '#FFFFFF' : '#0c4f49'
  const pulse = dark ? '#8ad2c4' : '#159a8c'
  return (
    <svg viewBox="0 0 200 200" className={className} role="img" aria-label="RadFlow logo">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M29.53 71.53 A76 76 0 0 1 170.47 71.53" stroke={ring} strokeWidth="18" />
        <path d="M170.47 128.47 A76 76 0 0 1 29.53 128.47" stroke={ring} strokeWidth="18" />
        <path d="M77 82 L110 60 M93 134 L124 114" stroke={pulse} strokeWidth="3.5" />
        <path d="M14 100 H64 L77 82 L93 134 L110 60 L124 114 L134 100 H186" stroke={pulse} strokeWidth="9" />
      </g>
      <g fill={pulse}>
        <circle cx="14" cy="100" r="9" /><circle cx="77" cy="82" r="9" /><circle cx="93" cy="134" r="9" />
        <circle cx="110" cy="60" r="9" /><circle cx="124" cy="114" r="9" /><circle cx="186" cy="100" r="9" />
      </g>
    </svg>
  )
}

/** RadFlow wordmark: "Rad" deep teal-ink/white + "Flow" teal. */
export function Wordmark({ dark = false, className = 'text-lg' }: { dark?: boolean; className?: string }) {
  return (
    <span className={`font-extrabold leading-tight tracking-tight ${className}`}>
      <span className={dark ? 'text-white' : 'text-[#17312c]'}>Rad</span>
      <span className={dark ? 'text-[#8ad2c4]' : 'text-[#159a8c]'}>Flow</span>
    </span>
  )
}
