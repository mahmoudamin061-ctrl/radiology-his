// Micro-interactions (Mahmoud's list of 10), pure CSS/JS, no libraries.
// 1 toggle squash (App theme toggle, .toggle-squash in index.css)
// 2 HoldToConfirm   3 MagneticButton   4 TapPillGlide (+ DashNav glide)
// 5 SkeletonHandoff 6 ProgressButton   7 origin-aware menu (.origin-menu)
// 8 SearchExpand    9 VelocityTilt    10 LiquidHeart
// All respect prefers-reduced-motion; pointer effects are hover-only so
// touch and keyboard flows stay exactly as before.
import { useEffect, useRef, useState, type ReactNode } from 'react'

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const finePointer = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches

/* 2 — Hold to confirm: press-and-hold (pointer or Space/Enter key held)
   fills a progress bar; releasing early cancels. A plain click only
   pulses the hint, so destructive actions can't fire by accident.
   Screen-reader label spells the gesture out. */
export function HoldToConfirm({ label, holdLabel, onConfirm, className = '', disabled = false, title }: {
  label: ReactNode; holdLabel?: string; onConfirm: () => void
  className?: string; disabled?: boolean; title?: string
}) {
  const [progress, setProgress] = useState(0)
  const [hint, setHint] = useState(false)
  const raf = useRef(0)
  const start = useRef(0)
  const done = useRef(false)
  const HOLD_MS = 900
  const begin = () => {
    if (disabled || done.current) return
    if (reduced()) { done.current = true; onConfirm(); return }
    cancelAnimationFrame(raf.current)
    start.current = performance.now()
    const tick = (now: number) => {
      const k = Math.min(1, (now - start.current) / HOLD_MS)
      setProgress(k)
      if (k >= 1) { done.current = true; setProgress(0); onConfirm(); return }
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }
  const end = () => {
    cancelAnimationFrame(raf.current)
    if (!done.current && progress > 0 && progress < 1) {
      setHint(true); setTimeout(() => setHint(false), 1400)
    }
    setProgress(0)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  return (
    <button type="button" disabled={disabled} title={title ?? 'Press and hold to confirm'}
      aria-label={`${typeof label === 'string' ? label : 'Confirm'} — press and hold to confirm`}
      className={`hold-confirm relative overflow-hidden ${hint ? 'hold-hint' : ''} ${className}`}
      onPointerDown={(e) => { e.preventDefault(); begin() }}
      onPointerUp={end} onPointerLeave={end} onPointerCancel={end}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); begin() } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') end() }}
      onClick={(e) => e.preventDefault()}>
      <span aria-hidden className="hold-fill" style={{ transform: `scaleX(${progress})` }} />
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {progress > 0 ? (holdLabel ?? 'Keep holding…') : label}
      </span>
    </button>
  )
}

/* 3 — Magnetic button: primary CTA drifts a few px toward the cursor. */
export function MagneticButton({ children, className = '', onClick }: {
  children: ReactNode; className?: string; onClick?: () => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const move = (e: React.PointerEvent) => {
    const el = ref.current
    if (!el || reduced() || !finePointer()) return
    const r = el.getBoundingClientRect()
    const dx = (e.clientX - (r.left + r.width / 2)) / r.width
    const dy = (e.clientY - (r.top + r.height / 2)) / r.height
    el.style.transform = `translate(${dx * 10}px, ${dy * 7}px)`
  }
  const leave = () => { if (ref.current) ref.current.style.transform = '' }
  return (
    <button ref={ref} type="button" onClick={onClick}
      onPointerMove={move} onPointerLeave={leave}
      className={`magnetic-btn ${className}`}>{children}</button>
  )
}

/* 4 — Tap pill glide: one pill slides behind the active chip. */
export function TapPillGlide({ items, value, onChange, label }: {
  items: string[]; value: string; onChange: (v: string) => void; label: string
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const measure = () => {
    const el = wrap.current?.querySelector<HTMLElement>('[data-active="true"]')
    if (!el || !wrap.current) return
    setPill({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })
  }
  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, items.join('|')])
  return (
    <div ref={wrap} role="group" aria-label={label} className="relative flex flex-wrap gap-2">
      {pill && <span aria-hidden className="glide-pill" style={{
        transform: `translate(${pill.x}px, ${pill.y}px)`, width: pill.w, height: pill.h,
      }} />}
      {items.map((m) => (
        <button key={m} type="button" data-active={value === m}
          onClick={() => onChange(m)} aria-pressed={value === m}
          className={`chip-btn glide-chip relative z-10 min-h-[40px] rounded-full px-4 py-1.5 text-[13px] ${value === m ? 'glide-chip-active' : ''}`}>
          {m}
        </button>
      ))}
    </div>
  )
}

/* 5 — Skeleton handoff: shimmer placeholders that crossfade out as the
   real content fades/rises in (parent swaps `ready`). */
