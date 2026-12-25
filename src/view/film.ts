import { BOTTOM, DOCK_X, WORLD_H, WORLD_W } from '../sim/content.ts'
import { HALF_H } from '../sim/dive.ts'
import { climbTime, waterRow } from '../sim/finale.ts'
import type { Keeper } from '../sim/keepers/index.ts'
import { WHEEL, type Chamber, type Finale, type Lease } from '../sim/lease.ts'
import { at, solid } from '../sim/world.ts'
import type { Plain } from './scenery.ts'

/**
 * The script of the endings: where the camera, the sea, the Bells and the keepers are at every second of the climb, worked out
 * from the lease alone. Nothing is drawn here; `ending.ts`, `docks.ts`, `slots.ts` and the view ask.
 */

/** 0 before `from`, 1 after `to`, eased in between. */
export const ease = (t: number, from: number, to: number) => { const k = Math.min(1, Math.max(0, (t - from) / (to - from))); return k * k * (3 - 2 * k) }

/** Rows the camera stands at below, at the wheel, and above, over the dock. */
export const BELOW = WHEEL.floor - 3.8
const ABOVE = -2.9
/** When it gets to the plain, and by when everything has happened there. */
const ARRIVED = 36.5
const END = 46

interface Cell { x: number; y: number }
interface Reel {
  /** The way up through the player's own tunnels, cell by cell from the wheel. */
  way: readonly Cell[]
  /** Column of the camera, by row. */
  column: Float32Array
  /** Seconds from the wheel at which a slow climb passes a row. */
  when: Float32Array
}
const reels = new WeakMap<Finale, Reel>()

/** The shortest way that is open. Where loose dust has come down it goes straight through, which costs it `DUG` steps a tile. */
function wayUp({ dive: { world: { tiles } } }: Lease): Cell[] {
  const DUG = 30
  const start = at(WHEEL.x, WHEEL.floor - 1)
  const from = new Int32Array(tiles.length)
  const cost = new Float32Array(tiles.length).fill(Infinity)
  cost[start] = 0
  // Tiles by how far off they are; the array grows while it is walked.
  const waves: number[][] = [[start]]
  for (let far = 0; far < waves.length; far++) for (const i of waves[far] ?? []) {
    if (cost[i] !== far) continue
    if (i < WORLD_W) {
      const way = [i]
      while (way.at(-1) !== start) way.push(from[way.at(-1)!]!)
      return way.reverse().map(i => ({ x: i % WORLD_W, y: Math.floor(i / WORLD_W) }))
    }
    const x = i % WORLD_W
    for (const next of [i - WORLD_W, x ? i - 1 : i, x < WORLD_W - 1 ? i + 1 : i, i + WORLD_W]) {
      if (next >= tiles.length) continue
      const there = far + (solid(tiles[next]!) ? DUG : 1)
      if (there >= cost[next]!) continue
      cost[next] = there
      from[next] = i
      ;(waves[there] ??= []).push(next)
    }
  }
  return []
}

function reelOf(lease: Lease): Reel {
  const known = reels.get(lease.finale)
  if (known) return known
  const way = wayUp(lease)
  const column = new Float32Array(WORLD_H)
  const slow = new Float32Array(WORLD_H).fill(1)
  const cells = new Float32Array(WORLD_H)
  const sums = new Float32Array(WORLD_H)
  for (const { x, y } of way) { cells[y]!++; sums[y]! += x + 0.5 }
  for (let y = WORLD_H - 1; y >= 0; y--) column[y] = cells[y] ? sums[y]! / cells[y]! : WHEEL.x
  for (const { left, right, top, floor } of lease.chambers) for (let y = top - 1; y <= floor; y++) {
    column[y] = (left + right) / 2
    slow[y] = 4
  }
  for (let y = 0; y < 5; y++) column[y] = DOCK_X + 0.8
  const smooth = (line: Float32Array, reach: number) => {
    const from = line.slice()
    for (let y = 0; y < WORLD_H; y++) {
      let sum = 0
      for (let k = -reach; k <= reach; k++) sum += from[Math.max(0, Math.min(WORLD_H - 1, y + k))]!
      line[y] = sum / (2 * reach + 1)
    }
  }
  for (let i = 0; i < 3; i++) smooth(column, 4)
  smooth(slow, 5)
  const when = new Float32Array(WORLD_H)
  let sum = 0
  for (let y = Math.floor(BELOW); y >= 0; y--) when[y] = sum += slow[y]!
  for (let y = 0; y < WORLD_H; y++) when[y]! /= sum
  const reel = { way, column, when }
  reels.set(lease.finale, reel)
  return reel
}

