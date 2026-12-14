-- Radiology HIS — demo seed data for Postgres/Supabase (sample data only).
-- Run AFTER 0001_schema.sql in the Supabase SQL editor.
-- Dates are the sample week generated with the app seed; doctor-hours and
-- maintenance triggers pass because every appointment sits inside its
-- doctor's schedule. Demo passwords are plain text in this seed only —
-- hash passwords (or use Supabase Auth) before any real deployment.

-- users (13 rows)
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (1, 'admin', 'admin@radiology.demo', 'admin123', 'admin', true, '2026-09-15');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (2, 'dr.sara', 'sara@radiology.demo', 'doctor123', 'doctor', true, '2026-09-25');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (3, 'dr.omar', 'omar@radiology.demo', 'doctor123', 'doctor', true, '2026-09-25');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (4, 'tech.karim', 'karim@radiology.demo', 'tech123', 'technician', true, '2026-10-05');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (5, 'tech.nour', 'nour@radiology.demo', 'tech123', 'technician', true, '2026-10-05');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (6, 'hana', 'hana@patient.demo', 'patient123', 'patient', true, '2026-10-15');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (7, 'youssef', 'youssef@patient.demo', 'patient123', 'patient', true, '2026-10-20');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (8, 'mariam', 'mariam@patient.demo', 'patient123', 'patient', true, '2026-11-04');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (9, 'dr.laila', 'laila@radiology.demo', 'doctor123', 'doctor', true, '2026-10-10');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (10, 'tech.mina', 'mina@radiology.demo', 'tech123', 'technician', true, '2026-10-25');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (11, 'karim.patient', 'karim@patient.demo', 'patient123', 'patient', true, '2026-11-09');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (12, 'salma', 'salma@patient.demo', 'patient123', 'patient', true, '2026-11-19');
insert into users (user_id, username, email, password, role, is_active, created_at) overriding system value values (13, 'tarek', 'tarek@patient.demo', 'patient123', 'patient', false, '2026-11-24');

-- patients (6 rows)
insert into patients (patient_id, user_id, full_name, date_of_birth, gender, phone, blood_type, address, allergies, emergency_contact) overriding system value values (1, 6, 'Hana Adel', '1998-04-12', 'F', '0100 111 2233', 'O+', 'Nasr City, Cairo', 'None known', 'Mother — 0100 999 8877');
insert into patients (patient_id, user_id, full_name, date_of_birth, gender, phone, blood_type, address, allergies, emergency_contact) overriding system value values (2, 7, 'Youssef Samy', '1990-09-03', 'M', '0100 444 5566', 'A+', 'Maadi, Cairo', 'Penicillin', 'Brother — 0111 333 2211');
insert into patients (patient_id, user_id, full_name, date_of_birth, gender, phone, blood_type, address, allergies, emergency_contact) overriding system value values (3, 8, 'Mariam Khaled', '2005-01-27', 'F', '0100 777 8899', 'B-', 'Dokki, Giza', 'None known', 'Father — 0122 555 4433');
insert into patients (patient_id, user_id, full_name, date_of_birth, gender, phone, blood_type, address, allergies, emergency_contact) overriding system value values (4, 11, 'Karim Nasser', '1985-06-18', 'M', '0100 222 3344', 'AB+', 'Heliopolis, Cairo', 'Contrast dye — mild reaction 2022', 'Wife — 0100 666 7788');
insert into patients (patient_id, user_id, full_name, date_of_birth, gender, phone, blood_type, address, allergies, emergency_contact) overriding system value values (5, 12, 'Salma Ibrahim', '1993-11-30', 'F', '0100 888 9900', 'O-', 'Zamalek, Cairo', 'None known', 'Husband — 0111 777 6655');
insert into patients (patient_id, user_id, full_name, date_of_birth, gender, phone, blood_type, address, allergies, emergency_contact) overriding system value values (6, 13, 'Tarek Aziz', '1978-02-14', 'M', '0100 333 4455', 'A-', 'Mohandessin, Giza', 'Latex', 'Son — 0122 111 0099');