export function SkeletonHandoff({ ready, children }: { ready: boolean; children: ReactNode }) {
  const [gone, setGone] = useState(ready)
  useEffect(() => {
    if (!ready) { setGone(false); return }
    const t = setTimeout(() => setGone(true), reduced() ? 0 : 450)
    return () => clearTimeout(t)
  }, [ready])
  return (
    <div className="relative">
      {!gone && (
        <div aria-hidden className={`skeleton-layer ${ready ? 'is-handing-off' : ''}`}>
          <div className="skeleton-block h-10 w-2/5" />
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-3xl border border-[#e3ecfa] bg-white p-5">
                <div className="skeleton-block h-5 w-3/5" />
                <div className="skeleton-block mt-3 h-4 w-full" />
                <div className="skeleton-block mt-2 h-4 w-4/5" />
                <div className="skeleton-block mt-5 h-11 w-full !rounded-full" />
              </div>
            ))}
          </div>
        </div>
      )}
      <div className={ready ? 'skeleton-content-in' : 'invisible'}>{children}</div>
    </div>
  )
}

/* 6 — Button to progress: while pending the button fills with a progress
   bar and a spinner; label switches to the pending text. */
export function ProgressButton({ pending, pendingLabel = 'Working…', children, className = '', type = 'button', disabled = false, onClick }: {
  pending: boolean; pendingLabel?: string; children: ReactNode; className?: string
  type?: 'button' | 'submit'; disabled?: boolean; onClick?: () => void
}) {
  return (
    <button type={type} disabled={disabled || pending} onClick={onClick}
      aria-busy={pending || undefined}
      className={`progress-btn relative overflow-hidden ${pending ? 'is-pending' : ''} ${className}`}>
      {pending && <span aria-hidden className="progress-btn-fill" />}
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {pending && <span aria-hidden className="progress-spinner" />}
        {pending ? pendingLabel : children}
      </span>
    </button>
  )
}

/* 8 — Search expand: compact input that grows on focus (full width on
   small screens so it never clips). */
export function SearchExpand({ value, onChange, placeholder, ariaLabel, className = '' }: {
  value: string; onChange: (v: string) => void; placeholder: string; ariaLabel: string; className?: string
}) {
  return (
    <span className={`search-expand ${className}`}>
      <svg viewBox="0 0 24 24" aria-hidden className="search-expand-icon" fill="none" stroke="currentColor"
        strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder} aria-label={ariaLabel} type="search" />
    </span>
  )
}

/* 9 — Velocity tilt: card leans with pointer speed, settles back flat.
   Subtle (max ~4deg), hover pointers only. */
export function VelocityTilt({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<{ x: number; y: number; t: number } | null>(null)
  const move = (e: React.PointerEvent) => {
    const el = ref.current
    if (!el || reduced() || !finePointer()) return
    const now = performance.now()
    const prev = last.current
    last.current = { x: e.clientX, y: e.clientY, t: now }
    if (!prev || now - prev.t < 16) return
    const vx = (e.clientX - prev.x) / (now - prev.t)
    const vy = (e.clientY - prev.y) / (now - prev.t)
    const clamp = (v: number) => Math.max(-4, Math.min(4, v))
    el.style.transform = `perspective(900px) rotateY(${clamp(vx * 2.2)}deg) rotateX(${clamp(-vy * 2.2)}deg)`
  }
  const leave = () => {
    last.current = null
    if (ref.current) ref.current.style.transform = ''
  }
  return (
    <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={`velocity-tilt ${className}`}>
      {children}
    </div>
  )
}

/* 10 — Liquid heart: favourite toggle on exam cards; the heart fills
   with a rising liquid wave. Local state + localStorage only. */
export function LiquidHeart({ id, name }: { id: string | number; name: string }) {
  const key = `radflow-fav-exam-${id}`
  const [fav, setFav] = useState(() => {
    try { return localStorage.getItem(key) === '1' } catch { return false }
  })
  const toggle = () => {
    setFav((v) => {
      try { localStorage.setItem(key, v ? '0' : '1') } catch { /* private mode */ }
      return !v
    })
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={fav}
      aria-label={fav ? `Remove ${name} from favourites` : `Save ${name} as favourite`}
      title={fav ? 'Saved as favourite' : 'Save as favourite'}
      className={`liquid-heart ${fav ? 'is-fav' : ''}`}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <defs>
          <clipPath id={`heart-clip-${id}`}>
            <path d="M12 20.5s-7.5-4.7-7.5-10A4.1 4.1 0 0 1 12 7.4a4.1 4.1 0 0 1 7.5 3.1c0 5.3-7.5 10-7.5 10Z" />
          </clipPath>
        </defs>
        <path d="M12 20.5s-7.5-4.7-7.5-10A4.1 4.1 0 0 1 12 7.4a4.1 4.1 0 0 1 7.5 3.1c0 5.3-7.5 10-7.5 10Z"
          fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
        <g clipPath={`url(#heart-clip-${id})`}>
          <path className="liquid-heart-wave" d="M-6 14q3-2.4 6 0t6 0 6 0 6 0 6 0v12H-6Z" fill="#f43f5e" />
        </g>
      </svg>
    </button>
  )
}

/* ==========================================================================
   Second list of 10 (Mahmoud's screenshot):
   1 dark-mode wipe (App toggle + ::view-transition CSS)
   2 Odometer  3 TextDecode  4 drag lift (Admin inbox cards, .drag-lift)
   5 AvatarFanout  6 toast stack (App, .toast-stack)
   7 SwipeActions  8 CheckmarkDraw  9 carousel depth (Visitor featured)
   10 delete collapse (Admin rows, .delete-collapse)
   ========================================================================== */

/* 2 — Number odometer: every digit is a 0-9 strip that rolls into place;
   value changes roll too, never swap. Non-digits render as-is. */
export function Odometer({ value }: { value: string }) {
  return (
    <span className="odometer" aria-label={value}>
      {[...value].map((ch, i) => /\d/.test(ch) ? (
        <span key={i} aria-hidden className="odometer-digit">
          <span className="odometer-strip" style={{
            transform: `translateY(-${Number(ch)}em)`,
            transitionDelay: `${i * 45}ms`,
          }}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => <span key={d}>{d}</span>)}
          </span>
        </span>
      ) : <span key={i} aria-hidden>{ch}</span>)}
    </span>
  )
}

