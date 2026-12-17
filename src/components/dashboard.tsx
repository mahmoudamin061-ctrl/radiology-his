// ============================================================================
// Dashboard restructure kit — compact overview, shortcut views, FundFlow-style
// visualisations and live notifications, shared by all four role dashboards.
// Notifications are derived from the already-loaded (RLS-scoped) db rows;
// Supabase Realtime postgres_changes + a 30s polling fallback trigger a
// reload, and newly appearing items surface as toasts + a bell badge.
// ============================================================================
import { useEffect, useRef, useState, type ReactNode } from 'react'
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
          <span key={pulse} className="animate-bell-pulse absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-extrabold text-white shadow">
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
                  <span className="shrink-0 text-[11px] font-semibold text-slate-400">{relativeTime(item.time)}</span>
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
 * FundFlow-style overlapping circles for a headline metric trio: the middle
 * (gradient) circle is the hero number, flanked by two soft circles.
 */
export function CirclesViz({ title, subtitle, items }: {
  title: string; subtitle?: string
  items: { label: string; value: number; sub?: string }[]
}) {
  const [a, b, c] = items
  const circle = (item: { label: string; value: number; sub?: string }, cls: string, delay: number, labelCls = '') => (
    <div className={`animate-circle-pop relative flex shrink-0 flex-col items-center justify-center rounded-full text-center ${cls}`}
      style={{ animationDelay: `${delay}ms` }} title={`${item.label}: ${item.value}`}>
      <span className="text-[20px] font-extrabold leading-none tabular-nums min-[1500px]:text-[24px]">
        <AnimatedNumber value={item.value} />
      </span>
      <span className={`mt-1 max-w-[88%] px-1 text-[10px] font-semibold leading-tight opacity-80 min-[1500px]:text-[11px] ${labelCls}`}>{item.label}</span>
      {item.sub && <span className="text-[10px] leading-tight opacity-60">{item.sub}</span>}
    </div>
  )
  return (
    <Card title={title} subtitle={subtitle}>
      <div className="flex items-center justify-center px-1 py-4">
        {a && circle(a, 'circle-pale glow-c glow-sky z-0 h-[84px] w-[84px] min-[480px]:h-[104px] min-[480px]:w-[104px] min-[1500px]:h-[124px] min-[1500px]:w-[124px]', 0, 'pr-3.5')}
        {b && circle(b, 'z-10 -mx-2.5 h-[112px] w-[112px] bg-gradient-to-br from-[#2563eb] via-[#3b82f6] to-[#06b6d4] text-white shadow-glow ring-8 ring-white min-[480px]:-mx-3 min-[480px]:h-[136px] min-[480px]:w-[136px] min-[1500px]:-mx-4 min-[1500px]:h-[156px] min-[1500px]:w-[156px]', 120)}
        {c && circle(c, 'circle-mint glow-c glow-green z-0 h-[84px] w-[84px] min-[480px]:h-[104px] min-[480px]:w-[104px] min-[1500px]:h-[124px] min-[1500px]:w-[124px]', 240, 'pl-3.5')}
      </div>
    </Card>
  )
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
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${(W - P).toFixed(1)},${H} L${P},${H} Z`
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
        <path d={area} fill="rgba(255,255,255,.18)" className="chart-area" />
        <path d={line} fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
          pathLength={1} className="chart-line" />
        {coords.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i === coords.length - 1 ? 4.5 : 3} fill="#fff"
            className="chart-dot" style={{ animationDelay: `${0.5 + i * 0.09}s` }}>
            <title>{pts[i]}</title>
          </circle>
        ))}
      </svg>
    </>
  )
  const cls = 'group relative block w-full overflow-hidden rounded-3xl bg-gradient-to-br from-[#1d4ed8] via-[#2563eb] to-[#06b6d4] p-6 text-left text-white shadow-glow transition-all duration-300 hover:-translate-y-1 hover:shadow-lift'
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
            className="rounded-full bg-[#0f2a5c] px-3.5 py-1.5 text-xs font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#2563eb] active:scale-95">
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
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {item.status && <StatusBadge status={item.status} />}
                    {item.time && <span className="text-[11px] font-semibold text-slate-400">{relativeTime(item.time)}</span>}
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
            className="rounded-full bg-[#0f2a5c] px-3.5 py-1.5 text-xs font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#2563eb] active:scale-95">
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
                    ? <button type="button" onClick={item.onClick}
                        className="flex w-full items-center gap-3 rounded-2xl border border-[#e3ecfa] bg-[#f8fbff] px-3.5 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#a9c3ea] hover:shadow-card">
                        {row}
                      </button>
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
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#c7dbfa] bg-white px-4 py-2 text-sm font-semibold text-[#1d4ed8] shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#eff6ff] hover:shadow-card active:scale-[.97]">
          {expanded ? 'Show less' : `View all ${items.length}`}
          <span aria-hidden className={`transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}>▾</span>
        </button>
      </div>
    </>
  )
}
