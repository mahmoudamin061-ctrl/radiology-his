// Radiology HIS — core data layer.
// Implements the 16-entity Phase 1 design. The same schema and constraints
// exist as SQL in supabase/migrations/ for the Postgres/Supabase deployment;
// this module enforces identical rules for the built-in demo database so the
// app is fully demonstrable with seeded data only (no real patient data).

export const TABLES = [
  'users','patients','doctors','technicians','equipment','appointments',
  'studies','images','reports','contact_messages','ai_analyses',
  'chat_sessions','chat_messages','maintenance','exam_catalog','doctor_schedules',
]

const d = (offset) => {
  const t = new Date(); t.setDate(t.getDate() + offset)
  return t.toISOString().slice(0, 10)
}
// next date (today + n..) whose weekday (0=Sun..6=Sat) is in `days`
const nextOn = (days, from = 1) => {
  for (let i = from; i < from + 14; i++) {
    const t = new Date(); t.setDate(t.getDate() + i)
    if (days.includes(t.getDay())) return t.toISOString().slice(0, 10)
  }
  return d(from)
}

export function seed() {
  const monWed = nextOn([1, 3])       // Dr. Sara works Mon & Wed
  const tueThu = nextOn([2, 4])       // Dr. Omar works Tue & Thu
  return {
    users: [
      { user_id: 1, username: 'admin', email: 'admin@radiology.demo', password: 'admin123', role: 'admin', created_at: d(-90) },
      { user_id: 2, username: 'dr.sara', email: 'sara@radiology.demo', password: 'doctor123', role: 'doctor', created_at: d(-80) },
      { user_id: 3, username: 'dr.omar', email: 'omar@radiology.demo', password: 'doctor123', role: 'doctor', created_at: d(-80) },
      { user_id: 4, username: 'tech.karim', email: 'karim@radiology.demo', password: 'tech123', role: 'technician', created_at: d(-70) },
      { user_id: 5, username: 'tech.nour', email: 'nour@radiology.demo', password: 'tech123', role: 'technician', created_at: d(-70) },
      { user_id: 6, username: 'hana', email: 'hana@patient.demo', password: 'patient123', role: 'patient', created_at: d(-60) },
      { user_id: 7, username: 'youssef', email: 'youssef@patient.demo', password: 'patient123', role: 'patient', created_at: d(-55) },
      { user_id: 8, username: 'mariam', email: 'mariam@patient.demo', password: 'patient123', role: 'patient', created_at: d(-40) },
    ],
    patients: [
      { patient_id: 1, user_id: 6, full_name: 'Hana Adel', date_of_birth: '1998-04-12', gender: 'F', phone: '0100 111 2233', blood_type: 'O+', address: 'Nasr City, Cairo' },
      { patient_id: 2, user_id: 7, full_name: 'Youssef Samy', date_of_birth: '1990-09-03', gender: 'M', phone: '0100 444 5566', blood_type: 'A+', address: 'Maadi, Cairo' },
      { patient_id: 3, user_id: 8, full_name: 'Mariam Khaled', date_of_birth: '2005-01-27', gender: 'F', phone: '0100 777 8899', blood_type: 'B-', address: 'Dokki, Giza' },
    ],
    doctors: [
      { doctor_id: 1, user_id: 2, full_name: 'Dr. Sara Nabil', specialization: 'Diagnostic Radiology', license_no: 'MED-EG-1042', phone: '0111 222 3344' },
      { doctor_id: 2, user_id: 3, full_name: 'Dr. Omar Fathy', specialization: 'Interventional Radiology', license_no: 'MED-EG-1187', phone: '0111 555 6677' },
    ],
    technicians: [
      { technician_id: 1, user_id: 4, full_name: 'Karim Adel', shift: 'Morning', phone: '0122 333 4455' },
      { technician_id: 2, user_id: 5, full_name: 'Nour El Din', shift: 'Evening', phone: '0122 666 7788' },
    ],
    equipment: [
      { equipment_id: 1, name: 'CT Scanner 1', modality_type: 'CT', manufacturer: 'Siemens', model: 'SOMATOM go.Now', room_no: 'R-101', status: 'active' },
      { equipment_id: 2, name: 'MRI Unit 1', modality_type: 'MRI', manufacturer: 'GE Healthcare', model: 'SIGNA Explorer 1.5T', room_no: 'R-102', status: 'active' },
      { equipment_id: 3, name: 'X-Ray Room 1', modality_type: 'X-Ray', manufacturer: 'Philips', model: 'DigitalDiagnost C90', room_no: 'R-103', status: 'active' },
      { equipment_id: 4, name: 'Ultrasound 1', modality_type: 'Ultrasound', manufacturer: 'Canon', model: 'Aplio a550', room_no: 'R-104', status: 'maintenance' },
    ],
    exam_catalog: [
      { exam_id: 1, exam_name: 'CT Head without contrast', modality_type: 'CT', price: 1800, duration_min: 20, description: 'Brain CT for headache and trauma assessment.' },
      { exam_id: 2, exam_name: 'CT Abdomen & Pelvis with contrast', modality_type: 'CT', price: 3200, duration_min: 30, description: 'Contrast-enhanced abdominal imaging.' },
      { exam_id: 3, exam_name: 'MRI Brain', modality_type: 'MRI', price: 4500, duration_min: 45, description: 'Detailed brain MRI sequences.' },
      { exam_id: 4, exam_name: 'MRI Lumbar Spine', modality_type: 'MRI', price: 4200, duration_min: 40, description: 'Lower-back disc and nerve assessment.' },
      { exam_id: 5, exam_name: 'Chest X-Ray PA', modality_type: 'X-Ray', price: 450, duration_min: 10, description: 'Standard frontal chest radiograph.' },
      { exam_id: 6, exam_name: 'Abdominal Ultrasound', modality_type: 'Ultrasound', price: 900, duration_min: 25, description: 'Liver, gallbladder, kidneys and spleen.' },
    ],
    doctor_schedules: [
      { schedule_id: 1, doctor_id: 1, day_of_week: 1, start_time: '09:00', end_time: '13:00' },
      { schedule_id: 2, doctor_id: 1, day_of_week: 3, start_time: '09:00', end_time: '13:00' },
      { schedule_id: 3, doctor_id: 2, day_of_week: 2, start_time: '10:00', end_time: '14:00' },
      { schedule_id: 4, doctor_id: 2, day_of_week: 4, start_time: '10:00', end_time: '14:00' },
    ],
    appointments: [
      { appointment_id: 1, patient_id: 1, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: monWed, appt_time: '09:00', reason: 'Persistent headache', status: 'booked' },
      { appointment_id: 2, patient_id: 2, doctor_id: 1, equipment_id: 2, exam_id: 4, appt_date: monWed, appt_time: '10:00', reason: 'Lower back pain', status: 'booked' },
      { appointment_id: 3, patient_id: 3, doctor_id: 2, equipment_id: 3, exam_id: 5, appt_date: tueThu, appt_time: '10:00', reason: 'Cough follow-up', status: 'booked' },
      { appointment_id: 4, patient_id: 1, doctor_id: 1, equipment_id: 3, exam_id: 5, appt_date: d(-7), appt_time: '09:30', reason: 'Chest check', status: 'completed' },
      { appointment_id: 5, patient_id: 2, doctor_id: 2, equipment_id: 1, exam_id: 2, appt_date: d(-5), appt_time: '11:00', reason: 'Abdominal pain', status: 'completed' },
    ],
    studies: [
      { study_id: 1, appointment_id: 4, equipment_id: 3, technician_id: 1, body_part: 'Chest', study_date: d(-7), status: 'reported' },
      { study_id: 2, appointment_id: 5, equipment_id: 1, technician_id: 2, body_part: 'Abdomen', study_date: d(-5), status: 'reported' },
    ],
    images: [
      { image_id: 1, study_id: 1, file_path: 'demo/chest-pa-001.dcm', file_format: 'DICOM', uploaded_at: d(-7) },
      { image_id: 2, study_id: 2, file_path: 'demo/ct-abdomen-001.dcm', file_format: 'DICOM', uploaded_at: d(-5) },
    ],
    reports: [
      { report_id: 1, study_id: 1, doctor_id: 1, findings: 'Lung fields are clear. No focal consolidation. Cardiac silhouette within normal limits.', impression: 'Normal chest radiograph.', report_date: d(-6), status: 'final' },
      { report_id: 2, study_id: 2, doctor_id: 2, findings: 'Liver, spleen and kidneys appear normal. No free fluid. Appendix not dilated.', impression: 'No acute abdominal findings.', report_date: d(-4), status: 'final' },
    ],
    ai_analyses: [
      { analysis_id: 1, study_id: 1, classification: 'No acute finding flagged', priority: 'routine', key_findings: 'No dense opacity pattern detected; image quality acceptable.', confidence: 0.91, model_name: 'DemoAssist v1 (record only)', analyzed_at: d(-7) },
      { analysis_id: 2, study_id: 2, classification: 'Review suggested', priority: 'normal', key_findings: 'Contrast phase adequate; no large mass pattern flagged.', confidence: 0.84, model_name: 'DemoAssist v1 (record only)', analyzed_at: d(-5) },
    ],
    maintenance: [
      { maintenance_id: 1, equipment_id: 1, maintenance_date: d(-30), type: 'Preventive', description: 'Quarterly calibration and tube check.', cost: 15000, next_due_date: d(60), status: 'done' },
      { maintenance_id: 2, equipment_id: 4, maintenance_date: d(-2), type: 'Corrective', description: 'Probe connector replacement in progress.', cost: 6000, next_due_date: d(180), status: 'in_progress' },
      { maintenance_id: 3, equipment_id: 2, maintenance_date: d(14), type: 'Preventive', description: 'Helium level check and gradient test.', cost: 20000, next_due_date: d(104), status: 'scheduled' },
    ],
    chat_sessions: [
      { session_id: 1, user_id: 6, topic: 'Preparing for a CT scan', started_at: d(-1) },
    ],
    chat_messages: [
      { message_id: 1, session_id: 1, sender: 'user', message_text: 'Do I need to fast before my CT head scan?', sent_at: d(-1) },
      { message_id: 2, session_id: 1, sender: 'assistant', message_text: 'For a CT head without contrast, fasting is usually not required. Please follow any instructions your doctor gave you, and arrive 15 minutes early with your ID.', sent_at: d(-1) },
    ],
    contact_messages: [
      { message_id: 1, sender_name: 'Ahmed R.', sender_email: 'ahmed@example.com', subject: 'MRI appointment question', message: 'Do you have MRI slots on Thursdays?', sent_at: d(-3) },
    ],
  }
}

