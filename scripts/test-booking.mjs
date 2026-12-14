// End-to-end rule checks for the Radiology HIS demo database.
// Run: npm test
//
// These checks exercise the exact data-layer functions the screens call
// (src/lib/core.js), so a green run proves the booking, study/report,
// profile, admin-CRUD, maintenance and chatbot rules without a browser.
// Mutating groups each start from a fresh seed() copy so they cannot
// interfere with one another; seed dates are generated relative to today,
// so the suite stays valid on any day it is run.
import {
  seed, bookAppointment, createStudy, createReport, dayOfWeek, TABLES,
  availableSlots, cancelAppointment, rescheduleAppointment,
  registerPatient, updateProfile,
  saveExam, deleteExam, saveEquipment, deleteEquipment,
  setUserActive, deleteUser, addContactMessage, setContactStatus,
  sendChatMessage, assistantReply, addStudyImages, today,
  addMaintenance, setMaintenanceStatus, updateReport,
  addSchedule, removeSchedule, computeStats, pendingStudies, aiOfStudy,
  AI_PRIORITIES,
  createStaff,
  validateBooking,
  usageCount,
  bookAppointmentAuto, rescheduleAppointmentAuto, availableAutoSlots,
  changeAppointmentMachine, autoAssign,
} from '../src/lib/core.js'

let pass = 0, fail = 0
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`)
  cond ? pass++ : fail++
}
const group = (title) => console.log(`\n--- ${title} ---`)

// ============================================================================
// Original booking / study / report checks (15)
// ============================================================================
group('Booking, study and report rules (original checks)')

const db = seed()
check('16 entity tables seeded', TABLES.length === 16 && TABLES.every(t => Array.isArray(db[t]) && db[t].length > 0))

// Find Dr. Sara's next working day (Mon/Wed 09:00-13:00), seeded appt #1 is 09:00 on it.
const saraDay = db.appointments[0].appt_date
check('seed date is a Dr. Sara working day', [1, 3].includes(dayOfWeek(saraDay)), saraDay)

// 1. Valid booking inside doctor hours succeeds and shows the catalog price.
let r = bookAppointment(db, { patient_id: 3, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: saraDay, appt_time: '11:00', reason: 'test' })
check('valid booking inside doctor hours succeeds', r.ok === true)
check('exam price shown from catalog', r.price === 1800, `price=${r.price}`)

// 2. Overlapping doctor booking rejected (Dr. Sara already 09:00 that day).
r = bookAppointment(db, { patient_id: 2, doctor_id: 1, equipment_id: 3, exam_id: 5, appt_date: saraDay, appt_time: '09:00', reason: 'test' })
check('overlapping doctor booking rejected', r.ok === false, r.error)

// 3. Overlapping equipment booking rejected (CT Scanner 1 taken 09:00; different doctor).
//    Dr. Omar works Tue/Thu, so use his seeded day: appt #3 X-Ray Room 1 10:00.
const omarDay = db.appointments[2].appt_date
r = bookAppointment(db, { patient_id: 1, doctor_id: 2, equipment_id: 3, exam_id: 5, appt_date: omarDay, appt_time: '10:00', reason: 'test' })
check('same-slot booking rejected (doctor or equipment)', r.ok === false, r.error)

// Pure equipment clash: give Dr. Sara a temporary schedule row on Dr. Omar's
// weekday so she is a free doctor while CT Scanner 1 is taken at 11:00.
db.doctor_schedules.push({ schedule_id: 99, doctor_id: 1, day_of_week: dayOfWeek(omarDay), start_time: '09:00', end_time: '13:00' })
r = bookAppointment(db, { patient_id: 2, doctor_id: 2, equipment_id: 1, exam_id: 1, appt_date: omarDay, appt_time: '11:00', reason: 'test' })
check('setup booking for equipment clash succeeds', r.ok === true, r.error ?? '')
r = bookAppointment(db, { patient_id: 3, doctor_id: 1, equipment_id: 1, exam_id: 2, appt_date: omarDay, appt_time: '11:00', reason: 'test' })
check('overlapping equipment booking rejected (doctor free)', r.ok === false && /already booked/.test(r.error), r.error)

// 4. Booking outside doctor hours rejected (Sara ends 13:00; try 15:00).
r = bookAppointment(db, { patient_id: 1, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: saraDay, appt_time: '15:00', reason: 'test' })
check('booking outside doctor hours rejected', r.ok === false && /outside working hours/.test(r.error), r.error)

// 5. Booking on a non-working day rejected (Sara does not work Fridays).
// Format the LOCAL calendar date (like core.js fmtLocal), not
// toISOString() (UTC): between 00:00-02:00 in Cairo (UTC+2) the UTC date
// is still the previous day, so the "Friday" string came out as Thursday
// — a day Sara had just been given a temporary schedule for above — and
// the booking wrongly succeeded.
const fmtLocalDate = (t) =>
  `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
