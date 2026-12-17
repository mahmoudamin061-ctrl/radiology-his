// ============================================================================
// Public (visitor) pages: Home, Exam Catalog, Doctors, Contact.
// Equipment and maintenance are admin+technician only and never shown here.
// Everything shown is read live from the demo DB tables (exam_catalog,
// doctors + doctor_schedules, studies, reports),
// so admin edits appear here immediately. Booking always routes through
// registration / the patient dashboard — visitors cannot book directly.
// ============================================================================
import { useMemo, useState } from 'react'
import { MODALITIES, DAY_NAMES, addContactMessage } from '../lib/core'
import { heroCt, mriRoom, ultrasound, xrayRoom } from '../assets/photos'
import {
  type Ctx, Card, Field, inputCls, btnCls, btnGhost, Err, Empty, Badge,
  StatCard, Table, money, fmtDate, StatusBadge, SectionTitle, Avatar,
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
    'Create a free patient account, open your dashboard, and choose an exam, a date and a free time slot. You do not choose a doctor — the system automatically assigns a free radiologist and machine for that slot. The price is shown before you confirm, and double bookings are rejected automatically.'],
  ['How much does an exam cost?',
    'Prices come straight from our exam catalog — a chest X-ray is a few hundred pounds, while MRI exams are the most expensive. Open the Exam Catalog page (or ask the assistant chat) for the current price, duration and preparation of every exam.'],
  ['Do I need to fast or prepare before my scan?',
    'It depends on the exam: contrast CT and abdominal ultrasound usually need about 6 hours of fasting, MRI requires removing all metal, and mammography asks you to skip deodorant that day. Each catalog entry lists its exact preparation, and it is shown again when you book.'],
  ['When will my report be ready?',
    'After the technician performs your study, an AI-assist record is created to help the doctor prioritise, and the radiologist writes the report. Final reports appear under “My Reports” in your patient account, where you can also print them.'],
  ['Can I cancel or reschedule?',
    'Yes — from “My Appointments” in your dashboard you can cancel a booked appointment (the slot is freed immediately) or reschedule it to another free slot; the system re-assigns a free radiologist and machine automatically.'],
  ['What is the AI analysis I see with my study?',
    'It is an assist-only record (classification, priority and confidence) that helps the doctor decide what to review first. It is never a diagnosis — the signed doctor report is the official result.'],
]