const SET_OFF = { ring: 1.6, shut: 3.4, open: 0 }
/** Seconds of the film: past the climb it stands still at its end. */
const filmTime = ({ finale }: Lease) => finale.stage === 'climb' ? climbTime(finale) : finale.stage === 'done' ? END : undefined

/** Second at which the slow climb of RING and SHUT comes past a row. */
function passes(lease: Lease, row: number) {
  const { when } = reelOf(lease)
  const start = SET_OFF[lease.finale.ending!]
  return start + when[Math.max(0, Math.min(WORLD_H - 1, Math.floor(row)))]! * (ARRIVED - start)
}

function climb(lease: Lease, t: number) {
  const { when } = reelOf(lease)
  const start = SET_OFF[lease.finale.ending!]
  const k = Math.max(0, Math.min(1, (t - start) / (ARRIVED - start)))
  let [low, high] = [0, Math.floor(BELOW)]
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (when[middle]! > k) low = middle
    else high = middle
  }
  const span = when[low]! - when[high]!
  const row = k <= 0 ? BELOW : high - (span > 0 ? (k - when[high]!) / span : 0)
  // It leaves softly, and comes up over the edge of the ground as softly.
  return row + (BELOW - row) * (1 - ease(t, start, start + 1.4)) + (ABOVE - 0.5) * ease(t, ARRIVED - 1.6, ARRIVED + 1.2)
}

/** Row the sea stands at as it is drawn: a note lifts it slowly, not at once. */
export function seaRow(lease: Lease) {
  const { stage, notes, t } = lease.finale
  const row = waterRow(lease)
  if (row === undefined || stage !== 'ringing') return row
  return notes ? row + 6 * (1 - ease(t, 0, 1.3)) : undefined
}

/** Column at which something carried by the sea comes past a row: it is swept along every drift on the way. */
function channel(way: readonly Cell[], row: number) {
  const first = way.findIndex(c => c.y <= Math.floor(row))
  const next = way.findIndex(c => c.y < Math.floor(row))
  if (first < 0 || next < 0) return DOCK_X
  const s = first + (next - first) * (1 - (row - Math.floor(row)))
  const [a, b] = [way[Math.floor(s)]!, way[Math.min(way.length - 1, Math.floor(s) + 1)]!]
  return a.x + 0.5 + (b.x - a.x) * (s - Math.floor(s))
}

/** What the camera does while the sea is rung up or let go, undefined at any other time. `bell` is where the player's Bell is, if not at the wheel. */
export function shoot(lease: Lease): { row: number; x: number; t: number; bell: { x: number; y: number } | undefined } | undefined {
  const { stage, ending, notes, t: since } = lease.finale
  if (stage === 'ringing') return { row: BELOW - (2 + notes * 0.35) * (notes ? ease(since, 0.1, 1) * (1 - ease(since, 1.2, 2.6)) : 0), x: WHEEL.x, t: 0, bell: undefined }
  const t = filmTime(lease)
  if (t === undefined || !ending) return undefined
  const sea = seaRow(lease) ?? 0
  const { column } = reelOf(lease)
  const columnAt = (row: number) => { const y = Math.max(0, Math.min(WORLD_H - 2, row)); const low = Math.floor(y); return column[low]! + (column[low + 1]! - column[low]!) * (y - low) }
  if (ending === 'open') {
    // A little ahead of it, and never by much.
    const row = Math.max(ABOVE - 0.4 * ease(t, 36, 38), Math.min(BELOW, sea - 1.6 - 2.6 * ease(t, 0.6, 5) - Math.sin(t * 0.83) * 1.1))
    const landed = ease(t, 36.6, 38)
    const crest = Math.max(-1.2, sea - 0.5)
    const bob = Math.sin(t * 3.1) * 0.18 * (1 - landed)
    const x = channel(reelOf(lease).way, crest)
    return { row, x: columnAt(row), t, bell: t < 0.6 ? undefined : { x: x + (DOCK_X - 1.2 - x) * landed, y: crest + bob + (-HALF_H + deckLift(lease) - crest) * landed } }
  }
  const slow = climb(lease, t)
  // Rung up, the sea is far ahead at first. Where the camera catches up it stays with the light on the water.
  const [a, b] = [slow, sea + 1.4]
  const row = ending === 'ring' && t < ARRIVED - 1 ? Math.max(a, b) + Math.max(0, 3 - Math.abs(a - b)) ** 2 / 12 : slow
  return { row, x: columnAt(row), t, bell: ending === 'ring' && t > ARRIVED - 5 ? { x: DOCK_X - 1.2, y: -HALF_H } : undefined }
}