let friday = new Date(); friday.setDate(friday.getDate() + ((5 - friday.getDay() + 7) % 7 || 7))
const fridayStr = fmtLocalDate(friday)
check('non-working-day fixture really is a Friday', dayOfWeek(fridayStr) === 5, fridayStr)
r = bookAppointment(db, { patient_id: 1, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: fridayStr, appt_time: '10:00', reason: 'test' })
check('booking on non-working day rejected', r.ok === false, r.error)

// 6. Maintenance equipment cannot be booked (Ultrasound 1).
r = bookAppointment(db, { patient_id: 1, doctor_id: 2, equipment_id: 4, exam_id: 6, appt_date: omarDay, appt_time: '12:00', reason: 'test' })
check('maintenance equipment booking rejected', r.ok === false && /maintenance/.test(r.error), r.error)

// 7. Technician study flow + 1:1 study per appointment.
r = createStudy(db, { appointment_id: 1, equipment_id: 1, technician_id: 1, body_part: 'Head', study_date: saraDay })
check('technician creates study', r.ok === true)
const studyId = r.study.study_id
r = createStudy(db, { appointment_id: 1, equipment_id: 1, technician_id: 1, body_part: 'Head', study_date: saraDay })
check('second study for same appointment rejected (1:1)', r.ok === false, r.error)

// 8. Doctor report flow + 1:1 report per study.
r = createReport(db, { study_id: studyId, doctor_id: 1, findings: 'Normal.', impression: 'No acute finding.', report_date: saraDay })
check('doctor creates report', r.ok === true)
r = createReport(db, { study_id: studyId, doctor_id: 1, findings: 'Again.', impression: 'Again.', report_date: saraDay })
check('second report for same study rejected (1:1)', r.ok === false, r.error)

// ============================================================================
// Available slots, cancel, reschedule
// ============================================================================
group('Available slots, cancel and reschedule')
{
  const d = seed()
  const day = d.appointments[0].appt_date // Dr. Sara Mon/Wed 09:00-13:00, appt #1 at 09:00, #2 at 10:00
  const slots = availableSlots(d, 1, day, 1)
  check('availableSlots returns 30-min slots inside working hours',
    slots.length === 8 && slots[0].time === '09:00' && slots[slots.length - 1].time === '12:30',
    slots.map(s => s.time).join(' '))
  const nine = slots.find(s => s.time === '09:00')
  check('booked slot is unavailable (doctor busy)', nine.available === false && nine.doctorBusy === true)
  const eleven = slots.find(s => s.time === '11:00')
  check('free slot is available', eleven.available === true && eleven.doctorBusy === false && eleven.machineBusy === false)
  check('availableSlots on a non-working day is empty', availableSlots(d, 1, fridayStr, 1).length === 0)
  check('availableSlots with no date is empty', availableSlots(d, 1, '', 1).length === 0)
}
{
  const d = seed()
  const day = d.appointments[0].appt_date
  r = cancelAppointment(d, 1)
  check('cancel a booked appointment succeeds', r.ok === true && r.appointment.status === 'cancelled')
  r = bookAppointment(d, { patient_id: 3, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: day, appt_time: '09:00', reason: 'rebook after cancel' })
  check('cancel frees the slot: rebooking the same doctor+machine+time succeeds', r.ok === true, r.error ?? '')
  r = cancelAppointment(d, 4) // seeded completed appointment
  check('cancelling a completed appointment is rejected', r.ok === false, r.error)
}
{
  const d = seed()
  const day = d.appointments[0].appt_date
  r = rescheduleAppointment(d, 1, { appt_date: day, appt_time: '11:00' })
  check('reschedule to a free slot succeeds', r.ok === true && r.appointment.appt_time === '11:00', r.error ?? '')
  r = rescheduleAppointment(d, 2, { appt_date: day, appt_time: '11:00' }) // appt #1 now holds 11:00
  check('reschedule into a clash is rejected', r.ok === false && /Double booking/.test(r.error), r.error)
  r = rescheduleAppointment(d, 1, { appt_date: day, appt_time: '15:00' }) // Sara ends 13:00
  check('reschedule outside working hours is rejected', r.ok === false && /outside working hours/.test(r.error), r.error)
  check('failed reschedule leaves the appointment unchanged',
    d.appointments.find(a => a.appointment_id === 1).appt_time === '11:00')
}

