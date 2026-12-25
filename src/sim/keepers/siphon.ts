import { HALF_H, HALF_W, hurt, knock } from '../dive.ts'
import { hasRelic } from '../lease.ts'
import { solid, tileAt } from '../world.ts'
import { baseFor, bite, opened, smashProps, spent, strike, type Fight, type KeeperBase, type Room } from './kinds.ts'

/** A place where it drinks: on a wall, just above a ledge. */
export interface Sucker {
  /** Middle of its mouth, and the side of the chamber its wall is on. */
  x: number
  y: number
  side: -1 | 1
  /** Health of its own; at zero it is torn off for good. */
  hp: number
  /** 0 = cupped in bone, 1 = wide open and pink. */
  open: number
}

/** `x`, `y` is the tip and `root` where it leaves the body, level with `Siphon.y`. Only the tip hurts, and only in a `sweep`. */
export interface Trunk {
  root: number
  x: number
  y: number
  mode: 'hang' | 'draw' | 'sweep' | 'aim' | 'squirt' | 'torn'
  /** Seconds left in the mode. */
  t: number
  /** Where the attack goes: the way a sweep runs and its row, or the point a squirt is aimed at. */
  dir: -1 | 1
  aimX: number
  aimY: number
  /** Squirts still to come out. */
  shots: number
}

/**
 * The Siphon. It hangs from the roof and floods its chamber with burning brine; `level` is the row the brine reaches.
 * Its health sits in three suckers, each open only while the brine rests just below the ledge beside it.
 */
export interface Siphon extends KeeperBase {
  kind: 'siphon'
  /** `wake`: still dry. `move`: the tide is on its way. `rest`: it drinks, one sucker is open. `dip`: the tide leaves its last sucker and comes back. */
  mode: 'wake' | 'move' | 'rest' | 'dip'
  /** Seconds left in the mode. A moving tide takes as long as it takes. */
  t: number
  level: number
  /** Index in `suckers` the tide is heading for or resting at. */
  at: number
  /** Position in `TIDE`. */
  turn: number
  /** Low, middle, high. */
  suckers: Sucker[]
  trunks: Trunk[]
  drops: { x: number; y: number; vx: number; vy: number; age: number }[]
  /** Seconds until the next trunk moves, and how many have. */
  next: number
  strikes: number
  /** Where the eye looks, and whether it is amber. */
  lookX: number
  lookY: number
  amber: boolean
}

/** Ledges by height above the floor, and the walls they hang on. */
const LEDGES = [{ up: 3, side: 1 }, { up: 6, side: -1 }, { up: 9, side: 1 }] as const
const WIDTH = 17
const LEDGE = 3
/** Stone in its chamber as [columns from the left wall, rows above the floor, width, height]: the ledges, and the wall behind each sucker. */
export const SIPHON_STONE = LEDGES.flatMap(({ up, side }) => [
  [side < 0 ? 0 : WIDTH - LEDGE, up, LEDGE, 1],
  [side < 0 ? -1 : WIDTH, up + 1, 1, 1],
] as const)

/** The tide's round, as indexes into the suckers. */
const TIDE = [0, 1, 2, 1] as const
/** Seconds of rest at a ledge, by how many suckers are gone. */
const REST = [4, 3, 2.5] as const
/** Tiles/s, which makes two seconds between ledges. */
const TIDE_SPEED = 1.5
/** The brine rests this far below the top of a ledge, and dips this far from the last sucker: down and up is three seconds. */
const BELOW = 0.2
const DIP = 2.25
/** Hull per second for a Bell standing in it. */
const BURN = 6

/** The first hit in this long after a sucker opens counts this many times. It pays a Bell that waited there, most of all one with a weak drill. */
const EARLY = 1.6
const REWARD = 4

const FACE = 0.75
const DRAW = 0.9
const AIM = 0.8
const SWEEP_SPEED = 13
const SPIT_SPEED = 10
const TIP = 0.5
/** Seconds between one trunk's attack and the next: from this to one more, so attacks never fall in step with the tide. */
const GAP = 0.9

