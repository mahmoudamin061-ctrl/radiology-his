// ============================================================================
// Authentication + profile pages: Login, Register (patients), Profile.
// Login checks the users table via core.loginUser; registration creates the
// USER login supertype row + its 1:1 PATIENT profile via registerPatient and
// signs the new patient in immediately. Staff (doctor/technician/admin)
// accounts are created by the admin, never self-registered.
// ============================================================================
import { useEffect, useState } from 'react'
import { loginUser, registerPatient, updateProfile, changePassword } from '../lib/core'
import {
  type Ctx, Card, Field, inputCls, btnCls, btnGhost, Err, Badge, StatCard, SectionTitle,
} from '../components/ui'

const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']

/** Centered narrow column used by login/register. */
function AuthShell({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md">
      <SectionTitle kicker="Radiology HIS" title={title} text={text} />
      <Card>{children}</Card>
    </div>
  )
}

// ===========================================================================
// LOGIN — username/password + one-click demo accounts for every role.
// Demo passwords are the seeded ones documented in the README.
// ===========================================================================
const DEMO_GROUPS: { role: string; password: string; accounts: [string, string][] }[] = [
  { role: 'Admin', password: 'admin123', accounts: [['admin', 'Department admin']] },
  { role: 'Doctors', password: 'doctor123', accounts: [
    ['dr.sara', 'Dr. Sara Nabil'], ['dr.omar', 'Dr. Omar Fathy'], ['dr.laila', 'Dr. Laila Hassan']] },
  { role: 'Technicians', password: 'tech123', accounts: [
    ['tech.karim', 'Karim Adel'], ['tech.nour', 'Nour El Din']] },
  { role: 'Patients', password: 'patient123', accounts: [
    ['hana', 'Hana Adel'], ['youssef', 'Youssef Samy'], ['mariam', 'Mariam Khaled']] },
]

