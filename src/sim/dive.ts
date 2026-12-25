import type { Controls } from '../controls.ts'
import { DOCK_X, FUEL, PRESSURE_RATING, WORLD_W, placeAt } from './content.ts'
import type { GameEvent, HurtCause } from './events.ts'
import { can, createRig, holdCount, sightOf, stat, type Rig } from './rig.ts'
import { T, at, drillable, enterRoom, eternal, inside, reveal, solid, tileAt, type World } from './world.ts'

/** Every number that shapes how the Bell handles. The jets multiply `thrust`, `maxRise` and `runAccel`: the first ones barely lift a full hold. */
export const FEEL = {
  gravity: 17,
  thrust: 33,
  maxRise: 8,
  maxFall: 15,
  runAccel: 17.5,
  maxRun: 6.5,
  /** Sideways acceleration in the air, as a share of `runAccel`. */
  airControl: 0.7,
  /** How quickly sideways speed dies when no key is held, per second. */
  groundGrip: 9,
  airGrip: 1.2,
  /** Seconds to break one tile of hardness 1 with a level-0 drill. */
  drillTime: 0.45,
  /** Landing faster than this (tiles/s) dents the hull. */
  safeFall: 13,
  /** Share of thrust lost with a full hold. This is what makes the trip home tense. */
  loadDrag: 0.15,
}

/** Collision box, in tiles. Smaller than a tile so one-wide shafts are comfortable. */
export const RIG_W = 0.76
const RIG_H = 0.8
export const HALF_W = RIG_W / 2
export const HALF_H = RIG_H / 2

export type Side = 'left' | 'right' | 'down'
type Push = Exclude<Side, 'down'> | 'up'

export interface Dive {
  rig: Rig
  world: World
  /** Centre of the Bell, and the same one step ago for interpolation. */
  x: number
  y: number
  px: number
  py: number
  vx: number
  vy: number
  /** Last sideways direction, -1 or 1. */
  facing: number
  /** Which way the drill points: the way the player steers. Touching a creature on that side hurts the creature. Never up. */
  aim: Side | undefined
  grounded: boolean
  thrusting: boolean
  /** `jets`: there is no floor to brace against, so the jets burn all through the bite. */
  drill: { tx: number; ty: number; fromX: number; fromY: number; toX: number; toY: number; t: number; dir: Side | 'up'; jets: boolean } | null
  /** Pressing against rock without a floor, and for how long: see `leaning`. */
  push: { dir: Push; t: number } | null
  /** Outside pull in tiles/s². Whatever breathes adds to it, `stepDive` uses it up. */
  windX: number
  windY: number
  /** Expanding sonar rings. */
  pings: { x: number; y: number; r: number; max: number }[]
  pingCooldown: number
  /** Seconds an empty Bell has lain still. */
  still: number
  /** Seconds in which no creature or keeper can hurt it again. */
  safe: number
  /** Multiplies all damage taken: the terms of the lease and its number. */
  harm: number
  /** Things a relic or the lease changes, applied by `step`. */
  mods: { drillTime: number; safeFall: number; loadDrag: number; perTile: number; ratingShift: number; freeThrust: number; fuelUse: number }
}

const PING_SPEED = 16
const PRESSURE_DAMAGE = 1.6
/** Seconds an empty Bell may lie still before the tow is called. */
export const EMPTY_GRACE = 2

export const createDive = (world: World, level: number): Dive => ({
  rig: createRig(level), world,
  x: DOCK_X, y: -HALF_H, px: DOCK_X, py: -HALF_H, vx: 0, vy: 0, facing: 1, aim: undefined,
  grounded: true, thrusting: false, drill: null, push: null, windX: 0, windY: 0, pings: [], pingCooldown: 0, still: 0, safe: 0, harm: 1,
  mods: { drillTime: 1, safeFall: FEEL.safeFall, loadDrag: FEEL.loadDrag, perTile: 1, ratingShift: 0, freeThrust: 0, fuelUse: 1 },
})

/** Puts the Bell at rest on a floor. */
export function placeBell(d: Dive, x: number, floor: number) {
  const y = floor - HALF_H
  Object.assign(d, { x, y, px: x, py: y, vx: 0, vy: 0, drill: null, grounded: true, thrusting: false, pings: [], still: 0 })
}

export function hurt(d: Dive, amount: number, cause: HurtCause, out: GameEvent[]) {
  const taken = amount * d.harm
  d.rig.hull -= taken
  out.push({ type: 'hurt', amount: taken, cause })
}

