import { WORLD_H, WORLD_W } from '../content.ts'
import type { Dive } from '../dive.ts'
import type { Lease } from '../lease.ts'
import { T, at, inside, tileAt } from '../world.ts'

/** How far the maps below reach, in steps, and from how many steps away a flare is more interesting than the Bell. */
const FAR = 40
const FLARE_REACH = 18
/** Seconds between two maps. */
const FRESH = 0.15

/** Steps through open tiles to the Bell and to the nearest flare, -1 where there is no way. Shared by everything that moves. */
const toBell = new Int16Array(WORLD_W * WORLD_H)
const toFlare = new Int16Array(WORLD_W * WORLD_H)
const queue = new Int32Array(WORLD_W * WORLD_H)
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
let stale = 0

interface Spot { x: number; y: number }

/** Redraws the maps when they are old. Returns true when it did, for whatever else need not happen at every step. */
export function mapTunnels({ dive: d, flares }: Lease, dt: number): boolean {
  if ((stale -= dt) > 0) return false
  stale = FRESH
  spread(d, toBell, [d])
  if (flares.length) spread(d, toFlare, flares)
  return true
}

function spread({ world }: Dive, steps: Int16Array, from: Spot[]) {
  steps.fill(-1)
  let tail = 0
  for (const { x, y } of from) {
    const i = at(Math.floor(x), Math.floor(y))
    if (!inside(Math.floor(x), Math.floor(y)) || steps[i] === 0) continue
    steps[i] = 0
    queue[tail++] = i
  }
  for (let head = 0; head < tail; head++) {
    const i = queue[head]!
    const n = steps[i]! + 1
    if (n > FAR) return
    for (const [sx, sy] of SIDES) {
      const nx = (i % WORLD_W) + sx
      const ny = Math.floor(i / WORLD_W) + sy
      if (!inside(nx, ny) || steps[at(nx, ny)] !== -1 || world.tiles[at(nx, ny)] !== T.EMPTY) continue
      steps[at(nx, ny)] = n
      queue[tail++] = at(nx, ny)
    }
  }
}

/** What draws a creature: a burning flare it can reach, otherwise the Bell. `steps` is -1 when there is no way there. */
export function lure(lease: Lease, c: Spot): Spot & { map: Int16Array; steps: number; flare: boolean } {
  const tile = at(Math.floor(c.x), Math.floor(c.y))
  const { x, y } = lease.dive
  if (lease.flares.length && toFlare[tile]! >= 0 && toFlare[tile]! <= FLARE_REACH) {
    const near = lease.flares.reduce((a, b) => Math.hypot(a.x - c.x, a.y - c.y) <= Math.hypot(b.x - c.x, b.y - c.y) ? a : b)
    return { x: near.x, y: near.y, map: toFlare, steps: toFlare[tile]!, flare: true }
  }
  return { x, y, map: toBell, steps: toBell[tile] ?? -1, flare: false }
}

/** The open tile next to (x, y) that lies closest to what `map` leads to, or farthest from it. Any open one where the map ends. */
export function nextTile(lease: Lease, map: Int16Array, x: number, y: number, away = false): Spot | undefined {
  const { tiles } = lease.dive.world
  let best: Spot | undefined
  let bestSteps = -1
  let open = 0
  for (const [sx, sy] of SIDES) {
    const n = at(x + sx, y + sy)
    if (!inside(x + sx, y + sy) || tiles[n] !== T.EMPTY) continue
    open++
    const steps = map[n]!
    const better = steps < 0 ? bestSteps < 0 && Math.random() * open < 1 : bestSteps < 0 || (away ? steps > bestSteps : steps < bestSteps)
    if (!better) continue
    best = { x: x + sx, y: y + sy }
    bestSteps = steps
  }
  return best
}

/** Moves `step` tiles straight towards a spot. Returns true on arrival. */
export function advance(c: Spot, x: number, y: number, step: number): boolean {
  const left = Math.hypot(x - c.x, y - c.y)
  const share = left > step ? step / left : 1
  c.x += (x - c.x) * share
  c.y += (y - c.y) * share
  return share === 1
}

/** Crawls tile by tile after the lure, or away from it, and goes straight for it from the tile next door. Never cuts a corner through rock. */
export function crawl(lease: Lease, c: Spot & { tx: number; ty: number }, step: number, away = false) {
  const goal = lure(lease, c)
  const [x, y, gx, gy] = [Math.floor(c.x), Math.floor(c.y), Math.floor(goal.x), Math.floor(goal.y)]
  if (!away && Math.abs(gx - x) + Math.abs(gy - y) < 2 && tileAt(lease.dive.world, gx, gy) === T.EMPTY) {
    advance(c, goal.x, goal.y, step)
    c.tx = Math.floor(c.x)
    c.ty = Math.floor(c.y)
    return
  }
  if (!advance(c, c.tx + 0.5, c.ty + 0.5, step)) return
  const next = nextTile(lease, goal.map, c.tx, c.ty, away)
  if (next) Object.assign(c, { tx: next.x, ty: next.y })
}

/** Whether the drill, or the Bell falling fast, is going into a creature. */
export function drilled(d: Dive, c: Spot): boolean {
  const dx = c.x - d.x
  const dy = c.y - d.y
  if (Math.abs(dx) > 0.72 || Math.hypot(dx, dy) > 0.72) return false
  const beside = (d.aim === 'right' ? dx > 0.15 : d.aim === 'left' && dx < -0.15) && Math.abs(dy) < 0.6
  return beside || ((d.aim === 'down' || d.vy > 7) && dy > 0.1)
}
