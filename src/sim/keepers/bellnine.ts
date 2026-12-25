import { FEEL, HALF_H, HALF_W, knock } from '../dive.ts'
import { WHEEL, marks, type Chamber, type Lease } from '../lease.ts'
import { say } from '../radio.ts'
import { solid, tileAt } from '../world.ts'
import { baseFor, bite, opened, smashProps, spent, strike, type Fight, type KeeperBase, type Room } from './kinds.ts'

type Move = 'ram' | 'drop' | 'charge' | 'dark'

/**
 * Bell Nine: Pell on the first lease, your own silent old Bell on later ones. A joust with four moves; each that misses
 * leaves it helpless for a moment. The rest of the time its drill faces you and drills only clash.
 */
export interface BellNine extends KeeperBase {
  kind: 'bell'
  vx: number
  vy: number
  /**
   * `enter`: driving in through the wall. `keep`: at a distance, between moves and while there is talking. `line`: getting into place for `move`.
   * `aim`: the warning. `rush`: the attack. `back`: backing off from its charge. `stuck`: helpless and open. `sleep`: beaten.
   */
  mode: 'enter' | 'keep' | 'line' | 'aim' | 'back' | 'rush' | 'stuck' | 'sleep'
  move: Move
  /** Seconds left in the mode. */
  t: number
  /** 1 while it can be hurt, easing to 0. Its whole body counts. */
  open: number
  /** Unit vector its drill points along, which is also the way it rushes. */
  dirX: number
  dirY: number
  /** Where a rush is aimed: the spot the Bell was in when the warning began. */
  aimX: number
  aimY: number
  lamp: 'white' | 'amber' | 'dark'
  /** Its own charge; `t` is what is left of the fuse. */
  charge: { x: number; y: number; vy: number; t: number } | undefined
  /** Moves made, and openings in which it was hurt. */
  turn: number
  wounds: number
}

/** Pillar columns in the hall, from the left wall: tall enough to get stuck in, with room to fly over. */
const PILLARS = [7, 19] as const
const PILLAR_H = 5
/** Stone in the hall as [columns from the left wall, rows above the floor, width, height]. */
export const HALL_STONE = PILLARS.map(x => [x, PILLAR_H, 1, PILLAR_H] as const)

/** Pell takes a breath between moves; the old Bell does not, and has an order of its own. */
const PELL = { order: ['ram', 'drop', 'charge', 'dark'], pause: 0.8, aim: 0.55 } as const satisfies Rhythm
const OLD = { order: ['dark', 'ram', 'ram', 'charge', 'drop'], pause: 0.35, aim: 0.6 } as const satisfies Rhythm
interface Rhythm { order: readonly Move[]; pause: number; aim: number }
const rhythm = (lease: Lease) => lease.number === 1 ? PELL : OLD

/** Rush speed and seconds helpless afterwards. */
const RUSH = { ram: 16, drop: 15, charge: 8, dark: 17 } as const
const STUCK = { ram: 2, drop: 1.5, charge: 1.5, dark: 1.5 } as const
const FUSE = 3
const BACK_OFF = 5
const BLAST = 2.4
/** How far it stays away between moves, and the least distance a level ram starts from. */
const DISTANCE = 6
/** Seconds it gives itself to get into place. */
const LINE_UP = 1.4
const JETS = 1.6
/** The last part of a warning, in which the aim no longer moves. */
const LOCK = 0.3
/** A blow with this much speed behind it counts double, in tiles/s. */
const JOUST = 4.5
/** The first blow this soon after it gets stuck is worth three more. */
const EARLY = 1.1

