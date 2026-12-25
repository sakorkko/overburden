import { HALF_H, HALF_W, knock } from '../dive.ts'
import { HATCH } from '../lease.ts'
import { solid, tileAt } from '../world.ts'
import { baseFor, bite, opened, smashProps, strike, type Fight, type KeeperBase, type Room } from './kinds.ts'

/**
 * The Stowaway. A crab in the bow of a ship that lives in the walls: plates bulge, it bursts out, crawls to the floor or a
 * wall and digs back in with its soft tail up. At half health the bow comes off: soft all over, faster, throwing rivets.
 * One hit sends it home, so every burst is worth one.
 */
export interface Stowaway extends KeeperBase {
  kind: 'stowaway'
  /** `x` and `y` are the middle of its body here, for it comes out of the ceiling as well. */
  vx: number
  vy: number
  mode: 'lurk' | 'peek' | 'bulge' | 'burst' | 'land' | 'aim' | 'crawl' | 'dig' | 'flee'
  /** Seconds left in the mode. */
  t: number
  /** Volleys it will still throw out of the wall before it bursts out. Only once the bow is off. */
  peeks: number
  /** Which face of the chamber it is behind, comes out of or digs into, and where: the plates bulge at `spotX`, `spotY`. */
  side: 'floor' | 'ceiling' | 'left' | 'right'
  spotX: number
  spotY: number
  /** The face it burst out of last: never the same one twice running. */
  from: Stowaway['side'] | undefined
  /** Where the bow points, in radians: 0 is right, half a turn left, a quarter down. The tail is at the other end. */
  angle: number
  /** Once `beaten` it has none, whatever this says. */
  bow: boolean
  /** The pink: where its middle is and how open it is, 0 to 1. Drilled, it counts from half open. */
  tailX: number
  tailY: number
  open: number
  /** Where the eye looks, and in `aim` where the rivets will go. */
  lookX: number
  lookY: number
  rivets: { x: number; y: number; vx: number; vy: number; age: number }[]
  /** The bow once it is off, tumbling until it lies on the floor. Only for the view. */
  shed: { x: number; y: number; vx: number; vy: number; age: number } | undefined
}

/** Seconds, with the bow on and with it off. `burst` ends when it lands. */
const SECONDS = { lurk: [2.3, 1.6], peek: [0, 0.8], bulge: [1, 0.85], land: [0.45, 0.25], aim: [0, 0.65], crawl: [1.6, 1.4], dig: [2.3, 1.6], flee: [0.35, 0.35] } as const
const CRAWL = [2.6, 5] as const
/** Half its size. The tail sits `REACH` behind the middle. */
const BODY_R = 0.8
const TAIL_R = 0.55
const REACH = 0.95
const GRAVITY = 17
/** It digs into a side wall when it is this near one, and into the floor anywhere else. */
const NEAR_WALL = 4
/** One hit by the drill it is meant for, with a little to spare so that one level less costs two bursts more. */
const HIT = 5.2
export const RIVET_R = 0.16
/** Seconds a rivet flies at least, and tiles/s sideways from further off. */
const RIVET_FLIGHT = 0.8
const RIVET_SPEED = 10
/** Tiles between where two of them come down: the Bell can stand between. */
const RIVET_GAP = 3.2

export function createStowaway(room: Room, tough: number): Stowaway {
  const rest = (x: number) => {
    const y = room.floor - BODY_R
    return {
      x, y, vx: 0, vy: 0, mode: 'lurk' as const, t: SECONDS.lurk[0], peeks: 0, side: 'floor' as const, spotX: x, spotY: room.floor, from: undefined, angle: 0,
      bow: true, tailX: x - REACH, tailY: y, open: 0, lookX: x, lookY: y, rivets: [], shed: undefined,
    }
  }
  const k: Stowaway = {
    ...baseFor('stowaway', tough), kind: 'stowaway', ...rest((room.left + room.right) / 2),
    step: (f, dt) => step(f, k, dt),
    // Beaten, it lies down on the floor close to where it was hit, clear of the hatch.
    rest: () => { Object.assign(k, rest(Math.max(room.left + 1.8, Math.min(room.right - HATCH - 2.8, k.x)))) },
    blast(f, x, y, radius) {
      if (hidden(k) || Math.hypot(k.x - x, k.y - y) > radius + BODY_R) return
      if (soft(k)) struck(f, k, 2 * HIT)
      else f.cue('clash', k.x, k.y)
    },
  }
  return k
}

