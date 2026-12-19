// Wild Card technique adapted to the RadFlow team: three clear-glass
// Three.js cards (Mahmoud / Omar / Nagy), giant letters behind the glass,
// cursor point light + rim glints, fan, flip, shuffle and pick-to-centre.
// Accessible DOM controls mirror every canvas action; reduced-motion and
// WebGL failure fall back to static cards with the same content.
import { useEffect, useRef, useState } from 'react'

export type TeamMember = {
  name: string; id: string; initials: string; photo?: string
  role?: string; linkedin: string; contribution: string
}

const LinkedInIcon = () => (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
    <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" />
  </svg>
)

type Phase = 'fan' | 'down' | 'shuffling' | 'picked'

export function GlassTeam({ team }: { team: TeamMember[] }) {
  const mountRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<{ setPhase: (p: Phase, picked: number) => void; shuffle: () => void } | null>(null)
  const [active, setActive] = useState(0) // Mahmoud, Team Leader, centre by default
  const [phase, setPhase] = useState<Phase>('fan')
  const [webglOk, setWebglOk] = useState(true)
  const reduced = typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const applyPhase = (p: Phase, picked = active) => {
    setPhase(p)
    apiRef.current?.setPhase(p, picked)
  }
  const pick = (i: number) => { setActive(i); applyPhase('picked', i) }
  const shuffle = () => {
    if (reduced) { applyPhase('down'); return }
    applyPhase('shuffling')
    apiRef.current?.shuffle()
    window.setTimeout(() => setPhase('down'), 2100)
  }
  const reset = () => { setActive(0); applyPhase('fan', 0) }

  useEffect(() => {
    const mount = mountRef.current
    if (!mount || reduced) { if (reduced) setWebglOk(false); return }
    let disposed = false
    let cleanup = () => {}
    ;(async () => {
      try {
        const THREE = await import('three')
        if (disposed) return
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
        renderer.domElement.className = 'glass-team-canvas'
        renderer.domElement.setAttribute('aria-hidden', 'true')
        mount.appendChild(renderer.domElement)
        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100)
        camera.position.set(0, 0, 11)

        // Cursor point light in front + soft ambient; rim glints come from
        // an additive fresnel-ish shell whose brightness follows the cursor.
        const ambient = new THREE.AmbientLight(0x8fb8dd, 0.55)
        const point = new THREE.PointLight(0xffffff, 60, 30)
        point.position.set(0, 1.5, 6)
        const teal = new THREE.PointLight(0x2dd4bf, 18, 24)
        teal.position.set(-5, -2, 4)
        scene.add(ambient, point, teal)

        // Etched face texture (1024 canvas): photo, dark glass tint,
        // banknote hatching, CT ring + pulse, mono corner labels.
        const makeFace = (m: TeamMember) => new Promise<any>((resolve) => {
          const c = document.createElement('canvas'); c.width = 1024; c.height = 1408
          const x = c.getContext('2d')!
          x.fillStyle = '#05090f'; x.fillRect(0, 0, 1024, 1408)
          const finish = () => {
            x.fillStyle = 'rgba(4,12,24,.42)'; x.fillRect(0, 0, 1024, 1408)
            x.strokeStyle = 'rgba(190,225,255,.16)'; x.lineWidth = 1.4
            for (let i = -1408; i < 1024; i += 17) { x.beginPath(); x.moveTo(i, 1408); x.lineTo(i + 1408, 0); x.stroke() }
            // CT ring + pulse waveform etching
            x.strokeStyle = 'rgba(125,211,252,.85)'; x.lineWidth = 7
            x.beginPath(); x.arc(512, 430, 215, 0, Math.PI * 2); x.stroke()
            x.strokeStyle = 'rgba(45,212,191,.95)'; x.lineWidth = 8; x.lineJoin = 'round'
            x.beginPath()
            const pts: [number, number][] = [[250, 430], [420, 430], [475, 350], [545, 520], [610, 300], [665, 430], [780, 430]]
            pts.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.stroke()
            x.fillStyle = 'rgba(255,255,255,.92)'
            x.font = '700 44px ui-monospace, monospace'; x.fillText('RADFLOW', 56, 84)
            x.textAlign = 'right'; x.fillText(m.id, 968, 84); x.textAlign = 'left'
            x.font = '900 92px Inter, system-ui, sans-serif'
            m.name.split(' ').forEach((w, i) => x.fillText(w.toUpperCase(), 56, 1120 + i * 100))
            x.font = '700 40px ui-monospace, monospace'; x.fillStyle = 'rgba(103,232,249,.95)'
            x.fillText((m.role || '').toUpperCase(), 56, 1340)
            const tex = new THREE.CanvasTexture(c)
            tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
            resolve(tex)
          }
          if (!m.photo) { finish(); return }
          const img = new Image()
          img.onload = () => {
            const scale = Math.max(1024 / img.width, 1408 / img.height)
            const w = img.width * scale, h = img.height * scale
            x.drawImage(img, (1024 - w) / 2, (1408 - h) / 2 - 120, w, h)
            finish()
          }
          img.onerror = finish
          img.src = m.photo
        })
        const makeBack = () => {
          const c = document.createElement('canvas'); c.width = 1024; c.height = 1408
          const x = c.getContext('2d')!
          x.fillStyle = '#060d18'; x.fillRect(0, 0, 1024, 1408)
          x.strokeStyle = 'rgba(125,211,252,.4)'; x.lineWidth = 3
          for (let i = -1408; i < 2048; i += 72) {
            x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 1408, 1408); x.stroke()
            x.beginPath(); x.moveTo(i + 1408, 0); x.lineTo(i, 1408); x.stroke()
          }
          x.strokeStyle = 'rgba(45,212,191,.9)'; x.lineWidth = 8
          x.beginPath(); x.arc(512, 704, 240, 0, Math.PI * 2); x.stroke()
          x.fillStyle = 'rgba(255,255,255,.92)'; x.font = '700 52px ui-monospace, monospace'
          x.textAlign = 'center'; x.fillText('RADFLOW', 512, 724)
          const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
          return tex
        }

        const faces = await Promise.all(team.map(makeFace))
        if (disposed) return
        const back = makeBack()
        const glass = new THREE.MeshPhysicalMaterial({
          color: 0xb4b9c1, metalness: 0, roughness: 0.03, transmission: 1,
          ior: 1.5, thickness: 0.32, dispersion: 0.8, transparent: true,
          envMapIntensity: 1.1, clearcoat: 0.6, clearcoatRoughness: 0.08,
        } as any)
        const rimMat = () => new THREE.ShaderMaterial({
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
          uniforms: { uGlow: { value: 0.35 }, uHue: { value: 0 } },
          vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
          fragmentShader: 'varying vec3 vN; varying vec3 vV; uniform float uGlow; uniform float uHue; void main(){ float f=pow(1.0-abs(dot(vN,vV)),3.0); vec3 rainbow=0.5+0.5*cos(6.2831*(uHue+vec3(0.0,0.33,0.67))); vec3 col=mix(vec3(0.35,0.75,1.0),rainbow,0.55); gl_FragColor=vec4(col,f*uGlow); }',
        })

        type CardObj = { group: any; rim: any; slot: number; flip: number; lift: number }
        const cards: CardObj[] = team.map((m, i) => {
          const group = new THREE.Group()
          const slab = new THREE.Mesh(new THREE.BoxGeometry(2.35, 3.25, 0.14), glass)
          const face = new THREE.Mesh(
            new THREE.PlaneGeometry(2.28, 3.18),
            new THREE.MeshBasicMaterial({ map: faces[i], transparent: true, opacity: 0.96 }))
          face.position.z = 0.085
          const backMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(2.28, 3.18),
            new THREE.MeshBasicMaterial({ map: back, transparent: true, opacity: 0.97 }))
          backMesh.position.z = -0.085; backMesh.rotation.y = Math.PI
          const rim = new THREE.Mesh(new THREE.BoxGeometry(2.42, 3.32, 0.16), rimMat())
          group.add(slab, face, backMesh, rim)
          group.userData.index = i
          scene.add(group)
          return { group, rim, slot: i, flip: 0, lift: 0 }
        })

        // Prism beam behind the cards: white core splitting to colour.
        const beamCanvas = document.createElement('canvas'); beamCanvas.width = 512; beamCanvas.height = 64
        const bx = beamCanvas.getContext('2d')!
        const grad = bx.createLinearGradient(0, 0, 512, 0)
        grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.42, 'rgba(255,255,255,.95)')
        grad.addColorStop(0.58, 'rgba(251,146,60,.9)'); grad.addColorStop(0.76, 'rgba(167,139,250,.9)')
        grad.addColorStop(1, 'rgba(56,189,248,0)')
        bx.fillStyle = grad; bx.fillRect(0, 24, 512, 16)
        const beamTex = new THREE.CanvasTexture(beamCanvas)
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.5),
          new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75 }))
        beam.position.set(0, 0.4, -2.2); beam.rotation.z = -0.32
        scene.add(beam)

        let phaseNow: Phase = 'fan'
        let picked = 0
        let hover = -1
        let shuffleT = -1
        const mouse = { x: 0, y: 0, tx: 0, ty: 0, inside: false }
        const slotPos = (slot: number) => {
          const spread = mount.clientWidth < 560 ? 1.72 : 2.72
          return { x: (slot - 1) * spread, y: slot === 1 ? 0.18 : -0.12, rot: (slot - 1) * 0.21 }
        }
        apiRef.current = {
          setPhase: (p, pk) => { phaseNow = p; picked = pk },
          shuffle: () => { shuffleT = 0 },
        }

        const ray = new THREE.Raycaster()
        const ndc = new THREE.Vector2()
        const onMove = (e: PointerEvent) => {
          const r = renderer.domElement.getBoundingClientRect()
          mouse.tx = ((e.clientX - r.left) / r.width) * 2 - 1
          mouse.ty = -(((e.clientY - r.top) / r.height) * 2 - 1)
          mouse.inside = true
          ndc.set(mouse.tx, mouse.ty)
          ray.setFromCamera(ndc, camera)
          const hit = ray.intersectObjects(cards.map((c) => c.group), true)[0]
          let idx = -1
          if (hit) { let o: any = hit.object; while (o && o.userData.index === undefined) o = o.parent; idx = o?.userData.index ?? -1 }
          hover = idx
          renderer.domElement.style.cursor = idx >= 0 ? 'pointer' : ''
        }
        const onLeave = () => { mouse.inside = false; mouse.tx = 0; mouse.ty = 0; hover = -1 }
        const onClick = () => { if (hover >= 0) pickRef.current(hover) }
        renderer.domElement.addEventListener('pointermove', onMove)
        renderer.domElement.addEventListener('pointerleave', onLeave)
        renderer.domElement.addEventListener('click', onClick)

        const resize = () => {
          const w = mount.clientWidth || 900
          const h = Math.max(380, Math.min(620, w * 0.62))
          renderer.setSize(w, h)
          camera.aspect = w / h; camera.updateProjectionMatrix()
        }
        resize()
        const ro = new ResizeObserver(resize); ro.observe(mount)

        const clock = new THREE.Clock()
        let raf = 0
        const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
        const tick = () => {
          if (disposed) return
          raf = requestAnimationFrame(tick)
          const dt = Math.min(0.05, clock.getDelta())
          const t = clock.elapsedTime
          mouse.x += (mouse.tx - mouse.x) * 0.08
          mouse.y += (mouse.ty - mouse.y) * 0.08
          point.position.set(mouse.x * 6, mouse.y * 3.5 + 1, 6)
          beam.material.opacity = mouse.inside ? 0.9 : 0.5
          beam.position.x = mouse.x * 0.7

          // Shuffle: 6 pair swaps over ~2s, arcing between slots.
          let swapA = -1, swapB = -1, swapK = 0
          if (shuffleT >= 0) {
            shuffleT += dt / 2
            if (shuffleT >= 1) {
              shuffleT = -1
              // settle into a rotated order
              cards.forEach((c) => { c.slot = (c.slot + 1) % 3 })
            } else {
              const step = Math.min(5, Math.floor(shuffleT * 6))
              swapK = ease((shuffleT * 6) % 1)
              const pairs = [[0, 1], [1, 2], [0, 2], [0, 1], [1, 2], [0, 2]]
              ;[swapA, swapB] = pairs[step]
            }
          }
          cards.forEach((c, i) => {
            const isPicked = phaseNow === 'picked' && i === picked
            const faceDown = phaseNow === 'down' || phaseNow === 'shuffling' ||
              (phaseNow === 'picked' && i !== picked)
            const flipTarget = faceDown ? Math.PI : 0
            c.flip += (flipTarget - c.flip) * Math.min(1, dt * 5)
            const liftTarget = hover === i && phaseNow !== 'shuffling' ? 1 : 0
            c.lift += (liftTarget - c.lift) * Math.min(1, dt * 7)

            let slot = c.slot
            let arc = 0
            if (swapA >= 0 && (slot === swapA || slot === swapB)) {
              const other = slot === swapA ? swapB : swapA
              const a = slotPos(slot), b = slotPos(other)
              c.group.position.x = a.x + (b.x - a.x) * swapK
              c.group.position.y = a.y + (b.y - a.y) * swapK + Math.sin(swapK * Math.PI) * 0.85
              c.group.rotation.z = a.rot + (b.rot - a.rot) * swapK
              arc = 1
            }
            if (!arc) {
              const base = isPicked ? { x: 0, y: 0.32, rot: 0 } : slotPos(slot)
              const neighbourSpread = hover >= 0 && hover !== i ? Math.sign(slot - cards[hover].slot) * 0.28 : 0
              const tx = base.x + neighbourSpread + mouse.x * 0.22 * (isPicked ? 1.4 : 1)
              const ty = base.y + c.lift * 0.52 + Math.sin(t * 1.15 + i * 1.7) * 0.045
              c.group.position.x += (tx - c.group.position.x) * Math.min(1, dt * 6)
              c.group.position.y += (ty - c.group.position.y) * Math.min(1, dt * 6)
              c.group.rotation.z += ((base.rot * (1 - c.lift)) - c.group.rotation.z) * Math.min(1, dt * 6)
            }
            const tiltY = mouse.x * 0.38 * (1 - c.lift * 0.4)
            const tiltX = -mouse.y * 0.22
            c.group.rotation.y = c.flip + tiltY
            c.group.rotation.x = tiltX
            const s = (isPicked ? 1.14 : 1) * (1 + c.lift * 0.08)
            c.group.scale.setScalar(s)
            c.rim.material.uniforms.uGlow.value = mouse.inside ? 0.55 + c.lift * 0.8 : 0.28
            c.rim.material.uniforms.uHue.value = (mouse.x + 1) / 2 + i * 0.12
          })
          renderer.render(scene, camera)
        }
        tick()
        cleanup = () => {
          cancelAnimationFrame(raf); ro.disconnect()
          renderer.domElement.removeEventListener('pointermove', onMove)
          renderer.domElement.removeEventListener('pointerleave', onLeave)
          renderer.domElement.removeEventListener('click', onClick)
          renderer.dispose()
          mount.removeChild(renderer.domElement)
        }
      } catch {
        if (!disposed) setWebglOk(false)
      }
    })()
    return () => { disposed = true; cleanup() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pickRef = useRef(pick)
  pickRef.current = pick
  const member = team[active]

  return (
    <div className="glass-team-stage relative overflow-hidden rounded-[32px]">
      <span aria-hidden className="story-grain" />
      <p aria-hidden className="glass-team-letters">TEAM</p>
      <p aria-hidden className="glass-team-letters glass-team-letters-b">RADFLOW</p>
      <div className="relative px-4 pt-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mono-label text-cyan-300">Pick a card / the team</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              We are the cards.
            </h2>
          </div>
          <p className="mono-label text-white/70">{phase === 'down' || phase === 'shuffling' ? 'Face down — pick one' : 'Hover · flip · shuffle · pick'}</p>
        </div>
      </div>

      {webglOk && !reduced ? (
        <div ref={mountRef} className="relative" role="img"
          aria-label={`Glass cards for ${team.map((m) => m.name).join(', ')}. Use the member buttons below to choose.`} />
      ) : (
        <div className="relative grid gap-4 px-4 py-8 sm:grid-cols-3 sm:px-8">
          {team.map((m, i) => (
            <button key={m.id} type="button" onClick={() => pick(i)} aria-pressed={active === i}
              className={`rounded-3xl border p-5 text-left backdrop-blur transition ${active === i ? 'border-teal-300/70 bg-white/15' : 'border-white/20 bg-white/5 hover:bg-white/10'}`}>
              {m.photo && <img src={m.photo} alt={m.name} className="h-24 w-24 rounded-full object-cover ring-4 ring-teal-400/40" />}
              <span className="mt-3 block text-lg font-extrabold text-white">{m.name}</span>
              <span className="mono-label mt-1 block text-cyan-300">{m.role}</span>
            </button>
          ))}
        </div>
      )}

      {/* Accessible controls mirror the canvas */}
      <div className="relative flex flex-wrap items-center justify-center gap-2.5 px-4 pb-2">
        {team.map((m, i) => (
          <button key={m.id} type="button" onClick={() => pick(i)} aria-pressed={active === i && phase === 'picked'}
            className={`chip-btn !rounded-full px-4 py-2.5 text-sm ${active === i ? 'chip-btn-active' : ''}`}>
            {m.name.split(' ')[0]} · {m.role}
          </button>
        ))}
        <button type="button" onClick={() => applyPhase(phase === 'down' ? 'fan' : 'down')}
          className="chip-btn !rounded-full px-4 py-2.5 text-sm">
          {phase === 'down' ? 'Flip face up' : 'Flip face down'}
        </button>
        <button type="button" onClick={shuffle} disabled={phase === 'shuffling'}
          className="chip-btn !rounded-full px-4 py-2.5 text-sm disabled:opacity-50">
          {phase === 'shuffling' ? 'Shuffling…' : 'Shuffle'}
        </button>
        <button type="button" onClick={reset} className="chip-btn !rounded-full px-4 py-2.5 text-sm">Reset</button>
      </div>

      {/* Picked member: full contributions + LinkedIn */}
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
