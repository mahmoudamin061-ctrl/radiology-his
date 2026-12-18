// ============================================================================
// Dashboard restructure kit — compact overview, shortcut views, FundFlow-style
// visualisations and live notifications, shared by all four role dashboards.
// Notifications are derived from the already-loaded (RLS-scoped) db rows;
// Supabase Realtime postgres_changes + a 30s polling fallback trigger a
// reload, and newly appearing items surface as toasts + a bell badge.
// ============================================================================
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { SwipeActions } from './micro'
import { supabase } from '../lib/supabase'
import { isSoundMuted, playNotificationSound, setSoundMuted } from '../lib/sound'
import { AnimatedNumber, Avatar, Badge, Card, Empty, StatusBadge, btnCls } from './ui'

export type NotifItem = {
  id: string
  title: string
  text: string
  /** ISO date/datetime used for sorting + relative time. */
  time?: string
  status?: string
  tone?: 'sky' | 'green' | 'amber' | 'rose' | 'teal' | 'slate'
  /** Dashboard tab key to open when clicked. */
  view: string
}

/** "today" / "yesterday" / "3d ago" / "in 2d" for a date or datetime. */
export function relativeTime(s?: string): string {
  if (!s) return ''
  const d = new Date(s.length <= 10 ? s + 'T12:00:00' : s)
  if (isNaN(d.getTime())) return ''
  const days = Math.round((new Date().setHours(12, 0, 0, 0) - d.setHours(12, 0, 0, 0)) / 864e5)
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days > 1) return `${days}d ago`
  if (days === -1) return 'tomorrow'
  return `in ${-days}d`
}

/**
 * Live notification bell: unread badge, dropdown panel, slide-in toasts.
 * Realtime subscriptions on `tables` (RLS decides visibility) plus a 30s
 * polling fallback both call `reload`; items whose id was not present on
 * the previous render are treated as new arrivals.
 */