// ============================================================================
// Registration, login, profile, password
// ============================================================================
group('Registration and profile (Auth is Supabase-side)')
{
  const d = seed()
  r = registerPatient(d, { full_name: 'Test Patient', username: 'test.patient', email: 'test@patient.demo', phone: '0100 000 0000', allergies: 'None known' })
  check('registerPatient creates a user + patient profile', r.ok === true && r.user.role === 'patient' && r.patient.user_id === r.user.user_id, r.error ?? '')
  r = registerPatient(d, { full_name: 'Copy Cat', username: 'hana', email: 'other@patient.demo' })
  check('duplicate username is rejected', r.ok === false && /already taken/.test(r.error), r.error)
  r = registerPatient(d, { full_name: 'Copy Cat', username: 'copy.cat', email: 'hana@patient.demo' })
  check('duplicate email is rejected', r.ok === false && /already registered/.test(r.error), r.error)

  check('no password is stored on user rows (Supabase Auth owns credentials)',
    d.users.every(u => !('password' in u)))
}
{
  const d = seed()
  r = updateProfile(d, 6, { phone: '0100 555 1234', allergies: 'Dust', emergency_contact: 'Sister — 0100 555 9999' })
  check('updateProfile edits the patient profile row',
    r.ok === true && r.profile.phone === '0100 555 1234' && r.profile.allergies === 'Dust', r.error ?? '')
}

// ============================================================================
// Admin CRUD: exams, equipment, users, contact inbox
// ============================================================================
group('Admin CRUD (exams, equipment, users, contact inbox)')
{
  const d = seed()
  r = saveExam(d, { exam_name: 'CT Sinus', modality_type: 'CT', body_part: 'Sinus', price: 1500, duration_min: 15, description: 'Paranasal sinuses.', preparation: 'No fasting needed.' })
  check('saveExam adds a new catalog exam', r.ok === true && r.exam.exam_id > 0, r.error ?? '')
  const newExamId = r.exam.exam_id
  r = saveExam(d, { exam_id: newExamId, exam_name: 'CT Sinus', modality_type: 'CT', body_part: 'Sinus', price: 1600, duration_min: 15 })
  check('saveExam edits an existing exam', r.ok === true && d.exam_catalog.find(x => x.exam_id === newExamId).price === 1600)
  r = deleteExam(d, 1) // CT Head is used by seeded appointments
  check('deleteExam is FK-blocked for an exam used by appointments', r.ok === false && /foreign key/.test(r.error), r.error)
  r = deleteExam(d, newExamId)
  check('deleteExam removes an unused exam', r.ok === true && !d.exam_catalog.some(x => x.exam_id === newExamId))
}
{
  const d = seed()
  r = saveEquipment(d, { name: 'X-Ray Room 2', modality_type: 'X-Ray', manufacturer: 'Philips', model: 'DigitalDiagnost', room_no: 'R-108', status: 'active', installed_year: 2024 })
  check('saveEquipment adds a new machine', r.ok === true && r.equipment.equipment_id > 0, r.error ?? '')
  const newEqId = r.equipment.equipment_id
  r = deleteEquipment(d, 1) // CT Scanner 1 is used by appointments/studies
  check('deleteEquipment is FK-blocked for a machine in use', r.ok === false && /foreign key/.test(r.error), r.error)
  r = deleteEquipment(d, newEqId)
  check('deleteEquipment removes an unused machine', r.ok === true && !d.equipment.some(x => x.equipment_id === newEqId))
}
{
  const d = seed()
  r = setUserActive(d, 7, false) // youssef
  check('setUserActive deactivates a user', r.ok === true && r.user.is_active === false)
  r = setUserActive(d, 7, true)
  check('setUserActive reactivates a user', r.ok === true && r.user.is_active === true)
  r = deleteUser(d, 1) // admin is a protected demo account
  check('deleteUser refuses a protected seeded account (admin)', r.ok === false && /Seeded accounts/.test(r.error), r.error)
  r = deleteUser(d, 6) // hana is also protected
  check('deleteUser refuses a protected demo patient (hana)', r.ok === false, r.error)
  const reg = registerPatient(d, { full_name: 'Disposable Patient', username: 'disposable', email: 'disposable@patient.demo' })
  r = deleteUser(d, reg.user.user_id)
  check('deleteUser removes a new patient with no appointments',
    r.ok === true && !d.users.some(u => u.user_id === reg.user.user_id) && !d.patients.some(p => p.user_id === reg.user.user_id))
}
{
  const d = seed()
  const before = d.contact_messages.length
  r = addContactMessage(d, { sender_name: 'Visitor V.', sender_email: 'visitor@example.com', subject: 'Opening hours', message: 'Are you open on Saturdays?' })
  check('addContactMessage stores an unread message',
    r.ok === true && r.message.status === 'unread' && d.contact_messages.length === before + 1, r.error ?? '')
  const msgId = r.message.message_id
  r = setContactStatus(d, msgId, 'read')
  check('setContactStatus marks a message read', r.ok === true && r.message.status === 'read')
  r = setContactStatus(d, msgId, 'resolved')
  check('setContactStatus marks a message resolved', r.ok === true && r.message.status === 'resolved')
}

