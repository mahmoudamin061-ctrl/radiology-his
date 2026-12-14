import { useEffect, useMemo, useState } from 'react'
import {
  seed, TABLES, DAY_NAMES, dayOfWeek, usageCount,
  bookAppointment, createStudy, createReport, assistantReply, nextId,
  type DB, type Row,
} from './lib/core'

const LS_KEY = 'radhis-db-v1'
const loadDb = (): DB => {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* fresh seed */ }
  return seed()
}

const money = (n: number) => `${n.toLocaleString()} EGP`
const nameOf = (db: DB, table: string, idKey: string, id: number) =>
  db[table].find(r => r[idKey] === id)?.full_name ?? db[table].find(r => r[idKey] === id)?.name ?? `#${id}`

export default function App() {
  const [db, setDb] = useState<DB>(loadDb)
  const [user, setUser] = useState<Row | null>(null)
  const [view, setView] = useState('home')
  const [notice, setNotice] = useState('')

  useEffect(() => { localStorage.setItem(LS_KEY, JSON.stringify(db)) }, [db])
  const update = (fn: (draft: DB) => void) =>
    setDb(prev => { const draft = JSON.parse(JSON.stringify(prev)); fn(draft); return draft })

  const profile = useMemo(() => {
    if (!user) return null
    const table = { patient: 'patients', doctor: 'doctors', technician: 'technicians' }[user.role as string]
    return table ? db[table].find(r => r.user_id === user.user_id) ?? null : null
  }, [db, user])

  const flash = (msg: string) => { setNotice(msg); setTimeout(() => setNotice(''), 6000) }
  const go = (v: string) => { setView(v); window.scrollTo(0, 0) }

  return (
    <div className="min-h-screen">
      <header className="bg-navy-900 text-white sticky top-0 z-10 shadow">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
          <button onClick={() => go('home')} className="text-left">
            <div className="font-bold text-lg leading-tight">Radiology HIS</div>
            <div className="text-sky2-300 text-xs">Hospital Information System — Radiology Department</div>
          </button>
          <nav className="ml-auto flex flex-wrap gap-2 text-sm">
            <NavBtn active={view === 'home'} onClick={() => go('home')}>Home</NavBtn>
            <NavBtn active={view === 'exams'} onClick={() => go('exams')}>Exam Catalog</NavBtn>
            {user && <NavBtn active={view === 'dashboard'} onClick={() => go('dashboard')}>My Dashboard</NavBtn>}
            {user && <NavBtn active={view === 'chat'} onClick={() => go('chat')}>Assistant Chat</NavBtn>}
            {!user && <NavBtn active={view === 'login'} onClick={() => go('login')}>Sign In</NavBtn>}
            {!user && <NavBtn active={view === 'register'} onClick={() => go('register')}>Register</NavBtn>}
            {user && (
              <>
                <span className="px-2 py-1 text-sky2-200">{profile?.full_name ?? user.username} · {user.role}</span>
                <NavBtn onClick={() => { setUser(null); go('home') }}>Sign Out</NavBtn>
              </>
            )}
          </nav>
        </div>
      </header>

      {notice && <div className="max-w-6xl mx-auto px-4 mt-4"><div className="bg-emerald-50 border border-emerald-300 text-emerald-900 rounded px-4 py-2 text-sm">{notice}</div></div>}

      <main className="max-w-6xl mx-auto px-4 py-6">
        {view === 'home' && <Home db={db} go={go} update={update} flash={flash} />}
        {view === 'exams' && <Exams db={db} />}
        {view === 'login' && <Login db={db} onLogin={(u: Row) => { setUser(u); go('dashboard') }} go={go} />}
        {view === 'register' && <Register update={update} flash={flash} go={go} />}
        {view === 'dashboard' && user && (
          user.role === 'patient' ? <PatientDash db={db} update={update} patient={profile} flash={flash} />
          : user.role === 'doctor' ? <DoctorDash db={db} update={update} doctor={profile} flash={flash} />
          : user.role === 'technician' ? <TechDash db={db} update={update} tech={profile} flash={flash} />
          : <AdminDash db={db} update={update} flash={flash} />
        )}
        {view === 'chat' && user && <Chat db={db} update={update} user={user} />}
      </main>

      <footer className="bg-navy-900 text-sky2-200 text-sm mt-10">
        <div className="max-w-6xl mx-auto px-4 py-5 flex flex-wrap gap-3 justify-between">
          <span>SBES150 Database Systems for Medical Data — Final Project, Phase 2</span>
          <span>Mahmoud Yossef 4250196 · Omar Ehab 4250185 · Abdelrahman Nagy 4250207</span>
          <button className="underline" onClick={() => { localStorage.removeItem(LS_KEY); setDb(seed()); setUser(null); go('home'); flash('Demo data has been reset.') }}>
            Reset demo data
          </button>
        </div>
      </footer>
    </div>
  )
}

