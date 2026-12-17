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
    <div className="divide-y divide-[#ebe7dc] rounded-[18px] border border-[#ddd7c8] bg-[#fffdf8] shadow-card">
      {FAQS.map(([q, a], i) => (
        <div key={q}>
          <button type="button" onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-[#211a1e] transition hover:bg-[#faf7ef] hover:text-teal-800"
            aria-expanded={open === i}>
            {q}
            <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
              open === i ? 'rotate-45 border-[#211a1e] bg-[#211a1e] text-[#e9f056]' : 'border-slate-300 text-teal-700'}`}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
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
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-bold text-[#211a1e]">{exam.exam_name}</h3>
        <Badge tone="teal">{exam.modality_type}</Badge>
      </div>
      <p className="mt-1 text-sm text-slate-500">{exam.description}</p>
      <dl className="mt-3 space-y-1 text-sm tabular-nums text-slate-600">
        <div className="flex justify-between"><dt>Body part</dt><dd className="font-semibold">{exam.body_part || '—'}</dd></div>
        <div className="flex justify-between"><dt>Duration</dt><dd className="font-semibold">≈ {exam.duration_min} min</dd></div>
        <div className="flex justify-between border-t border-slate-100 pt-1">
          <dt>Price</dt><dd className="font-mono text-base font-semibold text-[#211a1e]">{money(exam.price)}</dd></div>
      </dl>
      <p className="mt-3 rounded-lg border-l-2 border-[#aeb8a0] bg-[#f4f1ea] px-3 py-2 text-xs leading-relaxed text-slate-700">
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
  return (
    <div className="space-y-14">
      {/* ---- Hero: broken-grid editorial — oversized type overlapping the
           scan image, mono DICOM-style annotations, film-strip edge ---- */}
      <section className="relative">
        <span aria-hidden className="crosshair absolute -top-3 left-6 z-10 hidden lg:block" />
        <div className="grid items-stretch lg:grid-cols-12">
          <div className="relative z-10 flex flex-col justify-center py-10 sm:py-14 lg:col-span-7 lg:py-20 lg:pr-4">
            <p className="mb-5 font-mono text-[11px] font-semibold uppercase tracking-[.28em] text-teal-700">
              CT <span aria-hidden className="mx-1 text-[#7d8a6d]">/</span> MRI <span aria-hidden className="mx-1 text-[#7d8a6d]">/</span> Ultrasound <span aria-hidden className="mx-1 text-[#7d8a6d]">/</span> X-Ray
            </p>
            <h1 className="max-w-2xl text-[clamp(2.6rem,6.2vw,4.9rem)] font-extrabold leading-[.98] tracking-[-0.035em] text-[#211a1e]">
              <span className="block overflow-hidden pb-1"><span className="block animate-line-up">Book your scan,</span></span>
              <span className="block overflow-hidden pb-1"><span className="block animate-line-up [animation-delay:120ms]">follow your study,</span></span>
              <span className="block overflow-hidden pb-2"><span className="block animate-line-up [animation-delay:240ms]">read your doctor’s{' '}
                <em className="font-serif font-normal italic tracking-normal text-teal-700">report</em> — in one place.</span></span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600">
              CT, MRI, X-Ray, Ultrasound and Mammography with transparent catalog prices,
              preparation guidance, and reports signed by our radiologists.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button type="button" className={`${btnCls} group !py-3 !pl-6 !pr-2 text-[15px]`} onClick={() => ctx.go(bookTarget(ctx))}>
                {ctx.user?.role === 'patient' ? 'Book an appointment' : 'Create a patient account'}
                <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e9f056] text-[#211a1e] transition-transform duration-300 group-hover:translate-x-1 group-hover:-rotate-45">→</span>
              </button>
              <button type="button" onClick={() => ctx.go('exams')} className={`${btnGhost} !py-3 text-[15px]`}>
                Browse exams &amp; prices
              </button>
            </div>
            <ul className="relative z-20 mt-12 grid max-w-xl gap-x-4 gap-y-2 border-t border-[#211a1e]/15 pt-5 font-mono text-[11px] font-medium uppercase leading-relaxed tracking-[.14em] text-slate-600 sm:grid-cols-3 lg:mr-32">
              {['Transparent catalog prices', 'No double-booking — doctor or machine', 'Doctor-signed reports online'].map(t => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <div className="group relative min-h-[320px] overflow-hidden rounded-[22px] lg:col-span-5 lg:-ml-16 lg:min-h-[600px] lg:rounded-l-[120px]">
            <img src={heroCt} alt="CT scanner in the radiology department"
              className="hero-parallax absolute inset-0 h-full w-full object-cover grayscale-[35%] transition-[filter] duration-700 group-hover:grayscale-0" />
            <span aria-hidden className="film-edge absolute inset-y-0 left-2 w-4 opacity-70" />
            <span aria-hidden className="absolute right-4 top-4 rounded bg-black/55 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[.2em] text-[#d7efff]">CT · Axial</span>
            <img src={mriRoom} alt="" aria-hidden
              className="absolute -left-2 bottom-14 hidden h-40 w-40 rounded-full border-[6px] border-[#f4f1ea] object-cover shadow-lift transition-transform duration-500 group-hover:scale-105 lg:block" />
          </div>
        </div>
      </section>

      {/* ---- Modality marquee ticker ---- */}
      <div aria-hidden className="relative -mx-4 overflow-hidden border-y border-[#211a1e]/15 py-3 sm:-mx-6">
        <div className="flex w-max animate-marquee gap-0 whitespace-nowrap font-mono text-[13px] font-semibold uppercase tracking-[.3em] text-[#211a1e]/70 hover:[animation-play-state:paused]">
          {[0, 1].map(n => (
            <span key={n} className="flex">
              {['CT', 'MRI', 'X-Ray', 'Ultrasound', 'Mammography', 'Doctor-signed reports', 'Transparent prices'].map(m => (
                <span key={m} className="flex items-center">{m}<span className="mx-6 inline-block h-1.5 w-1.5 rotate-45 bg-[#7d8a6d]" /></span>
              ))}
            </span>
          ))}
        </div>
      </div>

      {/* ---- Live department stats (computed from the tables) ---- */}
      <section>
        <div className="reveal grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5 [&>*:nth-child(even)]:xl:translate-y-4">
          <StatCard label="Exams in catalog" value={db.exam_catalog.length} />
          <StatCard label="Radiologists" value={db.doctors.length} />
          <StatCard label="Registered patients" value={db.public_stats?.patients ?? db.patients.length} />
          <StatCard label="Studies performed" value={db.public_stats?.studies ?? db.studies.length} />
          <StatCard label="Reports issued" value={db.public_stats?.final_reports ?? db.reports.filter((r: any) => r.status === 'final').length} sub="final, doctor-signed" />
        </div>
      </section>

      {/* ---- Modalities: darkroom band, reactive bento tiles ---- */}
      <section className="darkroom reveal -mx-4 rounded-[26px] px-5 py-10 shadow-lift sm:-mx-6 sm:px-8">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[.22em] text-[#aeb8a0]">
          <span aria-hidden className="mr-2">+</span>Modalities
        </p>
        <h2 className="mt-1.5 text-[30px] font-bold leading-[1.05] tracking-tight text-white">
          Imaging <em className="font-serif font-normal italic text-[#d7efff]">services</em>
        </h2>
        <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-slate-300">
          Every modality below is bookable online; only times with both a radiologist and a machine free are offered.
        </p>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          {modalities.map((m, i) => {
            const inCatalog = db.exam_catalog.filter((x: any) =>
              m.name.toLowerCase().includes(String(x.modality_type).toLowerCase()) ||
              String(x.modality_type).toLowerCase().includes(m.name.split(' ')[0].toLowerCase()))
            const from = inCatalog.length ? Math.min(...inCatalog.map((x: any) => x.price)) : null
            return (
            <button key={m.name} type="button" onClick={() => ctx.go('exams')}
              className={`group relative overflow-hidden rounded-[18px] border border-white/10 bg-white/[.04] text-left transition-all duration-300 hover:-translate-y-1 hover:border-[#aeb8a0]/60 active:scale-[.99] ${i === 0 || i === 3 ? 'sm:col-span-2 xl:col-span-3' : 'xl:col-span-3'}`}>
              <span className="relative block overflow-hidden">
                <img loading="lazy" src={m.img} alt={`${m.name} imaging`}
                  className="h-44 w-full object-cover grayscale transition duration-700 group-hover:scale-[1.05] group-hover:grayscale-0 sm:h-48" />
                <span aria-hidden className="absolute left-3 top-3 rounded bg-black/55 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[.2em] text-[#d7efff]">
                  {m.name.split(' ')[0]}
                </span>
                <span className="absolute inset-x-0 bottom-0 translate-y-full bg-[#14181a]/85 px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[.16em] text-[#e9f056] transition-transform duration-300 group-hover:translate-y-0">
                  {inCatalog.length} exam{inCatalog.length === 1 ? '' : 's'}{from !== null ? ` · from ${money(from)}` : ''}
                </span>
              </span>
              <div className="p-4">
                <h3 className="font-bold text-white">{m.name}</h3>
                <p className="mt-1 text-sm text-slate-300">{m.text}</p>
                <p className="mt-2 text-sm font-semibold text-[#aeb8a0]">See exams <span aria-hidden className="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span></p>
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
            <li key={t} className={`reveal rounded-[18px] border border-[#ddd7c8] bg-[#fffdf8] p-5 shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-lift ${i % 2 ? 'xl:translate-y-5' : ''}`}>
              <span aria-hidden className="font-serif text-5xl italic leading-none text-teal-700">{t.charAt(0).padStart(2, '0')}</span>
              <h3 className="mt-3 font-bold text-[#211a1e]">{t.slice(4)}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-500">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---- Featured exams ---- */}
      <section>
        <SectionTitle kicker="Exam catalog" title="Featured exams"
          text="Prices, durations and preparation exactly as stored in the catalog." />
        <div className="grid gap-4 md:grid-cols-3 [&>section]:transition-all [&>section]:duration-300 [&>section:hover]:-translate-y-1 [&>section:hover]:shadow-lift">
          {featured.map((x: any) => <ExamCard key={x.exam_id} ctx={ctx} exam={x} />)}
        </div>
        <div className="mt-4 text-center">
          <button type="button" className={btnGhost} onClick={() => ctx.go('exams')}>View all {db.exam_catalog.length} exams</button>
        </div>
      </section>

      {/* ---- Doctors preview ---- */}
      <section>
        <SectionTitle kicker="Our radiologists" title="Meet the doctors" />
        <div className="grid items-stretch gap-4 md:grid-cols-3">
          {db.doctors.map((doc: any) => (
            <Card key={doc.doctor_id} className="h-full">
              <div className="flex items-center gap-3">
                <Avatar name={doc.full_name} className="h-12 w-12 text-sm" />
                <div className="min-w-0">
                  <h3 className="truncate font-bold text-[#211a1e]">{doc.full_name}</h3>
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
              className={`min-h-[40px] rounded-full px-4 py-1.5 font-mono text-[12px] font-semibold uppercase tracking-[.1em] transition-all duration-300 active:scale-[.95] ${
                modality === m ? 'bg-[#211a1e] text-[#e9f056] shadow-glow' : 'border border-[#211a1e]/25 bg-transparent text-slate-600 hover:-translate-y-px hover:border-[#211a1e] hover:text-[#211a1e]'}`}>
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
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 [&>section]:transition-all [&>section]:duration-300 [&>section:hover]:-translate-y-1 [&>section:hover]:shadow-lift">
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
        <div className="grid items-stretch gap-4 lg:grid-cols-2">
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
                      <h3 className="text-lg font-bold text-[#211a1e]">{doc.full_name}</h3>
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
              <p className="mt-1 font-bold text-[#211a1e]">{value}</p>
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
              <p className="mt-3 font-bold text-[#211a1e]">{m.name}</p>
              {m.role && <p className="mt-0.5 text-xs font-bold uppercase tracking-widest text-teal-600">{m.role}</p>}
              <p className="mt-0.5 text-sm text-slate-500">Student ID {m.id}</p>
              <a href={m.linkedin} target="_blank" rel="noreferrer"
                aria-label={`${m.name} on LinkedIn`}
                className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-[#211a1e] transition-all duration-200 hover:-translate-y-px hover:border-[#211a1e] active:scale-[.97]">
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