/** What the jets give in tiles/s²: sideways on the ground, and upwards on top of gravity, less for a full hold. What pulls at the Bell is measured against these. */
export const drive = ({ rig }: Dive) => FEEL.runAccel * stat(rig, 'jets')
export const lift = ({ rig, mods }: Dive) => FEEL.thrust * stat(rig, 'jets') * (1 - mods.loadDrag * holdCount(rig.hold) / stat(rig, 'hold')) - FEEL.gravity

/** Throws the Bell, first backing it out of a half-drilled tile so it never ends up inside rock. */
export function knock(d: Dive, vx: number, vy: number) {
  if (d.drill) {
    d.x = d.drill.fromX
    d.y = d.drill.fromY
    d.drill = null
  }
  d.vx = vx
  d.vy = vy
  d.grounded = false
}

/**
 * Clears a round hole, slabs included; plates and caskets survive in it, because a find is never lost.
 * What it did to the Bell and to creatures is up to whoever hears the event.
 */
export function blast(d: Dive, cx: number, cy: number, radius: number, out: GameEvent[]) {
  out.push({ type: 'blast', x: cx + 0.5, y: cy + 0.5, radius })
  const r = Math.ceil(radius)
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (!inside(x, y) || Math.hypot(x - cx, y - cy) > radius) continue
      const tile = d.world.tiles[at(x, y)]!
      if (tile === T.EMPTY || tile === T.PLATE || tile === T.CASKET || eternal(tile)) continue
      d.world.tiles[at(x, y)] = T.EMPTY
      out.push({ type: 'dug', x, y, tile })
    }
  }
}

const boxHits = (d: Dive, x: number, y: number) => {
  const hit = (cx: number, cy: number) => solid(tileAt(d.world, Math.floor(cx), Math.floor(cy)))
  return hit(x - HALF_W, y - HALF_H) || hit(x + HALF_W, y - HALF_H) || hit(x - HALF_W, y + HALF_H) || hit(x + HALF_W, y + HALF_H)
}

/** A prop catches the Bell only from above: its top edge has to be crossed by this very move. */
function propTop(d: Dive, delta: number): number | undefined {
  const feet = d.y + HALF_H
  const row = Math.floor(feet + delta)
  if (delta <= 0 || row < feet - 1e-3) return undefined
  const under = (x: number) => tileAt(d.world, Math.floor(x), row) === T.PROP
  return under(d.x - HALF_W) || under(d.x + HALF_W) ? row : undefined
}

/** Seconds the drill needs for the tile at this depth. */
export const drillSeconds = (d: Dive, depth: number) =>
  (FEEL.drillTime * d.mods.drillTime * placeAt(depth).hardness) / stat(d.rig, 'drill')

/** Seconds of steady pushing before the drill bites without a floor. Up takes longer, for whoever only meant to stop at the roof. */
const LEAN = { left: 0.09, right: 0.09, up: 0.22 }
/** Rising or falling faster than this, the Bell is passing a wall, not hanging beside it. */
const HANG = 4

/** Whether the push has lasted long enough to be meant. It keeps counting over the tiles that follow, until the key is let go. */
function leaning(d: Dive, dir: Push, dt: number) {
  if (d.push?.dir !== dir) d.push = { dir, t: 0 }
  d.push.t += dt
  return d.push.t >= LEAN[dir]
}

/** What the jets burn per second here, after what they get for free from the Idle Turbine. */
function jetBurn(d: Dive, dt: number) {
  const cost = FUEL.thrustPerSecond * placeAt(d.y).air
  const free = Math.min(d.mods.freeThrust, cost * dt)
  d.mods.freeThrust -= free
  return cost - free / dt
}

/** `open` decides about tiles that are only sometimes drillable, which is what snapshells are. */
function startDrill(d: Dive, tx: number, ty: number, dir: Side | 'up', out: GameEvent[], open: (x: number, y: number) => boolean) {
  const tile = tileAt(d.world, tx, ty)
  if (tile === T.EMPTY) return
  // Loose dust comes down by itself, and a creature is never drilled from below.
  if (dir === 'up' && (tile === T.DUST || tile === T.SNAP)) return
  if (!drillable(tile) || (tile === T.SNAP && !open(tx, ty))) {
    if (tile !== T.SNAP) out.push({ type: 'denied', reason: tile === T.SLAB ? 'slab' : tile === T.IRON ? 'iron' : 'stone' })
    return
  }
  // A hop over a floor still counts as standing on it.
  const footing = d.grounded || (dir !== 'up' && tileAt(d.world, Math.floor(d.x), Math.floor(d.y) + 1) !== T.EMPTY)
  // Up ends against the next roof, everything else on the floor.
  d.drill = { tx, ty, dir, t: 0, fromX: d.x, fromY: d.y, toX: tx + 0.5, toY: dir === 'up' ? ty + HALF_H + 1e-4 : ty + 1 - HALF_H, jets: !footing }
  d.vx = d.vy = 0
}