const NavBtn = ({ children, onClick, active }: any) => (
  <button onClick={onClick} className={`px-3 py-1.5 rounded ${active ? 'bg-sky-500 text-white' : 'bg-navy-700 hover:bg-navy-800 text-white'}`}>{children}</button>
)
const Card = ({ title, children }: any) => (
  <section className="bg-white rounded-lg shadow-sm border border-slate-200 p-5 mb-5">
    {title && <h2 className="font-bold text-navy-900 text-lg mb-3">{title}</h2>}
    {children}
  </section>
)
const Field = ({ label, children }: any) => (
  <label className="block text-sm"><span className="block text-slate-600 mb-1">{label}</span>{children}</label>
)
const inputCls = 'w-full border border-slate-300 rounded px-3 py-2 bg-white'
const btnCls = 'bg-sky-600 hover:bg-sky-700 text-white font-semibold px-4 py-2 rounded'
const Err = ({ msg }: { msg: string }) => msg ? <div className="bg-red-50 border border-red-300 text-red-800 rounded px-3 py-2 text-sm mb-3">{msg}</div> : null

function Table({ head, rows }: { head: string[]; rows: any[][] }) {
  if (!rows.length) return <p className="text-slate-500 text-sm">No records yet.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr>{head.map(h => <th key={h} className="text-left text-slate-500 font-semibold py-1 pr-3 border-b">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b last:border-0">{r.map((c, j) => <td key={j} className="py-1.5 pr-3 align-top">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

/* ---------------- Visitor home ---------------- */
function Home({ db, go, update, flash }: any) {
  const [form, setForm] = useState({ sender_name: '', sender_email: '', subject: '', message: '' })
  return (
    <>
      <section className="bg-navy-900 text-white rounded-lg p-8 mb-5">
        <h1 className="text-3xl font-bold mb-2">Radiology Department</h1>
        <p className="text-sky2-200 max-w-2xl">
          Book CT, MRI, X-Ray and Ultrasound exams online. Every booking is checked against the
          doctor working hours and the machine schedule, so double bookings are rejected automatically.
        </p>
        <div className="flex gap-3 mt-5 flex-wrap">
          <button className={btnCls} onClick={() => go('register')}>Create patient account</button>
          <button className="bg-white text-navy-900 font-semibold px-4 py-2 rounded" onClick={() => go('exams')}>See exams & prices</button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6 text-center">
          {[
            [db.exam_catalog.length, 'Exam types'],
            [db.doctors.length, 'Radiologists'],
            [db.equipment.filter((e: Row) => e.status === 'active').length, 'Active machines'],
            [db.appointments.length, 'Appointments'],
          ].map(([n, l]) => (
            <div key={l as string} className="bg-navy-800 rounded p-3">
              <div className="text-2xl font-bold">{n}</div><div className="text-sky2-300 text-xs">{l}</div>
            </div>
          ))}
        </div>
      </section>

      <Card title="Our doctors and working hours">
        <Table head={['Doctor', 'Specialization', 'Working days', 'Hours']} rows={db.doctors.map((doc: Row) => {
          const s = db.doctor_schedules.filter((x: Row) => x.doctor_id === doc.doctor_id)
          return [doc.full_name, doc.specialization,
            s.map((x: Row) => DAY_NAMES[x.day_of_week]).join(', '),
            s.map((x: Row) => `${x.start_time}–${x.end_time}`).join(', ')]
        })} />
      </Card>

      <Card title="Equipment">
        <Table head={['Machine', 'Modality', 'Room', 'Status', 'Studies done (usage count)']}
          rows={db.equipment.map((e: Row) => [e.name, e.modality_type, e.room_no, e.status, usageCount(db, e.equipment_id)])} />
      </Card>

      <Card title="Contact us">
        <form className="grid md:grid-cols-2 gap-3" onSubmit={(ev) => {
          ev.preventDefault()
          update((draft: DB) => draft.contact_messages.push({
            message_id: nextId(draft.contact_messages, 'message_id'), ...form,
            sent_at: new Date().toISOString().slice(0, 10),
          }))
          setForm({ sender_name: '', sender_email: '', subject: '', message: '' })
          flash('Message sent. The admin can see it in the dashboard.')
        }}>
          <Field label="Your name"><input required className={inputCls} value={form.sender_name} onChange={e => setForm({ ...form, sender_name: e.target.value })} /></Field>
          <Field label="Your email"><input required type="email" className={inputCls} value={form.sender_email} onChange={e => setForm({ ...form, sender_email: e.target.value })} /></Field>
          <Field label="Subject"><input required className={inputCls} value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} /></Field>
          <Field label="Message"><input required className={inputCls} value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} /></Field>
          <div><button className={btnCls}>Send message</button></div>
        </form>
      </Card>
    </>
  )
}

function Exams({ db }: any) {
  return (
    <Card title="Exam catalog — prices">
      <div className="grid md:grid-cols-2 gap-4">
        {db.exam_catalog.map((x: Row) => (
          <div key={x.exam_id} className="border border-slate-200 rounded p-4">
            <div className="flex justify-between gap-2">
              <h3 className="font-bold text-navy-900">{x.exam_name}</h3>
              <span className="font-bold text-sky-700 whitespace-nowrap">{money(x.price)}</span>
            </div>
            <p className="text-sm text-slate-600 mt-1">{x.description}</p>
            <p className="text-xs text-slate-500 mt-2">{x.modality_type} · about {x.duration_min} minutes</p>
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ---------------- Auth ---------------- */
const DEMO = [
  ['admin', 'admin123', 'Admin'], ['dr.sara', 'doctor123', 'Doctor'],
  ['tech.karim', 'tech123', 'Technician'], ['hana', 'patient123', 'Patient'],
]
function Login({ db, onLogin, go }: any) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const tryLogin = (u: string, p: string) => {
    const found = db.users.find((x: Row) => x.username === u && x.password === p)
    if (!found) { setErr('Wrong username or password.'); return }
    onLogin(found)
  }
  return (
    <Card title="Sign in">
      <Err msg={err} />
      <form className="grid gap-3 max-w-md" onSubmit={e => { e.preventDefault(); tryLogin(username, password) }}>
        <Field label="Username"><input required className={inputCls} value={username} onChange={e => setUsername(e.target.value)} /></Field>
        <Field label="Password"><input required type="password" className={inputCls} value={password} onChange={e => setPassword(e.target.value)} /></Field>
        <div><button className={btnCls}>Sign in</button></div>
      </form>
      <h3 className="font-semibold mt-6 mb-2">Demo accounts (seeded data only)</h3>
      <div className="flex flex-wrap gap-2">
        {DEMO.map(([u, p, label]) => (
          <button key={u} className="border border-sky-600 text-sky-700 px-3 py-1.5 rounded text-sm"
            onClick={() => tryLogin(u, p)}>{label}: {u} / {p}</button>
        ))}
      </div>
      <p className="text-sm text-slate-600 mt-4">New patient? <button className="text-sky-700 underline" onClick={() => go('register')}>Register here</button></p>
    </Card>
  )
}

function Register({ update, flash, go }: any) {
  const [f, setF] = useState({ full_name: '', username: '', email: '', password: '', date_of_birth: '', gender: 'F', phone: '', blood_type: 'O+', address: '' })
  const [err, setErr] = useState('')
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value })
  return (
    <Card title="Register as a patient">
      <Err msg={err} />
      <form className="grid md:grid-cols-2 gap-3" onSubmit={e => {
        e.preventDefault()
        let problem = ''
        update((draft: DB) => {
          if (draft.users.some(u => u.username === f.username)) { problem = 'This username is already taken.'; return }
          const uid = nextId(draft.users, 'user_id')
          draft.users.push({ user_id: uid, username: f.username, email: f.email, password: f.password, role: 'patient', created_at: new Date().toISOString().slice(0, 10) })
          draft.patients.push({
            patient_id: nextId(draft.patients, 'patient_id'), user_id: uid, full_name: f.full_name,
            date_of_birth: f.date_of_birth, gender: f.gender, phone: f.phone, blood_type: f.blood_type, address: f.address,
          })
        })
        if (problem) { setErr(problem); return }
        flash('Account created. Sign in with your new username.')
        go('login')
      }}>
        <Field label="Full name"><input required className={inputCls} value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="Username"><input required className={inputCls} value={f.username} onChange={set('username')} /></Field>
        <Field label="Email"><input required type="email" className={inputCls} value={f.email} onChange={set('email')} /></Field>
        <Field label="Password"><input required type="password" className={inputCls} value={f.password} onChange={set('password')} /></Field>
        <Field label="Date of birth"><input required type="date" className={inputCls} value={f.date_of_birth} onChange={set('date_of_birth')} /></Field>
        <Field label="Gender"><select className={inputCls} value={f.gender} onChange={set('gender')}><option>F</option><option>M</option></select></Field>
        <Field label="Phone"><input required className={inputCls} value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Blood type"><select className={inputCls} value={f.blood_type} onChange={set('blood_type')}>
          {['O+','O-','A+','A-','B+','B-','AB+','AB-'].map(b => <option key={b}>{b}</option>)}</select></Field>
        <Field label="Address"><input className={inputCls} value={f.address} onChange={set('address')} /></Field>
        <div className="self-end"><button className={btnCls}>Create account</button></div>
      </form>
    </Card>
  )
}

/* ---------------- Shared appointment table ---------------- */
function ApptRows(db: DB, appts: Row[]) {
  return appts.map(a => {
    const exam = db.exam_catalog.find(x => x.exam_id === a.exam_id)
    return [
      `${a.appt_date} ${a.appt_time} (${DAY_NAMES[dayOfWeek(a.appt_date)]})`,
      nameOf(db, 'patients', 'patient_id', a.patient_id),
      nameOf(db, 'doctors', 'doctor_id', a.doctor_id),
      exam?.exam_name ?? '',
      exam ? money(exam.price) : '',
      nameOf(db, 'equipment', 'equipment_id', a.equipment_id),
      a.status,
    ]
  })
}
const APPT_HEAD = ['Date & time', 'Patient', 'Doctor', 'Exam', 'Price', 'Machine', 'Status']

/* ---------------- Patient ---------------- */
function PatientDash({ db, update, patient, flash }: any) {
  const [f, setF] = useState({ exam_id: 1, doctor_id: 1, equipment_id: 1, appt_date: '', appt_time: '09:00', reason: '' })
  const [err, setErr] = useState('')
  const exam = db.exam_catalog.find((x: Row) => x.exam_id === Number(f.exam_id))
  const machines = db.equipment.filter((e: Row) => e.modality_type === exam?.modality_type)
  const myAppts = db.appointments.filter((a: Row) => a.patient_id === patient.patient_id)
  const myStudies = db.studies.filter((s: Row) => myAppts.some((a: Row) => a.appointment_id === s.appointment_id))
  const myReports = db.reports.filter((r: Row) => myStudies.some((s: Row) => s.study_id === r.study_id))

  return (
    <>
      <Card title={`Welcome, ${patient.full_name}`}>
        <p className="text-sm text-slate-600">Blood type {patient.blood_type} · {patient.phone} · {patient.address}</p>
      </Card>

      <Card title="Book an appointment">
        <Err msg={err} />
        <form className="grid md:grid-cols-3 gap-3" onSubmit={e => {
          e.preventDefault()
          let result: any
          update((draft: DB) => {
            result = bookAppointment(draft, {
              patient_id: patient.patient_id, doctor_id: Number(f.doctor_id),
              equipment_id: Number(f.equipment_id), exam_id: Number(f.exam_id),
              appt_date: f.appt_date, appt_time: f.appt_time, reason: f.reason,
            })
          })
          if (!result.ok) { setErr(result.error); return }
          setErr('')
          flash(`Booked successfully. Exam price: ${money(result.price)}.`)
        }}>
          <Field label="Exam (price from catalog)">
            <select className={inputCls} value={f.exam_id} onChange={e => {
              const ex = db.exam_catalog.find((x: Row) => x.exam_id === Number(e.target.value))
              const m = db.equipment.find((x: Row) => x.modality_type === ex.modality_type && x.status === 'active')
              setF({ ...f, exam_id: Number(e.target.value), equipment_id: m?.equipment_id ?? f.equipment_id })
            }}>
              {db.exam_catalog.map((x: Row) => <option key={x.exam_id} value={x.exam_id}>{x.exam_name} — {money(x.price)}</option>)}
            </select>
          </Field>
          <Field label="Doctor">
            <select className={inputCls} value={f.doctor_id} onChange={e => setF({ ...f, doctor_id: Number(e.target.value) })}>
              {db.doctors.map((doc: Row) => {
                const s = db.doctor_schedules.filter((x: Row) => x.doctor_id === doc.doctor_id)
                return <option key={doc.doctor_id} value={doc.doctor_id}>
                  {doc.full_name} ({s.map((x: Row) => `${DAY_NAMES[x.day_of_week]} ${x.start_time}–${x.end_time}`).join(', ')})
                </option>
              })}
            </select>
          </Field>
          <Field label="Machine">
            <select className={inputCls} value={f.equipment_id} onChange={e => setF({ ...f, equipment_id: Number(e.target.value) })}>
              {machines.map((m: Row) => <option key={m.equipment_id} value={m.equipment_id}>{m.name} ({m.room_no}){m.status !== 'active' ? ' — maintenance' : ''}</option>)}
            </select>
          </Field>
          <Field label="Date"><input required type="date" className={inputCls} value={f.appt_date} onChange={e => setF({ ...f, appt_date: e.target.value })} /></Field>
          <Field label="Time"><input required type="time" step={1800} className={inputCls} value={f.appt_time} onChange={e => setF({ ...f, appt_time: e.target.value })} /></Field>
          <Field label="Reason"><input className={inputCls} value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} placeholder="e.g. Persistent headache" /></Field>
          <div className="md:col-span-3 flex items-center gap-4">
            <button className={btnCls}>Confirm booking</button>
            {exam && <span className="text-sm">You will pay <b>{money(exam.price)}</b> for {exam.exam_name}.</span>}
          </div>
        </form>
        <p className="text-xs text-slate-500 mt-3">
          Try it: book the same doctor at a time he already has, book a machine that is already taken,
          or pick a day/time outside the doctor working hours — the system rejects all three.
        </p>
      </Card>

      <Card title="My appointments"><Table head={APPT_HEAD} rows={ApptRows(db, myAppts)} /></Card>

      <Card title="My reports">
        {myReports.length === 0 ? <p className="text-slate-500 text-sm">No reports yet. Reports appear here after the doctor writes them.</p> :
          myReports.map((r: Row) => (
            <div key={r.report_id} className="border border-slate-200 rounded p-4 mb-3">
              <div className="text-sm text-slate-500">{r.report_date} · {nameOf(db, 'doctors', 'doctor_id', r.doctor_id)} · {r.status}</div>
              <p className="mt-1"><b>Findings:</b> {r.findings}</p>
              <p><b>Impression:</b> {r.impression}</p>
            </div>
          ))}
      </Card>
    </>
  )
}

/* ---------------- Doctor ---------------- */
function DoctorDash({ db, update, doctor, flash }: any) {
  const myAppts = db.appointments.filter((a: Row) => a.doctor_id === doctor.doctor_id)
  const pendingStudies = db.studies.filter((s: Row) => !db.reports.some((r: Row) => r.study_id === s.study_id))
  const [f, setF] = useState({ study_id: 0, findings: '', impression: '' })
  const [err, setErr] = useState('')
  return (
    <>
      <Card title={`${doctor.full_name} — ${doctor.specialization}`}>
        <p className="text-sm text-slate-600">License {doctor.license_no} · {doctor.phone} · Working:{' '}
          {db.doctor_schedules.filter((s: Row) => s.doctor_id === doctor.doctor_id)
            .map((s: Row) => `${DAY_NAMES[s.day_of_week]} ${s.start_time}–${s.end_time}`).join(', ')}</p>
      </Card>
      <Card title="My appointments"><Table head={APPT_HEAD} rows={ApptRows(db, myAppts)} /></Card>

      <Card title="Studies waiting for a report">
        <Table head={['Study', 'Patient', 'Body part', 'Date', 'Machine', 'AI assist record']}
          rows={pendingStudies.map((s: Row) => {
            const appt = db.appointments.find((a: Row) => a.appointment_id === s.appointment_id)
            const ai = db.ai_analyses.find((x: Row) => x.study_id === s.study_id)
            return [`#${s.study_id}`, appt ? nameOf(db, 'patients', 'patient_id', appt.patient_id) : '',
              s.body_part, s.study_date, nameOf(db, 'equipment', 'equipment_id', s.equipment_id),
              ai ? `${ai.classification} (${Math.round(ai.confidence * 100)}%)` : '—']
          })} />
        <Err msg={err} />
        <form className="grid md:grid-cols-3 gap-3 mt-4" onSubmit={e => {
          e.preventDefault()
          let result: any
          update((draft: DB) => {
            result = createReport(draft, {
              study_id: Number(f.study_id) || pendingStudies[0]?.study_id, doctor_id: doctor.doctor_id,
              findings: f.findings, impression: f.impression,
              report_date: new Date().toISOString().slice(0, 10),
            })
          })
          if (!result.ok) { setErr(result.error); return }
          setErr(''); setF({ study_id: 0, findings: '', impression: '' }); flash('Report saved. The patient can see it now.')
        }}>
          <Field label="Study">
            <select className={inputCls} value={f.study_id} onChange={e => setF({ ...f, study_id: Number(e.target.value) })}>
              <option value={0}>Choose study…</option>
              {pendingStudies.map((s: Row) => <option key={s.study_id} value={s.study_id}>Study #{s.study_id} — {s.body_part} ({s.study_date})</option>)}
            </select>
          </Field>
          <Field label="Findings"><input required className={inputCls} value={f.findings} onChange={e => setF({ ...f, findings: e.target.value })} /></Field>
          <Field label="Impression"><input required className={inputCls} value={f.impression} onChange={e => setF({ ...f, impression: e.target.value })} /></Field>
          <div><button className={btnCls} disabled={!pendingStudies.length}>Save report</button></div>
        </form>
      </Card>

      <Card title="Reports I wrote">
        <Table head={['Date', 'Study', 'Findings', 'Impression', 'Status']}
          rows={db.reports.filter((r: Row) => r.doctor_id === doctor.doctor_id)
            .map((r: Row) => [r.report_date, `#${r.study_id}`, r.findings, r.impression, r.status])} />
      </Card>
    </>
  )
}

/* ---------------- Technician ---------------- */
function TechDash({ db, update, tech, flash }: any) {
  const openAppts = db.appointments.filter((a: Row) =>
    a.status === 'booked' && !db.studies.some((s: Row) => s.appointment_id === a.appointment_id))
  const [f, setF] = useState({ appointment_id: 0, body_part: '', fileName: '', dataUrl: '' })
  const [err, setErr] = useState('')
  return (
    <>
      <Card title={`${tech.full_name} — Technician (${tech.shift} shift)`}>
        <p className="text-sm text-slate-600">{tech.phone}</p>
      </Card>
      <Card title="Booked appointments waiting for a study">
        <Table head={APPT_HEAD} rows={ApptRows(db, openAppts)} />
        <Err msg={err} />
        <form className="grid md:grid-cols-3 gap-3 mt-4" onSubmit={e => {
          e.preventDefault()
          const apptId = Number(f.appointment_id) || openAppts[0]?.appointment_id
          const appt = db.appointments.find((a: Row) => a.appointment_id === apptId)
          let result: any
          update((draft: DB) => {
            result = createStudy(draft, {
              appointment_id: apptId, equipment_id: appt?.equipment_id, technician_id: tech.technician_id,
              body_part: f.body_part || '—', study_date: new Date().toISOString().slice(0, 10),
            })
            if (result.ok && f.fileName) {
              draft.images.push({
                image_id: nextId(draft.images, 'image_id'), study_id: result.study.study_id,
                file_path: f.fileName, file_format: f.fileName.split('.').pop()?.toUpperCase() ?? 'IMG',
                uploaded_at: new Date().toISOString().slice(0, 10), data_url: f.dataUrl,
              })
              draft.ai_analyses.push({
                analysis_id: nextId(draft.ai_analyses, 'analysis_id'), study_id: result.study.study_id,
                classification: 'Queued for doctor review', priority: 'routine',
                key_findings: 'Assist record created automatically. This is not a diagnosis; the doctor report is the medical decision.',
                confidence: 0.8, model_name: 'DemoAssist v1 (record only)',
                analyzed_at: new Date().toISOString().slice(0, 10),
              })
            }
          })
          if (!result.ok) { setErr(result.error); return }
          setErr(''); setF({ appointment_id: 0, body_part: '', fileName: '', dataUrl: '' })
          flash('Study created' + (f.fileName ? ' with the uploaded scan and an AI assist record.' : '.'))
        }}>
          <Field label="Appointment">
            <select className={inputCls} value={f.appointment_id} onChange={e => setF({ ...f, appointment_id: Number(e.target.value) })}>
              <option value={0}>Choose appointment…</option>
              {openAppts.map((a: Row) => (
                <option key={a.appointment_id} value={a.appointment_id}>
                  {a.appt_date} {a.appt_time} — {nameOf(db, 'patients', 'patient_id', a.patient_id)} ({db.exam_catalog.find((x: Row) => x.exam_id === a.exam_id)?.exam_name})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Body part"><input required className={inputCls} value={f.body_part} onChange={e => setF({ ...f, body_part: e.target.value })} placeholder="e.g. Head, Chest, Lumbar spine" /></Field>
          <Field label="Upload scan image (optional)">
            <input type="file" accept="image/*,.dcm" className={inputCls} onChange={e => {
              const file = e.target.files?.[0]
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => setF(prev => ({ ...prev, fileName: file.name, dataUrl: String(reader.result) }))
              reader.readAsDataURL(file)
            }} />
          </Field>
          <div><button className={btnCls} disabled={!openAppts.length}>Perform study</button></div>
        </form>
      </Card>

      <Card title="Studies and images">
        <Table head={['Study', 'Patient', 'Body part', 'Date', 'Status', 'Images']}
          rows={db.studies.map((s: Row) => {
            const appt = db.appointments.find((a: Row) => a.appointment_id === s.appointment_id)
            const imgs = db.images.filter((i: Row) => i.study_id === s.study_id)
            return [`#${s.study_id}`, appt ? nameOf(db, 'patients', 'patient_id', appt.patient_id) : '', s.body_part, s.study_date, s.status,
              imgs.length ? imgs.map((i: Row) => i.file_path).join(', ') : '—']
          })} />
        <div className="flex flex-wrap gap-3 mt-3">
          {db.images.filter((i: Row) => i.data_url).map((i: Row) => (
            <figure key={i.image_id} className="text-xs text-slate-500">
              <img src={i.data_url} alt={i.file_path} className="w-36 h-36 object-cover rounded border" />
              <figcaption>{i.file_path} · study #{i.study_id}</figcaption>
            </figure>
          ))}
        </div>
      </Card>
    </>
  )
}

/* ---------------- Admin ---------------- */
function AdminDash({ db, update, flash }: any) {
  const revenue = db.appointments
    .filter((a: Row) => a.status !== 'cancelled')
    .reduce((sum: number, a: Row) => sum + (db.exam_catalog.find((x: Row) => x.exam_id === a.exam_id)?.price ?? 0), 0)
  const byModality = ['CT', 'MRI', 'X-Ray', 'Ultrasound'].map(m => [
    m, db.appointments.filter((a: Row) => db.exam_catalog.find((x: Row) => x.exam_id === a.exam_id)?.modality_type === m).length,
  ])
  const [f, setF] = useState({ equipment_id: 1, type: 'Preventive', description: '', cost: 0, maintenance_date: '', next_due_date: '', status: 'scheduled' })

  return (
    <>
      <Card title="Admin dashboard — statistics">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center mb-4">
          {[
            [db.patients.length, 'Patients'], [db.appointments.length, 'Appointments'],
            [db.studies.length, 'Studies'], [db.reports.length, 'Reports'],
            [money(revenue), 'Booked exam revenue'], [db.contact_messages.length, 'Contact messages'],
            [db.equipment.filter((e: Row) => e.status === 'active').length, 'Active machines'],
            [db.maintenance.filter((m: Row) => m.status !== 'done').length, 'Open maintenance'],
          ].map(([n, l]) => (
            <div key={l as string} className="bg-slate-50 border border-slate-200 rounded p-3">
              <div className="text-xl font-bold text-navy-900">{n}</div>
              <div className="text-xs text-slate-500">{l}</div>
            </div>
          ))}
        </div>
        <h3 className="font-semibold mb-1">Appointments by modality</h3>
        <Table head={['Modality', 'Appointments']} rows={byModality} />
        <h3 className="font-semibold mt-4 mb-1">Records per table (16 entities)</h3>
        <Table head={['Table', 'Rows']} rows={TABLES.map(t => [t, db[t].length])} />
      </Card>

      <Card title="All appointments"><Table head={APPT_HEAD} rows={ApptRows(db, db.appointments)} /></Card>

      <Card title="Equipment and maintenance">
        <Table head={['Machine', 'Modality', 'Room', 'Status', 'Usage count (derived)']}
          rows={db.equipment.map((e: Row) => [e.name, e.modality_type, e.room_no, e.status, usageCount(db, e.equipment_id)])} />
        <h3 className="font-semibold mt-4 mb-1">Maintenance records</h3>
        <Table head={['Machine', 'Date', 'Type', 'Description', 'Cost', 'Next due', 'Status']}
          rows={db.maintenance.map((m: Row) => [
            nameOf(db, 'equipment', 'equipment_id', m.equipment_id), m.maintenance_date, m.type,
            m.description, money(m.cost), m.next_due_date, m.status])} />
        <form className="grid md:grid-cols-3 gap-3 mt-4" onSubmit={e => {
          e.preventDefault()
          update((draft: DB) => draft.maintenance.push({
            maintenance_id: nextId(draft.maintenance, 'maintenance_id'),
            equipment_id: Number(f.equipment_id), type: f.type, description: f.description,
            cost: Number(f.cost), maintenance_date: f.maintenance_date,
            next_due_date: f.next_due_date, status: f.status,
          }))
          flash('Maintenance record added.')
        }}>
          <Field label="Machine"><select className={inputCls} value={f.equipment_id} onChange={e => setF({ ...f, equipment_id: Number(e.target.value) })}>
            {db.equipment.map((x: Row) => <option key={x.equipment_id} value={x.equipment_id}>{x.name}</option>)}</select></Field>
          <Field label="Type"><select className={inputCls} value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>
            <option>Preventive</option><option>Corrective</option></select></Field>
          <Field label="Status"><select className={inputCls} value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>
            <option>scheduled</option><option>in_progress</option><option>done</option></select></Field>
          <Field label="Date"><input required type="date" className={inputCls} value={f.maintenance_date} onChange={e => setF({ ...f, maintenance_date: e.target.value })} /></Field>
          <Field label="Next due"><input required type="date" className={inputCls} value={f.next_due_date} onChange={e => setF({ ...f, next_due_date: e.target.value })} /></Field>
          <Field label="Cost (EGP)"><input type="number" min={0} className={inputCls} value={f.cost} onChange={e => setF({ ...f, cost: Number(e.target.value) })} /></Field>
          <Field label="Description"><input required className={inputCls} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
          <div className="self-end"><button className={btnCls}>Add maintenance</button></div>
        </form>
      </Card>

      <Card title="AI analysis records (assist only — not a diagnosis)">
        <Table head={['Study', 'Classification', 'Priority', 'Key findings', 'Confidence', 'Model']}
          rows={db.ai_analyses.map((a: Row) => [`#${a.study_id}`, a.classification, a.priority, a.key_findings, `${Math.round(a.confidence * 100)}%`, a.model_name])} />
      </Card>

      <Card title="Contact messages">
        <Table head={['From', 'Email', 'Subject', 'Message', 'Date']}
          rows={db.contact_messages.map((m: Row) => [m.sender_name, m.sender_email, m.subject, m.message, m.sent_at])} />
      </Card>
    </>
  )
}

/* ---------------- Chatbot ---------------- */
function Chat({ db, update, user }: any) {
  const [text, setText] = useState('')
  const session = db.chat_sessions.find((s: Row) => s.user_id === user.user_id)
  const messages = session ? db.chat_messages.filter((m: Row) => m.session_id === session.session_id) : []
  const send = () => {
    if (!text.trim()) return
    const reply = assistantReply(text)
    update((draft: DB) => {
      let s = draft.chat_sessions.find((x: Row) => x.user_id === user.user_id)
      if (!s) {
        s = { session_id: nextId(draft.chat_sessions, 'session_id'), user_id: user.user_id, topic: 'General help', started_at: new Date().toISOString().slice(0, 10) }
        draft.chat_sessions.push(s)
      }
      const today = new Date().toISOString().slice(0, 10)
      draft.chat_messages.push({ message_id: nextId(draft.chat_messages, 'message_id'), session_id: s.session_id, sender: 'user', message_text: text, sent_at: today })
      draft.chat_messages.push({ message_id: nextId(draft.chat_messages, 'message_id'), session_id: s.session_id, sender: 'assistant', message_text: reply, sent_at: today })
    })
    setText('')
  }
  return (
    <Card title="Assistant chat">
      <p className="text-sm text-slate-600 mb-3">
        Ask about booking, prices, preparation or reports. The assistant gives information only — it never diagnoses.
        Every message is stored in chat_sessions / chat_messages.
      </p>
      <div className="grid gap-2 mb-4">
        {messages.map((m: Row) => (
          <div key={m.message_id} className={`max-w-[80%] rounded px-3 py-2 text-sm ${m.sender === 'user' ? 'bg-sky-600 text-white justify-self-end' : 'bg-slate-100 justify-self-start'}`}>
            {m.message_text}
          </div>
        ))}
        {!messages.length && <p className="text-slate-500 text-sm">No messages yet. Try: “How much is an MRI?”</p>}
      </div>
      <div className="flex gap-2">
        <input className={inputCls} value={text} onChange={e => setText(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && send()} placeholder="Type your question…" />
        <button className={btnCls} onClick={send}>Send</button>
      </div>
    </Card>
  )
}