export function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <div className="divide-y divide-[#e8f0fc] rounded-3xl border border-[#e3ecfa] bg-white shadow-card">
      {FAQS.map(([q, a], i) => (
        <div key={q}>
          <button type="button" onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-[#0f2a5c] transition hover:bg-[#f4f8ff] hover:text-[#1d4ed8]"
            aria-expanded={open === i}>
            {q}
            <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
              open === i ? 'rotate-45 border-transparent bg-gradient-to-br from-[#2563eb] to-[#06b6d4] text-white shadow-glow' : 'border-[#c7dbfa] bg-[#eff6ff] text-[#2563eb]'}`}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
          </button>
          <div className={`grid transition-all duration-300 ease-out ${open === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
            <div className="overflow-hidden"><p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{a}</p></div>
          </div>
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
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-bold text-[#0f2a5c]">{exam.exam_name}</h3>
        <Badge tone="teal">{exam.modality_type}</Badge>
      </div>
      <p className="mt-1 text-sm text-slate-500">{exam.description}</p>
      <dl className="mt-3 space-y-1 text-sm tabular-nums text-slate-600">
        <div className="flex justify-between"><dt>Body part</dt><dd className="font-semibold">{exam.body_part || '—'}</dd></div>
        <div className="flex justify-between"><dt>Duration</dt><dd className="font-semibold">≈ {exam.duration_min} min</dd></div>
        <div className="flex justify-between border-t border-slate-100 pt-1">
          <dt>Price</dt><dd className="text-base font-extrabold text-[#1d4ed8]">{money(exam.price)}</dd></div>
      </dl>
      <p className="mt-3 rounded-2xl border border-[#e3ecfa] bg-[#f4f8ff] px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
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
  const featured = db.exam_catalog.slice(0, 3)
  const modalities = [
    { name: 'CT', img: heroCt, text: 'Fast cross-section imaging for head, chest and abdomen.' },
    { name: 'MRI', img: mriRoom, text: 'Detailed soft-tissue imaging without ionising radiation.' },
    { name: 'Ultrasound', img: ultrasound, text: 'Real-time imaging for abdomen, pelvis and pregnancy.' },
    { name: 'X-Ray & Mammography', img: xrayRoom, text: 'Chest, bone and breast screening, read by our radiologists.' },
  ]
  const steps = [
    ['1 · Book', 'Register as a patient and pick an exam, date, time and reason — a radiologist and machine are assigned automatically.'],
    ['2 · Scan', 'The technician performs your study on the booked machine and uploads the images.'],
    ['3 · AI assist', 'An AI-assist record flags priority and key findings to help the doctor — never a diagnosis.'],
    ['4 · Doctor report', 'The radiologist signs the final report; you read and print it from your account.'],
  ]
  const heroStats: [string, number][] = [
    ['Exams in catalog', db.exam_catalog.length],
    ['Radiologists', db.doctors.length],
    ['Reports issued', db.public_stats?.final_reports ?? db.reports.filter((r: any) => r.status === 'final').length],
  ]
  return (
    <div className="space-y-16">
      {/* ---- Hero: clean hospital welcome — light blue gradient panel,
           navy headline with blue gradient accent, scan photo card with
           floating live stat mini-cards ---- */}
      <section className="animate-fade-up relative overflow-hidden rounded-[28px] border border-[#e3ecfa] bg-gradient-to-br from-white via-[#eef4ff] to-[#e0f2fe] shadow-card">
        <span aria-hidden className="absolute -left-24 -top-28 h-72 w-72 rounded-full bg-[#bfdbfe]/50 blur-2xl" />
        <span aria-hidden className="absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-[#a5f3fc]/40 blur-2xl" />
        <div className="relative grid items-center gap-10 px-6 py-12 sm:px-10 lg:grid-cols-2 lg:py-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-[#c7dbfa] bg-white/80 px-3.5 py-1.5 text-[12px] font-bold uppercase tracking-[.14em] text-[#2563eb] shadow-sm">
              CT · MRI · Ultrasound · X-Ray
            </p>
            <h1 className="mt-5 max-w-xl text-[clamp(2.4rem,5vw,3.9rem)] font-extrabold leading-[1.04] tracking-tight text-[#0f2a5c]">
              Book your scan, follow your study, read your doctor’s{' '}
              <span className="bg-gradient-to-r from-[#2563eb] to-[#06b6d4] bg-clip-text text-transparent">report</span>
              {' '}— in one place.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600">
              CT, MRI, X-Ray, Ultrasound and Mammography with transparent catalog prices,
              preparation guidance, and reports signed by our radiologists.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button type="button" className={`${btnCls} group !px-6 !py-3 text-[15px]`} onClick={() => ctx.go(bookTarget(ctx))}>
                {ctx.user?.role === 'patient' ? 'Book an appointment' : 'Create a patient account'}
                <span aria-hidden className="transition-transform duration-300 group-hover:translate-x-1">→</span>
              </button>
              <button type="button" onClick={() => ctx.go('exams')} className={`${btnGhost} !py-3 text-[15px]`}>
                Browse exams &amp; prices
              </button>
            </div>
            <ul className="mt-10 grid max-w-xl gap-x-4 gap-y-2.5 border-t border-[#d7e3f5] pt-5 text-[13px] font-semibold text-slate-600 sm:grid-cols-3">
              {['Transparent catalog prices', 'No double-booking — doctor or machine', 'Doctor-signed reports online'].map(t => (
                <li key={t} className="flex items-start gap-2">
                  <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2563eb] to-[#06b6d4] text-[11px] font-bold text-white">✓</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
            <div className="group relative overflow-hidden rounded-[24px] shadow-lift">
              <img src={heroCt} alt="CT scanner in the radiology department"
                className="h-[340px] w-full object-cover transition-transform duration-700 group-hover:scale-[1.04] sm:h-[440px]" />
              <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#0b2a5b]/35 via-transparent to-transparent" />
            </div>
            <img src={mriRoom} alt="" aria-hidden
              className="absolute -left-4 bottom-16 hidden h-32 w-32 rounded-full border-[5px] border-white object-cover shadow-lift sm:block lg:-left-8" />
            <div className="absolute -bottom-5 left-4 right-4 grid grid-cols-3 gap-2.5 sm:left-8 sm:right-auto sm:gap-3">
              {heroStats.map(([label, value], k) => (
                <div key={label} style={{ animationDelay: `${k * 900}ms` }}
                  className="animate-float rounded-2xl border border-[#e3ecfa] bg-white/95 px-3.5 py-3 shadow-lift backdrop-blur">
                  <div className="text-xl font-extrabold tabular-nums leading-none text-[#0f2a5c]">{value}</div>
                  <div className="mt-1 text-[11px] font-semibold leading-tight text-slate-500">{label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---- Live department stats (computed from the tables) ---- */}
      <section className="pt-2">
        <div className="stagger grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          <StatCard label="Exams in catalog" value={db.exam_catalog.length} />
          <StatCard label="Radiologists" value={db.doctors.length} />
          <StatCard label="Registered patients" value={db.public_stats?.patients ?? db.patients.length} />
          <StatCard label="Studies performed" value={db.public_stats?.studies ?? db.studies.length} />
          <StatCard label="Reports issued" value={db.public_stats?.final_reports ?? db.reports.filter((r: any) => r.status === 'final').length} sub="final, doctor-signed" />
        </div>
      </section>

      {/* ---- Modalities: light band, white image cards with live counts ---- */}
      <section className="reveal rounded-[28px] border border-[#e3ecfa] bg-gradient-to-b from-white to-[#eef4ff] px-5 py-10 shadow-card sm:px-8">
        <SectionTitle kicker="Modalities" title="Imaging services"
          text="Every modality below is bookable online; only times with both a radiologist and a machine free are offered." />
        <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {modalities.map((m) => {
            const inCatalog = db.exam_catalog.filter((x: any) =>
              m.name.toLowerCase().includes(String(x.modality_type).toLowerCase()) ||
              String(x.modality_type).toLowerCase().includes(m.name.split(' ')[0].toLowerCase()))
            const from = inCatalog.length ? Math.min(...inCatalog.map((x: any) => x.price)) : null
            return (
            <button key={m.name} type="button" onClick={() => ctx.go('exams')}
              className="group overflow-hidden rounded-3xl border border-[#e3ecfa] bg-white text-left shadow-card transition-all duration-300 hover:-translate-y-1.5 hover:shadow-lift active:scale-[.99]">
              <span className="relative block overflow-hidden">
                <img loading="lazy" src={m.img} alt={`${m.name} imaging`}
                  className="h-44 w-full object-cover transition duration-700 group-hover:scale-[1.06]" />
                <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-[#1d4ed8] shadow-sm backdrop-blur">
                  {inCatalog.length} exam{inCatalog.length === 1 ? '' : 's'}{from !== null ? ` · from ${money(from)}` : ''}
                </span>
              </span>
              <div className="p-5">
                <h3 className="font-bold text-[#0f2a5c]">{m.name}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">{m.text}</p>
                <p className="mt-3 text-sm font-bold text-[#2563eb]">See exams <span aria-hidden className="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span></p>
              </div>
            </button>
            )
          })}
        </div>
      </section>

      {/* ---- How it works ---- */}
      <section>
        <SectionTitle kicker="How it works" title="From booking to report in four steps" />
        <ol className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {steps.map(([t, text], i) => (
            <li key={t} style={{ animationDelay: `${i * 90}ms` }} className="animate-fade-up rounded-3xl border border-[#e3ecfa] bg-white p-6 shadow-card transition-all duration-300 hover:-translate-y-1.5 hover:shadow-lift">
              <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563eb] to-[#06b6d4] text-lg font-extrabold text-white shadow-glow">{t.charAt(0)}</span>
              <h3 className="mt-4 font-bold text-[#0f2a5c]">{t.slice(4)}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-500">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---- Featured exams ---- */}
      <section>
        <SectionTitle kicker="Exam catalog" title="Featured exams"
          text="Prices, durations and preparation exactly as stored in the catalog." />
        <div className="stagger grid gap-4 md:grid-cols-3 [&>section]:transition-all [&>section]:duration-300 [&>section:hover]:-translate-y-1 [&>section:hover]:shadow-lift">
          {featured.map((x: any) => <ExamCard key={x.exam_id} ctx={ctx} exam={x} />)}
        </div>
        <div className="mt-4 text-center">
          <button type="button" className={btnGhost} onClick={() => ctx.go('exams')}>View all {db.exam_catalog.length} exams</button>
        </div>
      </section>

      {/* ---- Doctors preview ---- */}
      <section>
        <SectionTitle kicker="Our radiologists" title="Meet the doctors" />
        <div className="stagger grid items-stretch gap-4 md:grid-cols-3">
          {db.doctors.map((doc: any) => (
            <Card key={doc.doctor_id} className="h-full">
              <div className="flex items-center gap-3">
                <Avatar name={doc.full_name} className="h-12 w-12 text-sm" />
                <div className="min-w-0">
                  <h3 className="truncate font-bold text-[#0f2a5c]">{doc.full_name}</h3>
                  <p className="text-[13px] font-medium text-teal-700">{doc.specialization}</p>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-500">{doc.bio}</p>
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
              className={`min-h-[40px] rounded-full px-4 py-1.5 text-[13px] font-semibold transition-all duration-300 active:scale-[.95] ${
                modality === m ? 'bg-gradient-to-r from-[#2563eb] to-[#06b6d4] text-white shadow-glow' : 'border border-[#c7dbfa] bg-white text-slate-600 shadow-sm hover:-translate-y-px hover:border-[#2563eb] hover:text-[#1d4ed8]'}`}>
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
        <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3 [&>section]:transition-all [&>section]:duration-300 [&>section:hover]:-translate-y-1 [&>section:hover]:shadow-lift">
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
        <div className="stagger grid items-stretch gap-4 lg:grid-cols-2">
          {doctors.map((doc: any) => {
            const sched = db.doctor_schedules
              .filter((s: any) => s.doctor_id === doc.doctor_id)
              .sort((a: any, b: any) => a.day_of_week - b.day_of_week)
            const upcoming = (db.busy_appointments ?? db.appointments).filter(
              (a: any) => a.doctor_id === doc.doctor_id && a.status === 'booked').length
            return (
              <Card key={doc.doctor_id} className="flex h-full flex-col">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Avatar name={doc.full_name} className="h-12 w-12 text-sm" />
                    <div>
                      <h3 className="text-lg font-bold text-[#0f2a5c]">{doc.full_name}</h3>
                      <p className="text-[13px] font-medium text-teal-700">{doc.specialization}</p>
                    </div>
                  </div>
                  {upcoming > 0 && (
                    <Badge tone="teal">{upcoming} upcoming booking{upcoming === 1 ? '' : 's'}</Badge>
                  )}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{doc.bio}</p>
                <p className="mt-2 text-sm text-slate-500">
                  License <span className="font-semibold text-slate-700">{doc.license_no}</span> · Phone{' '}
                  <span className="font-semibold text-slate-700">{doc.phone}</span>
                </p>
                <div className="mb-4 mt-3">
                  {sched.length ? (
                    <Table head={['Day', 'Working hours']}
                      rows={sched.map((s: any) => [DAY_NAMES[s.day_of_week], `${s.start_time} – ${s.end_time}`])} />
                  ) : <Empty title="No weekly schedule published yet" />}
                </div>
                <button type="button" className={`${btnCls} mt-auto self-start`} onClick={() => ctx.go(bookTarget(ctx))}>
                  Book an appointment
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
// CONTACT — department info cards + full form + FAQ.
// ===========================================================================
export function ContactPage({ ctx }: { ctx: Ctx }) {
  const info: [string, string, string][] = [
    ['Address', 'Radiology Department, Building B — Ground Floor', 'Reception on the ground floor'],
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
              <p className="text-[11px] font-bold uppercase tracking-[.16em] text-teal-700">{label}</p>
              <p className="mt-1 font-bold text-[#0f2a5c]">{value}</p>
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
                  className="h-16 w-16 rounded-full object-cover" />
              ) : (
                <span aria-hidden
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-teal-700 text-xl font-bold tracking-wide text-white">
                  {m.initials}
                </span>
              )}
              <p className="mt-3 font-bold text-[#0f2a5c]">{m.name}</p>
              {m.role && <p className="mt-0.5 text-xs font-bold uppercase tracking-widest text-teal-600">{m.role}</p>}
              <p className="mt-0.5 text-sm text-slate-500">Student ID {m.id}</p>
              <a href={m.linkedin} target="_blank" rel="noreferrer"
                aria-label={`${m.name} on LinkedIn`}
                className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-[#0f2a5c] transition-all duration-200 hover:-translate-y-px hover:border-[#0f2a5c] active:scale-[.97]">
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
