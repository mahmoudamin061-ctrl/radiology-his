// Type declarations for the plain-JS data layer (core.js).
// Rows are intentionally loose records: the demo DB mirrors SQL tables.
export type Row = Record<string, any>
export type DB = Record<string, Row[]>
export type Result = { ok: boolean; error?: string; [key: string]: any }
export const TABLES: string[]
export const MODALITIES: string[]
export const AI_PRIORITIES: string[]
export const DAY_NAMES: string[]
export const DEMO_USERNAMES: string[]
export function seed(): DB
export function today(): string
export function dayOfWeek(dateStr: string): number
export function nextId(rows: Row[], key: string): number
export function usageCount(db: DB, equipmentId: number): number
export function patientOfAppointment(db: DB, appt: Row): Row | undefined
export function examOf(db: DB, appt: Row): Row | undefined
export function aiOfStudy(db: DB, studyId: number): Row | undefined
export function reportOfStudy(db: DB, studyId: number): Row | undefined
export function imagesOfStudy(db: DB, studyId: number): Row[]
export function pendingStudies(db: DB, doctorId?: number | null): Row[]
export function loginUser(db: DB, username: string, password: string): Result
export function registerPatient(db: DB, fields: Row): Result
export function createStaff(db: DB, fields: Row): Result
export function profileOf(db: DB, user: Row | null): Row | null
export function updateProfile(db: DB, userId: number, fields: Row): Result
export function changePassword(db: DB, userId: number, current: string, next: string): Result
export function blockingMaintenance(db: DB, equipmentId: number, dateStr: string): Row | undefined
export function validateBooking(db: DB, b: Row, excludeAppointmentId?: number | null): Result
export function bookAppointment(db: DB, b: Row): Result
export function availableSlots(db: DB, doctorId: number, dateStr: string, equipmentId?: number | null, durationMin?: number, excludeAppointmentId?: number | null): Row[]
export function cancelAppointment(db: DB, appointmentId: number): Result
export function rescheduleAppointment(db: DB, appointmentId: number, patch: Row): Result
export function makeAiAnalysis(db: DB, study: Row): Row
export function createStudy(db: DB, s: Row, uploads?: Row[]): Result
export function addStudyImages(db: DB, studyId: number, uploads: Row[]): Result
export function createReport(db: DB, r: Row): Result
export function updateReport(db: DB, reportId: number, patch: Row, actingDoctorId?: number | null): Result
export function addSchedule(db: DB, doctorId: number, day: number, start: string, end: string): Result
export function removeSchedule(db: DB, scheduleId: number): Result
export function saveExam(db: DB, fields: Row): Result
export function deleteExam(db: DB, examId: number): Result
export function saveEquipment(db: DB, fields: Row): Result
export function deleteEquipment(db: DB, equipmentId: number): Result
export function setUserActive(db: DB, userId: number, isActive: boolean): Result
export function deleteUser(db: DB, userId: number): Result
export function addMaintenance(db: DB, fields: Row): Result
export function setMaintenanceStatus(db: DB, maintenanceId: number, status: string): Result
export function addContactMessage(db: DB, fields: Row): Result
export function setContactStatus(db: DB, messageId: number, status: string): Result
export function computeStats(db: DB): Row
export function assistantReply(text: string, db?: DB | null, user?: Row | null): string
export function sendChatMessage(db: DB, user: Row, text: string, precomputedReply?: string | null): Result
