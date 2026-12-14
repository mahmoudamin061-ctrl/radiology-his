// ============================================================================
// Radiology HIS — application shell (SBES150 Phase 2)
// ----------------------------------------------------------------------------
// Owns: the demo database state (seeded, persisted to localStorage), the
// signed-in session (persisted), view routing, toasts, header/footer and
// role-based dashboard dispatch. Screens live in src/pages/*, shared UI in
// src/components/ui.tsx, and every business rule in src/lib/core.js — the
// same rules the Postgres schema in supabase/migrations/ enforces.
// ============================================================================
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { seed, TABLES, profileOf, type DB, type Row } from './lib/core'
import type { Ctx } from './components/ui'
// Route-level code splitting: each role dashboard (and the photo bundle)
// loads only when its screen is opened.
const Home = lazy(() => import('./pages/Visitor').then(m => ({ default: m.Home })))
const ExamsPage = lazy(() => import('./pages/Visitor').then(m => ({ default: m.ExamsPage })))
const DoctorsPage = lazy(() => import('./pages/Visitor').then(m => ({ default: m.DoctorsPage })))
const EquipmentPage = lazy(() => import('./pages/Visitor').then(m => ({ default: m.EquipmentPage })))
const ContactPage = lazy(() => import('./pages/Visitor').then(m => ({ default: m.ContactPage })))
const LoginPage = lazy(() => import('./pages/Auth').then(m => ({ default: m.LoginPage })))
const RegisterPage = lazy(() => import('./pages/Auth').then(m => ({ default: m.RegisterPage })))
const ProfilePage = lazy(() => import('./pages/Auth').then(m => ({ default: m.ProfilePage })))
const PatientDash = lazy(() => import('./pages/Patient').then(m => ({ default: m.PatientDash })))
const DoctorDash = lazy(() => import('./pages/Doctor').then(m => ({ default: m.DoctorDash })))
const TechDash = lazy(() => import('./pages/Technician').then(m => ({ default: m.TechDash })))
const AdminDash = lazy(() => import('./pages/Admin').then(m => ({ default: m.AdminDash })))
const ChatPage = lazy(() => import('./pages/Chat').then(m => ({ default: m.ChatPage })))

const LS_DB = 'radhis-db-v2'       // v2: expanded Phase 2 seed shape
const LS_SESSION = 'radhis-session-v2'

/** Load the demo DB, falling back to a fresh seed if storage is stale. */
const loadDb = (): DB => {
  try {
    const raw = localStorage.getItem(LS_DB)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (TABLES.every(t => Array.isArray(parsed[t]))) return parsed
    }
  } catch { /* corrupted storage -> fresh seed below */ }
  return seed()
}

type Toast = { id: number; msg: string; kind: 'success' | 'error' }

const PUBLIC_VIEWS = ['home', 'exams', 'doctors', 'equipment', 'contact', 'login', 'register']

