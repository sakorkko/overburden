import { BOTTOM } from '../content.ts'
import type { GameEvent } from '../events.ts'
import { addFuel, addHull, stat } from '../rig.ts'
import { fightIn, hasRelic, type Lease } from '../lease.ts'
import { T, at, reveal } from '../world.ts'
import { leave, stepCrab, stepHoards, tempted } from './crab.ts'
import { stepJelly } from './jelly.ts'
import type { Creature, Snapshell } from './kinds.ts'
import { stepSnapshell } from './snapshell.ts'
import { drilled, lure, mapTunnels } from './tunnels.ts'
import { stepWorm } from './worm.ts'

/** From how near the Bell wakes a worm or a crab, in tiles; a jelly sees its light from this many steps away. */
const WAKE = { worm: 5, crab: 7 } as const
const LIGHT = 10
/** How far beyond its own hole a blast wakes sleepers. */
const RUMBLE = 9
const STUN = 4
/** Rows from the Bell at which life stands still, except a thief on its way home. Farther than any sonar reaches. */
const AWAY = 24
/** What a jelly's glow shows of its cave, once the Bell is this near. */
const GLOW = 2.6
const GLOW_NEAR = 12
/** Shares of the full hull and tank that the Galley Knife gives for a kill. */
const KNIFE = { hull: 0.08, fuel: 0.04 }

export function killCreature(lease: Lease, c: Creature, out: GameEvent[]) {
  const [x, y] = [Math.floor(c.x), Math.floor(c.y)]
  lease.creatures.splice(lease.creatures.indexOf(c), 1)
  out.push({ type: 'creature', kind: c.kind, cue: 'die', x: c.x, y: c.y })
  if (c.kind === 'crab') leave(lease, x, y, c.loot)
  const { tiles } = lease.dive.world
  // Nothing else can ever open its tile.
  if (c.kind === 'snapshell' && tiles[at(x, y)] === T.SNAP) {
    tiles[at(x, y)] = T.EMPTY
    out.push({ type: 'dug', x, y, tile: T.SNAP })
  }
  if (!hasRelic(lease, 'knife')) return
  const { rig } = lease.dive
  addHull(rig, stat(rig, 'hull') * KNIFE.hull)
  addFuel(rig, stat(rig, 'tank') * KNIFE.fuel)
}

/** Runs everything alive except keepers. */
export function stepCreatures(lease: Lease, dt: number, out: GameEvent[]) {
  const { dive: d, creatures } = lease
  // Nothing follows the Bell below the last lid.
  const calm = !!lease.docked || !!fightIn(lease) || d.y > BOTTOM
  const fresh = mapTunnels(lease, dt)
  // Backwards, because the one being run may die and leave the list.
  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i]!
    if (Math.abs(c.y - d.y) > AWAY && c.mode !== 'flee') continue
    // Not `Math.hypot`: this runs for everything near, at every step, and that is many times slower.
    const gap = Math.sqrt((c.x - d.x) ** 2 + (c.y - d.y) ** 2)
    const ringing = d.pings.length > 0 && d.pings.some(p => Math.hypot(c.x - p.x, c.y - p.y) < Math.min(p.r, p.max))
    if (c.kind === 'jelly' && fresh && gap < GLOW_NEAR) reveal(d.world, c.x, c.y, GLOW)
    if (ringing && hasRelic(lease, 'fork')) stun(c, out)
    if (c.kind === 'snapshell') {
      stepSnapshell(lease, c, dt, out)
      continue
    }
    if (c.mode === 'asleep') {
      c.t = Math.max(0, c.t - dt)
      if (ringing || (fresh && disturbed(lease, c, gap))) wake(lease, c, out)
    }
    // One that has just stolen something started on top of the Bell and gets a moment to slip away.
    if (drilled(d, c) && !(c.kind === 'crab' && c.mode === 'flee' && c.t > 0)) killCreature(lease, c, out)
    else if (c.mode === 'asleep') continue
    else if (c.kind === 'worm') stepWorm(lease, c, dt, calm, out)
    else if (c.kind === 'crab') stepCrab(lease, c, dt, calm, out)
    else stepJelly(lease, c, dt, calm, out)
  }
  stepHoards(lease, dt, out)
}

/** Whether the Bell, or a flare, wakes a sleeper by being near. */
function disturbed(lease: Lease, c: Exclude<Creature, Snapshell>, gap: number) {
  const far = lease.print.includes('restless') ? 2 : 1
  if (c.kind === 'worm') return gap < WAKE.worm * far && !hasRelic(lease, 'rag')
  const { steps, flare } = lure(lease, c)
  if (flare) return true
  return steps >= 0 && (c.kind === 'jelly' ? steps <= LIGHT * far : gap < WAKE.crab * far && !hasRelic(lease, 'rag'))
}

/** A crab gets up only for ore it can get at and take home. */
function wake(lease: Lease, c: Exclude<Creature, Snapshell>, out: GameEvent[]) {
  if (c.kind === 'worm') c.mode = 'hunt'
  else if (c.kind === 'jelly') c.mode = 'drift'
  else if (c.t <= 0 && tempted(lease, c)) c.mode = 'stalk'
  else return
  out.push({ type: 'creature', kind: c.kind, cue: 'wake', x: c.x, y: c.y })
}

/** The Drowned Fork: everything holds still, and a snapshell hangs open. */
function stun(c: Creature, out: GameEvent[]) {
  if (c.mode === 'stun' || c.mode === 'open') return
  Object.assign(c, { mode: c.kind === 'snapshell' ? 'open' : 'stun', t: STUN })
  out.push({ type: 'creature', kind: c.kind, cue: 'stunned', x: c.x, y: c.y })
}

export const shellAt = (lease: Lease, x: number, y: number) =>
  lease.creatures.find((c): c is Snapshell => c.kind === 'snapshell' && Math.floor(c.x) === x && Math.floor(c.y) === y)

/** Whether the snapshell in this tile stands open: the only time a drill goes into it. */
export const snapshellOpen = (lease: Lease, x: number, y: number) => shellAt(lease, x, y)?.mode === 'open'

/** Creatures caught in a blast die; the others nearby wake. */
export function blastCreatures(lease: Lease, x: number, y: number, radius: number, out: GameEvent[]) {
  for (const c of [...lease.creatures]) {
    const gap = Math.hypot(c.x - x, c.y - y)
    if (gap < radius + 0.6) killCreature(lease, c, out)
    else if (gap < radius + RUMBLE && c.kind !== 'snapshell' && c.mode === 'asleep') wake(lease, c, out)
  }
}
