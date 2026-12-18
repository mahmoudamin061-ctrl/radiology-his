// ============================================================================
// Authentication + profile pages: Login, Register (patients), Profile.
// Login is Supabase Auth (email + password, hashed server-side); registration
// creates the Auth user, then the register_patient RPC atomically inserts the
// USER supertype row + 1:1 PATIENT profile. Staff accounts are created by the
// admin through api/admin.js, never self-registered.
// ============================================================================
import { useEffect, useState } from 'react'
import { updateProfile } from '../lib/core'
import { supabase } from '../lib/supabase'
import {
  type Ctx, Card, Field, inputCls, btnCls, btnGhost, Err, Badge, StatCard, SectionTitle,
} from '../components/ui'
import { ProgressButton } from '../components/micro'

const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']

/** Centered narrow column used by login/register. */
function AuthShell({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    /* Fill the viewport below the sticky header so only navbar + panel
       show initially; the footer sits below the fold until scroll. */
    <div className="flex min-h-[calc(100svh-69px)] items-center justify-center py-14 sm:py-16">
      <div className="animate-fade-up mx-auto w-full max-w-md">
        <SectionTitle title={title} text={text} />
        <Card>{children}</Card>
      </div>
    </div>
  )
}

// ===========================================================================
// LOGIN — username-or-email + password. Seeded staff/patient accounts are
// documented in the README only; nothing is listed on the public site.
// ===========================================================================

