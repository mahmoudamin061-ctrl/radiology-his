// ============================================================================
// Seed/link the 13 demo accounts in Supabase Auth (idempotent).
// ----------------------------------------------------------------------------
// Prerequisite: migrations 0001 + 0002 + 0003 are already applied to the
// Supabase project (0003 adds public.users.auth_id). This script does NOT
// apply migrations and does NOT create the department data — 0002_seed.sql
// already inserted the public.users/profile/catalog rows. It only:
//
//   1. creates (or updates) a Supabase Auth account per demo user, with the
//      documented demo password from README "Demo accounts", email confirmed;
//   2. links public.users.auth_id to that auth account and sets is_active
//      (tarek stays deactivated and his auth account is banned);
//   3. verifies the counts and prints a summary (no passwords, no keys).
//
// Run (keys come from YOUR shell / secret store, never from chat or git):
//   SUPABASE_URL=https://<project>.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=<service-role-key> \
//   node scripts/seed-supabase.mjs
//
// Safe to re-run: existing auth accounts are updated in place (demo password
// reset to the documented value, ban state re-applied), links rewritten.
// ============================================================================

import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
if (!url || !serviceKey) {
  console.error('Missing environment: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then re-run.')
  console.error('Example: SUPABASE_URL=https://<project>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<key> node scripts/seed-supabase.mjs')
  process.exit(1)
}

// The 13 seeded demo accounts, exactly as documented in README. These are
// invented sample-data credentials, printed in the README on purpose; the
// service-role key above is the only real secret and is never printed.
const DEMO_ACCOUNTS = [
  { username: 'admin',         email: 'admin@radiology.demo',  password: 'admin123',   role: 'admin',      is_active: true },
  { username: 'dr.sara',       email: 'sara@radiology.demo',   password: 'doctor123',  role: 'doctor',     is_active: true },
  { username: 'dr.omar',       email: 'omar@radiology.demo',   password: 'doctor123',  role: 'doctor',     is_active: true },
  { username: 'dr.laila',      email: 'laila@radiology.demo',  password: 'doctor123',  role: 'doctor',     is_active: true },
  { username: 'tech.karim',    email: 'karim@radiology.demo',  password: 'tech123',    role: 'technician', is_active: true },
  { username: 'tech.nour',     email: 'nour@radiology.demo',   password: 'tech123',    role: 'technician', is_active: true },
  { username: 'tech.mina',     email: 'mina@radiology.demo',   password: 'tech123',    role: 'technician', is_active: true },
  { username: 'hana',          email: 'hana@patient.demo',     password: 'patient123', role: 'patient',    is_active: true },
  { username: 'youssef',       email: 'youssef@patient.demo',  password: 'patient123', role: 'patient',    is_active: true },
  { username: 'mariam',        email: 'mariam@patient.demo',   password: 'patient123', role: 'patient',    is_active: true },
  { username: 'karim.patient', email: 'karim@patient.demo',    password: 'patient123', role: 'patient',    is_active: true },
  { username: 'salma',         email: 'salma@patient.demo',    password: 'patient123', role: 'patient',    is_active: true },
  { username: 'tarek',         email: 'tarek@patient.demo',    password: 'patient123', role: 'patient',    is_active: false },
]

const BAN_FOREVER = '876000h' // ~100 years; 'none' lifts a ban
const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

function die(message, error) {
  console.error(`ERROR: ${message}${error?.message ? ` (${error.message})` : ''}`)
  process.exit(1)
}

async function listAllAuthUsers() {
  const byEmail = new Map()
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) die('could not list Supabase Auth users — check SUPABASE_URL / service-role key', error)
    for (const user of data.users) {
      if (user.email) byEmail.set(user.email.toLowerCase(), user)
    }
    if (data.users.length < 1000) return byEmail
  }
}