/** Moves one axis and stops flush against rock. Returns true when blocked. */
function slide(d: Dive, axis: 'x' | 'y', delta: number): boolean {
  if (axis === 'y') {
    const top = propTop(d, delta)
    if (top !== undefined) {
      d.y = top - HALF_H - 1e-4
      return true
    }
  }
  const next = d[axis] + delta
  if (!boxHits(d, axis === 'x' ? next : d.x, axis === 'y' ? next : d.y)) {
    d[axis] = next
    return false
  }
  const half = axis === 'x' ? HALF_W : HALF_H
  const edge = delta > 0 ? Math.floor(next + half) - half - 1e-4 : Math.floor(next - half) + 1 + half + 1e-4
  // Only snap towards the wall just hit; a stale overlap must never teleport the Bell.
  if (Math.abs(edge - d[axis]) <= Math.abs(delta) + 1e-3) d[axis] = edge
  return true
}

/** Holds the Bell on a moving back whose top is at `top`, as far as the rock overhead lets it. */
export function ride(d: Dive, top: number) {
  slide(d, 'y', top - HALF_H + 0.02 - d.y)
  d.vx = d.vy = 0
}

/**
 * Flies, drives and drills for `dt` seconds. Broken tiles are handed to `broke` before they are reported,
 * because what a tile does (ore, gas, a casket) belongs to the lease, not to the physics. `tricks` allows drilling without a floor.
 */
export function stepDive(d: Dive, controls: Controls, dt: number, docked: boolean, out: GameEvent[], hooks: { tricks: boolean; open(x: number, y: number): boolean; broke(x: number, y: number): void }) {
  const { rig } = d
  d.px = d.x
  d.py = d.y
  d.thrusting = false
  d.safe = Math.max(0, d.safe - dt)
  const side = (controls.right ? 1 : 0) - (controls.left ? 1 : 0)
  if (side) d.facing = side
  d.aim = d.drill ? (d.drill.dir === 'up' ? undefined : d.drill.dir) : (controls.down ? 'down' : side > 0 ? 'right' : side < 0 ? 'left' : undefined)
  let burn = docked ? 0 : FUEL.idlePerSecond
  // An empty Bell falls and rolls, but neither flies nor drills. Nor does anyone drill what a blast, the Keel or a crab has just taken away.
  if (d.drill && (rig.fuel <= 0 || tileAt(d.world, d.drill.tx, d.drill.ty) === T.EMPTY)) {
    d.x = d.drill.fromX
    d.y = d.drill.fromY
    d.drill = null
  }

  if (d.drill) {
    const k = d.drill
    const prop = tileAt(d.world, k.tx, k.ty) === T.PROP
    const seconds = prop ? 0.15 : drillSeconds(d, k.ty)
    if (!prop) burn += (FUEL.perTile * d.mods.perTile) / seconds
    if (k.jets) {
      burn += jetBurn(d, dt)
      d.thrusting = true
    }
    k.t = Math.min(1, k.t + dt / seconds)
    // Line up with the tile early, then push in with the bite of the drill.
    const align = Math.min(1, k.t * 3)
    const upright = k.dir === 'down' || k.dir === 'up'
    d.x = k.fromX + (k.toX - k.fromX) * (upright ? align : k.t)
    d.y = k.fromY + (k.toY - k.fromY) * (upright ? k.t : align)
    d.vy = k.dir === 'up' ? -1 / seconds : 0
    d.grounded = !k.jets
    if (k.t >= 1) {
      d.drill = null
      hooks.broke(k.tx, k.ty)
    }
  } else {
    const pushed = side > 0 ? 'right' : side < 0 ? 'left' : controls.up ? 'up' : undefined
    if (d.push && (d.push.dir !== pushed || (side && Math.abs(d.vy) > HANG))) d.push = null
    const accel = drive(d) * (d.grounded ? 1 : FEEL.airControl)
    if (side) d.vx += side * accel * dt
    else d.vx -= d.vx * Math.min(1, (d.grounded ? FEEL.groundGrip : FEEL.airGrip) * dt)
    // Sideways a throw is cut to driving speed too.
    d.vx = Math.max(-FEEL.maxRun, Math.min(FEEL.maxRun, d.vx)) + d.windX * dt

    d.vy += (FEEL.gravity + d.windY) * dt
    if (controls.up && rig.fuel > 0) {
      // The jets push up to their top speed. A throw can be faster.
      const top = Math.min(0, d.windY * 0.3) - FEEL.maxRise * stat(rig, 'jets')
      d.vy = Math.max(Math.min(d.vy, top), d.vy - (lift(d) + FEEL.gravity) * dt)
      d.thrusting = true
      burn += jetBurn(d, dt)
    }
    d.vy = Math.min(FEEL.maxFall, d.vy)

    const wasGrounded = d.grounded
    const fall = d.vy
    const cx = Math.floor(d.x)
    const cy = Math.floor(d.y)
    const canDrill = rig.fuel > 0
    // Corner assist: when a lip blocks the Bell but the tile straight ahead is open, ease it into line.
    const ease = 5 * dt
    if (slide(d, 'x', d.vx * dt)) {
      const wall = cx + Math.sign(d.vx)
      if (!solid(tileAt(d.world, wall, cy)) && !d.grounded) d.y += Math.max(-ease, Math.min(ease, cy + 0.5 - d.y))
      else if (side && canDrill) {
        const dir = side > 0 ? 'right' : 'left'
        const hanging = hooks.tricks && can(rig, 'sideways') && Math.abs(d.vy) < HANG
        // Only time with the jets off counts: whoever climbs along a wall never bites it.
        if (d.grounded || (hanging && leaning(d, dir, controls.up ? 0 : dt))) startDrill(d, wall, cy, dir, out, hooks.open)
      }
      d.vx = 0
    }
    if (!d.drill) {
      if (slide(d, 'y', d.vy * dt)) {
        d.grounded = d.vy > 0
        const ahead = tileAt(d.world, cx, cy + Math.sign(d.vy))
        const wantsThrough = d.vy < 0 || controls.down
        if (ahead === T.EMPTY && wantsThrough) d.x += Math.max(-ease, Math.min(ease, cx + 0.5 - d.x))
        d.vy = 0
        if (d.grounded && !wasGrounded) {
          out.push({ type: 'landed', speed: fall })
          if (fall > d.mods.safeFall) hurt(d, (fall - d.mods.safeFall) * 4, 'fall', out)
        }
        if (ahead !== T.EMPTY && !d.grounded && controls.up && !side && canDrill && hooks.tricks && can(rig, 'up') && leaning(d, 'up', dt)) startDrill(d, cx, cy - 1, 'up', out, hooks.open)
        if (d.grounded && controls.down && canDrill) startDrill(d, cx, Math.floor(d.y + HALF_H + 0.1), 'down', out, hooks.open)
      } else d.grounded = false
    }
    d.x = Math.max(HALF_W, Math.min(WORLD_W - HALF_W, d.x))
    d.y = Math.max(-14, d.y)
  }

  d.windX = d.windY = 0
  rig.fuel = Math.max(0, rig.fuel - burn * d.mods.fuelUse * dt)
  d.still = rig.fuel > 0 || !d.grounded || Math.abs(d.vx) > 0.3 ? 0 : d.still + dt
  if (d.y > PRESSURE_RATING[rig.levels.hull]! + d.mods.ratingShift) hurt(d, PRESSURE_DAMAGE * dt, 'pressure', out)
}

