import { WORLD_W } from '../content.ts'
import { HALF_H, type Dive } from '../dive.ts'
import type { GameEvent } from '../events.ts'
import type { Lease } from '../lease.ts'
import { stat } from '../rig.ts'
import { T, tileAt } from '../world.ts'
import type { Jelly } from './kinds.ts'
import { lure, nextTile } from './tunnels.ts'

const PULL = 5
const DRAG = 2.6
const RADIUS = 0.28
/** It hangs this far above the light, just clear of a Bell that stands still. */
const HOVER = 1.75
/** Length and half the width of its threads. */
const THREADS = 1.2
const SPREAD = 0.55
/** Share of the tank the threads take, and the seconds of peace after that. */
const DRAIN = 0.1
const GRACE = 2

export const createJelly = (id: number, x: number, y: number): Jelly =>
  ({ kind: 'jelly', id, x: x + 0.5, y: y + 0.5, vx: 0, vy: 0, mode: 'asleep', t: 0 })

/** Runs one that is awake. `calm` means the Bell is docked or in a fight, and its light is not followed. */
export function stepJelly(lease: Lease, c: Jelly, dt: number, calm: boolean, out: GameEvent[]) {
  const { dive: d } = lease
  c.t -= dt
  if (c.mode === 'stun') {
    if (c.t > 0) return
    c.mode = 'drift'
  }
  float(lease, c, dt, calm)
  if (d.safe <= 0 && inThreads(d, c)) {
    d.safe = GRACE
    // A trace is left, so that running dry is still noticed and reported by the Bell itself.
    d.rig.fuel = Math.min(d.rig.fuel, Math.max(1e-3, d.rig.fuel - stat(d.rig, 'tank') * DRAIN * d.mods.fuelUse))
    out.push({ type: 'creature', kind: 'jelly', cue: 'drain', x: c.x, y: c.y })
  }
}

/** Only a Bell on its way up gets caught. */
function inThreads(d: Dive, c: Jelly) {
  const reach = d.y - HALF_H - c.y
  return d.vy < -0.5 && Math.abs(d.x - c.x) < SPREAD && reach > -0.3 && reach < THREADS
}

function float(lease: Lease, c: Jelly, dt: number, calm: boolean) {
  const { world } = lease.dive
  const light = lure(lease, c)
  if (light.steps >= 0 && (light.flare || !calm)) {
    // Each of a swarm keeps its own place above the light; farther off they come through the tunnels tile by tile.
    const above = { x: light.x + ((c.id % 3) - 1) * 0.8, y: light.y - HOVER - (c.id % 2) * 0.7 }
    const [x, y] = [Math.floor(c.x), Math.floor(c.y)]
    const next = light.steps > 2 ? nextTile(lease, light.map, x, y) : undefined
    const goal = next ? { x: next.x + 0.5, y: next.y + 0.5 } : above
    const gap = Math.max(0.5, Math.hypot(goal.x - c.x, goal.y - c.y))
    c.vx += ((goal.x - c.x) / gap) * PULL * dt
    c.vy += ((goal.y - c.y) / gap) * PULL * dt
  }
  const drag = 1 - DRAG * dt
  c.vx *= drag
  c.vy *= drag
  const open = (x: number, y: number) => tileAt(world, Math.floor(x), Math.floor(y)) === T.EMPTY
  const nx = c.x + c.vx * dt
  const ny = c.y + c.vy * dt
  if (nx > RADIUS && nx < WORLD_W - RADIUS && open(nx + Math.sign(c.vx) * RADIUS, c.y)) c.x = nx
  else c.vx = 0
  if (open(c.x, ny + Math.sign(c.vy) * RADIUS)) c.y = ny
  else c.vy = 0
}