async function main() {
  // Fail early with a clear message if migrations are not applied yet.
  const probe = await supabase.from('users').select('user_id, email, auth_id, is_active').limit(1)
  if (probe.error) {
    die('public.users with auth_id not found — apply supabase migrations 0001, 0002 and 0003 first', probe.error)
  }

  const authByEmail = await listAllAuthUsers()
  const summary = []

  for (const account of DEMO_ACCOUNTS) {
    const ban = account.is_active ? 'none' : BAN_FOREVER
    const metadata = { username: account.username, role: account.role }
    let authUser = authByEmail.get(account.email)
    let action
    if (authUser) {
      const { data, error } = await supabase.auth.admin.updateUserById(authUser.id, {
        password: account.password, email_confirm: true,
        user_metadata: metadata, ban_duration: ban,
      })
      if (error) die(`could not update auth account for ${account.email}`, error)
      authUser = data.user
      action = 'updated'
    } else {
      const { data, error } = await supabase.auth.admin.createUser({
        email: account.email, password: account.password,
        email_confirm: true, user_metadata: metadata,
      })
      if (error || !data?.user) die(`could not create auth account for ${account.email}`, error)
      authUser = data.user
      action = 'created'
      if (!account.is_active) {
        const { error: banError } = await supabase.auth.admin.updateUserById(authUser.id, { ban_duration: ban })
        if (banError) die(`could not ban deactivated auth account for ${account.email}`, banError)
      }
    }

    // Link public.users (seeded by 0002). Insert only if a row is missing,
    // so re-running never duplicates accounts.
    const { data: existing, error: lookupError } = await supabase.from('users')
      .select('user_id').eq('email', account.email).maybeSingle()
    if (lookupError) die(`could not look up public.users for ${account.email}`, lookupError)

    if (existing) {
      const { error } = await supabase.from('users')
        .update({ auth_id: authUser.id, username: account.username,
                  role: account.role, is_active: account.is_active })
        .eq('user_id', existing.user_id)
      if (error) die(`could not link public.users for ${account.email}`, error)
    } else {
      const row = { auth_id: authUser.id, username: account.username, email: account.email,
                    role: account.role, is_active: account.is_active }
      let { error } = await supabase.from('users').insert(row)
      // Pre-0003 schemas keep users.password NOT NULL; Auth owns the real
      // password, so store an unusable placeholder in that column.
      if (error?.code === '23502' && /password/i.test(error.message || '')) {
        ;({ error } = await supabase.from('users').insert({ ...row, password: '!supabase-auth!' }))
      }
      if (error) die(`could not insert public.users for ${account.email}`, error)
      action += '+inserted-users-row'
    }
    summary.push({ email: account.email, role: account.role, active: account.is_active, action })
  }

  // Verify: every demo email linked, exactly one inactive (tarek).
  const { data: linked, error: verifyError } = await supabase.from('users')
    .select('email, role, is_active, auth_id')
    .in('email', DEMO_ACCOUNTS.map(a => a.email))
  if (verifyError) die('verification query failed', verifyError)
  const linkedCount = (linked || []).filter(r => r.auth_id).length
  const inactive = (linked || []).filter(r => !r.is_active).map(r => r.email)

  console.log('Demo accounts seeded/linked in Supabase Auth:')
  for (const row of summary)
    console.log(`  ${row.action.padEnd(24)} ${row.email.padEnd(26)} ${row.role.padEnd(11)} ${row.active ? 'active' : 'INACTIVE'}`)
  console.log(`\nVerified: ${linkedCount}/${DEMO_ACCOUNTS.length} demo users linked via auth_id; ` +
    `inactive: ${inactive.length ? inactive.join(', ') : 'none'}.`)

  if (linkedCount !== DEMO_ACCOUNTS.length || inactive.length !== 1) {
    console.error('Verification FAILED — counts above do not match the 13 demo accounts (12 active, tarek inactive).')
    process.exit(1)
  }
  console.log('OK — demo logins from the README now work through Supabase Auth.')
}

main().catch(err => die('unexpected failure', err))
