// ============================================================================
// Assistant chat — rule-based, but every answer is computed from LIVE
// database rows by core.assistantReply (catalog prices/preparation, doctor
// schedules, the signed-in patient's report readiness). Each exchange is
// stored in chat_sessions + chat_messages via core.sendChatMessage, so the
// conversation survives reloads. Information only — never a diagnosis.
// ============================================================================
import { useEffect, useMemo, useRef, useState } from 'react'
import { sendChatMessage } from '../lib/core'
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

  /** Send one message: core stores user + assistant rows and returns reply. */
  const send = (raw: string) => {
    const msg = raw.trim()
    if (!msg) return
    const r = ctx.update((d: any) => sendChatMessage(d, user, msg))
    if (!r?.ok) { ctx.flash('Could not send that message.', 'error'); return }
    setText('')
  }

  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle kicker="Assistant chat" title="Ask the department assistant"
        text="Prices, preparation, doctor schedules, booking help and your report status — answered from live department data." />

      {/* Suggested question chips */}
      <div className="mb-4 flex flex-wrap gap-2">
        {SUGGESTIONS.map((q) => (
          <button key={q} type="button" onClick={() => send(q)}
            className="rounded-full border border-teal-300 bg-teal-50 px-3.5 py-1.5 text-sm font-semibold text-teal-800 transition hover:bg-teal-100">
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
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                m.sender === 'user'
                  ? 'rounded-br-md bg-teal-600 text-white'
                  : 'rounded-bl-md bg-slate-100 text-slate-800'}`}>
                <p className={`mb-0.5 text-[11px] font-bold uppercase tracking-wide ${
                  m.sender === 'user' ? 'text-teal-100' : 'text-teal-700'}`}>
                  {m.sender === 'user' ? 'You' : 'Assistant'} · {m.sent_at}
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
          <button type="submit" className={btnCls} disabled={!text.trim()}>Send</button>
        </form>
        <p className="mt-3 text-xs italic text-slate-400">
          Assist only: the assistant gives department information and never diagnoses.
          For medical questions about your condition, ask your doctor directly.
        </p>
      </Card>
    </div>
  )
}
