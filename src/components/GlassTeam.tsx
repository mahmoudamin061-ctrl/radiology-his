// Claude's team-cards scene (public/team-cards.html) published as-is, with
// real photos, RadFlow colours and TEAM MEMBERS text. No extra cards or
// buttons around it: scroll / click inside the scene are the controls.
// A minimal list appears only if WebGL/the scene fails to start.
import { useEffect, useRef, useState } from 'react'

export type TeamMember = {
  name: string; id: string; initials: string; photo?: string
  role?: string; linkedin: string; contribution: string
}

export function GlassTeam({ team }: { team: TeamMember[] }) {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const timer = useRef<number>()
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'radflow-team-ready') { setReady(true); window.clearTimeout(timer.current) }
      if (e.data?.type === 'radflow-team-error') setFailed(true)
    }
    window.addEventListener('message', onMsg)
    timer.current = window.setTimeout(() => setFailed((f) => f || !ready), 12000)
    return () => { window.removeEventListener('message', onMsg); window.clearTimeout(timer.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (failed && !ready) {
    return (
      <div className="grid gap-4 sm:grid-cols-3">
        {team.map((m) => (
          <div key={m.id} className="rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-sm dark:border-white/10 dark:bg-white/5">
            {m.photo && <img src={m.photo} alt={m.name} className="mx-auto h-24 w-24 rounded-full object-cover" />}
            <p className="mt-3 font-extrabold">{m.name}</p>
            <p className="text-sm text-teal-700">{m.role} · ID {m.id}</p>
            <p className="mt-2 text-sm text-slate-500">{m.contribution}</p>
            <a href={m.linkedin} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-bold text-[#1d4ed8]">LinkedIn</a>
          </div>
        ))}
      </div>
    )
  }
  return (
    <iframe src="/team-cards.html" title="Team members glass cards"
      className="block w-full rounded-[32px] border-0"
      style={{ height: 'min(96vh, 980px)', minHeight: 600, background: '#030b18' }} />
  )
}