const hidden = (k: Stowaway) => k.mode === 'lurk' || k.mode === 'peek' || k.mode === 'bulge'
/** Whether the drill gets anywhere: only the tail while the bow is on, all of it later. */
const soft = (k: Stowaway) => !hidden(k) && k.mode !== 'flee' && (!k.bow || k.open >= 0.5)

function step(f: Fight, k: Stowaway, dt: number) {
  const { d, chamber: c } = f
  const stage = k.bow ? 0 : 1
  const turn = (mode: keyof typeof SECONDS, tell = 1) => { Object.assign(k, { mode, t: SECONDS[mode][stage] * tell }) }
  const out = () => {
    turn('lurk')
    k.peeks = stage
    f.cue('close', k.x, k.y)
  }
  k.t -= dt
  if (k.mode !== 'aim' && k.mode !== 'peek') Object.assign(k, { lookX: d.x, lookY: d.y })

  switch (k.mode) {
    case 'lurk':
      if (k.t > 0) break
      pickSpot(f, k)
      turn(k.peeks ? 'peek' : 'bulge', f.tell)
      f.cue('tell', k.spotX, k.spotY)
      break
    case 'peek':
      if (k.t > 0) break
      k.peeks--
      throwRivets(f, k, Math.max(c.left + 0.4, Math.min(c.right - 0.4, k.spotX)), Math.max(c.top + 0.4, Math.min(c.floor - 0.4, k.spotY)))
      turn('lurk')
      break
    case 'bulge':
      if (k.t > 0) break
      leap(f, k)
      opened(k)
      k.mode = 'burst'
      f.cue('attack', k.spotX, k.spotY)
      if (!k.bow) f.cue('open', k.x, k.y)
      break
    case 'burst':
      k.vy += GRAVITY * dt
      k.x += k.vx * dt
      k.y += k.vy * dt
      k.angle = Math.atan2(k.vy, k.vx)
      if (k.vy < 0 || k.y < c.floor - BODY_R) break
      k.y = c.floor - BODY_R
      k.angle = heading(f, k)
      turn('land')
      f.cue('slam', k.x, c.floor)
      break
    case 'land':
      if (k.t > 0) break
      if (k.bow) {
        turn('crawl')
        break
      }
      turn('aim', f.tell)
      f.cue('tell', k.x, k.y)
      break
    case 'aim':
      if (k.t > 0) break
      throwRivets(f, k, k.x, k.y)
      turn('crawl')
      break
    case 'crawl': {
      const wall = k.x - c.left < c.right - k.x ? 'left' : 'right'
      k.x += Math.cos(k.angle) * CRAWL[stage] * dt
      const atWall = Math.min(k.x - c.left, c.right - k.x) <= BODY_R
      if (!atWall && k.t > 0) break
      k.side = atWall ? wall : 'floor'
      Object.assign(k, { spotX: k.side === 'floor' ? k.x : k.side === 'left' ? c.left : c.right, spotY: k.side === 'floor' ? c.floor : k.y })
      turn('dig')
      if (k.bow) f.cue('open', k.x, k.y)
      break
    }
    case 'dig': {
      // Head first: the tail comes up in the first fifth and is the last to go.
      const gone = 1 - k.t / SECONDS.dig[stage]
      const into = Math.max(0, gone - 0.2) / 0.8
      const nose = k.side === 'floor' ? Math.PI / 2 : k.side === 'left' ? Math.PI : 0
      k.angle += (nose - k.angle) * Math.min(1, dt * 7)
      if (k.side === 'floor') k.y = c.floor - BODY_R + into * 1.3
      else k.x = k.side === 'left' ? c.left + BODY_R - into * 1.3 : c.right - BODY_R + into * 1.3
      if (k.t <= 0) out()
      break
    }
    case 'flee': {
      const share = dt / (Math.max(0, k.t) + dt || 1)
      k.x += (k.spotX - k.x) * share
      k.y += (k.spotY - k.y) * share
      if (k.t <= 0) out()
    }
  }

  const bare = !k.bow ? !hidden(k) && k.mode !== 'flee' : k.mode === 'dig'
  k.open += ((bare ? 1 : 0) - k.open) * Math.min(1, dt * 6)
  k.x = Math.max(c.left - 0.6, Math.min(c.right + 0.6, k.x))
  k.tailX = k.x - Math.cos(k.angle) * REACH
  k.tailY = k.y - Math.sin(k.angle) * REACH

  stepRivets(f, k, dt)
  if (hidden(k) || k.mode === 'flee') return
  smashProps(f, k.x - BODY_R, k.x + BODY_R, Math.max(c.top, k.y - BODY_R), Math.min(c.floor, k.y + BODY_R))
  touch(f, k)
}

