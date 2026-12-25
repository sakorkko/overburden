import { HALF_H, HALF_W, drive, knock, lift } from '../dive.ts'
import { inChamber } from '../lease.ts'
import { baseFor, bite, opened, smashProps, strike, type Fight, type KeeperBase, type Room } from './kinds.ts'

/**
 * The Cork. It leaps into the bay the Bell is in, breathes in along the floor, where only a pillar holds you,
 * and breathes out, which lifts you over its back while the plates there stand open.
 */
export interface Cork extends KeeperBase {
  kind: 'cork'
  w: number
  /** Its back is at `y - h`; `y` leaves the floor in a leap. */
  h: number
  /** The way its mouth points, -1 or 1. */
  face: number
  /** `crouch`: about to leap. `land`: slow to get up, nothing pink. `in`, `hold`, `out`: the breath. `sag`: spent, back still open. `look`: it has stopped fighting. */
  mode: 'wake' | 'crouch' | 'leap' | 'land' | 'in' | 'hold' | 'out' | 'sag' | 'look'
  /** Seconds left in the mode. */
  t: number
  /** How far the plates on its back have parted, 0 to 1. */
  open: number
  /** Where a leap starts and lands, and how high its feet get. */
  fromX: number
  landX: number
  apex: number
  /** Where the eye looks, and whether it is amber. */
  lookX: number
  lookY: number
  amber: boolean
}

/** Pillar columns from the left wall. They split the floor into three bays of seven. */
const PILLARS = [7, 15] as const
const BAY = 7
/** Its mouth is as high as a pillar: on top of one, and above, it cannot bite. */
const PILLAR_H = 3
/** Stone in its chamber as [columns from the left wall, rows above the floor, width, height]. */
export const CORK_STONE = PILLARS.map(x => [x, PILLAR_H, 1, PILLAR_H] as const)

/** Seconds of each mode: leap, breath and rest add up to twelve. Below half health the leap takes longer. */
const TIME = { crouch: 1.1, leap: 0.9, land: 1.5, in: 3, hold: 0.6, out: 2.5, sag: 2.4, look: 5 } as const
const SLOW = 1.35
/** It follows the Bell with its eye until this long before it jumps; then the landing is fixed. */
const LOCK = 0.32
/** The last part of `land` and of `hold` is the warning for the breath that follows. */
const GATHER = 0.8
/** Pull as shares of `drive` and `lift`: driving away from the mouth does not quite hold it, thrust does hold the downward part. */
const PULL_X = 1.14
const PULL_Y = 0.56
/** In tiles/s², to beat gravity (17). */
const LIFT = -22
/** Half the width of the pink on its back. */
const PINK = 1.8
/** It stops fighting with this share of its health left. */
const MERCY = 0.1
/** Seconds after that in which it cannot be struck: a drill still bouncing on its back must not decide this by itself. */
const PAUSE = 1.6

export function createCork(room: Room, tough: number): Cork {
  const home = (room.left + room.right) / 2
  const k: Cork = {
    ...baseFor('cork', tough), kind: 'cork', x: home, y: room.floor, w: 5.6, h: 5.2, face: -1, mode: 'wake', t: 1.5, open: 0,
    fromX: home, landX: home, apex: 0, lookX: home, lookY: room.floor, amber: false,
    step: (f, dt) => step(f, k, dt),
    // Asleep it lies in the middle, clear of the pump and the hatch.
    rest: () => { Object.assign(k, { x: home, y: room.floor, landX: home, mode: 'wake', t: 1.5, open: 0, amber: false }) },
    blast(f, x, y, radius) {
      if (Math.hypot(k.x - x, k.y - k.h / 2 - y) > radius + k.w / 2) return
      if (isPink(k)) hit(f, k, 2)
      else f.cue('clash', k.x, k.y - k.h)
    },
  }
  return k
}

const parted = (k: Cork) => k.mode === 'out' || k.mode === 'sag' || k.mode === 'look'
const isPink = (k: Cork) => parted(k) && k.open > 0.5

/** Any hit once it has stopped fighting makes it let go. */
function hit(f: Fight, k: Cork, hits: number) {
  const mercy = k.max * MERCY
  if (!strike(f, k, k.kind, hits, f.d.x, k.y - k.h, k.mode === 'look' ? 0 : mercy)) return false
  if (k.mode === 'look') k.hp = 0
  else if (k.hp <= mercy) {
    opened(k)
    enter(k, 'look')
    k.cool = PAUSE
    f.cue('stage', k.x, k.y - k.h)
  }
  return true
}

function enter(k: Cork, mode: keyof typeof TIME) {
  const weary = k.hp < k.max / 2 && (mode === 'crouch' || mode === 'leap' || mode === 'land')
  k.mode = mode
  k.t = TIME[mode] * (weary ? SLOW : 1)
}