export function createBellNine(room: Room, tough: number): BellNine {
  const start = () => ({
    x: room.right + 0.6, y: room.floor, vx: 0, vy: 0, mode: 'enter', move: 'ram', t: 1.4, open: 0, dirX: -1, dirY: 0, aimX: 0, aimY: 0,
    lamp: 'white', charge: undefined, turn: 0, wounds: 0,
  }) as const
  const k: BellNine = {
    ...baseFor('bell', tough), kind: 'bell', ...start(),
    step: (f, dt) => step(f, k, dt),
    // Beaten, it stays where it was; `afterJoust` takes it from there.
    rest: () => { Object.assign(k, k.beaten ? { mode: 'sleep', lamp: 'dark', open: 0, charge: undefined, vy: 0 } : start()) },
    blast(f, x, y, radius) {
      if (Math.hypot(k.x - x, middleY(k) - y) > radius + 0.4) return
      if (k.mode === 'stuck') hit(f, k, 2)
      else f.cue('clash', k.x, middleY(k))
    },
  }
  return k
}

const middleY = (k: BellNine) => k.y - HALF_H

function step(f: Fight, k: BellNine, dt: number) {
  const { d, chamber, lease } = f
  const { radio } = lease
  const ways = rhythm(lease)
  k.t -= dt
  k.open = Math.max(0, Math.min(1, k.open + (k.mode === 'stuck' ? dt : -dt) / 0.15))
  if (k.mode !== 'rush' && k.mode !== 'aim' && k.mode !== 'stuck') face(k, d.x, d.y)
  const side = k.x < d.x ? -1 : 1

  switch (k.mode) {
    case 'enter':
      if (lease.number === 1) say(radio, 'bellArrives', true)
      k.x = Math.max(chamber.right - 2.5, k.x - 3 * dt)
      if (k.t <= 0) keep(k, 0)
      break
    case 'keep': {
      // Cornered, it goes over the Bell to the other side.
      const room = side < 0 ? d.x - chamber.left : chamber.right - d.x
      const x = d.x + side * (room > DISTANCE - 1 ? 1 : -1) * DISTANCE
      steer(f, k, x, Math.min(d.y, chamber.floor - 1.4) - (room > DISTANCE - 1 ? 0.6 : 3), dt)
      if (radio.now || radio.queue.length || k.t > 0) break
      k.mode = 'line'
      k.t = LINE_UP
      k.move = ways.order[k.turn++ % ways.order.length]!
      // No room to climb over a Bell under the roof.
      if (k.move === 'drop' && d.y < chamber.top + 3.5) k.move = 'ram'
      if (k.move === 'dark') k.lamp = 'dark'
      break
    }
    case 'line':
      if (lineUp(f, k, side, dt) || k.t <= 0) warn(f, k, ways.aim)
      break
    case 'aim':
      // It follows the Bell until just before it goes. In the dark it goes for where the ping found you.
      if (k.move === 'drop' && k.t > LOCK) k.aimX = d.x
      if (k.move === 'ram' && k.t > LOCK) k.aimY = Math.min(d.y, chamber.floor - HALF_H)
      hover(f, k, k.move === 'drop' ? k.aimX : k.x, k.move === 'drop' ? Math.max(chamber.top + 0.6, d.y - 5) : k.move === 'ram' ? k.aimY : middleY(k), dt)
      if (k.t > 0) break
      k.mode = 'rush'
      k.t = 3
      k.lamp = 'white'
      if (k.move === 'ram') Object.assign(k, { dirX: k.aimX < k.x ? -1 : 1, dirY: 0 })
      else if (k.move === 'drop') Object.assign(k, { dirX: 0, dirY: 1 })
      else face(k, k.aimX, k.aimY)
      f.cue('attack', k.x, middleY(k))
      break
    case 'back':
      backOff(f, k, dt)
      break
    case 'rush':
      if (slide(f, k, k.dirX * RUSH[k.move] * dt, k.dirY * RUSH[k.move] * dt)) crash(f, k)
      else if (k.t <= 0) keep(k, 0.3)
      break
    case 'stuck':
      // Stunned by its own charge it drops; stuck in stone it hangs where it hit.
      if (k.move === 'charge') {
        k.vy = Math.min(FEEL.maxFall, k.vy + FEEL.gravity * dt)
        if (slide(f, k, 0, k.vy * dt)) k.vy = 0
      }
      if (k.t <= 0) breakFree(f, k)
  }
  smashProps(f, k.x - HALF_W, k.x + HALF_W, k.y - 2 * HALF_H, k.y)
  if (k.charge) fuse(f, k, dt)
  touch(f, k)
}