export function createSiphon(room: Room, tough: number): Siphon {
  const base = baseFor('siphon', tough)
  const x = (room.left + room.right) / 2
  const y = room.top + 1.9
  const k: Siphon = {
    ...base, kind: 'siphon', x, y, mode: 'wake', t: 1, level: room.floor, at: 0, turn: 0,
    suckers: LEDGES.map(({ up, side }) => ({ x: side < 0 ? room.left + 0.35 : room.right - 0.35, y: room.floor - up - 0.5, side, hp: base.max / 3, open: 0 })),
    trunks: [-1.3, 0, 1.3].map(off => ({ root: x + off, x: x + off, y: y + 1.6, mode: 'hang', t: 0, dir: 1, aimX: 0, aimY: 0, shots: 0 })),
    drops: [], next: 2.5, strikes: 0, lookX: x, lookY: room.floor, amber: false,
    step: (f, dt) => step(f, k, dt),
    rest: () => {
      Object.assign(k, { mode: 'wake', t: 1, level: room.floor, at: 0, turn: 0, drops: [], next: 2.5, strikes: 0, amber: false })
      for (const s of k.suckers) Object.assign(s, { hp: k.hp / 3, open: 0 })
      for (const t of k.trunks) Object.assign(t, { mode: k.beaten ? 'torn' : 'hang', x: t.root, y: y + 1.6, t: 0 })
    },
    blast(f, bx, by, radius) {
      const s = k.suckers.find(s => Math.hypot(s.x - bx, s.y - by) < radius + 0.6)
      if (!s) return
      if (isOpen(k, s)) hit(f, k, s, 2)
      else f.cue('clash', s.x, s.y)
    },
  }
  return k
}

const isOpen = (k: Siphon, s: Sucker) => k.mode === 'rest' && k.suckers[k.at] === s && s.hp > 0 && !spent(k, k.kind)
const lost = (k: Siphon) => k.suckers.filter(s => s.hp <= 0).length

function step(f: Fight, k: Siphon, dt: number) {
  const { d } = f
  tide(f, k, dt)
  attack(f, k, dt)
  for (const s of k.suckers) {
    s.open = Math.max(0, Math.min(1, s.open + (isOpen(k, s) ? dt : -dt) / 0.25))
    touchSucker(f, k, s)
  }
  if (d.y + HALF_H - 0.1 > k.level) hurt(d, BURN * (hasRelic(f.lease, 'skin') ? 0.5 : 1) * dt, 'brine', f.out)
  // Its body is bone all over: it only turns the Bell away.
  if (k.cool <= 0 && Math.abs(d.x - k.x) < 1.6 + HALF_W && d.y - HALF_H < k.y) {
    k.cool = 0.26
    knock(d, (d.x < k.x ? -1 : 1) * 6, 3)
    f.cue('clash', d.x, d.y - HALF_H)
  }
}

function tide(f: Fight, k: Siphon, dt: number) {
  const { floor } = f.chamber
  const line = (i: number) => floor - LEDGES[i]!.up + BELOW
  k.t -= dt
  if (k.mode === 'wake') {
    if (k.t <= 0) k.mode = 'move'
  } else if (k.mode === 'move') {
    const to = line(k.at)
    const left = to - k.level
    k.level += Math.sign(left) * Math.min(Math.abs(left), TIDE_SPEED * dt)
    if (Math.abs(to - k.level) > 1e-6) return
    const s = k.suckers[k.at]!
    if (s.hp <= 0) return onwards(k)
    k.mode = 'rest'
    k.t = REST[lost(k)]!
    opened(k)
    f.cue('open', s.x, s.y)
  } else if (k.mode === 'rest') {
    if (k.t > 0) return
    const s = k.suckers[k.at]!
    f.cue('close', s.x, s.y)
    if (lost(k) < 2) return onwards(k)
    k.mode = 'dip'
    k.t = (2 * DIP) / TIDE_SPEED
  } else {
    k.level += Math.sign(k.t - DIP / TIDE_SPEED) * TIDE_SPEED * dt
    if (k.t <= 0) k.mode = 'move'
  }
}

/** Sends the tide to the next ledge of its round, or straight to the last sucker there is. */
function onwards(k: Siphon) {
  k.mode = 'move'
  k.turn = (k.turn + 1) % TIDE.length
  k.at = lost(k) === 2 ? k.suckers.findIndex(s => s.hp > 0) : TIDE[k.turn]!
}

function hit(f: Fight, k: Siphon, s: Sucker, hits: number) {
  const before = k.hp
  if (!strike(f, k, k.kind, hits, s.x, s.y, Math.max(0, k.hp - s.hp))) return false
  s.hp -= before - k.hp
  if (s.hp > 1e-6) return true
  s.hp = 0
  f.cue('stage', s.x, s.y)
  const trunk = k.trunks.find(t => t.mode === 'hang') ?? k.trunks.find(t => t.mode !== 'torn')
  if (trunk) trunk.mode = 'torn'
  if (lost(k) === 3) k.hp = 0
  else onwards(k)
  return true
}