/**
 * Which way it will crawl: at the Bell and on past it, so its tail never comes up under one that just hangs there.
 * With the bow on it makes for a wall that is near instead.
 */
function heading({ d, chamber: c }: Fight, k: Stowaway) {
  const near = Math.min(k.x - c.left, c.right - k.x) < NEAR_WALL
  const left = k.bow && near ? k.x < (c.left + c.right) / 2 : d.x < k.x
  return left ? Math.PI : 0
}

/** Picks where it comes out next, aimed at where the Bell is now: mostly below one that is low, above or beside one that flies. */
function pickSpot({ d, chamber: c }: Fight, k: Stowaway) {
  const high = c.floor - d.y
  const edge = Math.min(d.x - c.left, c.right - d.x)
  const wall = d.x - c.left < c.right - d.x ? 'left' : 'right'
  const sides: Stowaway['side'][] = high < 2.5 ? ['floor', 'ceiling', wall] : ['ceiling', wall, 'floor']
  // Without the bow it will not come up into a drill that is already waiting for it.
  const waiting = !k.bow && d.aim === 'down'
  k.side = sides.filter(s => s !== k.from && !(waiting && s === 'floor'))[Math.random() < 0.6 ? 0 : 1] ?? 'ceiling'
  const beside = k.side === 'left' || k.side === 'right'
  k.spotX = beside ? (k.side === 'left' ? c.left : c.right) : Math.max(c.left + 1.2, Math.min(c.right - 1.2, d.x))
  k.spotY = beside ? Math.max(c.top + 1.5, Math.min(c.floor - 1, d.y)) : k.side === 'floor' ? c.floor : c.top
  // Hugging a wall, the Bell would have nowhere to go from what comes out of that wall at its height.
  if (beside && edge < 2) Object.assign(k, { side: 'ceiling', spotX: Math.max(c.left + 1.2, Math.min(c.right - 1.2, d.x)), spotY: c.top })
}

function leap({ d, chamber: c }: Fight, k: Stowaway) {
  k.x = k.spotX
  k.y = k.spotY
  k.from = k.side
  if (k.side === 'ceiling') return Object.assign(k, { vx: 0, vy: 5 })
  if (k.side === 'floor') {
    // As high as the Bell was, within what the chamber holds.
    const rise = Math.max(2.5, Math.min(c.floor - c.top - 2, c.floor - d.y + 1))
    return Object.assign(k, { vx: k.x < (c.left + c.right) / 2 ? 1.5 : -1.5, vy: -Math.sqrt(2 * GRAVITY * rise) })
  }
  return Object.assign(k, { vx: k.side === 'left' ? 10 : -10, vy: -2 })
}