const face = (k: BellNine, x: number, y: number) => {
  const reach = Math.hypot(x - k.x, y - middleY(k)) || 1
  k.dirX = (x - k.x) / reach
  k.dirY = (y - middleY(k)) / reach
}

function keep(k: BellNine, pause: number) {
  k.mode = 'keep'
  k.t = pause
  k.lamp = 'white'
}

/** Gets into place for the move. True once it is there. */
function lineUp(f: Fight, k: BellNine, side: number, dt: number): boolean {
  const { d, chamber } = f
  if (k.move === 'drop') {
    steer(f, k, d.x, Math.max(chamber.top + 0.6, d.y - 5), dt)
    return Math.abs(d.x - k.x) < 0.8 && d.y - middleY(k) > 2.5
  }
  // From a side with a stretch to see it coming and no pillar in between, its own if it can.
  const distance = k.move === 'charge' ? 3.5 : 6
  const good = (way: number) => (way < 0 ? d.x - chamber.left : chamber.right - d.x) > 5 && !PILLARS.some(p => Math.abs(chamber.left + p + 0.5 - d.x - (way * distance) / 2) < distance / 2)
  const far = good(side) || !good(-side) ? side : -side
  steer(f, k, d.x + far * distance, Math.min(d.y, chamber.floor - HALF_H), dt)
  return Math.abs(middleY(k) - d.y) < 0.35 && Math.abs(d.x - k.x) > distance - 1 && Math.abs(d.x - k.x) < distance + 2
}

function warn(f: Fight, k: BellNine, seconds: number) {
  const { d } = f
  k.t = seconds * f.tell
  k.aimX = d.x
  k.aimY = d.y
  k.vx = k.vy = 0
  if (k.move === 'charge') {
    k.mode = 'back'
    k.lamp = 'amber'
    k.charge = { x: k.x, y: middleY(k), vy: 0, t: FUSE }
    return f.cue('tell', k.x, middleY(k))
  }
  k.mode = 'aim'
  // In the dark the ping is the warning: its lamp comes up amber behind it.
  if (k.move === 'dark') f.cue('trick', k.x, middleY(k))
  k.lamp = 'amber'
  f.cue('tell', k.x, middleY(k))
}

/** Away from its charge, then straight at the Bell, timed to pass the charge as it goes off. */
function backOff(f: Fight, k: BellNine, dt: number) {
  const { d } = f
  const { charge } = k
  if (!charge) return keep(k, 0.4)
  const away = charge.x < k.aimX ? -1 : 1
  hover(f, k, charge.x + away * BACK_OFF, middleY(k), dt)
  const reach = Math.abs(k.x - charge.x)
  if (charge.t > reach / RUSH.charge + 0.1) return
  k.aimX = d.x
  k.aimY = d.y
  face(k, d.x, d.y)
  k.mode = 'rush'
  k.t = 1.2
  k.lamp = 'white'
  f.cue('attack', k.x, middleY(k))
}

function fuse(f: Fight, k: BellNine, dt: number) {
  const { d } = f
  const c = k.charge!
  c.t -= dt
  c.vy = Math.min(FEEL.maxFall, c.vy + FEEL.gravity * dt)
  const next = c.y + c.vy * dt
  if (solid(tileAt(d.world, Math.floor(c.x), Math.floor(next + 0.25)))) c.vy = 0
  else c.y = next
  if (c.t > 0) return
  k.charge = undefined
  f.out.push({ type: 'blast', x: c.x, y: c.y, radius: BLAST })
  if (Math.hypot(d.x - c.x, d.y - c.y) < BLAST + 0.3) bite(f, k.kind, 0.8, Math.sign(d.x - c.x || 1) * 8, -7)
  if (k.mode === 'rush' && k.move === 'charge' && Math.hypot(k.x - c.x, middleY(k) - c.y) < BLAST + 0.6) stick(f, k)
}

