// ============================================================================
// Public (visitor) pages: Home, Exam Catalog, Doctors, Equipment, Contact.
// Everything shown is read live from the demo DB tables (exam_catalog,
// doctors + doctor_schedules, equipment + maintenance, studies, reports),
// so admin edits appear here immediately. Booking always routes through
// registration / the patient dashboard — visitors cannot book directly.
// ============================================================================
import { useMemo, useState } from 'react'
import { MODALITIES, DAY_NAMES, addContactMessage, usageCount } from '../lib/core'
import { heroCt, mriRoom, ultrasound, xrayRoom } from '../assets/photos'
import {
  type Ctx, Card, Field, inputCls, btnCls, btnGhost, Err, Empty, Badge,
  StatCard, Table, money, fmtDate, StatusBadge, SectionTitle,
} from '../components/ui'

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
    'Create a free patient account, open your dashboard, and choose an exam, a doctor and a date. Only free time slots inside the doctor’s working hours are offered, and the price is shown before you confirm. Double bookings for the same doctor or machine are rejected automatically.'],
  ['How much does an exam cost?',
    'Prices come straight from our exam catalog — a chest X-ray is a few hundred pounds, while MRI exams are the most expensive. Open the Exam Catalog page (or ask the assistant chat) for the current price, duration and preparation of every exam.'],
  ['Do I need to fast or prepare before my scan?',
    'It depends on the exam: contrast CT and abdominal ultrasound usually need about 6 hours of fasting, MRI requires removing all metal, and mammography asks you to skip deodorant that day. Each catalog entry lists its exact preparation, and it is shown again when you book.'],
  ['When will my report be ready?',
    'After the technician performs your study, an AI-assist record is created to help the doctor prioritise, and the radiologist writes the report. Final reports appear under “My Reports” in your patient account, where you can also print them.'],
  ['Can I cancel or reschedule?',
    'Yes — from “My Appointments” in your dashboard you can cancel a booked appointment (the slot is freed immediately) or reschedule it to another free slot inside the doctor’s working hours.'],
  ['What is the AI analysis I see with my study?',
    'It is an assist-only record (classification, priority and confidence) that helps the doctor decide what to review first. It is never a diagnosis — the signed doctor report is the official result.'],
]

export function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <div className="divide-y divide-slate-200 rounded-3xl border border-slate-200 bg-white shadow-card">
      {FAQS.map(([q, a], i) => (
        <div key={q}>
          <button type="button" onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-[#0a1628] hover:text-teal-700"
            aria-expanded={open === i}>
            {q}
            <span className="text-teal-600">{open === i ? '−' : '+'}</span>
          </button>
          {open === i && <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{a}</p>}
        </div>
      ))}
    </div>
  )
}