-- doctors (3 rows)
insert into doctors (doctor_id, user_id, full_name, specialization, license_no, phone, bio) overriding system value values (1, 2, 'Dr. Sara Nabil', 'Diagnostic Radiology', 'MED-EG-1042', '0111 222 3344', 'Diagnostic radiologist focusing on CT and chest imaging.');
insert into doctors (doctor_id, user_id, full_name, specialization, license_no, phone, bio) overriding system value values (2, 3, 'Dr. Omar Fathy', 'Interventional Radiology', 'MED-EG-1187', '0111 555 6677', 'Interventional radiologist; image-guided procedures and abdominal imaging.');
insert into doctors (doctor_id, user_id, full_name, specialization, license_no, phone, bio) overriding system value values (3, 9, 'Dr. Laila Hassan', 'Breast & Women Imaging', 'MED-EG-1210', '0111 888 9900', 'Mammography and ultrasound specialist.');

-- technicians (3 rows)
insert into technicians (technician_id, user_id, full_name, shift, phone, certification) overriding system value values (1, 4, 'Karim Adel', 'Morning', '0122 333 4455', 'CT & X-Ray certified');
insert into technicians (technician_id, user_id, full_name, shift, phone, certification) overriding system value values (2, 5, 'Nour El Din', 'Evening', '0122 666 7788', 'MRI safety certified');
insert into technicians (technician_id, user_id, full_name, shift, phone, certification) overriding system value values (3, 10, 'Mina George', 'Morning', '0122 999 0011', 'Ultrasound & Mammography');

-- equipment (7 rows)
insert into equipment (equipment_id, name, modality_type, manufacturer, model, room_no, status, installed_year) overriding system value values (1, 'CT Scanner 1', 'CT', 'Siemens', 'SOMATOM go.Now', 'R-101', 'active', 2021);
insert into equipment (equipment_id, name, modality_type, manufacturer, model, room_no, status, installed_year) overriding system value values (2, 'MRI Unit 1', 'MRI', 'GE Healthcare', 'SIGNA Explorer 1.5T', 'R-102', 'active', 2020);
insert into equipment (equipment_id, name, modality_type, manufacturer, model, room_no, status, installed_year) overriding system value values (3, 'X-Ray Room 1', 'X-Ray', 'Philips', 'DigitalDiagnost C90', 'R-103', 'active', 2019);
insert into equipment (equipment_id, name, modality_type, manufacturer, model, room_no, status, installed_year) overriding system value values (4, 'Ultrasound 1', 'Ultrasound', 'Canon', 'Aplio a550', 'R-104', 'maintenance', 2022);
insert into equipment (equipment_id, name, modality_type, manufacturer, model, room_no, status, installed_year) overriding system value values (5, 'CT Scanner 2', 'CT', 'Canon', 'Aquilion Lightning', 'R-105', 'active', 2023);
insert into equipment (equipment_id, name, modality_type, manufacturer, model, room_no, status, installed_year) overriding system value values (6, 'Mammography Unit 1', 'Mammography', 'Hologic', 'Selenia Dimensions', 'R-106', 'active', 2021);
insert into equipment (equipment_id, name, modality_type, manufacturer, model, room_no, status, installed_year) overriding system value values (7, 'Ultrasound 2', 'Ultrasound', 'GE Healthcare', 'LOGIQ P9', 'R-107', 'active', 2024);

