// Claude's Wild Card technique, adapted to RadFlow: Mahmoud / Omar / Nagy
// ARE the glass cards (public/team-cards.html, Three.js r170, real photos
// etched into the card faces, TEAM / MEMBERS giant letters, cursor light,
// prism beam, fan hand, auto shuffle, pick reveal). This wrapper keeps
// accessible DOM controls + static fallback around the canvas experience.
import { useRef, useState } from 'react'

export type TeamMember = {
  name: string; id: string; initials: string; photo?: string
  role?: string; linkedin: string; contribution: string
}

const LinkedInIcon = () => (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
    <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" />
  </svg>
)

export function GlassTeam({ team }: { team: TeamMember[] }) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [active, setActive] = useState(0)
  const [frameOk, setFrameOk] = useState(true)
  const reduced = typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const send = (action: string, index?: number) =>
    frameRef.current?.contentWindow?.postMessage({ type: 'radflow-team', action, index }, '*')
  const pick = (i: number) => { setActive(i); send('pick', i) }
  const member = team[active]

  return (
    <div className="glass-team-stage relative overflow-hidden rounded-[32px]">
      <span aria-hidden className="story-grain" />
      <div className="relative px-4 pt-8 sm:px-8">
        <p className="mono-label glass-label-in text-cyan-300">Team members / pick a member</p>
        <h2 className="glass-label-in mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          We are the cards.
        </h2>
      </div>

      {frameOk && !reduced ? (
        <iframe ref={frameRef} src="/team-cards.html" title="Team members glass cards"
          onError={() => setFrameOk(false)}
          className="relative block w-full border-0"
          style={{ height: 'min(92vh, 920px)', minHeight: 560, background: '#030b18' }} />
      ) : (
        <div className="relative grid gap-4 px-4 py-8 sm:grid-cols-3 sm:px-8">
          {team.map((m, i) => (
            <button key={m.id} type="button" onClick={() => setActive(i)} aria-pressed={active === i}
              className={`rounded-3xl border p-5 text-left backdrop-blur transition ${active === i ? 'border-teal-300/70 bg-white/15' : 'border-white/20 bg-white/5 hover:bg-white/10'}`}>
              {m.photo && <img src={m.photo} alt={m.name} className="h-24 w-24 rounded-full object-cover ring-4 ring-teal-400/40" />}
              <span className="mt-3 block text-lg font-extrabold text-white">{m.name}</span>
              <span className="mono-label mt-1 block text-cyan-300">{m.role}</span>
            </button>
          ))}
        </div>
      )}

      <div className="relative flex flex-wrap items-center justify-center gap-2.5 px-4 pb-2 pt-4">
        {team.map((m, i) => (
          <button key={m.id} type="button" onClick={() => pick(i)} aria-pressed={active === i}
            className={`chip-btn !rounded-full px-4 py-2.5 text-sm ${active === i ? 'chip-btn-active' : ''}`}>
            {m.name.split(' ')[0]} · {m.role}
          </button>
        ))}
        <button type="button" onClick={() => send('deal')} className="chip-btn !rounded-full px-4 py-2.5 text-sm">Deal / shuffle</button>
        <button type="button" onClick={() => { setActive(0); send('reset') }} className="chip-btn !rounded-full px-4 py-2.5 text-sm">Reset</button>
      </div>

      <div key={member.id} className="team-open relative mx-auto max-w-xl px-4 pb-9 pt-4 text-center">
        {member.photo && (
          <img src={member.photo} alt={member.name}
            className="mx-auto h-24 w-24 rounded-full object-cover shadow-glow ring-4 ring-teal-400/50" />
        )}
        <p className="mt-3 text-2xl font-extrabold text-white">{member.name}</p>
        <p className="mono-label mt-1.5 text-cyan-300">{member.role} · ID {member.id}</p>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-200">{member.contribution}</p>
        <a href={member.linkedin} target="_blank" rel="noreferrer"
          aria-label={`${member.name} on LinkedIn`}
          className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/35 bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-white/20">
          <LinkedInIcon /> LinkedIn
        </a>
      </div>
    </div>
  )
}
