// ============================================================================
// RadFlow — core data layer (SBES150 Phase 2)
// ----------------------------------------------------------------------------
// Implements the 16-entity Phase 1 design. The same schema and constraints
// exist as SQL in supabase/migrations/0001_schema.sql for a real
// Postgres/Supabase deployment; this module enforces identical rules for the
// in-memory view of the Supabase Postgres database (loaded under RLS by
// src/lib/remote.ts) — Postgres is the only source of truth, and its
// constraints/triggers re-check every rule this module validates for the UI.
//
// Every rule the UI relies on lives here (booking, cancel/reschedule, study
// and report 1:1s, profiles, admin CRUD, maintenance blocking, chatbot), so
// the screens stay thin and scripts/test-booking.mjs can prove the rules
// without a browser.
// ============================================================================

/** The 16 Phase 1 entities, in ER-diagram order. */
export const TABLES = [
  'users','patients','doctors','technicians','equipment','appointments',
  'studies','images','reports','contact_messages','ai_analyses',
  'chat_sessions','chat_messages','maintenance','exam_catalog','doctor_schedules',
]

export const MODALITIES = ['CT', 'MRI', 'X-Ray', 'Ultrasound', 'Mammography']
export const AI_PRIORITIES = ['normal', 'abnormal', 'critical'] // Phase 1 values
export const DAY_NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