-- exam_catalog (11 rows)
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (1, 'CT Head without contrast', 'CT', 'Head', 1800, 20, 'Brain CT for headache and trauma assessment.', 'No fasting needed. Remove metal hair accessories.');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (2, 'CT Abdomen & Pelvis with contrast', 'CT', 'Abdomen', 3200, 30, 'Contrast-enhanced abdominal imaging.', 'Fast 6 hours. Tell staff about contrast allergy or kidney problems.');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (3, 'MRI Brain', 'MRI', 'Brain', 4500, 45, 'Detailed brain MRI sequences.', 'Remove all metal. Tell staff about implants or pacemakers.');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (4, 'MRI Lumbar Spine', 'MRI', 'Lumbar spine', 4200, 40, 'Lower-back disc and nerve assessment.', 'Remove all metal. Wear comfortable clothes without zips.');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (5, 'Chest X-Ray PA', 'X-Ray', 'Chest', 450, 10, 'Standard frontal chest radiograph.', 'Remove necklaces and metal from the chest area.');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (6, 'Abdominal Ultrasound', 'Ultrasound', 'Abdomen', 900, 25, 'Liver, gallbladder, kidneys and spleen.', 'Fast 6 hours (water is allowed).');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (7, 'CT Chest with contrast', 'CT', 'Chest', 2900, 25, 'Chest CT for lung and mediastinum assessment.', 'Fast 4 hours. Tell staff about contrast allergy.');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (8, 'MRI Knee', 'MRI', 'Knee', 3800, 35, 'Meniscus, ligaments and cartilage assessment.', 'Remove all metal. Tell staff about implants.');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (9, 'Screening Mammography', 'Mammography', 'Breast', 1200, 20, 'Bilateral screening mammogram.', 'No deodorant or powder on the day. Bring previous mammograms if available.');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (10, 'Pelvic Ultrasound', 'Ultrasound', 'Pelvis', 850, 25, 'Uterus and ovaries / prostate assessment.', 'Drink 1 litre of water 1 hour before; do not empty your bladder.');
insert into exam_catalog (exam_id, exam_name, modality_type, body_part, price, duration_min, description, preparation) overriding system value values (11, 'X-Ray Hand', 'X-Ray', 'Hand', 350, 10, 'Hand bones and joints, two views.', 'Remove rings and bracelets from the hand.');

-- doctor_schedules (7 rows)
insert into doctor_schedules (schedule_id, doctor_id, day_of_week, start_time, end_time) overriding system value values (1, 1, 1, '09:00', '13:00');
insert into doctor_schedules (schedule_id, doctor_id, day_of_week, start_time, end_time) overriding system value values (2, 1, 3, '09:00', '13:00');
insert into doctor_schedules (schedule_id, doctor_id, day_of_week, start_time, end_time) overriding system value values (3, 2, 2, '10:00', '14:00');
insert into doctor_schedules (schedule_id, doctor_id, day_of_week, start_time, end_time) overriding system value values (4, 2, 4, '10:00', '14:00');
insert into doctor_schedules (schedule_id, doctor_id, day_of_week, start_time, end_time) overriding system value values (5, 3, 0, '09:00', '12:00');
insert into doctor_schedules (schedule_id, doctor_id, day_of_week, start_time, end_time) overriding system value values (6, 3, 2, '09:00', '12:00');
insert into doctor_schedules (schedule_id, doctor_id, day_of_week, start_time, end_time) overriding system value values (7, 1, 6, '10:00', '12:00');

-- appointments (14 rows)
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (1, 1, 1, 1, 1, '2026-12-16', '09:00', 'Persistent headache', 'booked');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (2, 2, 1, 2, 4, '2026-12-16', '10:00', 'Lower back pain', 'booked');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (3, 3, 2, 3, 5, '2026-12-15', '10:00', 'Cough follow-up', 'booked');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (4, 1, 1, 3, 5, '2026-12-09', '09:30', 'Chest check', 'completed');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (5, 2, 2, 1, 2, '2026-12-10', '11:00', 'Abdominal pain', 'completed');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (6, 5, 3, 6, 9, '2026-12-15', '09:00', 'Annual screening', 'booked');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (7, 4, 2, 5, 7, '2026-12-15', '12:00', 'Shortness of breath', 'booked');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (8, 1, 3, 7, 10, '2026-12-08', '10:00', 'Pelvic pain', 'completed');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (9, 3, 1, 2, 3, '2026-12-02', '11:00', 'Migraine with aura', 'completed');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (10, 5, 1, 5, 1, '2026-12-23', '09:30', 'Dizziness', 'booked');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (11, 4, 1, 3, 11, '2026-12-09', '10:30', 'Hand injury', 'completed');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (12, 2, 2, 7, 6, '2026-12-03', '12:00', 'Gallbladder follow-up', 'completed');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (13, 6, 2, 1, 2, '2026-12-13', '12:30', 'Cancelled by patient', 'cancelled');
insert into appointments (appointment_id, patient_id, doctor_id, equipment_id, exam_id, appt_date, appt_time, reason, status) overriding system value values (14, 5, 2, 2, 8, '2026-12-10', '13:00', 'Knee pain after football', 'completed');

