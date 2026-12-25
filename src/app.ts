import type { WebGPURenderer } from 'three/webgpu'
import type { Sound } from './audio/sound.ts'
import { createDev } from './dev.ts'
import type { createInput } from './input.ts'
import { runLoop } from './loop.ts'
import { onSettings } from './settings.ts'
import { oreById } from './sim/content.ts'
import type { GameEvent } from './sim/events.ts'
import { createLease, fightIn, type Lease, type Signing } from './sim/lease.ts'
import { LEASE_KEY, loadLease, saveLease } from './sim/save.ts'
import { stepLease } from './sim/step.ts'
import { createUi } from './ui/index.ts'
import { createView, type View } from './view/view.ts'

const SAVE_SECONDS = 10

interface Setup {
  renderer: WebGPURenderer
  backend: string
  /** Overlay above the canvas, for everything made of words. */
  mount: HTMLElement
  input: ReturnType<typeof createInput>
  sound: Sound
  query: URLSearchParams
}

/** What the interface can ask of the game. */
export interface Game {
  readonly lease: Lease
  readonly backend: string
  /** For the settings (`volume`) and for sounds only a screen knows about (`tap`). */
  readonly sound: Sound
  /** Whether the lease came out of storage, was too damaged to read, or is new. */
  readonly stored: 'found' | 'unreadable' | 'none'
  /** Runs a command on the lease (buying, choosing, riding the lift), lets everybody react to it, and saves. */
  act(command: (lease: Lease, out: GameEvent[]) => void): void
  /** Tears up the present lease and starts the one that was signed. */
  sign(signing: Signing): void
}

/** Ties the parts together: the simulation steps, the view, the sound and the interface react to what it reports. */
export function startApp({ renderer, backend, mount, input, sound, query }: Setup) {
  const plot = Number(query.get('seed'))
  const loaded = loadLease()
  let lease = typeof loaded === 'object' ? loaded : createLease({ seed: plot || Math.floor(Math.random() * 1e9), number: 1, terms: 'standard', print: [], after: undefined, kept: undefined, known: [], calledBefore: undefined })
  let view: View = createView(renderer, lease)
  // The first picture takes the longest, so it is drawn before there is anything to press.
  view.render(1, 0, true)
  let frozen = 0
  let saveAt = 0
  let held = false
  /** Another window has the lease now. This one keeps its hands off it, and catches up when somebody comes back to it. */
  let elsewhere = false
  let warned = false

  const react = (events: readonly GameEvent[]) => {
    for (const e of events) {
      view.react(e)
      sound.react(e, lease)
      ui.react(e)
      // A blink of stillness makes a heavy hit land.
      if (e.type === 'keeper') frozen = Math.max(frozen, { hit: 0.08, slam: 0.03, bite: 0.07, letgo: 0.25 }[e.cue as 'hit'] ?? 0)
      if (e.type === 'hurt' && e.amount >= 1 || e.type === 'blast') frozen = Math.max(frozen, 0.05)
      if (e.type === 'ore' && e.kept && oreById(e.ore).value >= 100) frozen = Math.max(frozen, 0.035)
      if (e.type === 'docked' || e.type === 'lost' || e.type === 'plate' || e.type === 'found' || (e.type === 'keeper' && e.cue === 'letgo')) saveAt = 0
    }
  }
  const save = () => {
    saveAt = lease.clock + SAVE_SECONDS
    // Whoever reloads in a fight starts again from before it.
    if (elsewhere || fightIn(lease)) return
    if (saveLease(lease) || warned || !lease.clock) return
    warned = true
    ui.notice('This browser will not keep your lease. Close the page and it is gone.', 10, true)
  }
  const game: Game = {
    get lease() { return lease },
    backend,
    sound,
    stored: typeof loaded === 'object' ? 'found' : loaded ?? 'none',
    act(command) {
      const out: GameEvent[] = []
      command(lease, out)
      react(out)
      save()
    },
    sign(signing) {
      lease = createLease(plot ? { ...signing, seed: plot } : signing)
      view.dispose()
      sound.reset()
      view = createView(renderer, lease)
      save()
    },
  }
  const dev = query.has('dev') ? createDev(game) : undefined
  const ui = createUi(mount, game, { skipTitle: !!dev })
  onSettings(({ music, effects, voices }) => {
    sound.volume('music', music)
    sound.volume('effects', effects)
    sound.volume('voices', voices)
  })
  // A lease nobody has signed has no time on it, and is not kept.
  document.addEventListener('visibilitychange', () => { if (document.hidden && lease.clock > 0) save() })

  addEventListener('storage', e => { if (e.key === LEASE_KEY && !document.hasFocus()) elsewhere = true })
  const catchUp = () => { if (elsewhere && !document.hidden) location.reload() }
  addEventListener('focus', catchUp)
  document.addEventListener('visibilitychange', catchUp)

  runLoop(dt => {
    if (ui.holding !== held) {
      held = ui.holding
      input.flush()
    }
    if (held) return
    if (frozen > 0) {
      frozen -= dt
      return
    }
    react(stepLease(lease, input, dt))
    if (lease.clock > saveAt) save()
  }, (alpha, dt) => {
    const still = held || frozen > 0
    view.render(still ? 1 : alpha, dt, still)
    sound.frame(lease, dt, held)
    ui.render(dt)
  })
}