function touchSucker(f: Fight, k: Siphon, s: Sucker) {
  const { d } = f
  const gap = Math.abs(s.x + s.side * 0.35 - d.x) - HALF_W
  if (s.hp <= 0 || gap > FACE || Math.abs(d.y - s.y) > 0.9) return
  const drilling = d.aim === (s.side < 0 ? 'left' : 'right')
  const early = k.taken === 0 && k.t > REST[lost(k)]! - EARLY
  if (k.cool <= 0 && drilling && !(isOpen(k, s) && hit(f, k, s, early ? REWARD : 1))) {
    k.cool = 0.26
    f.cue('clash', s.x - s.side * 0.4, s.y)
  }
  knock(d, -s.side * 5, Math.min(d.vy, d.grounded ? -2.5 : 0))
}

function attack(f: Fight, k: Siphon, dt: number) {
  const { d, chamber } = f
  const idle = k.trunks.filter(t => t.mode === 'hang')
  k.next -= dt
  if (k.next <= 0 && k.trunks.every(t => t.mode === 'hang' || t.mode === 'torn')) {
    const trunk = idle[k.strikes % idle.length]!
    const dir = d.x < k.x ? -1 : 1
    // A sweep comes in along the row the Bell is in; a squirt goes to the spot it is at.
    const sweeps = k.strikes++ % 2 === 0
    Object.assign(trunk, { mode: sweeps ? 'draw' : 'aim', t: (sweeps ? DRAW : AIM) * f.tell, dir, aimX: d.x, aimY: Math.min(d.y, chamber.floor - 0.6), shots: 3 })
    f.cue('tell', trunk.x, trunk.y)
  }
  k.amber = k.trunks.some(t => t.mode === 'draw' || t.mode === 'aim')
  k.lookX = d.x
  k.lookY = d.y

  for (const t of k.trunks) {
    t.t -= dt
    const ease = Math.min(1, dt * 6)
    if (t.mode === 'hang') {
      t.x += (t.root - t.x) * ease
      t.y += (k.y + 1.6 - t.y) * ease
    } else if (t.mode === 'draw') {
      t.x += (k.x - t.dir * 2.5 - t.x) * ease
      t.y += (t.aimY - t.y) * ease
      if (t.t > 0) continue
      t.mode = 'sweep'
      t.y = t.aimY
      f.cue('attack', t.x, t.y)
    } else if (t.mode === 'sweep') {
      t.x += t.dir * SWEEP_SPEED * dt
      smashProps(f, t.x - TIP, t.x + TIP, t.y - TIP, t.y + TIP)
      if (Math.abs(d.x - t.x) < TIP + HALF_W && Math.abs(d.y - t.y) < TIP + HALF_H) bite(f, k.kind, 1, t.dir * 5, -7)
      if (t.x > chamber.left + TIP && t.x < chamber.right - TIP) continue
      f.cue('slam', t.x, t.y)
      settle(k, t)
    } else if (t.mode === 'aim' || t.mode === 'squirt') {
      if (t.t > 0) continue
      if (t.shots-- <= 0) {
        settle(k, t)
        continue
      }
      t.mode = 'squirt'
      t.t = 0.14
      const reach = Math.hypot(t.aimX - t.x, t.aimY - t.y) || 1
      k.drops.push({ x: t.x, y: t.y, vx: ((t.aimX - t.x) / reach) * SPIT_SPEED, vy: ((t.aimY - t.y) / reach) * SPIT_SPEED, age: 0 })
      f.cue('spit', t.x, t.y)
    }
  }

  for (const p of k.drops) {
    p.age += dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    if (d.safe > 0 || Math.abs(d.x - p.x) > HALF_W + 0.15 || Math.abs(d.y - p.y) > HALF_H + 0.15) continue
    bite(f, k.kind, 0.5, Math.sign(p.vx) * 4, -4)
    p.age = Infinity
  }
  k.drops = k.drops.filter(p => p.age < 3 && !solid(tileAt(d.world, Math.floor(p.x), Math.floor(p.y))))
}

function settle(k: Siphon, t: Trunk) {
  t.mode = 'hang'
  k.next = GAP + Math.random()
}