-- studies (7 rows)
insert into studies (study_id, appointment_id, equipment_id, technician_id, body_part, study_date, status) overriding system value values (1, 4, 3, 1, 'Chest', '2026-12-09', 'reported');
insert into studies (study_id, appointment_id, equipment_id, technician_id, body_part, study_date, status) overriding system value values (2, 5, 1, 2, 'Abdomen', '2026-12-10', 'reported');
insert into studies (study_id, appointment_id, equipment_id, technician_id, body_part, study_date, status) overriding system value values (3, 8, 7, 3, 'Pelvis', '2026-12-08', 'performed');
insert into studies (study_id, appointment_id, equipment_id, technician_id, body_part, study_date, status) overriding system value values (4, 9, 2, 2, 'Brain', '2026-12-02', 'performed');
insert into studies (study_id, appointment_id, equipment_id, technician_id, body_part, study_date, status) overriding system value values (5, 11, 3, 1, 'Hand', '2026-12-09', 'reported');
insert into studies (study_id, appointment_id, equipment_id, technician_id, body_part, study_date, status) overriding system value values (6, 12, 7, 3, 'Abdomen', '2026-12-03', 'reported');
insert into studies (study_id, appointment_id, equipment_id, technician_id, body_part, study_date, status) overriding system value values (7, 14, 2, 2, 'Knee', '2026-12-10', 'performed');

-- images (9 rows)
insert into images (image_id, study_id, file_path, file_format, uploaded_at) overriding system value values (1, 1, 'demo/chest-pa-001.dcm', 'DICOM', '2026-12-09');
insert into images (image_id, study_id, file_path, file_format, uploaded_at) overriding system value values (2, 2, 'demo/ct-abdomen-001.dcm', 'DICOM', '2026-12-10');
insert into images (image_id, study_id, file_path, file_format, uploaded_at) overriding system value values (3, 2, 'demo/ct-abdomen-002.dcm', 'DICOM', '2026-12-10');
insert into images (image_id, study_id, file_path, file_format, uploaded_at) overriding system value values (4, 3, 'demo/pelvic-us-001.png', 'PNG', '2026-12-08');
insert into images (image_id, study_id, file_path, file_format, uploaded_at) overriding system value values (5, 4, 'demo/mri-brain-001.dcm', 'DICOM', '2026-12-02');
insert into images (image_id, study_id, file_path, file_format, uploaded_at) overriding system value values (6, 4, 'demo/mri-brain-002.dcm', 'DICOM', '2026-12-02');
insert into images (image_id, study_id, file_path, file_format, uploaded_at) overriding system value values (7, 5, 'demo/hand-xray-001.dcm', 'DICOM', '2026-12-09');
insert into images (image_id, study_id, file_path, file_format, uploaded_at) overriding system value values (8, 6, 'demo/abdomen-us-001.png', 'PNG', '2026-12-02');
insert into images (image_id, study_id, file_path, file_format, uploaded_at) overriding system value values (9, 7, 'demo/mri-knee-001.dcm', 'DICOM', '2026-12-10');

