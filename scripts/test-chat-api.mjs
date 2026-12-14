// Tests for api/chat.js provider chain (Gemini -> Meta -> local fallback).
// No real keys needed: stubbed fetch proves each provider's request shape
// (endpoint, auth header from env only, model, system prompt) and reply
// parsing, plus the seamless no-key / provider-down fallback flags.
import handler from '../api/chat.js'

let pass = 0, fail = 0
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`)
  cond ? pass++ : fail++
}
const mockRes = () => {
  const r = { statusCode: 0, body: null }
  r.status = (c) => { r.statusCode = c; return r }
  r.json = (b) => { r.body = b; return r }
  return r
}
const clearKeys = () => {
  for (const k of ['GEMINI_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'MODEL_API_KEY', 'META_MODEL_API_KEY'])
    delete process.env[k]
}
const ctx = { exams: ['MRI Brain | MRI | 4500 | 45 | Remove metal'] }

// 1. No keys -> local fallback flag.
clearKeys()
{
  const res = mockRes()
  await handler({ method: 'POST', body: { message: 'How much is MRI Brain?' } }, res)
  check('no keys returns local fallback', res.statusCode === 200 && res.body.ok === false &&
    res.body.fallback === true && res.body.source === 'local' && res.body.reason === 'no_key')
}
// 2. Wrong method / empty message.
{
  const res = mockRes(); await handler({ method: 'GET', body: {} }, res)
  check('GET rejected with fallback flag', res.statusCode === 405 && res.body.fallback === true)
  const res2 = mockRes(); await handler({ method: 'POST', body: { message: '  ' } }, res2)
  check('empty message rejected', res2.statusCode === 400 && res2.body.fallback === true)
}
// 3. Gemini first: endpoint, x-goog-api-key header, systemInstruction, parse.
{
  clearKeys(); process.env.GEMINI_API_KEY = 'fake-gemini-key-for-test'
  let seen = null
  const realFetch = global.fetch
  global.fetch = async (url, opts) => {
    seen = { url, opts }
    return { ok: true, status: 200, json: async () => ({
      candidates: [{ content: { parts: [{ text: 'MRI Brain costs ' }, { text: '4,500 EGP.' }] } }],
    }) }
  }
  const res = mockRes()
  await handler({ method: 'POST', body: { message: 'Price?', context: ctx } }, res)
  global.fetch = realFetch; clearKeys()
  check('Gemini generateContent endpoint + default model',
    seen?.url === 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent')
  check('Gemini key sent via x-goog-api-key, not Bearer',
    seen?.opts?.headers?.['x-goog-api-key'] === 'fake-gemini-key-for-test' && !seen?.opts?.headers?.Authorization)
  const sent = JSON.parse(seen.opts.body)
  check('Gemini systemInstruction has rules + grounded context',
    /never diagnose/i.test(sent.systemInstruction.parts[0].text) && sent.systemInstruction.parts[0].text.includes('MRI Brain'))
  check('Gemini reply parsed, source=gemini',
    res.body.ok === true && res.body.source === 'gemini' && res.body.reply === 'MRI Brain costs 4,500 EGP.')
}
// 4. Gemini down (quota/billing) -> Meta answers.
{
  clearKeys()
  process.env.GEMINI_API_KEY = 'fake-gemini-key-for-test'
  process.env.MODEL_API_KEY = 'fake-meta-key-for-test'
  const calls = []
  const realFetch = global.fetch
  global.fetch = async (url, opts) => {
    calls.push({ url, opts })
    if (url.includes('generativelanguage'))
      return { ok: false, status: 429, json: async () => ({ error: 'quota detail must not leak' }) }
    return { ok: true, status: 200, json: async () => ({
      output: [{ type: 'message', content: [{ type: 'output_text', text: 'Meta answer.' }] }],
    }) }
  }
  const res = mockRes()
  await handler({ method: 'POST', body: { message: 'Price?', context: ctx } }, res)
  global.fetch = realFetch; clearKeys()
  const metaCall = calls[calls.length - 1]
  check('Gemini models tried before Meta', calls.length >= 2 &&
    calls[0].url.includes('gemini-3.5-flash-lite') && metaCall.url === 'https://api.meta.ai/v1/responses')
  check('Meta Bearer auth from env', metaCall.opts.headers.Authorization === 'Bearer fake-meta-key-for-test')
  const sent = JSON.parse(metaCall.opts.body)
  check('Meta model muse-ember-1.1 + instructions + input_text',
    sent.model === 'muse-ember-1.1' && /never diagnose/i.test(sent.instructions) &&
    sent.instructions.includes('MRI Brain') && sent.input[0].content[0].type === 'input_text')
  check('Meta reply returned, source=meta, no error leaked',
    res.body.ok === true && res.body.source === 'meta' && res.body.reply === 'Meta answer.' &&
    !JSON.stringify(res.body).includes('quota detail'))
}
// 5. Both providers down -> local fallback, providers_unavailable.
{
  clearKeys()
  process.env.GEMINI_API_KEY = 'fake-gemini-key-for-test'
  process.env.MODEL_API_KEY = 'fake-meta-key-for-test'
  const realFetch = global.fetch
  global.fetch = async () => ({ ok: false, status: 403, json: async () => ({ error: 'secret detail' }) })
  const res = mockRes()
  await handler({ method: 'POST', body: { message: 'hi' } }, res)
  global.fetch = realFetch; clearKeys()
  check('both down returns local fallback without leaking errors',
    res.body.fallback === true && res.body.source === 'local' &&
    res.body.reason === 'providers_unavailable' && !JSON.stringify(res.body).includes('secret'))
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
