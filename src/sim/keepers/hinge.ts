import { HALF_H, HALF_W, drive, knock, lift, ride } from '../dive.ts'
import { solid, tileAt } from '../world.ts'
import { baseFor, bite, opened, smashProps, spent, strike, type Fight, type KeeperBase, type Room } from './kinds.ts'

/**
 * The Hinge. A shell fixed in the middle of the floor: two fans of pebbles, then it gapes and inhales.
 * A coral lump or a charge that reaches the mouth while it inhales chokes it, and only then does the lip bare the pearl.
 */
export interface Hinge extends KeeperBase {
  kind: 'hinge'
  w: number
  /** Its mouth is at `y - h`. */
  h: number
  mode: 'shut' | 'aim' | 'gape' | 'inhale' | 'choke' | 'cough'
  /** Seconds left in the mode. */
  t: number
  /** Fans thrown this cycle. */
  volley: number
  /** Where the eye looks; while it aims, the middle of the coming fan. */
  lookX: number
  lookY: number
  /** How far the shell stands open and how much pearl shows, 0 to 1. Only for the view: the pearl is soft for all of `choke`. */
  gape: number
  open: number
  /** Grinds left before the pearl bucks. */
  grinds: number
  lumps: Lump[]
  pebbles: { x: number; y: number; vx: number; vy: number; age: number }[]
}

/** Coral on the roof. `loose`: bumped, `t` seconds before it drops. `gone` until the next cycle. `grown` runs 0 to 1. */
export interface Lump { x: number; y: number; homeX: number; vy: number; mode: 'hang' | 'loose' | 'fall' | 'gone'; t: number; grown: number }

const SECONDS = { rest: 1, aim: 0.7, between: 0.6, gape: 0.9, inhale: 3, choke: 2.5, cough: 0.4 }
/** Where the lumps hang, in tiles from the middle, how big they are and how long a bumped one holds on. */
const LUMPS = [-5, -2.4, 2.4, 5]
export const LUMP_R = 0.5
/** The stem between the roof and a grown lump. */
const STEM = 0.35
const LUMP_HOLD = 0.5
const PEBBLES = 5
const PEBBLE_SPEED = 7.5
/** Radians between two pebbles: at five tiles the Bell fits through. */
const PEBBLE_GAP = 0.36
export const PEBBLE_R = 0.18
/** Pull of the inhale, as shares of `drive` and `lift`: steering away always beats it. Treads grip, so on the floor it pulls harder. */
const PULL_AIR = 0.5
const PULL_FLOOR = 0.75
const PULL_DOWN = 0.33
const GRINDS = 5

export function createHinge(room: Room, tough: number): Hinge {
  const middle = (room.left + room.right) / 2
  const hang = room.top + STEM + LUMP_R
  const lump = (from: number): Lump => ({ x: middle + from, y: hang, homeX: middle + from, vy: 0, mode: 'hang', t: 0, grown: 1 })
  const k: Hinge = {
    ...baseFor('hinge', tough), kind: 'hinge', x: middle, y: room.floor, w: 3.4, h: 1.5, mode: 'shut', t: SECONDS.rest, volley: 0,
    lookX: middle, lookY: room.top, gape: 0, open: 0, grinds: GRINDS, lumps: LUMPS.map(lump), pebbles: [],
    step: (f, dt) => step(f, k, dt),
    rest: () => { Object.assign(k, { mode: 'shut', t: SECONDS.rest, volley: 0, gape: 0, open: 0, grinds: GRINDS, lumps: LUMPS.map(lump), pebbles: [] }) },
    blast(f, x, y, radius) {
      if (Math.hypot(k.x - x, k.y - k.h - y) > radius) return
      if (k.mode === 'inhale') choke(f, k)
      else if (k.mode === 'choke') strike(f, k, k.kind, 2, k.x, k.y - k.h)
      else f.cue('clash', k.x, k.y - k.h)
    },
  }
  return k
}

function choke(f: Fight, k: Hinge) {
  Object.assign(k, { mode: 'choke', t: SECONDS.choke, grinds: GRINDS })
  opened(k)
  f.cue('slam', k.x, k.y - k.h)
  f.cue('open', k.x, k.y - k.h)
}

function step(f: Fight, k: Hinge, dt: number) {
  const { d } = f
  const mouth = k.y - k.h
  const turn = (mode: Hinge['mode'], seconds: number) => { Object.assign(k, { mode, t: seconds }) }
  k.t -= dt
  if (k.mode !== 'aim') Object.assign(k, { lookX: d.x, lookY: d.y })
  const [gape, open] = k.mode === 'inhale' ? [1, 0] : k.mode === 'choke' ? [0.8, 1] : k.mode === 'gape' ? [0.35, 0] : [0, 0]
  k.gape += (gape - k.gape) * Math.min(1, dt * 8)
  k.open += (open - k.open) * Math.min(1, dt * 12)

  switch (k.mode) {
    case 'shut':
      if (k.t > 0) break
      f.cue('tell', k.x, mouth)
      if (k.volley < 2) turn('aim', SECONDS.aim * f.tell)
      else turn('gape', SECONDS.gape * f.tell)
      break
    case 'aim':
      if (k.t > 0) break
      fan(f, k)
      k.volley++
      turn('shut', SECONDS.between)
      break
    case 'gape':
      if (k.t > 0) break
      turn('inhale', SECONDS.inhale)
      smashProps(f, f.chamber.left, f.chamber.right, f.chamber.top, f.chamber.floor)
      f.cue('inhale', k.x, mouth)
      break
    case 'inhale':
      if (dt) inhale(f, k, dt)
      // What is already on its way down is waited for, or a good bump late in the breath would be wasted.
      if (k.t > 0 || k.lumps.some(l => l.mode === 'loose' || l.mode === 'fall')) break
      f.cue('close', k.x, mouth)
      rewind(k)
      break
    case 'choke':
      if (k.t > 0 && !spent(k, k.kind)) break
      f.cue('close', k.x, mouth)
      f.cue('spit', k.x, mouth)
      turn('cough', SECONDS.cough)
      break
    case 'cough':
      if (k.t <= 0) rewind(k)
  }

  for (const l of k.lumps) stepLump(f, k, l, dt)
  for (const p of k.pebbles) {
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.age += dt
    if (solid(tileAt(d.world, Math.floor(p.x), Math.floor(p.y)))) p.age = Infinity
    if (d.safe > 0 || !overlaps(f, p.x, p.y, PEBBLE_R)) continue
    bite(f, k.kind, 0.8, Math.sign(p.vx) * 5, -3)
    p.age = Infinity
  }
  k.pebbles = k.pebbles.filter(p => p.age < 5)
  touch(f, k)
}