// ============================================================================
// Chatbot: stored messages + live-data answers
// ============================================================================
group('Chatbot (stored history, live-data answers)')
{
  const d = seed()
  const hana = d.users.find(u => u.username === 'hana')
  const beforeMsgs = d.chat_messages.length
  r = sendChatMessage(d, hana, 'How much is MRI Brain?')
  check('sendChatMessage stores the user + assistant messages (2 rows)',
    r.ok === true && d.chat_messages.length === beforeMsgs + 2 &&
    d.chat_messages.at(-2).sender === 'user' && d.chat_messages.at(-1).sender === 'assistant')
  check('assistantReply quotes the live MRI Brain price (4,500 EGP)', /4,?500/.test(r.reply), r.reply)

  const reply = assistantReply('When does Dr. Sara work?', d, hana)
  check('assistantReply answers the doctor schedule from doctor_schedules',
    /Dr\. Sara Nabil/.test(reply) && /Monday/.test(reply) && /Wednesday/.test(reply), reply)

  const reportReply = assistantReply('Is my report ready?', d, hana)
  // Hana: study 1 has a final report, study 3 only a draft -> 1 ready, 1 waiting.
  check('assistantReply answers report readiness for hana from studies/reports',
    /1 final report/.test(reportReply) && /waiting/.test(reportReply), reportReply)
}

// ============================================================================
// Maintenance blocking
// ============================================================================
group('Maintenance blocking')
{
  const d = seed()
  const day = d.appointments[0].appt_date
  r = addMaintenance(d, { equipment_id: 1, maintenance_date: day, type: 'Corrective', description: 'Tube fault repair', cost: 9000, status: 'in_progress' })
  check('addMaintenance (in_progress) flips the machine to maintenance',
    r.ok === true && d.equipment.find(e => e.equipment_id === 1).status === 'maintenance', r.error ?? '')
  const maintId = r.maintenance.maintenance_id
  const blocked = bookAppointment(d, { patient_id: 3, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: day, appt_time: '11:00', reason: 'test' })
  check('in-progress maintenance blocks booking on that machine', blocked.ok === false && /maintenance/.test(blocked.error), blocked.error)
  r = setMaintenanceStatus(d, maintId, 'done')
  check('setMaintenanceStatus(done) reactivates the machine',
    r.ok === true && d.equipment.find(e => e.equipment_id === 1).status === 'active')
  const after = bookAppointment(d, { patient_id: 3, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: day, appt_time: '11:00', reason: 'test' })
  check('booking succeeds again after maintenance is done', after.ok === true, after.error ?? '')
}
{
  const d = seed()
  const day = d.appointments[0].appt_date            // Dr. Sara working day, this week
  const laterDay = d.appointments[9].appt_date       // another Dr. Sara day, next week (09:30 booked)
  r = addMaintenance(d, { equipment_id: 1, maintenance_date: day, type: 'Preventive', description: 'Scheduled calibration', cost: 5000, status: 'scheduled' })
  check('addMaintenance (scheduled) keeps the machine active',
    r.ok === true && d.equipment.find(e => e.equipment_id === 1).status === 'active', r.error ?? '')
  const blocked = bookAppointment(d, { patient_id: 3, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: day, appt_time: '11:00', reason: 'test' })
  check('scheduled maintenance blocks booking on that exact date',
    blocked.ok === false && /scheduled maintenance/.test(blocked.error), blocked.error)
  const otherDay = bookAppointment(d, { patient_id: 3, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: laterDay, appt_time: '11:00', reason: 'test' })
  check('scheduled maintenance does not block other dates', otherDay.ok === true, otherDay.error ?? '')
}

