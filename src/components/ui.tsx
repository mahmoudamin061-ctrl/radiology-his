// ============================================================================
// Shared UI kit for RadFlow — Radiology Hospital Information System (SBES150 Phase 2).
// Every page (visitor / auth / patient / staff) builds on these primitives so
// the calming blue hospital system (ice-blue foundation, white cards,
// blue->cyan gradients, navy ink) stays consistent. Rows from core.js are
// loose records, so `any` is used deliberately for database rows.
// ============================================================================
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Odometer } from './micro'

/**
 * The context object App.tsx passes to every page as `{ ctx }`.
 * - db:      the whole demo database (16 tables, see core.js TABLES)
 * - update:  runs fn on a cloned draft, persists it, RETURNS fn's value —
 *            so pages can `const r = ctx.update(d => bookAppointment(d, b))`
 *            and then check `r.ok` / `r.error`.
 * - flash:   toast notification ('success' default, 'error', 'info', 'warning')
 * - go:      navigate to a view (home/exams/doctors/contact/
 *            login/register/dashboard/profile/chat)
 * - user:    signed-in users row (or null); profile: its 1:1 profile row
 *            (patients/doctors/technicians) or null for admin/visitor.
 */
export type Ctx = {
  db: any
  update: (fn: (draft: any) => any) => any
  flash: (msg: string, kind?: 'success' | 'error' | 'info' | 'warning') => void
  go: (view: string) => void
  /* hash-routing: current dashboard tab slug (from #/dashboard/<slug>) */
  dashTab?: string | null
  /* navigate to a dashboard tab (pushes #/dashboard/<slug> history) */
  setDashTab?: (slug: string) => void
  user: any
  profile: any
  resetDemo?: () => void
  reload?: () => Promise<void>
  bookIntent?: any
  setBookIntent?: (intent: any) => void
  /* one-shot catalog filter: modality_type values to pre-select on Exams */
  examIntent?: { modalities: string[] } | null
  setExamIntent?: (intent: { modalities: string[] } | null) => void
}

/** Dashboard tab label -> URL slug ("Studies & Reports" -> "studies-reports"). */
export const tabSlug = (label: string) =>
  label.toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// ---------------------------------------------------------------------------
// Class-name constants — one source of truth for form controls and buttons.
// ---------------------------------------------------------------------------
/* Focus = subtle 1px border tint only: no ring, glow or outline. */
export const inputCls =
  'min-h-[44px] w-full rounded-xl border border-[#d7e3f5] bg-white px-3.5 py-2.5 text-sm text-slate-900 ' +
  'outline-none transition-colors duration-200 placeholder:text-slate-400 hover:border-[#a9c3ea] focus:border-[#93c5fd] disabled:bg-slate-50'
/* Unified button system (colours/borders/shadows in index.css .btn-*):
   primary = blue-cyan gradient + small blue shadow; ghost = neutral 1px
   border + blue text + neutral shadow; danger = red fill + red shadow.
   Row variants share the same language at compact size. */
const btnBase =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold ' +
  'transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 active:scale-[.97] disabled:cursor-not-allowed'
export const btnCls = 'btn-shine btn-primary group/btn ' + btnBase
export const btnGhost = 'btn-ghost ' + btnBase
export const btnDanger = 'btn-danger ' + btnBase
/* Compact uniform row/table actions: same height/padding/font/radius. */
const btnRowBase =
  'inline-flex h-8 min-h-[32px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] ' +
  'font-semibold transition-all duration-300 hover:-translate-y-px active:translate-y-0 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50'
export const btnRow = btnRowBase + ' btn-primary'
export const btnRowGhost = btnRowBase + ' btn-ghost'
export const btnRowDanger = btnRowBase + ' btn-danger'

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
/** White card with optional title/subtitle header and a right-side action.
 *  `dark` renders the deep-navy gradient variant (banner-style panels). */