export default function App() {
  const [db, setDb] = useState<DB>(loadDb)
  const [userId, setUserId] = useState<number | null>(() => {
    const raw = localStorage.getItem(LS_SESSION)
    return raw ? Number(raw) : null
  })
  const [view, setView] = useState('home')
  const [toasts, setToasts] = useState<Toast[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [bookIntent, setBookIntent] = useState<any>(null)
  const dbRef = useRef(db)
  dbRef.current = db

  // Persist every DB change; the demo survives reloads like a real backend.
  useEffect(() => {
    try { localStorage.setItem(LS_DB, JSON.stringify(db)) }
    catch { /* quota exceeded (large uploads) — app keeps working in memory */ }
  }, [db])
  useEffect(() => {
    if (userId) localStorage.setItem(LS_SESSION, String(userId))
    else localStorage.removeItem(LS_SESSION)
  }, [userId])

  const user: Row | null = useMemo(
    () => db.users.find(u => u.user_id === userId && u.is_active !== false) ?? null,
    [db, userId],
  )
  const profile = useMemo(() => profileOf(db, user), [db, user])

  /** Run a mutation on a cloned draft, save it, return the core result. */
  const update = (fn: (draft: DB) => any) => {
    // Clone from the ref (always latest) so async handlers (image uploads)
    // cannot overwrite mutations made while they were reading files.
    const draft: DB = JSON.parse(JSON.stringify(dbRef.current))
    const result = fn(draft)
    dbRef.current = draft
    setDb(draft)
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
    setUserId(u.user_id)
    setView('dashboard')
    window.scrollTo({ top: 0 })
    flash(`Welcome back, ${u.username}. Signed in as ${u.role}.`)
  }
  const signOut = () => {
    setUserId(null)
    setView('home')
    flash('Signed out. See you soon.')
  }
  const resetDemo = () => {
    localStorage.removeItem(LS_DB)
    localStorage.removeItem(LS_SESSION)
    setDb(seed())
    setUserId(null)
    setView('home')
    flash('Demo data has been reset to the original seed.')
  }

  const ctx: Ctx = { db, update, flash, go, user, profile, resetDemo, bookIntent, setBookIntent }

  const nav: [string, string][] = [
    ['home', 'Home'], ['exams', 'Exams & Prices'], ['doctors', 'Doctors'],
    ['equipment', 'Equipment'], ['contact', 'Contact'],
    ...(user
      ? [['dashboard', 'My Dashboard'], ['profile', 'My Profile'], ['chat', 'Assistant Chat']] as [string, string][]
      : [['login', 'Sign In'], ['register', 'Register']] as [string, string][]),
  ]

  return (
    <div className="min-h-screen flex flex-col">
      {/* ---------- Header ---------- */}
      <header className="bg-navy-900 text-white sticky top-0 z-30 shadow-md print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => go('home')} className="flex items-center gap-3 text-left shrink-0" aria-label="Radiology HIS home">
            <span className="w-10 h-10 rounded-lg bg-teal-500 flex items-center justify-center font-black text-lg" aria-hidden>
              {/* scan-ring logo mark */}
              <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="white" strokeWidth="2.4">
                <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.6" fill="white" stroke="none" />
                <path d="M12 2v4M12 18v4M2 12h4M18 12h4" strokeLinecap="round" />
              </svg>
            </span>
            <span>
              <span className="block font-bold text-lg leading-tight">Radiology HIS</span>
              <span className="block text-teal-300 text-[11px] leading-tight">Hospital Information System — Radiology Department</span>
            </span>
          </button>

          <nav className="ml-auto hidden lg:flex items-center gap-1 text-sm" aria-label="Main">
            {nav.map(([v, label]) => (
              <button key={v} onClick={() => go(v)}
                className={`px-3 py-1.5 rounded-md transition ${view === v ? 'bg-teal-500 text-white font-semibold' : 'hover:bg-navy-700 text-slate-100'}`}>
                {label}
              </button>
            ))}
            {user && (
              <>
                <span className="px-2 text-teal-200 text-xs whitespace-nowrap">
                  {profile?.full_name ?? user.username} · {user.role}
                </span>
                <button onClick={signOut} className="px-3 py-1.5 rounded-md bg-navy-700 hover:bg-navy-800">Sign Out</button>
              </>
            )}
          </nav>

          <button className="ml-auto lg:hidden px-3 py-2 rounded-md bg-navy-700" aria-label="Toggle menu" aria-expanded={menuOpen}
            onClick={() => setMenuOpen(o => !o)}>{menuOpen ? '✕' : '☰'}</button>
        </div>

        {/* Mobile nav */}
        {menuOpen && (
          <nav className="lg:hidden border-t border-navy-700 px-4 py-3 grid gap-1 text-sm" aria-label="Mobile">
            {nav.map(([v, label]) => (
              <button key={v} onClick={() => go(v)}
                className={`text-left px-3 py-2 rounded-md ${view === v ? 'bg-teal-500 font-semibold' : 'hover:bg-navy-700'}`}>
                {label}
              </button>
            ))}
            {user && (
              <button onClick={signOut} className="text-left px-3 py-2 rounded-md hover:bg-navy-700">
                Sign Out ({profile?.full_name ?? user.username} · {user.role})
              </button>
            )}
          </nav>
        )}
      </header>

      {/* ---------- Toasts ---------- */}
      <div className="fixed bottom-4 right-4 z-50 grid gap-2 max-w-sm print:hidden" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id}
            className={`rounded-lg shadow-lg px-4 py-3 text-sm border ${t.kind === 'error'
              ? 'bg-red-50 border-red-300 text-red-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'}`}>
            {t.msg}
          </div>
        ))}
      </div>

      {/* ---------- Routed screens ---------- */}
      <main className="max-w-7xl w-full mx-auto px-4 py-6 flex-1">
        <Suspense fallback={<p className="py-16 text-center text-slate-500">Loading…</p>}>
        {view === 'home' && <Home ctx={ctx} />}
        {view === 'exams' && <ExamsPage ctx={ctx} />}
        {view === 'doctors' && <DoctorsPage ctx={ctx} />}
        {view === 'equipment' && <EquipmentPage ctx={ctx} />}
        {view === 'contact' && <ContactPage ctx={ctx} />}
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
      <footer className="bg-navy-900 text-slate-300 text-sm mt-10 print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-8 grid md:grid-cols-3 gap-6">
          <div>
            <div className="font-bold text-white mb-1">Radiology HIS</div>
            <p className="text-slate-400">
              SBES150 Database Systems for Medical Data — Final Project, Phase 2.
              Seeded demo data only; no real patient information. AI records assist
              the doctor and never diagnose.
            </p>
          </div>
          <div>
            <div className="font-semibold text-white mb-2">Explore</div>
            <div className="grid gap-1">
              {nav.slice(0, 5).map(([v, label]) => (
                <button key={v} className="text-left hover:text-teal-300" onClick={() => go(v)}>{label}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="font-semibold text-white mb-2">Team</div>
            <p>Mahmoud Yossef — 4250196<br />Omar Ehab — 4250185<br />Abdelrahman Nagy — 4250207</p>
            <p className="text-slate-400 mt-1">Biomedical &amp; Healthcare Data Engineering, Cairo University</p>
            <button className="underline text-teal-300 mt-3" onClick={() => {
              if (window.confirm('Reset all demo data to the original seed?')) resetDemo()
            }}>
              Reset demo data
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
