import { ORES, WORLD_W } from '../content.ts'
import type { Dive } from '../dive.ts'
import type { GameEvent } from '../events.ts'
import { inChamber, type Lease } from '../lease.ts'
import { holdCount } from '../rig.ts'
import { drop } from '../stores.ts'
import { stow } from '../tiles.ts'
import { T, at, oreOf, tileAt } from '../world.ts'
import type { Crab } from './kinds.ts'
import { advance, crawl, lure } from './tunnels.ts'

/** Tiles per second. The Bell drives at 6.5 through the tunnel it leaves, so it can be caught. */
const STALK = 3.6
const RUN = 4.6
const DIG = 2.8
/** From how near it shies away from the drill. */
const WARY = 2.5
/** Seconds with a claw in the hold before something is gone, and how near it has to stay. */
const CLING = 0.7
const CLING_REACH = 0.95
/** Seconds after the theft in which it cannot be caught: it starts on top of the Bell. */
const SLIP = 0.4
/** It leaves a Bell alone that is this near its burrow. */
const GUEST = 4
/** What a tile costs on the way home. It would rather not chew through ore. */
const COST = { open: 1, rock: 1.7, ore: 5, bell: 6 } as const

export const createCrab = (id: number, x: number, y: number, homeX: number, homeY: number): Crab =>
  ({ kind: 'crab', id, x: x + 0.5, y: y + 0.5, tx: x, ty: y, mode: 'asleep', t: 0, homeX, homeY, digs: false, loot: [], path: [] })

/** Whether there is something to steal that it could get at and carry home. */
export function tempted(lease: Lease, c: Crab) {
  const { dive: d } = lease
  return holdCount(d.rig.hold) > 0 && d.y < c.homeY + 1 && Math.hypot(d.x - c.homeX - 0.5, d.y - c.homeY - 0.5) > GUEST && lure(lease, c).steps >= 0
}

/** Runs one that is awake. */
export function stepCrab(lease: Lease, c: Crab, dt: number, calm: boolean, out: GameEvent[]) {
  const { dive: d } = lease
  c.t -= dt
  if (c.mode === 'flee') return flee(lease, c, dt, out)
  if (c.mode === 'stun') {
    if (c.t <= 0) c.mode = c.loot.length ? 'flee' : 'stalk'
    return
  }
  const goal = lure(lease, c)
  if (!goal.flare && (calm || !tempted(lease, c))) return doze(c, 2)
  const gap = Math.hypot(c.x - d.x, c.y - d.y)
  // It keeps its distance from the drill and comes when that points elsewhere.
  const wary = !goal.flare && c.mode === 'stalk' && gap < WARY && faced(d, c)
  crawl(lease, c, (wary ? RUN : STALK) * dt, wary)
  if (c.mode === 'stalk') {
    if (!goal.flare && gap < CLING_REACH - 0.2) Object.assign(c, { mode: 'cling', t: CLING })
  } else if (goal.flare || gap > CLING_REACH) c.mode = 'stalk'
  else if (c.t <= 0) steal(lease, c, out)
}

function faced(d: Dive, c: Crab) {
  const [dx, dy] = [c.x - d.x, c.y - d.y]
  return d.aim === 'down' ? dy > Math.abs(dx) : d.aim === 'left' ? -dx > Math.abs(dy) : d.aim === 'right' && dx > Math.abs(dy)
}

const doze = (c: Crab, seconds: number) => { Object.assign(c, { mode: 'asleep', t: seconds }) }

function steal(lease: Lease, c: Crab, out: GameEvent[]) {
  const { hold } = lease.dive.rig
  const best = ORES.findLast(o => hold[o.id] > 0)
  const path = route(lease, c)
  if (!best || !path) return doze(c, 10)
  hold[best.id]--
  c.loot.push(best.id)
  Object.assign(c, { mode: 'flee', t: SLIP, path, tx: Math.floor(c.x), ty: Math.floor(c.y), digs: false })
  out.push({ type: 'creature', kind: 'crab', cue: 'steal', x: c.x, y: c.y, ore: best.id })
}