export function LoginPage({ ctx, onLogin }: { ctx: Ctx; onLogin: (user: any) => void }) {
  const [busy, setBusy] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  /** Supabase Auth verifies credentials; App reloads RLS-visible data. */
  const attempt = async (u: string, p: string) => {
    if (!supabase) { setError('Supabase is not configured.'); return }
    setBusy(true)
    try { await attemptInner(u, p) } finally { setBusy(false) }
  }
  const attemptInner = async (u: string, p: string) => {
    if (!supabase) return
    const { data, error } = await supabase.auth.signInWithPassword({ email: u.trim(), password: p })
    if (error || !data.user) { setError(error?.message || 'Sign-in failed.'); return }
    const { data: row } = await supabase.from('users').select('*').eq('auth_id', data.user.id).single()
    if (!row || row.is_active === false) {
      await supabase.auth.signOut()
      // A deactivated account may have no visible users row at all under
      // RLS, so this message has to cover both cases.
      setError('This account is deactivated or has no patient/staff profile yet. Please contact the department.')
      return
    }
    setError('')
    await ctx.reload?.()
    onLogin(row)
  }

  return (
    <AuthShell title="Sign in" text="Welcome back. Sign in with your email to open your dashboard.">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); attempt(username, password) }}>
        <Err msg={error} />
        <Field label="Email">
          <input className={inputCls} value={username} autoComplete="username"
            onChange={(e) => setUsername(e.target.value)} placeholder="you@example.com" />
        </Field>
        <Field label="Password">
          <input className={inputCls} type="password" value={password} autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
        </Field>
        <ProgressButton type="submit" pending={busy} pendingLabel="Signing in…" className={`${btnCls} w-full`}>Sign in</ProgressButton>
      </form>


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
  const [busy, setBusy] = useState(false)
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value })

  const submit = async () => {
    setBusy(true)
    try { await submitInner() } finally { setBusy(false) }
  }
  const submitInner = async () => {
    // Validate everything required BEFORE creating the Auth account, so a
    // missing field can never leave a half-registered login behind.
    if (!f.full_name.trim()) { setError('Full name is required.'); return }
    if (!f.username.trim()) { setError('Username is required.'); return }
    if (!f.email.trim()) { setError('Email is required.'); return }
    if (!f.password) { setError('Password is required.'); return }
    if (f.password.length < 6) { setError('Password must be at least 6 characters.'); return }
    if (f.password !== f.confirm) { setError('Password and confirmation do not match.'); return }
    if (!supabase) { setError('Supabase is not configured.'); return }
    const email = f.email.trim()
    // 1) Auth account (password hashed by Supabase, never stored in our tables).
    //    If a previous attempt already created it (e.g. register_patient then
    //    failed on a taken username), sign in with the same email/password
    //    instead of dead-ending on "already registered".
    let authUserId: string | null = null
    const { data, error } = await supabase.auth.signUp({ email, password: f.password })
    const alreadyRegistered = !!error && /already|exists|registered/i.test(error.message)
      // Supabase may also obfuscate an existing email as a user with no
      // identities and no session instead of returning an error.
      || (!!data?.user && !data.session && (data.user.identities?.length ?? 1) === 0)
    if (alreadyRegistered) {
      const { data: signedIn, error: signInError } =
        await supabase.auth.signInWithPassword({ email, password: f.password })
      if (signInError || !signedIn.user) {
        setError('An account with this email already exists. Sign in instead, or check the password and try again.')
        return
      }
      authUserId = signedIn.user.id
    } else if (error || !data.user) {
      setError(error?.message || 'Registration failed.')
      return
    } else if (!data.session) {
      setError('Account created — confirm your email, then come back here and submit again with the same email and password to finish registration.')
      return
    } else {
      authUserId = data.user.id
    }
    // 2) Atomic users + patients rows via RPC (role fixed to patient in SQL).
    //    register_patient is idempotent: a retry returns the existing rows.
    const { data: created, error: rpcError } = await supabase.rpc('register_patient', {
      p_username: f.username.trim(), p_full_name: f.full_name.trim(),
      p_date_of_birth: f.date_of_birth || null, p_gender: f.gender,
      p_phone: f.phone || null, p_blood_type: f.blood_type,
      p_address: f.address || null, p_allergies: f.allergies || 'None known',
      p_emergency_contact: f.emergency_contact || null,
    })
    if (rpcError) {
      if (/username/i.test(rpcError.message) && /duplicate|unique|taken|exists/i.test(rpcError.message)) {
        setError('That username is already taken — choose another username and submit again. Your email and password are already saved, so retrying with the same email and password will finish registration.')
      } else if (/already registered|staff account/i.test(rpcError.message)) {
        await supabase.auth.signOut()
        setError('This account is deactivated or has no patient/staff profile yet. Please contact the department.')
      } else {
        setError(rpcError.message)
      }
      return
    }
    // register_patient returns an existing patient row as-is, including a
    // deactivated one — never let a deactivated account in through retry.
    if (!created?.user || created.user.is_active === false || created.user.role !== 'patient') {
      await supabase.auth.signOut()
      setError('This account is deactivated or has no patient/staff profile yet. Please contact the department.')
      return
    }
    setError('')
    await ctx.reload?.()
    ctx.flash(`Welcome, ${f.full_name.trim()} — your patient account is ready.`)
    onLogin(created.user ?? { auth_id: authUserId, username: f.username.trim(), role: 'patient' })
  }

  return (
    /* Generous vertical rhythm: clear air below the navbar and between
       the form card and the footer (auth views get no main padding). */
    <div className="mx-auto max-w-2xl py-12 sm:py-16 lg:py-20">
      <SectionTitle title="Create your patient account"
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
          <ProgressButton type="submit" pending={busy} pendingLabel="Creating account…" className={`${btnCls} w-full`}>Register &amp; sign in</ProgressButton>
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
// updateProfile whitelist) + change password. Email is read-only for every
// role (it is the Supabase Auth sign-in identity).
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

  const savePassword = async () => {
    if (pw.next !== pw.confirm) { setPwError('New password and confirmation do not match.'); return }
    if (!supabase) { setPwError('Supabase is not configured.'); return }
    // Re-authenticate with the current password, then let Supabase Auth update it.
    const { error: reauth } = await supabase.auth.signInWithPassword({ email: user.email, password: pw.current })
    if (reauth) { setPwError('Current password is wrong.'); return }
    const { error } = await supabase.auth.updateUser({ password: pw.next })
    if (error) { setPwError(error.message); return }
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
      <SectionTitle title={profile?.full_name || user.username}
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
          <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-4">
            <StatCard label="Appointments" value={myAppts.length} />
            <StatCard label="Studies" value={myStudies.length} />
            <StatCard label="Final reports" value={myReports.length} />
          </div>
        )}
      </Card>

      {/* Editable profile fields (whitelist enforced again in core) */}
      <Card title="Profile details" subtitle="Changes are saved to your profile row. Email is read-only.">
        <div className="space-y-4">
          <Err msg={error} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email (read-only)" hint="Email is your sign-in identity and cannot be changed here.">
              <input className={inputCls} type="email" value={form.email || ''} readOnly aria-readonly="true"
                title="Email is your sign-in identity and cannot be changed here" />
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
            <p className="text-sm text-slate-500">Admin accounts have no patient/doctor/technician profile, and the email is read-only — there is nothing to edit here.</p>
          )}
          {user.role !== 'admin' && (
            <button type="button" className={btnCls} onClick={save}>Save changes</button>
          )}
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