/** Contact form -> contact_messages table (admin inbox). Validated by core. */
export function ContactForm({ ctx }: { ctx: Ctx }) {
  const [f, setF] = useState({ sender_name: '', sender_email: '', subject: '', message: '' })
  const [error, setError] = useState('')
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value })
  const submit = () => {
    // addContactMessage enforces name/email/message; surface its error.
    const r = ctx.update((d: any) => addContactMessage(d, f))
    if (!r?.ok) { setError(r?.error || 'Could not send your message.'); return }
    setError('')
    setF({ sender_name: '', sender_email: '', subject: '', message: '' })
    ctx.flash('Message sent — the department will reply by email.')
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
      <button type="button" className={btnCls} onClick={submit}>Send message</button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Exam card — used on Home (featured) and the catalog page.
// ---------------------------------------------------------------------------
function ExamCard({ ctx, exam }: { ctx: Ctx; exam: any }) {
  const machines = ctx.db.equipment.filter(
    (e: any) => e.modality_type === exam.modality_type && e.status === 'active').length
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-bold text-[#0a1628]">{exam.exam_name}</h3>
        <Badge tone="teal">{exam.modality_type}</Badge>
      </div>
      <p className="mt-1 text-sm text-slate-500">{exam.description}</p>
      <dl className="mt-3 space-y-1 text-sm text-slate-600">
        <div className="flex justify-between"><dt>Body part</dt><dd className="font-semibold">{exam.body_part || '—'}</dd></div>
        <div className="flex justify-between"><dt>Duration</dt><dd className="font-semibold">≈ {exam.duration_min} min</dd></div>
        <div className="flex justify-between"><dt>Machines available</dt>
          <dd className="font-semibold">{machines} active</dd></div>
        <div className="flex justify-between border-t border-slate-100 pt-1">
          <dt>Price</dt><dd className="text-base font-extrabold text-teal-700">{money(exam.price)}</dd></div>
      </dl>
      <p className="mt-3 rounded-lg bg-teal-50 px-3 py-2 text-xs leading-relaxed text-teal-900">
        <span className="font-bold">Preparation:</span> {exam.preparation || 'No special preparation.'}
      </p>
      <button type="button" className={`${btnCls} mt-4 w-full`} onClick={() => ctx.go(bookTarget(ctx, { examId: exam.exam_id }))}>
        {ctx.user?.role === 'patient' ? 'Book this exam' : 'Register to book'}
      </button>
    </Card>
  )
}

// ===========================================================================
// HOME
// ===========================================================================
export function Home({ ctx }: { ctx: Ctx }) {
  const { db } = ctx
  const activeMachines = db.equipment.filter((e: any) => e.status === 'active').length
  const featured = db.exam_catalog.slice(0, 3)
  const modalities = [
    { name: 'CT', img: heroCt, text: 'Fast cross-section imaging for head, chest and abdomen.' },
    { name: 'MRI', img: mriRoom, text: 'Detailed soft-tissue imaging without ionising radiation.' },
    { name: 'Ultrasound', img: ultrasound, text: 'Real-time imaging for abdomen, pelvis and pregnancy.' },
    { name: 'X-Ray & Mammography', img: xrayRoom, text: 'Chest, bone and breast screening, read by our radiologists.' },
  ]
  const steps = [
    ['1 · Book', 'Register as a patient and pick an exam, doctor and a free time slot inside the doctor’s working hours.'],
    ['2 · Scan', 'The technician performs your study on the booked machine and uploads the images.'],
    ['3 · AI assist', 'An AI-assist record flags priority and key findings to help the doctor — never a diagnosis.'],
    ['4 · Doctor report', 'The radiologist signs the final report; you read and print it from your account.'],
  ]
  return (
    <div className="space-y-14">
      {/* ---- Hero ---- */}
      <section className="relative overflow-hidden rounded-[2rem] bg-[#0a1628] text-white shadow-lift">
        <img src={heroCt} alt="CT scanner in the radiology department"
          className="absolute inset-0 h-full w-full object-cover opacity-45" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#060f1f]/95 via-[#0a1628]/85 to-[#0a1628]/55 sm:to-transparent" />
        <div className="relative max-w-2xl px-6 py-16 sm:px-12 sm:py-20">
          <p className="inline-flex items-center gap-2 rounded-full bg-teal-500/15 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[.14em] text-teal-200 ring-1 ring-teal-400/40 sm:text-xs">
            <span aria-hidden className="h-2 w-2 rounded-full bg-teal-300" />
            RadFlow · Radiology Department
          </p>
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
            Book your scan, follow your study, read your doctor’s report — in one place.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-200">
            CT, MRI, X-Ray, Ultrasound and Mammography with transparent catalog prices,
            preparation guidance, and reports signed by our radiologists.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className={btnCls} onClick={() => ctx.go(bookTarget(ctx))}>
              {ctx.user?.role === 'patient' ? 'Book an appointment' : 'Create a patient account'}
            </button>
            <button type="button" onClick={() => ctx.go('exams')}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/50 bg-white/5 px-5 py-2.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/15">
              Browse exams &amp; prices
            </button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-2 text-xs font-bold text-slate-100">
            {['Transparent catalog prices', 'No double-booking — doctor or machine', 'Doctor-signed reports online'].map(t => (
              <li key={t} className="rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/20">{t}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---- Live department stats (computed from the tables) ---- */}
      <section>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <StatCard label="Exams in catalog" value={db.exam_catalog.length} />
          <StatCard label="Radiologists" value={db.doctors.length} />
          <StatCard label="Active machines" value={`${activeMachines} / ${db.equipment.length}`} />
          <StatCard label="Registered patients" value={db.public_stats?.patients ?? db.patients.length} />
          <StatCard label="Studies performed" value={db.public_stats?.studies ?? db.studies.length} />
          <StatCard label="Reports issued" value={db.public_stats?.final_reports ?? db.reports.filter((r: any) => r.status === 'final').length} sub="final, doctor-signed" />
        </div>
      </section>

      {/* ---- Modalities ---- */}
      <section>
        <SectionTitle kicker="Modalities" title="Imaging services"
          text="Every modality below is bookable online; machines under maintenance are blocked automatically." />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {modalities.map((m) => (
            <button key={m.name} type="button" onClick={() => ctx.go('exams')}
              className="group overflow-hidden rounded-3xl border border-slate-200 bg-white text-left shadow-card transition hover:-translate-y-1 hover:shadow-lift">
              <span className="block overflow-hidden">
                <img loading="lazy" src={m.img} alt={`${m.name} imaging`}
                  className="h-40 w-full object-cover transition duration-500 group-hover:scale-105" />
              </span>
              <div className="p-4">
                <h3 className="font-bold text-[#0a1628] group-hover:text-teal-700">{m.name}</h3>
                <p className="mt-1 text-sm text-slate-500">{m.text}</p>
                <p className="mt-2 text-sm font-semibold text-teal-700">See exams →</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ---- How it works ---- */}
      <section>
        <SectionTitle kicker="How it works" title="From booking to report in four steps" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {steps.map(([t, text]) => (
            <div key={t} className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-card">
              <span aria-hidden className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-teal-700 text-base font-extrabold text-white shadow-glow">
                {t.charAt(0)}
              </span>
              <h3 className="font-extrabold text-[#0a1628]">{t.slice(4)}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---- Featured exams ---- */}
      <section>
        <SectionTitle kicker="Exam catalog" title="Featured exams"
          text="Prices, durations and preparation exactly as stored in the catalog." />
        <div className="grid gap-4 md:grid-cols-3">
          {featured.map((x: any) => <ExamCard key={x.exam_id} ctx={ctx} exam={x} />)}
        </div>
        <div className="mt-4 text-center">
          <button type="button" className={btnGhost} onClick={() => ctx.go('exams')}>View all {db.exam_catalog.length} exams</button>
        </div>
      </section>

      {/* ---- Doctors preview ---- */}
      <section>
        <SectionTitle kicker="Our radiologists" title="Meet the doctors" />
        <div className="grid gap-4 md:grid-cols-3">
          {db.doctors.map((doc: any) => (
            <Card key={doc.doctor_id}>
              <h3 className="font-bold text-[#0a1628]">{doc.full_name}</h3>
              <Badge tone="sky">{doc.specialization}</Badge>
              <p className="mt-2 text-sm text-slate-500">{doc.bio}</p>
              <p className="mt-2 text-xs text-slate-400">
                {db.doctor_schedules.filter((s: any) => s.doctor_id === doc.doctor_id)
                  .map((s: any) => `${DAY_NAMES[s.day_of_week]} ${s.start_time}–${s.end_time}`).join(' · ') || 'No schedule yet'}
              </p>
            </Card>
          ))}
        </div>
        <div className="mt-4 text-center">
          <button type="button" className={btnGhost} onClick={() => ctx.go('doctors')}>Doctor schedules &amp; details</button>
        </div>
      </section>

      {/* ---- Equipment preview ---- */}
      <section>
        <SectionTitle kicker="Equipment" title="Our machines"
          text="Usage count is the derived attribute: studies performed on each machine." />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {db.equipment.slice(0, 4).map((e: any) => (
            <Card key={e.equipment_id}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-[#0a1628]">{e.name}</h3>
                <StatusBadge status={e.status} />
              </div>
              <p className="mt-1 text-sm text-slate-500">{e.manufacturer} {e.model} · Room {e.room_no}</p>
              <p className="mt-2 text-sm text-slate-600">
                <Badge tone="teal">{e.modality_type}</Badge>{' '}
                <span className="font-semibold">{usageCount(db, e.equipment_id)}</span> studies performed
              </p>
            </Card>
          ))}
        </div>
        <div className="mt-4 text-center">
          <button type="button" className={btnGhost} onClick={() => ctx.go('equipment')}>All equipment &amp; maintenance</button>
        </div>
      </section>

      {/* ---- FAQ + contact ---- */}
      <section className="grid gap-8 lg:grid-cols-2">
        <div>
          <SectionTitle kicker="FAQ" title="Common questions" />
          <Faq />
        </div>
        <div>
          <SectionTitle kicker="Contact" title="Ask the department"
            text="Messages go to the department inbox; we reply by email." />
          <Card><ContactForm ctx={ctx} /></Card>
        </div>
      </section>
    </div>
  )
}

// ===========================================================================
// EXAM CATALOG — search + modality chips + sort, all client-side over the DB.
// ===========================================================================
export function ExamsPage({ ctx }: { ctx: Ctx }) {
  const [q, setQ] = useState('')
  const [modality, setModality] = useState('All')
  const [sort, setSort] = useState('name')
  const exams = useMemo(() => {
    let rows = ctx.db.exam_catalog.filter((x: any) =>
      (modality === 'All' || x.modality_type === modality) &&
      (`${x.exam_name} ${x.body_part} ${x.description}`.toLowerCase().includes(q.trim().toLowerCase())))
    rows = [...rows].sort((a: any, b: any) =>
      sort === 'price-asc' ? a.price - b.price
        : sort === 'price-desc' ? b.price - a.price
          : a.exam_name.localeCompare(b.exam_name))
    return rows
  }, [ctx.db, q, modality, sort])
  const clear = () => { setQ(''); setModality('All'); setSort('name') }
  return (
    <div>
      <SectionTitle kicker="Exam catalog" title="Exams, prices & preparation"
        text="Search the catalog, filter by modality, and check preparation before you book." />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input className={`${inputCls} max-w-xs`} value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Search exam, body part…" aria-label="Search exams" />
        <div className="flex flex-wrap gap-2">
          {['All', ...MODALITIES].map((m) => (
            <button key={m} type="button" onClick={() => setModality(m)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                modality === m ? 'bg-[#0a1628] text-white' : 'bg-white text-slate-600 border border-slate-300 hover:border-teal-500 hover:text-teal-700'}`}>
              {m}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">
          Sort
          <select className={`${inputCls} w-auto`} value={sort} onChange={(e) => setSort(e.target.value)}>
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
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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
      <SectionTitle kicker="Radiologists" title="Our doctors & their working hours"
        text="Bookings are only accepted inside these hours — the system checks every appointment against this schedule." />
      <input className={`${inputCls} mb-5 max-w-sm`} value={q} onChange={(e) => setQ(e.target.value)}
        placeholder="Search by name or specialization…" aria-label="Search doctors" />
      {doctors.length === 0 ? (
        <Empty title="No doctor matches your search"
          action={<button type="button" className={btnCls} onClick={() => setQ('')}>Clear search</button>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {doctors.map((doc: any) => {
            const sched = db.doctor_schedules
              .filter((s: any) => s.doctor_id === doc.doctor_id)
              .sort((a: any, b: any) => a.day_of_week - b.day_of_week)
            const upcoming = (db.busy_appointments ?? db.appointments).filter(
              (a: any) => a.doctor_id === doc.doctor_id && a.status === 'booked').length
            return (
              <Card key={doc.doctor_id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-[#0a1628]">{doc.full_name}</h3>
                    <Badge tone="sky">{doc.specialization}</Badge>
                  </div>
                  <Badge tone="teal">{upcoming} upcoming booking{upcoming === 1 ? '' : 's'}</Badge>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{doc.bio}</p>
                <p className="mt-2 text-sm text-slate-500">
                  License <span className="font-semibold text-slate-700">{doc.license_no}</span> · Phone{' '}
                  <span className="font-semibold text-slate-700">{doc.phone}</span>
                </p>
                <div className="mt-3">
                  {sched.length ? (
                    <Table head={['Day', 'Working hours']}
                      rows={sched.map((s: any) => [DAY_NAMES[s.day_of_week], `${s.start_time} – ${s.end_time}`])} />
                  ) : <Empty title="No weekly schedule published yet" />}
                </div>
                <button type="button" className={`${btnCls} mt-4`} onClick={() => ctx.go(bookTarget(ctx, { doctorId: doc.doctor_id }))}>
                  Book with {doc.full_name}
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
// EQUIPMENT — machines, derived usage_count, next maintenance, filters.
// ===========================================================================
export function EquipmentPage({ ctx }: { ctx: Ctx }) {
  const { db } = ctx
  const [modality, setModality] = useState('All')
  const [status, setStatus] = useState('All')
  const rows = db.equipment.filter((e: any) =>
    (modality === 'All' || e.modality_type === modality) &&
    (status === 'All' || e.status === status))
  /** Next maintenance = earliest not-done record, else latest next_due_date. */
  const nextMaintenance = (equipmentId: number) => {
    const mine = db.maintenance.filter((m: any) => m.equipment_id === equipmentId)
    const open = mine.filter((m: any) => m.status !== 'done')
      .sort((a: any, b: any) => String(a.maintenance_date).localeCompare(String(b.maintenance_date)))[0]
    if (open) return `${fmtDate(open.maintenance_date)} (${String(open.status).replace(/_/g, ' ')})`
    const due = mine.map((m: any) => m.next_due_date).filter(Boolean).sort()[0]
    return due ? `Due ${fmtDate(due)}` : '—'
  }
  return (
    <div>
      <SectionTitle kicker="Equipment" title="Machines & maintenance status"
        text="A machine under maintenance cannot be booked; usage count is derived from performed studies." />
      <div className="mb-5 flex flex-wrap gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-600">Modality
          <select className={`${inputCls} w-auto`} value={modality} onChange={(e) => setModality(e.target.value)}>
            <option>All</option>{MODALITIES.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-600">Status
          <select className={`${inputCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option>All</option><option value="active">active</option><option value="maintenance">maintenance</option>
          </select>
        </label>
      </div>
      {rows.length === 0 ? (
        <Empty title="No machines match these filters"
          action={<button type="button" className={btnCls}
            onClick={() => { setModality('All'); setStatus('All') }}>Clear filters</button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((e: any) => (
            <Card key={e.equipment_id}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-[#0a1628]">{e.name}</h3>
                <StatusBadge status={e.status} />
              </div>
              <p className="mt-1"><Badge tone="teal">{e.modality_type}</Badge></p>
              <dl className="mt-3 space-y-1 text-sm text-slate-600">
                <div className="flex justify-between"><dt>Manufacturer / model</dt>
                  <dd className="font-semibold">{e.manufacturer} {e.model}</dd></div>
                <div className="flex justify-between"><dt>Room</dt><dd className="font-semibold">{e.room_no}</dd></div>
                <div className="flex justify-between"><dt>Installed</dt><dd className="font-semibold">{e.installed_year}</dd></div>
                <div className="flex justify-between"><dt>Usage count (studies)</dt>
                  <dd className="font-semibold">{usageCount(db, e.equipment_id)}</dd></div>
                <div className="flex justify-between gap-2"><dt>Next maintenance</dt>
                  <dd className="text-right font-semibold">{nextMaintenance(e.equipment_id)}</dd></div>
              </dl>
              <button type="button" className={`${btnGhost} mt-4 w-full`} onClick={() => ctx.go('exams')}>
                See {e.modality_type} exams
              </button>
            </Card>
          ))}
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
    ['Address', 'Radiology Department, Building B — Ground Floor', 'Rooms R-101 to R-107 (see Equipment page)'],
    ['Opening hours', 'Sunday – Thursday, 9:00 AM – 2:00 PM', 'Saturday 10:00 AM – 12:00 PM (CT clinic)'],
    ['Phone', '+20 2 3570 0000', 'Reception — booking help and report queries'],
    ['Email', 'radiology@hospital.example.org', 'Replies within one working day'],
  ]
  return (
    <div className="space-y-10">
      <div>
        <SectionTitle kicker="Contact" title="Talk to the department"
          text="For booking changes, sign in and use My Appointments — it is instant. For anything else, write to us below." />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {info.map(([label, value, sub]) => (
            <Card key={label}>
              <p className="text-xs font-bold uppercase tracking-widest text-teal-600">{label}</p>
              <p className="mt-1 font-bold text-[#0a1628]">{value}</p>
              <p className="mt-0.5 text-sm text-slate-500">{sub}</p>
            </Card>
          ))}
        </div>
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        <div>
          <SectionTitle kicker="Message us" title="Send a message" />
          <Card><ContactForm ctx={ctx} /></Card>
        </div>
        <div>
          <SectionTitle kicker="FAQ" title="Before you write…" />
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
const TEAM: { name: string; id: string; initials: string; photo?: string; role?: string; linkedin: string }[] = [
  { name: 'Mahmoud Yossef', id: '4250196', initials: 'MY', role: 'Team Leader',
    photo: '/images/team/mahmoud.jpg', linkedin: 'https://www.linkedin.com/in/mahmoud-yusif-623677329/' },
  { name: 'Omar Ehab', id: '4250185', initials: 'OE',
    photo: '/images/team/omar.jpg', linkedin: 'https://www.linkedin.com/in/omar-ehab-54545637b/' },
  { name: 'Abdelrahman Nagy', id: '4250207', initials: 'AN',
    photo: '/images/team/abdelrahman.jpg', linkedin: 'https://www.linkedin.com/in/aelnagdy/' },
]

export function TeamPage({ ctx: _ctx }: { ctx: Ctx }) {
  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle kicker="RadFlow" title="Project team"
        text="SBES150 Database Systems for Medical Data — Final Project, Phase 2. Biomedical & Healthcare Data Engineering, Faculty of Engineering, Cairo University." />
      <div className="grid gap-4 sm:grid-cols-3">
        {TEAM.map((m) => (
          <Card key={m.id}>
            <div className="flex flex-col items-center py-2 text-center">
              {m.photo ? (
                <img src={m.photo} alt={m.name}
                  className="h-16 w-16 rounded-full object-cover ring-2 ring-teal-200" />
              ) : (
                <span aria-hidden
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#0B2A4A] to-[#0A8F8F] text-xl font-extrabold tracking-wide text-white ring-2 ring-teal-200">
                  {m.initials}
                </span>
              )}
              <p className="mt-3 font-bold text-[#0a1628]">{m.name}</p>
              {m.role && <p className="mt-0.5 text-xs font-bold uppercase tracking-widest text-teal-600">{m.role}</p>}
              <p className="mt-0.5 text-sm text-slate-500">Student ID {m.id}</p>
              <a href={m.linkedin} target="_blank" rel="noreferrer"
                aria-label={`${m.name} on LinkedIn`}
                className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1 text-xs font-bold text-[#0B2A4A] transition hover:border-teal-400 hover:text-teal-700">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
                  <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" />
                </svg>
                LinkedIn
              </a>
            </div>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-center text-sm text-slate-500">
        RadFlow — Radiology Hospital Information System, built on the 16-entity
        database design from Phase 1.
      </p>
    </div>
  )
}