export const DAY_NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
export const dayOfWeek = (dateStr) => new Date(dateStr + 'T12:00:00').getDay()

// Derived attribute: equipment.usage_count = number of studies on it.
export const usageCount = (db, equipmentId) =>
  db.studies.filter(s => s.equipment_id === equipmentId).length

const active = a => a.status !== 'cancelled'

// Booking rules — mirrors the SQL constraints:
//  1. appointment must fall inside the doctor's DOCTOR_SCHEDULE hours
//  2. UNIQUE(doctor_id, appt_date, appt_time)
//  3. UNIQUE(equipment_id, appt_date, appt_time)
//  4. equipment must be active; exam/doctor/patient must exist (FK)
export function validateBooking(db, b) {
  const doctor = db.doctors.find(x => x.doctor_id === b.doctor_id)
  const patient = db.patients.find(x => x.patient_id === b.patient_id)
  const equipment = db.equipment.find(x => x.equipment_id === b.equipment_id)
  const exam = db.exam_catalog.find(x => x.exam_id === b.exam_id)
  if (!doctor) return { ok: false, error: 'Doctor not found.' }
  if (!patient) return { ok: false, error: 'Patient not found.' }
  if (!equipment) return { ok: false, error: 'Equipment not found.' }
  if (!exam) return { ok: false, error: 'Exam not found in the catalog.' }
  if (equipment.status !== 'active')
    return { ok: false, error: `${equipment.name} is under maintenance and cannot be booked.` }
  if (equipment.modality_type !== exam.modality_type)
    return { ok: false, error: `${exam.exam_name} needs a ${exam.modality_type} machine, not ${equipment.modality_type}.` }

  const dow = dayOfWeek(b.appt_date)
  const sched = db.doctor_schedules.find(s => s.doctor_id === b.doctor_id && s.day_of_week === dow)
  if (!sched)
    return { ok: false, error: `${doctor.full_name} does not work on ${DAY_NAMES[dow]}s. Bookings must fall inside doctor working hours.` }
  if (b.appt_time < sched.start_time || b.appt_time >= sched.end_time)
    return { ok: false, error: `${doctor.full_name} works ${sched.start_time}–${sched.end_time} on ${DAY_NAMES[dow]}s. ${b.appt_time} is outside working hours.` }

  const sameSlot = db.appointments.filter(a => active(a) && a.appt_date === b.appt_date && a.appt_time === b.appt_time)
  if (sameSlot.some(a => a.doctor_id === b.doctor_id))
    return { ok: false, error: `Double booking rejected: ${doctor.full_name} already has an appointment on ${b.appt_date} at ${b.appt_time}.` }
  if (sameSlot.some(a => a.equipment_id === b.equipment_id))
    return { ok: false, error: `Double booking rejected: ${equipment.name} is already booked on ${b.appt_date} at ${b.appt_time}.` }

  return { ok: true, exam, doctor, equipment, patient }
}