export function Card({ title, subtitle, children, action, className = '', dark = false, style }: {
  title?: ReactNode; subtitle?: ReactNode; children: ReactNode; action?: ReactNode
  className?: string; dark?: boolean; style?: React.CSSProperties
}) {
  return (
    <section style={style} className={`min-w-0 rounded-3xl border p-5 transition-shadow duration-300 sm:p-7 ${dark
      ? 'border-transparent bg-gradient-to-br from-[#0b2a5b] via-[#154a99] to-[#0e7490] text-white shadow-lift'
      : 'border-[#e3ecfa] bg-white shadow-card hover:shadow-lift'} ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className={`text-[17px] font-bold tracking-tight ${dark ? 'text-white' : 'text-[#0f2a5c]'}`}>{title}</h3>}
            {subtitle && <p className={`mt-0.5 text-sm ${dark ? 'text-blue-100/80' : 'text-slate-500'}`}>{subtitle}</p>}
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
    <div className="rounded-3xl border border-dashed border-[#c7dbfa] bg-[#f4f8ff] px-6 py-10 text-center">
      <p className="font-semibold text-slate-700">{title}</p>
      {text && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** Small soft-tinted pill label. Tones map to the department palette. */
export function Badge({ tone = 'slate', children }: {
  tone?: 'slate' | 'teal' | 'navy' | 'green' | 'amber' | 'rose' | 'sky' | 'violet'; children: ReactNode
}) {
  return (
    <span className={`badge badge-${tone} inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize leading-none`}>
      {children}
    </span>
  )
}

/**
 * Animated count-up for stat values. Accepts numbers and formatted strings
 * ("4,500 EGP", "3 / 1") — the first number in the string counts up and the
 * surrounding text is preserved. Runs once when scrolled into view;
 * prefers-reduced-motion shows the final value immediately.
 */
export function AnimatedNumber({ value }: { value: ReactNode }) {
  const text = typeof value === 'number' ? value.toLocaleString() : String(value ?? '')
  const match = text.match(/([\d,]+(?:\.\d+)?)/)
  const target = match ? parseFloat(match[1].replace(/,/g, '')) : NaN
  const [shown, setShown] = useState<number | null>(null)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!match || isNaN(target)) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setShown(target); return }
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') { setShown(target); return }
    let raf = 0
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / 1100)
        setShown(target * (1 - Math.pow(1 - k, 3)))
        if (k < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }, { threshold: 0.35 })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  if (!match || isNaN(target)) return <span ref={ref}>{text}</span>
  const decimals = match[1].includes('.') ? match[1].split('.')[1].length : 0
  const formatted = (shown ?? 0).toLocaleString(undefined, {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  })
  // Number odometer: digits roll into place (and roll on value change)
  return <span ref={ref}>{text.slice(0, match.index)}<Odometer value={formatted} />{text.slice((match.index ?? 0) + match[1].length)}</span>
}

/** Small gradient icon chip used on stat cards (chart glyph, tinted per card). */
const CHIP_GRADIENTS = [
  'from-[#2563eb] to-[#06b6d4] glow-blue', 'from-[#0ea5e9] to-[#2dd4bf] glow-teal',
  'from-[#6366f1] to-[#38bdf8] glow-purple', 'from-[#0891b2] to-[#34d399] glow-green',
  'from-[#3b82f6] to-[#8b5cf6] glow-purple', 'from-[#0284c7] to-[#22d3ee] glow-cyan',
]
const hashOf = (label: string) => [...label].reduce((a, c) => a + c.charCodeAt(0), 0)
function StatChip({ label, light = false }: { label: string; light?: boolean }) {
  return (
    <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3 ${
      light ? 'bg-white/20 text-white' : `glow-c bg-gradient-to-br ${CHIP_GRADIENTS[hashOf(label) % CHIP_GRADIENTS.length]} text-white`}`}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <path d="M4 20V10M10 20V4M16 20v-8M22 20H2" />
      </svg>
    </span>
  )
}

/** Big-number stat tile: white card, gradient icon chip, animated count-up.
 *  Every fourth tile (by label hash) is a full blue-gradient card, like the
 *  reference dashboards. */