function flee(lease: Lease, c: Crab, dt: number, out: GameEvent[]) {
  if (!advance(c, c.tx + 0.5, c.ty + 0.5, (c.digs ? DIG : RUN) * dt)) return
  const { tiles } = lease.dive.world
  const next = c.path[0]
  if (!next) {
    leave(lease, c.homeX, c.homeY, c.loot)
    c.loot = []
    return doze(c, 20)
  }
  const tile = tiles[at(next.x, next.y)]!
  if (digCost(tile) === Infinity) {
    // The way has changed. Cornered, it looks for another now and then, and can be caught meanwhile.
    if (c.t <= 0) Object.assign(c, { t: 0.5, path: route(lease, c) ?? c.path })
    return
  }
  c.path.shift()
  Object.assign(c, { tx: next.x, ty: next.y, digs: tile !== T.EMPTY })
  if (!c.digs) return
  tiles[at(next.x, next.y)] = T.EMPTY
  const ore = oreOf(tile)
  if (ore) c.loot.push(ore.id)
  out.push({ type: 'dug', ...next, tile })
}

function digCost(tile: number) {
  if (tile === T.EMPTY) return COST.open
  if (tile === T.ROCK || tile === T.DUST) return COST.rock
  return oreOf(tile) ? COST.ore : Infinity
}

/**
 * The cheapest way home that never climbs, or undefined. One sweep right and one left per row is enough, because a way
 * without climbing never turns round within a row. Chambers are avoided: their walls are part of the fight.
 */
export function route({ dive: d, chambers }: Lease, c: Crab): { x: number; y: number }[] | undefined {
  const top = Math.floor(c.y)
  const rows = c.homeY - top + 1
  if (rows < 1) return undefined
  const walls = chambers.filter(r => r.floor >= top && r.top <= c.homeY + 1)
  const price = (x: number, y: number) => {
    const tile = tileAt(d.world, x, y)
    if (tile !== T.EMPTY && walls.some(r => inChamber({ ...r, left: r.left - 2, right: r.right + 1, top: r.top - 2 }, x, y))) return Infinity
    return digCost(tile) + (x === Math.floor(d.x) && y === Math.floor(d.y) ? COST.bell : 0)
  }
  const cost = new Float32Array(rows * WORLD_W).fill(Infinity)
  const from = new Int32Array(rows * WORLD_W).fill(-1)
  const relax = (i: number, j: number, p: number) => {
    if (cost[i]! + p >= cost[j]!) return
    cost[j] = cost[i]! + p
    from[j] = i
  }
  cost[Math.floor(c.x)] = 0
  for (let row = 0; row < rows; row++) {
    const prices = Array.from({ length: WORLD_W }, (_, x) => price(x, top + row))
    const first = row * WORLD_W
    if (row) for (let x = 0; x < WORLD_W; x++) relax(first - WORLD_W + x, first + x, prices[x]!)
    for (let x = 1; x < WORLD_W; x++) relax(first + x - 1, first + x, prices[x]!)
    for (let x = WORLD_W - 2; x >= 0; x--) relax(first + x + 1, first + x, prices[x]!)
  }
  let i = (rows - 1) * WORLD_W + c.homeX
  if (cost[i] === Infinity) return undefined
  const path: { x: number; y: number }[] = []
  for (; from[i] !== -1; i = from[i]!) path.unshift({ x: i % WORLD_W, y: top + Math.floor(i / WORLD_W) })
  return path
}

/** Puts ore down in the middle of a tile, on top of what already lies there. */
export function leave(lease: Lease, x: number, y: number, ores: Crab['loot']) {
  if (!ores.length) return
  const pile = lease.hoards.find(h => Math.floor(h.x) === x && Math.floor(h.y) === y)
  if (pile) pile.ores.push(...ores)
  else lease.hoards.push({ x: x + 0.5, y: y + 0.5, vy: 0, ores: [...ores] })
}

/** Driving up to a hoard takes what fits, dearest first. What a full hold pushes out for it stays in its place. */
export function stepHoards(lease: Lease, dt: number, out: GameEvent[]) {
  const { dive: d } = lease
  for (const h of lease.hoards) {
    if (Math.abs(h.y - d.y) > 16) continue
    drop(lease, h, dt)
    if (Math.hypot(h.x - d.x, h.y - d.y) > 0.9) continue
    let taken = false
    for (const ore of ORES.toReversed()) {
      for (let n = h.ores.filter(id => id === ore.id).length; n > 0; n--) {
        const { kept, pushedOut } = stow(lease, ore.id)
        if (!kept) break
        h.ores.splice(h.ores.indexOf(ore.id), 1)
        if (pushedOut) h.ores.push(pushedOut)
        out.push({ type: 'ore', x: Math.floor(h.x), y: Math.floor(h.y), ore: ore.id, kept, ...(pushedOut && { pushedOut }) })
        taken = true
      }
    }
    if (taken) out.push({ type: 'found', what: 'hoard', x: h.x, y: h.y })
  }
  if (lease.hoards.some(h => !h.ores.length)) lease.hoards = lease.hoards.filter(h => h.ores.length)
}
