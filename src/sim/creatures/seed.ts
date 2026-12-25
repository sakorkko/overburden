import { DOCK_X, LIDS, ORES, PLACES, WORLD_W, placeIndexAt } from '../content.ts'
import { HATCH, inChamber, toughness, type Chamber, type Lease } from '../lease.ts'
import { T, at, inside, oreOf } from '../world.ts'
import { createCrab } from './crab.ts'
import { createJelly } from './jelly.ts'
import type { Creature, Hoard } from './kinds.ts'
import { createSnapshell } from './snapshell.ts'
import { createWorm } from './worm.ts'

/** How many of each kind live in each place on the first lease. Of the shells a third drops out for sitting too close to another. */
const HERDS = {
  worm: [7, 11, 11, 10, 9],
  jelly: [0, 0, 0, 24, 15],
  snapshell: [0, 36, 20, 15, 13],
  crab: [0, 0, 10, 8, 6],
} as const
/** The kinds that come back after a sale. */
const BREEDS = { worm: createWorm, jelly: createJelly } as const
/** Jellies hang together, this many in one cave. */
const SWARM = 3
/** Worms sleep at least this far apart, so that one drill never wakes a whole room of them. */
const WORM_PEACE = 9
/** Nothing that moves sleeps this near a dock; shells stay put and may be closer. Nothing at all lives right under a hatch. */
const DOCK_PEACE = 12
const SHELL_PEACE = 5
const HATCH_PEACE = 6

type Spot = { x: number; y: number }
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y)

/** Tiles of one place where something may live: outside every chamber and away from docks and hatches. */
function haunts(chambers: readonly Chamber[], place: number, peace: number): Spot[] {
  const quiet = [{ x: DOCK_X, y: 0, r: peace }, ...chambers.slice(0, LIDS.length).flatMap(c => [
    { x: c.left + 3, y: c.floor, r: peace }, { x: c.hatch + HATCH / 2, y: c.floor, r: HATCH_PEACE },
  ])]
  const spots: Spot[] = []
  for (let y = PLACES[place]!.from + (place ? 2 : 14); y < LIDS[place]!; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      if (quiet.some(q => gap(q, { x, y }) < q.r) || chambers.some(c => inChamber({ ...c, left: c.left - 3, right: c.right + 2, top: c.top - 3 }, x, y))) continue
      spots.push({ x, y })
    }
  }
  return spots
}

/** Places for `n` of a kind in open caves; jellies in swarms, worms away from each other and from those already `here`. */
function settle(kind: keyof typeof BREEDS, n: number, open: readonly Spot[], here: readonly Spot[], rand: () => number): Spot[] {
  const pick = (from: readonly Spot[]) => from[Math.floor(rand() * from.length)]!
  if (!open.length) return []
  const spots: Spot[] = []
  if (kind === 'worm') {
    while (spots.length < n) {
      const alone = open.filter(s => [...here, ...spots].every(w => gap(w, s) >= WORM_PEACE))
      spots.push(pick(alone.length ? alone : open))
    }
    return spots
  }
  while (spots.length < n) {
    // The roomiest of a few caves.
    const caves = Array.from({ length: 6 }, () => { const middle = pick(open); return open.filter(s => gap(s, middle) < 2.5) })
    const cave = caves.reduce((a, b) => b.length > a.length ? b : a)
    for (let i = Math.min(SWARM, n - spots.length); i > 0; i--) spots.push(pick(cave))
  }
  return spots
}