/** The cells of the way up, for whatever swims there, and the one nearest a row. */
export function swimway(lease: Lease, row: number) {
  const { way } = reelOf(lease)
  let near = way.length - 1
  for (let i = 0; i < way.length; i++) if (way[i]!.y <= row) { near = i; break }
  return { way, near }
}

/** Rows the floating things at the dock stand above the ground, negative. */
export const deckLift = (lease: Lease) => { const t = filmTime(lease); return lease.finale.ending === 'open' && t !== undefined ? -0.95 * ease(t, 36.3, 37.4) * (1 - ease(t, 42, 43.6)) : 0 }

/** Row of the open water on the plain, while there is any. */
export function flood(lease: Lease) {
  const t = filmTime(lease)
  if (lease.finale.ending !== 'open' || t === undefined || t < 35.5) return undefined
  return t > 44 ? undefined : -1.05 * ease(t, 36, 37.2) + 3.6 * ease(t, 41.9, 44)
}

/** What the surface looks like: during an ending, and on the lease after it. */
export function plainOf(lease: Lease): Plain & { autumn: number; weld: boolean } {
  const t = filmTime(lease)
  const plain = { salt: 0, wells: 0, tide: 0, quiet: false, hour: undefined, autumn: 0, weld: false }
  if (t === undefined) return { ...plain, salt: lease.after === 'open' ? 1 : 0, wells: lease.after === 'ring' ? 1 : 0, quiet: lease.after === 'shut' }
  const { ending } = lease.finale
  if (ending === 'ring') return { ...plain, wells: ease(t, 37, 41.5), hour: ['night', 'dawn', 0.86 * ease(t, 35.5, 44)], weld: true }
  if (ending === 'shut') return { ...plain, quiet: true, hour: ['night', 'night', 0] }
  return {
    ...plain, tide: ease(t, 36, 38.4) * (1 - ease(t, 41.6, 44)), salt: ease(t, 41.8, 44), autumn: ease(t, 43.4, 44.6),
    hour: t < 41 ? ['morning', 'noon', ease(t, 34, 37.6)] : ['noon', 'autumn', ease(t, 41, 43.6)],
  }
}

/** 0 to 1: how far the lamps of a chamber's pump have gone out again. */
export function lampsOut(lease: Lease, c: Chamber) {
  const t = filmTime(lease)
  if (t === undefined) return 0
  if (lease.finale.ending === 'shut') return ease(t, passes(lease, c.floor - 4) + 0.9, passes(lease, c.floor - 4) + 2.6)
  return lease.finale.ending === 'open' ? ease((seaRow(lease) ?? 0) - c.floor, -3, -7) : 0
}
/** 0 to 1: how far the hatch in a lid has slid shut under its keeper again. */
export function hatchShut(lease: Lease, c: Chamber) {
  const t = filmTime(lease)
  return t !== undefined && lease.finale.ending === 'shut' && c.floor < BOTTOM ? ease(t, passes(lease, c.floor - 4) + 0.2, passes(lease, c.floor - 4) + 1.3) : 0
}

