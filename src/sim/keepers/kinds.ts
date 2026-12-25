import { PARTS } from '../content.ts'
import type { GameEvent, KeeperCue } from '../events.ts'
import { addFuel, stat } from '../rig.ts'
import { hurt, knock, type Dive } from '../dive.ts'
import type { Chamber, Lease } from '../lease.ts'
import { T, at } from '../world.ts'

/** In the order they are met. `bell` is Bell Nine, or your own old Bell on later leases. */
export const KEEPER_IDS = ['doorstop', 'hinge', 'stowaway', 'siphon', 'cork', 'bell'] as const
export type KeeperId = (typeof KEEPER_IDS)[number]

/**
 * `drill` is the drill level a keeper is meant for, `shares` how many openings it takes to beat, `bite` its damage.
 * Health is worked out so that one opening, drilled well with that drill, takes exactly one share.
 */
export const KEEPER_INFO = {
  doorstop: { name: 'The Doorstop', hint: 'Plated in front, soft on top. Let it hit a wall.', drill: 1, shares: 5, bite: 12 },
  hinge: { name: 'The Hinge', hint: 'Give it something to choke on.', drill: 2, shares: 4, bite: 14 },
  stowaway: { name: 'The Stowaway', hint: 'It is in the walls. Watch the dust.', drill: 3, shares: 8, bite: 21 },
  siphon: { name: 'The Siphon', hint: 'It drinks through the walls. Mind the tide.', drill: 4, shares: 6, bite: 18 },
  cork: { name: 'The Cork', hint: 'Its back opens when it breathes out.', drill: 4, shares: 5, bite: 54 },
  bell: { name: 'Bell Nine', hint: 'Amber means it is coming.', drill: 4, shares: 6, bite: 30 },
} as const satisfies Record<KeeperId, { name: string; hint: string; drill: number; shares: number; bite: number }>

export interface Room { left: number; right: number; top: number; floor: number }

/** What every keeper has. Each kind adds its own fields and a `kind` that tells them apart. */
export interface KeeperBase {
  /** Middle of its body sideways, and the row its feet (or for a hanging one, its lowest point) are at. */
  x: number
  y: number
  hp: number
  max: number
  awake: boolean
  /** Let go of its door: asleep for good. */
  beaten: boolean
  /** Seconds the player has been out of the chamber. */
  away: number
  /** Health taken since the pink last opened. One opening never gives more than one share. */
  taken: number
  /** Seconds before it can be struck again. */
  cool: number
  /** Seconds left of the white flash after a hit. */
  flash: number
  /** Seconds the Drowned Fork still holds it, and before it can again. */
  held: number
  deaf: number
  /** Runs it while it is awake and not held. Health at zero means it lets go. */
  step(f: Fight, dt: number): void
  /** Back to its door and its first mode. Health and timers above are reset by the caller. */
  rest(): void
  /** A blast went off at (x, y). Bone shrugs it off; on pink it counts as two drill hits. */
  blast(f: Fight, x: number, y: number, radius: number): void
}

/** Health in drill hits: `HITS` clean hits by the drill it is meant for make one share. */
const HITS = 4
export function baseFor(kind: KeeperId, tough: number) {
  const max = Math.round(KEEPER_INFO[kind].shares * HITS * PARTS.drill.values[KEEPER_INFO[kind].drill]! * tough)
  return { hp: max, max, awake: false, beaten: false, away: 0, taken: 0, cool: 0, flash: 0, held: 0, deaf: 0 }
}

/** What a keeper module gets to work with. Everything it does to the world goes through these and `out`. */
export interface Fight {
  lease: Lease
  chamber: Chamber
  d: Dive
  out: GameEvent[]
  /** 1, or less when the fine print shortens warnings. Multiply tells by it. */
  tell: number
  cue(cue: KeeperCue, x: number, y: number): void
}

/** Call when the pink opens, so the next opening has a full share to give. */
export const opened = (k: KeeperBase) => { k.taken = 0 }

/**
 * Strikes the pink. `hits` is in drill hits (a charge is 2). Never takes more than what is left of this opening's share,
 * nor carries health past `floor`. Returns true if it did anything.
 */
export function strike(f: Fight, k: KeeperBase, kind: KeeperId, hits: number, x: number, y: number, floor = 0): boolean {
  if (k.cool > 0) return false
  const share = k.max / KEEPER_INFO[kind].shares
  const damage = Math.min(hits * stat(f.d.rig, 'drill'), share - k.taken, k.hp - floor)
  if (damage < 1e-6) return false
  k.hp -= damage
  // A crumb left by rounding could never be struck off, and the keeper would never let go.
  if (k.hp - floor < 1e-6) k.hp = floor
  k.taken += damage
  k.cool = 0.26
  k.flash = 0.12
  // Without this the fight itself strands a stock Bell.
  addFuel(f.d.rig, stat(f.d.rig, 'tank') * 0.03 * hits)
  f.cue('hit', x, y)
  return true
}

/** This opening has given its whole share: close it instead of letting the player drill for nothing. */
export const spent = (k: KeeperBase, kind: KeeperId) => k.taken > k.max / KEEPER_INFO[kind].shares - 1e-6

/** Hurts the Bell and throws it, unless it was hurt a moment ago. `share` scales the keeper's bite. */
export function bite(f: Fight, kind: KeeperId, share: number, vx: number, vy: number) {
  if (f.d.safe > 0) return
  f.d.safe = 0.9
  hurt(f.d, KEEPER_INFO[kind].bite * share, 'keeper', f.out)
  knock(f.d, vx, vy)
  f.cue('bite', f.d.x, f.d.y)
}

/** Breaks every pit prop touching this box: no keeper stops for one. */
export function smashProps({ d, out }: Fight, left: number, right: number, top: number, bottom: number) {
  const { tiles } = d.world
  for (let y = Math.floor(top); y < bottom; y++) {
    for (let x = Math.floor(left); x < right; x++) {
      if (tiles[at(x, y)] !== T.PROP) continue
      tiles[at(x, y)] = T.EMPTY
      out.push({ type: 'dug', x, y, tile: T.PROP })
    }
  }
}