export function StatCard({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  const gradient = hashOf(label) % 4 === 0
  if (gradient) {
    return (
      <div className="group relative min-w-0 overflow-hidden rounded-3xl bg-gradient-to-br from-[#2563eb] via-[#1d6fe0] to-[#06b6d4] p-4 text-white sm:p-5 glow-c glow-blue glow-hover transition-all duration-300 hover:-translate-y-1">
        <span aria-hidden className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/15 transition-transform duration-500 group-hover:scale-125" />
        <span aria-hidden className="absolute -bottom-14 right-10 h-28 w-28 rounded-full bg-white/10" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold leading-snug text-blue-100">{label}</div>
            <div className="mt-1.5 text-2xl font-extrabold sm:text-[28px] leading-none tabular-nums tracking-tight">
              <AnimatedNumber value={value} />
            </div>
            {sub && <div className="mt-2 text-xs text-blue-100/85">{sub}</div>}
          </div>
          <span className="hidden shrink-0 min-[420px]:block"><StatChip label={label} light /></span>
        </div>
      </div>
    )
  }
  return (
    <div className="group min-w-0 rounded-3xl border border-[#e3ecfa] bg-white p-4 shadow-card sm:p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold leading-snug text-slate-500">{label}</div>
          <div className="mt-1.5 text-2xl font-extrabold sm:text-[28px] leading-none tabular-nums tracking-tight text-[#0f2a5c]">
            <AnimatedNumber value={value} />
          </div>
          {sub && <div className="mt-2 text-xs text-slate-400">{sub}</div>}
        </div>
        <span className="hidden shrink-0 min-[420px]:block"><StatChip label={label} /></span>
      </div>
    </div>
  )
}

/** Live date + clock chip for the dashboard banner (updates every 15s,
 *  so the minute flips promptly). Glass style, readable on the gradient
 *  in both modes. */
function BannerClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(t)
  }, [])
  const date = now.toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
  const time = now.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })
  return (
    <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/25 bg-white/15 px-4 py-2.5 backdrop-blur-md"
      aria-label={`Today is ${date}, current time ${time}`}>
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-blue-100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
      <span className="leading-tight">
        <span className="block text-[13px] font-bold">{date}</span>
        <span className="block text-xs font-medium text-blue-100 tabular-nums">{time}</span>
      </span>
    </div>
  )
}

/**
 * Gradient welcome banner at the top of each dashboard (reference style):
 * greeting + summary on the left, live date/time chip in the middle,
 * soft decorative circles and an optional action/avatar slot on the right.
 */
export function WelcomeBanner({ title, text, action }: {
  title: ReactNode; text?: ReactNode; action?: ReactNode
}) {
  return (
    <div className="animate-fade-up relative z-40 rounded-3xl bg-gradient-to-r from-[#1d4ed8] via-[#2563eb] to-[#06b6d4] px-5 py-5 text-white shadow-glow sm:px-7">
      <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
        <span className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-white/10" />
        <span className="absolute -bottom-28 right-40 h-56 w-56 rounded-full bg-cyan-300/20" />
        <span className="absolute right-24 top-6 hidden h-16 w-16 rounded-full border-[10px] border-white/15 lg:block" />
      </span>
      <div className="relative flex flex-wrap items-center gap-x-5 gap-y-4">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-[24px] font-extrabold leading-tight tracking-tight sm:text-[27px]">{title}</h1>
          {text && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-blue-100">{text}</p>}
        </div>
        <BannerClock />
        {action && <div className="relative z-20 flex shrink-0 flex-wrap items-center gap-3">{action}</div>}
      </div>
    </div>
  )
}

/** Animated progress bar (width grows in on mount, gradient fill). */
export function ProgressBar({ value, max, className = '' }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className={`h-2.5 rounded-full bg-[#e3ecfa] ${className}`} role="progressbar"
      aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className="bar-glow glow-blue h-full origin-left animate-grow-x rounded-full bg-gradient-to-r from-[#2563eb] to-[#06b6d4]"
        style={{ width: `${pct}%` }} />
    </div>
  )
}

/** Animated progress ring with a centred percentage. */
export function ProgressRing({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max > 0 ? Math.min(1, value / max) : 0
  const R = 34
  const C = 2 * Math.PI * R
  const [on, setOn] = useState(false)
  useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true))
    return () => cancelAnimationFrame(t)
  }, [])
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-24 w-24">
        <svg viewBox="0 0 84 84" className="h-24 w-24 -rotate-90" role="img"
          aria-label={label ? `${label}: ${value} of ${max}` : `${value} of ${max}`}>
          <defs>
            <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#06b6d4" />
            </linearGradient>
          </defs>
          <circle cx="42" cy="42" r={R} fill="none" stroke="#e3ecfa" strokeWidth="9" />
          <circle cx="42" cy="42" r={R} fill="none" stroke="url(#ring-grad)" strokeWidth="9" className="line-glow glow-blue"
            strokeLinecap="round" strokeDasharray={C}
            strokeDashoffset={on ? C * (1 - pct) : C}
            style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(.22,1,.36,1)' }} />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-lg font-extrabold tabular-nums text-[#0f2a5c]">
          {Math.round(pct * 100)}%
        </span>
      </div>
      {label && <span className="text-center text-xs font-semibold text-slate-500">{label}</span>}
    </div>
  )
}

