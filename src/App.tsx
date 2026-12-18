// ============================================================================
// RadFlow — Radiology Hospital Information System, application shell (SBES150 Phase 2)
// ----------------------------------------------------------------------------
// Owns: the Supabase-backed database state (loaded from Postgres under RLS,
// written back by src/lib/remote.ts), the Supabase Auth session, view
// routing, toasts, header/footer and role-based dashboard dispatch.
// Screens live in src/pages/*, shared UI in src/components/ui.tsx, business
// rules in src/lib/core.js — re-enforced by Postgres constraints/triggers.
// ============================================================================
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { profileOf, type DB, type Row } from './lib/core'
import { supabase, supabaseConfigured } from './lib/supabase'
import { emptyDb, loadRemoteDb, syncDiff } from './lib/remote'
import { Avatar, LogoMark, Wordmark, type Ctx } from './components/ui'
import { SkeletonHandoff, CheckmarkDraw } from './components/micro'
import { armNotificationSounds, playNotificationSound } from './lib/sound'
// Route-level code splitting: each role dashboard (and the photo bundle)
// loads only when its screen is opened.
const Home = lazy(() => import('./pages/Visitor').then(m => ({ default: m.Home })))
const ExamsPage = lazy(() => import('./pages/Visitor').then(m => ({ default: m.ExamsPage })))
const DoctorsPage = lazy(() => import('./pages/Visitor').then(m => ({ default: m.DoctorsPage })))
const ContactPage = lazy(() => import('./pages/Visitor').then(m => ({ default: m.ContactPage })))
const TeamPage = lazy(() => import('./pages/Visitor').then(m => ({ default: m.TeamPage })))
const LoginPage = lazy(() => import('./pages/Auth').then(m => ({ default: m.LoginPage })))
const RegisterPage = lazy(() => import('./pages/Auth').then(m => ({ default: m.RegisterPage })))
const ProfilePage = lazy(() => import('./pages/Auth').then(m => ({ default: m.ProfilePage })))
const PatientDash = lazy(() => import('./pages/Patient').then(m => ({ default: m.PatientDash })))
const DoctorDash = lazy(() => import('./pages/Doctor').then(m => ({ default: m.DoctorDash })))
const TechDash = lazy(() => import('./pages/Technician').then(m => ({ default: m.TechDash })))
const AdminDash = lazy(() => import('./pages/Admin').then(m => ({ default: m.AdminDash })))
const ChatPage = lazy(() => import('./pages/Chat').then(m => ({ default: m.ChatPage })))


type ToastKind = 'success' | 'error' | 'info' | 'warning'
type Toast = { id: number; msg: string; kind: ToastKind }

const PUBLIC_VIEWS = ['home', 'exams', 'doctors', 'contact', 'login', 'register', 'team']

/* Hash routing: every view (and dashboard tab) lives in the URL hash so
   browser Back/Forward, refresh and deep links restore the same screen
   instead of leaving the SPA. Hand-rolled, no router dependency. */
const VIEW_HASH: Record<string, string> = {
  home: '#/home', exams: '#/exams', doctors: '#/doctors', contact: '#/contact',
  team: '#/team', login: '#/signin', register: '#/register',
  profile: '#/profile', chat: '#/chat', dashboard: '#/dashboard',
}
const HASH_VIEW: Record<string, string> = {
  home: 'home', exams: 'exams', doctors: 'doctors', contact: 'contact',
  team: 'team', signin: 'login', login: 'login', register: 'register',
  signup: 'register', profile: 'profile', chat: 'chat', dashboard: 'dashboard',
}
function parseHash(): { view: string; tab: string | null } {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const view = HASH_VIEW[parts[0] ?? ''] ?? 'home'
  return { view, tab: view === 'dashboard' && parts[1] ? parts[1] : null }
}
const hashFor = (view: string, tab?: string | null) =>
  VIEW_HASH[view] + (view === 'dashboard' && tab ? `/${tab}` : '')

