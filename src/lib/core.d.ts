export type Row = Record<string, any>
export type DB = Record<string, Row[]>
export const TABLES: string[]
export const DAY_NAMES: string[]
export function seed(): DB
export function dayOfWeek(dateStr: string): number
export function usageCount(db: DB, equipmentId: number): number
export function validateBooking(db: DB, b: Row): { ok: boolean; error?: string; exam?: Row; doctor?: Row; equipment?: Row; patient?: Row }
export function bookAppointment(db: DB, b: Row): { ok: boolean; error?: string; appointment?: Row; price?: number }
export function createStudy(db: DB, s: Row): { ok: boolean; error?: string; study?: Row }
export function createReport(db: DB, r: Row): { ok: boolean; error?: string; report?: Row }
export function assistantReply(text: string): string
export function nextId(rows: Row[], key: string): number