-- reports (5 rows)
insert into reports (report_id, study_id, doctor_id, findings, impression, report_date, status) overriding system value values (1, 1, 1, 'Lung fields are clear. No focal consolidation. Cardiac silhouette within normal limits.', 'Normal chest radiograph.', '2026-12-09', 'final');
insert into reports (report_id, study_id, doctor_id, findings, impression, report_date, status) overriding system value values (2, 2, 2, 'Liver, spleen and kidneys appear normal. No free fluid. Appendix not dilated.', 'No acute abdominal findings.', '2026-12-10', 'final');
insert into reports (report_id, study_id, doctor_id, findings, impression, report_date, status) overriding system value values (3, 5, 1, 'No fracture. Joint spaces preserved. Soft tissues unremarkable.', 'Normal hand radiograph.', '2026-12-09', 'final');
insert into reports (report_id, study_id, doctor_id, findings, impression, report_date, status) overriding system value values (4, 6, 2, 'Gallbladder contains a 9 mm mobile stone. No wall thickening. CBD not dilated.', 'Cholelithiasis without cholecystitis.', '2026-12-03', 'final');
insert into reports (report_id, study_id, doctor_id, findings, impression, report_date, status) overriding system value values (5, 3, 3, 'Draft — uterus and ovaries visualised; measurements to be confirmed.', 'Draft, pending final review.', '2026-12-13', 'draft');

-- ai_analyses (7 rows)
insert into ai_analyses (analysis_id, study_id, classification, priority, key_findings, confidence, model_name, analyzed_at) overriding system value values (1, 1, 'No acute finding flagged', 'normal', 'No dense opacity pattern detected; image quality acceptable.', 0.91, 'DemoAssist v1 (record only)', '2026-12-07');
insert into ai_analyses (analysis_id, study_id, classification, priority, key_findings, confidence, model_name, analyzed_at) overriding system value values (2, 2, 'Review suggested', 'abnormal', 'Contrast phase adequate; no large mass pattern flagged.', 0.84, 'DemoAssist v1 (record only)', '2026-12-09');
insert into ai_analyses (analysis_id, study_id, classification, priority, key_findings, confidence, model_name, analyzed_at) overriding system value values (3, 3, 'Review suggested', 'abnormal', 'Ovarian volume measurement flagged for doctor confirmation.', 0.77, 'DemoAssist v1 (record only)', '2026-12-11');
insert into ai_analyses (analysis_id, study_id, classification, priority, key_findings, confidence, model_name, analyzed_at) overriding system value values (4, 4, 'Urgent review suggested', 'critical', 'Possible signal abnormality flagged in right frontal region — doctor must verify.', 0.68, 'DemoAssist v1 (record only)', '2026-12-12');
insert into ai_analyses (analysis_id, study_id, classification, priority, key_findings, confidence, model_name, analyzed_at) overriding system value values (5, 5, 'No acute finding flagged', 'normal', 'No cortical break pattern detected.', 0.93, 'DemoAssist v1 (record only)', '2026-12-04');
insert into ai_analyses (analysis_id, study_id, classification, priority, key_findings, confidence, model_name, analyzed_at) overriding system value values (6, 6, 'Review suggested', 'abnormal', 'Echogenic focus with shadowing in gallbladder lumen.', 0.88, 'DemoAssist v1 (record only)', '2026-12-02');
insert into ai_analyses (analysis_id, study_id, classification, priority, key_findings, confidence, model_name, analyzed_at) overriding system value values (7, 7, 'Review suggested', 'abnormal', 'Medial meniscus signal change flagged for doctor confirmation.', 0.81, 'DemoAssist v1 (record only)', '2026-12-10');

