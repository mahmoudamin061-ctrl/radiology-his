// ============================================================================
// Remote data layer — Supabase Postgres is the ONLY source of truth.
// App.tsx keeps the familiar in-memory `db` shape (16 tables) so every screen
// stays unchanged, but rows are loaded from Postgres under RLS and every
// mutation is written back with a diff sync. Nothing is persisted to
// localStorage (Supabase Auth keeps only its own session token there).
// ============================================================================
import { supabase } from './supabase'
import { TABLES } from './core'

export const PK: Record<string, string> = {
  users: 'user_id', patients: 'patient_id', doctors: 'doctor_id',
  technicians: 'technician_id', equipment: 'equipment_id',
  appointments: 'appointment_id', studies: 'study_id', images: 'image_id',
  reports: 'report_id', contact_messages: 'message_id',
  ai_analyses: 'analysis_id', chat_sessions: 'session_id',
  chat_messages: 'message_id', maintenance: 'maintenance_id',
  exam_catalog: 'exam_id', doctor_schedules: 'schedule_id',
}
// Insert parents before children; delete in reverse.
const INSERT_ORDER = [
  'users', 'patients', 'doctors', 'technicians', 'equipment', 'exam_catalog',
  'doctor_schedules', 'appointments', 'studies', 'images', 'reports',
  'ai_analyses', 'maintenance', 'chat_sessions', 'chat_messages', 'contact_messages',
]
// Foreign-key column -> referenced table, for remapping temporary client ids
// to the identity values Postgres assigns on insert.
const FK_TABLE: Record<string, string> = {
  user_id: 'users', patient_id: 'patients', doctor_id: 'doctors',
  technician_id: 'technicians', equipment_id: 'equipment', exam_id: 'exam_catalog',
  appointment_id: 'appointments', study_id: 'studies', session_id: 'chat_sessions',
}
// Tables whose writes are owned by server/RPC flows, never by diff sync:
// users (Auth + admin API), chat_* (api/chat stores server-side).
const SYNC_SKIP = new Set(['chat_sessions', 'chat_messages'])
const NEVER_WRITE = new Set(['password', 'auth_id', 'appt_range', 'signed_url'])

export const emptyDb = (): any => Object.fromEntries(TABLES.map(t => [t, []]))

const cleanRow = (table: string, row: any, forInsert: boolean) => {
  const out: any = {}
  for (const [k, v] of Object.entries(row)) {
    if (NEVER_WRITE.has(k)) continue
    if (forInsert && k === PK[table]) continue // identity column assigns it
    if (table === 'appointments' && k === 'duration_min') continue // trigger snapshot
    if (v === '' && (k.endsWith('_at') || k.endsWith('_date') || k === 'date_of_birth')) { out[k] = null; continue }
    out[k] = v
  }
  return out
}

/** Load every table RLS allows this session to see, plus public stats and
 *  (for patients) busy-slot intervals that carry no other patient's data. */
export async function loadRemoteDb(): Promise<any> {
  if (!supabase) throw new Error('Supabase is not configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).')
  const db = emptyDb()
  // Equipment + maintenance are admin+technician only: do not even request
  // them for visitor/patient/doctor sessions (RLS also blocks them).
  const { data: authData } = await supabase.auth.getUser()
  let role: string | null = null
  if (authData?.user) {
    const me = await supabase.from('users').select('role').eq('auth_id', authData.user.id).maybeSingle()
    role = me.data?.role ?? null
  }
  const canSeeEquipment = role === 'admin' || role === 'technician'
  const results = await Promise.all(TABLES.map(t =>
    (t === 'equipment' || t === 'maintenance') && !canSeeEquipment
      ? Promise.resolve({ data: [], error: null })
      : supabase!.from(t).select('*')))
  results.forEach((r, i) => {
    // A table the role cannot read at all returns an error/empty under RLS;
    // only surface errors for the public catalog tables.
    if (r.error && ['exam_catalog', 'doctors', 'doctor_schedules'].includes(TABLES[i])) {
      throw new Error(`Could not load ${TABLES[i]}: ${r.error.message}`)
    }
    db[TABLES[i]] = (r.data ?? []).map(normalizeRow)
  })
  // Public headline counts without exposing patient rows.
  const stats = await supabase.rpc('public_stats')
  if (!stats.error) db.public_stats = stats.data
  // Busy intervals for the next 90 days (doctor/machine/time only).
  const from = new Date(); const to = new Date(Date.now() + 90 * 864e5)
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const busy = await supabase.rpc('busy_slots_range', { p_from: iso(from), p_to: iso(to) })
  db.busy_appointments = busy.error ? [] : (busy.data ?? []).map((b: any) => ({
    appointment_id: `busy-${b.doctor_id}-${b.equipment_id}-${b.appt_date}-${b.appt_time}`,
    doctor_id: b.doctor_id, equipment_id: b.equipment_id, exam_id: b.exam_id ?? null,
    appt_date: b.appt_date, appt_time: String(b.appt_time).slice(0, 5),
    duration_min: b.duration_min, status: 'booked',
  }))
  // Signed URLs for private scan files (1 hour), where RLS allows reading.
  await Promise.all(db.images.map(async (img: any) => {
    if (img.file_path?.startsWith('studies/')) {
      const { data } = await supabase!.storage.from('scans').createSignedUrl(img.file_path, 3600)
      if (data?.signedUrl) img.signed_url = data.signedUrl
    }
  }))
  return db
}

