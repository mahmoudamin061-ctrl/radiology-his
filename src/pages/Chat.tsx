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
import { sendChatMessage, DAY_NAMES, profileOf, pendingStudies, reportOfStudy } from '../lib/core'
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

  /** Live department context sent to /api/chat so the AI answers from
   *  the real catalog/schedules, not from memory. No secrets, demo data. */
  const buildContext = () => {
    const profile = profileOf(db, user)
    let accountSummary = ''
    if (user.role === 'patient' && profile) {
      const mine = db.appointments.filter((a: any) => a.patient_id === profile.patient_id)
      const studies = db.studies.filter((st: any) => mine.some((a: any) => a.appointment_id === st.appointment_id))
      const ready = studies.filter((st: any) => reportOfStudy(db, st.study_id)?.status === 'final').length
      accountSummary = `Patient has ${mine.filter((a: any) => a.status === 'booked').length} upcoming booking(s), ${studies.length} performed study(ies), ${ready} final report(s) ready.`
    } else if (user.role === 'doctor' && profile) {
      accountSummary = `Doctor has ${pendingStudies(db, profile.doctor_id).length} assigned study(ies) waiting for a final report.`
    }
    return {
      role: user.role,
      exams: db.exam_catalog.map((x: any) =>
        `${x.exam_name} | ${x.modality_type} | ${x.price} EGP | ${x.duration_min} min | ${x.preparation}`),
      doctors: db.doctors.map((doc: any) =>
        `${doc.full_name} (${doc.specialization}): ` +
        (db.doctor_schedules.filter((x: any) => x.doctor_id === doc.doctor_id)
          .map((x: any) => `${DAY_NAMES[x.day_of_week]} ${x.start_time}-${x.end_time}`).join(', ') || 'no schedule')),
      accountSummary,
    }
  }

  /** Send: Gemini -> Meta via /api/chat, local live-data assistant as
   *  fallback. Either way core stores user + assistant rows. */
  const send = async (raw: string) => {
    const msg = raw.trim()
    if (!msg || sending) return
    setSending(true); setText('')
    let aiReply: string | null = null
    let source: 'gemini' | 'meta' | 'local' = 'local'
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg, context: buildContext() }),
      })
      const data = await res.json().catch(() => null)
      if (data?.ok && data.reply) { aiReply = String(data.reply); source = data.source === 'gemini' ? 'gemini' : 'meta' }
    } catch { /* offline / local dev without serverless: fall back below */ }
    const r = ctx.update((d: any) => sendChatMessage(d, user, msg, aiReply))
    setSending(false)
    if (!r?.ok) { ctx.flash('Could not send that message.', 'error'); return }
    setMode(source)
  }

  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle kicker="RadFlow assistant" title="Ask the RadFlow assistant"
        text="Prices, preparation, doctor schedules, booking help and your report status — answered from live department data." />
      {mode && (
        <p className="mb-4 text-xs font-semibold text-slate-500" aria-live="polite">
          Last answer by: {mode === 'gemini' ? 'Gemini AI' : mode === 'meta' ? 'Meta AI (Model API)' : 'Local assistant (live department data)'}
        </p>
      )}

      {/* Suggested question chips */}
      <div className="mb-4 flex flex-wrap gap-2">
        {SUGGESTIONS.map((q) => (
          <button key={q} type="button" disabled={sending} onClick={() => send(q)}
            className="min-h-[44px] rounded-full border border-teal-300 bg-white px-4 py-2 text-sm font-bold text-teal-800 shadow-sm transition hover:border-teal-500 hover:bg-teal-50">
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
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-3xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                m.sender === 'user'
                  ? 'rounded-br-lg bg-gradient-to-br from-teal-500 to-teal-700 text-white'
                  : 'rounded-bl-lg border border-slate-200 bg-slate-50 text-slate-800'}`}>
                <p className={`mb-0.5 text-[11px] font-bold uppercase tracking-wide ${
                  m.sender === 'user' ? 'text-teal-100' : 'text-teal-700'}`}>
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