/** The next cycle, with fresh lumps. */
function rewind(k: Hinge) {
  Object.assign(k, { mode: 'shut', t: SECONDS.rest, volley: 0 })
  for (const l of k.lumps) if (l.mode === 'gone') Object.assign(l, { mode: 'hang', x: l.homeX, y: k.y, vy: 0, grown: 0 })
}

const overlaps = ({ d }: Fight, x: number, y: number, r: number) => Math.abs(d.x - x) < HALF_W + r && Math.abs(d.y - y) < HALF_H + r

function fan(f: Fight, k: Hinge) {
  const y = k.y - k.h
  const middle = Math.atan2(k.lookY - y, k.lookX - k.x)
  for (let i = 0; i < PEBBLES; i++) {
    const a = middle + (i - (PEBBLES - 1) / 2) * PEBBLE_GAP
    k.pebbles.push({ x: k.x, y, vx: Math.cos(a) * PEBBLE_SPEED, vy: Math.sin(a) * PEBBLE_SPEED, age: 0 })
  }
  f.cue('attack', k.x, y)
}

function inhale(f: Fight, k: Hinge, dt: number) {
  const { d, lease } = f
  const mouth = k.y - k.h
  const far = Math.hypot(k.x - d.x, mouth - d.y)
  d.windX += ((k.x - d.x) / far) * (d.grounded ? PULL_FLOOR : PULL_AIR) * drive(d)
  d.windY += ((mouth - d.y) / far) * PULL_DOWN * lift(d)
  for (const thing of [...lease.flares, ...lease.charges]) thing.x += Math.sign(k.x - thing.x) * Math.min(5 * dt, Math.abs(k.x - thing.x))
  // A charge that gets there goes off inside, and `blast` does the rest.
  for (const c of lease.charges) if (Math.abs(c.x - k.x) < 0.8 && c.y > mouth - 0.3) c.t = 0
}

function stepLump(f: Fight, k: Hinge, l: Lump, dt: number) {
  const { d, chamber } = f
  const mouth = k.y - k.h
  if (l.mode === 'hang') {
    l.grown = Math.min(1, l.grown + dt)
    l.y = chamber.top + (STEM + 2 * LUMP_R) * l.grown - LUMP_R
    if (l.grown < 1 || d.vy >= 0 || d.y < l.y || !overlaps(f, l.x, l.y, LUMP_R)) return
    Object.assign(l, { mode: 'loose', t: LUMP_HOLD })
    d.vy = 2
    return f.cue('trick', l.x, l.y)
  }
  if (l.mode === 'loose') {
    l.t -= dt
    if (l.t <= 0) l.mode = 'fall'
  }
  if (l.mode !== 'fall') return
  l.vy = Math.min(15, l.vy + 17 * dt)
  l.y += l.vy * dt
  // The breath steers it so that it arrives over the mouth just as it comes down to it.
  if (k.mode === 'inhale') l.x += (k.x - l.x) * Math.min(1, (l.vy * dt) / Math.max(0.1, mouth - l.y))
  // It hurts once it has some speed, so whoever bumped it has time to get out from under.
  if (l.vy > 4 && overlaps(f, l.x, l.y, LUMP_R)) bite(f, k.kind, 0.5, (d.x < l.x ? -1 : 1) * 6, 2)
  const onShell = Math.abs(l.x - k.x) < k.w / 2 && l.y > mouth - 0.2
  if (!onShell && l.y < k.y - LUMP_R) return
  l.mode = 'gone'
  if (onShell && k.mode === 'inhale') choke(f, k)
  else f.cue('slam', l.x, l.y)
}

function touch(f: Fight, k: Hinge) {
  const { d } = f
  const top = k.y - k.h
  const sunk = d.y + HALF_H - top
  if (sunk < 0 || Math.abs(d.x - k.x) > k.w / 2 + HALF_W) return
  const away = d.x < k.x ? -1 : 1
  if (k.mode === 'inhale') {
    if (d.safe <= 0) f.cue('spit', d.x, d.y)
    bite(f, k.kind, 1, away * 8, -10)
    return knock(d, away * 8, -10)
  }
  if (sunk > 0.45) return knock(d, away * 6, Math.min(d.vy, 0))
  const drilling = d.aim === 'down' && d.rig.fuel > 0
  if (k.mode !== 'choke') {
    if (drilling) f.cue('clash', d.x, d.y + HALF_H)
    return knock(d, away * 6, -7)
  }
  if (d.vy < -0.5) return
  if (drilling && k.grinds > 0) {
    if (strike(f, k, k.kind, 1, d.x, top)) k.grinds--
    ride(d, top)
    return
  }
  knock(d, away * 2, -9)
  k.grinds = GRINDS
}