/** Puts everything that lives in the plot to sleep. Turns wall into snapshells and digs the burrows. */
export function seedCreatures(tiles: Uint8Array, chambers: readonly Chamber[], rand: () => number, tough: number): { creatures: Creature[]; hoards: Hoard[] } {
  const creatures: Creature[] = []
  const hoards: Hoard[] = []
  const tile = (x: number, y: number) => inside(x, y) ? tiles[at(x, y)]! : T.STONE
  PLACES.forEach((_, place) => {
    const spots = haunts(chambers, place, DOCK_PEACE)
    const open = spots.filter(s => tile(s.x, s.y) === T.EMPTY)
    const count = (kind: keyof typeof HERDS) => Math.round(HERDS[kind][place]! * tough)
    for (const kind of ['worm', 'jelly'] as const) {
      for (const { x, y } of settle(kind, count(kind), open, [], rand)) creatures.push(BREEDS[kind](creatures.length, x, y))
    }

    // Half of the shells look into a cave, half wait in the rock for a tunnel to come by. All of them sit on a floor.
    const mouths = haunts(chambers, place, SHELL_PEACE).flatMap(s => ([-1, 1] as const).map(face => ({ ...s, face })))
      .filter(({ x, y, face }) => tile(x, y) === T.ROCK && ![T.EMPTY, T.IRON].some(t => t === tile(x + face, y + 1)) && inside(x + face * 2, y))
    const inCaves = mouths.filter(({ x, y, face }) => tile(x + face, y) === T.EMPTY)
    const inRock = mouths.filter(({ x, y, face }) => tile(x + face, y) === T.ROCK)
    for (let i = 0; i < count('snapshell'); i++) {
      const from = i % 2 ? inRock : inCaves
      const { x, y, face } = from[Math.floor(rand() * from.length)]!
      if (creatures.some(c => c.kind === 'snapshell' && gap(c, { x: x + 0.5, y: y + 0.5 }) < 4)) continue
      tiles[at(x, y)] = T.SNAP
      creatures.push(createSnapshell(creatures.length, x, y, face))
    }

    for (let i = 0; i < count('crab'); i++) {
      // Not every bed has room for a burrow below it.
      let start: Spot, home: Spot | undefined
      let tries = 8
      do {
        start = open[Math.floor(rand() * open.length)]!
        home = burrowFor(start, spots, tile, rand)
      } while (!home && --tries)
      if (!home) continue
      for (let x = home.x - 1; x <= home.x + 1; x++) for (let y = home.y - 1; y <= home.y; y++) tiles[at(x, y)] = T.EMPTY
      creatures.push(createCrab(creatures.length, start.x, start.y, home.x, home.y))
      const local = ORES.filter(o => o.from < home.y && o.to > home.y).slice(-3)
      const ores = Array.from({ length: 2 + Math.floor(rand() * 3) }, () => local[Math.floor(rand() * local.length)]!.id)
      hoards.push({ x: home.x + 0.5, y: home.y + 0.5, vy: 0, ores })
    }
  })
  return { creatures, hoards }
}

/** The middle of the floor of a den three wide and two high, below where the crab sleeps, in rock on all sides. */
function burrowFor(start: Spot, spots: readonly Spot[], tile: (x: number, y: number) => number, rand: () => number): Spot | undefined {
  const plain = (x: number, y: number) => tile(x, y) === T.ROCK || oreOf(tile(x, y)) !== undefined
  const fits = spots.filter(({ x, y }) => {
    const [aside, below] = [Math.abs(x - start.x), y - start.y]
    if (aside < 3 || aside > 12 || below < 8 || below > 18) return false
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 1; dy++) if (!plain(x + dx, y + dy)) return false
    return true
  })
  return fits[Math.floor(rand() * fits.length)]
}

/** After a sale the places fill up again to two thirds: asleep, unseen, and never close to a dock or the Bell. */
export function restock(lease: Lease) {
  const { dive: d, chambers, creatures } = lease
  let id = Math.max(0, ...creatures.map(c => c.id)) + 1
  PLACES.forEach((_, place) => {
    let open: Spot[] | undefined
    for (const kind of ['worm', 'jelly'] as const) {
      const here = creatures.filter(c => c.kind === kind && placeIndexAt(c.y) === place)
      const missing = Math.floor((HERDS[kind][place]! * toughness(lease.number) * 2) / 3) - here.length
      if (missing <= 0) continue
      open ??= haunts(chambers, place, DOCK_PEACE).filter(s => d.world.tiles[at(s.x, s.y)] === T.EMPTY && gap(s, d) >= DOCK_PEACE)
      for (const { x, y } of settle(kind, missing, open, here, Math.random)) creatures.push(BREEDS[kind](id++, x, y))
    }
  })
}
