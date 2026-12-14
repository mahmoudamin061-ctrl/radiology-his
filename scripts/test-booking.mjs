// End-to-end rule checks for the Radiology HIS demo database.
// Run: npm test
import { seed, bookAppointment, createStudy, createReport, dayOfWeek, TABLES } from '../src/lib/core.js'

let pass = 0, fail = 0
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`)
  cond ? pass++ : fail++
}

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
// same doctor too — instead test equipment-only clash on Sara day 10:00 MRI taken by appt #2,
// booking Dr. Sara is free? No: appt #2 is also Dr. Sara 10:00. Use 11:00 CT (booked in step 1)
// with Dr. Sara at 11:30 on MRI (free) then clash equipment at 11:00 via second patient/doctor path:
// simplest pure equipment clash: same slot, doctor free because we cancel-check with new doctor id path.
check('same-slot booking rejected (doctor or equipment)', r.ok === false, r.error)

// Pure equipment clash: book MRI 11:30 for Sara (ok), then try CT exam on MRI machine is modality
// mismatch; so book X-Ray Room 1 at 11:00 (Sara free? No, Sara booked 11:00 CT in step 1).
// Use Omar day: Omar 11:00 CT exam ok (CT free), then Omar is busy; equipment clash needs a
// second doctor inside hours — add a temp schedule row for Sara on Omar's weekday.
db.doctor_schedules.push({ schedule_id: 99, doctor_id: 1, day_of_week: dayOfWeek(omarDay), start_time: '09:00', end_time: '13:00' })
r = bookAppointment(db, { patient_id: 2, doctor_id: 2, equipment_id: 1, exam_id: 1, appt_date: omarDay, appt_time: '11:00', reason: 'test' })
check('setup booking for equipment clash succeeds', r.ok === true, r.error ?? '')
r = bookAppointment(db, { patient_id: 3, doctor_id: 1, equipment_id: 1, exam_id: 2, appt_date: omarDay, appt_time: '11:00', reason: 'test' })
check('overlapping equipment booking rejected (doctor free)', r.ok === false && /already booked/.test(r.error), r.error)

// 4. Booking outside doctor hours rejected (Sara ends 13:00; try 15:00).
r = bookAppointment(db, { patient_id: 1, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: saraDay, appt_time: '15:00', reason: 'test' })
check('booking outside doctor hours rejected', r.ok === false && /outside working hours/.test(r.error), r.error)

// 5. Booking on a non-working day rejected (Sara does not work Fridays).
let friday = new Date(); friday.setDate(friday.getDate() + ((5 - friday.getDay() + 7) % 7 || 7))
r = bookAppointment(db, { patient_id: 1, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: friday.toISOString().slice(0, 10), appt_time: '10:00', reason: 'test' })
check('booking on non-working day rejected', r.ok === false, r.error)

// 6. Maintenance equipment cannot be booked (Ultrasound 1).
const tueThu = omarDay
r = bookAppointment(db, { patient_id: 1, doctor_id: 2, equipment_id: 4, exam_id: 6, appt_date: tueThu, appt_time: '12:00', reason: 'test' })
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

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
