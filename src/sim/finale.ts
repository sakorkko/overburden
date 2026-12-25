import type { Controls } from '../controls.ts'
import { LIDS, WORLD_H } from './content.ts'
import { placeBell } from './dive.ts'
import type { GameEvent } from './events.ts'
import { afterJoust } from './keepers/bellnine.ts'
import { GROAN, hatchMiddle } from './keepers/index.ts'
import { WHEEL, inChamber, marks, type Finale, type Lease } from './lease.ts'
import { say } from './radio.ts'
import type { EndingId } from './script.ts'
import { T, at } from './world.ts'

/** Seconds the camera takes from the wheel to the surface. */
export const CLIMB_SECONDS = 46
/** Seconds between one note and the next one being accepted, and the pause after the last. */
const NOTE_GAP = 0.45
const AFTER_RINGING = 3

export const atWheel = ({ dive: d, finale, loss }: Lease) => !loss && finale.stage === 'wheel' && !finale.ending && d.grounded && Math.abs(d.x - WHEEL.x) < 2.5 && d.y > WHEEL.floor - 4

/** Runs from the last keeper's sleep to the wheel: the hatch to the hall, and the choice becoming possible. */
export function stepHall(lease: Lease, dt: number) {
  const { dive: d, finale } = lease
  const cork = lease.chambers[LIDS.length - 1]!
  const hall = lease.chambers[LIDS.length]!
  const shut = d.world.tiles[at(cork.hatch, cork.floor)] === T.IRON
  const read = !lease.plates.some(p => p.n === 9 && !p.found)
  if (shut && cork.open && read && inChamber(cork, d.x, d.y) && Math.abs(d.x - hatchMiddle(cork)) < 4) cork.opensIn ??= GROAN
  if (hall.keeper.beaten && finale.stage === 'locked') finale.stage = 'wheel'
  if (hall.keeper.beaten && hall.keeper.kind === 'bell') afterJoust(hall.keeper, finale.truce, hall, dt)
}

/** Puts the player's hands on the wheel. Ringing needs all ten marks. */
export function choose(lease: Lease, ending: EndingId, out: GameEvent[]) {
  const { finale, radio } = lease
  if (!atWheel(lease) || (ending === 'ring' && marks(lease) < 10)) return
  // Nothing moves it from here on.
  placeBell(lease.dive, lease.dive.x, WHEEL.floor)
  finale.ending = ending
  finale.t = 0
  if (ending === 'ring') finale.stage = 'ringing'
  // Whatever was still being said is over.
  Object.assign(radio, { queue: [], rest: [], now: undefined, t: 0 })
  const line = ending === 'ring' ? (lease.number === 1 ? 'ringing' : 'laterRinging') : finale.truce ? (ending === 'open' ? 'openAfterTruce' : 'shutAfterTruce') : undefined
  if (line) {
    // Whoever left during an ending chooses again and hears it again.
    radio.heard.delete(line)
    say(radio, line)
  }
  if (ending !== 'ring') out.push({ type: 'ending', ending })
}

/** True while the ending has the stage and the Bell stands still. */
export function stepFinale(lease: Lease, controls: Controls, dt: number, out: GameEvent[]): boolean {
  const { finale, radio } = lease
  if (!finale.ending) return false
  if (finale.stage === 'wheel') {
    // The climb has words of its own, so it waits for Pell's.
    if (radio.now || radio.queue.length) return true
    finale.stage = 'climb'
  }
  finale.t += dt
  if (finale.stage === 'ringing') {
    if (finale.notes < 10 && finale.t > NOTE_GAP && controls.pressed('sonar')) {
      out.push({ type: 'note', n: finale.notes++ })
      finale.t = 0
    }
    if (finale.notes === 10 && finale.t > AFTER_RINGING) {
      finale.stage = 'climb'
      finale.t = 0
      out.push({ type: 'ending', ending: 'ring' })
    }
  }
  if (finale.stage === 'climb' && finale.t > CLIMB_SECONDS) finale.stage = 'done'
  return true
}

/** Back to the wheel after an ending, to see the others. */
export function backToWheel(lease: Lease) {
  lease.finale = { ...lease.finale, stage: 'wheel', ending: undefined, notes: 0, t: 0 }
}

/** Let go, the sea is in a hurry, which leaves time for its one summer: second of the climb, second of the pictures. */
const HURRY = [[0, 0], [25, 36.5], [33, 41.6], [36.5, 44.2], [CLIMB_SECONDS, CLIMB_SECONDS]] as const

/** Seconds into the pictures of the climb. */
export function climbTime({ ending, t }: Finale) {
  const i = HURRY.findIndex(([at]) => t < at)
  if (ending !== 'open' || i < 1) return t
  const [[a, from], [b, to]] = [HURRY[i - 1]!, HURRY[i]!]
  return from + (to - from) * (t - a) / (b - a)
}

/** The row the sea has risen to, or undefined while it is still asleep. Ringing lifts it a step per note, the climb the rest. */
export function waterRow({ finale }: Lease): number | undefined {
  const { stage, ending, notes } = finale
  if (!ending || ending === 'shut' || stage === 'wheel') return undefined
  const climbed = stage === 'done' ? 1 : stage === 'climb' ? Math.min(1, climbTime(finale) / (CLIMB_SECONDS * 0.8)) : 0
  if (ending === 'open') return WORLD_H - (WORLD_H + 6) * climbed
  const rung = WHEEL.floor - notes * 6
  return rung + (1 - rung) * climbed
}
