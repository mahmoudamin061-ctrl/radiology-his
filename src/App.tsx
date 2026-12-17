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


type Toast = { id: number; msg: string; kind: 'success' | 'error' }

const PUBLIC_VIEWS = ['home', 'exams', 'doctors', 'contact', 'login', 'register', 'team']

export default function App() {
  const [db, setDb] = useState<DB>(emptyDb)
  const [authId, setAuthId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [view, setView] = useState('home')
  const [toasts, setToasts] = useState<Toast[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [bookIntent, setBookIntent] = useState<any>(null)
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
    } finally { setLoading(false) }
  }

  // Supabase Auth session + initial load; reload whenever the session changes
  // so RLS-visible rows always match the signed-in role.
  useEffect(() => {
    if (!supabaseConfigured || !supabase) {
      setLoadError('Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
      setLoading(false)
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

  const flash = (msg: string, kind: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random()
    setToasts(prev => [...prev, { id, msg, kind }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 6000)
  }

  const go = (v: string) => {
    // Auth guard: private views bounce visitors to sign-in.
    if (!PUBLIC_VIEWS.includes(v) && !user) v = 'login'
    setView(v)
    setMenuOpen(false)
    window.scrollTo({ top: 0 })
  }

  const onLogin = (u: Row) => {
    if (u?.auth_id) setAuthId(u.auth_id)
    setView('dashboard')
    window.scrollTo({ top: 0 })
    flash(`Welcome back, ${u.username}. Signed in as ${u.role}.`)
  }
  const signOut = async () => {
    await supabase?.auth.signOut()
    setAuthId(null)
    setView('home')
    flash('Signed out. See you soon.')
  }
  // Data now lives in Postgres; "reset" only reloads the current truth.
  const resetDemo = () => { reload(); flash('Data reloaded from the database.') }

  const ctx: Ctx = { db, update, flash, go, user, profile, resetDemo, reload, bookIntent, setBookIntent }

  const nav: [string, string][] = [
    ['home', 'Home'], ['exams', 'Exams & Prices'], ['doctors', 'Doctors'],
    ['contact', 'Contact'],
    ...(user
      ? [['dashboard', 'My Dashboard'], ['profile', 'My Profile'], ['chat', 'Assistant Chat']] as [string, string][]
      : [['login', 'Sign In'], ['register', 'Register']] as [string, string][]),
  ]

  return (
    <div className="flex min-h-screen flex-col">
      {/* ---------- Header ---------- */}
      <header className="sticky top-0 z-30 border-b border-[#211a1e]/12 bg-[#f4f1ea] text-[#211a1e] print:hidden">
        <div className="mx-auto max-w-7xl">
        <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
          <button onClick={() => go('home')} className="flex items-center gap-3 text-left shrink-0" aria-label="RadFlow home">
            <LogoMark className="h-11 w-11 shrink-0" />
            <span>
              <Wordmark className="block text-xl" />
              <span className="hidden font-mono text-[10px] font-medium uppercase tracking-[.14em] leading-tight text-slate-500 min-[480px]:block max-lg:hidden xl:block">Radiology Hospital Information System</span>
            </span>
          </button>

          <nav className="ml-auto hidden items-center gap-0.5 text-[13px] lg:flex" aria-label="Main">
            {nav.map(([v, label]) => (
              <button key={v} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}
                className={`nav-link min-h-[44px] whitespace-nowrap rounded-full px-3.5 py-2 transition-all duration-200 ${view === v ? 'font-bold text-[#211a1e]' : 'font-medium text-slate-600 hover:text-[#211a1e]'}`}>
                {label}
              </button>
            ))}
            {user && (
              <>
                <span className="hidden items-center gap-2 whitespace-nowrap text-xs font-semibold text-slate-700 min-[1500px]:flex">
                  <Avatar name={profile?.full_name ?? user.username} className="h-8 w-8 text-[11px]" />
                  {profile?.full_name ?? user.username} · {user.role}
                </span>
                <button onClick={signOut} className="min-h-[44px] whitespace-nowrap btn-fill-ghost rounded-full border border-[#211a1e]/35 px-4 py-2 font-semibold text-slate-700 hover:-translate-y-px hover:border-[#211a1e] active:scale-[.97]">Sign Out</button>
              </>
            )}
          </nav>

          <button className="ml-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#211a1e]/25 bg-[#fffdf8] text-[#211a1e] transition active:scale-[.96] lg:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}
            onClick={() => setMenuOpen(o => !o)}>
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>

        {/* Mobile nav */}
        {menuOpen && (
          <nav className="grid gap-1 border-t border-[#211a1e]/12 px-4 py-3 text-sm lg:hidden" aria-label="Mobile">
            {nav.map(([v, label]) => (
              <button key={v} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined}
                className={`min-h-[44px] rounded-xl px-4 py-2.5 text-left transition ${view === v ? 'bg-[#211a1e] font-semibold text-[#e9f056]' : 'text-slate-600 hover:bg-[#fffdf8]'}`}>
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
      <div className="fixed bottom-4 right-4 z-50 grid gap-2 max-w-sm print:hidden" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id}
            className={`fade-in rounded-2xl border px-4 py-3 text-sm font-semibold shadow-lift ${t.kind === 'error'
              ? 'border-red-200 bg-white text-red-900'
               : 'border-[#351e28] bg-[#351e28] text-[#f4f1ea]'}`}>
            {t.msg}
          </div>
        ))}
      </div>

      {/* ---------- Routed screens ---------- */}
      <main className="fade-in mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:py-10">
        {loadError && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-900 shadow-card" role="alert">
            {loadError}
          </div>
        )}
        {loading && <p className="py-10 text-center text-sm font-semibold text-slate-500" role="status">Loading department data…</p>}
        <Suspense fallback={(
          <div className="flex flex-col items-center gap-3 py-20 text-slate-500" role="status">
            <span aria-hidden className="h-10 w-10 animate-spin rounded-full border-4 border-teal-200 border-t-teal-600" />
            <p className="text-sm font-semibold">Loading…</p>
          </div>
        )}>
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
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="mt-16 px-3 pb-5 text-sm text-slate-300 print:hidden sm:px-5">
        <div className="mx-auto max-w-7xl rounded-[26px] bg-[#351e28] bg-[repeating-linear-gradient(0deg,rgba(215,239,255,.03)_0_1px,transparent_1px_5px)] shadow-lift">
        <div className="grid gap-8 px-6 py-10 sm:px-8 md:grid-cols-3">
          <div>
            <div className="mb-2 flex items-center gap-2.5">
              <LogoMark className="h-9 w-9" dark />
              <Wordmark className="text-lg" dark />
            </div>
            <p className="leading-relaxed text-slate-400">
              SBES150 Database Systems for Medical Data — Final Project, Phase 2.
              Sample department data; no real patient information. AI records assist
              the doctor and never diagnose.
            </p>
          </div>
          <div>
            <div className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-[.22em] text-[#aeb8a0]">Explore</div>
            <div className="grid gap-1">
              {nav.slice(0, 4).map(([v, label]) => (
                <button key={v} className="min-h-[36px] text-left transition hover:translate-x-0.5 hover:text-white" onClick={() => go(v)}>{label}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-[.22em] text-[#aeb8a0]">Team</div>
            <p>Mahmoud Yossef — 4250196<br />Omar Ehab — 4250185<br />Abdelrahman Nagy — 4250207</p>
            <p className="text-slate-400 mt-1">Biomedical &amp; Healthcare Data Engineering, Cairo University</p>
            <button className="mt-2 block font-semibold text-[#aeb8a0] underline-offset-4 transition hover:text-white hover:underline" onClick={() => go('team')}>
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
