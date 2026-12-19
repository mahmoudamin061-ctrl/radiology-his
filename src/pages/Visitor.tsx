// ============================================================================
// Public (visitor) pages: Home, Exam Catalog, Doctors, Contact.
// Equipment and maintenance are admin+technician only and never shown here.
// Everything shown is read live from the demo DB tables (exam_catalog,
// doctors + doctor_schedules, studies, reports),
// so admin edits appear here immediately. Booking always routes through
// registration / the patient dashboard — visitors cannot book directly.
// ============================================================================
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { MODALITIES, DAY_NAMES, addContactMessage } from '../lib/core'
import { heroCt, mriRoom, ctRoom, mriSuite, ultrasoundRoom, xraySuite } from '../assets/photos'
import {
  type Ctx, Card, Field, inputCls, btnCls, btnGhost, Err, Empty, Badge,
  Table, money, fmtDate, StatusBadge, SectionTitle, Avatar, AnimatedNumber,
} from '../components/ui'
import { MagneticButton, TapPillGlide, SearchExpand, VelocityTilt, LiquidHeart, ProgressButton, TextDecode, AvatarFanout } from '../components/micro'
import { GlassTeam } from '../components/GlassTeam'

/** Book click: patients go to booking (intent preselected), visitors
 *  register first, signed-in staff are told to use a patient account. */
const bookTarget = (ctx: Ctx, intent?: any) => {
  if (ctx.user && ctx.user.role !== 'patient') {
    ctx.flash('You are signed in as staff. Sign out and use a patient account to book an appointment.', 'error')
    return 'dashboard'
  }
  if (intent) ctx.setBookIntent?.(intent)
  return ctx.user?.role === 'patient' ? 'dashboard' : 'register'
}

// ---------------------------------------------------------------------------
// Shared bits: FAQ accordion + contact form (reused on Home and Contact).
// ---------------------------------------------------------------------------
const FAQS: [string, string][] = [
  ['How do I book an appointment?',
    'Create a free patient account, open your dashboard, and choose an exam, a date and a free time slot. You do not choose a doctor — the system automatically assigns a free radiologist and machine for that slot. The price is shown before you confirm, and double bookings are rejected automatically.'],
  ['How much does an exam cost?',
    'Prices come straight from our exam catalog — a chest X-ray is a few hundred pounds, while MRI exams are the most expensive. Open the Exam Catalog page (or ask the assistant chat) for the current price, duration and preparation of every exam.'],
  ['Do I need to fast or prepare before my scan?',
    'It depends on the exam: contrast CT and abdominal ultrasound usually need about 6 hours of fasting, MRI requires removing all metal, and mammography asks you to skip deodorant that day. Each catalog entry lists its exact preparation, and it is shown again when you book.'],
  ['When will my report be ready?',
    'After the technician performs your study, an AI-assist record is created to help the doctor prioritise, and the radiologist writes the report. Final reports appear under “My Reports” in your patient account, where you can also print them.'],
  ['Can I cancel or reschedule?',
    'Yes — from “My Appointments” in your dashboard you can cancel a booked appointment (the slot is freed immediately) or reschedule it to another free slot; the system re-assigns a free radiologist and machine automatically.'],
  ['What is the AI analysis I see with my study?',
    'It is an assist-only record (classification, priority and confidence) that helps the doctor decide what to review first. It is never a diagnosis — the signed doctor report is the official result.'],
]