/** ISO date (YYYY-MM-DD) `offset` days from today — seed dates stay fresh. */
const fmtLocal = (t) =>
  `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
const d = (offset) => {
  const t = new Date(); t.setDate(t.getDate() + offset)
  return fmtLocal(t) // local date (Cairo), not UTC
}
/** Next date (today + from ..) whose weekday (0=Sun..6=Sat) is in `days`. */
const pastOn = (days, from = 1) => {
  for (let i = from; i < from + 21; i++) {
    const t = new Date(); t.setDate(t.getDate() - i)
    if (days.includes(t.getDay())) return fmtLocal(t)
  }
  return d(-from)
}
const addDays = (dateStr, n) => {
  const t = new Date(dateStr + 'T12:00:00'); t.setDate(t.getDate() + n)
  return t.toISOString().slice(0, 10)
}
const nextOn = (days, from = 1) => {
  for (let i = from; i < from + 21; i++) {
    const t = new Date(); t.setDate(t.getDate() + i)
    if (days.includes(t.getDay())) return fmtLocal(t)
  }
  return d(from)
}
export const today = () => d(0)
export const dayOfWeek = (dateStr) => new Date(dateStr + 'T12:00:00').getDay()
export const nextId = (rows, key) => rows.reduce((m, r) => Math.max(m, r[key] ?? 0), 0) + 1

// ============================================================================
// Seed data — a realistic, self-consistent sample department.
// Demo accounts are Supabase Auth users seeded by scripts/seed-supabase.mjs
// (emails/passwords documented in the README only). No passwords live here.
// ============================================================================
export function seed() {
  const monWed = nextOn([1, 3])       // Dr. Sara works Mon & Wed 09:00–13:00
  const tueThu = nextOn([2, 4])       // Dr. Omar works Tue & Thu 10:00–14:00
  const sunTue = nextOn([0, 2])       // Dr. Laila works Sun & Tue 09:00–12:00
  const monWed2 = nextOn([1, 3], 8)   // a second Sara day, next week
  // Historical appointments also fall on their doctor's working days, so the
  // seed would pass the SQL doctor-hours trigger if inserted into Postgres.
  const saraPast = pastOn([1, 3], 5), omarPast = pastOn([2, 4], 4), lailaPast = pastOn([0, 2], 3)
  const saraPast2 = pastOn([1, 3], 9), omarPast2 = pastOn([2, 4], 11)
  return {
    users: [
      { user_id: 1, username: 'admin', email: 'admin@radiology.demo', role: 'admin', is_active: true, created_at: d(-90) },
      { user_id: 2, username: 'dr.sara', email: 'sara@radiology.demo', role: 'doctor', is_active: true, created_at: d(-80) },
      { user_id: 3, username: 'dr.omar', email: 'omar@radiology.demo', role: 'doctor', is_active: true, created_at: d(-80) },
      { user_id: 4, username: 'tech.karim', email: 'karim@radiology.demo', role: 'technician', is_active: true, created_at: d(-70) },
      { user_id: 5, username: 'tech.nour', email: 'nour@radiology.demo', role: 'technician', is_active: true, created_at: d(-70) },
      { user_id: 6, username: 'hana', email: 'hana@patient.demo', role: 'patient', is_active: true, created_at: d(-60) },
      { user_id: 7, username: 'youssef', email: 'youssef@patient.demo', role: 'patient', is_active: true, created_at: d(-55) },
      { user_id: 8, username: 'mariam', email: 'mariam@patient.demo', role: 'patient', is_active: true, created_at: d(-40) },
      { user_id: 9, username: 'dr.laila', email: 'laila@radiology.demo', role: 'doctor', is_active: true, created_at: d(-65) },
      { user_id: 10, username: 'tech.mina', email: 'mina@radiology.demo', role: 'technician', is_active: true, created_at: d(-50) },
      { user_id: 11, username: 'karim.patient', email: 'karim@patient.demo', role: 'patient', is_active: true, created_at: d(-35) },
      { user_id: 12, username: 'salma', email: 'salma@patient.demo', role: 'patient', is_active: true, created_at: d(-25) },
      { user_id: 13, username: 'tarek', email: 'tarek@patient.demo', role: 'patient', is_active: false, created_at: d(-20) },
    ],
    patients: [
      { patient_id: 1, user_id: 6, full_name: 'Hana Adel', date_of_birth: '1998-04-12', gender: 'F', phone: '0100 111 2233', blood_type: 'O+', address: 'Nasr City, Cairo', allergies: 'None known', emergency_contact: 'Mother — 0100 999 8877' },
      { patient_id: 2, user_id: 7, full_name: 'Youssef Samy', date_of_birth: '1990-09-03', gender: 'M', phone: '0100 444 5566', blood_type: 'A+', address: 'Maadi, Cairo', allergies: 'Penicillin', emergency_contact: 'Brother — 0111 333 2211' },
      { patient_id: 3, user_id: 8, full_name: 'Mariam Khaled', date_of_birth: '2005-01-27', gender: 'F', phone: '0100 777 8899', blood_type: 'B-', address: 'Dokki, Giza', allergies: 'None known', emergency_contact: 'Father — 0122 555 4433' },
      { patient_id: 4, user_id: 11, full_name: 'Karim Nasser', date_of_birth: '1985-06-18', gender: 'M', phone: '0100 222 3344', blood_type: 'AB+', address: 'Heliopolis, Cairo', allergies: 'Contrast dye — mild reaction 2022', emergency_contact: 'Wife — 0100 666 7788' },
      { patient_id: 5, user_id: 12, full_name: 'Salma Ibrahim', date_of_birth: '1993-11-30', gender: 'F', phone: '0100 888 9900', blood_type: 'O-', address: 'Zamalek, Cairo', allergies: 'None known', emergency_contact: 'Husband — 0111 777 6655' },
      { patient_id: 6, user_id: 13, full_name: 'Tarek Aziz', date_of_birth: '1978-02-14', gender: 'M', phone: '0100 333 4455', blood_type: 'A-', address: 'Mohandessin, Giza', allergies: 'Latex', emergency_contact: 'Son — 0122 111 0099' },
    ],
    doctors: [
      { doctor_id: 1, user_id: 2, full_name: 'Dr. Sara Nabil', specialization: 'Diagnostic Radiology', license_no: 'MED-EG-1042', phone: '0111 222 3344', bio: 'Diagnostic radiologist focusing on CT and chest imaging.' },
      { doctor_id: 2, user_id: 3, full_name: 'Dr. Omar Fathy', specialization: 'Interventional Radiology', license_no: 'MED-EG-1187', phone: '0111 555 6677', bio: 'Interventional radiologist; image-guided procedures and abdominal imaging.' },
      { doctor_id: 3, user_id: 9, full_name: 'Dr. Laila Hassan', specialization: 'Breast & Women Imaging', license_no: 'MED-EG-1210', phone: '0111 888 9900', bio: 'Mammography and ultrasound specialist.' },
    ],
    technicians: [
      { technician_id: 1, user_id: 4, full_name: 'Karim Adel', shift: 'Morning', phone: '0122 333 4455', certification: 'CT & X-Ray certified' },
      { technician_id: 2, user_id: 5, full_name: 'Nour El Din', shift: 'Evening', phone: '0122 666 7788', certification: 'MRI safety certified' },
      { technician_id: 3, user_id: 10, full_name: 'Mina George', shift: 'Morning', phone: '0122 999 0011', certification: 'Ultrasound & Mammography' },
    ],
    equipment: [
      { equipment_id: 1, name: 'CT Scanner 1', modality_type: 'CT', manufacturer: 'Siemens', model: 'SOMATOM go.Now', room_no: 'R-101', status: 'active', installed_year: 2021 },
      { equipment_id: 2, name: 'MRI Unit 1', modality_type: 'MRI', manufacturer: 'GE Healthcare', model: 'SIGNA Explorer 1.5T', room_no: 'R-102', status: 'active', installed_year: 2020 },
      { equipment_id: 3, name: 'X-Ray Room 1', modality_type: 'X-Ray', manufacturer: 'Philips', model: 'DigitalDiagnost C90', room_no: 'R-103', status: 'active', installed_year: 2019 },
      { equipment_id: 4, name: 'Ultrasound 1', modality_type: 'Ultrasound', manufacturer: 'Canon', model: 'Aplio a550', room_no: 'R-104', status: 'maintenance', installed_year: 2022 },
      { equipment_id: 5, name: 'CT Scanner 2', modality_type: 'CT', manufacturer: 'Canon', model: 'Aquilion Lightning', room_no: 'R-105', status: 'active', installed_year: 2023 },
      { equipment_id: 6, name: 'Mammography Unit 1', modality_type: 'Mammography', manufacturer: 'Hologic', model: 'Selenia Dimensions', room_no: 'R-106', status: 'active', installed_year: 2021 },
      { equipment_id: 7, name: 'Ultrasound 2', modality_type: 'Ultrasound', manufacturer: 'GE Healthcare', model: 'LOGIQ P9', room_no: 'R-107', status: 'active', installed_year: 2024 },
    ],
    exam_catalog: [
      { exam_id: 1, exam_name: 'CT Head without contrast', modality_type: 'CT', body_part: 'Head', price: 1800, duration_min: 20, description: 'Brain CT for headache and trauma assessment.', preparation: 'No fasting needed. Remove metal hair accessories.' },
      { exam_id: 2, exam_name: 'CT Abdomen & Pelvis with contrast', modality_type: 'CT', body_part: 'Abdomen', price: 3200, duration_min: 30, description: 'Contrast-enhanced abdominal imaging.', preparation: 'Fast 6 hours. Tell staff about contrast allergy or kidney problems.' },
      { exam_id: 3, exam_name: 'MRI Brain', modality_type: 'MRI', body_part: 'Brain', price: 4500, duration_min: 45, description: 'Detailed brain MRI sequences.', preparation: 'Remove all metal. Tell staff about implants or pacemakers.' },
      { exam_id: 4, exam_name: 'MRI Lumbar Spine', modality_type: 'MRI', body_part: 'Lumbar spine', price: 4200, duration_min: 40, description: 'Lower-back disc and nerve assessment.', preparation: 'Remove all metal. Wear comfortable clothes without zips.' },
      { exam_id: 5, exam_name: 'Chest X-Ray PA', modality_type: 'X-Ray', body_part: 'Chest', price: 450, duration_min: 10, description: 'Standard frontal chest radiograph.', preparation: 'Remove necklaces and metal from the chest area.' },
      { exam_id: 6, exam_name: 'Abdominal Ultrasound', modality_type: 'Ultrasound', body_part: 'Abdomen', price: 900, duration_min: 25, description: 'Liver, gallbladder, kidneys and spleen.', preparation: 'Fast 6 hours (water is allowed).' },
      { exam_id: 7, exam_name: 'CT Chest with contrast', modality_type: 'CT', body_part: 'Chest', price: 2900, duration_min: 25, description: 'Chest CT for lung and mediastinum assessment.', preparation: 'Fast 4 hours. Tell staff about contrast allergy.' },
      { exam_id: 8, exam_name: 'MRI Knee', modality_type: 'MRI', body_part: 'Knee', price: 3800, duration_min: 35, description: 'Meniscus, ligaments and cartilage assessment.', preparation: 'Remove all metal. Tell staff about implants.' },
      { exam_id: 9, exam_name: 'Screening Mammography', modality_type: 'Mammography', body_part: 'Breast', price: 1200, duration_min: 20, description: 'Bilateral screening mammogram.', preparation: 'No deodorant or powder on the day. Bring previous mammograms if available.' },
      { exam_id: 10, exam_name: 'Pelvic Ultrasound', modality_type: 'Ultrasound', body_part: 'Pelvis', price: 850, duration_min: 25, description: 'Uterus and ovaries / prostate assessment.', preparation: 'Drink 1 litre of water 1 hour before; do not empty your bladder.' },
      { exam_id: 11, exam_name: 'X-Ray Hand', modality_type: 'X-Ray', body_part: 'Hand', price: 350, duration_min: 10, description: 'Hand bones and joints, two views.', preparation: 'Remove rings and bracelets from the hand.' },
    ],
    doctor_schedules: [
      { schedule_id: 1, doctor_id: 1, day_of_week: 1, start_time: '09:00', end_time: '13:00' },
      { schedule_id: 2, doctor_id: 1, day_of_week: 3, start_time: '09:00', end_time: '13:00' },
      { schedule_id: 3, doctor_id: 2, day_of_week: 2, start_time: '10:00', end_time: '14:00' },
      { schedule_id: 4, doctor_id: 2, day_of_week: 4, start_time: '10:00', end_time: '14:00' },
      { schedule_id: 5, doctor_id: 3, day_of_week: 0, start_time: '09:00', end_time: '12:00' },
      { schedule_id: 6, doctor_id: 3, day_of_week: 2, start_time: '09:00', end_time: '12:00' },
      { schedule_id: 7, doctor_id: 1, day_of_week: 6, start_time: '10:00', end_time: '12:00' },
    ],
    appointments: [
      { appointment_id: 1, patient_id: 1, doctor_id: 1, equipment_id: 1, exam_id: 1, appt_date: monWed, appt_time: '09:00', reason: 'Persistent headache', status: 'booked' },
      { appointment_id: 2, patient_id: 2, doctor_id: 1, equipment_id: 2, exam_id: 4, appt_date: monWed, appt_time: '10:00', reason: 'Lower back pain', status: 'booked' },
      { appointment_id: 3, patient_id: 3, doctor_id: 2, equipment_id: 3, exam_id: 5, appt_date: tueThu, appt_time: '10:00', reason: 'Cough follow-up', status: 'booked' },
      { appointment_id: 4, patient_id: 1, doctor_id: 1, equipment_id: 3, exam_id: 5, appt_date: saraPast, appt_time: '09:30', reason: 'Chest check', status: 'completed' },
      { appointment_id: 5, patient_id: 2, doctor_id: 2, equipment_id: 1, exam_id: 2, appt_date: omarPast, appt_time: '11:00', reason: 'Abdominal pain', status: 'completed' },
      { appointment_id: 6, patient_id: 5, doctor_id: 3, equipment_id: 6, exam_id: 9, appt_date: sunTue, appt_time: '09:00', reason: 'Annual screening', status: 'booked' },
      { appointment_id: 7, patient_id: 4, doctor_id: 2, equipment_id: 5, exam_id: 7, appt_date: tueThu, appt_time: '12:00', reason: 'Shortness of breath', status: 'booked' },
      { appointment_id: 8, patient_id: 1, doctor_id: 3, equipment_id: 7, exam_id: 10, appt_date: lailaPast, appt_time: '10:00', reason: 'Pelvic pain', status: 'completed' },
      { appointment_id: 9, patient_id: 3, doctor_id: 1, equipment_id: 2, exam_id: 3, appt_date: saraPast2, appt_time: '11:00', reason: 'Migraine with aura', status: 'completed' },
      { appointment_id: 10, patient_id: 5, doctor_id: 1, equipment_id: 5, exam_id: 1, appt_date: monWed2, appt_time: '09:30', reason: 'Dizziness', status: 'booked' },
      { appointment_id: 11, patient_id: 4, doctor_id: 1, equipment_id: 3, exam_id: 11, appt_date: saraPast, appt_time: '10:30', reason: 'Hand injury', status: 'completed' },
      { appointment_id: 12, patient_id: 2, doctor_id: 2, equipment_id: 7, exam_id: 6, appt_date: omarPast2, appt_time: '12:00', reason: 'Gallbladder follow-up', status: 'completed' },
      { appointment_id: 13, patient_id: 6, doctor_id: 2, equipment_id: 1, exam_id: 2, appt_date: d(-1), appt_time: '12:30', reason: 'Cancelled by patient', status: 'cancelled' },
      { appointment_id: 14, patient_id: 5, doctor_id: 2, equipment_id: 2, exam_id: 8, appt_date: omarPast, appt_time: '13:00', reason: 'Knee pain after football', status: 'completed' },
    ],
    studies: [
      { study_id: 1, appointment_id: 4, equipment_id: 3, technician_id: 1, body_part: 'Chest', study_date: saraPast, status: 'reported' },
      { study_id: 2, appointment_id: 5, equipment_id: 1, technician_id: 2, body_part: 'Abdomen', study_date: omarPast, status: 'reported' },
      { study_id: 3, appointment_id: 8, equipment_id: 7, technician_id: 3, body_part: 'Pelvis', study_date: lailaPast, status: 'performed' },
      { study_id: 4, appointment_id: 9, equipment_id: 2, technician_id: 2, body_part: 'Brain', study_date: saraPast2, status: 'performed' },
      { study_id: 5, appointment_id: 11, equipment_id: 3, technician_id: 1, body_part: 'Hand', study_date: saraPast, status: 'reported' },
      { study_id: 6, appointment_id: 12, equipment_id: 7, technician_id: 3, body_part: 'Abdomen', study_date: omarPast2, status: 'reported' },
      { study_id: 7, appointment_id: 14, equipment_id: 2, technician_id: 2, body_part: 'Knee', study_date: omarPast, status: 'performed' },
    ],
    images: [
      { image_id: 1, study_id: 1, file_path: 'demo/chest-pa-001.dcm', file_format: 'DICOM', uploaded_at: d(-7) },
      { image_id: 2, study_id: 2, file_path: 'demo/ct-abdomen-001.dcm', file_format: 'DICOM', uploaded_at: d(-5) },
      { image_id: 3, study_id: 2, file_path: 'demo/ct-abdomen-002.dcm', file_format: 'DICOM', uploaded_at: d(-5) },
      { image_id: 4, study_id: 3, file_path: 'demo/pelvic-us-001.png', file_format: 'PNG', uploaded_at: d(-3) },
      { image_id: 5, study_id: 4, file_path: 'demo/mri-brain-001.dcm', file_format: 'DICOM', uploaded_at: d(-2) },
      { image_id: 6, study_id: 4, file_path: 'demo/mri-brain-002.dcm', file_format: 'DICOM', uploaded_at: d(-2) },
      { image_id: 7, study_id: 5, file_path: 'demo/hand-xray-001.dcm', file_format: 'DICOM', uploaded_at: d(-10) },
      { image_id: 8, study_id: 6, file_path: 'demo/abdomen-us-001.png', file_format: 'PNG', uploaded_at: d(-12) },
      { image_id: 9, study_id: 7, file_path: 'demo/mri-knee-001.dcm', file_format: 'DICOM', uploaded_at: d(-4) },
    ],
    reports: [
      { report_id: 1, study_id: 1, doctor_id: 1, findings: 'Lung fields are clear. No focal consolidation. Cardiac silhouette within normal limits.', impression: 'Normal chest radiograph.', report_date: d(-6), status: 'final' },
      { report_id: 2, study_id: 2, doctor_id: 2, findings: 'Liver, spleen and kidneys appear normal. No free fluid. Appendix not dilated.', impression: 'No acute abdominal findings.', report_date: d(-4), status: 'final' },
      { report_id: 3, study_id: 5, doctor_id: 1, findings: 'No fracture. Joint spaces preserved. Soft tissues unremarkable.', impression: 'Normal hand radiograph.', report_date: d(-9), status: 'final' },
      { report_id: 4, study_id: 6, doctor_id: 2, findings: 'Gallbladder contains a 9 mm mobile stone. No wall thickening. CBD not dilated.', impression: 'Cholelithiasis without cholecystitis.', report_date: d(-11), status: 'final' },
      { report_id: 5, study_id: 3, doctor_id: 3, findings: 'Draft — uterus and ovaries visualised; measurements to be confirmed.', impression: 'Draft, pending final review.', report_date: d(-1), status: 'draft' },
    ],
    ai_analyses: [
      { analysis_id: 1, study_id: 1, classification: 'No acute finding flagged', priority: 'normal', key_findings: 'No dense opacity pattern detected; image quality acceptable.', confidence: 0.91, model_name: 'DemoAssist v1 (record only)', analyzed_at: d(-7) },
      { analysis_id: 2, study_id: 2, classification: 'Review suggested', priority: 'abnormal', key_findings: 'Contrast phase adequate; no large mass pattern flagged.', confidence: 0.84, model_name: 'DemoAssist v1 (record only)', analyzed_at: d(-5) },
      { analysis_id: 3, study_id: 3, classification: 'Review suggested', priority: 'abnormal', key_findings: 'Ovarian volume measurement flagged for doctor confirmation.', confidence: 0.77, model_name: 'DemoAssist v1 (record only)', analyzed_at: d(-3) },
      { analysis_id: 4, study_id: 4, classification: 'Urgent review suggested', priority: 'critical', key_findings: 'Possible signal abnormality flagged in right frontal region — doctor must verify.', confidence: 0.68, model_name: 'DemoAssist v1 (record only)', analyzed_at: d(-2) },
      { analysis_id: 5, study_id: 5, classification: 'No acute finding flagged', priority: 'normal', key_findings: 'No cortical break pattern detected.', confidence: 0.93, model_name: 'DemoAssist v1 (record only)', analyzed_at: d(-10) },
      { analysis_id: 6, study_id: 6, classification: 'Review suggested', priority: 'abnormal', key_findings: 'Echogenic focus with shadowing in gallbladder lumen.', confidence: 0.88, model_name: 'DemoAssist v1 (record only)', analyzed_at: d(-12) },
      { analysis_id: 7, study_id: 7, classification: 'Review suggested', priority: 'abnormal', key_findings: 'Medial meniscus signal change flagged for doctor confirmation.', confidence: 0.81, model_name: 'DemoAssist v1 (record only)', analyzed_at: d(-4) },
    ],
    maintenance: [
      { maintenance_id: 1, equipment_id: 1, maintenance_date: d(-30), type: 'Preventive', description: 'Quarterly calibration and tube check.', cost: 15000, next_due_date: d(60), status: 'done' },
      { maintenance_id: 2, equipment_id: 4, maintenance_date: d(-2), type: 'Corrective', description: 'Probe connector replacement in progress.', cost: 6000, next_due_date: d(180), status: 'in_progress' },
      { maintenance_id: 3, equipment_id: 2, maintenance_date: d(14), type: 'Preventive', description: 'Helium level check and gradient test.', cost: 20000, next_due_date: d(104), status: 'scheduled' },
      { maintenance_id: 4, equipment_id: 3, maintenance_date: d(-45), type: 'Preventive', description: 'Detector calibration and dose check.', cost: 8000, next_due_date: d(45), status: 'done' },
      { maintenance_id: 5, equipment_id: 5, maintenance_date: d(21), type: 'Preventive', description: 'Annual service and image-quality phantom test.', cost: 18000, next_due_date: d(111), status: 'scheduled' },
    ],
    chat_sessions: [
      { session_id: 1, user_id: 6, topic: 'Preparing for a CT scan', started_at: d(-1) },
      { session_id: 2, user_id: 2, topic: 'Pending reports', started_at: d(-1) },
    ],
    chat_messages: [
      { message_id: 1, session_id: 1, sender: 'user', message_text: 'Do I need to fast before my CT head scan?', sent_at: d(-1) },
      { message_id: 2, session_id: 1, sender: 'assistant', message_text: 'For a CT head without contrast, fasting is usually not required. Please follow any instructions your doctor gave you, and arrive 15 minutes early with your ID.', sent_at: d(-1) },
    ],
    contact_messages: [
      { message_id: 1, sender_name: 'Ahmed R.', sender_email: 'ahmed@example.com', subject: 'MRI appointment question', message: 'Do you have MRI slots on Thursdays?', sent_at: d(-3), status: 'unread' },
      { message_id: 2, sender_name: 'Nour S.', sender_email: 'nour@example.com', subject: 'Mammography preparation', message: 'Is there anything I should avoid before a mammogram?', sent_at: d(-2), status: 'read' },
      { message_id: 3, sender_name: 'Omar K.', sender_email: 'omar.k@example.com', subject: 'Insurance', message: 'Do you accept medical insurance for CT scans?', sent_at: d(-6), status: 'resolved' },
      { message_id: 4, sender_name: 'Dina M.', sender_email: 'dina@example.com', subject: 'Report timing', message: 'How long does a chest X-ray report take?', sent_at: d(-1), status: 'unread' },
    ],
  }
}

// ============================================================================
// Lookups shared by screens
// ============================================================================
/** Derived attribute: equipment.usage_count = number of studies on it. */
export const usageCount = (db, equipmentId) =>
  db.studies.filter(s => s.equipment_id === equipmentId).length

export const patientOfAppointment = (db, appt) =>
  db.patients.find(p => p.patient_id === appt?.patient_id)
export const examOf = (db, appt) => db.exam_catalog.find(x => x.exam_id === appt?.exam_id)
export const aiOfStudy = (db, studyId) => db.ai_analyses.find(a => a.study_id === studyId)
export const reportOfStudy = (db, studyId) => db.reports.find(r => r.study_id === studyId)
export const imagesOfStudy = (db, studyId) => db.images.filter(i => i.study_id === studyId)

/** Studies with no FINAL report yet, critical AI priority first (doctor queue). */
export function pendingStudies(db, doctorId = null) {
  const rank = { critical: 0, abnormal: 1, normal: 2 }
  return db.studies
    .filter(s => { const r = reportOfStudy(db, s.study_id); return !r || r.status !== 'final' })
    // Assigned doctor only: a study belongs to its appointment's doctor.
    .filter(s => !doctorId || db.appointments.find(a => a.appointment_id === s.appointment_id)?.doctor_id === doctorId)
    .sort((a, b) => ((rank[aiOfStudy(db, a.study_id)?.priority] ?? 3) - (rank[aiOfStudy(db, b.study_id)?.priority] ?? 3)) ||
      String(a.study_date).localeCompare(String(b.study_date)) || a.study_id - b.study_id)
}

// ============================================================================
// Auth + profiles
// ============================================================================
export function registerPatient(db, f) {
  if (!f.full_name?.trim() || !f.username?.trim() || !f.email?.trim())
    return { ok: false, error: 'Name, username and email are required.' }
  if (db.users.some(u => u.username.toLowerCase() === f.username.trim().toLowerCase()))
    return { ok: false, error: 'This username is already taken.' }
  if (db.users.some(u => u.email.toLowerCase() === f.email.trim().toLowerCase()))
    return { ok: false, error: 'This email is already registered.' }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return { ok: false, error: 'Enter a valid email address.' }
  if (f.gender && !['M', 'F'].includes(f.gender)) return { ok: false, error: 'Gender must be M or F.' }
  if (f.date_of_birth && f.date_of_birth > today()) return { ok: false, error: 'Date of birth cannot be in the future.' }
  const uid = nextId(db.users, 'user_id')
  const user = { user_id: uid, username: f.username.trim(), email: f.email.trim(), role: 'patient', is_active: true, created_at: today() }
  db.users.push(user)
  const patient = {
    patient_id: nextId(db.patients, 'patient_id'), user_id: uid, full_name: f.full_name.trim(),
    date_of_birth: f.date_of_birth || '', gender: f.gender || 'F', phone: f.phone || '',
    blood_type: f.blood_type || 'O+', address: f.address || '',
    allergies: f.allergies || 'None known', emergency_contact: f.emergency_contact || '',
  }
  db.patients.push(patient)
  return { ok: true, user, patient }
}

/** Admin creates a staff account (doctor/technician) with its 1:1 profile. */
export function createStaff(db, f) {
  if (!['doctor', 'technician'].includes(f.role)) return { ok: false, error: 'Staff role must be doctor or technician.' }
  if (!f.full_name?.trim() || !f.username?.trim() || !f.email?.trim())
    return { ok: false, error: 'Name, username and email are required.' }
  if (db.users.some(u => u.username.toLowerCase() === f.username.trim().toLowerCase()))
    return { ok: false, error: 'This username is already taken.' }
  if (db.users.some(u => u.email.toLowerCase() === f.email.trim().toLowerCase()))
    return { ok: false, error: 'This email is already registered.' }
  const uid = nextId(db.users, 'user_id')
  const user = { user_id: uid, username: f.username.trim(), email: f.email.trim(), role: f.role, is_active: true, created_at: today() }
  db.users.push(user)
  let profile
  if (f.role === 'doctor') {
    profile = { doctor_id: nextId(db.doctors, 'doctor_id'), user_id: uid, full_name: f.full_name.trim(),
      specialization: f.specialization || 'Diagnostic Radiology', license_no: f.license_no || `MED-EG-${1000 + uid}`,
      phone: f.phone || '', bio: f.bio || '' }
    db.doctors.push(profile)
  } else {
    profile = { technician_id: nextId(db.technicians, 'technician_id'), user_id: uid, full_name: f.full_name.trim(),
      shift: f.shift || 'Morning', phone: f.phone || '', certification: f.certification || '' }
    db.technicians.push(profile)
  }
  return { ok: true, user, profile }
}

const PROFILE_TABLE = { patient: 'patients', doctor: 'doctors', technician: 'technicians' }
export const profileOf = (db, user) => {
  const table = PROFILE_TABLE[user?.role]
  return table ? db[table].find(r => r.user_id === user.user_id) ?? null : null
}

/** Edit own profile row (patient/doctor/technician) + account email. */
export function updateProfile(db, userId, fields) {
  const user = db.users.find(u => u.user_id === userId)
  if (!user) return { ok: false, error: 'User not found.' }
  if (fields.full_name !== undefined && !String(fields.full_name).trim())
    return { ok: false, error: 'Full name cannot be empty.' }
  // Email is the Supabase Auth identity; it is not edited from the profile.
  const profile = profileOf(db, user)
  if (profile) {
    // Whitelist editable columns per role; ids/foreign keys never change here.
    const allowed = {
      patient: ['full_name','date_of_birth','gender','phone','blood_type','address','allergies','emergency_contact'],
      doctor: ['full_name','specialization','phone','bio'],
      technician: ['full_name','shift','phone','certification'],
    }[user.role] ?? []
    for (const k of allowed) if (fields[k] !== undefined) profile[k] = fields[k]
  }
  return { ok: true, user, profile }
}

// ============================================================================
// Booking — mirrors the SQL constraints:
//  1. inside the doctor's DOCTOR_SCHEDULE hours
//  2. UNIQUE(doctor_id, appt_date, appt_time)
//  3. UNIQUE(equipment_id, appt_date, appt_time)
//  4. equipment active, modality matches exam, no blocking maintenance
// Cancelled appointments never block a slot (cancel frees it).
// ============================================================================
const active = a => a.status !== 'cancelled'

/** Maintenance that blocks bookings: in-progress work, or work scheduled that day. */
export const blockingMaintenance = (db, equipmentId, dateStr) =>
  db.maintenance.find(m => m.equipment_id === equipmentId &&
    (m.status === 'in_progress' || (m.status === 'scheduled' && m.maintenance_date === dateStr)))

export function validateBooking(db, b, excludeAppointmentId = null) {
  const doctor = db.doctors.find(x => x.doctor_id === b.doctor_id)
  const patient = db.patients.find(x => x.patient_id === b.patient_id)
  const equipment = db.equipment.find(x => x.equipment_id === b.equipment_id)
  const exam = db.exam_catalog.find(x => x.exam_id === b.exam_id)
  if (!doctor) return { ok: false, error: 'Doctor not found.' }
  if (!patient) return { ok: false, error: 'Patient not found.' }
  if (!equipment) return { ok: false, error: 'Equipment not found.' }
  if (!exam) return { ok: false, error: 'Exam not found in the catalog.' }
  if (!b.appt_date || !b.appt_time) return { ok: false, error: 'Choose a date and a time slot.' }
  if (b.appt_date < today()) return { ok: false, error: 'Appointments cannot be booked in the past.' }
  if (b.appt_date === today() && b.appt_time <=
      `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`)
    return { ok: false, error: 'That time today has already passed. Choose a later slot.' }
  if (equipment.status !== 'active')
    return { ok: false, error: equipment.status === 'retired'
      ? `${equipment.name} is retired and cannot be booked.`
      : `${equipment.name} is under maintenance and cannot be booked.` }
  if (equipment.modality_type !== exam.modality_type)
    return { ok: false, error: `${exam.exam_name} needs a ${exam.modality_type} machine, not ${equipment.modality_type}.` }
  const maint = blockingMaintenance(db, b.equipment_id, b.appt_date)
  if (maint)
    return { ok: false, error: `${equipment.name} has ${maint.status === 'in_progress' ? 'maintenance in progress' : 'scheduled maintenance on ' + maint.maintenance_date} (${maint.description}) and cannot be booked then.` }

  const dow = dayOfWeek(b.appt_date)
  const sched = db.doctor_schedules.find(s => s.doctor_id === b.doctor_id && s.day_of_week === dow)
  if (!sched)
    return { ok: false, error: `${doctor.full_name} does not work on ${DAY_NAMES[dow]}s. Bookings must fall inside doctor working hours.` }
  // Interval model: [start, start+duration) must fit inside working hours
  // and must not overlap another appointment of the same doctor/machine.
  // (The SQL partial unique indexes guard the exact start time; this check
  // is stricter and also catches overlapping durations.)
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
  const start = toMin(b.appt_time), end = start + (exam.duration_min || 30)
  if (start < toMin(sched.start_time) || end > toMin(sched.end_time))
    return { ok: false, error: `${doctor.full_name} works ${sched.start_time}–${sched.end_time} on ${DAY_NAMES[dow]}s. A ${exam.duration_min}-minute exam at ${b.appt_time} does not fit inside working hours — that time is outside working hours.` }
  const overlaps = [...db.appointments, ...(db.busy_appointments ?? [])].filter(a => {
    if (!active(a) || a.appointment_id === excludeAppointmentId || a.appt_date !== b.appt_date) return false
    const aStart = toMin(a.appt_time)
    const aEnd = aStart + (a.duration_min || examOf(db, a)?.duration_min || 30)
    return start < aEnd && aStart < end
  })
  if (overlaps.some(a => a.doctor_id === b.doctor_id))
    return { ok: false, error: `Double booking rejected: ${doctor.full_name} already has an appointment overlapping ${b.appt_date} ${b.appt_time}.` }
  if (overlaps.some(a => a.equipment_id === b.equipment_id))
    return { ok: false, error: `Double booking rejected: ${equipment.name} is already booked overlapping ${b.appt_date} ${b.appt_time}.` }

  return { ok: true, exam, doctor, equipment, patient }
}

export function bookAppointment(db, b) {
  const v = validateBooking(db, b)
  if (!v.ok) return v
  const appointment = { appointment_id: nextId(db.appointments, 'appointment_id'), status: 'booked', ...b }
  db.appointments.push(appointment)
  return { ok: true, appointment, price: v.exam.price }
}

/**
 * Generated 30-minute slots for a doctor on a date, from doctor_schedules.
 * Each slot says whether the doctor is free and (if a machine is given)
 * whether that machine is free — the UI only offers valid slots.
 */
export function availableSlots(db, doctorId, dateStr, equipmentId = null, durationMin = 30, excludeAppointmentId = null) {
  if (!dateStr) return []
  const sched = db.doctor_schedules.find(s => s.doctor_id === doctorId && s.day_of_week === dayOfWeek(dateStr))
  if (!sched) return []
  const slots = []
  const [sh, sm] = sched.start_time.split(':').map(Number)
  const [eh, em] = sched.end_time.split(':').map(Number)
  for (let mins = sh * 60 + sm; mins < eh * 60 + em; mins += 30) {
    const time = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
    const slotEnd = mins + durationMin
    const clash = [...db.appointments, ...(db.busy_appointments ?? [])].filter(a => {
      if (!active(a) || a.appt_date !== dateStr || a.appointment_id === excludeAppointmentId) return false
      const [ah, am] = a.appt_time.split(':').map(Number)
      const aStart = ah * 60 + am, aEnd = aStart + (examOf(db, a)?.duration_min || 30)
      return mins < aEnd && aStart < slotEnd
    })
    const doctorBusy = clash.some(a => a.doctor_id === doctorId)
    const machineBusy = equipmentId ? clash.some(a => a.equipment_id === equipmentId) : false
    const fitsHours = slotEnd <= eh * 60 + em
    const machine = equipmentId ? db.equipment.find(e => e.equipment_id === equipmentId) : null
    const machineDown = !!machine && (machine.status !== 'active' || !!blockingMaintenance(db, equipmentId, dateStr))
    const inPast = dateStr < today() || (dateStr === today() &&
      time <= `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`)
    slots.push({ time, doctorBusy, machineBusy, machineDown, fitsHours, inPast, available: fitsHours && !inPast && !doctorBusy && !machineBusy && !machineDown })
  }
  return slots
}

/** Cancel a booked appointment — this frees the doctor + machine slot. */
export function cancelAppointment(db, appointmentId) {
  const appt = db.appointments.find(a => a.appointment_id === appointmentId)
  if (!appt) return { ok: false, error: 'Appointment not found.' }
  if (appt.status === 'completed') return { ok: false, error: 'A completed appointment cannot be cancelled.' }
  if (appt.status === 'cancelled') return { ok: false, error: 'This appointment is already cancelled.' }
  appt.status = 'cancelled'
  return { ok: true, appointment: appt }
}

/** Move a booked appointment; all booking rules re-checked (excluding itself). */
export function rescheduleAppointment(db, appointmentId, patch) {
  const appt = db.appointments.find(a => a.appointment_id === appointmentId)
  if (!appt) return { ok: false, error: 'Appointment not found.' }
  if (appt.status !== 'booked') return { ok: false, error: 'Only a booked appointment can be rescheduled.' }
  const next = { ...appt, ...patch }
  const v = validateBooking(db, next, appointmentId)
  if (!v.ok) return v
  Object.assign(appt, patch)
  return { ok: true, appointment: appt, price: v.exam.price }
}


/**
 * Automatic assignment (mirrors book_appointment_auto in migration 0004):
 * patient gives exam + date + time + reason only; the system picks a free
 * active machine of the right modality and a radiologist whose shift covers
 * the whole exam, fewest bookings that day first. Past times are rejected.
 */
export function autoAssign(db, { exam_id, appt_date, appt_time }, excludeAppointmentId = null) {
  const exam = db.exam_catalog.find(x => x.exam_id === exam_id)
  if (!exam) return { ok: false, error: 'Exam not found in the catalog.' }
  if (!appt_date || !appt_time) return { ok: false, error: 'Choose a date and a time slot.' }
  if (appt_date < today() || (appt_date === today() && appt_time <=
      `${String(new Date().getHours()).padStart(2,'0')}:${String(new Date().getMinutes()).padStart(2,'0')}`))
    return { ok: false, error: 'Appointments cannot be booked in the past.' }
  const toMin = t => { const [h,m] = t.split(':').map(Number); return h*60+m }
  const start = toMin(appt_time), end = start + (exam.duration_min || 30)
  const dow = dayOfWeek(appt_date)
  const busy = [...db.appointments, ...(db.busy_appointments ?? [])].filter(a =>
    active(a) && a.appointment_id !== excludeAppointmentId && a.appt_date === appt_date &&
    start < toMin(a.appt_time) + (a.duration_min || examOf(db,a)?.duration_min || 30) &&
    toMin(a.appt_time) < end)
  const dayCount = key => id => db.appointments.filter(a =>
    active(a) && a.appt_date === appt_date && a[key] === id &&
    a.appointment_id !== excludeAppointmentId).length
  const doctor = db.doctor_schedules
    .filter(sch => sch.day_of_week === dow && start >= toMin(sch.start_time) && end <= toMin(sch.end_time))
    .map(sch => sch.doctor_id)
    .filter(id => !busy.some(a => a.doctor_id === id))
    .sort((a,b) => dayCount('doctor_id')(a) - dayCount('doctor_id')(b) || a - b)[0]
  const machine = db.equipment
    .filter(e => e.modality_type === exam.modality_type && e.status === 'active' &&
      !blockingMaintenance(db, e.equipment_id, appt_date))
    .map(e => e.equipment_id)
    .filter(id => !busy.some(a => a.equipment_id === id))
    .sort((a,b) => dayCount('equipment_id')(a) - dayCount('equipment_id')(b) || a - b)[0]
  if (!doctor || !machine)
    return { ok: false, error: 'No radiologist and machine are both free at that time.' }
  return { ok: true, exam, doctor_id: doctor, equipment_id: machine }
}

export function bookAppointmentAuto(db, { patient_id, exam_id, appt_date, appt_time, reason }) {
  if (!reason?.trim()) return { ok: false, error: 'A reason for the exam is required.' }
  const a = autoAssign(db, { exam_id, appt_date, appt_time })
  if (!a.ok) return a
  return bookAppointment(db, { patient_id, doctor_id: a.doctor_id,
    equipment_id: a.equipment_id, exam_id, appt_date, appt_time, reason: reason.trim() })
}

export function rescheduleAppointmentAuto(db, appointmentId, { appt_date, appt_time }) {
  const appt = db.appointments.find(a => a.appointment_id === appointmentId)
  if (!appt || appt.status !== 'booked')
    return { ok: false, error: 'Only a booked appointment can be rescheduled.' }
  const a = autoAssign(db, { exam_id: appt.exam_id, appt_date, appt_time }, appointmentId)
  if (!a.ok) return a
  return rescheduleAppointment(db, appointmentId,
    { doctor_id: a.doctor_id, equipment_id: a.equipment_id, appt_date, appt_time })
}

/** Times where BOTH a radiologist and a machine are free for the exam. */
export function availableAutoSlots(db, examId, dateStr, excludeAppointmentId = null) {
  const out = []
  for (let mins = 0; mins < 24*60; mins += 30) {
    const time = `${String(Math.floor(mins/60)).padStart(2,'0')}:${String(mins%60).padStart(2,'0')}`
    if (autoAssign(db, { exam_id: examId, appt_date: dateStr, appt_time: time }, excludeAppointmentId).ok)
      out.push(time)
  }
  return out
}

/** Technician machine change before the study: free + compatible only. */
export function changeAppointmentMachine(db, appointmentId, equipmentId) {
  const appt = db.appointments.find(a => a.appointment_id === appointmentId)
  if (!appt || appt.status !== 'booked' ||
      db.studies.some(s => s.appointment_id === appointmentId))
    return { ok: false, error: 'Machine can only be changed before the study.' }
  const exam = examOf(db, appt)
  const machine = db.equipment.find(e => e.equipment_id === equipmentId)
  if (!machine || machine.status !== 'active' || machine.modality_type !== exam?.modality_type)
    return { ok: false, error: 'Machine must be active and match the exam modality.' }
  if (blockingMaintenance(db, equipmentId, appt.appt_date))
    return { ok: false, error: 'Machine is under maintenance that day.' }
  const v = validateBooking(db, { ...appt, equipment_id: equipmentId }, appointmentId)
  if (!v.ok) return v
  appt.equipment_id = equipmentId
  return { ok: true, appointment: appt }
}

// ============================================================================
// Studies, images, AI assist, reports
// ============================================================================
/** Deterministic demo AI-assist record (assist only — never a diagnosis). */
export function makeAiAnalysis(db, study) {
  const exam = examOf(db, db.appointments.find(a => a.appointment_id === study.appointment_id))
  const seedNum = (study.study_id * 37 + (exam?.exam_id ?? 0) * 11) % 100
  const priority = seedNum < 55 ? 'normal' : seedNum < 88 ? 'abnormal' : 'critical'
  return {
    analysis_id: nextId(db.ai_analyses, 'analysis_id'), study_id: study.study_id,
    classification: priority === 'normal' ? 'No acute finding flagged'
      : priority === 'abnormal' ? 'Review suggested' : 'Urgent review suggested',
    priority,
    key_findings: priority === 'normal'
      ? 'No focal abnormality pattern flagged; image quality acceptable for doctor review.'
      : 'A pattern was flagged for the reporting doctor to confirm or dismiss. Assist only — not a diagnosis.',
    confidence: Math.round((0.7 + (seedNum % 28) / 100) * 100) / 100,
    model_name: 'DemoAssist v1 (record only)', analyzed_at: today(),
  }
}

/**
 * Technician performs a study (UNIQUE appointment_id: 1:1), optionally with
 * uploaded images; an AI-assist record is created with the study.
 */
export function createStudy(db, s, uploads = []) {
  if (db.studies.some(x => x.appointment_id === s.appointment_id))
    return { ok: false, error: 'This appointment already has a study (one study per appointment).' }
  const appt = db.appointments.find(a => a.appointment_id === s.appointment_id)
  if (!appt) return { ok: false, error: 'Appointment not found.' }
  if (!db.technicians.some(t => t.technician_id === s.technician_id)) return { ok: false, error: 'Technician not found.' }
  if (!db.equipment.some(e => e.equipment_id === s.equipment_id)) return { ok: false, error: 'Equipment not found.' }
  if (s.equipment_id !== appt.equipment_id) return { ok: false, error: 'Study equipment must match the booked machine.' }
  if (appt.status !== 'booked')
    return { ok: false, error: `Only a booked appointment can be performed (this one is ${appt.status}).` }
  const machine = db.equipment.find(e => e.equipment_id === s.equipment_id)
  if (machine.status !== 'active' || blockingMaintenance(db, machine.equipment_id, s.study_date || today()))
    return { ok: false, error: `${machine.name} is not available (maintenance/retired), so this study cannot be performed on it now.` }
  const study = { study_id: nextId(db.studies, 'study_id'), status: 'performed', ...s }
  db.studies.push(study)
  appt.status = 'completed'
  const images = uploads.map(u => {
    const image = {
      image_id: nextId(db.images, 'image_id'), study_id: study.study_id,
      file_path: u.file_path, file_format: u.file_format || 'IMG',
      uploaded_at: today(), data_url: u.data_url || '',
    }
    db.images.push(image)
    return image
  })
  const ai = makeAiAnalysis(db, study)
  db.ai_analyses.push(ai)
  return { ok: true, study, images, ai }
}

/** Add more images to an existing study (technician upload). */
export function addStudyImages(db, studyId, uploads) {
  if (!db.studies.some(s => s.study_id === studyId)) return { ok: false, error: 'Study not found.' }
  if (reportOfStudy(db, studyId)?.status === 'final')
    return { ok: false, error: 'The report for this study is final, so its image set is locked.' }
  if (!uploads?.length) return { ok: false, error: 'Choose at least one image to upload.' }
  const images = uploads.map(u => {
    const image = {
      image_id: nextId(db.images, 'image_id'), study_id: studyId,
      file_path: u.file_path, file_format: u.file_format || 'IMG',
      uploaded_at: today(), data_url: u.data_url || '',
    }
    db.images.push(image)
    return image
  })
  return { ok: true, images }
}

/** Doctor writes the report (UNIQUE study_id: 1:1). Draft or final. */
export function createReport(db, r) {
  const studyRow = db.studies.find(s => s.study_id === r.study_id)
  if (!studyRow) return { ok: false, error: 'Study not found.' }
  if (!db.doctors.some(doc => doc.doctor_id === r.doctor_id)) return { ok: false, error: 'Doctor not found.' }
  const assigned = db.appointments.find(a => a.appointment_id === studyRow.appointment_id)?.doctor_id
  if (assigned && assigned !== r.doctor_id)
    return { ok: false, error: 'Only the assigned doctor (the appointment doctor) can report this study.' }
  if (r.status && !['draft', 'final'].includes(r.status)) return { ok: false, error: 'Report status must be draft or final.' }
  if (!r.findings?.trim() || !r.impression?.trim())
    return { ok: false, error: 'Findings and impression are both required.' }
  if (db.reports.some(x => x.study_id === r.study_id))
    return { ok: false, error: 'This study already has a report (one report per study). Edit the existing report instead.' }
  const report = { report_id: nextId(db.reports, 'report_id'), status: 'final', ...r }
  db.reports.push(report)
  const study = db.studies.find(s => s.study_id === r.study_id)
  if (study) study.status = report.status === 'final' ? 'reported' : 'performed'
  return { ok: true, report }
}

/** Edit / finalize the one report of a study. */
export function updateReport(db, reportId, patch, actingDoctorId = null) {
  const report = db.reports.find(r => r.report_id === reportId)
  if (!report) return { ok: false, error: 'Report not found.' }
  if (actingDoctorId && actingDoctorId !== report.doctor_id)
    return { ok: false, error: 'Only the assigned doctor can edit this report.' }
  if (report.status === 'final')
    return { ok: false, error: 'A final report is locked and cannot be edited or reopened.' }
  if (patch.status && !['draft', 'final'].includes(patch.status)) return { ok: false, error: 'Report status must be draft or final.' }
  const nextFindings = patch.findings !== undefined ? patch.findings : report.findings
  const nextImpression = patch.impression !== undefined ? patch.impression : report.impression
  if (!nextFindings?.trim() || !nextImpression?.trim())
    return { ok: false, error: 'Findings and impression are both required.' }
  for (const k of ['findings', 'impression', 'status', 'report_date'])
    if (patch[k] !== undefined) report[k] = patch[k]
  const study = db.studies.find(s => s.study_id === report.study_id)
  if (study) study.status = report.status === 'final' ? 'reported' : 'performed'
  return { ok: true, report }
}

// ============================================================================
// Doctor schedules
// ============================================================================
export function addSchedule(db, doctorId, day, start, end) {
  if (!db.doctors.some(doc => doc.doctor_id === doctorId)) return { ok: false, error: 'Doctor not found.' }
  if (end <= start) return { ok: false, error: 'End time must be after start time.' }
  if (db.doctor_schedules.some(s => s.doctor_id === doctorId && s.day_of_week === Number(day)))
    return { ok: false, error: `Already scheduled on ${DAY_NAMES[day]}s — remove that row first to change it.` }
  const row = { schedule_id: nextId(db.doctor_schedules, 'schedule_id'), doctor_id: doctorId, day_of_week: Number(day), start_time: start, end_time: end }
  db.doctor_schedules.push(row)
  return { ok: true, schedule: row }
}
export function removeSchedule(db, scheduleId) {
  const i = db.doctor_schedules.findIndex(s => s.schedule_id === scheduleId)
  if (i < 0) return { ok: false, error: 'Schedule row not found.' }
  const row = db.doctor_schedules[i]
  const orphaned = db.appointments.filter(a => a.doctor_id === row.doctor_id &&
    a.status === 'booked' && a.appt_date >= today() && dayOfWeek(a.appt_date) === row.day_of_week)
  if (orphaned.length)
    return { ok: false, error: `Cannot remove ${DAY_NAMES[row.day_of_week]}: ${orphaned.length} upcoming booking(s) fall on that day. Reschedule or cancel them first.` }
  db.doctor_schedules.splice(i, 1)
  return { ok: true }
}

// ============================================================================
// Admin CRUD — exam catalog, equipment, users, maintenance, contact inbox
// ============================================================================
export function saveExam(db, f) {
  if (!f.exam_name?.trim()) return { ok: false, error: 'Exam name is required.' }
  if (!(Number(f.price) >= 0)) return { ok: false, error: 'Price must be 0 or more.' }
  if (!MODALITIES.includes(f.modality_type)) return { ok: false, error: `Modality must be one of: ${MODALITIES.join(', ')}.` }
  if (f.duration_min !== undefined && !(Number(f.duration_min) > 0)) return { ok: false, error: 'Duration must be a positive number of minutes.' }
  const row = {
    exam_name: f.exam_name.trim(), modality_type: f.modality_type, body_part: f.body_part || '',
    price: Number(f.price), duration_min: Number(f.duration_min) || 15,
    description: f.description || '', preparation: f.preparation || '',
  }
  if (f.exam_id) {
    const exam = db.exam_catalog.find(x => x.exam_id === f.exam_id)
    if (!exam) return { ok: false, error: 'Exam not found.' }
    Object.assign(exam, row)
    return { ok: true, exam }
  }
  const exam = { exam_id: nextId(db.exam_catalog, 'exam_id'), ...row }
  db.exam_catalog.push(exam)
  return { ok: true, exam }
}
export function deleteExam(db, examId) {
  if (db.appointments.some(a => a.exam_id === examId))
    return { ok: false, error: 'Cannot delete: appointments already use this exam (foreign key). Edit it instead.' }
  db.exam_catalog = db.exam_catalog.filter(x => x.exam_id !== examId)
  return { ok: true }
}

export function saveEquipment(db, f) {
  if (!f.name?.trim()) return { ok: false, error: 'Machine name is required.' }
  if (!MODALITIES.includes(f.modality_type)) return { ok: false, error: `Modality must be one of: ${MODALITIES.join(', ')}.` }
  if (f.status && !['active', 'maintenance', 'retired'].includes(f.status)) return { ok: false, error: 'Status must be active, maintenance or retired.' }
  const row = {
    name: f.name.trim(), modality_type: f.modality_type, manufacturer: f.manufacturer || '',
    model: f.model || '', room_no: f.room_no || '', status: f.status || 'active',
    installed_year: Number(f.installed_year) || new Date().getFullYear(),
  }
  if (f.equipment_id) {
    const eq = db.equipment.find(x => x.equipment_id === f.equipment_id)
    if (!eq) return { ok: false, error: 'Equipment not found.' }
    Object.assign(eq, row)
    return { ok: true, equipment: eq }
  }
  const equipment = { equipment_id: nextId(db.equipment, 'equipment_id'), ...row }
  db.equipment.push(equipment)
  return { ok: true, equipment }
}
export function deleteEquipment(db, equipmentId) {
  if (db.appointments.some(a => a.equipment_id === equipmentId) || db.studies.some(s => s.equipment_id === equipmentId))
    return { ok: false, error: 'Cannot delete: appointments/studies already use this machine (foreign key). Set its status instead.' }
  if (db.maintenance.some(m => m.equipment_id === equipmentId))
    return { ok: false, error: 'Cannot delete: maintenance history exists for this machine (foreign key). Set its status to retired instead.' }
  db.equipment = db.equipment.filter(x => x.equipment_id !== equipmentId)
  return { ok: true }
}

export const DEMO_USERNAMES = ['admin','dr.sara','dr.omar','dr.laila','tech.karim','tech.nour','tech.mina','hana','youssef','mariam','karim.patient','salma','tarek']
export function setUserActive(db, userId, isActive) {
  const user = db.users.find(u => u.user_id === userId)
  if (!user) return { ok: false, error: 'User not found.' }
  if (user.role === 'admin' && !isActive) return { ok: false, error: 'The admin account cannot be deactivated.' }
  user.is_active = isActive
  return { ok: true, user }
}
export function deleteUser(db, userId) {
  const user = db.users.find(u => u.user_id === userId)
  if (!user) return { ok: false, error: 'User not found.' }
  if (DEMO_USERNAMES.includes(user.username))
    return { ok: false, error: 'Seeded accounts cannot be deleted. Deactivate instead.' }
  const profile = profileOf(db, user)
  if (user.role === 'patient' && profile && db.appointments.some(a => a.patient_id === profile.patient_id))
    return { ok: false, error: 'Cannot delete: this patient has appointments (foreign key). Deactivate instead.' }
  if (user.role === 'doctor' && profile && (db.appointments.some(a => a.doctor_id === profile.doctor_id) || db.reports.some(r => r.doctor_id === profile.doctor_id)))
    return { ok: false, error: 'Cannot delete: this doctor has appointments/reports (foreign key). Deactivate instead.' }
  if (user.role === 'technician' && profile && db.studies.some(s => s.technician_id === profile.technician_id))
    return { ok: false, error: 'Cannot delete: this technician performed studies (foreign key). Deactivate instead.' }
  if (profile) {
    const table = PROFILE_TABLE[user.role]
    db[table] = db[table].filter(r => r.user_id !== userId)
  }
  db.chat_sessions.filter(s => s.user_id === userId).forEach(s => {
    db.chat_messages = db.chat_messages.filter(m => m.session_id !== s.session_id)
  })
  db.chat_sessions = db.chat_sessions.filter(s => s.user_id !== userId)
  db.users = db.users.filter(u => u.user_id !== userId)
  return { ok: true }
}

/**
 * Add a maintenance record. In-progress maintenance also flips the machine
 * to status=maintenance (so booking is blocked); finishing it reactivates.
 */
export function addMaintenance(db, f) {
  const eq = db.equipment.find(x => x.equipment_id === Number(f.equipment_id))
  if (!eq) return { ok: false, error: 'Equipment not found.' }
  if (f.status && !['scheduled', 'in_progress', 'done'].includes(f.status))
    return { ok: false, error: 'Maintenance status must be scheduled, in_progress or done.' }
  if (Number(f.cost || 0) < 0) return { ok: false, error: 'Maintenance cost cannot be negative.' }
  if (f.next_due_date && f.maintenance_date && f.next_due_date < f.maintenance_date)
    return { ok: false, error: 'Next due date cannot be before the maintenance date.' }
  const row = {
    maintenance_id: nextId(db.maintenance, 'maintenance_id'), equipment_id: eq.equipment_id,
    maintenance_date: f.maintenance_date || today(), type: f.type || 'Preventive',
    description: f.description || '', cost: Number(f.cost) || 0,
    next_due_date: f.next_due_date || '', status: f.status || 'scheduled',
  }
  db.maintenance.push(row)
  if (row.status === 'in_progress') eq.status = 'maintenance'
  const affectedBookings = db.appointments.filter(a => a.equipment_id === eq.equipment_id &&
    a.status === 'booked' && a.appt_date >= today() &&
    (row.status === 'in_progress' || a.appt_date === row.maintenance_date)).length
  return { ok: true, maintenance: row, affectedBookings }
}
export function setMaintenanceStatus(db, maintenanceId, status) {
  if (!['scheduled', 'in_progress', 'done'].includes(status))
    return { ok: false, error: 'Maintenance status must be scheduled, in_progress or done.' }
  const row = db.maintenance.find(m => m.maintenance_id === maintenanceId)
  if (!row) return { ok: false, error: 'Maintenance record not found.' }
  row.status = status
  const eq = db.equipment.find(x => x.equipment_id === row.equipment_id)
  if (eq) {
    if (status === 'in_progress') eq.status = 'maintenance'
    if (status === 'done' && eq.status === 'maintenance' &&
        !db.maintenance.some(m => m.equipment_id === eq.equipment_id && m.status === 'in_progress'))
      eq.status = 'active' // only reactivate from maintenance; retired stays retired
  }
  return { ok: true, maintenance: row }
}

export function addContactMessage(db, f) {
  if (!f.sender_name?.trim() || !f.sender_email?.trim() || !f.message?.trim())
    return { ok: false, error: 'Name, email and message are required.' }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.sender_email.trim())) return { ok: false, error: 'Enter a valid email address.' }
  const row = {
    message_id: nextId(db.contact_messages, 'message_id'), sender_name: f.sender_name.trim(),
    sender_email: f.sender_email.trim(), subject: f.subject || '(no subject)',
    message: f.message.trim(), sent_at: today(), status: 'unread',
  }
  db.contact_messages.push(row)
  return { ok: true, message: row }
}
export function setContactStatus(db, messageId, status) {
  if (!['unread', 'read', 'resolved'].includes(status)) return { ok: false, error: 'Status must be unread, read or resolved.' }
  const row = db.contact_messages.find(m => m.message_id === messageId)
  if (!row) return { ok: false, error: 'Message not found.' }
  row.status = status
  return { ok: true, message: row }
}

// ============================================================================
// Statistics for the admin dashboard — all computed live from the tables
// ============================================================================
export function computeStats(db) {
  const priceOf = a => examOf(db, a)?.price ?? 0
  const billable = db.appointments.filter(a => a.status !== 'cancelled')
  const countBy = (rows, keyFn) => rows.reduce((acc, r) => {
    const k = keyFn(r); acc[k] = (acc[k] ?? 0) + 1; return acc
  }, {})
  const trend = {}
  for (const a of db.appointments.filter(x => x.status !== 'cancelled')) trend[a.appt_date] = (trend[a.appt_date] ?? 0) + 1
  return {
    patients: db.patients.length, doctors: db.doctors.length, technicians: db.technicians.length,
    appointments: db.appointments.length, studies: db.studies.length, reports: db.reports.length,
    finalReports: db.reports.filter(r => r.status === 'final').length,
    pendingReports: pendingStudies(db).length,
    revenue: billable.reduce((s, a) => s + priceOf(a), 0),
    completedRevenue: db.appointments.filter(a => a.status === 'completed').reduce((s, a) => s + priceOf(a), 0),
    byStatus: countBy(db.appointments, a => a.status),
    byModality: countBy(billable, a => examOf(db, a)?.modality_type ?? '—'),
    revenueByModality: billable.reduce((acc, a) => {
      const m = examOf(db, a)?.modality_type ?? '—'; acc[m] = (acc[m] ?? 0) + priceOf(a); return acc
    }, {}),
    aiPriority: countBy(db.ai_analyses, a => a.priority),
    equipmentUsage: db.equipment.map(e => ({ name: e.name, modality: e.modality_type, status: e.status, usage: usageCount(db, e.equipment_id) })),
    bookingsTrend: Object.entries(trend).sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count })),
    maintenanceCost: db.maintenance.reduce((s, m) => s + (m.cost || 0), 0),
    openMaintenance: db.maintenance.filter(m => m.status !== 'done').length,
    unreadContacts: db.contact_messages.filter(m => m.status === 'unread').length,
    tableCounts: TABLES.map(t => ({ table: t, rows: db[t].length })),
  }
}

// ============================================================================
// Chatbot — rule-based, but answers from LIVE database data.
// Information only; it never diagnoses.
// ============================================================================
export function assistantReply(text, db = null, user = null) {
  const t = String(text).toLowerCase()
  const money = n => `${Number(n).toLocaleString()} EGP`
  if (db) {
    // Doctor asking about their reporting queue.
    if (user?.role === 'doctor' && (t.includes('pending') || t.includes('queue') || t.includes('report'))) {
      const doc = profileOf(db, user)
      const queue = pendingStudies(db, doc?.doctor_id)
      const crit = queue.filter(s => aiOfStudy(db, s.study_id)?.priority === 'critical').length
      return queue.length
        ? `You have ${queue.length} assigned study(ies) waiting for a final report${crit ? `, including ${crit} flagged critical by the AI assist` : ''}. Open Pending Studies in your dashboard — critical cases are listed first.`
        : 'Your reporting queue is clear — no assigned studies are waiting for a final report.'
    }
    // Generic modality question with several exams: list them, don't guess.
    const modalityHit = MODALITIES.find(m => t.includes(m.toLowerCase()))
    const namedExam = db.exam_catalog.find(x => t.includes(x.exam_name.toLowerCase()))
    if (modalityHit && !namedExam && (t.includes('prepar') || t.includes('fast') || t.includes('price') || t.includes('cost') || t.includes('much'))) {
      const options = db.exam_catalog.filter(x => x.modality_type === modalityHit)
      if (options.length > 1)
        return `Preparation and price depend on the exact ${modalityHit} exam: ` +
          options.map(x => `${x.exam_name} (${money(x.price)} — ${x.preparation})`).join(' ') +
          ' Tell me the exact exam name and I will give you its preparation.'
    }
    // Price of a named exam / modality, read from exam_catalog.
    const exam = db.exam_catalog.find(x =>
      t.includes(x.exam_name.toLowerCase()) ||
      (t.includes(x.modality_type.toLowerCase()) && (t.includes('price') || t.includes('cost') || t.includes('much') || t.includes('prepar') || t.includes('fast'))))
    if ((t.includes('price') || t.includes('cost') || t.includes('much')) && exam)
      return `${exam.exam_name} costs ${money(exam.price)} and takes about ${exam.duration_min} minutes. Preparation: ${exam.preparation}`
    if ((t.includes('prepar') || t.includes('fast') || t.includes('eat') || t.includes('before')) && exam)
      return `Preparation for ${exam.exam_name}: ${exam.preparation} It costs ${money(exam.price)} and takes about ${exam.duration_min} minutes.`
    if (t.includes('price') || t.includes('cost') || t.includes('much')) {
      const list = db.exam_catalog.map(x => `${x.exam_name}: ${money(x.price)}`).join('; ')
      return `Current exam prices from our catalog — ${list}.`
    }
    // Doctor schedules from doctor_schedules.
    const doctor = db.doctors.find(doc =>
      t.includes(doc.full_name.replace('Dr. ', '').toLowerCase()) ||
      t.includes((doc.full_name.split(' ')[1] ?? '').toLowerCase()) && doc.full_name.split(' ')[1])
    if (doctor && (t.includes('when') || t.includes('work') || t.includes('schedule') || t.includes('hour') || t.includes('day'))) {
      const rows = db.doctor_schedules.filter(s => s.doctor_id === doctor.doctor_id)
        .map(s => `${DAY_NAMES[s.day_of_week]} ${s.start_time}–${s.end_time}`).join(', ')
      return `${doctor.full_name} (${doctor.specialization}) works: ${rows}. Bookings must fall inside these hours.`
    }
    if (t.includes('doctor') || t.includes('radiologist')) {
      const list = db.doctors.map(doc => `${doc.full_name} — ${doc.specialization}`).join('; ')
      return `Our radiologists: ${list}. Ask me when a specific doctor works, e.g. "When does Dr. Sara work?"`
    }
    // Report readiness for the signed-in patient, from studies/reports.
    if ((t.includes('result') || t.includes('report') || t.includes('ready')) && user?.role === 'patient') {
      const patient = profileOf(db, user)
      const myAppts = db.appointments.filter(a => a.patient_id === patient?.patient_id)
      const myStudies = db.studies.filter(s => myAppts.some(a => a.appointment_id === s.appointment_id))
      const ready = myStudies.filter(s => reportOfStudy(db, s.study_id)?.status === 'final').length
      const waiting = myStudies.length - ready
      if (!myStudies.length) return 'You have no performed studies yet. After your scan, the doctor report will appear under My Reports.'
      return `You have ${ready} final report(s) ready under My Reports${waiting ? `, and ${waiting} study(ies) still waiting for the doctor report` : ''}.`
    }
    if (t.includes('machine') || t.includes('equipment') || t.includes('scanner')) {
      const list = db.equipment.map(e => `${e.name} (${e.modality_type}, ${e.room_no}, ${e.status})`).join('; ')
      return `Our machines: ${list}. Machines under maintenance cannot be booked.`
    }
  }
  if (t.includes('fast') || t.includes('eat') || t.includes('prepar'))
    return 'Preparation depends on the exam: contrast CT and abdominal ultrasound usually need 6 hours of fasting; MRI needs all metal removed. Each exam in the catalog lists its exact preparation — ask me about a specific exam, e.g. "How do I prepare for MRI Brain?"'
  if (t.includes('book') || t.includes('appointment') || t.includes('slot'))
    return 'To book: sign in as a patient, open Book Appointment, choose an exam, then a doctor and date — only free time slots inside the doctor working hours are shown. The price is shown before you confirm, and double bookings are rejected automatically.'
  if (t.includes('result') || t.includes('report'))
    return 'After the technician performs your study, an AI-assist record is created and the doctor writes the report. You will find final reports under My Reports in your patient account, with a print view.'
  if (t.includes('mri'))
    return 'For MRI, remove all metal objects and tell the technician about any implants or pacemakers before the scan.'
  if (t.includes('cancel') || t.includes('reschedule') || t.includes('change'))
    return 'You can cancel or reschedule a booked appointment from My Appointments. Cancelling frees the doctor and machine slot immediately.'
  if (t.includes('hello') || t.includes('hi ') || t === 'hi')
    return 'Hello! Ask me about exam prices, preparation, doctor schedules, booking, or whether your report is ready.'
  return 'I can help with booking, exam prices, preparation, doctor schedules and reports — try "How much is MRI Brain?", "When does Dr. Sara work?" or "Is my report ready?". For medical questions about your condition, please ask your doctor directly.'
}

/** Store a chat exchange in chat_sessions/chat_messages; returns the reply.
 *  `precomputedReply` is used when the Meta Model API answered server-side;
 *  without it the offline rule-based assistantReply answers from live rows. */
export function sendChatMessage(db, user, text, precomputedReply = null) {
  let session = db.chat_sessions.find(s => s.user_id === user.user_id)
  if (!session) {
    session = { session_id: nextId(db.chat_sessions, 'session_id'), user_id: user.user_id, topic: 'General help', started_at: today() }
    db.chat_sessions.push(session)
  }
  const reply = precomputedReply?.trim() ? precomputedReply.trim() : assistantReply(text, db, user)
  db.chat_messages.push({ message_id: nextId(db.chat_messages, 'message_id'), session_id: session.session_id, sender: 'user', message_text: text, sent_at: today() })
  db.chat_messages.push({ message_id: nextId(db.chat_messages, 'message_id'), session_id: session.session_id, sender: 'assistant', message_text: reply, sent_at: today() })
  return { ok: true, reply, session }
}
