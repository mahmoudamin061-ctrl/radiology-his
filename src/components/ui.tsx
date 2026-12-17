// ============================================================================
// Shared UI kit for RadFlow — Radiology Hospital Information System (SBES150 Phase 2).
// Every page (visitor / auth / patient / staff) builds on these primitives so
// the editorial-darkroom system (paper, plum-noir ink, teal-jade) stays consistent. Rows from core.js are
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
  'min-h-[44px] w-full rounded-lg border border-slate-300 bg-[#fffdf8] px-3.5 py-2.5 text-sm text-slate-900 ' +
  'shadow-[inset_0_-2px_0_transparent] transition-all duration-200 placeholder:text-slate-400 hover:border-slate-400 focus:border-teal-600 focus:shadow-[inset_0_-2px_0_#e9f056] focus:ring-4 focus:ring-teal-100 disabled:bg-slate-100'
/* Primary: plum-noir ink, teal-jade fill wipes up on hover (.btn-fill). */
export const btnCls =
  'btn-fill group/btn inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#211a1e] px-5 py-2.5 text-sm ' +
  'font-semibold text-[#f4f1ea] shadow-sm hover:-translate-y-0.5 hover:shadow-glow active:translate-y-0 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50'
export const btnGhost =
  'btn-fill-ghost inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#211a1e]/35 bg-transparent px-5 py-2.5 ' +
  'text-sm font-semibold text-[#211a1e] hover:-translate-y-0.5 hover:border-[#211a1e] hover:shadow-sm active:translate-y-0 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50'
export const btnDanger =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#c2410c] px-5 py-2.5 text-sm ' +
  'font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#9a3412] hover:shadow-md active:translate-y-0 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50'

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
export function Card({ title, subtitle, children, action, className = '', dark = false }: {
  title?: ReactNode; subtitle?: ReactNode; children: ReactNode; action?: ReactNode
  className?: string; dark?: boolean
}) {
  return (
    <section className={`min-w-0 rounded-[18px] border p-5 sm:p-6 ${dark
      ? 'darkroom border-white/10 text-[#e8f0ee] shadow-lift'
      : 'border-[#ddd7c8] bg-[#fffdf8] shadow-card'} ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className={`text-[17px] font-bold tracking-tight ${dark ? 'text-white' : 'text-[#211a1e]'}`}>{title}</h3>}
            {subtitle && <p className={`mt-0.5 text-sm ${dark ? 'text-slate-300' : 'text-slate-500'}`}>{subtitle}</p>}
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
    <div role="alert" className="rounded-2xl border border-[#ff5c34]/40 bg-[#fff1ec] px-4 py-3 text-sm font-semibold text-[#9a3412]">
      {msg}
    </div>
  )
}

/** Friendly empty state with an optional call-to-action node. */
export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="rounded-[20px] border border-dashed border-slate-300 bg-[#faf7ef] px-6 py-10 text-center">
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
    navy: 'bg-teal-100 text-teal-800',
    green: 'bg-[#dde3d2] text-[#43512f]',
    amber: 'bg-[#f3ead9] text-[#7a5a12]',
    rose: 'bg-[#ffe3d9] text-[#9a3412]',
    sky: 'bg-teal-50 text-teal-800',
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[.08em] ${tones[tone] || tones.slate}`}>
      {children}
    </span>
  )
}

/** Big-number stat tile: paper / Cool Blue / Jade tints, mono numerals,
 *  wasabi tick — colour stays quiet so urgency can speak elsewhere. */