/** Section heading: navy title with optional supporting line. */
export function SectionTitle({ title, text }: { title: string; text?: string }) {
  return (
    <div className="reveal mb-5">
      <h2 className="text-[30px] font-extrabold leading-[1.08] tracking-tight text-[#0f2a5c]">{title}</h2>
      {text && <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-slate-500">{text}</p>}
    </div>
  )
}

/** Initials avatar circle for people lists (no photo available). */
export function Avatar({ name, className = 'h-10 w-10 text-[13px]' }: { name: string; className?: string }) {
  const initials = name.replace(/^Dr\.?\s+/i, '').split(/\s+/).filter(Boolean)
    .slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
  const tints = [
    'bg-gradient-to-br from-[#2563eb] to-[#06b6d4] text-white glow-blue',
    'bg-gradient-to-br from-[#6366f1] to-[#38bdf8] text-white glow-purple',
    'bg-gradient-to-br from-[#0891b2] to-[#34d399] text-white glow-green',
    'bg-gradient-to-br from-[#3b82f6] to-[#8b5cf6] text-white glow-purple',
  ]
  const tint = tints[hashOf(name) % tints.length]
  return (
    <span aria-hidden className={`glow-c flex shrink-0 items-center justify-center rounded-full font-bold ${tint} ${className}`}>
      {initials}
    </span>
  )
}

/**
 * Dashboard section navigation: a left sidebar rail on lg screens,
 * a wrapping row of tabs below that. `extra` renders after the tabs
 * (e.g. Assistant chat / My profile shortcuts). Clinician/admin rails
 * (`dark`) use the deep-navy sidebar from the reference dashboards;
 * the patient rail stays white with a blue active pill.
 */
export function DashNav({ items, active, onSelect, label, extra, dark = false }: {
  items: { key: string; label: string; badge?: number }[]
  active: string
  onSelect: (key: string) => void
  label: string
  extra?: ReactNode
  dark?: boolean
}) {
  /* Tap pill glide: one gradient pill slides behind the active tab. */
  const navRef = useRef<HTMLElement>(null)
  const [pill, setPill] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  useEffect(() => {
    const measure = () => {
      const el = navRef.current?.querySelector<HTMLElement>('[data-active="true"]')
      if (el) setPill({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [active, items.length])
  return (
    <nav ref={navRef} aria-label={label}
      className={`relative flex flex-wrap gap-1 self-start rounded-3xl border p-2.5 lg:sticky lg:top-24 lg:flex-col lg:flex-nowrap ${
        dark
          ? 'dash-rail border-transparent bg-gradient-to-b from-[#0b2a5b] to-[#103a7a] shadow-lift'
          : 'border-[#e3ecfa] bg-white shadow-card'}`}>
      {pill && <span aria-hidden className="dash-glide-pill" style={{
        transform: `translate(${pill.x}px, ${pill.y}px)`, width: pill.w, height: pill.h,
      }} />}
      {items.map(it => (
        <button key={it.key} type="button" data-active={active === it.key} onClick={() => onSelect(it.key)}
          aria-current={active === it.key ? 'page' : undefined}
          className={`relative z-10 flex min-h-[44px] items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-left text-sm transition-colors duration-300 lg:w-full ${
            active === it.key
              ? 'font-semibold text-white'
              : dark
                ? 'font-medium text-blue-100/75 hover:bg-white/10 hover:text-white'
                : 'font-medium text-slate-600 hover:bg-[#eff6ff] hover:text-[#1d4ed8]'}`}>
          <span>{it.label}</span>
          {!!it.badge && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              active === it.key ? 'bg-white/25 text-white' : 'badge badge-rose'}`}>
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
export function Table({ head, rows, compact = false, rowClassName }: { head: ReactNode[]; rows: ReactNode[][]; compact?: boolean; rowClassName?: (index: number) => string }) {
  const CAP = 8
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? rows : rows.slice(0, CAP)
  return (
    <div className="min-w-0">
    <div className={`max-w-full rounded-2xl border border-[#e3ecfa] bg-white ${compact ? 'overflow-hidden' : 'overflow-x-auto [scrollbar-gutter:stable]'}`}>
      <table className={`tbl w-full divide-y divide-[#e8f0fc] text-[13px] tabular-nums ${compact ? 'table-fixed' : 'min-w-[680px]'}`}>
        <thead className="bg-[#f4f8ff] text-left">
          <tr>{head.map((h, i) => <th key={i} className={compact
            ? 'min-w-0 break-words px-2.5 py-2.5 text-[11px] font-bold uppercase tracking-[.08em] text-slate-500 sm:px-3.5'
            : 'whitespace-nowrap px-3.5 py-3 text-[11px] font-bold uppercase tracking-[.12em] text-slate-500'}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[#eef4ff] bg-white">
          {shown.map((cells, i) => (
            <tr key={i} className={`transition-colors duration-150 hover:bg-[#eff6ff] ${rowClassName?.(i) ?? ''}`}>
              {cells.map((c, j) => <td key={j} className={compact
                ? 'min-w-0 break-words px-2.5 py-2.5 align-middle leading-snug text-slate-700 sm:px-3.5 [&>button]:max-w-full'
                : 'px-3.5 py-3 align-middle leading-snug text-slate-700'}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {rows.length > CAP && (
      <button type="button" onClick={() => setExpanded(e => !e)}
        className="btn-ghost mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 hover:-translate-y-0.5 active:scale-[.97]">
        {expanded ? 'Show less' : `View all ${rows.length} rows`}
        <span aria-hidden className={`transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}>▾</span>
      </button>
    )}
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
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0b2a5b]/55 backdrop-blur-[2px] p-4" onClick={onClose}>
      <div
        className="fade-in my-8 w-full max-w-lg animate-pop rounded-3xl border border-[#e3ecfa] bg-white p-6 shadow-lift"
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={title}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold text-[#0f2a5c]">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-[#eff6ff] hover:text-[#1d4ed8]">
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
    booked: 'violet', completed: 'green', cancelled: 'rose',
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
      <span key="d" className="whitespace-nowrap"><span className="font-semibold text-slate-800">{fmtDate(a.appt_date)}</span><br />
        <span className="text-slate-500">{a.appt_time}</span></span>,
      <span key="p" className="whitespace-nowrap font-medium text-slate-800">{nameOf(db, 'patients', 'patient_id', a.patient_id)}</span>,
      <span key="dr" className="whitespace-nowrap">{nameOf(db, 'doctors', 'doctor_id', a.doctor_id)}</span>,
      <span key="e">{exam?.exam_name ?? `#${a.exam_id}`}
        {exam && <><br /><span className="text-xs text-slate-500">{exam.modality_type} · {money(exam.price)}</span></>}
        {a.reason && <><br /><span className="text-xs italic text-slate-400">“{a.reason}”</span></>}</span>,
      ...(showMachine ? [<span key="m" className="whitespace-nowrap">{nameOf(db, 'equipment', 'equipment_id', a.equipment_id)}</span>] : []),
      <StatusBadge key="s" status={a.status} />,
    ]
    if (actions) cells.push(<div key="a" className="flex flex-nowrap gap-2">{actions(a)}</div>)
    return cells
  })
  return <Table head={head} rows={rows} />
}

/** RadFlow logo mark — CT scanner ring arcs + pulse line (from RadFlow_Logo.html).
 *  `dark` renders the white-ring / sky-blue variant for dark backgrounds. */
export function LogoMark({ className = 'h-10 w-10', dark = false }: { className?: string; dark?: boolean }) {
  const ring = dark ? '#FFFFFF' : '#0f2a5c'
  const pulse = dark ? '#38bdf8' : '#2563eb'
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

/** RadFlow wordmark: "Rad" navy/white + "Flow" blue. */
export function Wordmark({ dark = false, className = 'text-lg' }: { dark?: boolean; className?: string }) {
  return (
    <span className={`font-extrabold leading-tight tracking-tight ${className}`}>
      <span className={dark ? 'text-white' : 'text-[#0f2a5c]'}>Rad</span>
      <span className={dark ? 'text-[#38bdf8]' : 'text-[#2563eb]'}>Flow</span>
    </span>
  )
}
