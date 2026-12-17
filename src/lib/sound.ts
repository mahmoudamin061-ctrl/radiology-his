// ============================================================================
// Subtle notification sounds, generated with WebAudio — no audio assets,
// no dependencies. Two distinct voices:
//   standard — soft, gentle two-note chime (success / info / arrivals)
//   alert    — lower double-tone (errors / warnings / critical items)
// Browsers block audio before a user gesture, so the AudioContext is only
// created/resumed after the first pointer/key interaction; calls before
// that (or while muted, or in a burst) are silently skipped.
// ============================================================================

export type SoundKind = 'standard' | 'alert'

const MUTE_KEY = 'radflow-sound'
let ctx: AudioContext | null = null
let unlocked = false
let lastPlayed = 0
let listenersInstalled = false

export function isSoundMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === 'off' } catch { return false }
}

export function setSoundMuted(muted: boolean) {
  try { localStorage.setItem(MUTE_KEY, muted ? 'off' : 'on') } catch { /* private mode */ }
}

/** Create/resume the context. Only ever called from a user gesture. */
function unlock() {
  unlocked = true
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext
      if (!AC) return
      ctx = new AC()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  } catch { ctx = null }
}

/** Arm the first-gesture unlock (idempotent, safe to call anywhere). */
export function armNotificationSounds() {
  if (listenersInstalled || typeof window === 'undefined') return
  listenersInstalled = true
  const onGesture = () => unlock()
  window.addEventListener('pointerdown', onGesture)
  window.addEventListener('keydown', onGesture)
}

/** One soft sine note with a gentle attack and exponential decay. */
function tone(freq: number, startAt: number, dur: number, peak: number, type: OscillatorType = 'sine') {
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.0001, startAt)
  gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur)
  osc.connect(gain).connect(ctx.destination)
  osc.start(startAt)
  osc.stop(startAt + dur + 0.05)
}

/**
 * Play a notification sound. Silently no-ops when muted, before the first
 * user interaction (autoplay policy), or within 800ms of the last sound
 * (burst coalescing — a stack of toasts chimes once).
 */
export function playNotificationSound(kind: SoundKind = 'standard') {
  armNotificationSounds()
  if (!unlocked || !ctx || isSoundMuted()) return
  const now = Date.now()
  if (now - lastPlayed < 800) return
  lastPlayed = now
  try {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    const t = ctx.currentTime + 0.01
    if (kind === 'alert') {
      // Lower, firmer double-tone — clearly distinct from the chime.
      tone(392, t, 0.22, 0.05, 'triangle')        // G4
      tone(311.13, t + 0.16, 0.3, 0.05, 'triangle') // Eb4
    } else {
      // Soft rising two-note chime.
      tone(880, t, 0.22, 0.04)                    // A5
      tone(1174.66, t + 0.1, 0.3, 0.035)          // D6
    }
  } catch { /* audio unavailable — stay silent */ }
}