/** Sends out a sweep if a sonar is fitted. `radius` 0 means there is none. */
export function ping(d: Dive, radius: number, out: GameEvent[]) {
  if (!radius) return out.push({ type: 'denied', reason: 'no sonar' })
  if (d.pingCooldown > 0) return out.push({ type: 'denied', reason: 'cooldown' })
  d.pingCooldown = 2.5
  d.rig.fuel = Math.max(0, d.rig.fuel - FUEL.perPing * d.mods.fuelUse)
  d.pings.push({ x: d.x, y: d.y, r: 0, max: radius })
  out.push({ type: 'ping', x: d.x, y: d.y, radius })
}

/** Marks tiles as seen: by the lamp, by any sonar ring passing over them, and every room as a whole when the Bell gets to it. */
export function look(d: Dive, dt: number) {
  d.pingCooldown = Math.max(0, d.pingCooldown - dt)
  const { lamp } = sightOf(d.rig)
  if (lamp === Infinity) d.world.seen.fill(1)
  else {
    reveal(d.world, d.x, d.y, lamp)
    enterRoom(d.world, d.x, d.y)
  }
  for (const p of d.pings) {
    p.r += PING_SPEED * dt
    reveal(d.world, p.x, p.y, Math.min(p.r, p.max))
  }
  d.pings = d.pings.filter(p => p.r < p.max)
}

/** Live lamp light on a tile, 0..1, fading over the last tile of the radius. Fog memory is `world.seen`. */
export function lampLight(d: Dive, x: number, y: number): number {
  const { lamp } = sightOf(d.rig)
  if (lamp === Infinity) return 1
  return Math.max(0, Math.min(1, lamp + 0.5 - Math.hypot(x + 0.5 - d.x, y + 0.5 - d.y)))
}