/** The rush met stone. */
function crash(f: Fight, k: BellNine) {
  f.cue('slam', k.x + k.dirX * HALF_W, middleY(k) + k.dirY * HALF_H)
  stick(f, k)
}

function stick(f: Fight, k: BellNine) {
  k.mode = 'stuck'
  k.t = STUCK[k.move]
  k.vx = k.vy = 0
  k.lamp = 'dark'
  opened(k)
  f.cue('open', k.x, middleY(k))
}

function hit(f: Fight, k: BellNine, hits: number) {
  const { lease } = f
  const half = k.max / 2
  const stops = lease.number === 1 && marks(lease) === 10
  if (!strike(f, k, k.kind, hits, k.x, middleY(k), stops ? half : 0)) return false
  if (stops && k.hp <= half) {
    // Pell has seen enough. Zero health is what ends a fight; the truce is what it means.
    lease.finale.truce = true
    say(lease.radio, 'bellStops', true)
    k.hp = 0
  } else if (spent(k, k.kind) && k.hp > 0) breakFree(f, k)
  return true
}

/** Ends an opening. One that hurt throws both Bells apart, and Pell has something to say about the first two. */
function breakFree(f: Fight, k: BellNine) {
  const { d, lease } = f
  f.cue('close', k.x, middleY(k))
  keep(k, rhythm(lease).pause)
  if (k.taken > 0) {
    k.wounds++
    if (lease.number === 1) {
      const found = marks(lease)
      if (k.wounds === 1) say(lease.radio, 'bellFirst', true)
      else say(lease.radio, found === 10 ? 'bellAll' : found > 6 ? 'bellMost' : 'bellFew', true)
    }
  }
  if (Math.hypot(d.x - k.x, d.y - middleY(k)) < 2) part(f, k, 8)
}

/** Throws both apart. */
function part(f: Fight, k: BellNine, speed: number) {
  const away = f.d.x < k.x ? -1 : 1
  knock(f.d, away * speed, -5)
  k.vx = -away * speed
  k.vy = -3
}

function touch(f: Fight, k: BellNine) {
  const { d } = f
  const dx = k.x - d.x
  const dy = middleY(k) - d.y
  if (Math.abs(dx) > 0.86 || Math.abs(dy) > 0.86) return
  if (k.mode === 'rush') {
    if (d.safe > 0) return
    bite(f, k.kind, 1, (dx > 0 ? -1 : 1) * 8, -6)
    k.vx = Math.sign(dx) * 4
    return keep(k, 0.8)
  }
  const flat = Math.abs(dx) > Math.abs(dy)
  if (k.mode === 'stuck') {
    const drilling = flat ? d.aim === (dx > 0 ? 'right' : 'left') : dy > 0 && (d.aim === 'down' || d.vy > 2)
    const early = k.taken === 0 && k.t > STUCK[k.move] - EARLY
    const hits = (Math.abs(flat ? d.vx : d.vy) > JOUST ? 2 : 1) + (early ? 3 : 0)
    if (drilling && k.cool <= 0 && (hit(f, k, hits), k.mode !== 'stuck')) return
    return knock(d, flat ? -Math.sign(dx) * 3.6 : d.vx * 0.5, flat ? Math.min(d.vy, 0) : -Math.sign(dy) * 3.6)
  }
  if (k.cool > 0 || k.hp <= 0) return
  k.cool = 0.26
  f.cue('clash', d.x + dx / 2, d.y + dy / 2)
  part(f, k, 7)
}

/** A little slimmer than the player's Bell, so it can come down right beside a pillar. */
const SLIM = HALF_W - 0.1

