import { BOTTOM, WORLD_H, placeIndexAt } from '../sim/content.ts'
import type { GameEvent } from '../sim/events.ts'
import { chamberAt, fightIn, type Lease } from '../sim/lease.ts'
import { stat } from '../sim/rig.ts'
import { createAround } from './around.ts'
import { createBellSound } from './bell.ts'
import { createCues, type Tap } from './cues.ts'
import { createDesk } from './desk.ts'
import { createMusic } from './music.ts'
import { createVoices } from './radio.ts'
import { PLACE_PIECES, type Mood, type PieceId } from './score.ts'

/** Tiles from which a keeper on its door is felt in the music. */
const NEAR = 20

function pieceFor(lease: Lease): PieceId | undefined {
  const { finale, dive: d } = lease
  if (finale.stage === 'ringing') return 'ringing'
  if (finale.stage === 'climb' || finale.stage === 'done') return finale.ending
  if (lease.loss) return undefined
  const fight = fightIn(lease)
  if (fight) return fight.keeper.kind
  if (lease.docked || lease.ride) return 'dock'
  // Between the last keeper and the wheel there is only the hall, and the marks you carry.
  if (d.y > BOTTOM || chamberAt(lease, d.x, d.y)?.keeper.kind === 'cork') return 'hall'
  return PLACE_PIECES[placeIndexAt(d.y)]
}

const moodOf = (lease: Lease): Mood => {
  const { dive: d, chambers, plates, finale } = lease
  const fight = fightIn(lease)?.keeper
  const near = Math.max(0, ...chambers.filter(c => !c.keeper.beaten).map(({ keeper: k }) => 1 - Math.hypot(k.x - d.x, k.y - d.y) / NEAR))
  return {
    dry: Math.max(0, Math.min(1, 1.5 - (4 * d.rig.fuel) / stat(d.rig, 'tank'))),
    near,
    hurt: fight ? 1 - fight.hp / fight.max : 0,
    marks: Array.from({ length: 10 }, (_, n) => !plates.some(p => p.n === n && !p.found)),
    dock: lease.docked?.index ?? 0,
    rung: finale.notes,
  }
}

/**
 * Everything heard: the music, the voices and every note made on the spot, rock and beasts recorded where `samples` has them. `react` takes what the simulation reports, `frame` runs once per rendered
 * frame. It wakes by itself with the first key or click and sleeps while the tab is hidden.
 * Until the game first runs it plays the title theme. `ctx` is only given to render without speakers.
 */
export function createSound(ctx: AudioContext | OfflineAudioContext = new AudioContext()) {
  const desk = createDesk(ctx)
  const bell = createBellSound(desk)
  const around = createAround(desk)
  const cues = createCues(desk)
  const voices = createVoices(desk)
  const music = createMusic(desk)
  let title = true

  if (ctx instanceof AudioContext) {
    const wake = () => { if (ctx.state !== 'running' && !document.hidden) void ctx.resume() }
    // Captured, because an open screen swallows the keys it uses.
    addEventListener('keydown', wake, { capture: true })
    addEventListener('pointerdown', wake, { capture: true })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx.suspend()
      // A context that was never allowed to start stays shut until somebody touches the game.
      else if (ctx.currentTime > 0) void ctx.resume()
    })
  }
  /** Before the first key nothing is played: it would all go off at once when the sound wakes. */
  const awake = () => ctx.currentTime > 0

  return {
    /** One sound per event worth hearing. */
    react(e: GameEvent, lease: Lease) {
      if (!awake()) return
      if (e.type === 'said') voices.say(e.card)
      else if (e.type === 'note') music.ring(e.n)
      else if (e.type === 'empty') bell.die()
      else cues.react(e, lease)
    },

    /** Once per rendered frame: the sounds that go on, and the music. `held` is true while a screen covers the game. */
    frame(lease: Lease, dt: number, held: boolean) {
      if (!awake()) return
      if (!held) title = false
      desk.sweep()
      const { finale, dive: d } = lease
      const ending = finale.stage === 'ringing' || finale.stage === 'climb' || finale.stage === 'done'
      const running = !held && !ending
      bell.frame(lease, dt, running && !lease.loss && !lease.ride)
      around.frame(lease, dt, running)
      // A dock's radio plays on behind the workshop, and an ending behind its last page.
      const covered = held && !title && !lease.docked && finale.stage !== 'done'
      const depth = title || lease.docked ? 0 : ending ? 0.3 : Math.max(0, Math.min(1, d.y / WORLD_H))
      music.frame(title ? 'title' : pieceFor(lease), moodOf(lease), { depth, dt, held: covered })
    },

    /** One of the three faders in the settings, 0 to 1. */
    volume(which: 'music' | 'effects' | 'voices', level: number) { desk[which].set(level * level, 0.03) },

    /** A sound for something only the interface knows about. */
    tap(what: Tap) { if (awake()) cues.tap(what) },

    /** Call when a new lease starts: whatever was still sounding is let go. */
    reset() {
      title = false
      desk.hush()
      music.reset()
    },
  }
}
export type Sound = ReturnType<typeof createSound>
