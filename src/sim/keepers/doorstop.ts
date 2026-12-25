import { HALF_H, HALF_W, RIG_W, knock, ride } from '../dive.ts'
import { HATCH } from '../lease.ts'
import { baseFor, bite, opened, smashProps, spent, strike, type Fight, type KeeperBase, type Room } from './kinds.ts'

/**
 * The Doorstop. It paces, rears up and charges; its plates shut while it charges, and hitting a wall dazes it.
 * A Bell loitering over its back gets snapped at.
 */
export interface Doorstop extends KeeperBase {
  kind: 'doorstop'
  vx: number
  dir: number
  w: number
  /** Its back is at `y - h`. */
  h: number
  mode: 'patrol' | 'windup' | 'charge' | 'lookup' | 'snap' | 'stun'
  /** Seconds left in the mode. */
  t: number
  /** Builds while the Bell hangs over its back. */
  itch: number
  /** Grinds left before a dazed one bucks. */
  grinds: number
}

/** Speeds in tiles/s; `tell` and `daze` are seconds of warning before an attack and of daze after a wall. The first jets need this much warning to lift a full hold over it. */
const PACE = 2
const CHARGE = 10
const TELL = 1.2
const DAZE = 2.3
const GRINDS = 5
/** Seconds over its back before it looks up, and how far above the back the snap reaches. */
const PATIENCE = 0.9
const SNAP_TELL = 0.85
const SNAP_REACH = 3.6

export function createDoorstop(room: Room, tough: number): Doorstop {
  const k: Doorstop = {
    ...baseFor('doorstop', tough), kind: 'doorstop', x: (room.left + room.right) / 2, y: room.floor, vx: 0, dir: 1, w: 2.5, h: 1.3, mode: 'patrol', t: 1, itch: 0, grinds: GRINDS,
    step: (f, dt) => step(f, k, dt),
    // Its last charge may have ended over the hatch, which opens under it.
    rest: () => { Object.assign(k, { x: Math.min(k.x, room.right - HATCH - 1 - k.w / 2), mode: 'patrol', t: 1.2, vx: 0, itch: 0, grinds: GRINDS }) },
    blast(f, x, y, radius) {
      if (Math.hypot(k.x - x, k.y - k.h / 2 - y) > radius + k.w / 2) return
      if (k.mode === 'stun') strike(f, k, k.kind, 2, k.x, k.y - k.h)
      else f.cue('clash', k.x, k.y - k.h)
    },
  }
  return k
}

function step(f: Fight, k: Doorstop, dt: number) {
  const { d, chamber } = f
  const rage = k.hp < k.max / 2 ? 1.2 : 1
  const top = k.y - k.h
  const clearance = top - d.y - HALF_H
  const over = Math.abs(d.x - k.x) < k.w / 2 + 0.4 && clearance > -0.3 && clearance < SNAP_REACH + 0.3
  k.itch = over && k.mode !== 'stun' ? k.itch + dt : Math.max(0, k.itch - dt * 0.6)

  k.t -= dt
  switch (k.mode) {
    case 'patrol':
      k.vx = k.dir * PACE * rage
      if (k.itch > PATIENCE) {
        k.dir = d.x > k.x ? 1 : -1
        k.mode = 'lookup'
        k.t = SNAP_TELL * f.tell
        f.cue('tell', k.x, top)
      } else if (k.t <= 0) {
        k.dir = d.x > k.x ? 1 : -1
        k.mode = 'windup'
        k.t = TELL * f.tell
        f.cue('tell', k.x, top)
      }
      break
    case 'windup':
      k.vx = -k.dir * 0.8
      if (k.t > 0) break
      k.mode = 'charge'
      // It backs up while it rears, maybe against a wall, which must not count as the wall it hits.
      k.vx = 0
      f.cue('attack', k.x, k.y)
      break
    case 'charge':
      k.vx = k.dir * CHARGE * rage
      break
    case 'lookup':
      k.vx = 0
      if (k.t > 0) break
      k.mode = 'snap'
      k.t = 0.3
      f.cue('attack', k.x, top)
      break
    case 'snap':
      if (over && Math.abs(d.x - k.x - k.dir * 0.5) < 1.25) bite(f, k.kind, 1, (d.x < k.x ? -1 : 1) * 9, -6)
      if (k.t > 0) break
      k.itch = 0
      k.mode = 'patrol'
      k.t = 0.6 / rage
      break
    case 'stun':
      k.vx = 0
      if (k.t > 0 && !spent(k, k.kind)) break
      f.cue('close', k.x, top)
      k.itch = 0
      k.mode = 'patrol'
      k.t = (0.7 + Math.random() * 0.8) / rage
  }

  const minX = chamber.left + k.w / 2
  const maxX = chamber.right - k.w / 2
  k.x += k.vx * dt
  if (k.x < minX || k.x > maxX) {
    k.x = Math.max(minX, Math.min(maxX, k.x))
    if (k.mode === 'patrol') k.dir = -k.dir
    if (k.mode === 'charge') {
      k.mode = 'stun'
      k.t = DAZE
      opened(k)
      f.cue('slam', k.x + (k.dir * k.w) / 2, k.y - 0.5)
      f.cue('open', k.x, top)
    }
  }
  smashProps(f, k.x - k.w / 2, k.x + k.w / 2, top - (k.mode === 'snap' ? SNAP_REACH : 0), k.y)
  touch(f, k)
}

function touch(f: Fight, k: Doorstop) {
  const { d } = f
  const top = k.y - k.h
  const sunk = d.y + HALF_H - top
  if (Math.abs(d.x - k.x) > k.w / 2 + HALF_W - 0.08 || sunk < 0 || d.y - HALF_H > k.y) {
    if (sunk < -0.5) k.grinds = GRINDS
    return
  }
  // Shallower than half the Bell means it came from above.
  if (sunk < 0.45) {
    if (d.vy < -0.5) return
    // Mid-charge its plates are shut: it takes no harm and flips the Bell into its own path.
    if (k.mode === 'charge') {
      knock(d, k.dir * 7, -7)
      return f.cue('clash', d.x, d.y + HALF_H)
    }
    const drilling = d.aim === 'down' && d.rig.fuel > 0
    if (k.cool <= 0 && drilling) {
      // Awake it tenses up: a landing counts for half, so the daze is where the fight is won.
      strike(f, k, k.kind, (k.mode === 'stun' ? 1 : 0.5) * (d.vy > 9 ? 1.5 : 1), d.x, top)
      k.grinds--
      if (k.mode !== 'stun') k.itch += 0.45
    }
    // Only a dazed one can be ridden, so baiting a charge into the wall is what pays.
    if (drilling && k.mode === 'stun' && k.grinds > 0) {
      ride(d, top)
      return
    }
    knock(d, -k.dir * 5, -9)
    k.grinds = GRINDS
    return
  }
  const away = d.x < k.x ? -1 : 1
  // In a corner there is no room beside it, so it throws the Bell over its back instead of pinning it.
  const room = away < 0 ? k.x - k.w / 2 - f.chamber.left : f.chamber.right - k.x - k.w / 2
  const [vx, vy] = room < RIG_W ? [-away * 9, -11] : [away * 9, -6]
  if (away === k.dir && k.mode !== 'stun') bite(f, k.kind, k.mode === 'charge' ? 1.3 : 1, vx, vy)
  else if (room < RIG_W) knock(d, vx, vy)
  else knock(d, away * 6, Math.min(d.vy, 0))
}
