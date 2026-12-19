// Wild Card technique, polished, adapted to the RadFlow team:
// Mahmoud / Omar / Nagy ARE the cards. Clear-glass Three.js slabs with
// engraved-portrait faces (tone-mapped photo + banknote hatching +
// guilloche borders), giant opaque letters behind the glass, a prism
// beam drawn BEHIND the letters, cursor-as-light rim rainbow + 4-ray
// corner glints, fan hand, group flip, auto shuffle, pick-to-centre
// reveal, reset back to the hero card (Mahmoud, Team Leader).
// Accessible DOM controls mirror every canvas action; clicks during a
// shuffle are queued; reduced-motion / WebGL failure fall back to
// static cards with the same content. No scroll trap.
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
const DOWN_LABELS = ['THIS ONE?', 'SURE?', 'LUCKY?', 'TRUST ME']
const SHUFFLE_MS = 2300

export function GlassTeam({ team }: { team: TeamMember[] }) {
  const mountRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<{
    setPhase: (p: Phase, picked: number) => void
    shuffle: () => void
    reset: () => void
  } | null>(null)
  const [active, setActive] = useState(0) // Mahmoud hero, centre by default
  const [phase, setPhase] = useState<Phase>('fan')
  const [webglOk, setWebglOk] = useState(true)
  const [hover, setHover] = useState(-1)
  const [labelIdx, setLabelIdx] = useState(0)
  const [queued, setQueued] = useState(-1)
  const phaseRef = useRef<Phase>('fan')
  const queuedRef = useRef(-1)
  const reduced = typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const applyPhase = (p: Phase, picked = active) => {
    phaseRef.current = p; setPhase(p)
    apiRef.current?.setPhase(p, picked)
  }
  const doPick = (i: number) => { setActive(i); applyPhase('picked', i) }
  const pick = (i: number) => {
    // Click queuing: during the shuffle, remember the pick and run it
    // the moment the hand settles instead of dropping or interrupting.
    if (phaseRef.current === 'shuffling') {
      queuedRef.current = i; setQueued(i); return
    }
    doPick(i)
  }
  const shuffle = () => {
    if (phaseRef.current === 'shuffling') return
    if (reduced) { applyPhase('down'); return }
    applyPhase('shuffling')
    apiRef.current?.shuffle()
    window.setTimeout(() => {
      applyPhase('down')
      if (queuedRef.current >= 0) {
        const q = queuedRef.current
        queuedRef.current = -1; setQueued(-1)
        window.setTimeout(() => doPick(q), 320)
      }
    }, SHUFFLE_MS)
  }
  const reset = () => {
    queuedRef.current = -1; setQueued(-1)
    setActive(0); applyPhase('fan', 0); apiRef.current?.reset()
  }
  const pickRef = useRef(pick); pickRef.current = pick
  const hoverRef = useRef(setHover); hoverRef.current = setHover

  // Hover pill label cycles while cards are face down.
  useEffect(() => {
    if (!(phase === 'down' || phase === 'shuffling') || hover < 0) return
    const id = window.setInterval(() => setLabelIdx((v) => (v + 1) % DOWN_LABELS.length), 900)
    return () => window.clearInterval(id)
  }, [phase, hover])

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
        renderer.toneMapping = (THREE as any).NeutralToneMapping ?? THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.05
        renderer.domElement.className = 'glass-team-canvas'
        renderer.domElement.setAttribute('aria-hidden', 'true')
        mount.appendChild(renderer.domElement)
        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100)
        camera.position.set(0, 0, 11.5)

        // Dark studio softbox environment so bevel edges have something
        // to refract; direct light stays off the glass body (no hotspot),
        // the cursor point light only wakes etching, rim and glints.
        try {
          // @ts-ignore - examples path ships with three r170
          const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js')
          const pmrem = new THREE.PMREMGenerator(renderer)
          scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
        } catch { /* environment is polish, not a requirement */ }
        const ambient = new THREE.AmbientLight(0x8fb8dd, 0.4)
        const point = new THREE.PointLight(0xffffff, 55, 30)
        point.position.set(0, 1.5, 6)
        scene.add(ambient, point)

        /* ---------- engraved textures (front portrait + back) ---------- */
        const W = 1536, H = 2112
        const guilloche = (x: CanvasRenderingContext2D, inset: number, amp: number, alpha: number) => {
          x.save()
          x.strokeStyle = `rgba(125,211,252,${alpha})`; x.lineWidth = 2.2
          for (let k = 0; k < 3; k++) {
            x.beginPath()
            const p = inset + k * 13
            for (let s = 0; s <= 1.0001; s += 0.004) {
              // wavy rectangle: sine ripple along the perimeter
              const per = s * 4, side = Math.floor(per) % 4, f = per - Math.floor(per)
              const rip = Math.sin(s * Math.PI * 2 * 46 + k * 1.7) * amp
              let px = 0, py = 0
              if (side === 0) { px = p + f * (W - 2 * p); py = p + rip }
              if (side === 1) { px = W - p + rip; py = p + f * (H - 2 * p) }
              if (side === 2) { px = W - p - f * (W - 2 * p); py = H - p + rip }
              if (side === 3) { px = p + rip; py = H - p - f * (H - 2 * p) }
              s === 0 ? x.moveTo(px, py) : x.lineTo(px, py)
            }
            x.closePath(); x.stroke()
          }
          x.restore()
        }
        const border = (x: CanvasRenderingContext2D) => {
          x.strokeStyle = 'rgba(190,225,255,.9)'; x.lineWidth = 7
          x.strokeRect(34, 34, W - 68, H - 68)
          x.strokeStyle = 'rgba(45,212,191,.75)'; x.lineWidth = 2.5
          x.strokeRect(58, 58, W - 116, H - 116)
          guilloche(x, 92, 7, 0.4)
        }
        const pulse = (x: CanvasRenderingContext2D, cx: number, cy: number, s: number) => {
          x.strokeStyle = 'rgba(45,212,191,.95)'; x.lineWidth = 9 * s; x.lineJoin = 'round'
          x.beginPath()
          const pts: [number, number][] = [[-260, 0], [-90, 0], [-40, -80], [30, 95], [90, -125], [140, 0], [260, 0]]
          pts.forEach(([px, py], i) => i ? x.lineTo(cx + px * s, cy + py * s) : x.moveTo(cx + px * s, cy + py * s))
          x.stroke()
        }
        const makeFace = (m: TeamMember) => new Promise<any>((resolve) => {
          const c = document.createElement('canvas'); c.width = W; c.height = H
          const x = c.getContext('2d')!
          x.fillStyle = 'rgba(3,8,16,.94)'; x.fillRect(0, 0, W, H)
          const finish = () => {
            // banknote hatching over the whole face
            x.save(); x.beginPath(); x.rect(120, 120, W - 240, H - 240); x.clip()
            x.strokeStyle = 'rgba(190,225,255,.13)'; x.lineWidth = 2
            for (let i = -H; i < W; i += 15) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + H, 0); x.stroke() }
            x.restore()
            border(x)
            // corner labels, mono, like a playing card index
            x.fillStyle = 'rgba(255,255,255,.94)'
            x.font = '700 52px ui-monospace, monospace'
            x.fillText('RADFLOW', 120, 168)
            x.textAlign = 'right'; x.fillText(m.id, W - 120, 168)
            x.fillText(m.initials, W - 120, H - 118); x.textAlign = 'left'
            x.fillText(m.initials, 120, H - 118)
            // CT ring + pulse etching under the portrait
            x.strokeStyle = 'rgba(125,211,252,.8)'; x.lineWidth = 6
            x.beginPath(); x.arc(W / 2, 1560, 128, 0, Math.PI * 2); x.stroke()
            pulse(x, W / 2, 1560, 0.42)
            x.fillStyle = 'rgba(255,255,255,.96)'
            x.font = '900 118px Inter, system-ui, sans-serif'
            m.name.split(' ').forEach((w, i) => x.fillText(w.toUpperCase(), 120, 1820 + i * 122))
            x.font = '700 50px ui-monospace, monospace'; x.fillStyle = 'rgba(103,232,249,.97)'
            x.fillText((m.role || '').toUpperCase(), 120, 2032)
            const tex = new THREE.CanvasTexture(c)
            tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
            resolve(tex)
          }
          if (!m.photo) { finish(); return }
          const img = new Image()
          img.onload = () => {
            // Engraved portrait: tone-mapped (grayscale, contrast curve),
            // duotone navy/teal, scan-line + hatch overlay, clipped panel.
            const px = 150, py = 220, pw = W - 300, ph = 1080
            x.save()
            x.beginPath(); (x as any).roundRect(px, py, pw, ph, 42); x.clip()
            x.filter = 'grayscale(1) contrast(1.18) brightness(0.92)'
            const scale = Math.max(pw / img.width, ph / img.height)
            const w = img.width * scale, h = img.height * scale
            x.drawImage(img, px + (pw - w) / 2, py + Math.min(0, (ph - h) * 0.18), w, h)
            x.filter = 'none'
            x.globalCompositeOperation = 'multiply'
            x.fillStyle = '#7fa8cc'; x.fillRect(px, py, pw, ph)
            x.globalCompositeOperation = 'screen'
            const g = x.createLinearGradient(px, py, px, py + ph)
            g.addColorStop(0, 'rgba(45,212,191,.20)'); g.addColorStop(1, 'rgba(4,12,24,.55)')
            x.fillStyle = g; x.fillRect(px, py, pw, ph)
            x.globalCompositeOperation = 'source-over'
            x.strokeStyle = 'rgba(6,16,30,.28)'; x.lineWidth = 2
            for (let yy = py; yy < py + ph; yy += 7) { x.beginPath(); x.moveTo(px, yy); x.lineTo(px + pw, yy); x.stroke() }
            x.strokeStyle = 'rgba(190,225,255,.20)'
            for (let i = -ph; i < pw; i += 19) { x.beginPath(); x.moveTo(px + i, py + ph); x.lineTo(px + i + ph, py); x.stroke() }
            x.restore()
            x.strokeStyle = 'rgba(190,225,255,.85)'; x.lineWidth = 5
            x.beginPath(); (x as any).roundRect(px, py, pw, ph, 42); x.stroke()
            finish()
          }
          img.onerror = finish
          img.src = m.photo
        })
        const makeBack = () => {
          const c = document.createElement('canvas'); c.width = W; c.height = H
          const x = c.getContext('2d')!
          x.fillStyle = 'rgba(4,10,20,.96)'; x.fillRect(0, 0, W, H)
          x.save(); x.beginPath(); x.rect(120, 120, W - 240, H - 240); x.clip()
          x.strokeStyle = 'rgba(125,211,252,.38)'; x.lineWidth = 3.5
          for (let i = -H; i < W + H; i += 86) {
            x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke()
            x.beginPath(); x.moveTo(i + H, 0); x.lineTo(i, H); x.stroke()
          }
          x.restore()
          border(x)
          x.strokeStyle = 'rgba(45,212,191,.92)'; x.lineWidth = 9
          x.beginPath(); x.arc(W / 2, H / 2 - 60, 300, 0, Math.PI * 2); x.stroke()
          x.strokeStyle = 'rgba(125,211,252,.55)'; x.lineWidth = 3
          x.beginPath(); x.arc(W / 2, H / 2 - 60, 262, 0, Math.PI * 2); x.stroke()
          pulse(x, W / 2, H / 2 - 60, 0.85)
          x.fillStyle = 'rgba(255,255,255,.94)'; x.textAlign = 'center'
          x.font = '700 66px ui-monospace, monospace'
          x.fillText('R A D F L O W', W / 2, H / 2 + 420)
          x.font = '700 40px ui-monospace, monospace'; x.fillStyle = 'rgba(103,232,249,.9)'
          x.fillText('PICK A CARD', W / 2, H / 2 + 500)
          const tex = new THREE.CanvasTexture(c)
          tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
          return tex
        }

        /* ---------- giant letters behind glass + prism beam behind them ---------- */
        const letterTex = (word: string) => {
          const c = document.createElement('canvas'); c.width = 2048; c.height = 460
          const x = c.getContext('2d')!
          x.clearRect(0, 0, 2048, 460)
          x.fillStyle = 'rgba(168,208,248,.96)'
          x.font = '900 400px Inter, system-ui, sans-serif'
          x.textBaseline = 'middle'
          // Justify: spread glyphs so both words share one width.
          const widths = [...word].map((ch) => x.measureText(ch).width)
          const total = widths.reduce((a, b) => a + b, 0)
          const gap = (2048 - 80 - total) / Math.max(1, word.length - 1)
          let cx = 40
          ;[...word].forEach((ch, i) => { x.fillText(ch, cx, 238); cx += widths[i] + gap })
          const tex = new THREE.CanvasTexture(c)
          tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
          return tex
        }
        const letterMat = (word: string, tint: number) => new THREE.ShaderMaterial({
          transparent: true, depthWrite: false,
          uniforms: { uMap: { value: letterTex(word) }, uReveal: { value: 0 }, uTint: { value: new THREE.Color(tint) } },
          vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uReveal; uniform vec3 uTint;
            void main(){ vec4 t=texture2D(uMap,vUv);
              float clip=smoothstep(uReveal,uReveal-0.06,vUv.x);
              gl_FragColor=vec4(uTint,t.a*0.34*clip); }`,
        })
        const lettersA = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.6), letterMat('TEAM', 0x8fc3f5))
        lettersA.position.set(0, 1.95, -2.6); lettersA.rotation.z = -0.045; lettersA.renderOrder = 1
        const lettersB = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.6), letterMat('RADFLOW', 0x5fd8c8))
        lettersB.position.set(0, -1.15, -2.6); lettersB.rotation.z = -0.045; lettersB.renderOrder = 1
        scene.add(lettersA, lettersB)

        // Beam: screen-space shader, drawn behind letters (renderOrder 0,
        // normal blending, toneMapped off) so colours stay saturated and
        // never wash to white. White before the split, then three strong
        // bands (orange / violet / blue) fanning past the card.
        const beamMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false,
          uniforms: { uOn: { value: 0.8 }, uSplit: { value: 0.5 }, uTilt: { value: 0 } },
          vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader: `varying vec2 vUv; uniform float uOn; uniform float uSplit; uniform float uTilt;
            float band(float y,float c,float w){ return exp(-pow((y-c)/w,2.0)); }
            void main(){
              float y=vUv.y-0.5+(vUv.x-0.5)*uTilt;
              float ends=smoothstep(0.0,0.14,vUv.x)*smoothstep(1.0,0.86,vUv.x);
              vec3 col=vec3(0.0); float a=0.0;
              float before=smoothstep(uSplit,uSplit-0.05,vUv.x);
              float core=band(y,0.0,0.016)+0.35*band(y,0.0,0.05);
              col+=vec3(1.0)*core*before; a+=core*before;
              float after=smoothstep(uSplit,uSplit+0.05,vUv.x);
              float fan=(vUv.x-uSplit)*0.55;
              vec3 bands=vec3(1.0,0.48,0.10)*band(y, fan,0.020)
                       + vec3(0.62,0.36,1.0)*band(y, 0.0,0.020)
                       + vec3(0.10,0.55,1.0)*band(y,-fan,0.020);
              float glow=0.30*band(y,0.0,0.09);
              col+=bands*1.6*after+vec3(0.55,0.6,1.0)*glow*after;
              a+=(bands.r+bands.g+bands.b)*0.75*after+glow*after;
              gl_FragColor=vec4(col,min(a,1.0)*uOn*ends);
            }`,
        })
        ;(beamMat as any).toneMapped = false
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(17, 4.6), beamMat)
        beam.position.set(0, 0.35, -3.4); beam.rotation.z = -0.30; beam.renderOrder = 0
        scene.add(beam)

        /* ---------- glass cards ---------- */
        const faces = await Promise.all(team.map(makeFace))
        if (disposed) return
        const back = makeBack()
        const CW = 2.35, CH = 3.25, CR = 0.17 // poker-ish slab, corner ~7% width
        const roundedShape = (w: number, h: number, r: number) => {
          const s = new THREE.Shape(), x0 = -w / 2, y0 = -h / 2
          s.moveTo(x0 + r, y0); s.lineTo(x0 + w - r, y0); s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r)
          s.lineTo(x0 + w, y0 + h - r); s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h)
          s.lineTo(x0 + r, y0 + h); s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r)
          s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0)
          return s
        }
        const slabGeo = new THREE.ExtrudeGeometry(roundedShape(CW, CH, CR), {
          depth: 0.11, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 4, curveSegments: 24,
        })
        slabGeo.center(); slabGeo.computeVertexNormals() // smooth bevel normals
        const faceGeo = new THREE.ShapeGeometry(roundedShape(CW * 0.985, CH * 0.985, CR * 0.95), 24)
        { // remap UVs from shape bounds so the engraving fills the face
          const pos = faceGeo.attributes.position, uv = faceGeo.attributes.uv
          for (let i = 0; i < pos.count; i++) {
            uv.setXY(i, (pos.getX(i) / CW) + 0.5, (pos.getY(i) / CH) + 0.5)
          }
        }
        const glass = new THREE.MeshPhysicalMaterial({
          color: 0xb4b9c1, metalness: 0, roughness: 0.03, transmission: 1,
          ior: 1.5, thickness: 0.18, dispersion: 0.85, transparent: true,
          envMapIntensity: 1.15, clearcoat: 0.5, clearcoatRoughness: 0.1,
        } as any)
        // Rim: additive bevel shell, 3-4px rainbow band brightest on the
        // edge facing the cursor, never dark all the way round, shimmering.
        const rimMat = () => new THREE.ShaderMaterial({
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
          uniforms: { uGlow: { value: 0.4 }, uLight: { value: new THREE.Vector2(0, 1) }, uTime: { value: 0 } },
          vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
            void main(){ vN=normalize(normalMatrix*normal); vP=position;
              vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz);
              gl_Position=projectionMatrix*mv; }`,
          fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
            uniform float uGlow; uniform vec2 uLight; uniform float uTime;
            vec3 rainbow(float t){
              vec3 a=vec3(1.0,0.45,0.08), b=vec3(0.62,0.36,1.0), c=vec3(0.10,0.55,1.0);
              return t<0.5 ? mix(a,b,t*2.0) : mix(b,c,(t-0.5)*2.0);
            }
            void main(){
              float fres=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.6);
              vec2 dir=normalize(vP.xy+vec2(0.0001));
              float facing=0.35+0.65*pow(max(dot(dir,normalize(uLight))*0.5+0.5,0.0),2.0);
              float ang=atan(dir.y,dir.x)/6.2831+0.5;
              float shimmer=0.85+0.15*sin(uTime*2.4+ang*25.0);
              vec3 col=rainbow(fract(ang+0.12));
              gl_FragColor=vec4(col,fres*facing*shimmer*uGlow);
            }`,
        })
        // 4-ray star glint: 2px rays, coloured fade, twinkle.
        const glintMat = () => new THREE.ShaderMaterial({
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
          uniforms: { uOn: { value: 0 }, uTime: { value: 0 } },
          vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader: `varying vec2 vUv; uniform float uOn; uniform float uTime;
            void main(){
              vec2 p=vUv-0.5; float r=length(p)*2.0;
              float rayX=exp(-pow(p.y/0.011,2.0))*exp(-abs(p.x)*5.5);
              float rayY=exp(-pow(p.x/0.011,2.0))*exp(-abs(p.y)*5.5);
              float diag=exp(-pow((p.x-p.y)/0.016,2.0))*exp(-r*3.2)
                        +exp(-pow((p.x+p.y)/0.016,2.0))*exp(-r*3.2);
              float streak=exp(-pow(p.y/0.006,2.0))*exp(-abs(p.x)*2.6)*0.8;
              float tw=0.8+0.2*sin(uTime*7.0);
              float a=(rayX+rayY+diag*0.55+streak)*tw;
              vec3 col=mix(vec3(1.0),vec3(0.45,0.75,1.0),clamp(r,0.0,1.0));
              col=mix(col,vec3(0.75,0.5,1.0),clamp(r*r,0.0,1.0)*0.6);
              gl_FragColor=vec4(col,min(a,1.0)*uOn);
            }`,
        })

        type CardObj = {
          group: any; rim: any; glint: any; slot: number; homeSlot: number
          flip: number; lift: number; spin: number; flipDelay: number; born: number
        }
        const homeSlots = [1, 0, 2] // Mahmoud centre hero, Omar left, Nagy right
        const cards: CardObj[] = team.map((m, i) => {
          const group = new THREE.Group()
          const slab = new THREE.Mesh(slabGeo, glass)
          // Etched layer: frosted, slightly rough, bump from the engraving,
          // lit by the cursor point light (standard material, not basic).
          const face = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({
            map: faces[i], bumpMap: faces[i], bumpScale: 0.35,
            roughness: 0.42, metalness: 0.05, transparent: true, opacity: 0.97,
          }))
          face.position.z = 0.095
          const backMesh = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({
            map: back, bumpMap: back, bumpScale: 0.35,
            roughness: 0.42, metalness: 0.05, transparent: true, opacity: 0.98,
          }))
          backMesh.position.z = -0.095; backMesh.rotation.y = Math.PI
          const rim = new THREE.Mesh(slabGeo, rimMat())
          rim.scale.setScalar(1.012)
          const glint = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), glintMat())
          glint.position.set(CW / 2, CH / 2, 0.16)
          group.add(slab, face, backMesh, rim, glint)
          group.userData.index = i
          group.renderOrder = 2
          scene.add(group)
          return {
            group, rim, glint, slot: homeSlots[i], homeSlot: homeSlots[i],
            flip: 0, lift: 0, spin: 0, flipDelay: 0, born: i * 0.32,
          }
        })

        /* ---------- state, tween timing, interaction ---------- */
        let phaseNow: Phase = 'fan'
        let picked = 0
        let hover = -1
        let shuffleT = -1
        let shuffleStep = -1
        let pickAt = -10
        const mouse = { x: 0, y: 0, tx: 0, ty: 0, inside: false }
        const narrow = () => mount.clientWidth < 560
        const slotPos = (slot: number) => {
          const spread = narrow() ? 1.78 : 2.78
          return { x: (slot - 1) * spread, y: slot === 1 ? 0.16 : -0.14, rot: (slot - 1) * 0.21 } // ±12° arc
        }
        apiRef.current = {
          setPhase: (p, pk) => {
            if (p === 'picked') { pickAt = clock.elapsedTime; cards[pk].spin = 0 }
            if (p === 'down' || p === 'fan') {
              // group flip: sequential, caused-by delays only
              cards.forEach((c, i) => { c.flipDelay = clock.elapsedTime + i * 0.16 })
            }
            phaseNow = p; picked = pk
          },
          shuffle: () => { shuffleT = 0; shuffleStep = -1 },
          reset: () => { cards.forEach((c) => { c.slot = c.homeSlot; c.spin = 0 }) },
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
          if (idx !== hover) { hover = idx; hoverRef.current(idx) }
          renderer.domElement.style.cursor = idx >= 0 ? 'pointer' : ''
        }
        const onLeave = () => {
          mouse.inside = false; mouse.tx = 0; mouse.ty = 0
          hover = -1; hoverRef.current(-1)
        }
        const onClick = () => { if (hover >= 0) pickRef.current(hover) }
        renderer.domElement.addEventListener('pointermove', onMove)
        renderer.domElement.addEventListener('pointerleave', onLeave)
        renderer.domElement.addEventListener('click', onClick)

        const resize = () => {
          const w = mount.clientWidth || 900
          const h = Math.max(400, Math.min(640, w * 0.62))
          renderer.setSize(w, h)
          camera.aspect = w / h
          camera.position.z = w < 560 ? 15.5 : w < 820 ? 13 : 11.5
          // letter planes sized to fit the viewport width
          const fit = Math.min(1, (w / 900))
          lettersA.scale.setScalar(Math.max(0.62, fit))
          lettersB.scale.setScalar(Math.max(0.62, fit))
          camera.updateProjectionMatrix()
        }
        resize()
        const ro = new ResizeObserver(resize); ro.observe(mount)

        const clock = new THREE.Clock()
        let raf = 0
        // cubic-bezier(0.65,0,0.25,1) approximation for object moves
        const bez = (t: number) => {
          const u = 1 - t
          return 3 * u * u * t * 0 + 3 * u * t * t * 0.25 + t * t * t +
            (3 * u * u * t * 0.65) * t * 0.55
        }
        const easeIO = (t: number) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
        const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

        const tick = () => {
          if (disposed) return
          raf = requestAnimationFrame(tick)
          const dt = Math.min(0.05, clock.getDelta())
          const t = clock.elapsedTime
          // one weighted lerp (0.08), no springs, no overshoot
          mouse.x += (mouse.tx - mouse.x) * 0.08
          mouse.y += (mouse.ty - mouse.y) * 0.08
          point.position.set(mouse.x * 6.5, mouse.y * 3.6 + 1, 6)
          point.intensity = mouse.inside ? 55 : 14 // leave: dim, edges only

          // letters clip-reveal on entrance, parallax opposite the cards
          const reveal = clamp01((t - 0.15) / 1.25)
          lettersA.material.uniforms.uReveal.value = reveal
          lettersB.material.uniforms.uReveal.value = clamp01((t - 0.47) / 1.25)
          lettersA.position.x = -mouse.x * 0.34
          lettersB.position.x = -mouse.x * 0.34
          // beam follows the light, hides when it sits over the centre card
          const overCard = mouse.inside && Math.abs(mouse.x) < 0.22 && Math.abs(mouse.y) < 0.45
          beamMat.uniforms.uOn.value += ((mouse.inside && !overCard ? 0.95 : 0.35) - beamMat.uniforms.uOn.value) * 0.08
          beamMat.uniforms.uSplit.value = 0.5 + mouse.x * 0.16
          beamMat.uniforms.uTilt.value = mouse.y * 0.35
          beam.position.x = mouse.x * 0.8

          /* shuffle: group flip first, then 7 pair swaps arcing in the
             fan, speeding up then settling (~2.3s total) */
          let swapCards: [number, number] | null = null
          let swapK = 0
          if (shuffleT >= 0) {
            shuffleT += dt / (SHUFFLE_MS / 1000)
            const pairs: [number, number][] = [[0, 1], [1, 2], [0, 2], [0, 1], [1, 2], [0, 2], [0, 1]]
            if (shuffleT >= 1) {
              // commit the final swap, settle
              if (shuffleStep >= 0 && shuffleStep < pairs.length) {
                const [sa, sb] = pairs[shuffleStep]
                cards.forEach((c) => { if (c.slot === sa) c.slot = -9 })
                cards.forEach((c) => { if (c.slot === sb) c.slot = sa })
                cards.forEach((c) => { if (c.slot === -9) c.slot = sb })
              }
              shuffleT = -1; shuffleStep = -1
            } else {
              const stepped = easeIO(shuffleT) * pairs.length
              const step = Math.min(pairs.length - 1, Math.floor(stepped))
              if (step !== shuffleStep) {
                if (shuffleStep >= 0) { // commit previous swap
                  const [sa, sb] = pairs[shuffleStep]
                  cards.forEach((c) => { if (c.slot === sa) c.slot = -9 })
                  cards.forEach((c) => { if (c.slot === sb) c.slot = sa })
                  cards.forEach((c) => { if (c.slot === -9) c.slot = sb })
                }
                shuffleStep = step
              }
              swapK = bez(clamp01(stepped - step))
              swapCards = pairs[step]
            }
          }

          cards.forEach((c, i) => {
            const isPicked = phaseNow === 'picked' && i === picked
            const faceDown = phaseNow === 'down' || phaseNow === 'shuffling' ||
              (phaseNow === 'picked' && i !== picked)
            // picked card: spin-flip once, face swaps at the 90° point
            let spinY = 0
            if (isPicked) {
              const k = clamp01((t - pickAt) / 0.95)
              spinY = bez(k) * Math.PI * 2
            }
            const flipTarget = faceDown ? Math.PI : 0
            if (t >= c.flipDelay) c.flip += (flipTarget - c.flip) * Math.min(1, dt * 5.2)
            const liftTarget = hover === i && phaseNow !== 'shuffling' ? 1 : 0
            c.lift += (liftTarget - c.lift) * Math.min(1, dt * 7)

            // entrance: cards rise/drop in, staggered 0.32s apart
            const bornK = bez(clamp01((t - c.born) / 0.9))
            const bornY = (1 - bornK) * -3.4

            let arcing = false
            if (swapCards && (c.slot === swapCards[0] || c.slot === swapCards[1])) {
              const other = c.slot === swapCards[0] ? swapCards[1] : swapCards[0]
              const a = slotPos(c.slot), b = slotPos(other)
              c.group.position.x = a.x + (b.x - a.x) * swapK
              c.group.position.y = a.y + (b.y - a.y) * swapK + Math.sin(swapK * Math.PI) * 0.9 + bornY
              c.group.position.z = Math.sin(swapK * Math.PI) * 0.55
              c.group.rotation.z = a.rot + (b.rot - a.rot) * swapK
              arcing = true
            }
            if (!arcing) {
              const base = isPicked ? { x: 0, y: 0.34, rot: 0 } : slotPos(c.slot)
              const neighbourSpread = hover >= 0 && hover !== i && phaseNow !== 'picked'
                ? Math.sign(c.slot - cards[hover].slot) * 0.34 : 0
              const tx = base.x + neighbourSpread + mouse.x * 0.3 * (isPicked ? 1.5 : 1)
              const ty = base.y + c.lift * 0.58 + Math.sin(t * 1.15 + i * 1.7) * 0.04 + bornY
              const lerpK = Math.min(1, dt * 6)
              c.group.position.x += (tx - c.group.position.x) * lerpK
              c.group.position.y += (ty - c.group.position.y) * lerpK
              c.group.position.z += ((isPicked ? 0.7 : 0) - c.group.position.z) * lerpK
              c.group.rotation.z += ((base.rot * (1 - c.lift)) - c.group.rotation.z) * lerpK
            }
            // tilt toward the light, up to ~22°
            const tiltY = mouse.x * 0.38 * (1 - c.lift * 0.35)
            const tiltX = -mouse.y * 0.24
            c.group.rotation.y = c.flip + tiltY + spinY
            c.group.rotation.x = tiltX
            const heroBoost = i === 0 && phaseNow === 'fan' ? 1.07 : 1
            const s = (isPicked ? 1.16 : heroBoost) * (1 + c.lift * 0.08) * (narrow() ? 0.92 : 1)
            c.group.scale.setScalar(s)

            // rim + glint follow the cursor light
            const lx = mouse.x * 6.5 - c.group.position.x
            const ly = mouse.y * 3.6 + 1 - c.group.position.y
            c.rim.material.uniforms.uLight.value.set(lx, ly)
            c.rim.material.uniforms.uTime.value = t
            c.rim.material.uniforms.uGlow.value = mouse.inside ? 0.65 + c.lift * 0.9 : 0.3
            const cornerX = Math.sign(lx || 1) * (CW / 2)
            const cornerY = Math.sign(ly || 1) * (CH / 2)
            c.glint.position.x += (cornerX - c.glint.position.x) * 0.12
            c.glint.position.y += (cornerY - c.glint.position.y) * 0.12
            c.glint.material.uniforms.uTime.value = t + i * 2.1
            const facing = clamp01(1 - Math.hypot(lx, ly) / 9)
            c.glint.material.uniforms.uOn.value = mouse.inside ? 0.25 + facing * 0.75 + c.lift * 0.4 : 0.12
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
          if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement)
        }
      } catch {
        if (!disposed) setWebglOk(false)
      }
    })()
    return () => { disposed = true; cleanup() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const member = team[active]
  const faceDown = phase === 'down' || phase === 'shuffling'
  const pillText = hover >= 0
    ? (faceDown ? DOWN_LABELS[labelIdx] : `${team[hover].name} · ${team[hover].role}`)
    : queued >= 0 ? `Queued: ${team[queued].name.split(' ')[0]}`
    : faceDown ? 'Face down — pick one' : 'Hover · flip · shuffle · pick'

  return (
    <div className="glass-team-stage relative overflow-hidden rounded-[32px]">
      <span aria-hidden className="story-grain" />
      <div className="relative px-4 pt-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mono-label glass-label-in text-cyan-300">Pick a card / the team</p>
            <h2 className="glass-label-in mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
              style={{ animationDelay: '.32s' }}>
              We are the cards.
            </h2>
          </div>
          <p className="mono-label glass-label-in text-white/70" style={{ animationDelay: '.64s' }}>
            {phase === 'shuffling' ? 'Shuffling…' : faceDown ? 'Face down — pick one' : 'Hover · flip · shuffle · pick'}
          </p>
        </div>
      </div>

      {webglOk && !reduced ? (
        <div className="relative">
          <div ref={mountRef} className="relative" role="img"
            aria-label={`Glass cards for ${team.map((m) => m.name).join(', ')}. Use the member buttons below to choose.`} />
          {/* hover pill label, pops above the hand */}
          <p aria-hidden className={`glass-hover-pill ${hover >= 0 || queued >= 0 ? 'is-on' : ''}`}>
            {pillText}
          </p>
        </div>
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
            className={`chip-btn !rounded-full px-4 py-2.5 text-sm ${active === i ? 'chip-btn-active' : ''} ${queued === i ? 'ring-2 ring-amber-300' : ''}`}>
            {m.name.split(' ')[0]} · {m.role}{queued === i ? ' · queued' : ''}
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

      {/* Picked member reveal: photo, name, role, contributions, LinkedIn */}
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
