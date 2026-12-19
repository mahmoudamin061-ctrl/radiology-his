// Claude's team-cards scene (public/team-cards.html) published as-is, with
// real photos, RadFlow colours and TEAM MEMBERS text. No extra cards or
// buttons around it: scroll / click inside the scene are the controls.
// A minimal list appears only if WebGL/the scene fails to start.
import { useEffect, useRef, useState } from 'react'

export type TeamMember = {
  name: string; id: string; initials: string; photo?: string
  role?: string; linkedin: string; contribution: string
}

export function GlassTeam({ team, onPick }: { team: TeamMember[]; onPick?: (id: string) => void }) {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const timer = useRef<number>()
  const readyRef = useRef(false)
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'radflow-team-ready') { readyRef.current = true; setReady(true); window.clearTimeout(timer.current) }
      if (e.data?.type === 'radflow-team-error') setFailed(true)
      if (e.data?.type === 'radflow-team-pick' && e.data.id) onPick?.(String(e.data.id))
    }
    window.addEventListener('message', onMsg)
    timer.current = window.setTimeout(() => { if (!readyRef.current) setFailed(true) }, 30000)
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
    <div className="relative overflow-hidden rounded-[32px] bg-[#030b18] shadow-lift ring-1 ring-[#0e7490]/40">
      <iframe src="/team-cards.html" title="Team members glass cards — scroll inside, then pick a member"
        className="block w-full border-0"
        style={{ height: 'min(92vh, 940px)', minHeight: 560, background: '#030b18' }} />
      {!ready && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#030b18] text-sm font-bold tracking-[.18em] text-cyan-200">
          TEAM MEMBERS…
        </div>
      )}
    </div>
  )
}