function normalizeRow(row: any) {
  const out = { ...row }
  for (const k of ['appt_time', 'start_time', 'end_time']) {
    if (typeof out[k] === 'string') out[k] = out[k].slice(0, 5)
  }
  for (const k of ['price', 'cost', 'confidence']) {
    if (out[k] != null) out[k] = Number(out[k])
  }
  return out
}

/**
 * Write the difference between prev and next back to Postgres.
 * New rows are inserted without their temporary client PK; the identity
 * value Postgres returns is remapped into `next` (and its FK references).
 * Throws on the first database/RLS error so App can reload the truth.
 */
export async function syncDiff(prev: any, next: any): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const remap = new Map<string, number>() // "table:tempId" -> real id
  const remapRow = (table: string, row: any) => {
    const out = { ...row }
    for (const [col, ref] of Object.entries(FK_TABLE)) {
      const key = `${ref}:${out[col]}`
      if (out[col] != null && remap.has(key)) out[col] = remap.get(key)
    }
    return out
  }

  // Inserts (parents first).
  for (const table of INSERT_ORDER) {
    if (SYNC_SKIP.has(table) || table === 'users') continue
    const pk = PK[table]
    const prevIds = new Set((prev[table] ?? []).map((r: any) => r[pk]))
    for (const row of next[table] ?? []) {
      if (prevIds.has(row[pk])) continue
      const payload = cleanRow(table, remapRow(table, row), true)
      if (table === 'contact_messages') {
        // Visitors may insert but not read back (RLS), so no RETURNING.
        const { error } = await supabase.from(table).insert(payload)
        if (error) throw new Error(error.message)
        continue
      }
      const { data, error } = await supabase.from(table).insert(payload).select().single()
      if (error) throw new Error(error.message)
      remap.set(`${table}:${row[pk]}`, data[pk])
      row[pk] = data[pk]
    }
  }
  // Apply id remaps to FK references inside next.
  for (const table of INSERT_ORDER) {
    next[table] = (next[table] ?? []).map((r: any) => remapRow(table, r))
  }

  // Updates (changed fields only).
  for (const table of INSERT_ORDER) {
    if (SYNC_SKIP.has(table)) continue
    const pk = PK[table]
    const prevById: Map<any, any> = new Map((prev[table] ?? []).map((r: any) => [r[pk], r]))
    for (const row of next[table] ?? []) {
      const before = prevById.get(row[pk]) ?? prevById.get([...remap.entries()].find(([, v]) => v === row[pk])?.[0]?.split(':')[1])
      if (!before) continue
      const patch: any = {}
      for (const [k, v] of Object.entries(cleanRow(table, row, false))) {
        if (k === pk || table === 'users') continue
        if (JSON.stringify(before[k] ?? null) !== JSON.stringify(v ?? null)) patch[k] = v
      }
      if (!Object.keys(patch).length) continue
      const { error } = await supabase.from(table).update(patch).eq(pk, row[pk])
      if (error) throw new Error(error.message)
    }
  }

  // Deletes (children first). users/chat deletes go through server flows.
  for (const table of [...INSERT_ORDER].reverse()) {
    if (SYNC_SKIP.has(table) || table === 'users') continue
    const pk = PK[table]
    const nextIds = new Set((next[table] ?? []).map((r: any) => r[pk]))
    for (const row of prev[table] ?? []) {
      if (nextIds.has(row[pk])) continue
      const { error } = await supabase.from(table).delete().eq(pk, row[pk])
      if (error) throw new Error(error.message)
    }
  }
}