function step(f: Fight, k: Cork, dt: number) {
  const { d, chamber } = f
  // Its breath stays in its chamber, and stops with it while the Drowned Fork holds it.
  const felt = dt > 0 && inChamber(chamber, d.x, d.y)
  k.t -= dt
  k.lookX = d.x
  k.lookY = d.y
  const gathering = (k.mode === 'land' || k.mode === 'hold') && k.t < GATHER * f.tell
  if (gathering && !k.amber) f.cue('tell', k.x, k.y - k.h / 2)
  if (gathering && !k.amber && k.mode === 'land') {
    // It turns to the Bell, but never to a wall right in front of its mouth: nobody can get out of that corner in time.
    k.face = d.x < k.x ? -1 : 1
    const ahead = k.x + k.face * k.w
    if (ahead < chamber.left || ahead > chamber.right) k.face = -k.face
  }
  k.amber = k.mode === 'crouch' || gathering
  k.open = Math.max(0, Math.min(1, k.open + (parted(k) ? dt : -dt) / 0.3))

  switch (k.mode) {
    case 'wake':
      if (k.t <= 0) crouch(f, k)
      break
    case 'crouch':
      if (k.t > LOCK) aim(f, k)
      if (k.t > 0) break
      enter(k, 'leap')
      f.cue('attack', k.x, k.y)
      break
    case 'leap': {
      const s = 1 - Math.max(0, k.t) / (TIME.leap * (k.hp < k.max / 2 ? SLOW : 1))
      // Up first, over the pillar, then straight down on the spot.
      const across = Math.max(0, Math.min(1, (s - 0.25) / 0.45))
      k.x = k.fromX + (k.landX - k.fromX) * across * across * (3 - 2 * across)
      k.y = chamber.floor - k.apex * 4 * s * (1 - s)
      if (k.t > 0) break
      k.x = k.landX
      k.y = chamber.floor
      enter(k, 'land')
      f.cue('slam', k.x, k.y)
      break
    }
    case 'land':
      if (k.t > 0) break
      enter(k, 'in')
      f.cue('inhale', k.x + (k.face * k.w) / 2, k.y - 1)
      break
    case 'in': {
      const swell = Math.min(1, (TIME.in - k.t) / 0.5)
      const mouth = k.x + (k.face * k.w) / 2
      if (felt) {
        d.windX += Math.sign(mouth - d.x) * PULL_X * drive(d) * swell
        d.windY += PULL_Y * lift(d) * swell
      }
      if (k.t <= 0) enter(k, 'hold')
      break
    }
    case 'hold':
      if (k.t > 0) break
      enter(k, 'out')
      opened(k)
      f.cue('exhale', k.x, k.y - k.h)
      f.cue('open', k.x, k.y - k.h)
      break
    case 'out':
      // Weaker under the roof, or it would blow the Bell out through the shaft it came by.
      if (felt) d.windY += LIFT * Math.min(1, (d.y - chamber.top) / 5)
      if (k.t <= 0) enter(k, 'sag')
      break
    case 'sag':
      if (k.t > 0) break
      f.cue('close', k.x, k.y - k.h)
      crouch(f, k)
      break
    case 'look':
      if (k.t <= 0) k.hp = 0
  }
  smashProps(f, k.x - k.w / 2, k.x + k.w / 2, k.y - k.h, k.y)
  touch(f, k)
}

function crouch(f: Fight, k: Cork) {
  enter(k, 'crouch')
  k.t *= f.tell
  aim(f, k)
  f.cue('tell', k.x, k.y - k.h / 2)
}

/** Picks the landing: the bay the Bell is in, one bay away at most, against the side it is nearest to. The other side stays free. */
function aim(f: Fight, k: Cork) {
  const { d, chamber } = f
  const bayOf = (x: number) => Math.max(0, Math.min(2, Math.floor((x - chamber.left) / (BAY + 1))))
  const here = bayOf(k.x)
  const bay = here + Math.sign(bayOf(d.x) - here)
  const left = chamber.left + bay * (BAY + 1)
  k.fromX = k.x
  k.landX = d.x < left + BAY / 2 ? left + k.w / 2 : left + BAY - k.w / 2
  // High enough to clear a pillar, and to reach a Bell that hangs about under the roof.
  k.apex = Math.max(PILLAR_H + 1.4, Math.min(chamber.floor - chamber.top - k.h - 0.2, chamber.floor - d.y - k.h + 1))
  k.face = Math.sign(k.landX - k.x) || k.face
}

function touch(f: Fight, k: Cork) {
  const { d, chamber } = f
  const top = k.y - k.h
  const sunk = d.y + HALF_H - top
  if (Math.abs(d.x - k.x) > k.w / 2 + HALF_W || sunk < 0 || d.y - HALF_H > k.y) return
  const away = d.x < k.x ? -1 : 1
  if (k.mode === 'leap') {
    // It hurts whatever it rises under or comes down on; its flanks, and the edge of its foot, only push.
    const under = k.t < TIME.leap * 0.3 && d.y > k.y - k.h / 2 && Math.abs(d.x - k.x) < k.w / 2
    if (sunk < 0.6 || under) return bite(f, k.kind, 1, away * 8, -5)
    return knock(d, away * 9, Math.min(d.vy, 0))
  }
  if (sunk < 0.6) {
    if (d.vy < -0.5) return
    const drilling = d.aim === 'down' || d.vy > 2
    if (k.cool <= 0 && !(isPink(k) && drilling && Math.abs(d.x - k.x) < PINK && hit(f, k, d.vy > 9 ? 1.5 : 1))) {
      k.cool = 0.26
      f.cue('clash', d.x, top)
    }
    if (isPink(k)) return knock(d, Math.sign(k.x - d.x) * 0.8, -3.6)
    // Plates throw the Bell off, never into the corner between the Cork and a wall.
    const middle = (chamber.left + chamber.right) / 2
    return knock(d, (Math.abs(k.x - middle) < 3 ? away : Math.sign(middle - k.x)) * 6, -6)
  }
  if (k.mode === 'in' && away === k.face && d.safe <= 0 && d.y > k.y - PILLAR_H) {
    bite(f, k.kind, 1, away * 10, -8)
    // It coughs, and the rest of that breath is lost.
    enter(k, 'hold')
    f.cue('spit', k.x + (k.face * k.w) / 2, k.y - 1)
    return
  }
  knock(d, away * 6, Math.min(d.vy, 0))
}