export function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <div className="divide-y divide-[#e8f0fc] rounded-3xl border border-[#e3ecfa] bg-white shadow-card">
      {FAQS.map(([q, a], i) => (
        <div key={q}>
          <button type="button" onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-[#0f2a5c] transition hover:bg-[#f4f8ff] hover:text-[#1d4ed8]"
            aria-expanded={open === i}>
            {q}
            <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
              open === i ? 'rotate-45 border-transparent bg-gradient-to-br from-[#2563eb] to-[#06b6d4] text-white shadow-glow' : 'border-[#c7dbfa] bg-[#eff6ff] text-[#2563eb]'}`}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
          </button>
          <div className={`grid transition-all duration-300 ease-out ${open === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
            <div className="overflow-hidden"><p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{a}</p></div>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Contact form -> contact_messages table (admin inbox). Validated by core. */
export function ContactForm({ ctx }: { ctx: Ctx }) {
  const [f, setF] = useState({ sender_name: '', sender_email: '', subject: '', message: '' })
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value })
  const submit = () => {
    if (sending) return
    setSending(true)
    // Button-to-progress while the message is written; core validates.
    setTimeout(() => {
      const r = ctx.update((d: any) => addContactMessage(d, f))
      setSending(false)
      if (!r?.ok) { setError(r?.error || 'Could not send your message.'); return }
      setError('')
      setF({ sender_name: '', sender_email: '', subject: '', message: '' })
      ctx.flash('Message sent — the department will reply by email.')
    }, 650)
  }
  return (
    <div className="space-y-4">
      <Err msg={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name *"><input className={inputCls} value={f.sender_name} onChange={set('sender_name')} placeholder="e.g. Ahmed R." /></Field>
        <Field label="Your email *"><input className={inputCls} type="email" value={f.sender_email} onChange={set('sender_email')} placeholder="you@example.com" /></Field>
      </div>
      <Field label="Subject"><input className={inputCls} value={f.subject} onChange={set('subject')} placeholder="e.g. MRI appointment question" /></Field>
      <Field label="Message *">
        <textarea className={inputCls} rows={4} value={f.message} onChange={set('message')}
          placeholder="Ask about booking, preparation, prices or your report…" />
      </Field>
      <ProgressButton pending={sending} pendingLabel="Sending…" className={btnCls} onClick={submit}>Send message</ProgressButton>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Exam card — used on Home (featured) and the catalog page (visitor only;
// booking/dashboard/admin always show the price plainly). The price is a
// scan-reveal: blurred under a scan line, revealed on hover (desktop) or by
// click/tap/Enter (touch + keyboard). Card accent follows the modality.
// ---------------------------------------------------------------------------
const MODALITY_STYLE: Record<string, { accent: string; bright: string; tone: 'navy' | 'violet' | 'sky' | 'teal' | 'rose' }> = {
  CT: { accent: '37 99 235', bright: '125 211 252', tone: 'navy' },
  MRI: { accent: '124 58 237', bright: '196 181 253', tone: 'violet' },
  'X-Ray': { accent: '2 132 199', bright: '125 211 252', tone: 'sky' },
  Ultrasound: { accent: '13 148 136', bright: '94 234 212', tone: 'teal' },
  Mammography: { accent: '219 39 119', bright: '249 168 212', tone: 'rose' },
}

/** Small modality glyph for the exam-card icon chip. */
function ModalityIcon({ modality }: { modality: string }) {
  const common = {
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9,
    strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
  }
  if (modality === 'MRI') return (
    <svg {...common} className="h-5 w-5"><path d="M6 3v8a6 6 0 0 0 12 0V3" /><path d="M6 3h4M14 3h4M6 7h4M14 7h4" /></svg>
  )
  if (modality === 'Ultrasound') return (
    <svg {...common} className="h-5 w-5"><path d="M4 10a8 8 0 0 1 16 0" /><path d="M7.5 13.5a4.5 4.5 0 0 1 9 0" /><circle cx="12" cy="17.5" r="1.4" fill="currentColor" stroke="none" /></svg>
  )
  if (modality === 'X-Ray') return (
    <svg {...common} className="h-5 w-5"><path d="M12 3v18M5 7l14 10M19 7L5 17" opacity=".55" /><circle cx="12" cy="12" r="3.2" /></svg>
  )
  if (modality === 'Mammography') return (
    <svg {...common} className="h-5 w-5"><path d="M12 20s-6.5-4.1-6.5-9A3.6 3.6 0 0 1 12 8a3.6 3.6 0 0 1 6.5 3c0 4.9-6.5 9-6.5 9Z" /></svg>
  )
  /* CT (default): scanner ring */
  return (
    <svg {...common} className="h-5 w-5"><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.4" /><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3" opacity=".55" /></svg>
  )
}

/** Scan-reveal price: blurred under a moving scan line + eye chip;
 *  hover unblurs on desktop, click/tap/Enter pins it open. */
function GiftPrice({ price }: { price: any }) {
  const [revealed, setRevealed] = useState(false)
  return (
    <button type="button" onClick={() => setRevealed((v) => !v)}
      aria-expanded={revealed}
      aria-label={revealed ? 'Hide price' : 'Reveal price'}
      title={revealed ? 'Hide price' : 'Reveal price'}
      className={`price-scan ${revealed ? 'is-revealed' : ''}`}>
      <span aria-hidden={!revealed} className="price-scan-value">{money(price)}</span>
      <span aria-hidden className="price-scan-line" />
      <span aria-hidden className="price-scan-eye">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </span>
    </button>
  )
}

function ExamCard({ ctx, exam }: { ctx: Ctx; exam: any }) {
  const style = MODALITY_STYLE[exam.modality_type] || MODALITY_STYLE.CT
  return (
    <VelocityTilt>
    <Card className="exam-card group relative flex h-full flex-col overflow-hidden"
      // modality accent drives the top edge, icon chip and hover tint
      style={{ '--accent': style.accent, '--accent-bright': style.bright } as React.CSSProperties}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="exam-icon">
          <ModalityIcon modality={exam.modality_type} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="exam-title min-w-0 break-words font-bold text-[#0f2a5c]">{exam.exam_name}</h3>
            <span className="flex shrink-0 items-center gap-1">
              <LiquidHeart id={exam.exam_id} name={exam.exam_name} />
              <Badge tone={style.tone}>{exam.modality_type}</Badge>
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">{exam.description}</p>
        </div>
      </div>
      <dl className="mt-4 space-y-1.5 text-sm tabular-nums text-slate-600">
        <div className="flex justify-between"><dt>Body part</dt><dd className="font-semibold">{exam.body_part || '—'}</dd></div>
        <div className="flex justify-between"><dt>Duration</dt><dd className="font-semibold">≈ {exam.duration_min} min</dd></div>
        <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
          <dt>Price</dt>
          <dd><GiftPrice price={exam.price} /></dd>
        </div>
      </dl>
      <p className="exam-prep mt-3 rounded-2xl border border-[#e3ecfa] bg-[#f4f8ff] px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
        <span className="font-bold">Preparation:</span> {exam.preparation || 'No special preparation.'}
      </p>
      <div className="mt-auto pt-4">
        <button type="button" className={`${btnCls} w-full`} onClick={() => ctx.go(bookTarget(ctx, { examId: exam.exam_id }))}>
          {ctx.user?.role === 'patient' ? 'Book this exam' : 'Register to book'}
          <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
            fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 12h15M13 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </Card>
    </VelocityTilt>
  )
}

// ===========================================================================
/** Carousel depth: horizontal snap carousel; the centred card stays
 *  sharp/full-size, side cards shrink, blur and fade by distance. */
function DepthCarousel({ children }: { children: ReactNode[] }) {
  const track = useRef<HTMLDivElement>(null)
  const paint = () => {
    const el = track.current
    if (!el) return
    const mid = el.scrollLeft + el.clientWidth / 2
    ;[...el.children].forEach((child) => {
      const c = child as HTMLElement
      const dist = Math.min(1, Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) / (el.clientWidth / 2))
      c.style.transform = `scale(${1 - dist * 0.09})`
      c.style.filter = dist > 0.12 ? `blur(${(dist * 2.2).toFixed(1)}px)` : ''
      c.style.opacity = String(1 - dist * 0.35)
    })
  }
  useEffect(() => {
    paint()
    window.addEventListener('resize', paint)
    return () => window.removeEventListener('resize', paint)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [children.length])
  const nudge = (dir: number) => track.current?.scrollBy({ left: dir * 360, behavior: 'smooth' })
  return (
    <div className="relative">
      <div ref={track} onScroll={paint} tabIndex={0} role="region" aria-label="Featured exams carousel"
        className="depth-carousel flex snap-x snap-mandatory gap-5 overflow-x-auto px-1 py-3">
        {children.map((child, i) => (
          <div key={i} className="depth-carousel-item w-[min(84vw,360px)] shrink-0 snap-center [&>section]:h-full">
            {child}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-center gap-2">
        <button type="button" aria-label="Previous featured exams" onClick={() => nudge(-1)}
          className="btn-ghost flex h-11 w-11 items-center justify-center rounded-full text-lg font-bold">‹</button>
        <button type="button" aria-label="Next featured exams" onClick={() => nudge(1)}
          className="btn-ghost flex h-11 w-11 items-center justify-center rounded-full text-lg font-bold">›</button>
      </div>
    </div>
  )
}

// HOME — split 3D-ring hero, overlapping interface card, blue stats band,
// bento modalities, dotted-path steps, doctor bubbles, scroll reveals.
// ===========================================================================

/** Scroll-triggered reveal wrapper (once-only, transform/opacity).
 *  Adds .is-in when the element enters the viewport; CSS in index.css
 *  handles the motion and the reduced-motion fallback. */
function Reveal({ children, variant = 'up', delay = 0, className = '' }: {
  children: ReactNode; variant?: 'up' | 'left' | 'right' | 'zoom'; delay?: number; className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') { el.classList.add('is-in'); return }
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) { el.classList.add('is-in'); io.disconnect() }
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} className={`sr sr-${variant} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  )
}

/** Glossy 3D scanner-ring visual, pure CSS/SVG: layered gradient torus
 *  rings with specular highlights around the circular CT photo, slow
 *  float/rotation, mouse-move parallax tilt, floating live-data chips. */
function RingVisual({ stats }: { stats: [string, number][] }) {
  const ref = useRef<HTMLDivElement>(null)
  const raf = useRef(0)
  const onMove = (e: React.MouseEvent) => {
    const el = ref.current
    if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      el.style.setProperty('--ry', `${(x * 6).toFixed(2)}deg`)
      el.style.setProperty('--rx', `${(-y * 5).toFixed(2)}deg`)
      el.style.setProperty('--spot-x', `${((x + 0.5) * 100).toFixed(1)}%`)
      el.style.setProperty('--spot-y', `${((y + 0.5) * 100).toFixed(1)}%`)
    })
  }
  const onLeave = () => {
    const el = ref.current
    if (!el) return
    cancelAnimationFrame(raf.current)
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--rx', '0deg')
  }
  const chipPos = [
    'right-0 top-[6%] sm:right-[2%]',
    'left-0 top-[38%] sm:left-[1%]',
    'bottom-[4%] right-[6%] sm:right-[10%]',
  ]
  return (
    <div ref={ref} onMouseMove={onMove} onMouseLeave={onLeave}
      className="hero-ring-in spotlight-stage relative mx-auto aspect-square w-full max-w-[430px] sm:max-w-[520px] lg:max-w-[580px]"
      style={{ perspective: '1100px' }}>
      <span aria-hidden className="spotlight-light" />
      {/* soft floor shadow */}
      <span aria-hidden className="absolute bottom-[2%] left-1/2 h-10 w-[72%] -translate-x-1/2 rounded-full bg-[#2563eb]/20 blur-2xl" />
      <div className="ring-tilt absolute inset-0">
        <div className="ring-float absolute inset-0">
          <svg viewBox="0 0 600 600" className="h-full w-full" role="img"
            aria-label="Stylised 3D scanner ring">
            <defs>
              <linearGradient id="torus-main" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7dd3fc" />
                <stop offset="32%" stopColor="#2563eb" />
                <stop offset="62%" stopColor="#1d4ed8" />
                <stop offset="100%" stopColor="#06b6d4" />
              </linearGradient>
              <linearGradient id="torus-second" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#a5f3fc" />
                <stop offset="45%" stopColor="#0ea5e9" />
                <stop offset="100%" stopColor="#1e40af" />
              </linearGradient>
              <radialGradient id="torus-shade" cx="0.35" cy="0.3" r="0.9">
                <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
                <stop offset="100%" stopColor="#0b2a5b" stopOpacity="0.28" />
              </radialGradient>
              <filter id="soft-blur" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="7" />
              </filter>
            </defs>
            {/* interlocking second ring, behind */}
            <circle cx="392" cy="392" r="128" fill="none" stroke="url(#torus-second)"
              strokeWidth="64" opacity="0.92" />
            <circle cx="392" cy="392" r="128" fill="none" stroke="url(#torus-shade)"
              strokeWidth="64" />
            {/* main torus */}
            <g className="ring-spin">
              <circle cx="282" cy="282" r="196" fill="none" stroke="url(#torus-main)"
                strokeWidth="104" />
              <circle cx="282" cy="282" r="196" fill="none" stroke="url(#torus-shade)"
                strokeWidth="104" />
              {/* specular highlight arcs */}
              <path d="M 128 196 A 196 196 0 0 1 300 88" fill="none" stroke="#ffffff"
                strokeWidth="26" strokeLinecap="round" opacity="0.75" filter="url(#soft-blur)" />
              <path d="M 392 420 A 196 196 0 0 1 300 476" fill="none" stroke="#bae6fd"
                strokeWidth="18" strokeLinecap="round" opacity="0.55" filter="url(#soft-blur)" />
              {/* inner rim light */}
              <circle cx="282" cy="282" r="146" fill="none" stroke="#e0f2fe"
                strokeWidth="5" opacity="0.8" />
            </g>
            {/* second-ring highlight */}
            <path d="M 300 320 A 128 128 0 0 1 420 272" fill="none" stroke="#ffffff"
              strokeWidth="16" strokeLinecap="round" opacity="0.6" filter="url(#soft-blur)" />
          </svg>
          {/* circular scan photo inside the ring */}
          <img src={heroCt} alt="CT scanner in the radiology department"
            className="absolute left-[16%] top-[16%] aspect-square w-[62%] rounded-full border-[6px] border-white object-cover shadow-lift" />
          <img src={mriRoom} alt="" aria-hidden
            className="absolute bottom-[13%] left-[3%] hidden aspect-square w-[21%] rounded-full border-4 border-white object-cover shadow-lift sm:block" />
        </div>
      </div>
      {/* floating live-data chips */}
      {stats.map(([label, value], k) => (
        <div key={label} style={{ animationDelay: `${k * 1100}ms` }}
          className={`animate-float absolute z-10 max-w-[46%] rounded-2xl border border-[#e3ecfa] bg-white px-3 py-2 shadow-lift sm:px-4 sm:py-3 ${chipPos[k]}`}>
          <div className="text-lg font-extrabold tabular-nums leading-none text-[#0f2a5c] sm:text-xl">
            <AnimatedNumber value={value} />
          </div>
          <div className="mt-1 text-[11px] font-semibold leading-tight text-slate-500">{label}</div>
        </div>
      ))}
      {/* tilting dark-glass report card, gradient rim + travelling glint */}
      <div aria-hidden className="glass-report glint-border">
        <p className="mono-label text-cyan-300">Report / signed</p>
        <p className="mt-1.5 text-sm font-extrabold text-white">Final report ready</p>
        <p className="text-xs text-slate-300">Radiologist-signed · in your account</p>
        <span className="glass-report-line" />
      </div>
    </div>
  )
}


// ---------------------------------------------------------------------------
// Imaging services — expanding modality panels (desktop) / tap accordion
// (mobile). Hover, focus, click or the progress tabs activate a panel;
// on desktop it also auto-advances while in view. All counts, prices and
// exam names come from the live catalog passed in from Home.
// ---------------------------------------------------------------------------
type ModalityPanelData = {
  name: string; img: string; text: string; pos: string; icon: string
  exams: any[]; from: number | null
}

const MOD_ICONS: Record<string, ReactNode> = {
  ct: (<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3" /></>),
  mri: (<><path d="M6 4v7a6 6 0 0 0 12 0V4" /><path d="M6 4h4M14 4h4M6 8h4M14 8h4" /></>),
  us: (<><path d="M4 18a8 8 0 0 1 16 0" /><path d="M7.5 18a4.5 4.5 0 0 1 9 0" /><circle cx="12" cy="18" r="1" fill="currentColor" /></>),
  xray: (<><path d="M12 4v16M7 7c2 1.6 8 1.6 10 0M6.5 12c2.4 1.8 8.6 1.8 11 0M7 17c2-1.6 8-1.6 10 0" /></>),
}

function ModalityPanels({ panels, onSeeExams }: {
  panels: ModalityPanelData[]; onSeeExams: (panel: ModalityPanelData) => void
}) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [inView, setInView] = useState(false)
  const [isDesktop, setIsDesktop] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [cycleKey, setCycleKey] = useState(0)
  const [hovering, setHovering] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const imgRefs = useRef<(HTMLDivElement | null)[]>([])
  const raf = useRef(0)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const activate = (i: number) => {
    setActive((cur) => {
      if (cur !== i) setCycleKey((k) => k + 1)
      return i
    })
  }

  // Breakpoint + motion preference, live-updated.
  useEffect(() => {
    const desk = window.matchMedia('(min-width: 1024px)')
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => { setIsDesktop(desk.matches); setReduced(motion.matches) }
    sync()
    desk.addEventListener?.('change', sync)
    motion.addEventListener?.('change', sync)
    return () => {
      desk.removeEventListener?.('change', sync)
      motion.removeEventListener?.('change', sync)
    }
  }, [])

  // Only auto-advance while the section is actually on screen.
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof IntersectionObserver === 'undefined') { setInView(true); return }
    const io = new IntersectionObserver(
      (entries) => setInView(entries[0].isIntersecting),
      { threshold: 0.25 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const running = isDesktop && inView && !paused && !reduced
  useEffect(() => {
    if (!running) return
    const t = window.setInterval(() => {
      if (document.hidden) return
      setActive((cur) => (cur + 1) % panels.length)
      setCycleKey((k) => k + 1)
    }, 4500)
    return () => window.clearInterval(t)
  }, [running, panels.length])

  // Resume restarts the progress fill so it stays in sync with the timer.
  const resume = () => { setPaused(false); setCycleKey((k) => k + 1) }

  // Gentle image parallax inside the active panel (transform only).
  const onMove = (e: React.MouseEvent) => {
    if (!isDesktop || reduced) return
    const wrap = imgRefs.current[active]
    if (!wrap) return
    const r = wrap.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      wrap.style.setProperty('--px', `${(x * -14).toFixed(1)}px`)
      wrap.style.setProperty('--py', `${(y * -10).toFixed(1)}px`)
    })
  }
  const resetParallax = () => {
    cancelAnimationFrame(raf.current)
    imgRefs.current.forEach((w) => {
      w?.style.setProperty('--px', '0px')
      w?.style.setProperty('--py', '0px')
    })
  }

  const onTabKey = (e: React.KeyboardEvent, i: number) => {
    let next: number | null = null
    if (e.key === 'ArrowRight') next = (i + 1) % panels.length
    else if (e.key === 'ArrowLeft') next = (i - 1 + panels.length) % panels.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = panels.length - 1
    if (next === null) return
    e.preventDefault()
    activate(next)
    tabRefs.current[next]?.focus()
  }

  return (
    <div ref={rootRef}
      onMouseEnter={() => { setPaused(true); setHovering(true) }}
      onMouseLeave={() => { setHovering(false); resume(); resetParallax() }}
      onFocus={() => setPaused(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) resume() }}
      onTouchStart={() => setPaused(true)}>
      <Reveal>
        <div className={`mod-panels ${hovering ? 'is-hovering' : ''}`} onMouseMove={onMove}>
          {panels.map((m, i) => {
            const isActive = i === active
            const durations = m.exams.map((x: any) => x.duration_min).filter(Boolean)
            const durRange = durations.length
              ? (Math.min(...durations) === Math.max(...durations)
                ? `≈ ${Math.min(...durations)} min`
                : `${Math.min(...durations)}–${Math.max(...durations)} min`)
              : null
            return (
              <article key={m.name} id={`mod-panel-${i}`} role="tabpanel"
                aria-labelledby={`mod-tab-${i}`} aria-label={m.name}
                onMouseEnter={() => { if (isDesktop) activate(i) }}
                onClick={() => activate(i)}
                className={`mod-panel group ${isActive ? 'is-active' : ''}`}>
                {/* full-bleed image + parallax + scrim */}
                <div ref={(el) => { imgRefs.current[i] = el }} aria-hidden className="mod-imgwrap">
                  <img loading="lazy" src={m.img} alt="" style={{ objectPosition: m.pos }}
                    className="mod-img" />
                </div>
                <span aria-hidden className="mod-overlay" />
                <span aria-hidden className="mod-scrim" />
                {/* collapsed label: number, icon, vertical name */}
                <div aria-hidden className="mod-rail">
                  <span className="text-[12px] font-extrabold tabular-nums tracking-[.2em] text-cyan-200">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/95 text-[#2563eb] shadow-lift">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor"
                      strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      {MOD_ICONS[m.icon]}
                    </svg>
                  </span>
                  <span className="mod-rail-name">{m.name}</span>
                  <span className="mod-chevron" aria-hidden>
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor"
                      strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </span>
                </div>
                {/* active content card */}
                <div className="mod-content" aria-hidden={!isActive}>
                  <p className="mod-eyebrow">
                    <span className="mod-eyebrow-num">{String(i + 1).padStart(2, '0')}</span>
                  </p>
                  <h3 className="mt-2.5 font-display text-[30px] font-bold leading-none tracking-tight text-[#0f2a5c] sm:text-[38px]">
                    {m.name}
                  </h3>
                  <p className="mt-1.5 max-w-md text-[15px] leading-relaxed text-slate-600">{m.text}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="mod-chip">
                      <svg viewBox="0 0 24 24" aria-hidden><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v13.5H6.5A2.5 2.5 0 0 0 4 20Z" /><path d="M4 17.5V6.5M8 8h8" /></svg>
                      <span className="mod-chip-label">Catalog</span>
                      <strong>{m.exams.length} exam{m.exams.length === 1 ? '' : 's'}</strong>
                    </span>
                    {m.from !== null && (
                      <span className="mod-chip">
                        <svg viewBox="0 0 24 24" aria-hidden><path d="M12 3v18M16.5 6.2c-.7-1-2.4-1.6-4.5-1.6-2.8 0-4.7 1.4-4.7 3.4 0 4.6 9.6 2.4 9.6 6.6 0 2-2 3.4-4.9 3.4-2.3 0-4.1-.8-4.9-2" /></svg>
                        <span className="mod-chip-label">From</span>
                        <strong>{money(m.from)}</strong>
                      </span>
                    )}
                    {durRange && (
                      <span className="mod-chip">
                        <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
                        <span className="mod-chip-label">Duration</span>
                        <strong>{durRange}</strong>
                      </span>
                    )}
                  </div>
                  {m.exams.length > 0 ? (
                    <ul className="mt-4 divide-y divide-[#e3ecfa] border-t border-[#e3ecfa]">
                      {m.exams.slice(0, 3).map((x: any) => (
                        <li key={x.exam_id} className="flex items-baseline justify-between gap-3 py-2">
                          <span className="min-w-0 break-words text-sm font-semibold text-[#0f2a5c]">
                            {x.exam_name}
                            <span className="ml-2 whitespace-nowrap text-[12px] font-medium text-slate-500">
                              ≈ {x.duration_min} min
                            </span>
                          </span>
                          <span className="shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums text-[#1d4ed8]">
                            {money(x.price)}
                          </span>
                        </li>
                      ))}
                      {m.exams.length > 3 && (
                        <li className="py-2 text-[12px] font-semibold text-slate-500">
                          +{m.exams.length - 3} more in the catalog
                        </li>
                      )}
                    </ul>
                  ) : (
                    <p className="mt-4 border-t border-[#e3ecfa] pt-3 text-sm text-slate-500">
                      Exams for this modality are being added to the catalog.
                    </p>
                  )}
                  <button type="button" tabIndex={isActive ? 0 : -1}
                    onClick={(e) => { e.stopPropagation(); onSeeExams(m) }}
                    className={`${btnCls} group/cta mt-4 !px-6 !py-3`}>
                    See exams
                    <span aria-hidden className="transition-transform duration-300 group-hover/cta:translate-x-1">→</span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </Reveal>

      {/* progress segments double as keyboard tabs */}
      <div role="tablist" aria-label="Imaging services"
        className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {panels.map((m, i) => (
          <button key={m.name} ref={(el) => { tabRefs.current[i] = el }}
            type="button" role="tab" id={`mod-tab-${i}`}
            aria-selected={i === active} aria-controls={`mod-panel-${i}`}
            onClick={() => activate(i)} onKeyDown={(e) => onTabKey(e, i)}
            className={`rounded-2xl px-3.5 py-3 text-left transition-all duration-300 ${
              i === active
                ? 'bg-white shadow-card ring-1 ring-[#c7dbfa]'
                : 'bg-white/55 ring-1 ring-transparent hover:bg-white hover:ring-[#e3ecfa]'}`}>
            <span className="flex items-baseline justify-between gap-2">
              <span className={`min-w-0 break-words text-[13px] font-bold leading-tight ${
                i === active ? 'text-[#0f2a5c]' : 'text-slate-500'}`}>{m.name}</span>
              <span className="shrink-0 text-[11px] font-extrabold tabular-nums text-[#2563eb]">
                {String(i + 1).padStart(2, '0')}
              </span>
            </span>
            <span aria-hidden className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-[#dbeafe]">
              {i === active && (
                <span key={cycleKey}
                  className={`mod-progress block h-full rounded-full bg-gradient-to-r from-[#2563eb] to-[#06b6d4] ${running ? '' : 'is-paused'}`} />
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}


// ---------------------------------------------------------------------------
// Wildcard-inspired stage pieces, adapted to RadFlow: cursor viewing-light,
// a tilting glass scan card, a 01/04 scroll story, fan-of-cards modalities
// and a sliced-tile finale. Clinical navy/teal, normal scroll, no gating.
// ---------------------------------------------------------------------------

/** Scroll story: four workflow stages, persistent 01/04 counter, headline
 *  lines drift opposite ways, panels rise/fan by distance from active.
 *  Reversible with normal scroll; reduced-motion keeps everything static. */
function ScrollStory({ steps }: { steps: [string, string][] }) {
  const [active, setActive] = useState(0)
  const [drift, setDrift] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLLIElement | null)[]>([])
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i || 0))
      })
    }, { rootMargin: '-38% 0px -38% 0px' })
    itemRefs.current.forEach((el) => el && io.observe(el))
    const onScroll = () => {
      const el = rootRef.current
      if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
      const r = el.getBoundingClientRect()
      const prog = Math.min(1, Math.max(0, (window.innerHeight - r.top) / (r.height + window.innerHeight)))
      setDrift((prog - 0.5) * 56)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll) }
  }, [])
  return (
    <div ref={rootRef} className="story-stage relative overflow-hidden rounded-[32px] px-5 py-10 sm:px-10 sm:py-14">
      <span aria-hidden className="story-grain" />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mono-label text-cyan-300">Workflow / four stages</p>
          <h2 className="mt-3 font-extrabold leading-[0.95] tracking-tight text-white">
            <span className="story-line block text-[clamp(2rem,5vw,3.6rem)]" style={{ transform: `translateX(${drift}px)` }}>From booking</span>
            <span className="story-line block text-[clamp(2rem,5vw,3.6rem)] text-cyan-300" style={{ transform: `translateX(${-drift}px)` }}>to report.</span>
          </h2>
        </div>
        <p aria-live="polite" className="mono-label shrink-0 text-white/80">
          <span className="text-3xl font-bold tabular-nums text-white">{String(active + 1).padStart(2, '0')}</span>
          {' / 04'}
        </p>
      </div>
      <ol className="relative mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([t, text], i) => {
          const dist = i - active
          return (
            <li key={t} data-i={i} ref={(el) => { itemRefs.current[i] = el }}
              className={`story-panel ${i === active ? 'is-active' : ''}`}
              style={{ '--dist': dist } as React.CSSProperties}>
              <p className="mono-label text-cyan-300">{String(i + 1).padStart(2, '0')} — Stage</p>
              <h3 className="mt-3 text-xl font-extrabold text-white">{t.slice(4)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{text}</p>
              <span aria-hidden className="story-panel-bar" />
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Fan of modality cards: fanned on scroll-in, hover/focus lifts, click or
 *  Enter flips to reveal the key stat. Real buttons, text always readable. */
function FanModalities({ panels }: { panels: ModalityPanelData[] }) {
  const [flipped, setFlipped] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') { setInView(true); return }
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setInView(true); io.disconnect() } }, { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} className={`fan-row ${inView ? 'is-in' : ''}`} role="group" aria-label="Modalities — activate a card to reveal its key stat">
      {panels.map((m, i) => (
        <button key={m.name} type="button"
          aria-pressed={flipped === i}
          aria-label={`${m.name}: ${m.exams.length} exams${m.from !== null ? `, from ${money(m.from)}` : ''}. Activate to ${flipped === i ? 'show the front' : 'reveal the key stat'}.`}
          onClick={() => setFlipped(flipped === i ? null : i)}
          className={`fan-card ${flipped === i ? 'is-flipped' : ''}`}
          style={{ '--fan': i - (panels.length - 1) / 2, zIndex: flipped === i ? 5 : i } as React.CSSProperties}>
          <span className="fan-inner">
            <span className="fan-face fan-front">
              <img loading="lazy" src={m.img} alt="" aria-hidden style={{ objectPosition: m.pos }} />
              <span aria-hidden className="fan-scrim" />
              <span className="mono-label absolute left-4 top-4 text-cyan-200">{String(i + 1).padStart(2, '0')} / Modality</span>
              <span className="absolute inset-x-4 bottom-4 text-left">
                <span className="block text-xl font-extrabold leading-tight text-white">{m.name}</span>
                <span className="mt-1 block text-xs font-semibold text-cyan-100/90">Tap to reveal →</span>
              </span>
            </span>
            <span className="fan-face fan-back">
              <span className="mono-label text-cyan-700">{m.name}</span>
              <span className="mt-3 block text-4xl font-extrabold tabular-nums text-[#0f2a5c]">{m.exams.length}</span>
              <span className="text-sm font-semibold text-slate-500">exams in catalog</span>
              {m.from !== null && <span className="mt-2 block text-sm text-slate-600">from <strong className="text-[#1d4ed8]">{money(m.from)}</strong></span>}
              <span className="mt-3 block text-xs leading-relaxed text-slate-500">{m.text}</span>
            </span>
          </span>
        </button>
      ))}
      <p className="sr-only">Use the imaging services section above to browse exams by modality.</p>
    </div>
  )
}

/** Finale CTA: headline sliced into tiles that resolve like image
 *  reconstruction, with subtle sparkle dust and a shining CTA. */
function FinaleCta({ ctx }: { ctx: Ctx }) {
  const ref = useRef<HTMLElement>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') { setInView(true); return }
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setInView(true); io.disconnect() } }, { threshold: 0.3 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const word = 'SEE CLEARER.'
  return (
    <section ref={ref} className={`finale-stage relative overflow-hidden rounded-[32px] px-6 py-14 text-center sm:px-10 ${inView ? 'is-in' : ''}`}>
      <span aria-hidden className="story-grain" />
      <span aria-hidden className="finale-sparkles" />
      <p className="mono-label relative text-cyan-300">RadFlow / Radiology HIS</p>
      <h2 aria-label={word} className="relative mt-4 font-extrabold leading-none tracking-tight text-white">
        <span aria-hidden className="finale-tiles text-[clamp(2.4rem,7vw,5.2rem)]">
          {word.split('').map((ch, i) => (
            <span key={i} className="finale-tile" style={{ transitionDelay: `${i * 55}ms` }}>{ch === ' ' ? ' ' : ch}</span>
          ))}
        </span>
      </h2>
      <p className="relative mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-slate-300">
        Book the exam, follow the study, and read the doctor-signed report — one connected department, no paper chase.
      </p>
      <div className="relative mt-8 flex flex-wrap justify-center gap-3.5">
        <MagneticButton className={`${btnCls} glint-btn !px-7 !py-3.5 text-[15px]`} onClick={() => ctx.go(bookTarget(ctx))}>
          {ctx.user?.role === 'patient' ? 'Book an appointment' : 'Create a patient account'} →
        </MagneticButton>
        <button type="button" onClick={() => ctx.go('exams')}
          className="glint-btn rounded-full border border-white/35 bg-white/10 px-7 py-3.5 text-[15px] font-bold text-white backdrop-blur transition hover:bg-white/20">
          Browse exams &amp; prices
        </button>
      </div>
    </section>
  )
}

export function Home({ ctx }: { ctx: Ctx }) {
  const { db } = ctx
  const featured = db.exam_catalog.slice(0, 6)
  const modalities = [
    { name: 'CT', img: ctRoom, pos: '60% 50%', icon: 'ct', text: 'Fast cross-section imaging for head, chest and abdomen.' },
    { name: 'MRI', img: mriSuite, pos: '42% 50%', icon: 'mri', text: 'Detailed soft-tissue imaging without ionising radiation.' },
    { name: 'Ultrasound', img: ultrasoundRoom, pos: '50% 40%', icon: 'us', text: 'Real-time imaging for abdomen, pelvis and pregnancy.' },
    { name: 'X-Ray & Mammography', img: xraySuite, pos: '62% 50%', icon: 'xray', text: 'Chest, bone and breast screening, read by our radiologists.' },
  ]
  const modalityPanels: ModalityPanelData[] = modalities.map((m) => {
    const exams = db.exam_catalog
      .filter((x: any) =>
        m.name.toLowerCase().includes(String(x.modality_type).toLowerCase()) ||
        String(x.modality_type).toLowerCase().includes(m.name.split(' ')[0].toLowerCase()))
      .slice()
      .sort((a: any, b: any) => a.price - b.price)
    return { ...m, exams, from: exams.length ? Math.min(...exams.map((x: any) => x.price)) : null }
  })
  const steps = [
    ['1 · Book', 'Register as a patient and pick an exam, date, time and reason — a radiologist and machine are assigned automatically.'],
    ['2 · Scan', 'The technician performs your study on the booked machine and uploads the images.'],
    ['3 · AI assist', 'An AI-assist record flags priority and key findings to help the doctor — never a diagnosis.'],
    ['4 · Doctor report', 'The radiologist signs the final report; you read and print it from your account.'],
  ]
  const heroStats: [string, number][] = [
    ['Exams in catalog', db.exam_catalog.length],
    ['Radiologists', db.doctors.length],
    ['Reports issued', db.public_stats?.final_reports ?? db.reports.filter((r: any) => r.status === 'final').length],
  ]
  const bandStats: [string, number, string?][] = [
    ['Exams in catalog', db.exam_catalog.length],
    ['Radiologists', db.doctors.length],
    ['Registered patients', db.public_stats?.patients ?? db.patients.length],
    ['Studies performed', db.public_stats?.studies ?? db.studies.length],
    ['Reports issued', db.public_stats?.final_reports ?? db.reports.filter((r: any) => r.status === 'final').length, 'final, doctor-signed'],
  ]
  const modalityCounts = modalities.map((m) => ({
    name: m.name,
    count: db.exam_catalog.filter((x: any) =>
      m.name.toLowerCase().includes(String(x.modality_type).toLowerCase()) ||
      String(x.modality_type).toLowerCase().includes(m.name.split(' ')[0].toLowerCase())).length,
  }))
  const maxCount = Math.max(1, ...modalityCounts.map((m) => m.count))
  const totalExams = Math.max(1, db.exam_catalog.length)
  const maxBand = Math.max(1, ...bandStats.map(([, v]) => v))

  return (
    <div className="space-y-20 sm:space-y-24">
      {/* ---- Hero (pin 1 split layout + pin 3 entrance): stacked headline
           with one blue word + doodle underline, glossy 3D ring right ---- */}
      <div>
        <section className="relative overflow-hidden rounded-[32px] border border-[#e3ecfa] bg-white px-6 pb-24 pt-12 shadow-card sm:px-10 lg:px-14 lg:pb-28 lg:pt-16">
          <span aria-hidden className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[#e0f2fe]" />
          <span aria-hidden className="absolute -bottom-40 -left-24 h-80 w-80 rounded-full bg-[#eef4ff]" />
          <div className="relative grid items-center gap-12 lg:grid-cols-[45fr_55fr] lg:gap-8">
            <div className="min-w-0">
              <h1 className="text-[clamp(2.5rem,4.6vw,4.1rem)] font-extrabold leading-[1.06] tracking-tight text-[#0f2a5c]">
                <span className="hero-line"><span style={{ animationDelay: '60ms' }}><TextDecode text="Book your scan," delay={150} /></span></span>
                <span className="hero-line"><span style={{ animationDelay: '200ms' }}>follow your study,</span></span>
                <span className="hero-line"><span style={{ animationDelay: '340ms' }}>
                  read your doctor’s{' '}
                  <span className="relative inline-block text-[#2563eb]">report
                    <svg aria-hidden viewBox="0 0 220 14" preserveAspectRatio="none"
                      className="absolute -bottom-2 left-0 h-[0.22em] w-full">
                      <path className="doodle-underline" d="M4 10 C 60 3, 150 3, 216 8"
                        fill="none" stroke="#06b6d4" strokeWidth="5" strokeLinecap="round" />
                    </svg>
                  </span>
                  {' '}— in one place.
                </span></span>
              </h1>
              <p className="hero-fade mt-6 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg"
                style={{ animationDelay: '520ms' }}>
                CT, MRI, X-Ray, Ultrasound and Mammography with transparent catalog prices,
                preparation guidance, and reports signed by our radiologists.
              </p>
              <div className="hero-fade mt-9 flex flex-wrap items-center gap-3.5"
                style={{ animationDelay: '660ms' }}>
                <MagneticButton className={`${btnCls} group !px-7 !py-3.5 text-[15px]`} onClick={() => ctx.go(bookTarget(ctx))}>
                  {ctx.user?.role === 'patient' ? 'Book an appointment' : 'Create a patient account'}
                  <span aria-hidden className="transition-transform duration-300 group-hover:translate-x-1">→</span>
                </MagneticButton>
                <button type="button" onClick={() => ctx.go('exams')} className={`${btnGhost} !px-7 !py-3.5 text-[15px]`}>
                  Browse exams &amp; prices
                </button>
              </div>
              <ul className="hero-fade mt-11 grid max-w-xl gap-x-5 gap-y-3 border-t border-[#d7e3f5] pt-6 text-[13px] font-semibold text-slate-600 sm:grid-cols-3"
                style={{ animationDelay: '800ms' }}>
                {['Transparent catalog prices', 'No double-booking — doctor or machine', 'Doctor-signed reports online'].map(t => (
                  <li key={t} className="flex items-start gap-2">
                    <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2563eb] text-[11px] font-bold text-white">✓</span>
                    {t}
                  </li>
                ))}
              </ul>
              {/* Avatar fan-out: stacked radiologists spread on hover */}
              <div className="hero-fade mt-7 flex items-center gap-4" style={{ animationDelay: '920ms' }}>
                <AvatarFanout label={`Our radiologists: ${db.doctors.map((d: any) => d.full_name).join(', ')}`}>
                  {db.doctors.slice(0, 5).map((d: any) => (
                    <span key={d.doctor_id} title={d.full_name} className="rounded-full ring-[3px] ring-white">
                      <Avatar name={d.full_name} className="h-11 w-11 text-xs" />
                    </span>
                  ))}
                </AvatarFanout>
                <button type="button" onClick={() => ctx.go('doctors')}
                  className="text-left text-[13px] font-bold leading-snug text-[#0f2a5c] underline-offset-4 transition hover:text-[#2563eb] hover:underline">
                  Meet our radiologists
                  <span className="block text-xs font-medium text-slate-500">Hover the faces — tap for schedules</span>
                </button>
              </div>
            </div>
            <RingVisual stats={heroStats} />
          </div>
        </section>

        {/* ---- Wide interface card overlapping the hero's lower edge (pin 2) ---- */}
        <Reveal variant="zoom" className="relative z-10 mx-auto -mt-16 w-full min-w-0 max-w-5xl px-0 sm:-mt-20 sm:px-1">
          <div className="w-full min-w-0 overflow-hidden rounded-[28px] border border-[#e3ecfa] bg-white shadow-lift">
            <div className="flex items-center gap-2 border-b border-[#e8f0fc] bg-[#f7faff] px-5 py-3.5 sm:px-6">
              <span aria-hidden className="h-3 w-3 shrink-0 rounded-full bg-[#bfdbfe]" />
              <span aria-hidden className="h-3 w-3 shrink-0 rounded-full bg-[#93c5fd]" />
              <span aria-hidden className="h-3 w-3 shrink-0 rounded-full bg-[#38bdf8]" />
              <span className="ml-3 min-w-0 text-[13px] font-bold text-[#0f2a5c]">Department at a glance</span>
            </div>
            <div className="grid min-w-0 gap-8 p-5 sm:p-8 md:grid-cols-2">
              <div className="flex min-w-0 flex-col">
                <p className="text-[12px] font-bold uppercase tracking-[.16em] text-[#2563eb]">Exams by modality</p>
                <div className="relative mt-5 grid min-h-[228px] flex-1 grid-cols-4 items-stretch gap-2.5 sm:gap-5 md:min-h-[252px]">
                  {/* animated baseline + grid */}
                  <span aria-hidden className="chart-baseline absolute inset-x-0 bottom-9 h-px bg-[#c7dbfa]" />
                  <span aria-hidden className="absolute inset-x-0 bottom-[38%] border-t border-dashed border-[#e3ecfa]" />
                  <span aria-hidden className="absolute inset-x-0 bottom-[68%] border-t border-dashed border-[#e3ecfa]" />
                  {modalityCounts.map((m, k) => {
                    const share = Math.round((m.count / totalExams) * 100)
                    return (
                      <div key={m.name} tabIndex={0} role="img"
                        aria-label={`${m.name}: ${m.count} exams, ${share}% of the catalog`}
                        className="group relative flex min-w-0 flex-col items-center gap-2 outline-none">
                        <span aria-hidden className="chart-tip pointer-events-none absolute -top-2 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold opacity-0 transition-all duration-300 group-hover:-translate-y-1.5 group-hover:opacity-100 group-focus-visible:-translate-y-1.5 group-focus-visible:opacity-100">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#2563eb]" />
                          {m.count} exams · {share}%
                        </span>
                        <span className="text-sm font-extrabold tabular-nums text-[#0f2a5c]">
                          <AnimatedNumber value={m.count} />
                        </span>
                        <span className="relative flex w-full max-w-[54px] flex-1 items-end rounded-t-[20px] bg-[#eef4ff]">
                          <span className="mini-bar bar-glow glow-blue relative block w-full overflow-hidden rounded-t-[20px] bg-gradient-to-t from-[#1d4ed8] via-[#2563eb] to-[#38bdf8]"
                            style={{ height: `${Math.max(10, (m.count / maxCount) * 100)}%`, transitionDelay: `${k * 140}ms` }}>
                            <span aria-hidden className="bar-shine absolute inset-0" style={{ animationDelay: `${600 + k * 220}ms` }} />
                            <span aria-hidden className="bar-cap absolute left-1/2 top-1.5 h-2 w-2 -translate-x-1/2 rounded-full bg-white/90" />
                          </span>
                        </span>
                        <span className="w-full break-words text-center text-[10px] font-semibold leading-tight text-slate-500 sm:text-[11px]">{m.name}</span>
                      </div>
                    )
                  })}
                </div>
                {/* share strip fills the column and mirrors the bars */}
                <div className="mt-5">
                  <div className="bar-glow glow-blue flex h-3 w-full overflow-hidden rounded-full bg-[#eef4ff]" role="img"
                    aria-label={`Catalog share: ${modalityCounts.map((m) => `${m.name} ${Math.round((m.count / totalExams) * 100)}%`).join(', ')}`}>
                    {modalityCounts.map((m, k) => (
                      <span key={m.name} aria-hidden
                        className={`share-seg h-full ${['bg-[#1d4ed8] glow-blue', 'bg-[#2563eb] glow-blue', 'bg-[#0ea5e9] glow-sky', 'bg-[#38bdf8] glow-sky'][k % 4]}`}
                        style={{ width: `${(m.count / totalExams) * 100}%`, transitionDelay: `${300 + k * 140}ms` }} />
                    ))}
                  </div>
                  <p className="mt-2.5 text-[12px] font-semibold text-slate-500">
                    <AnimatedNumber value={db.exam_catalog.length} /> exams across {modalityCounts.length} modalities
                  </p>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[12px] font-bold uppercase tracking-[.16em] text-[#2563eb]">Featured exams</p>
                <ul className="mt-4 divide-y divide-[#e8f0fc]">
                  {featured.map((x: any) => (
                    <li key={x.exam_id} className="flex items-center justify-between gap-3 py-3 sm:gap-4">
                      <span className="min-w-0">
                        <span className="block break-words text-[15px] font-bold leading-snug text-[#0f2a5c] sm:text-base">{x.exam_name}</span>
                        <span className="text-[13px] text-slate-500">{x.modality_type} · ≈ {x.duration_min} min</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[15px] font-extrabold tabular-nums text-[#1d4ed8] sm:text-base">{money(x.price)}</span>
                    </li>
                  ))}
                </ul>
                <button type="button" className={`${btnGhost} mt-3 max-w-full`} onClick={() => ctx.go('exams')}>
                  View all {db.exam_catalog.length} exams
                </button>
              </div>
            </div>
          </div>
        </Reveal>
      </div>

      {/* ---- Solid blue stats band (pin 3), live numbers count up ---- */}
      <Reveal>
        <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1e40af] via-[#1d4ed8] to-[#0369a1] px-4 py-7 shadow-glow sm:px-8 sm:py-9">
          <span aria-hidden className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-cyan-300/20" />
          <span aria-hidden className="absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-white/10" />
          <dl className="relative grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
            {bandStats.map(([label, value, sub], i) => {
              const frac = Math.max(0.08, value / maxBand)
              const C = 2 * Math.PI * 15.5
              return (
                <div key={label} style={{ transitionDelay: `${i * 110}ms` }}
                  className={`stat-tile group min-w-0 rounded-3xl bg-white/10 px-4 py-5 ring-1 ring-white/15 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:bg-white/15 hover:ring-white/30 ${i === bandStats.length - 1 ? 'col-span-2 md:col-span-1' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <dd className="min-w-0 text-[34px] font-extrabold leading-none tabular-nums tracking-tight text-white sm:text-[40px]">
                      <AnimatedNumber value={value} />
                    </dd>
                    <svg viewBox="0 0 36 36" aria-hidden className="h-9 w-9 shrink-0 -rotate-90">
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="3.5" />
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#7dd3fc" strokeWidth="3.5"
                        strokeLinecap="round" strokeDasharray={C} className="stat-arc"
                        style={{ ['--arc' as any]: `${C * (1 - frac)}`, transitionDelay: `${250 + i * 130}ms` }} />
                    </svg>
                  </div>
                  <dt className="mt-2.5 text-[13px] font-semibold leading-snug text-blue-100">{label}</dt>
                  {sub && <p className="text-xs text-blue-200/90">{sub}</p>}
                  <span aria-hidden className="mt-3 flex items-end gap-1">
                    {[0.35, 0.55, 0.45, 0.75, 1].map((h, j) => (
                      <span key={j} className="stat-spark w-1.5 rounded-full bg-cyan-300/80 transition-all duration-300 group-hover:bg-cyan-200"
                        style={{ height: `${6 + h * 14 * frac}px`, transitionDelay: `${350 + i * 110 + j * 70}ms` }} />
                    ))}
                  </span>
                </div>
              )
            })}
          </dl>
        </section>
      </Reveal>

      {/* ---- Imaging services: expanding modality panels ---- */}
      <section>
        <Reveal variant="left">
          <SectionTitle title="Imaging services"
            text="Book any of these exams online. We only offer times when both a radiologist and a machine are free." />
        </Reveal>
        <ModalityPanels panels={modalityPanels} onSeeExams={(panel) => {
          // Pre-filter the catalog to this panel's modality_type values
          // (the X-Ray & Mammography panel spans both catalog values).
          const fromExams = [...new Set(panel.exams.map((x: any) => String(x.modality_type)))]
          const fallback = panel.name === 'X-Ray & Mammography'
            ? ['X-Ray', 'Mammography'] : [panel.name]
          ctx.setExamIntent?.({ modalities: fromExams.length ? fromExams : fallback })
          ctx.go('exams')
        }} />
      </section>

      {/* ---- Fan of modality cards ---- */}
      <section>
        <Reveal variant="left">
          <SectionTitle title="Four ways we see inside"
            text="Hover to lift a card, tap or press Enter to flip it and reveal the key stat." />
        </Reveal>
        <FanModalities panels={modalityPanels} />
      </section>

      {/* ---- Scroll story workflow (01/04, normal scroll) ---- */}
      <section>
        <ScrollStory steps={steps as [string, string][]} />
      </section>

      {/* ---- Featured exams ---- */}
      <section>
        <Reveal variant="left">
          <SectionTitle title="Featured exams"
            text="Prices, durations and preparation for each exam." />
        </Reveal>
        {/* Carousel depth: centre card sharp, side cards shrink + blur */}
        <DepthCarousel>
          {featured.map((x: any) => (
            <ExamCard key={x.exam_id} ctx={ctx} exam={x} />
          ))}
        </DepthCarousel>
        <Reveal className="mt-6 text-center">
          <button type="button" className={btnGhost} onClick={() => ctx.go('exams')}>View all {db.exam_catalog.length} exams</button>
        </Reveal>
      </section>

      {/* ---- Doctors: circular bubbles with dotted connectors (pin 3) ---- */}
      <section>
        <Reveal variant="right">
          <SectionTitle title="Meet the doctors" />
        </Reveal>
        <div className="relative">
          <svg aria-hidden viewBox="0 0 1200 60" preserveAspectRatio="none"
            className="absolute left-0 right-0 top-14 hidden h-14 w-full lg:block">
            <path className="dotted-path" d="M60 34 C 320 0, 520 62, 760 30 S 1040 4, 1140 30"
              fill="none" stroke="#bfdbfe" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 14" />
          </svg>
          <div className="relative grid items-stretch gap-5 md:grid-cols-3">
            {db.doctors.map((doc: any, i: number) => (
              <Reveal key={doc.doctor_id} variant="zoom" delay={i * 140} className="h-full">
                <Card className="h-full !rounded-[28px] text-center">
                  <div className="flex flex-col items-center px-2 py-2">
                    <span className="animate-float rounded-full border-[5px] border-white shadow-lift"
                      style={{ animationDelay: `${i * 800}ms` }}>
                      <Avatar name={doc.full_name} className="h-20 w-20 text-xl" />
                    </span>
                    <h3 className="mt-4 font-bold text-[#0f2a5c]">{doc.full_name}</h3>
                    <p className="text-[13px] font-medium text-teal-700">{doc.specialization}</p>
                    <p className="mt-3 text-sm leading-relaxed text-slate-500">{doc.bio}</p>
                    <p className="mt-3 text-xs leading-relaxed text-slate-400">
                      {db.doctor_schedules.filter((s: any) => s.doctor_id === doc.doctor_id)
                        .map((s: any) => `${DAY_NAMES[s.day_of_week]} ${s.start_time}–${s.end_time}`).join(' · ') || 'No schedule yet'}
                    </p>
                  </div>
                </Card>
              </Reveal>
            ))}
          </div>
        </div>
        <Reveal className="mt-6 text-center">
          <button type="button" className={btnGhost} onClick={() => ctx.go('doctors')}>Doctor schedules &amp; details</button>
        </Reveal>
      </section>

      <FinaleCta ctx={ctx} />

      {/* ---- FAQ + contact ---- */}
      <section className="grid gap-10 lg:grid-cols-2">
        <Reveal variant="left">
          <SectionTitle title="Common questions" />
          <Faq />
        </Reveal>
        <Reveal variant="right" delay={120}>
          <SectionTitle title="Ask the department"
            text="Messages go to the department inbox; we reply by email." />
          <Card><ContactForm ctx={ctx} /></Card>
        </Reveal>
      </section>
    </div>
  )
}

// ===========================================================================
// EXAM CATALOG — search + modality chips + sort, all client-side over the DB.
// ===========================================================================
export function ExamsPage({ ctx }: { ctx: Ctx }) {
  const [q, setQ] = useState('')
  // Selected modality_type values; ['All'] means unfiltered. A one-shot
  // examIntent (e.g. from a homepage modality panel) pre-selects them —
  // the combined X-Ray & Mammography panel passes both values.
  const [modality, setModality] = useState<string[]>(() =>
    ctx.examIntent?.modalities?.length ? ctx.examIntent.modalities : ['All'])
  const [sort, setSort] = useState('name')
  // Consume the intent so later plain navigation to Exams starts at All.
  useEffect(() => { ctx.setExamIntent?.(null) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const exams = useMemo(() => {
    let rows = ctx.db.exam_catalog.filter((x: any) =>
      (modality.includes('All') || modality.includes(x.modality_type)) &&
      (`${x.exam_name} ${x.body_part} ${x.description}`.toLowerCase().includes(q.trim().toLowerCase())))
    rows = [...rows].sort((a: any, b: any) =>
      sort === 'price-asc' ? a.price - b.price
        : sort === 'price-desc' ? b.price - a.price
          : a.exam_name.localeCompare(b.exam_name))
    return rows
  }, [ctx.db, q, modality, sort])
  const clear = () => { setQ(''); setModality(['All']); setSort('name') }
  return (
    <div>
      <SectionTitle title="Exams, prices & preparation"
        text="Check the price and preparation for your exam before you book." />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <SearchExpand value={q} onChange={setQ} placeholder="Search exam, body part…" ariaLabel="Search exams" />
        <TapPillGlide label="Filter by modality" items={['All', ...MODALITIES]}
          value={modality.length === 1 ? modality[0] : ''} onChange={(m) => setModality([m])} />
        <label className="flex flex-wrap items-center gap-2 text-sm text-slate-600 sm:ml-auto">
          Sort
          <select className={`${inputCls} w-auto max-w-full`} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="name">Name (A–Z)</option>
            <option value="price-asc">Price (low → high)</option>
            <option value="price-desc">Price (high → low)</option>
          </select>
        </label>
      </div>
      {exams.length === 0 ? (
        <Empty title="No exams match your filters"
          text="Try a different search word or modality."
          action={<button type="button" className={btnCls} onClick={clear}>Clear filters</button>} />
      ) : (
        <div className="card-grid-hover stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {exams.map((x: any) => <ExamCard key={x.exam_id} ctx={ctx} exam={x} />)}
        </div>
      )}
    </div>
  )
}

// ===========================================================================
// DOCTORS — cards with the weekly DOCTOR_SCHEDULE and live booked counts.
// ===========================================================================
export function DoctorsPage({ ctx }: { ctx: Ctx }) {
  const { db } = ctx
  const [q, setQ] = useState('')
  const doctors = db.doctors.filter((doc: any) =>
    `${doc.full_name} ${doc.specialization}`.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div>
      <SectionTitle title="Our doctors & their working hours"
        text="Appointments are booked within these working hours." />
      <div className="mb-5"><SearchExpand value={q} onChange={setQ}
        placeholder="Search by name or specialization…" ariaLabel="Search doctors" /></div>
      {doctors.length === 0 ? (
        <Empty title="No doctor matches your search"
          action={<button type="button" className={btnCls} onClick={() => setQ('')}>Clear search</button>} />
      ) : (
        <div className="stagger grid items-stretch gap-4 lg:grid-cols-2">
          {doctors.map((doc: any) => {
            const sched = db.doctor_schedules
              .filter((s: any) => s.doctor_id === doc.doctor_id)
              .sort((a: any, b: any) => a.day_of_week - b.day_of_week)
            const upcoming = (db.busy_appointments ?? db.appointments).filter(
              (a: any) => a.doctor_id === doc.doctor_id && a.status === 'booked').length
            return (
              <Card key={doc.doctor_id} className="flex h-full flex-col">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={doc.full_name} className="h-12 w-12 text-sm" />
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold text-[#0f2a5c]">{doc.full_name}</h3>
                      <p className="text-[13px] font-medium text-teal-700">{doc.specialization}</p>
                    </div>
                  </div>
                  {upcoming > 0 && (
                    <Badge tone="teal">{upcoming} upcoming booking{upcoming === 1 ? '' : 's'}</Badge>
                  )}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{doc.bio}</p>
                <p className="mt-2 text-sm text-slate-500">
                  License <span className="font-semibold text-slate-700">{doc.license_no}</span> · Phone{' '}
                  <span className="font-semibold text-slate-700">{doc.phone}</span>
                </p>
                <div className="mb-4 mt-3 min-w-0">
                  {sched.length ? (
                    <Table compact head={['Day', 'Working hours']}
                      rows={sched.map((s: any) => [DAY_NAMES[s.day_of_week], `${s.start_time} – ${s.end_time}`])} />
                  ) : <Empty title="No weekly schedule published yet" />}
                </div>
                <button type="button" className={`${btnCls} mt-auto self-start`} onClick={() => ctx.go(bookTarget(ctx))}>
                  Book an appointment
                </button>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ===========================================================================
// CONTACT — department info cards + full form + FAQ.
// ===========================================================================
export function ContactPage({ ctx }: { ctx: Ctx }) {
  const info: [string, string, string][] = [
    ['Address', 'Radiology Department, Building B — Ground Floor', 'Reception on the ground floor'],
    ['Opening hours', 'Sunday – Thursday, 9:00 AM – 2:00 PM', 'Saturday 10:00 AM – 12:00 PM (CT clinic)'],
    ['Phone', '+20 2 3570 0000', 'Reception — booking help and report queries'],
    ['Email', 'radiology@hospital.example.org', 'Replies within one working day'],
  ]
  return (
    <div className="space-y-10">
      <div>
        <SectionTitle title="Talk to the department"
          text="For booking changes, sign in and use My Appointments — it is instant. For anything else, write to us below." />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {info.map(([label, value, sub]) => (
            <Card key={label}>
              <p className="text-[11px] font-bold uppercase tracking-[.16em] text-teal-700">{label}</p>
              <p className="mt-1 break-words font-bold text-[#0f2a5c]">{value}</p>
              <p className="mt-0.5 text-sm text-slate-500">{sub}</p>
            </Card>
          ))}
        </div>
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        <div>
          <SectionTitle title="Send a message" />
          <Card><ContactForm ctx={ctx} /></Card>
        </div>
        <div>
          <SectionTitle title="Before you write…" />
          <Faq />
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// PROJECT TEAM — discreet credits page, linked only from the footer.
// Photos: drop files into public/images/team/ and set `photo` below
// (e.g. '/images/team/mahmoud.jpg'); until then clean initials avatars show.
// ============================================================================
const TEAM: { name: string; id: string; initials: string; photo?: string; role?: string; linkedin: string; contribution: string }[] = [
  { name: 'Mahmoud Yossef', id: '4250196', initials: 'MY', role: 'Team Leader',
    photo: '/images/team/mahmoud.jpg', linkedin: 'https://www.linkedin.com/in/mahmoud-yusif-623677329/',
    contribution: 'Project leadership and system design. Built the Supabase backend integration (Auth, Row Level Security and scan Storage), the automatic doctor + machine assignment booking logic, and the AI assistant chat. Led testing, deployment and discussion preparation.' },
  { name: 'Omar Ehab', id: '4250185', initials: 'OE', role: 'Database & SQL',
    photo: '/images/team/omar.jpg', linkedin: 'https://www.linkedin.com/in/omar-ehab-54545637b/',
    contribution: 'Designed the SQL database: the 16-table schema, entity relations, integrity constraints and seed data that the whole system is built on.' },
  { name: 'Abdelrahman Nagy', id: '4250207', initials: 'AN', role: 'UI / UX',
    photo: '/images/team/abdelrahman.jpg', linkedin: 'https://www.linkedin.com/in/aelnagdy/',
    contribution: 'Designed and polished the user interface: dark mode, the hero and dashboard redesigns, animations and micro-interactions across the site.' },
]

const LinkedInIcon = () => (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
    <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" />
  </svg>
)

export function TeamPage({ ctx: _ctx }: { ctx: Ctx }) {
  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle title="Project team"
        text="SBES150 Database Systems for Medical Data — Final Project, Phase 2. Biomedical & Healthcare Data Engineering, Faculty of Engineering, Cairo University. We are the cards: hover, flip, shuffle, then pick one of us." />
      <GlassTeam team={TEAM} />
      <p className="mt-6 text-center text-sm text-slate-500">
        RadFlow — Radiology Hospital Information System, built on the 16-entity
        database design from Phase 1.
      </p>
    </div>
  )
}
