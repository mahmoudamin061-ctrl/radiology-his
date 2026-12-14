// ============================================================================
// POST /api/admin — admin-only staff account management (Vercel serverless)
// ----------------------------------------------------------------------------
// The browser can never hold the Supabase service-role key, so creating /
// deleting / (de)activating Supabase Auth accounts happens here, server-side.
//
// Auth model (every request):
//   1. Authorization: Bearer <Supabase JWT> is verified with the ANON client
//      (auth.getUser) — a forged/expired token fails here.
//   2. The caller's public.users row is loaded by auth_id with the SERVICE
//      client; role must be 'admin' and is_active must be true.
// Only then is the requested action run, also with the service client.
//
// Environment (Vercel -> Settings -> Environment Variables, Production):
//   SUPABASE_URL                (or VITE_SUPABASE_URL)
//   SUPABASE_ANON_KEY           (or VITE_SUPABASE_ANON_KEY)
//   SUPABASE_SERVICE_ROLE_KEY   server-only secret; never VITE_-prefixed,
//                               never sent to the browser, never committed.
//
// Actions (JSON body):
//   { action: 'create_staff', role: 'doctor'|'technician'|'admin',
//     full_name, username, email, password,
//     specialization?, license_no?, shift?, certification?, phone? }
//   { action: 'delete_user', user_id }
//   { action: 'set_active', user_id, is_active: boolean }
//
// Responses are JSON: { ok:true, ... } or { ok:false, error, message }.
// Error bodies never contain keys, tokens, passwords, or raw DB messages.
// ============================================================================

import { createClient } from '@supabase/supabase-js'

const STAFF_ROLES = new Set(['doctor', 'technician', 'admin'])
const USERNAME_RE = /^[A-Za-z0-9._-]{3,40}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// ~100 years: Supabase ban_duration has no "forever", this is the documented
// long-ban idiom. 'none' lifts a ban.
const BAN_FOREVER = '876000h'

// --- Abuse hardening, same shape as api/chat.js ------------------------------
const RATE_LIMIT_MAX = 30
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000
const rateBuckets = new Map()