const blocked = (f: Fight, x: number, y: number) => {
  const { world } = f.d
  const { left, right, top, floor } = f.chamber
  if (x < left + SLIM || x > right - SLIM || y < top + HALF_H || y > floor - HALF_H + 1e-6) return true
  return [x - SLIM, x + SLIM].some(cx => [y - HALF_H, y + HALF_H - 1e-6].some(cy => solid(tileAt(world, Math.floor(cx), Math.floor(cy)))))
}

/** Moves it unless stone is in the way. True when something was. */
function slide(f: Fight, k: BellNine, dx: number, dy: number): boolean {
  const x = blocked(f, k.x + dx, middleY(k))
  if (!x) k.x += dx
  const y = blocked(f, k.x, middleY(k) + dy)
  if (!y) k.y += dy
  return x || y
}

/** Flies towards a point as the Bell would: same thrust sideways, same top speeds. */
function hover(f: Fight, k: BellNine, x: number, y: number, dt: number) {
  const chase = (from: number, v: number, to: number, accel: number, low: number, high: number) => {
    const want = Math.max(low, Math.min(high, (to - from) * 4))
    return v + Math.max(-accel * dt, Math.min(accel * dt, want - v))
  }
  k.vx = chase(k.x, k.vx, x, FEEL.runAccel * JETS, -FEEL.maxRun, FEEL.maxRun)
  k.vy = chase(middleY(k), k.vy, y, FEEL.thrust * JETS - FEEL.gravity, -FEEL.maxRise * JETS, FEEL.maxFall)
  if (slide(f, k, k.vx * dt, 0)) k.vx = 0
  if (slide(f, k, 0, k.vy * dt)) k.vy = 0
}

/** `hover` that goes over a pillar standing in the way. */
function steer(f: Fight, k: BellNine, x: number, y: number, dt: number) {
  const { left, right, floor } = f.chamber
  const goal = Math.max(left + 0.6, Math.min(right - 0.6, x))
  const over = floor - PILLAR_H - 0.6
  const wall = PILLARS.map(p => left + p + 0.5).find(p => (p - k.x) * (p - goal) < 0 || Math.abs(p - k.x) < 0.95)
  hover(f, k, wall !== undefined && middleY(k) > over && Math.abs(wall - k.x) < 1.6 && Math.abs(wall - k.x) > 0.9 ? k.x : goal, wall === undefined ? y : Math.min(y, over - 0.2), dt)
}

/** Run on every step once the joust is over. A wreck drops to the floor, clear of the hatch; after a truce it waits over the hatch and flies down to the wheel. */
export function afterJoust(k: BellNine, truce: boolean, { left, right, floor, opensIn }: Chamber, dt: number) {
  const hatch = (left + right) / 2
  const towards = (from: number, to: number, speed: number) => from + Math.max(-speed * dt, Math.min(speed * dt, to - from))
  k.mode = 'sleep'
  if (!truce) {
    k.vy = Math.min(FEEL.maxFall, k.vy + FEEL.gravity * dt)
    // Down on a pillar, it slides off first.
    const pillar = PILLARS.map(p => left + p + 0.5).find(p => Math.abs(p - k.x) < 0.95)
    const top = floor - PILLAR_H
    k.y = Math.min(pillar !== undefined && k.y <= top ? top : floor, k.y + k.vy * dt)
    const clear = pillar !== undefined ? pillar + (k.x < pillar ? -1 : 1) : Math.abs(k.x - hatch) < 3 ? hatch + (k.x < hatch ? -3 : 3) : Math.max(left + 1, Math.min(right - 1, k.x))
    k.x = towards(k.x, clear, 3)
    return
  }
  k.lamp = 'white'
  const over = floor - PILLAR_H - 0.5
  if (k.y > floor) {
    if (k.y < WHEEL.floor) k.y = towards(k.y, WHEEL.floor, 5)
    else k.x = towards(k.x, WHEEL.x + 4.4, 4)
  } else if (Math.abs(k.x - hatch) < 0.05) k.y += opensIn === undefined ? 5 * dt : 0
  else if (k.y > over) k.y = towards(k.y, over, 5)
  else k.x = towards(k.x, hatch, 6)
}