export default function App() {
  const [db, setDb] = useState<DB>(emptyDb)
  const [authId, setAuthId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [view, setView] = useState(() => parseHash().view)
  const [dashTab, setDashTabState] = useState<string | null>(() => parseHash().tab)
  /* False until the first session+data load settles: refresh shows a
     neutral splash instead of flashing the public homepage. */
  const [authReady, setAuthReady] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [toastsExpanded, setToastsExpanded] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  // Dark mode: index.html sets the class before first paint (saved choice,
  // else system preference); state here only mirrors it for the toggle icon.
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
  const [squash, setSquash] = useState(0)
  const toggleDark = (e?: React.MouseEvent) => {
    setSquash((n) => n + 1)
    const next = !dark
    const apply = () => {
      setDark(next)
      document.documentElement.classList.toggle('dark', next)
    }
    // Dark-mode wipe: the new theme spreads from the toggle like ink
    // (View Transitions clip-path circle; instant fallback elsewhere).
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const startVT = (document as any).startViewTransition?.bind(document)
    if (startVT && !reducedMotion) {
      const r = (e?.currentTarget as HTMLElement | undefined)?.getBoundingClientRect()
      document.documentElement.style.setProperty('--wipe-x', r ? `${r.left + r.width / 2}px` : '50%')
      document.documentElement.style.setProperty('--wipe-y', r ? `${r.top + r.height / 2}px` : '50%')
      startVT(apply)
    } else apply()
    try { localStorage.setItem('radflow-theme', next ? 'dark' : 'light') } catch { /* private mode */ }
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', next ? '#161a20' : '#eef4ff')
  }
  const themeToggle = (
    <button key={squash} type="button" onClick={toggleDark}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark} title={dark ? 'Light mode' : 'Dark mode'}
      className={`btn-icon ${squash ? 'toggle-squash' : ''} flex h-11 w-11 shrink-0 items-center justify-center rounded-full`}>
      {dark ? (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        </svg>
      )}
    </button>
  )

  // Notification sounds unlock on the first user gesture (autoplay policy).
  useEffect(() => { armNotificationSounds() }, [])
  // Navbar glass strengthens once the page scrolls under it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const [bookIntent, setBookIntent] = useState<any>(null)
  const [examIntent, setExamIntent] = useState<{ modalities: string[] } | null>(null)
  const dbRef = useRef(db)
  dbRef.current = db


  const user: Row | null = useMemo(
    () => db.users.find(u => u.auth_id === authId && u.is_active !== false) ?? null,
    [db, authId],
  )
  const profile = useMemo(() => profileOf(db, user), [db, user])

  const reload = async () => {
    try {
      const fresh = await loadRemoteDb()
      dbRef.current = fresh
      setDb(fresh)
      setLoadError('')
    } catch (e: any) {
      setLoadError(e?.message || 'Could not load data from Supabase.')
    } finally { setLoading(false); setAuthReady(true) }
  }

  // Supabase Auth session + initial load; reload whenever the session changes
  // so RLS-visible rows always match the signed-in role.
  useEffect(() => {
    if (!supabaseConfigured || !supabase) {
      setLoadError('Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
      setLoading(false); setAuthReady(true)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setAuthId(data.session?.user.id ?? null)
      reload()
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setAuthId(session?.user.id ?? null)
      reload()
    })
    return () => sub.subscription.unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Run a mutation on a cloned draft, write it to Postgres, return result. */
  const update = (fn: (draft: DB) => any) => {
    // Clone from the ref (always latest) so async handlers (image uploads)
    // cannot overwrite mutations made while they were reading files.
    const prev: DB = JSON.parse(JSON.stringify(dbRef.current))
    const draft: DB = JSON.parse(JSON.stringify(dbRef.current))
    const result = fn(draft)
    if (result?.ok === false) return result
    dbRef.current = draft
    setDb(draft)
    // Persist to Postgres; on any RLS/constraint error reload the truth.
    syncDiff(prev, draft)
      .then(() => reload())
      .catch((e: any) => { flash(e?.message || 'Database rejected the change.', 'error'); reload() })
    return result
  }

  const flash = (msg: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random()
    setToasts(prev => [...prev, { id, msg, kind }])
    playNotificationSound(kind === 'error' || kind === 'warning' ? 'alert' : 'standard')
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 6000)
  }

  const navigate = (v: string, tab: string | null, replace = false) => {
    const hash = hashFor(v, tab)
    if (window.location.hash !== hash) {
      if (replace) window.history.replaceState(null, '', hash)
      else window.history.pushState(null, '', hash)
    }
    setView(v)
    setDashTabState(tab)
    setMenuOpen(false)
    window.scrollTo({ top: 0 })
  }
  const go = (v: string) => {
    // Auth guard: private views bounce visitors to sign-in.
    if (!PUBLIC_VIEWS.includes(v) && !user) v = 'login'
    navigate(v, null)
  }
  /* Dashboard tab clicks (sidebar, shortcuts, notifications) push history. */
  const setDashTab = (slug: string) => navigate('dashboard', slug)

  /* Back/Forward + manual hash edits restore the matching view/tab. */
  const userRef = useRef(user)
  userRef.current = user
  useEffect(() => {
    const onPop = () => {
      const { view: v, tab } = parseHash()
      if (!PUBLIC_VIEWS.includes(v) && !userRef.current) {
        navigate('login', null, true)
        return
      }
      setView(v)
      setDashTabState(tab)
      setMenuOpen(false)
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener('hashchange', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('hashchange', onPop)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* Once the session is known, reconcile the URL with the guards:
     private deep link signed-out -> sign-in; sign-in/register while
     signed in -> own dashboard; unknown/empty hash -> canonical. */
  useEffect(() => {
    if (!authReady) return
    if (!PUBLIC_VIEWS.includes(view) && !user) navigate('login', null, true)
    else if ((view === 'login' || view === 'register') && user) navigate('dashboard', null, true)
    else if (window.location.hash !== hashFor(view, dashTab)) {
      window.history.replaceState(null, '', hashFor(view, dashTab))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user])

  const onLogin = (u: Row) => {
    if (u?.auth_id) setAuthId(u.auth_id)
    navigate('dashboard', null)
    flash(`Welcome back, ${u.username}. Signed in as ${u.role}.`)
  }
  const signOut = async () => {
    await supabase?.auth.signOut()
    setAuthId(null)
    navigate('home', null, true)
    flash('Signed out. See you soon.')
  }
  // Data now lives in Postgres; "reset" only reloads the current truth.
  const resetDemo = () => { reload(); flash('Data reloaded from the database.') }

  const ctx: Ctx = { db, update, flash, go, user, profile, resetDemo, reload, bookIntent, setBookIntent, examIntent, setExamIntent, dashTab, setDashTab }

  const nav: [string, string][] = [
    ['home', 'Home'], ['exams', 'Exams & Prices'], ['doctors', 'Doctors'],
    ['contact', 'Contact'],
    ...(user
      ? [['dashboard', 'My Dashboard'], ['profile', 'My Profile'], ['chat', 'Assistant Chat']] as [string, string][]
      : [['login', 'Sign In'], ['register', 'Register']] as [string, string][]),
  ]

  if (!authReady) {
    return (
      <div className="auth-splash flex min-h-screen flex-col items-center justify-center gap-5" role="status" aria-label="Loading">
        <span className="flex items-center gap-3">
          <LogoMark className="h-12 w-12" dark={dark} />
          <Wordmark className="block text-2xl" dark={dark} />
        </span>
        <span aria-hidden className="h-9 w-9 animate-spin rounded-full border-4 border-[#bfdbfe] border-t-[#2563eb]" />
      </div>
    )
  }

  const authView = view === 'login' || view === 'register'
  return (
    <div className="flex min-h-screen flex-col">
      {/* ---------- Header ---------- */}
      <header className={`sticky top-0 z-40 border-b text-[#0f2a5c] backdrop-blur-xl backdrop-saturate-150 transition-all duration-500 print:hidden ${
          scrolled
            ? 'border-[#c7dbfa]/80 bg-white/85 shadow-[0_10px_24px_-20px_rgba(15,23,42,.30)]'
            : 'border-white/50 bg-white/65 shadow-[0_6px_18px_-16px_rgba(15,23,42,.22)]'}`}>
        <div className="mx-auto max-w-[1600px]">
        <div className="flex items-center gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <button onClick={() => go('home')} className="flex min-w-0 items-center gap-3 text-left" aria-label="RadFlow home">
            <LogoMark className="h-11 w-11 shrink-0" dark={dark} />
            <Wordmark className="block text-xl" dark={dark} />
          </button>

          <nav className="ml-auto hidden shrink-0 items-center gap-1.5 text-[13px] lg:flex" aria-label="Main">
            {nav.map(([v, label]) => (
              <button key={v} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}
                className={`${view === v ? '' : 'nav-link '}min-h-[44px] whitespace-nowrap rounded-full px-3 py-2 transition-all duration-300 ${view === v ? 'bg-gradient-to-r from-[#2563eb] to-[#06b6d4] font-bold text-white shadow-glow' : 'font-medium text-slate-600 hover:bg-[#eff6ff] hover:text-[#1d4ed8]'}`}>
                {label}
              </button>
            ))}
            <span className="ml-2 shrink-0">{themeToggle}</span>
            {user && (
              <>
                <span className="ml-3 flex shrink-0 items-center gap-2.5 border-l border-[#e3ecfa] pl-4">
                  <Avatar name={profile?.full_name ?? user.username} className="h-9 w-9 text-[11px]" />
                  <span className="hidden leading-tight min-[1440px]:block">
                    <span className="block max-w-[180px] truncate text-[13px] font-bold text-[#0f2a5c]">{profile?.full_name ?? user.username}</span>
                    <span className="block text-[11px] font-semibold capitalize text-slate-500">{user.role}</span>
                  </span>
                </span>
                <button onClick={signOut} className="btn-ghost ml-2 min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 py-2 font-semibold transition-all duration-300 hover:-translate-y-px active:scale-[.97]">Sign Out</button>
              </>
            )}
          </nav>

          <span className="ml-auto shrink-0 lg:hidden">{themeToggle}</span>
          <button className="btn-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl backdrop-blur transition active:scale-[.96] lg:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}
            onClick={() => setMenuOpen(o => !o)}>
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>

        {/* Mobile nav */}
        {menuOpen && (
          <nav className="origin-menu grid gap-1 border-t border-white/60 bg-white/90 px-4 py-3 text-sm backdrop-blur-xl backdrop-saturate-150 lg:hidden" aria-label="Mobile">
            {nav.map(([v, label]) => (
              <button key={v} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}
                className={`min-h-[44px] rounded-2xl px-4 py-2.5 text-left transition-all duration-300 ${view === v ? 'bg-gradient-to-r from-[#2563eb] to-[#06b6d4] font-semibold text-white shadow-glow' : 'text-slate-600 hover:bg-[#eff6ff] hover:text-[#1d4ed8]'}`}>
                {label}
              </button>
            ))}
            {user && (
              <button onClick={signOut} className="min-h-[44px] rounded-xl px-4 py-2.5 text-left text-slate-600 transition hover:bg-white">
                Sign Out ({profile?.full_name ?? user.username} · {user.role})
              </button>
            )}
          </nav>
        )}
        </div>
      </header>

      {/* ---------- Toasts ---------- */}
      {/* Toast stack: notifications compress into a pile, expand on hover/focus */}
      <div className="toast-stack fixed bottom-4 right-4 z-50 grid w-[min(92vw,384px)] print:hidden" aria-live="polite"
        onMouseEnter={() => setToastsExpanded(true)} onMouseLeave={() => setToastsExpanded(false)}
        onFocus={() => setToastsExpanded(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setToastsExpanded(false) }}>
        {toasts.map((t, i) => {
          const depth = toasts.length - 1 - i
          const piled = !toastsExpanded && depth > 0
          return (
          <div key={t.id} role={t.kind === 'error' || t.kind === 'warning' ? 'alert' : 'status'}
            style={piled ? {
              transform: `translateY(${depth * 14}px) scale(${1 - depth * 0.045})`,
              marginTop: depth === toasts.length - 1 && i === 0 ? 0 : -52,
              opacity: Math.max(0.35, 1 - depth * 0.3), zIndex: i,
            } : { marginTop: i === 0 ? 0 : 8, zIndex: i }}
            className={`toast-item toast-fill toast-${t.kind} animate-toast-in relative flex items-start gap-3 rounded-3xl p-4 text-sm font-semibold`}>
            <span aria-hidden className="toast-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl">
              {t.kind === 'success' ? <CheckmarkDraw /> : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                {t.kind === 'info'
                    ? <><path d="M12 11v6" /><path d="M12 7.5h.01" /></>
                    : <><path d="M12 7v6" /><path d="M12 16.5h.01" /></>}
              </svg>
              )}
            </span>
            <span className="min-w-0 flex-1 leading-snug">{t.msg}</span>
            <button type="button" aria-label="Dismiss notification"
              onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
              className="toast-close flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors duration-200">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          )
        })}
      </div>

      {/* ---------- Routed screens ---------- */}
      <main key={view} className={`fade-in mx-auto w-full max-w-[1600px] flex-1 px-4 sm:px-6 lg:px-8 ${authView ? 'py-0 lg:py-0' : 'py-8 lg:py-10'}`}>
        {loadError && (
          <div className="glow-c glow-rose mb-6 rounded-3xl border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-900" role="alert">
            {loadError}
          </div>
        )}
        {loading && <p className="sr-only" role="status">Loading department data…</p>}
        <SkeletonHandoff ready={!loading}>
        <Suspense fallback={<div className="py-20" role="status" aria-label="Loading" />}>
        {view === 'home' && !user && <Home ctx={ctx} />}
        {view === 'home' && user && (
          user.role === 'patient' ? <PatientDash ctx={ctx} home />
          : user.role === 'doctor' ? <DoctorDash ctx={ctx} home />
          : user.role === 'technician' ? <TechDash ctx={ctx} home />
          : user.role === 'admin' ? <AdminDash ctx={ctx} home />
          : <Home ctx={ctx} />
        )}
        {view === 'exams' && <ExamsPage ctx={ctx} />}
        {view === 'doctors' && <DoctorsPage ctx={ctx} />}
        {view === 'contact' && <ContactPage ctx={ctx} />}
        {view === 'team' && <TeamPage ctx={ctx} />}
        {view === 'login' && <LoginPage ctx={ctx} onLogin={onLogin} />}
        {view === 'register' && <RegisterPage ctx={ctx} onLogin={onLogin} />}
        {view === 'profile' && user && <ProfilePage ctx={ctx} />}
        {view === 'chat' && user && <ChatPage ctx={ctx} />}
        {view === 'dashboard' && user && (
          user.role === 'patient' ? <PatientDash ctx={ctx} />
          : user.role === 'doctor' ? <DoctorDash ctx={ctx} />
          : user.role === 'technician' ? <TechDash ctx={ctx} />
          : user.role === 'admin' ? <AdminDash ctx={ctx} />
          : <p className="text-red-700">Unknown account role. Please contact the admin.</p>
        )}
        {!PUBLIC_VIEWS.includes(view) && !user && <LoginPage ctx={ctx} onLogin={onLogin} />}
        </Suspense>
        </SkeletonHandoff>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className={`${authView ? 'mt-0' : 'mt-16'} px-3 pb-5 text-sm text-slate-300 print:hidden sm:px-5`}>
        <div className="relative mx-auto max-w-[1600px] overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0b2a5b] via-[#103a7a] to-[#0e7490] shadow-lift">
        <span aria-hidden className="absolute -right-20 -top-28 h-64 w-64 rounded-full bg-cyan-400/15" />
        <span aria-hidden className="absolute -bottom-32 left-1/4 h-56 w-56 rounded-full bg-blue-400/10" />
        <div className="relative grid gap-8 px-6 py-10 sm:px-8 md:grid-cols-3">
          <div>
            <div className="mb-2 flex items-center gap-2.5">
              <LogoMark className="h-9 w-9" dark />
              <Wordmark className="text-lg" dark />
            </div>
            <p className="leading-relaxed text-[#dbeafe]">
              SBES150 Database Systems for Medical Data — Final Project, Phase 2.
              Sample department data; no real patient information. AI records assist
              the doctor and never diagnose.
            </p>
          </div>
          <div>
            <div className="mb-2 text-[12px] font-bold uppercase tracking-[.18em] text-[#7dd3fc]">Explore</div>
            <div className="grid gap-1">
              {nav.slice(0, 4).map(([v, label]) => (
                <button key={v} className="min-h-[36px] text-left transition hover:translate-x-0.5 hover:text-white" onClick={() => go(v)}>{label}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-[12px] font-bold uppercase tracking-[.18em] text-[#7dd3fc]">Team</div>
            <p>Mahmoud Yossef — 4250196<br />Omar Ehab — 4250185<br />Abdelrahman Nagy — 4250207</p>
            <p className="text-[#dbeafe] mt-1">Biomedical &amp; Healthcare Data Engineering, Cairo University</p>
            <button className="mt-2 block font-semibold text-[#7dd3fc] underline-offset-4 transition hover:text-white hover:underline" onClick={() => go('team')}>
              Project team
            </button>
            <button className="mt-3 rounded-full border border-white/25 px-3.5 py-1.5 font-semibold text-white transition-all duration-200 hover:-translate-y-px hover:border-white active:scale-[.98]" onClick={resetDemo}>
              Reload data
            </button>
          </div>
        </div>
        </div>
      </footer>
    </div>
  )
}