// ============================================================================
// Studies with uploads, report finalize, doctor schedules
// ============================================================================
group('Study uploads, report finalize, doctor schedules')
{
  const d = seed()
  const day = d.appointments[0].appt_date
  const beforeImages = d.images.length
  r = createStudy(d,
    { appointment_id: 1, equipment_id: 1, technician_id: 1, body_part: 'Head', study_date: day },
    [
      { file_path: 'upload/ct-head-1.png', file_format: 'PNG', data_url: 'data:image/png;base64,AAAA' },
      { file_path: 'upload/ct-head-2.png', file_format: 'PNG', data_url: 'data:image/png;base64,BBBB' },
    ])
  check('createStudy with uploads stores the images',
    r.ok === true && r.images.length === 2 && d.images.length === beforeImages + 2 &&
    r.images.every(i => i.study_id === r.study.study_id && i.data_url.startsWith('data:')), r.error ?? '')
  check('createStudy creates an AI-assist record with a valid priority',
    !!r.ai && AI_PRIORITIES.includes(r.ai.priority) && aiOfStudy(d, r.study.study_id) === r.ai,
    `priority=${r.ai?.priority}`)
  check('createStudy marks the appointment completed',
    d.appointments.find(a => a.appointment_id === 1).status === 'completed')
}
{
  const d = seed()
  // Seeded report 5 is a draft on study 3 (Dr. Laila, pelvic ultrasound).
  check('seed report 5 starts as a draft on study 3',
    d.reports.find(x => x.report_id === 5).status === 'draft' &&
    d.studies.find(s => s.study_id === 3).status === 'performed')
  r = updateReport(d, 5, { findings: 'Uterus and ovaries normal in size and appearance.', impression: 'Normal pelvic ultrasound.', status: 'final' })
  check('updateReport finalizes a draft report', r.ok === true && r.report.status === 'final', r.error ?? '')
  check('finalizing marks the study reported', d.studies.find(s => s.study_id === 3).status === 'reported')
}
{
  const d = seed()
  r = addSchedule(d, 1, 5, '09:00', '12:00') // Dr. Sara has no Friday row in the seed
  check('addSchedule adds a working day', r.ok === true && r.schedule.day_of_week === 5, r.error ?? '')
  const rowId = r.schedule.schedule_id
  r = addSchedule(d, 1, 5, '10:00', '12:00')
  check('addSchedule rejects a duplicate day for the same doctor', r.ok === false && /Already scheduled/.test(r.error), r.error)
  r = addSchedule(d, 1, 1, '10:00', '12:00') // Monday already seeded for Dr. Sara
  check('addSchedule rejects an already-seeded day', r.ok === false, r.error)
  r = removeSchedule(d, rowId)
  check('removeSchedule deletes the row', r.ok === true && !d.doctor_schedules.some(s => s.schedule_id === rowId))
}

// ============================================================================
// Statistics + doctor queue ordering
// ============================================================================
group('Admin statistics and doctor queue')
{
  const d = seed()
  const stats = computeStats(d)
  check('computeStats revenue is positive (from exam_catalog prices)', stats.revenue > 0, `revenue=${stats.revenue}`)
  check('computeStats reports all 16 table counts',
    stats.tableCounts.length === 16 && stats.tableCounts.every(t => TABLES.includes(t.table) && t.rows === d[t.table].length))
  const aiSum = Object.values(stats.aiPriority).reduce((s, n) => s + n, 0)
  check('computeStats AI priority counts sum to the ai_analyses rows',
    aiSum === d.ai_analyses.length, `sum=${aiSum} rows=${d.ai_analyses.length}`)

  const pending = pendingStudies(d)
  check('pendingStudies puts the critical study first (study 4, MRI Brain)',
    pending.length > 0 && pending[0].study_id === 4 && aiOfStudy(d, pending[0].study_id).priority === 'critical',
    pending.map(s => `${s.study_id}:${aiOfStudy(d, s.study_id)?.priority}`).join(' '))
  check('pendingStudies excludes studies with a final report',
    pending.every(s => { const rep = d.reports.find(x => x.study_id === s.study_id); return !rep || rep.status !== 'final' }))
}