-- maintenance (5 rows)
insert into maintenance (maintenance_id, equipment_id, maintenance_date, type, description, cost, next_due_date, status) overriding system value values (1, 1, '2026-11-14', 'Preventive', 'Quarterly calibration and tube check.', 15000, '2027-02-12', 'done');
insert into maintenance (maintenance_id, equipment_id, maintenance_date, type, description, cost, next_due_date, status) overriding system value values (2, 4, '2026-12-12', 'Corrective', 'Probe connector replacement in progress.', 6000, '2027-06-12', 'in_progress');
insert into maintenance (maintenance_id, equipment_id, maintenance_date, type, description, cost, next_due_date, status) overriding system value values (3, 2, '2026-12-28', 'Preventive', 'Helium level check and gradient test.', 20000, '2027-03-28', 'scheduled');
insert into maintenance (maintenance_id, equipment_id, maintenance_date, type, description, cost, next_due_date, status) overriding system value values (4, 3, '2026-10-30', 'Preventive', 'Detector calibration and dose check.', 8000, '2027-01-28', 'done');
insert into maintenance (maintenance_id, equipment_id, maintenance_date, type, description, cost, next_due_date, status) overriding system value values (5, 5, '2027-01-04', 'Preventive', 'Annual service and image-quality phantom test.', 18000, '2027-04-04', 'scheduled');

-- chat_sessions (2 rows)
insert into chat_sessions (session_id, user_id, topic, started_at) overriding system value values (1, 6, 'Preparing for a CT scan', '2026-12-13');
insert into chat_sessions (session_id, user_id, topic, started_at) overriding system value values (2, 2, 'Pending reports', '2026-12-13');

-- chat_messages (2 rows)
insert into chat_messages (message_id, session_id, sender, message_text, sent_at) overriding system value values (1, 1, 'user', 'Do I need to fast before my CT head scan?', '2026-12-13');
insert into chat_messages (message_id, session_id, sender, message_text, sent_at) overriding system value values (2, 1, 'assistant', 'For a CT head without contrast, fasting is usually not required. Please follow any instructions your doctor gave you, and arrive 15 minutes early with your ID.', '2026-12-13');

-- contact_messages (4 rows)
insert into contact_messages (message_id, sender_name, sender_email, subject, message, sent_at, status) overriding system value values (1, 'Ahmed R.', 'ahmed@example.com', 'MRI appointment question', 'Do you have MRI slots on Thursdays?', '2026-12-11', 'unread');
insert into contact_messages (message_id, sender_name, sender_email, subject, message, sent_at, status) overriding system value values (2, 'Nour S.', 'nour@example.com', 'Mammography preparation', 'Is there anything I should avoid before a mammogram?', '2026-12-12', 'read');
insert into contact_messages (message_id, sender_name, sender_email, subject, message, sent_at, status) overriding system value values (3, 'Omar K.', 'omar.k@example.com', 'Insurance', 'Do you accept medical insurance for CT scans?', '2026-12-08', 'resolved');
insert into contact_messages (message_id, sender_name, sender_email, subject, message, sent_at, status) overriding system value values (4, 'Dina M.', 'dina@example.com', 'Report timing', 'How long does a chest X-ray report take?', '2026-12-13', 'unread');


-- Restart every identity sequence past the seeded IDs, so the first
-- auto-generated insert after seeding does not collide with a seeded PK.
do $$
declare
  t text;
  pk text;
begin
  foreach t in array array['users','patients','doctors','technicians','equipment',
    'exam_catalog','doctor_schedules','appointments','studies','images','reports',
    'ai_analyses','maintenance','chat_sessions','chat_messages','contact_messages']
  loop
    pk := case t
      when 'users' then 'user_id' when 'patients' then 'patient_id'
      when 'doctors' then 'doctor_id' when 'technicians' then 'technician_id'
      when 'equipment' then 'equipment_id' when 'exam_catalog' then 'exam_id'
      when 'doctor_schedules' then 'schedule_id' when 'appointments' then 'appointment_id'
      when 'studies' then 'study_id' when 'images' then 'image_id'
      when 'reports' then 'report_id' when 'ai_analyses' then 'analysis_id'
      when 'maintenance' then 'maintenance_id' when 'chat_sessions' then 'session_id'
      when 'chat_messages' then 'message_id' when 'contact_messages' then 'message_id'
    end;
    execute format(
      'select setval(pg_get_serial_sequence(%L, %L), coalesce((select max(%I) from %I), 1))',
      t, pk, pk, t);
  end loop;
end $$;
