// ============================================================================
// Patient dashboard: overview + notifications, Book Appointment (generated
// time slots from DOCTOR_SCHEDULE), My Appointments (cancel / reschedule),
// My Studies (images + AI-assist record), My Reports (final, printable).
// All rules (working hours, double-booking, modality match, maintenance)
// are enforced in core.js; this screen only offers valid choices and shows
// core's error message when a rule rejects an action.
// ============================================================================
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  today, cancelAppointment, aiOfStudy, reportOfStudy, imagesOfStudy,
} from '../lib/core'
import {
  type Ctx, Card, Field, inputCls, btnCls, btnGhost, btnDanger, btnRowGhost, btnRowDanger, Err, Empty,
  Badge, StatCard, money, fmtDate, nameOf, ApptTable,
  StatusBadge, Modal, isDisplayableImage, DashNav, WelcomeBanner,
} from '../components/ui'
import {
  NotificationBell, ViewShell, ShortcutTile, CirclesViz, HealthCard,
  ActivityRail, UpcomingList, QuickAction, Capped, type NotifItem,
} from '../components/dashboard'
import { HoldToConfirm, ProgressButton } from '../components/micro'

type Tab = 'overview' | 'book' | 'appointments' | 'studies' | 'reports'
const TABS: [Tab, string][] = [
  ['overview', 'Overview'], ['book', 'Book Appointment'], ['appointments', 'My Appointments'],
  ['studies', 'My Studies'], ['reports', 'My Reports'],
]

/** Slots where BOTH a radiologist and a machine are free (DB RPC). */
function AutoSlotPicker({ examId, date, value, onPick, excludeAppointmentId }: {
  examId: number; date: string; value: string; onPick: (t: string) => void
  excludeAppointmentId?: number | null
}) {
  const [slots, setSlots] = useState<string[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!examId || !date) { setSlots(null); return }
    let live = true
    supabase!.rpc('available_booking_slots', {
      p_exam_id: examId, p_date: date,
      p_exclude_appointment_id: excludeAppointmentId ?? null,
    }).then(({ data, error }: any) => {
      if (!live) return
      if (error) { setErr(error.message); setSlots([]) }
      else { setErr(''); setSlots((data ?? []).map((r: any) => String(r.appt_time).slice(0, 5))) }
    })
    return () => { live = false }
  }, [examId, date, excludeAppointmentId])
  if (!date) return <p className="text-sm text-slate-500">Choose a date to see free slots. The system assigns the radiologist and machine for you.</p>
  if (slots === null) return <p className="text-sm text-slate-500">Checking radiologist and machine availability…</p>
  if (err) return <p className="text-sm text-[#e11d48]">{err}</p>
  if (!slots.length) return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      No time on this day has both a radiologist and a machine free for this exam. Pick another day.
    </div>)
  return (
    <div className="flex flex-wrap gap-2">
      {slots.map(t => (
        <button key={t} type="button" onClick={() => onPick(t)}
          className={`chip-btn rounded-xl px-3.5 py-2 text-sm ${value === t ? 'chip-btn-active' : ''}`}>
          {t}
        </button>))}
    </div>)
}