export function LoginPage({ ctx, onLogin }: { ctx: Ctx; onLogin: (user: any) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  /** Shared by the form and the demo buttons: verify, then hand user to App. */
  const attempt = (u: string, p: string) => {
    const r = loginUser(ctx.db, u, p)
    if (!r.ok) { setError(r.error || 'Sign-in failed.'); return }
    setError('')
    onLogin(r.user)
  }

  return (
    <AuthShell title="Sign in" text="Use your account, or pick a demo account below for the discussion.">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); attempt(username, password) }}>
        <Err msg={error} />
        <Field label="Username">
          <input className={inputCls} value={username} autoComplete="username"
            onChange={(e) => setUsername(e.target.value)} placeholder="e.g. hana" />
        </Field>
        <Field label="Password">
          <input className={inputCls} type="password" value={password} autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
        </Field>
        <button type="submit" className={`${btnCls} w-full`}>Sign in</button>
      </form>

      {/* One-click demo logins, grouped by role (seeded accounts). */}
      <div className="mt-6 border-t border-slate-100 pt-4">
        <p className="mb-3 text-sm font-bold text-[#0a1628]">Demo accounts — click to sign in</p>
        <div className="space-y-3">
          {DEMO_GROUPS.map((g) => (
            <div key={g.role}>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-teal-600">
                {g.role} <span className="font-medium normal-case tracking-normal text-slate-400">(password: {g.password})</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {g.accounts.map(([u, label]) => (
                  <button key={u} type="button" className={btnGhost}
                    onClick={() => attempt(u, g.password)} title={`Sign in as ${u}`}>
                    {label} <span className="text-xs text-slate-400">@{u}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-slate-500">
        New patient?{' '}
        <button type="button" className="font-bold text-teal-700 hover:underline" onClick={() => ctx.go('register')}>
          Create an account
        </button>
      </p>
    </AuthShell>
  )
}

// ===========================================================================
// REGISTER — full patient registration (users + patients rows), auto sign-in.
// ===========================================================================
export function RegisterPage({ ctx, onLogin }: { ctx: Ctx; onLogin: (user: any) => void }) {
  const [f, setF] = useState({
    full_name: '', username: '', email: '', password: '', confirm: '',
    date_of_birth: '', gender: 'F', phone: '', blood_type: 'O+',
    address: '', allergies: '', emergency_contact: '',
  })
  const [error, setError] = useState('')
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value })

  const submit = () => {
    // Local checks first (confirm match), then core enforces uniqueness etc.
    if (f.password !== f.confirm) { setError('Password and confirmation do not match.'); return }
    const r = ctx.update((d: any) => registerPatient(d, f))
    if (!r?.ok) { setError(r?.error || 'Registration failed.'); return }
    setError('')
    ctx.flash(`Welcome, ${r.patient.full_name} — your patient account is ready.`)
    onLogin(r.user) // auto sign-in with the freshly created user
  }

  return (
    <div className="mx-auto max-w-2xl">
      <SectionTitle kicker="Patient registration" title="Create your patient account"
        text="Book appointments, follow your studies and read your doctor’s reports. Doctor, technician and admin accounts are created by the department admin." />
      <Card>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
          <Err msg={error} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name *"><input className={inputCls} value={f.full_name} onChange={set('full_name')} placeholder="e.g. Hana Adel" /></Field>
            <Field label="Username *"><input className={inputCls} value={f.username} onChange={set('username')} placeholder="Choose a login name" /></Field>
            <Field label="Email *"><input className={inputCls} type="email" value={f.email} onChange={set('email')} placeholder="you@example.com" /></Field>
            <Field label="Phone"><input className={inputCls} value={f.phone} onChange={set('phone')} placeholder="01xx xxx xxxx" /></Field>
            <Field label="Password *" hint="At least 6 characters.">
              <input className={inputCls} type="password" value={f.password} onChange={set('password')} autoComplete="new-password" />
            </Field>
            <Field label="Confirm password *">
              <input className={inputCls} type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" />
            </Field>
            <Field label="Date of birth">
              <input className={inputCls} type="date" value={f.date_of_birth} onChange={set('date_of_birth')} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Gender">
                <select className={inputCls} value={f.gender} onChange={set('gender')}>
                  <option value="F">Female</option><option value="M">Male</option>
                </select>
              </Field>
              <Field label="Blood type">
                <select className={inputCls} value={f.blood_type} onChange={set('blood_type')}>
                  {BLOOD_TYPES.map((b) => <option key={b}>{b}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Address"><input className={inputCls} value={f.address} onChange={set('address')} placeholder="District, City" /></Field>
            <Field label="Emergency contact"><input className={inputCls} value={f.emergency_contact} onChange={set('emergency_contact')} placeholder="Name — phone" /></Field>
          </div>
          <Field label="Allergies" hint="Important for contrast exams — tell us about contrast dye or drug allergies.">
            <input className={inputCls} value={f.allergies} onChange={set('allergies')} placeholder="e.g. Penicillin — or leave empty for none known" />
          </Field>
          <button type="submit" className={`${btnCls} w-full`}>Register &amp; sign in</button>
          <p className="text-center text-sm text-slate-500">
            Already registered?{' '}
            <button type="button" className="font-bold text-teal-700 hover:underline" onClick={() => ctx.go('login')}>
              Sign in
            </button>
          </p>
        </form>
      </Card>
    </div>
  )
}

// ===========================================================================
// PROFILE — editable own profile (fields per role, matching the core
// updateProfile whitelist) + change password. Admin edits email only.
// ===========================================================================
const ROLE_FIELDS: Record<string, { key: string; label: string; type?: string; options?: string[] }[]> = {
  patient: [
    { key: 'full_name', label: 'Full name' },
    { key: 'date_of_birth', label: 'Date of birth', type: 'date' },
    { key: 'gender', label: 'Gender', options: ['F', 'M'] },
    { key: 'phone', label: 'Phone' },
    { key: 'blood_type', label: 'Blood type', options: BLOOD_TYPES },
    { key: 'address', label: 'Address' },
    { key: 'allergies', label: 'Allergies' },
    { key: 'emergency_contact', label: 'Emergency contact' },
  ],
  doctor: [
    { key: 'full_name', label: 'Full name' },
    { key: 'specialization', label: 'Specialization' },
    { key: 'phone', label: 'Phone' },
    { key: 'bio', label: 'Bio' },
  ],
  technician: [
    { key: 'full_name', label: 'Full name' },
    { key: 'shift', label: 'Shift', options: ['Morning', 'Evening', 'Night'] },
    { key: 'phone', label: 'Phone' },
    { key: 'certification', label: 'Certification' },
  ],
}

export function ProfilePage({ ctx }: { ctx: Ctx }) {
  const { db, user, profile } = ctx
  const fields = ROLE_FIELDS[user?.role] || []
  const [form, setForm] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwError, setPwError] = useState('')

  // (Re)seed the form whenever the signed-in profile row changes.
  useEffect(() => {
    const init: Record<string, string> = { email: user?.email || '' }
    for (const fd of fields) init[fd.key] = profile?.[fd.key] ?? ''
    setForm(init)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.user_id]) // seed once per account; unsaved edits survive other updates

  if (!user) {
    return (
      <Card title="You are not signed in">
        <p className="mb-4 text-sm text-slate-500">Sign in to view and edit your profile.</p>
        <button type="button" className={btnCls} onClick={() => ctx.go('login')}>Sign in</button>
      </Card>
    )
  }

  const save = () => {
    const r = ctx.update((d: any) => updateProfile(d, user.user_id, form))
    if (!r?.ok) { setError(r?.error || 'Could not save.'); return }
    setError('')
    ctx.flash('Profile saved.')
  }

  const savePassword = () => {
    if (pw.next !== pw.confirm) { setPwError('New password and confirmation do not match.'); return }
    const r = ctx.update((d: any) => changePassword(d, user.user_id, pw.current, pw.next))
    if (!r?.ok) { setPwError(r?.error || 'Could not change password.'); return }
    setPwError('')
    setPw({ current: '', next: '', confirm: '' })
    ctx.flash('Password changed.')
  }

  // Patient summary counts (appointments -> studies -> reports chain).
  const myAppts = profile && user.role === 'patient'
    ? db.appointments.filter((a: any) => a.patient_id === profile.patient_id) : []
  const myStudies = db.studies.filter((s: any) => myAppts.some((a: any) => a.appointment_id === s.appointment_id))
  const myReports = db.reports.filter((r: any) =>
    r.status === 'final' && myStudies.some((s: any) => s.study_id === r.study_id))

  return (
    <div className="space-y-6">
      <SectionTitle kicker="My profile" title={profile?.full_name || user.username}
        text="Your account and profile details. Licence numbers are issued by the department and shown on your public doctor profile." />

      {/* Account summary (read-only identity + role) */}
      <Card title="Account">
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
          <Badge tone="navy">{user.role}</Badge>
          <span>Username <strong className="text-slate-800">@{user.username}</strong></span>
          <span>Member since <strong className="text-slate-800">{user.created_at || '—'}</strong></span>
          {user.role === 'doctor' && profile && <span>License <strong className="text-slate-800">{profile.license_no}</strong></span>}
          {user.role === 'admin' && <span>Administrator — full department access; no clinical profile row.</span>}
        </div>
        {user.role === 'patient' && (
          <div className="mt-4 grid grid-cols-3 gap-4">
            <StatCard label="Appointments" value={myAppts.length} />
            <StatCard label="Studies" value={myStudies.length} />
            <StatCard label="Final reports" value={myReports.length} />
          </div>
        )}
      </Card>

      {/* Editable profile fields (whitelist enforced again in core) */}
      <Card title="Profile details" subtitle="Changes are saved to your profile row and account email.">
        <div className="space-y-4">
          <Err msg={error} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email">
              <input className={inputCls} type="email" value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            {fields.map((fd) => (
              <Field key={fd.key} label={fd.label}>
                {fd.options ? (
                  <select className={inputCls} value={form[fd.key] || fd.options[0]}
                    onChange={(e) => setForm({ ...form, [fd.key]: e.target.value })}>
                    {fd.options.map((o) => <option key={o} value={o}>{o === 'F' ? 'Female' : o === 'M' ? 'Male' : o}</option>)}
                  </select>
                ) : (
                  <input className={inputCls} type={fd.type || 'text'} value={form[fd.key] || ''}
                    onChange={(e) => setForm({ ...form, [fd.key]: e.target.value })} />
                )}
              </Field>
            ))}
          </div>
          {user.role === 'admin' && (
            <p className="text-sm text-slate-500">Admin accounts have no patient/doctor/technician profile — only the email can be edited here.</p>
          )}
          <button type="button" className={btnCls} onClick={save}>Save changes</button>
        </div>
      </Card>

      {/* Change password */}
      <Card title="Change password">
        <div className="space-y-4">
          <Err msg={pwError} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Current password">
              <input className={inputCls} type="password" value={pw.current} autoComplete="current-password"
                onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            </Field>
            <Field label="New password" hint="At least 6 characters.">
              <input className={inputCls} type="password" value={pw.next} autoComplete="new-password"
                onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            </Field>
            <Field label="Confirm new password">
              <input className={inputCls} type="password" value={pw.confirm} autoComplete="new-password"
                onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            </Field>
          </div>
          <button type="button" className={btnCls} onClick={savePassword}>Change password</button>
        </div>
      </Card>

      <div className="flex flex-wrap gap-3">
        <button type="button" className={btnGhost} onClick={() => ctx.go('dashboard')}>Go to my dashboard</button>
        <button type="button" className={btnGhost} onClick={() => ctx.go('chat')}>Assistant chat</button>
      </div>
    </div>
  )
}