/* 3 — Text decode: letters scramble through glyphs, then resolve left to
   right into the headline. Runs once on mount; reduced motion = plain. */
export function TextDecode({ text, delay = 0 }: { text: string; delay?: number }) {
  const [shown, setShown] = useState(text)
  useEffect(() => {
    if (reduced()) return
    const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#*+='
    let frame = 0
    let raf = 0
    const startAt = performance.now() + delay
    const tick = (now: number) => {
      if (now < startAt) { raf = requestAnimationFrame(tick); return }
      frame++
      const resolved = Math.floor(frame / 2.2)
      if (resolved >= text.length) { setShown(text); return }
      setShown([...text].map((ch, i) =>
        i < resolved || ch === ' ' ? ch : glyphs[Math.floor(Math.random() * glyphs.length)],
      ).join(''))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [text, delay])
  return <span aria-label={text}><span aria-hidden>{shown}</span></span>
}

/* 5 — Avatar fan-out: stacked faces spread apart on hover/focus. */
export function AvatarFanout({ children, label }: { children: ReactNode; label: string }) {
  return (
    <span className="avatar-fanout" role="img" aria-label={label} tabIndex={0}>
      {children}
    </span>
  )
}

/* 8 — Checkmark draw: circle closes, then the tick draws itself. */
export function CheckmarkDraw({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`checkmark-draw ${className}`} fill="none"
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle className="checkmark-circle" cx="12" cy="12" r="9" />
      <path className="checkmark-tick" d="m8 12.5 2.7 2.7L16.5 9" />
    </svg>
  )
}

/* 7 — Swipe actions: drag/swipe a row left and the actions stretch in
   behind it. Snaps open past a threshold; actions stay keyboard-focusable
   (focusing one opens the row), and the row's own click still works. */
export function SwipeActions({ actions, children, label }: {
  actions: ReactNode; children: ReactNode; label: string
}) {
  const [dx, setDx] = useState(0)
  const [open, setOpen] = useState(false)
  const start = useRef<{ x: number; y: number; base: number; moved: boolean } | null>(null)
  const WIDTH = 128
  const shown = open ? -WIDTH : dx
  return (
    <div className="swipe-actions" role="group" aria-label={label}
      onFocus={() => setOpen(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false) }}>
      <div aria-hidden={!open} className="swipe-actions-behind"
        style={{ opacity: Math.min(1, Math.abs(shown) / WIDTH) }}>
        {actions}
      </div>
      <div className="swipe-actions-front"
        style={{ transform: `translateX(${shown}px)`, transition: start.current ? 'none' : undefined }}
        onPointerDown={(e) => {
          if (reduced()) return
          start.current = { x: e.clientX, y: e.clientY, base: open ? -WIDTH : 0, moved: false }
        }}
        onPointerMove={(e) => {
          const s = start.current
          if (!s) return
          const mx = e.clientX - s.x
          if (Math.abs(mx) > 6 && Math.abs(mx) > Math.abs(e.clientY - s.y)) {
            s.moved = true
            setOpen(false)
            setDx(Math.max(-WIDTH, Math.min(0, s.base + mx)))
          }
        }}
        onPointerUp={() => {
          const s = start.current
          start.current = null
          if (s?.moved) { setOpen(dx < -WIDTH / 2); setDx(0) }
        }}
        onPointerCancel={() => { start.current = null; setDx(0) }}
        onClickCapture={(e) => { if (open) { e.preventDefault(); e.stopPropagation(); setOpen(false) } }}>
        {children}
      </div>
    </div>
  )
}