export function bookAppointment(db, b) {
  const v = validateBooking(db, b)
  if (!v.ok) return v
  const appointment = { appointment_id: nextId(db.appointments, 'appointment_id'), status: 'booked', ...b }
  db.appointments.push(appointment)
  return { ok: true, appointment, price: v.exam.price }
}

export const nextId = (rows, key) => rows.reduce((m, r) => Math.max(m, r[key]), 0) + 1

// Technician creates a study for an appointment (UNIQUE appointment_id: 1:1).
export function createStudy(db, s) {
  if (db.studies.some(x => x.appointment_id === s.appointment_id))
    return { ok: false, error: 'This appointment already has a study (one study per appointment).' }
  const study = { study_id: nextId(db.studies, 'study_id'), status: 'performed', ...s }
  db.studies.push(study)
  const appt = db.appointments.find(a => a.appointment_id === s.appointment_id)
  if (appt) appt.status = 'completed'
  return { ok: true, study }
}

// Doctor writes the report (UNIQUE study_id: 1:1).
export function createReport(db, r) {
  if (db.reports.some(x => x.study_id === r.study_id))
    return { ok: false, error: 'This study already has a report (one report per study).' }
  const report = { report_id: nextId(db.reports, 'report_id'), status: 'final', ...r }
  db.reports.push(report)
  const study = db.studies.find(s => s.study_id === r.study_id)
  if (study) study.status = 'reported'
  return { ok: true, report }
}

// Rule-based assistant replies for the chatbot records. Information only —
// never a diagnosis.
export function assistantReply(text) {
  const t = text.toLowerCase()
  if (t.includes('fast') || t.includes('eat'))
    return 'Fasting depends on the exam: contrast CT and abdominal ultrasound usually need 4–6 hours of fasting. Your booking confirmation lists the exact preparation.'
  if (t.includes('price') || t.includes('cost') || t.includes('much'))
    return 'You can see every exam and its price in the Exam Catalog on the home page. The price is also shown before you confirm a booking.'
  if (t.includes('book') || t.includes('appointment'))
    return 'To book, sign in as a patient, choose an exam, a doctor and a time inside the doctor working hours. The system rejects double bookings automatically.'
  if (t.includes('result') || t.includes('report'))
    return 'After the technician performs your study, the doctor writes the report. You will find it under My Reports in your patient account.'
  if (t.includes('mri'))
    return 'For MRI, remove all metal objects and tell the technician about any implants or pacemakers before the scan.'
  return 'I can help with booking, exam prices, preparation and reports. For medical questions about your condition, please ask your doctor directly.'
}