// ============================================================================
// Review-pass hardening: assigned doctor, interval overlap, past bookings,
// seed integrity, staff creation, FK-safe deletes, modality mismatch
// ============================================================================
group('Assigned doctor, intervals, seed integrity')
{
  const d = seed()
  // Assigned doctor: study 4 belongs to Dr. Sara (appointment 9); Dr. Omar cannot report it.
  let r = createReport(d, { study_id: 4, doctor_id: 2, findings: 'x', impression: 'y', report_date: '2026-01-01', status: 'final' })
  check('non-assigned doctor cannot report a study', r.ok === false && /assigned doctor/.test(r.error), r.error)
  check('pendingStudies filtered to assigned doctor',
    pendingStudies(d, 1).every(s => d.appointments.find(a => a.appointment_id === s.appointment_id).doctor_id === 1) &&
    pendingStudies(d, 1).some(s => s.study_id === 4))
  r = updateReport(d, 5, { status: 'final' }, 1) // draft report 5 is Dr. Laila's
  check('non-assigned doctor cannot finalize another doctor draft', r.ok === false, r.error)

  // Interval overlap: Sara Mon/Wed, MRI Brain is 45 min. Book 11:00, then 11:30 must clash.
  const day = d.appointments[0].appt_date
  r = bookAppointment(d, { patient_id: 3, doctor_id: 1, equipment_id: 2, exam_id: 3, appt_date: day, appt_time: '11:00', reason: 'interval' })
  check('45-minute MRI booking succeeds', r.ok === true, r.error ?? '')
  r = bookAppointment(d, { patient_id: 1, doctor_id: 1, equipment_id: 5, exam_id: 1, appt_date: day, appt_time: '11:30', reason: 'overlap' })
  check('overlapping-duration booking rejected (not just exact time)', r.ok === false, r.error)
  r = bookAppointment(d, { patient_id: 1, doctor_id: 1, equipment_id: 2, exam_id: 3, appt_date: day, appt_time: '12:30', reason: 'too late' })
  check('exam finishing after working hours rejected', r.ok === false, r.error)
  r = bookAppointment(d, { patient_id: 1, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: '2020-01-06', appt_time: '10:00', reason: 'past' })
  check('past-date booking rejected', r.ok === false && /past/.test(r.error), r.error)
  r = bookAppointment(d, { patient_id: 1, doctor_id: 1, equipment_id: 2, exam_id: 1, appt_date: day, appt_time: '12:00', reason: 'modality' })
  check('modality mismatch booking rejected (CT exam on MRI machine)', r.ok === false && /needs a CT/.test(r.error), r.error)

  // Seed integrity: FKs, doctor hours, modality, one AI per study, report doctor = appointment doctor.
  const fkOk = d.appointments.every(a =>
    d.patients.some(x => x.patient_id === a.patient_id) && d.doctors.some(x => x.doctor_id === a.doctor_id) &&
    d.equipment.some(x => x.equipment_id === a.equipment_id) && d.exam_catalog.some(x => x.exam_id === a.exam_id))
  check('seed appointments all reference existing rows', fkOk)
  const hoursOk = d.appointments.filter(a => a.status !== 'cancelled').every(a => {
    const sch = d.doctor_schedules.find(x => x.doctor_id === a.doctor_id && x.day_of_week === dayOfWeek(a.appt_date))
    return sch && a.appt_time >= sch.start_time && a.appt_time < sch.end_time
  })
  check('seed appointments all inside doctor working hours (SQL-insertable)', hoursOk)
  check('seed has exactly one AI analysis per study',
    d.studies.every(s => d.ai_analyses.filter(a => a.study_id === s.study_id).length === 1))
  check('seed report doctor matches appointment doctor',
    d.reports.every(rep => {
      const st = d.studies.find(s => s.study_id === rep.study_id)
      return d.appointments.find(a => a.appointment_id === st.appointment_id).doctor_id === rep.doctor_id
    }))
  check('usageCount is derived from studies', usageCount(d, 3) === d.studies.filter(s => s.equipment_id === 3).length && usageCount(d, 3) === 2)

  // Admin creates staff; new doctor can sign in.
  r = createStaff(d, { role: 'doctor', full_name: 'Dr. Test', username: 'dr.test', email: 'test@radiology.demo', specialization: 'Neuroradiology' })
  check('admin creates doctor account with profile', r.ok === true && r.profile.doctor_id > 0, r.error ?? '')
  check('new staff row carries no password', !('password' in r.user))
  r = createStaff(d, { role: 'patient', full_name: 'X', username: 'x1', email: 'x1@x.demo' })
  check('createStaff rejects non-staff role', r.ok === false, r.error)

  // FK-safe deletes.
  r = deleteUser(d, d.users.find(u => u.username === 'tech.mina').user_id)
  check('seed technician with studies cannot be deleted', r.ok === false, r.error)
  r = deleteEquipment(d, 4) // Ultrasound 1 has maintenance history
  check('equipment with maintenance history cannot be deleted', r.ok === false, r.error)
}