/** Three rivets in arcs: one at where the Bell was when it took aim, one short, one long. */
function throwRivets(f: Fight, k: Stowaway, x: number, y: number) {
  const flight = Math.max(RIVET_FLIGHT, Math.abs(k.lookX - x) / RIVET_SPEED)
  for (const off of [-RIVET_GAP, 0, RIVET_GAP]) {
    k.rivets.push({ x, y, vx: (k.lookX + off - x) / flight, vy: (k.lookY - y) / flight - (GRAVITY * flight) / 2, age: 0 })
  }
  f.cue('spit', x, y)
}

function stepRivets(f: Fight, k: Stowaway, dt: number) {
  const { d, chamber: c } = f
  for (const r of k.rivets) {
    r.vy += GRAVITY * dt
    r.x += r.vx * dt
    r.y += r.vy * dt
    r.age += dt
    if (solid(tileAt(d.world, Math.floor(r.x), Math.floor(r.y)))) r.age = Infinity
    if (d.safe > 0 || Math.abs(d.x - r.x) > HALF_W + RIVET_R || Math.abs(d.y - r.y) > HALF_H + RIVET_R) continue
    bite(f, k.kind, 0.6, Math.sign(r.vx) * 5, -3)
    r.age = Infinity
  }
  k.rivets = k.rivets.filter(r => r.age < 4)
  const s = k.shed
  if (!s) return
  s.age += dt
  s.vy += GRAVITY * dt
  s.y = Math.min(c.floor - 0.6, s.y + s.vy * dt)
  if (s.y < c.floor - 0.6) s.x = Math.max(c.left + 1, Math.min(c.right - 1, s.x + s.vx * dt))
}

/** A hit throws both apart, and it is gone into the nearest wall. */
function struck(f: Fight, k: Stowaway, hits: number) {
  const { d, chamber: c } = f
  if (!strike(f, k, k.kind, hits, k.tailX, k.tailY, k.bow ? k.max / 2 : 0)) return
  const away = d.x < k.x ? -1 : 1
  d.safe = Math.max(d.safe, 0.5)
  knock(d, away * 7, -8)
  // Caught digging it goes in where it already was, otherwise straight down.
  if (k.mode !== 'dig') Object.assign(k, { side: 'floor', spotX: k.x, spotY: c.floor })
  Object.assign(k, { mode: 'flee', t: SECONDS.flee[0], open: 0 })
  if (!k.bow || k.hp > k.max / 2) return
  k.bow = false
  k.shed = { x: k.x, y: Math.min(k.y, c.floor - 1), vx: -away * 4, vy: -9, age: 0 }
  f.cue('stage', k.x, k.y)
}

function touch(f: Fight, k: Stowaway) {
  const { d } = f
  const near = (x: number, y: number, r: number) => {
    const dx = x - d.x
    const dy = y - d.y
    const hit = Math.abs(dx) < HALF_W + r && Math.abs(dy) < HALF_H + r && Math.hypot(Math.max(0, Math.abs(dx) - HALF_W), Math.max(0, Math.abs(dy) - HALF_H)) < r
    // The drill faces it when it lies more that way than across.
    const facing = d.aim === 'down' ? dy > Math.abs(dx) * 0.6 : d.aim === 'left' ? -dx > Math.abs(dy) * 0.6 : d.aim === 'right' ? dx > Math.abs(dy) * 0.6 : false
    return hit ? (facing && d.rig.fuel > 0 ? 'drill' : 'body') : undefined
  }
  const tail = near(k.tailX, k.tailY, TAIL_R)
  const body = near(k.x, k.y, BODY_R)
  if (!tail && !body) return
  const away = d.x < k.x ? -1 : 1
  if (soft(k) && (tail === 'drill' || (!k.bow && body === 'drill'))) return struck(f, k, HIT)
  // The tail swinging up does no harm until it is up.
  if (k.bow && !body && k.open < 0.9) return
  // Drill on a bow that is not coming at you only clashes.
  if (k.bow && k.mode !== 'burst' && body === 'drill') {
    knock(d, away * 7, -5)
    return f.cue('clash', (d.x + k.x) / 2, (d.y + k.y) / 2)
  }
  bite(f, k.kind, k.mode === 'burst' ? 1 : 0.7, away * 8, -6)
}