export function NotificationBell({ items, tables, channelKey, reload, onNavigate }: {
  items: NotifItem[]
  tables: string[]
  channelKey: string
  reload?: () => Promise<void>
  onNavigate: (view: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [readIds, setReadIds] = useState<Set<string>>(new Set())
  const [toasts, setToasts] = useState<NotifItem[]>([])
  const [pulse, setPulse] = useState(0)
  const [muted, setMuted] = useState(isSoundMuted)
  const prevIds = useRef<Set<string> | null>(null)
  const reloadRef = useRef(reload)
  reloadRef.current = reload
  const wrapRef = useRef<HTMLDivElement>(null)

  const unread = items.filter(i => !readIds.has(i.id)).length

  // New-arrival detection: diff against the previous item set. The first
  // render only establishes the baseline (existing items start unread in
  // the badge, but do not toast).
  useEffect(() => {
    const ids = new Set(items.map(i => i.id))
    if (prevIds.current === null) { prevIds.current = ids; return }
    const fresh = items.filter(i => !prevIds.current!.has(i.id))
    prevIds.current = ids
    if (!fresh.length) return
    setPulse(p => p + 1)
    // Critical/urgent arrivals get the alert tone, everything else the chime.
    const critical = fresh.some(i => i.tone === 'rose' || /critical|urgent/i.test(`${i.status ?? ''} ${i.title}`))
    playNotificationSound(critical ? 'alert' : 'standard')
    setToasts(t => [...fresh.slice(0, 3), ...t].slice(0, 3))
    const timers = fresh.slice(0, 3).map(f =>
      setTimeout(() => setToasts(t => t.filter(x => x.id !== f.id)), 6500))
    return () => timers.forEach(clearTimeout)
  }, [items])

  // Realtime (best-effort) + polling fallback. Either path just reloads;
  // the diff above decides what is new. Errors are swallowed silently.
  useEffect(() => {
    let debounce: ReturnType<typeof setTimeout> | undefined
    const scheduleReload = () => {
      clearTimeout(debounce)
      debounce = setTimeout(() => { reloadRef.current?.().catch(() => {}) }, 600)
    }
    let channel: any = null
    try {
      if (supabase) {
        channel = supabase.channel(`radflow-notif-${channelKey}`)
        for (const table of tables) {
          channel.on('postgres_changes', { event: '*', schema: 'public', table }, scheduleReload)
        }
        channel.subscribe()
      }
    } catch { channel = null }
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') reloadRef.current?.().catch(() => {})
    }, 30000)
    return () => {
      clearInterval(poll)
      clearTimeout(debounce)
      if (channel && supabase) supabase.removeChannel(channel).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelKey, tables.join(',')])

  // Close the panel on outside click / Escape.
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  const openPanel = () => {
    setOpen(o => !o)
    if (!open) setReadIds(new Set(items.map(i => i.id)))
  }
  const go = (item: NotifItem) => {
    setReadIds(r => new Set(r).add(item.id))
    setToasts(t => t.filter(x => x.id !== item.id))
    setOpen(false)
    onNavigate(item.view)
  }

  return (
    <div ref={wrapRef} className="relative">
      <button type="button" onClick={openPanel} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        className="btn-on-gradient relative flex h-11 w-11 items-center justify-center rounded-full transition-all duration-300 hover:-translate-y-0.5 active:scale-95">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" /><path d="M13.7 20a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && (
          <span key={pulse} className="animate-bell-pulse absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-extrabold text-white glow-c glow-rose">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-pop absolute right-0 top-full z-50 mt-3 w-[min(92vw,400px)] overflow-hidden rounded-3xl border border-[#e3ecfa] bg-white text-left shadow-lift"
          role="menu" aria-label="Notifications">
          <div className="flex items-center justify-between gap-3 border-b border-[#eef4ff] px-5 py-3.5">
            <p className="text-sm font-extrabold text-[#0f2a5c]">Notifications</p>
            <span className="flex items-center gap-2.5">
              <button type="button" aria-pressed={muted}
                aria-label={muted ? 'Unmute notification sounds' : 'Mute notification sounds'}
                title={muted ? 'Notification sounds off' : 'Notification sounds on'}
                onClick={() => { const m = !muted; setMuted(m); setSoundMuted(m) }}
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-colors duration-200 hover:bg-[#eff6ff] hover:text-[#1d4ed8]">
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M11 5 6 9H3v6h3l5 4z" />
                  {muted
                    ? <><path d="m16 9 5 6" /><path d="m21 9-5 6" /></>
                    : <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.4 5.6a9 9 0 0 1 0 12.8" /></>}
                </svg>
              </button>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> Live
              </span>
            </span>
          </div>
          <div className="max-h-[380px] overflow-y-auto p-2">
            {items.length === 0
              ? <div className="px-4 py-8 text-center">
                  <p className="text-sm font-bold text-[#0f2a5c]">No notifications yet</p>
                  <p className="mt-1 text-[13px] text-slate-500">New bookings, studies, reports and messages will appear here live.</p>
                </div>
              : items.map(item => (
                <button key={item.id} type="button" onClick={() => go(item)}
                  className="flex w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors duration-150 hover:bg-[#eff6ff]">
                  <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                    readIds.has(item.id) ? 'bg-slate-200' : 'bg-[#2563eb]'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#0f2a5c]">{item.title}</span>
                      {item.status && <StatusBadge status={item.status} />}
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{item.text}</span>
                  </span>
                  <span className="shrink-0 pt-0.5 text-[10px] font-medium tabular-nums text-slate-400">{relativeTime(item.time)}</span>
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Live arrival toasts */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-50 grid w-[min(92vw,360px)] gap-2 print:hidden" aria-live="polite">
        {toasts.map(item => (
          <button key={item.id} type="button" onClick={() => go(item)}
            className={`toast-fill animate-toast-in pointer-events-auto flex items-start gap-3 rounded-3xl p-4 text-left transition-transform duration-200 hover:-translate-y-0.5 ${
              item.tone === 'rose' ? 'toast-error'
              : item.tone === 'amber' ? 'toast-warning'
              : item.tone === 'green' || item.tone === 'teal' ? 'toast-success'
              : 'toast-info'}`}>
            <span aria-hidden className="toast-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" /><path d="M13.7 20a2 2 0 0 1-3.4 0" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-extrabold">{item.title}</span>
              <span className="toast-sub mt-0.5 block text-[13px] leading-snug">{item.text}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** View wrapper: fade/slide transition whenever the dashboard view changes. */
export function ViewShell({ viewKey, children }: { viewKey: string; children: ReactNode }) {
  return <div key={viewKey} className="animate-view-in min-w-0 space-y-8">{children}</div>
}

/** Shortcut tile: opens a dashboard view instead of scrolling to it. */
export function ShortcutTile({ title, summary, count, onClick }: {
  title: string; summary: string; count?: number; onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick}
      className="group flex min-w-0 items-center gap-4 rounded-3xl border border-[#e3ecfa] bg-white p-5 text-left shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-[#a9c3ea] hover:shadow-lift active:scale-[.98]">
      <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563eb] to-[#06b6d4] text-white shadow-glow transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="8" height="8" rx="2.5" /><rect x="13" y="3" width="8" height="8" rx="2.5" />
          <rect x="3" y="13" width="8" height="8" rx="2.5" /><rect x="13" y="13" width="8" height="8" rx="2.5" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-[15px] font-extrabold leading-snug text-[#0f2a5c]">{title}</span>
          {!!count && <span className="badge badge-rose shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold">{count}</span>}
        </span>
        <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{summary}</span>
      </span>
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eff6ff] text-[#2563eb] transition-all duration-300 group-hover:translate-x-1 group-hover:bg-[#2563eb] group-hover:text-white">
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
    </button>
  )
}

/**
 * Animated pipeline flow for a headline metric trio: three nodes on a
 * gradient track, pulse dots travelling left -> right, dashed flow line
 * and gently breathing node rings. Constant subtle motion (disabled
 * under prefers-reduced-motion), no hover movement. Middle node is the
 * hero number; labels sit under the nodes so nothing is clipped.
 */
export function CirclesViz({ title, subtitle, items }: {
  title: string; subtitle?: string
  items: { label: string; value: number; sub?: string }[]
}) {
  const tones = [
    { node: 'circle-pale glow-c glow-sky', halo: 'bg-sky-400/35' },
    { node: 'bg-gradient-to-br from-[#2563eb] via-[#3b82f6] to-[#06b6d4] text-white shadow-glow', halo: 'bg-blue-500/35' },
    { node: 'circle-mint glow-c glow-green', halo: 'bg-emerald-400/35' },
  ]
  return (
    <Card title={title} subtitle={subtitle}>
      <div className="relative px-1 pb-2 pt-6">
        {/* track through the node centres (nodes sit in 3 equal columns) */}
        <div aria-hidden className="flow-track absolute left-[16.66%] right-[16.66%] top-[66px] h-[5px] -translate-y-1/2 overflow-hidden rounded-full min-[480px]:top-[74px]">
          <span className="flow-dash absolute inset-0" />
        </div>
        {/* travelling pulse dots */}
        {[0, 1.2, 2.4].map(delay => (
          <span key={delay} aria-hidden
            className="flow-dot absolute top-[66px] z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_3px_rgba(37,99,235,.35),0_2px_6px_rgba(37,99,235,.5)] min-[480px]:top-[74px]"
            style={{ animationDelay: `${delay}s` }} />
        ))}
        <div className="relative grid grid-cols-3">
          {items.slice(0, 3).map((item, i) => {
            const hero = i === 1
            return (
              <div key={item.label} className="flex min-w-0 flex-col items-center text-center"
                title={`${item.label}: ${item.value}`}>
                <span className="relative flex h-[84px] items-center justify-center min-[480px]:h-[100px]">
                  <span aria-hidden className={`flow-halo absolute rounded-full ${tones[i].halo} ${hero ? 'h-[84px] w-[84px] min-[480px]:h-[100px] min-[480px]:w-[100px]' : 'h-[72px] w-[72px] min-[480px]:h-[84px] min-[480px]:w-[84px]'}`}
                    style={{ animationDelay: `${i * 0.55}s` }} />
                  <span className={`flow-node relative z-10 flex flex-col items-center justify-center rounded-full ${tones[i].node} ${hero ? 'h-[84px] w-[84px] min-[480px]:h-[100px] min-[480px]:w-[100px]' : 'h-[72px] w-[72px] min-[480px]:h-[84px] min-[480px]:w-[84px]'}`}
                    style={{ animationDelay: `${i * 0.55}s` }}>
                    <span className={`font-extrabold leading-none tabular-nums ${hero ? 'text-[26px] min-[480px]:text-[30px]' : 'text-[21px] min-[480px]:text-[24px]'}`}>
                      <AnimatedNumber value={item.value} />
                    </span>
                  </span>
                </span>
                <span className="mt-3 max-w-full px-1 text-[12px] font-bold leading-tight text-[#0f2a5c] min-[480px]:text-[13px]">
                  {item.label}
                </span>
                {item.sub && <span className="mt-0.5 text-[11px] leading-tight text-slate-400">{item.sub}</span>}
                {i < 2 && (
                  <span aria-hidden className="pointer-events-none absolute top-[42px] hidden text-[#93c5fd] min-[480px]:top-[50px] sm:block"
                    style={{ left: `${33.33 * (i + 1)}%`, transform: 'translate(-50%,-50%)' }}>
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m9 5 7 7-7 7" />
                    </svg>
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </Card>
  )
}

/**
 * Fluid curve through points: Catmull-Rom spline as cubic Beziers, with
 * control points clamped to [minY, maxY] so the line never overshoots
 * the chart area. Shared by the health card and the admin trend chart.
 */
export function smoothPath(coords: readonly (readonly [number, number])[], minY: number, maxY: number): string {
  if (!coords.length) return ''
  if (coords.length === 1) return `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`
  const clampY = (y: number) => Math.min(maxY, Math.max(minY, y))
  let d = `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)]
    const p1 = coords[i]
    const p2 = coords[i + 1]
    const p3 = coords[Math.min(coords.length - 1, i + 2)]
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = clampY(p1[1] + (p2[1] - p0[1]) / 6)
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = clampY(p2[1] - (p3[1] - p1[1]) / 6)
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
}

/**
 * FundFlow "financial health" gradient card: big percentage, animated
 * sparkline of a real series, optional click-through.
 */
export function HealthCard({ title, pct, label, series, onClick }: {
  title: string; pct: number; label: string; series: number[]; onClick?: () => void
}) {
  const pts = series.length > 1 ? series : [0, pct]
  const max = Math.max(1, ...pts)
  const W = 320, H = 92, P = 8
  const step = (W - P * 2) / (pts.length - 1)
  const coords = pts.map((v, i) => [P + i * step, H - P - (v / max) * (H - P * 2)] as const)
  const line = smoothPath(coords, P - 2, H - P + 2)
  const area = `${line} L${(W - P).toFixed(1)},${H} L${P},${H} Z`
  const gradId = `health-area-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const inner = (
    <>
      <span aria-hidden className="absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/15 transition-transform duration-500 group-hover:scale-125" />
      <span aria-hidden className="absolute -bottom-16 right-24 h-36 w-36 rounded-full bg-cyan-300/25" />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-blue-100">{title}</p>
          <p className="mt-1 text-[38px] font-extrabold leading-none tabular-nums tracking-tight">
            <AnimatedNumber value={`${Math.round(pct)}%`} />
          </p>
          <p className="mt-1.5 text-xs text-blue-100/85">{label}</p>
        </div>
        {onClick && (
          <span aria-hidden className="chip-on-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-300 group-hover:translate-x-1">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="relative mt-3 w-full" role="img" aria-label={`${title}: ${Math.round(pct)}%`}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.38" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradId})`} className="chart-area" />
        <path d={line} fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
          pathLength={1} className="chart-line" style={{ filter: 'drop-shadow(0 2px 3px rgba(255,255,255,.35))' }} />
        {coords.map(([x, y], i) => {
          const last = i === coords.length - 1
          return (
            <g key={i} className="chart-dot" style={{ animationDelay: `${0.5 + i * 0.09}s` }}>
              {last && <circle cx={x} cy={y} r="8" fill="rgba(255,255,255,.28)" />}
              <circle cx={x} cy={y} r={last ? 4.5 : 3} fill="#fff" stroke="#2563eb" strokeWidth="1.6">
                <title>{pts[i]}</title>
              </circle>
            </g>
          )
        })}
      </svg>
    </>
  )
  const cls = 'group relative block w-full overflow-hidden rounded-3xl bg-gradient-to-br from-[#1d4ed8] via-[#2563eb] to-[#06b6d4] p-6 text-left text-white glow-c glow-blue glow-hover transition-all duration-300 hover:-translate-y-1'
  return onClick
    ? <button type="button" onClick={onClick} className={cls}>{inner}</button>
    : <section className={cls}>{inner}</section>
}

export type RailItem = {
  id: string; title: string; sub?: string; status?: string; time?: string; onClick?: () => void
}

/** FundFlow "Transactions" right rail: recent activity with status pills. */
export function ActivityRail({ title, subtitle, items, emptyText, actionLabel, onAction }: {
  title: string; subtitle?: string; items: RailItem[]; emptyText: string
  actionLabel?: string; onAction?: () => void
}) {
  return (
    <Card title={title} subtitle={subtitle}
      action={actionLabel && onAction
        ? <button type="button" onClick={onAction}
            className="btn-navy rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-300 hover:-translate-y-0.5 active:scale-95">
            {actionLabel}
          </button>
        : undefined}>
      {items.length === 0
        ? <Empty title="Nothing here yet" text={emptyText} />
        : (
          <ul className="space-y-1">
            {items.map(item => {
              const row = (
                <>
                  <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#eff6ff] text-[#2563eb]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 12h4l2.5-6 4 12L16 12h5" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-snug text-[#0f2a5c]">{item.title}</span>
                    {item.sub && <span className="mt-0.5 block text-xs leading-snug text-slate-500">{item.sub}</span>}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1.5">
                    {item.status && <StatusBadge status={item.status} />}
                    {item.time && <span className="pr-1 text-[10px] font-medium leading-none tabular-nums text-slate-400">{relativeTime(item.time)}</span>}
                  </span>
                </>
              )
              return (
                <li key={item.id}>
                  {item.onClick
                    ? <button type="button" onClick={item.onClick}
                        className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors duration-200 hover:bg-[#eff6ff]">
                        {row}
                      </button>
                    : <div className="flex items-center gap-3 rounded-2xl px-3 py-3">{row}</div>}
                </li>
              )
            })}
          </ul>
        )}
    </Card>
  )
}

/** Upcoming list rows with date chips + status pills (FundFlow payments). */
export function UpcomingList({ title, subtitle, items, emptyText, actionLabel, onAction }: {
  title: string; subtitle?: string
  items: { id: string; dateLabel: string; title: string; sub?: string; status?: string; onClick?: () => void }[]
  emptyText: string; actionLabel?: string; onAction?: () => void
}) {
  return (
    <Card title={title} subtitle={subtitle}
      action={actionLabel && onAction
        ? <button type="button" onClick={onAction}
            className="btn-navy rounded-full px-3.5 py-1.5 text-xs font-bold transition-all duration-300 hover:-translate-y-0.5 active:scale-95">
            {actionLabel}
          </button>
        : undefined}>
      {items.length === 0
        ? <Empty title="Nothing upcoming" text={emptyText} />
        : (
          <ul className="space-y-2.5">
            {items.map(item => {
              const row = (
                <>
                  <span className="chip-date shrink-0 rounded-xl px-2.5 py-1.5 text-center text-[11px] font-extrabold leading-tight">
                    {item.dateLabel}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-snug text-[#0f2a5c]">{item.title}</span>
                    {item.sub && <span className="mt-0.5 block text-xs leading-snug text-slate-500">{item.sub}</span>}
                  </span>
                  {item.status && <StatusBadge status={item.status} />}
                </>
              )
              return (
                <li key={item.id}>
                  {item.onClick
                    ? /* Swipe actions: swipe left, Open stretches in behind */
                      <SwipeActions label={`${item.title} actions`}
                        actions={<button type="button" onClick={item.onClick}
                          className="btn-primary rounded-2xl text-sm font-bold text-white">Open</button>}>
                        <button type="button" onClick={item.onClick}
                          className="flex w-full items-center gap-3 rounded-2xl border border-[#e3ecfa] bg-[#f8fbff] px-3.5 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#a9c3ea] hover:shadow-card">
                          {row}
                        </button>
                      </SwipeActions>
                    : <div className="flex items-center gap-3 rounded-2xl border border-[#e3ecfa] bg-[#f8fbff] px-3.5 py-3">{row}</div>}
                </li>
              )
            })}
          </ul>
        )}
    </Card>
  )
}

/** FundFlow "Quick transfer" card: avatar row + one primary action. */
export function QuickAction({ title, summary, people, buttonLabel, onClick }: {
  title: string; summary: string; people: string[]; buttonLabel: string; onClick: () => void
}) {
  return (
    <Card title={title} subtitle={summary}>
      {people.length > 0 && (
        <div className="mb-5 flex items-center gap-3">
          <div className="flex -space-x-2.5">
            {people.slice(0, 5).map(name => (
              <span key={name} title={name} className="rounded-full ring-[3px] ring-white transition-transform duration-200 hover:-translate-y-1">
                <Avatar name={name} className="h-11 w-11 text-xs" />
              </span>
            ))}
          </div>
          <p className="min-w-0 text-sm font-semibold leading-snug text-slate-600">
            {people.slice(0, 2).join(', ')}{people.length > 2 ? ` +${people.length - 2} more` : ''}
          </p>
        </div>
      )}
      <button type="button" onClick={onClick} className={`${btnCls} w-full`}>{buttonLabel}</button>
    </Card>
  )
}

/** Small tone badge re-export convenience for rail headers. */
export { Badge }

/** Caps a long card list at `cap` items with a view-all expansion. */
export function Capped({ children, cap = 6 }: { children: ReactNode; cap?: number }) {
  const [expanded, setExpanded] = useState(false)
  const items = Array.isArray(children) ? children : [children]
  if (items.length <= cap) return <>{items}</>
  return (
    <>
      {expanded ? items : items.slice(0, cap)}
      <div className="col-span-full">
        <button type="button" onClick={() => setExpanded(e => !e)}
          className="btn-ghost inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 hover:-translate-y-0.5 active:scale-[.97]">
          {expanded ? 'Show less' : `View all ${items.length}`}
          <span aria-hidden className={`transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}>▾</span>
        </button>
      </div>
    </>
  )
}