// ============================================================================
// Review-pass guards: final-report lock, study guards, schedule orphans,
// maintenance validation, Meta-chat precomputed reply storage
// ============================================================================
group('Final-report lock and study/schedule guards')
{
  const d = seed()
  // Final report 1 cannot be edited or reopened.
  let r = updateReport(d, 1, { findings: 'Changed.', impression: 'Changed.', status: 'draft' }, 1)
  check('final report cannot be edited/reopened', r.ok === false && /locked/.test(r.error), r.error)
  // Images cannot be added after a final report (study 1).
  r = addStudyImages(d, 1, [{ file_path: 'upload/late.png', file_format: 'PNG', data_url: 'data:image/png;base64,AAAA' }])
  check('images locked after final report', r.ok === false && /locked/.test(r.error), r.error)
  // Completed appointment cannot be performed again as a new study.
  const completedNoStudy = { ...d.appointments[0], appointment_id: 999, status: 'completed', appt_date: '2020-01-06' }
  d.appointments.push(completedNoStudy)
  r = createStudy(d, { appointment_id: 999, equipment_id: 1, technician_id: 1, body_part: 'Head', study_date: today() })
  check('completed appointment cannot be performed', r.ok === false && /Only a booked/.test(r.error), r.error)
  // Removing a schedule day with upcoming bookings is blocked (Sara Mon/Wed).
  const saraRow = d.doctor_schedules.find(x => x.doctor_id === 1 && x.day_of_week === dayOfWeek(d.appointments[0].appt_date))
  r = removeSchedule(d, saraRow.schedule_id)
  check('schedule removal with upcoming bookings blocked', r.ok === false && /upcoming booking/.test(r.error), r.error)
  // Maintenance validation.
  r = addMaintenance(d, { equipment_id: 1, maintenance_date: today(), cost: -5, status: 'scheduled' })
  check('negative maintenance cost rejected', r.ok === false, r.error)
  r = addMaintenance(d, { equipment_id: 1, maintenance_date: today(), cost: 100, status: 'bogus' })
  check('invalid maintenance status rejected', r.ok === false, r.error)
  // Meta AI reply path: precomputed reply is stored verbatim.
  const hana = d.users.find(u => u.username === 'hana')
  const before = d.chat_messages.length
  r = sendChatMessage(d, hana, 'Hello?', 'Meta AI answer from live context.')
  check('precomputed Meta reply stored in chat_messages',
    r.ok === true && r.reply === 'Meta AI answer from live context.' && d.chat_messages.length === before + 2)
  // Reschedule slots exclude the appointment being moved.
  const day = d.appointments[0].appt_date
  const slots = availableSlots(d, 1, day, 1, 20, 1)
  check('availableSlots excludes rescheduled appointment itself',
    slots.find(x => x.time === '09:00')?.doctorBusy === false)
}

group('Ready-made demo accounts (Supabase Auth seeded separately)')
{
  const d = seed()
  const demo = [
    ['admin', 'admin@radiology.demo', 'admin'],
    ['dr.sara', 'sara@radiology.demo', 'doctor'],
    ['dr.omar', 'omar@radiology.demo', 'doctor'],
    ['dr.laila', 'laila@radiology.demo', 'doctor'],
    ['tech.karim', 'karim@radiology.demo', 'technician'],
    ['tech.nour', 'nour@radiology.demo', 'technician'],
    ['tech.mina', 'mina@radiology.demo', 'technician'],
    ['hana', 'hana@patient.demo', 'patient'],
    ['youssef', 'youssef@patient.demo', 'patient'],
    ['mariam', 'mariam@patient.demo', 'patient'],
    ['karim.patient', 'karim@patient.demo', 'patient'],
    ['salma', 'salma@patient.demo', 'patient'],
  ]
  for (const [username, email, role] of demo) {
    const u = d.users.find(x => x.username === username)
    check(`demo ${username} exists with email + role (${role}), no password`,
      u?.email === email && u?.role === role && u?.is_active === true && !('password' in u))
  }
  const tarek = d.users.find(x => x.username === 'tarek')
  check('deactivated tarek stays inactive', tarek?.is_active === false)
  // Busy-slot intervals from the RPC (no patient data) block slots + booking.
  const day = d.appointments[0].appt_date
  d.busy_appointments = [{ appointment_id: 'busy-1', doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: day, appt_time: '09:00', duration_min: 20, status: 'booked' }]
  const slots = availableSlots(d, 1, day, 1, 20, 1)
  check('busy_slots interval blocks the slot without patient data',
    slots.find(x => x.time === '09:00')?.doctorBusy === true)
}