const STAT_TINTS = ['bg-[#fffdf8]', 'bg-[#e9f5ff]', 'bg-[#eef0e4]']
export function StatCard({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  const tint = STAT_TINTS[[...label].reduce((a, c) => a + c.charCodeAt(0), 0) % STAT_TINTS.length]
  return (
    <div className={`group min-w-0 rounded-[18px] border border-[#ddd7c8] ${tint} p-5 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift`}>
      <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[.14em] text-slate-600">
        <span aria-hidden className="h-1.5 w-1.5 bg-[#e9f056] ring-1 ring-[#211a1e]/25 transition-transform duration-300 group-hover:scale-150" />
        {label}
      </div>
      <div className="mt-2.5 truncate font-mono text-[30px] font-semibold leading-none tabular-nums tracking-tight text-[#211a1e]">{value}</div>
      {sub && <div className="mt-2 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

/** Section heading: plain small uppercase label over an ink title. */
export function SectionTitle({ kicker, title, text }: { kicker?: string; title: string; text?: string }) {
  return (
    <div className="reveal mb-5">
      {kicker && (
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[.22em] text-teal-700">
          <span aria-hidden className="mr-2 text-[#7d8a6d]">+</span>{kicker}
        </p>
      )}
      <h2 className="mt-1.5 text-[30px] font-bold leading-[1.05] tracking-tight text-[#211a1e]">{title}</h2>
      {text && <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-slate-500">{text}</p>}
    </div>
  )
}

/** Initials avatar circle for people lists (no photo available). */
export function Avatar({ name, className = 'h-10 w-10 text-[13px]' }: { name: string; className?: string }) {
  const initials = name.replace(/^Dr\.?\s+/i, '').split(/\s+/).filter(Boolean)
    .slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
  const tints = ['bg-[#d7efff] text-[#1d4e6b]', 'bg-[#dde3d2] text-[#43512f]', 'bg-[#ece7ea] text-[#351e28]', 'bg-[#d9eae2] text-teal-800']
  const tint = tints[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % tints.length]
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full font-bold ${tint} ${className}`}>
      {initials}
    </span>
  )
}

/**
 * Dashboard section navigation: a left sidebar rail on lg screens,
 * a wrapping row of tabs below that. `extra` renders after the tabs
 * (e.g. Assistant chat / My profile shortcuts).
 */
export function DashNav({ items, active, onSelect, label, extra, dark = false }: {
  items: { key: string; label: string; badge?: number }[]
  active: string
  onSelect: (key: string) => void
  label: string
  extra?: ReactNode
  /** Clinician/admin rails use the PACS darkroom treatment; patient stays light. */
  dark?: boolean
}) {
  return (
    <nav aria-label={label}
      className={`flex flex-wrap gap-1 self-start rounded-[18px] border p-2 lg:sticky lg:top-24 lg:flex-col lg:flex-nowrap ${
        dark ? 'darkroom border-white/10 shadow-lift' : 'border-[#ddd7c8] bg-[#fffdf8] shadow-card'}`}>
      {items.map(it => (
        <button key={it.key} type="button" onClick={() => onSelect(it.key)}
          aria-current={active === it.key ? 'page' : undefined}
          className={`relative flex min-h-[44px] items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-left text-sm transition-all duration-200 lg:w-full ${
            active === it.key
              ? dark
                ? 'bg-white/[.08] font-semibold text-white shadow-[inset_3px_0_0_#e9f056]'
                : 'bg-[#211a1e] font-semibold text-[#f4f1ea] shadow-[inset_3px_0_0_#e9f056]'
              : dark
                ? 'font-medium text-slate-300 hover:bg-white/[.05] hover:text-white'
                : 'font-medium text-slate-600 hover:bg-[#f4f1ea] hover:text-[#211a1e]'}`}>
          <span>{it.label}</span>
          {!!it.badge && (
            <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
              active === it.key ? 'bg-white/20 text-white' : 'bg-[#ffe3d9] text-[#9a3412]'}`}>
              {it.badge}
            </span>
          )}
        </button>
      ))}
      {extra}
    </nav>
  )
}

/**
 * Simple responsive table. `head` is the header labels; `rows` is an array of
 * cell arrays (ReactNodes). Scrolls horizontally on small screens.
 */
export function Table({ head, rows }: { head: ReactNode[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-[14px] border border-[#ddd7c8] bg-[#fffdf8]">
      <table className="min-w-full divide-y divide-slate-200 text-sm tabular-nums">
        <thead className="bg-[#f4f1ea] text-left">
          <tr>{head.map((h, i) => <th key={i} className="whitespace-nowrap px-4 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-[#fffdf8]">
          {rows.map((cells, i) => (
            <tr key={i} className="transition duration-150 hover:bg-[#faf7ef] hover:shadow-[inset_3px_0_0_#aeb8a0]">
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
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#14181a]/65 p-4" onClick={onClose}>
      <div
        className="fade-in my-8 w-full max-w-lg rounded-[18px] border border-[#ddd7c8] bg-[#fffdf8] p-6 shadow-lift"
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={title}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold text-[#211a1e]">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-[#f4f1ea] hover:text-[#211a1e]">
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
  const ring = dark ? '#FFFFFF' : '#211a1e'
  const pulse = dark ? '#aeb8a0' : '#0f6a5c'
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
      <span className={dark ? 'text-white' : 'text-[#211a1e]'}>Rad</span>
      <span className={dark ? 'text-[#aeb8a0]' : 'text-[#0f6a5c]'}>Flow</span>
    </span>
  )
}
