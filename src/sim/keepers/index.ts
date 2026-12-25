import { LIDS } from '../content.ts'
import { HALF_H } from '../dive.ts'
import type { GameEvent } from '../events.ts'
import { HATCH, chamberAt, hasRelic, inChamber, openHatch, type Chamber, type Lease } from '../lease.ts'
import { draw } from '../relics.ts'
import { createBellNine, type BellNine } from './bellnine.ts'
import { createCork, type Cork } from './cork.ts'
import { createDoorstop, type Doorstop } from './doorstop.ts'
import { createHinge, type Hinge } from './hinge.ts'
import type { Fight, KeeperId, Room } from './kinds.ts'
import { createSiphon, type Siphon } from './siphon.ts'
import { createStowaway, type Stowaway } from './stowaway.ts'

/** Every kind of keeper, told apart by `kind`. */
export type Keeper = Doorstop | Hinge | Stowaway | Siphon | Cork | BellNine

/** Builds a keeper asleep in its room. `tough` multiplies its health on later leases. */
export const createKeeper: Record<KeeperId, (room: Room, tough: number) => Keeper> = {
  doorstop: createDoorstop, hinge: createHinge, stowaway: createStowaway, siphon: createSiphon, cork: createCork, bell: createBellNine,
}

/** Back to its door, whole again. */
export function restKeeper(k: Keeper) {
  Object.assign(k, { awake: false, away: 0, hp: k.max, taken: 0, cool: 0, held: 0 })
  k.rest()
}

export const fightFor = (lease: Lease, chamber: Chamber, out: GameEvent[]): Fight => ({
  lease, chamber, d: lease.dive, out,
  tell: lease.print.includes('early') ? 0.8 : 1,
  cue: (cue, x, y) => { out.push({ type: 'keeper', keeper: chamber.keeper.kind, cue, x, y }) },
})

/** Wakes, runs, settles and retires every keeper. */
export function stepKeepers(lease: Lease, dt: number, out: GameEvent[]) {
  const { dive: d } = lease
  for (const c of lease.chambers) {
    const k = c.keeper
    const f = fightFor(lease, c, out)
    if (!c.told && d.grounded && Math.floor(d.y + HALF_H + 0.1) === c.floor) c.told = true
    k.cool = Math.max(0, k.cool - dt)
    k.flash = Math.max(0, k.flash - dt)
    k.deaf = Math.max(0, k.deaf - dt)
    if (k.beaten) {
      stepHatch(lease, c, dt, out)
      continue
    }
    const inside = inChamber(c, d.x, d.y)
    // The Cork sleeps on until Pell has finished speaking at its door.
    const waiting = k.kind === 'cork' && (lease.radio.now?.from === 'Pell' || lease.radio.queue.includes('corkDoor'))
    if (!k.awake && inside && !waiting) {
      k.awake = c.told = true
      k.away = 0
      f.cue('wake', (c.left + c.right) / 2, c.floor - 1)
    }
    if (!k.awake) continue
    k.away = inside ? 0 : k.away + dt
    if (k.away > 2) {
      restKeeper(k)
      f.cue('settle', k.x, k.y)
      continue
    }
    const ringing = hasRelic(lease, 'fork') && d.pings.some(p => Math.hypot(k.x - p.x, k.y - p.y) < p.r)
    if (ringing && k.deaf <= 0) {
      k.held = 1
      k.deaf = 10
    }
    k.held = Math.max(0, k.held - dt)
    // Held, its clocks stop but it can still be touched and drilled. A blast may have finished it already.
    if (k.hp > 0) k.step(f, k.held > 0 ? 0 : dt)
    if (k.hp <= 0) letGo(c, out)
  }
  if (!chamberAt(lease, d.x, d.y) && !d.drill) lease.outside = { x: d.x, y: d.y }
}

/** Seconds before its hatch opens at which a keeper lets go, its relics rise and the hatch groans: the win, the reward, the door. */
const LETGO = 6
const REWARD = 3.5
export const GROAN = 2

/** The keeper gives up its door: it sleeps, and the pump behind it runs. The rest follows in `stepHatch`. */
function letGo(c: Chamber, out: GameEvent[]) {
  const k = c.keeper
  Object.assign(k, { awake: false, beaten: true, held: 0 })
  k.rest()
  c.open = true
  out.push({ type: 'keeper', keeper: k.kind, cue: 'letgo', x: k.x, y: k.y })
  // The hatch to the hall waits for plate 10, see `finale`. The Cork and Bell Nine leave no relics.
  const hall = LIDS.length
  if (c.index !== hall - 1) c.opensIn = c.index < hall ? LETGO : GROAN
}

/** What happens under a beaten keeper: it leaves two relics to choose from, the hatch gives a warning, and opens. */
function stepHatch(lease: Lease, c: Chamber, dt: number, out: GameEvent[]) {
  if (c.opensIn === undefined) return
  const before = c.opensIn
  const now = c.opensIn -= dt
  const [x, y] = [hatchMiddle(c), c.floor]
  if (before >= REWARD && now < REWARD) {
    const relics = draw(lease, 2)
    // Beside the hatch, not where the last blow falls: they wait until the Bell drives up to them.
    if (relics.length) {
      const place = { x: c.hatch - 1, y: c.floor - 0.5 }
      lease.offers.push({ ...place, relics, from: 'keeper' })
      out.push({ type: 'found', what: 'offer', ...place })
    }
  }
  if (before >= GROAN && now < GROAN) out.push({ type: 'hatch', cue: 'groans', x, y })
  if (now > 0) return
  c.opensIn = undefined
  openHatch(lease, c)
  out.push({ type: 'hatch', cue: 'opens', x, y })
}

export const hatchMiddle = (c: Chamber) => c.hatch + HATCH / 2