export function PatientDash({ ctx, home = false }: { ctx: Ctx; home?: boolean }) {
  const { db, profile: patient } = ctx
  const intent = ctx.bookIntent
  const [tab, setTabState] = useState<Tab>(
    intent ? 'book'
    : (['overview', 'book', 'appointments', 'studies', 'reports'] as Tab[])
        .includes(ctx.dashTab as Tab) ? (ctx.dashTab as Tab) : 'overview')
  /* Tab clicks push #/dashboard/<slug>; Back/Forward restore via ctx.dashTab. */
  const setTab = (t: Tab) => { setTabState(t); ctx.setDashTab?.(t) }
  useEffect(() => {
    if (ctx.dashTab) setTabState(ctx.dashTab as Tab)
    else if (!intent) setTabState('overview')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.dashTab])
  const [statusFilter, setStatusFilter] = useState('all')
  const [printReport, setPrintReport] = useState<any>(null)

  // ---- Booking form state ----
  const firstExam = db.exam_catalog[0]
  const [examId, setExamId] = useState<number>(intent?.examId || firstExam?.exam_id || 0)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [reason, setReason] = useState('')
  const [bookError, setBookError] = useState('')
  const [booking, setBooking] = useState(false)

  // ---- Reschedule modal state ----
  const [resched, setResched] = useState<any>(null) // appointment being moved
  const [rDate, setRDate] = useState('')
  const [rTime, setRTime] = useState('')
  const [rError, setRError] = useState('')

  // ---- This patient's slice of the database ----
  const myAppts = useMemo(() => (patient
    ? db.appointments.filter((a: any) => a.patient_id === patient.patient_id)
      .sort((a: any, b: any) => `${b.appt_date} ${b.appt_time}`.localeCompare(`${a.appt_date} ${a.appt_time}`))
    : []), [db, patient])
  const myStudies = useMemo(() => db.studies
    .filter((s: any) => myAppts.some((a: any) => a.appointment_id === s.appointment_id))
    .sort((a: any, b: any) => String(b.study_date).localeCompare(String(a.study_date))),
  [db, myAppts])
  const myReports = useMemo(() => db.reports
    .filter((r: any) => myStudies.some((s: any) => s.study_id === r.study_id))
    .sort((a: any, b: any) => String(b.report_date).localeCompare(String(a.report_date))),
  [db, myStudies])

  if (!patient) {
    return (
      <Card title="Patient profile not found">
        <p className="mb-4 text-sm text-slate-500">This dashboard is for patient accounts. Sign in as a patient to book and follow your studies.</p>
        <button type="button" className={btnCls} onClick={() => ctx.go('login')}>Sign in</button>
      </Card>
    )
  }

  const exam = db.exam_catalog.find((x: any) => x.exam_id === examId)
  const upcoming = myAppts.filter((a: any) => a.status === 'booked' && a.appt_date >= today())
    .sort((a: any, b: any) => (a.appt_date + a.appt_time).localeCompare(b.appt_date + b.appt_time))
  const completed = myAppts.filter((a: any) => a.status === 'completed')
  const finalReports = myReports.filter((r: any) => r.status === 'final')
  const apptOf = (study: any) => db.appointments.find((a: any) => a.appointment_id === study.appointment_id)
  const examOfAppt = (a: any) => db.exam_catalog.find((x: any) => x.exam_id === a?.exam_id)

  const pickExam = (id: number) => { setExamId(id); setTime('') }

  const confirmBooking = async () => {
    if (!reason.trim()) { setBookError('A reason for the exam is required.'); return }
    setBooking(true)
    const { data, error } = await supabase!.rpc('book_appointment_auto', {
      p_exam_id: examId, p_date: date, p_time: time, p_reason: reason.trim(),
    })
    setBooking(false)
    if (error) { setBookError(error.message); return }
    setBookError(''); setTime(''); setReason('')
    await ctx.reload?.()
    ctx.flash(`Booked: ${exam?.exam_name} on ${fmtDate(date)} at ${String(data.appt_time).slice(0,5)} with ${nameOf(db, 'doctors', 'doctor_id', data.doctor_id)} — ${money(exam?.price)}.`)
    setTab('appointments')
  }

  const cancel = (a: any) => {
    // Hold-to-confirm button is the confirmation; slot frees immediately.
    const r = ctx.update((d: any) => cancelAppointment(d, a.appointment_id))
    if (!r?.ok) { ctx.flash(r?.error || 'Could not cancel.', 'error'); return }
    ctx.flash('Appointment cancelled — the doctor and machine slot is free again.')
  }

  const openReschedule = (a: any) => {
    setResched(a)
    setRDate(a.appt_date); setRTime(a.appt_time); setRError('')
  }
  const confirmReschedule = async () => {
    const { error } = await supabase!.rpc('reschedule_appointment_auto', {
      p_appointment_id: resched.appointment_id, p_date: rDate, p_time: rTime,
    })
    if (error) { setRError(error.message); return }
    setResched(null); await ctx.reload?.()
    ctx.flash(`Rescheduled to ${fmtDate(rDate)} at ${rTime}. Radiologist and machine re-assigned automatically.`)
  }
  const reschedExam = resched ? examOfAppt(resched) : null

  // ---- Derived notifications (no extra table: computed from live rows) ----
  const notifications: { tone: string; text: string; go?: Tab }[] = [
    ...upcoming.slice(0, 3).map((a: any) => ({
      tone: 'sky', go: 'appointments' as Tab,
      text: `Upcoming: ${examOfAppt(a)?.exam_name} with ${nameOf(db, 'doctors', 'doctor_id', a.doctor_id)} on ${fmtDate(a.appt_date)} at ${a.appt_time}.`,
    })),
    ...finalReports.slice(0, 3).map((r: any) => {
      const s = db.studies.find((x: any) => x.study_id === r.study_id)
      return {
        tone: 'green', go: 'reports' as Tab,
        text: `Report ready: ${examOfAppt(apptOf(s))?.exam_name || 'Study'} — signed by ${nameOf(db, 'doctors', 'doctor_id', r.doctor_id)} on ${fmtDate(r.report_date)}.`,
      }
    }),
    ...myStudies.filter((s: any) => reportOfStudy(db, s.study_id)?.status !== 'final').map((s: any) => ({
      tone: 'amber', go: 'studies' as Tab,
      text: `Study performed (${examOfAppt(apptOf(s))?.exam_name || s.body_part}, ${fmtDate(s.study_date)}) — waiting for the doctor report.`,
    })),
  ]

  const notifItems: NotifItem[] = [
    ...myAppts.filter((a: any) => a.status !== 'completed').slice(0, 8).map((a: any) => ({
      id: `appt-${a.appointment_id}-${a.status}`, view: 'appointments',
      title: a.status === 'cancelled' ? 'Appointment cancelled' : 'Upcoming appointment',
      text: `${examOfAppt(a)?.exam_name || 'Scan'} with ${nameOf(db, 'doctors', 'doctor_id', a.doctor_id)} on ${fmtDate(a.appt_date)} at ${a.appt_time}.`,
      time: a.appt_date, status: a.status,
    })),
    ...myReports.slice(0, 8).map((r: any) => ({
      id: `report-${r.report_id}-${r.status}`, view: 'reports',
      title: r.status === 'final' ? 'Report ready' : 'Report being prepared',
      text: `${examOfAppt(apptOf(db.studies.find((x: any) => x.study_id === r.study_id)))?.exam_name || 'Study'} — ${nameOf(db, 'doctors', 'doctor_id', r.doctor_id)}.`,
      time: r.report_date, status: r.status,
    })),
    ...myStudies.slice(0, 8).map((s: any) => ({
      id: `study-${s.study_id}-${s.status}`, view: 'studies',
      title: 'Study performed',
      text: `${examOfAppt(apptOf(s))?.exam_name || s.body_part} on ${fmtDate(s.study_date)}.`,
      time: s.study_date, status: s.status,
    })),
  ].sort((x, y) => String(y.time).localeCompare(String(x.time))).slice(0, 20)

  const print = (report: any) => {
    setPrintReport(report)
    setTimeout(() => window.print(), 80) // let the print-only area render first
  }

  return (
    <>
      <div className="space-y-6 print:hidden">
        <WelcomeBanner title={`Hello, ${patient.full_name}`}
          text="Book scans, follow your studies and read your signed reports."
          action={<>
            <NotificationBell items={notifItems} tables={['appointments', 'studies', 'reports']}
              channelKey={`patient-${patient.patient_id}`} reload={ctx.reload}
              onNavigate={(v) => setTab(v as Tab)} />
            <button className="inline-flex min-h-[44px] items-center justify-center gap-2 btn-on-gradient rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift active:scale-[.97]" onClick={() => ctx.go('chat')}>Assistant chat</button>
            <button type="button" className="inline-flex min-h-[44px] items-center justify-center gap-2 btn-on-gradient rounded-full px-5 py-2.5 text-sm font-bold transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift active:scale-[.97]" onClick={() => setTab('book')}>Book a scan</button>
          </>} />

        <div className="grid items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
          <DashNav label="Patient sections" active={tab} onSelect={(k) => setTab(k as Tab)}
            items={TABS.map(([key, label]) => ({ key, label }))}
            extra={<>
              <button type="button" className="flex min-h-[44px] items-center rounded-2xl px-4 py-2.5 text-left text-sm font-medium text-slate-600 transition-all duration-300 hover:translate-x-0.5 hover:bg-[#eff6ff] hover:text-[#1d4ed8] lg:w-full" onClick={() => ctx.go('chat')}>Assistant chat</button>
              <button type="button" className="flex min-h-[44px] items-center rounded-2xl px-4 py-2.5 text-left text-sm font-medium text-slate-600 transition-all duration-300 hover:translate-x-0.5 hover:bg-[#eff6ff] hover:text-[#1d4ed8] lg:w-full" onClick={() => ctx.go('profile')}>My profile</button>
            </>} />
          <ViewShell viewKey={tab}>

        {/* ============================ OVERVIEW ============================ */}
        {tab === 'overview' && (
          <div className="grid items-start gap-8 min-[1400px]:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0 space-y-8">
              <div className="stagger grid grid-cols-2 gap-4 sm:gap-6 xl:grid-cols-4">
                <StatCard label="Upcoming appointments" value={upcoming.length} />
                <StatCard label="Completed visits" value={completed.length} />
                <StatCard label="Studies performed" value={myStudies.length} />
                <StatCard label="Reports ready" value={finalReports.length} sub="final, doctor-signed" />
              </div>
              <div className="stagger grid gap-8 lg:grid-cols-2">
                <CirclesViz title="Your care at a glance" subtitle="Visits, studies and signed reports"
                  items={[
                    { label: 'Completed visits', value: completed.length },
                    { label: 'Studies performed', value: myStudies.length },
                    { label: 'Reports ready', value: finalReports.length, sub: 'doctor-signed' },
                  ]} />
                <HealthCard title="Your care journey"
                  pct={myStudies.length ? (finalReports.length / myStudies.length) * 100 : 0}
                  label={`${finalReports.length} of ${myStudies.length} studies have a signed report`}
                  series={[completed.length, myStudies.length, finalReports.length]}
                  onClick={() => setTab('reports')} />
              </div>
              <div className="stagger grid gap-6 sm:grid-cols-2">
                <ShortcutTile title="Book Appointment" summary="Pick an exam, date and free slot" onClick={() => setTab('book')} />
                <ShortcutTile title="My Appointments" summary={`${upcoming.length} upcoming · ${completed.length} completed`} count={upcoming.length} onClick={() => setTab('appointments')} />
                <ShortcutTile title="My Studies" summary={`${myStudies.length} studies with images and AI assist`} onClick={() => setTab('studies')} />
                <ShortcutTile title="My Reports" summary={`Ready reports: ${finalReports.length} final, doctor-signed`} count={finalReports.length} onClick={() => setTab('reports')} />
                <ShortcutTile title="Assistant chat" summary="Ask about exams, preparation and results" onClick={() => ctx.go('chat')} />
                <ShortcutTile title="My profile" summary="Your details and account information" onClick={() => ctx.go('profile')} />
              </div>
            </div>
            <div className="stagger space-y-8">
              <ActivityRail title="Notifications" subtitle="Live from your appointments, studies and reports"
                emptyText="Book your first scan and updates will appear here."
                actionLabel="Book a scan" onAction={() => setTab('book')}
                items={notifications.slice(0, 6).map((n, i) => ({
                  id: `n-${i}`, title: n.tone === 'green' ? 'Report ready' : n.tone === 'amber' ? 'Waiting for report' : 'Upcoming visit',
                  sub: n.text, status: n.tone === 'green' ? 'final' : n.tone === 'amber' ? 'performed' : 'booked',
                  onClick: () => n.go && setTab(n.go),
                }))} />
              <UpcomingList title="Next appointment" subtitle="Your soonest booked visits"
                emptyText="Book your next scan when you are ready."
                actionLabel="View all" onAction={() => setTab('appointments')}
                items={upcoming.slice(0, 4).map((a: any) => ({
                  id: `u-${a.appointment_id}`,
                  dateLabel: fmtDate(a.appt_date).replace(/^\w+, /, ''),
                  title: examOfAppt(a)?.exam_name || 'Scan',
                  sub: `${a.appt_time} · ${nameOf(db, 'doctors', 'doctor_id', a.doctor_id)} · Preparation: ${examOfAppt(a)?.preparation || 'No special preparation.'}`,
                  status: a.status, onClick: () => setTab('appointments'),
                }))} />
              <QuickAction title="Your radiologists" summary="The department team reporting your studies"
                people={db.doctors.map((d: any) => d.full_name)}
                buttonLabel="Book a scan" onClick={() => setTab('book')} />
            </div>
          </div>
        )}

        {/* ============================= BOOK =============================== */}
        {tab === 'book' && (
          <Card title="Book an appointment"
            subtitle="Pick the exam, date, time and reason — the system assigns a free radiologist and machine automatically.">
            <div className="space-y-5">
              <Err msg={bookError} />
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Exam">
                  <select className={inputCls} value={examId} onChange={(e) => pickExam(Number(e.target.value))}>
                    {db.exam_catalog.map((x: any) => (
                      <option key={x.exam_id} value={x.exam_id}>
                        {x.exam_name} — {money(x.price)} · ≈{x.duration_min} min
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Date">
                  <input className={inputCls} type="date" min={today()} value={date}
                    onChange={(e) => { setDate(e.target.value); setTime('') }} />
                </Field>
              </div>

              {exam && (
                <p className="rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900">
                  <strong>{exam.exam_name}</strong> — {exam.description}<br />
                  <span className="font-semibold">Preparation:</span> {exam.preparation}
                </p>
              )}

              <Field label="Available time slots" hint="Only times where both a radiologist and a machine are free."><AutoSlotPicker examId={examId} date={date} value={time} onPick={setTime} /></Field>

              <Field label="Reason for the exam (required)">
                <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Persistent headache" />
              </Field>

              {/* Price summary + confirm */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-[1.5rem] border border-teal-100 bg-teal-50 px-5 py-4 text-[#0f2a5c]">
                <div className="text-sm">
                  <div className="text-slate-500">
                    {exam?.exam_name} · radiologist + machine assigned automatically
                    {date && time ? ` · ${fmtDate(date)} at ${time}` : ' · pick a date and slot'}
                  </div>
                  <div className="text-xl font-extrabold">{exam ? money(exam.price) : '—'}
                    <span className="ml-2 text-sm font-medium text-slate-500">payable at reception</span></div>
                </div>
                <ProgressButton pending={booking} pendingLabel="Booking…" className={btnCls}
                  disabled={!date || !time || !reason.trim()} onClick={confirmBooking}>
                  Confirm booking
                </ProgressButton>
              </div>
            </div>
          </Card>
        )}

        {/* ========================= APPOINTMENTS =========================== */}
        {tab === 'appointments' && (
          <Card title="My appointments"
            action={
              <select className={`${inputCls} w-auto`} value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
                <option value="all">All statuses</option>
                <option value="booked">Booked</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            }>
            <ApptTable db={db}
              appts={myAppts.filter((a: any) => statusFilter === 'all' || a.status === statusFilter)}
              actions={(a: any) => a.status === 'booked' ? (
                <>
                  <button type="button" className={btnRowGhost} onClick={() => openReschedule(a)}>Reschedule</button>
                  <HoldToConfirm label="Hold to cancel" holdLabel="Cancelling…" className={btnRowDanger} onConfirm={() => cancel(a)} title={`Press and hold to cancel your ${examOfAppt(a)?.exam_name || 'appointment'} — the slot will be freed`} />
                </>
              ) : <span className="text-xs text-slate-400">—</span>} />
          </Card>
        )}

        {/* ============================ STUDIES ============================= */}
        {tab === 'studies' && (
          myStudies.length === 0
            ? <Empty title="No studies yet" text="After the technician performs your scan, the study, its images and the AI-assist record appear here."
                action={<button type="button" className={btnCls} onClick={() => setTab('book')}>Book a scan</button>} />
            : (
              <div className="grid gap-6 lg:grid-cols-2">
                <Capped>{myStudies.map((s: any) => {
                  const a = apptOf(s); const x = examOfAppt(a)
                  const ai = aiOfStudy(db, s.study_id)
                  const report = reportOfStudy(db, s.study_id)
                  const images = imagesOfStudy(db, s.study_id)
                  return (
                    <Card key={s.study_id}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="font-bold text-[#0f2a5c]">{x?.exam_name || `${s.body_part} study`}</h3>
                        <StatusBadge status={s.status} />
                      </div>
                      <p className="mt-1 text-sm text-slate-500">
                        {fmtDate(s.study_date)} · {s.body_part}
                      </p>

                      {/* Image gallery: uploaded data URLs render, seeded files show as chips */}
                      {images.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {images.map((img: any) => (isDisplayableImage(img) && (img.signed_url || img.data_url)) ? (
                            <img key={img.image_id} src={img.data_url || img.signed_url} alt={img.file_path}
                              className="h-24 w-24 rounded-xl border border-slate-200 object-cover" />
                          ) : (
                            <span key={img.image_id} title={img.file_path}
                              className="badge badge-slate inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium">
                              <Badge tone="navy">{img.file_format}</Badge>{img.file_path}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* AI-assist record (assist only — not a diagnosis) */}
                      {ai && (
                        <div className="mt-3 rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#0f2a5c]">AI assist{report?.status === 'final' ? ` — ${ai.classification}` : ' — with your doctor for review'}</span>
                            <Badge tone="teal">doctor review</Badge>
                          </div>
                          <p className="mt-1 text-sm text-slate-600">An AI-assist record was created for the reporting doctor. The detailed findings are reviewed by your doctor first — your signed report is the medical result.</p>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            {ai.confidence != null && Number.isFinite(Number(ai.confidence)) && (
                              <>
                                <span className="font-semibold">Confidence {Math.round(Number(ai.confidence) * 100)}%</span>
                                <div className="h-2 min-w-[80px] flex-1 rounded-full bg-slate-200">
                                  <div className="bar-glow glow-sky h-full rounded-full bg-teal-500" style={{ width: `${Math.round(Number(ai.confidence) * 100)}%` }} />
                                </div>
                              </>
                            )}
                            <span>{ai.model_name}</span>
                          </div>
                          <p className="mt-1.5 text-xs italic text-slate-400">
                            Assist only — this helps the doctor prioritise review and is not a diagnosis.
                          </p>
                        </div>
                      )}

                      <p className="mt-3 text-sm">
                        Report:{' '}
                        {report?.status === 'final'
                          ? <><Badge tone="green">final — ready</Badge>{' '}
                              <button type="button" className="font-bold text-teal-700 hover:underline"
                                onClick={() => setTab('reports')}>Read it</button></>
                          : <Badge tone="amber">being prepared by the doctor</Badge>}
                      </p>
                    </Card>
                  )
                })}</Capped>
              </div>
            )
        )}

        {/* ============================ REPORTS ============================= */}
        {tab === 'reports' && (
          myReports.length === 0
            ? <Empty title="No reports yet" text="Final doctor reports will appear here after your study is reported." />
            : (
              <div className="space-y-6">
                <Capped>{myReports.map((r: any) => {
                  const s = db.studies.find((x: any) => x.study_id === r.study_id)
                  const x = examOfAppt(apptOf(s))
                  if (r.status !== 'final') {
                    // Drafts: status only — findings are not released to patients.
                    return (
                      <Card key={r.report_id}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-bold text-[#0f2a5c]">{x?.exam_name || 'Study report'}</h3>
                          <Badge tone="amber">being prepared</Badge>
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                          {nameOf(db, 'doctors', 'doctor_id', r.doctor_id)} is still writing this report.
                          You will see the findings here once it is signed as final.
                        </p>
                      </Card>
                    )
                  }
                  return (
                    <Card key={r.report_id}
                      action={<button type="button" className={btnRowGhost} onClick={() => print(r)}>Print report</button>}>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-[#0f2a5c]">{x?.exam_name || 'Radiology report'}</h3>
                        <Badge tone="green">final</Badge>
                      </div>
                      <p className="mt-1 text-sm text-slate-500">
                        {nameOf(db, 'doctors', 'doctor_id', r.doctor_id)} · {fmtDate(r.report_date)}
                        {s && <> · Study {fmtDate(s.study_date)} · {s.body_part}</>}
                      </p>
                      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-700">
                        <p><span className="font-bold text-[#0f2a5c]">Findings:</span> {r.findings}</p>
                        <p className="rounded-xl bg-teal-50 px-3.5 py-2.5">
                          <span className="font-bold text-[#0f2a5c]">Impression:</span> {r.impression}
                        </p>
                      </div>
                    </Card>
                  )
                })}</Capped>
              </div>
            )
        )}

        {/* ======================== RESCHEDULE MODAL ======================== */}
        {resched && (
          <Modal title={`Reschedule — ${reschedExam?.exam_name || 'appointment'}`} onClose={() => setResched(null)}>
            <div className="space-y-4">
              <Err msg={rError} />
              <p className="text-sm text-slate-500">
                Currently {fmtDate(resched.appt_date)} at {resched.appt_time} with{' '}
                {nameOf(db, 'doctors', 'doctor_id', resched.doctor_id)}. All booking rules are re-checked.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New date">
                  <input className={inputCls} type="date" min={today()} value={rDate}
                    onChange={(e) => { setRDate(e.target.value); setRTime('') }} />
                </Field>
              </div>
              <Field label="Available time slots"><AutoSlotPicker examId={reschedExam?.exam_id} date={rDate} value={rTime} onPick={setRTime} excludeAppointmentId={resched.appointment_id} /></Field>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={btnGhost} onClick={() => setResched(null)}>Keep current booking</button>
                <button type="button" className={btnCls} disabled={!rDate || !rTime} onClick={confirmReschedule}>
                  Confirm reschedule
                </button>
              </div>
            </div>
          </Modal>
        )}
        </ViewShell>
      </div>
      </div>

      {/* Print-only report sheet (the dashboard above is print:hidden) */}
      {printReport && (
        <div className="hidden p-8 text-slate-900 print:block">
          <h1 className="text-2xl font-extrabold">Radiology Department — Report</h1>
          <p className="mt-1 text-sm">
            Patient: {patient.full_name} · Doctor: {nameOf(db, 'doctors', 'doctor_id', printReport.doctor_id)} ·
            Date: {fmtDate(printReport.report_date)} · Status: {printReport.status}
          </p>
          <hr className="my-4" />
          <p className="mt-3"><strong>Findings:</strong> {printReport.findings}</p>
          <p className="mt-3"><strong>Impression:</strong> {printReport.impression}</p>
          <p className="mt-8 text-sm italic">
            AI-assist records support prioritisation only; this signed doctor report is the official result.
          </p>
        </div>
      )}
    </>
  )
}