/** The understudy takes the part: a keeper as the film wants it, in place of the one asleep. */
function pose(lease: Lease, c: Chamber, k: Keeper, t: number) {
  const { ending } = lease.finale
  const sea = seaRow(lease) ?? 999
  const middle = (c.left + c.right) / 2
  if (k.kind === 'bell') {
    const own = shoot(lease)?.bell
    const beside = ending === 'open' && own ? { x: own.x + (t > 36.4 ? 2.4 * ease(t, 36.6, 38) : 0) + 0.9 * (1 - ease(t, 36.6, 38)), y: own.y + HALF_H - 0.25 * Math.sin(t * 2.3) * (1 - ease(t, 36.6, 38)) } : ending === 'ring' && own ? { x: DOCK_X + 1.2, y: 0 } : { x: WHEEL.x + 4.4, y: WHEEL.floor }
    Object.assign(k, { ...beside, vx: 0, vy: 0, mode: 'sleep', lamp: 'white', open: 0, charge: undefined, dirX: ending === 'ring' && own ? -1 : own ? 1 : -1, dirY: 0 })
    return
  }
  if (ending === 'shut') {
    // The oldest stays asleep. Its place has been taken.
    if (k.kind === 'cork') return
    const seat = c.hatch + 1.5
    const since = t - (passes(lease, c.floor - 4) - 1.7)
    const went = ease(since, 0.5, 2.6)
    const from = k.x
    const up = since > 0 && since < 3
    const pace = up && went > 0.01 && went < 0.99 ? 1 : 0
    const awake = { awake: up, x: from + (seat - from) * went }
    if (k.kind === 'doorstop') Object.assign(k, awake, { mode: 'patrol', t: 1, vx: pace * 2.6 * Math.sign(seat - from || 1), dir: seat < from ? -1 : 1 })
    // It hops: every clap of the shell carries it a little way.
    if (k.kind === 'hinge') Object.assign(k, awake, { y: c.floor - pace * Math.abs(Math.sin(since * 5)) * 0.45, gape: pace * (0.25 + 0.25 * Math.sin(since * 10)), lookX: seat, lookY: c.floor - 1 })
    if (k.kind === 'stowaway') { const y = k.y; Object.assign(k, awake, { y, mode: 'crawl', t: 1, vx: pace * 2.6, angle: seat < from ? Math.PI : 0, lookX: seat, lookY: y }); trail(k) }
    if (k.kind === 'siphon') {
      Object.assign(k, { awake: up, lookX: seat, lookY: c.floor })
      // It cannot come down, so it reaches.
      k.trunks.forEach((trunk, i) => Object.assign(trunk, { mode: 'hang', x: trunk.root + (seat + (i - 1) * 0.9 - trunk.root) * went, y: k.y + 1.6 + (c.floor - 2.2 - k.y - 1.6) * went }))
    }
    return
  }
  if (ending !== 'ring' || sea > c.floor - 0.4) return
  // Wet to the ankles, it wakes. Then it remembers.
  const deep = Math.min(1, (c.floor - sea) / 5)
  const s = t + c.index * 1.9
  const lift = deep * (1.5 + 0.35 * Math.sin(s * 1.1))
  const drift = Math.sin(s * 0.42) * 2.2 * deep
  const x = Math.max(c.left + 2.6, Math.min(c.right - 2.6, k.x + drift))
  const way = Math.cos(s * 0.42) < 0 ? -1 : 1
  Object.assign(k, { awake: true, x })
  if (k.kind === 'doorstop') Object.assign(k, { y: c.floor - lift, mode: 'patrol', t: 1, vx: way * 1.8, dir: way })
  if (k.kind === 'hinge') Object.assign(k, { y: c.floor - lift - Math.abs(Math.sin(s * 1.6)) * 0.5, gape: 0.3 + 0.3 * Math.sin(s * 3.2), lookX: middle, lookY: sea })
  if (k.kind === 'stowaway') { Object.assign(k, { y: c.floor - 0.9 - lift, mode: 'crawl', t: 1, vx: way, angle: (way < 0 ? Math.PI : 0) + Math.sin(s * 0.9) * 0.3 * way, lookX: x + way * 3, lookY: sea }); trail(k) }
  if (k.kind === 'siphon') {
    Object.assign(k, { x: k.x, lookX: middle + Math.sin(s * 0.7) * 4, lookY: c.floor - 3 })
    k.trunks.forEach((trunk, i) => Object.assign(trunk, { mode: 'hang', x: trunk.root + Math.sin(s * 0.9 + i * 0.8) * 1.6, y: k.y + 3.2 + Math.cos(s * 0.7 + i) * 0.7 }))
  }
  if (k.kind === 'cork') Object.assign(k, { y: c.floor - lift * 0.9, mode: 'look', t: 1, face: way, open: 0, lookX: x + way * 4, lookY: sea })
}
const TAIL = 0.95
const trail = (k: Extract<Keeper, { kind: 'stowaway' }>) => Object.assign(k, { tailX: k.x - Math.cos(k.angle) * TAIL, tailY: k.y - Math.sin(k.angle) * TAIL })

const casts = new WeakMap<Finale, { lease: Lease; chambers: Chamber[] }>()
const copy = <K extends Keeper>(k: K): K => k.kind === 'siphon' ? { ...k, trunks: k.trunks.map(t => ({ ...t })) } : { ...k }

/** The lease with everybody in it playing their part in the ending; the lease itself at any other time. The sim's own keepers sleep on. */
export function castOf(lease: Lease): Lease {
  const t = lease.finale.stage === 'ringing' ? 0 : filmTime(lease)
  if (t === undefined) return lease
  let cast = casts.get(lease.finale)
  if (!cast) {
    const chambers = lease.chambers.map(c => ({ ...c, keeper: copy(c.keeper) }))
    cast = { chambers, lease: { ...lease, chambers } }
    casts.set(lease.finale, cast)
  }
  for (const [i, c] of cast.chambers.entries()) {
    const real = lease.chambers[i]!.keeper
    // Back to where it sleeps, then into its part.
    Object.assign(c.keeper, copy(real))
    pose(lease, c, c.keeper, t)
  }
  return cast.lease
}
