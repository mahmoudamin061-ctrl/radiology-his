// ============================================================================
// Assistant chat — provider chain via the Vercel serverless function
// /api/chat (keys stay server-side): Gemini first, then Meta Model API,
// grounded with live catalog/schedule context. If no provider answers, it
// falls back to core.assistantReply, whose answers are computed from LIVE
// database rows — the demo never breaks.
// Each exchange is stored in chat_sessions + chat_messages either way.
// Information only — never a diagnosis.
// ============================================================================
import { useEffect, useMemo, useRef, useState } from 'react'
import { accessToken } from '../lib/supabase'
import { type Ctx, Card, inputCls, btnCls, Empty, SectionTitle } from '../components/ui'

/** Suggested questions; each one maps to a live-data answer in core. */
const SUGGESTIONS = [
  'How much is MRI Brain?',
  'How do I prepare for a CT scan?',
  'When does Dr. Sara work?',
  'Is my report ready?',
  'How do I book an appointment?',
  'How can I cancel or reschedule?',
]

export function ChatPage({ ctx }: { ctx: Ctx }) {
  const { db, user } = ctx
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [mode, setMode] = useState<'gemini' | 'meta' | 'local' | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  // This user's session(s) and their messages, oldest first.
  const messages = useMemo(() => {
    if (!user) return []
    const sessionIds = db.chat_sessions
      .filter((s: any) => s.user_id === user.user_id).map((s: any) => s.session_id)
    return db.chat_messages
      .filter((m: any) => sessionIds.includes(m.session_id))
      .sort((a: any, b: any) => a.message_id - b.message_id)
  }, [db, user])

  // Keep the newest message in view whenever the conversation grows.
  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  if (!user) {
    return (
      <Card title="Sign in to chat">
        <p className="mb-4 text-sm text-slate-500">
          The assistant answers from your account data (e.g. whether your report is ready), so it needs a signed-in user.
        </p>
        <button type="button" className={btnCls} onClick={() => ctx.go('login')}>Sign in</button>
      </Card>
    )
  }

  /** Send: Gemini -> Meta via /api/chat, local live-data assistant as
   *  fallback. Either way core stores user + assistant rows. */
  const send = async (raw: string) => {
    const msg = raw.trim()
    if (!msg || sending) return
    setSending(true); setText('')
    try {
      const token = await accessToken()
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ message: msg }), // context is built server-side
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.reply) throw new Error(data?.error || 'Assistant is unavailable right now.')
      setMode(data.source === 'gemini' ? 'gemini' : data.source === 'meta' ? 'meta' : 'local')
      await ctx.reload?.() // server stored user + assistant rows in Postgres
    } catch (e: any) {
      ctx.flash(e?.message || 'Could not send that message.', 'error')
    } finally { setSending(false) }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle title="Ask the RadFlow assistant"
        text="Prices, preparation, doctor schedules, booking help and your report status — answered from live department data." />
      {mode && (
        <p className="mb-4 text-xs font-semibold text-slate-500" aria-live="polite">
          Last answer by: {mode === 'gemini' ? 'Gemini AI' : mode === 'meta' ? 'Meta AI (Model API)' : 'Local assistant (server-side department data)'}
        </p>
      )}

      {/* Suggested question chips */}
      <div className="mb-4 flex flex-wrap gap-2">
        {SUGGESTIONS.map((q) => (
          <button key={q} type="button" disabled={sending} onClick={() => send(q)}
            className="min-h-[44px] rounded-full border border-[#c7dbfa] bg-white px-4 py-2 text-sm font-semibold text-[#1d4ed8] shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#2563eb] hover:bg-[#eff6ff] hover:shadow-card active:translate-y-0 active:scale-[.97] disabled:opacity-50">
            {q}
          </button>
        ))}
      </div>

      <Card>
        {/* Message thread */}
        <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <Empty title="No messages yet"
              text="Tap a suggested question above, or type your own — try “How much is MRI Brain?”" />
          ) : messages.map((m: any) => (
            <div key={m.message_id} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                m.sender === 'user'
                  ? 'rounded-br-md bg-gradient-to-br from-[#2563eb] to-[#06b6d4] text-white shadow-glow'
                  : 'rounded-bl-md border border-[#e3ecfa] bg-[#f4f8ff] text-slate-800'}`}>
                <p className={`mb-0.5 text-[11px] font-bold uppercase tracking-wide ${
                  m.sender === 'user' ? 'text-blue-100' : 'text-[#2563eb]'}`}>
                  {m.sender === 'user' ? 'You' : 'RadFlow assistant'} · {m.sent_at}
                </p>
                {m.message_text}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <form className="mt-4 flex gap-2 border-t border-slate-100 pt-4"
          onSubmit={(e) => { e.preventDefault(); send(text) }}>
          <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Ask about prices, preparation, schedules, booking…"
            aria-label="Chat message" />
          <button type="submit" className={btnCls} disabled={!text.trim() || sending}>{sending ? 'Thinking…' : 'Send'}</button>
        </form>
        <p className="mt-3 text-xs italic text-slate-400">
          Assist only: the assistant gives department information and never diagnoses.
          For medical questions about your condition, ask your doctor directly.
        </p>
      </Card>
    </div>
  )
}