group('Automatic assignment booking (migration 0004 mirror)')
{
  const d = seed()
  const day = d.appointments[0].appt_date
  let r = bookAppointmentAuto(d, { patient_id: 3, exam_id: 1, appt_date: day, appt_time: '11:00', reason: '' })
  check('auto booking requires a reason', r.ok === false, r.error)
  r = bookAppointmentAuto(d, { patient_id: 3, exam_id: 1, appt_date: '2020-01-06', appt_time: '11:00', reason: 'x' })
  check('auto booking rejects past date', r.ok === false, r.error)
  r = bookAppointmentAuto(d, { patient_id: 3, exam_id: 1, appt_date: day, appt_time: '11:00', reason: 'Headache' })
  check('auto booking assigns doctor + machine', r.ok === true && !!r.appointment.doctor_id && !!r.appointment.equipment_id,
    `doctor=${r.appointment?.doctor_id} machine=${r.appointment?.equipment_id}`)
  const slots = availableAutoSlots(d, 1, day)
  check('auto slots only where both free', Array.isArray(slots) && slots.every(t =>
    autoAssign(d, { exam_id: 1, appt_date: day, appt_time: t }).ok), slots.join(','))
  const appt = r.appointment
  const otherMachine = d.equipment.find(e => e.modality_type === 'CT' && e.status === 'active' && e.equipment_id !== appt.equipment_id)
  if (otherMachine) {
    const c = changeAppointmentMachine(d, appt.appointment_id, otherMachine.equipment_id)
    check('technician machine change to free compatible machine', c.ok === true, c.error)
  }
  const bad = changeAppointmentMachine(d, appt.appointment_id,
    d.equipment.find(e => e.modality_type === 'MRI').equipment_id)
  check('machine change rejects wrong modality', bad.ok === false, bad.error)
  const rs = rescheduleAppointmentAuto(d, appt.appointment_id, { appt_date: day, appt_time: '12:00' })
  check('auto reschedule reassigns', rs.ok === true, rs.error)
}

group('Equipment privacy + role homes + chat grants (A-C)')
{
  const fs = await import('node:fs')
  const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')
  const visitor = read('src/pages/Visitor.tsx')
  const app = read('src/App.tsx')
  const patient = read('src/pages/Patient.tsx')
  const doctor = read('src/pages/Doctor.tsx')
  const mig = read('supabase/migrations/0004_auto_assignment_booking.sql')
  const chat = read('api/chat.js')
  check('no public Equipment page/nav/section/counter',
    !visitor.includes('EquipmentPage') && !visitor.includes('Our machines') &&
    !visitor.includes('Machines available') && !app.includes("'equipment'"))
  check('no machine names on patient/doctor screens',
    !patient.includes("nameOf(db, 'equipment'") &&
    !doctor.includes("nameOf(db, 'equipment'"))
  check('role homes wired in App (patient/doctor/tech/admin)',
    app.includes('<PatientDash ctx={ctx} home />') &&
    app.includes('<DoctorDash ctx={ctx} home />') &&
    app.includes('<TechDash ctx={ctx} home />') &&
    app.includes('<AdminDash ctx={ctx} home />') &&
    app.includes("view === 'home' && !user"))
  check('patient home: next appointment + preparation + book + ready reports',
    patient.includes('Next appointment') && patient.includes('Preparation:') &&
    patient.includes('Book a scan') && patient.includes('Ready reports'))
  check('migration revokes anon equipment + drops public_equipment',
    mig.includes('revoke all on public.equipment from anon') &&
    mig.includes('drop function if exists public.public_equipment()') &&
    !mig.includes('grant execute on function public.public_equipment'))
  check('migration grants service_role tables (chat 42501 fix)',
    mig.includes('grant select, insert, update, delete on all tables in schema public to service_role'))
  check('chat context has no equipment, staff-only refusal present',
    !chat.includes('equipment, and how reports') &&
    chat.includes('Machine and maintenance details are staff-only'))
  check('image deploy safeguard script exists',
    fs.existsSync(new URL('../scripts/check-images.mjs', import.meta.url)))
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