function clientIp(req) {
  const fwd = req.headers?.['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim()
  return req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'unknown'
}

function checkRateLimit(ip, now = Date.now()) {
  const hits = (rateBuckets.get(ip) || []).filter(t => now - t < RATE_LIMIT_WINDOW_MS)
  if (hits.length >= RATE_LIMIT_MAX) { rateBuckets.set(ip, hits); return false }
  hits.push(now); rateBuckets.set(ip, hits)
  if (rateBuckets.size > 5000) rateBuckets.clear()
  return true
}

/** True if Origin/Referer (when present) is this deployment or localhost. */
function isAllowedOrigin(req) {
  const host = req.headers?.host
  const source = req.headers?.origin || req.headers?.referer
  if (!source) return true // non-browser caller; auth + rate limit still apply
  let url
  try { url = new URL(source) } catch { return false }
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return true
  return Boolean(host) && url.host === host
}

function parseBearer(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || ''
  const match = /^Bearer\s+(.+)$/i.exec(String(header).trim())
  return match ? match[1].trim() : ''
}

function envConfig() {
  return {
    url: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
    anonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  }
}

function makeClients(config) {
  const opts = { auth: { persistSession: false, autoRefreshToken: false } }
  return {
    anon: createClient(config.url, config.anonKey, opts),
    service: createClient(config.url, config.serviceKey, opts),
  }
}

// --- Small validation / sanitising helpers (pure, unit-testable) -------------
const clean = (v, max = 200) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : ''

/** Validate a create_staff payload. Returns { value } or { error }. */
function validateCreateStaff(body) {
  const role = clean(body?.role, 20).toLowerCase()
  if (!STAFF_ROLES.has(role)) return { error: 'role must be doctor, technician or admin' }
  const full_name = clean(body?.full_name, 120)
  if (!full_name) return { error: 'full_name is required' }
  const username = clean(body?.username, 40)
  if (!USERNAME_RE.test(username))
    return { error: 'username must be 3-40 characters: letters, digits, dot, dash or underscore' }
  const email = clean(body?.email, 160).toLowerCase()
  if (!EMAIL_RE.test(email)) return { error: 'a valid email is required' }
  const password = typeof body?.password === 'string' ? body.password : ''
  if (password.length < 8 || password.length > 200)
    return { error: 'password must be at least 8 characters' }
  return {
    value: {
      role, full_name, username, email, password,
      specialization: clean(body?.specialization, 120) || null,
      license_no: clean(body?.license_no, 60) || null,
      shift: clean(body?.shift, 60) || null,
      certification: clean(body?.certification, 160) || null,
      phone: clean(body?.phone, 40) || null,
    },
  }
}

function validateUserId(body) {
  const id = Number(body?.user_id)
  return Number.isInteger(id) && id > 0 ? id : null
}

/** Map a Postgres/PostgREST error to a safe public error (no raw message). */
function dbError(error) {
  if (error?.code === '23505')
    return { status: 409, error: 'already_exists', message: 'Username, email or license number is already in use.' }
  if (error?.code === '23503')
    return { status: 409, error: 'has_history', message: 'This account has linked records and cannot be deleted. Deactivate it instead.' }
  if (error?.code === '23514' || error?.code === '22P02')
    return { status: 400, error: 'invalid_data', message: 'Some fields have invalid values.' }
  return { status: 502, error: 'database_error', message: 'The database rejected the operation.' }
}

const fail = (res, status, error, message) => res.status(status).json({ ok: false, error, message })

// --- Caller verification ------------------------------------------------------
/**
 * Verify the Bearer JWT and load the caller's public.users row.
 * Returns { appUser } or { status, error, message }.
 */
async function verifyAdmin(req, clients) {
  const token = parseBearer(req)
  if (!token) return { status: 401, error: 'unauthenticated', message: 'Sign in required.' }
  const { data, error } = await clients.anon.auth.getUser(token)
  if (error || !data?.user)
    return { status: 401, error: 'unauthenticated', message: 'Session is invalid or expired.' }
  const { data: appUser, error: lookupError } = await clients.service
    .from('users')
    .select('user_id, username, email, role, is_active, auth_id')
    .eq('auth_id', data.user.id)
    .maybeSingle()
  if (lookupError)
    return { status: 502, error: 'database_error', message: 'Could not verify the caller.' }
  if (!appUser || appUser.role !== 'admin' || !appUser.is_active)
    return { status: 403, error: 'forbidden', message: 'An active admin account is required.' }
  return { appUser }
}

// --- Actions ------------------------------------------------------------------
async function insertUsersRow(service, row) {
  let result = await service.from('users').insert(row)
    .select('user_id, username, email, role, is_active').single()
  // Pre-0003 schemas keep users.password NOT NULL. Auth owns the real
  // password; store an unusable placeholder rather than the real one.
  if (result.error?.code === '23502' && /password/i.test(result.error.message || '')) {
    result = await service.from('users').insert({ ...row, password: '!supabase-auth!' })
      .select('user_id, username, email, role, is_active').single()
  }
  return result
}

async function createStaff(service, body, res) {
  const { value, error: validationError } = validateCreateStaff(body)
  if (validationError) return fail(res, 400, 'invalid_request', validationError)

  const { data: clash } = await service.from('users')
    .select('user_id').or(`username.eq.${value.username},email.eq.${value.email}`).limit(1)
  if (clash?.length)
    return fail(res, 409, 'already_exists', 'Username or email is already in use.')

  const { data: created, error: authError } = await service.auth.admin.createUser({
    email: value.email,
    password: value.password,
    email_confirm: true,
    user_metadata: { full_name: value.full_name, username: value.username, role: value.role },
  })
  if (authError || !created?.user) {
    const exists = /already|exists|registered/i.test(authError?.message || '')
    return exists
      ? fail(res, 409, 'already_exists', 'An auth account with this email already exists.')
      : fail(res, 502, 'auth_error', 'Could not create the auth account.')
  }
  const authId = created.user.id
  const rollback = async (userId) => {
    if (userId) await service.from('users').delete().eq('user_id', userId)
    await service.auth.admin.deleteUser(authId).catch(() => {})
  }

  const { data: appUser, error: userError } = await insertUsersRow(service, {
    auth_id: authId, username: value.username, email: value.email,
    role: value.role, is_active: true,
  })
  if (userError || !appUser) {
    await rollback(null)
    const mapped = dbError(userError)
    return fail(res, mapped.status, mapped.error, mapped.message)
  }

  let profile = null
  if (value.role === 'doctor' || value.role === 'technician') {
    const table = value.role === 'doctor' ? 'doctors' : 'technicians'
    const row = value.role === 'doctor'
      ? { user_id: appUser.user_id, full_name: value.full_name,
          specialization: value.specialization, license_no: value.license_no, phone: value.phone }
      : { user_id: appUser.user_id, full_name: value.full_name,
          shift: value.shift, certification: value.certification, phone: value.phone }
    const { data, error } = await service.from(table).insert(row).select().single()
    if (error || !data) {
      await rollback(appUser.user_id)
      const mapped = dbError(error)
      return fail(res, mapped.status, mapped.error, mapped.message)
    }
    profile = data
  }

  return res.status(201).json({ ok: true, user: appUser, profile })
}

/** Count rows; returns -1 when the count query itself fails. */
async function countRows(service, table, column, value) {
  const { count, error } = await service.from(table)
    .select('*', { count: 'exact', head: true }).eq(column, value)
  return error ? -1 : (count ?? 0)
}

async function deleteUser(service, caller, body, res) {
  const userId = validateUserId(body)
  if (!userId) return fail(res, 400, 'invalid_request', 'user_id is required.')
  if (userId === caller.user_id)
    return fail(res, 400, 'invalid_request', 'You cannot delete your own account.')

  const { data: target, error } = await service.from('users')
    .select('user_id, username, email, role, is_active, auth_id')
    .eq('user_id', userId).maybeSingle()
  if (error) return fail(res, 502, 'database_error', 'Could not load the account.')
  if (!target) return fail(res, 404, 'not_found', 'Account not found.')

  if (target.role === 'admin') {
    const admins = await countRows(service, 'users', 'role', 'admin')
    if (admins <= 1)
      return fail(res, 400, 'invalid_request', 'The last admin account cannot be deleted.')
  }

  // Medical history blocks deletion (FKs would too) — check first so a
  // blocked delete changes nothing. Deactivation is the path for those.
  const profileTable = { patient: 'patients', doctor: 'doctors', technician: 'technicians' }[target.role]
  let profile = null
  if (profileTable) {
    const idColumn = { patients: 'patient_id', doctors: 'doctor_id', technicians: 'technician_id' }[profileTable]
    const { data } = await service.from(profileTable)
      .select(idColumn).eq('user_id', userId).maybeSingle()
    profile = data ? { table: profileTable, id: data[idColumn] } : null
  }
  if (profile) {
    const historyChecks =
      target.role === 'patient' ? [['appointments', 'patient_id', profile.id]]
      : target.role === 'doctor' ? [['appointments', 'doctor_id', profile.id], ['reports', 'doctor_id', profile.id]]
      : [['studies', 'technician_id', profile.id]]
    for (const [table, column, value] of historyChecks) {
      const n = await countRows(service, table, column, value)
      if (n !== 0) // >0 history, or -1 could-not-verify: refuse either way
        return fail(res, 409, 'has_history',
          'This account has linked medical records and cannot be deleted. Deactivate it instead.')
    }
  }

  // No medical history: remove chat rows, the profile row, then the users
  // row, then the Supabase Auth account.
  const { data: sessions } = await service.from('chat_sessions')
    .select('session_id').eq('user_id', userId)
  if (sessions?.length) {
    await service.from('chat_messages').delete()
      .in('session_id', sessions.map(s => s.session_id))
    await service.from('chat_sessions').delete().eq('user_id', userId)
  }
  if (profile) {
    const { error: profileError } = await service.from(profile.table)
      .delete().eq('user_id', userId)
    if (profileError) {
      const mapped = dbError(profileError)
      return fail(res, mapped.status, mapped.error, mapped.message)
    }
  }
  const { error: userError } = await service.from('users').delete().eq('user_id', userId)
  if (userError) {
    const mapped = dbError(userError)
    return fail(res, mapped.status, mapped.error, mapped.message)
  }

  let warning
  if (target.auth_id) {
    const { error: authError } = await service.auth.admin.deleteUser(target.auth_id)
    if (authError) warning = 'auth_delete_failed' // DB row is gone; auth orphan remains
  }
  return res.status(200).json({ ok: true, deleted_user_id: userId, ...(warning ? { warning } : {}) })
}

async function setActive(service, caller, body, res) {
  const userId = validateUserId(body)
  if (!userId || typeof body?.is_active !== 'boolean')
    return fail(res, 400, 'invalid_request', 'user_id and boolean is_active are required.')
  if (userId === caller.user_id && !body.is_active)
    return fail(res, 400, 'invalid_request', 'You cannot deactivate your own account.')

  const { data: target, error } = await service.from('users')
    .select('user_id, role, is_active, auth_id').eq('user_id', userId).maybeSingle()
  if (error) return fail(res, 502, 'database_error', 'Could not load the account.')
  if (!target) return fail(res, 404, 'not_found', 'Account not found.')

  const { error: updateError } = await service.from('users')
    .update({ is_active: body.is_active }).eq('user_id', userId)
  if (updateError) {
    const mapped = dbError(updateError)
    return fail(res, mapped.status, mapped.error, mapped.message)
  }

  // Mirror the flag in Supabase Auth (ban blocks sign-in + token refresh).
  // Roll the DB flag back if the auth side fails, so they never disagree.
  if (target.auth_id) {
    const { error: authError } = await service.auth.admin.updateUserById(target.auth_id, {
      ban_duration: body.is_active ? 'none' : BAN_FOREVER,
    })
    if (authError) {
      await service.from('users').update({ is_active: target.is_active }).eq('user_id', userId)
      return fail(res, 502, 'auth_error', 'Could not update the auth account; no change was kept.')
    }
  }
  return res.status(200).json({
    ok: true, user_id: userId, is_active: body.is_active,
    ...(target.auth_id ? {} : { warning: 'no_auth_account' }),
  })
}

// --- Handler (deps injectable for tests) ---------------------------------------
function createHandler(deps = {}) {
  const getClients = deps.getClients || (() => {
    const config = envConfig()
    if (!config.url || !config.anonKey || !config.serviceKey) return null
    return makeClients(config)
  })
  const verify = deps.verifyAdmin || verifyAdmin

  return async function handler(req, res) {
    if (!isAllowedOrigin(req))
      return fail(res, 403, 'cross_origin', 'Cross-origin requests are not allowed.')
    if (req.method !== 'POST')
      return fail(res, 405, 'method_not_allowed', 'Use POST.')
    if (!checkRateLimit(clientIp(req)))
      return fail(res, 429, 'rate_limited', 'Too many requests; try again in a few minutes.')

    let body = req.body
    if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
    const action = clean(body?.action, 40)
    if (!['create_staff', 'delete_user', 'set_active'].includes(action))
      return fail(res, 400, 'invalid_request', 'Unknown action.')
    if (!parseBearer(req))
      return fail(res, 401, 'unauthenticated', 'Sign in required.')

    const clients = getClients()
    if (!clients)
      return fail(res, 500, 'server_not_configured', 'Admin service is not configured.')

    try {
      const caller = await verify(req, clients)
      if (!caller.appUser) return fail(res, caller.status, caller.error, caller.message)
      if (action === 'create_staff') return await createStaff(clients.service, body, res)
      if (action === 'delete_user') return await deleteUser(clients.service, caller.appUser, body, res)
      return await setActive(clients.service, caller.appUser, body, res)
    } catch {
      console.error('[admin] unexpected failure') // no details: may hold PII
      return fail(res, 500, 'internal_error', 'Unexpected server error.')
    }
  }
}

export default createHandler()

// Exported for tests only.
export const __test = {
  createHandler, validateCreateStaff, validateUserId, parseBearer,
  isAllowedOrigin, checkRateLimit, clientIp, dbError,
  resetRateLimit: () => rateBuckets.clear(), RATE_LIMIT_MAX,
}
