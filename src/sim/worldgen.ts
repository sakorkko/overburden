import { BOTTOM, DOCK_X, LIDS, PLACES, WORLD_H, WORLD_W } from './content.ts'
import type { Creature, Hoard } from './creatures/kinds.ts'
import { seedCreatures } from './creatures/seed.ts'
import { shapeGround, wayIn, type Ruin, type Spot } from './ground.ts'
import { HALL_STONE } from './keepers/bellnine.ts'
import { CORK_STONE } from './keepers/cork.ts'
import { KEEPER_IDS } from './keepers/kinds.ts'
import { createKeeper } from './keepers/index.ts'
import { SIPHON_STONE } from './keepers/siphon.ts'
import { HATCH, WHEEL, toughness, type Chamber, type Plate, type Signing } from './lease.ts'
import { T, at, oreOf } from './world.ts'

/** Width and height of each chamber, then the hall. */
const ROOMS = [[13, 6], [15, 9], [17, 9], [17, 11], [23, 12], [27, 11]] as const
/** What stands in the chambers of the Siphon, the Cork and Bell Nine. */
const STONES = [[], [], [], SIPHON_STONE, CORK_STONE, HALL_STONE] as const
/** The floor of the hall, and of the room with the wheel below it. */
const HALL_FLOOR = BOTTOM + 18

/** Lays out one plot from its signing. The same signing always gives the same plot. */
export function digPlot(signing: Signing, rand: () => number): { tiles: Uint8Array; chambers: Chamber[]; plates: Plate[]; rooms: Uint8Array; ruins: Ruin[]; creatures: Creature[]; hoards: Hoard[] } {
  const tiles = new Uint8Array(WORLD_W * WORLD_H).fill(T.ROCK)
  tiles.fill(T.STONE, at(0, BOTTOM))
  const pick = (n: number) => Math.floor(rand() * n)

  const tough = toughness(signing.number)
  const chambers = [...LIDS, HALL_FLOOR].map((floor, index): Chamber => {
    const [width, height] = ROOMS[index]!
    const hall = index === LIDS.length
    const left = hall ? DOCK_X - Math.floor(width / 2) : 2 + pick(WORLD_W - width - 4)
    const right = left + width
    const top = floor - height
    tiles.fill(T.IRON, at(0, floor), at(0, floor + 1))
    for (let y = top; y < floor; y++) tiles.fill(T.EMPTY, at(left, y), at(right, y))
    for (const [x, up, w, h] of STONES[index]!) for (let y = floor - up; y < floor - up + h; y++) tiles.fill(T.STONE, at(left + x, y), at(left + x + w, y))
    const kind = KEEPER_IDS[index]!
    return { index, left, right, top, floor, hatch: hall ? DOCK_X - 1 : right - HATCH - 1, opensIn: undefined, open: false, told: false, keeper: createKeeper[kind]({ left, right, top, floor }, tough) }
  })
  // The shaft from the last lid to the hall, and the room with the wheel.
  const [cork, hall] = [chambers[LIDS.length - 1]!, chambers[LIDS.length]!]
  const shaft = Math.min(Math.max(cork.hatch, hall.left), hall.right - HATCH)
  for (let y = BOTTOM + 1; y < hall.top; y++) tiles.fill(T.EMPTY, at(Math.min(cork.hatch, shaft), y), at(Math.max(cork.hatch, shaft) + HATCH, y))
  for (let y = HALL_FLOOR + 1; y < WHEEL.floor; y++) tiles.fill(T.EMPTY, at(WHEEL.x - 8, y), at(WHEEL.x + 8, y))

  const rooms = new Uint8Array(tiles.length)
  for (const { index, left, right, top, floor } of chambers) for (let y = top; y < floor; y++) rooms.fill(index + 1, at(left, y), at(right, y))
  for (let y = HALL_FLOOR + 1; y < WHEEL.floor; y++) rooms.fill(chambers.length + 1, at(WHEEL.x - 8, y), at(WHEEL.x + 8, y))
  const { ruins, nooks } = shapeGround(tiles, rooms, chambers, rand, signing.print.includes('loose'))

  // Buried finds go in last, so nothing overwrites them. The first plate and casket lie close to the dock,
  // the others where somebody would leave them: in a shell, a ship's hold, under a pump. No find ever needs a charge.
  const hide = ({ x, y }: Spot, tile: number) => {
    const was = tiles[at(x, y)]!
    if (was !== T.ROCK && was !== T.EMPTY && !oreOf(was)) return false
    tiles[at(x, y)] = tile
    const reached = wayIn(tiles, chambers)
    if (!reached(x, y)) tiles[at(x, y)] = was
    return reached(x, y)
  }
  /** In the hiding place nearest to `share` of the way down, so that the two finds of a place never lie together with nothing after them. */
  const bury = (tile: number, place: number, share: number, from: number, to: number, near: number) => {
    const goal = PLACES[place]!.from + (LIDS[place]! - PLACES[place]!.from) * share
    let spot = nooks[place]!.toSorted((a, b) => Math.abs(a.y - goal) - Math.abs(b.y - goal)).find(n => hide(n, tile))
    while (!spot) {
      const there = { x: DOCK_X - near + pick(near * 2), y: from + pick(to - from) }
      if (tiles[at(there.x, there.y)] !== T.EMPTY && hide(there, tile)) spot = there
    }
    return spot
  }
  const plates = PLACES.map(({ from }, i): Plate => {
    const spot = i === 0 ? bury(T.PLATE, 0, 0.3, 10, 17, 6) : bury(T.PLATE, i, 0.3, from + 10, LIDS[i]! - 14, WORLD_W / 2)
    return { n: i * 2, ...spot, buried: true, found: false }
  })
  PLACES.forEach(({ from }, i) => i === 0 ? bury(T.CASKET, 0, 0.7, 18, 27, 6) : bury(T.CASKET, i, 0.7, from + 6, LIDS[i]! - 14, WORLD_W / 2))
  for (const p of plates) if (signing.known.includes(p.n)) tiles[at(p.x, p.y)] = T.ROCK

  // The first dive of all finds something, on whichever side of the dock it goes down: a seam with gaps no wider than the lamp.
  // Laid over a finished plot, so nothing else moves.
  if (signing.number === 1) for (let out = 0; out < 14; out++) for (const x of [DOCK_X - 4 - out, DOCK_X + 3 + out]) {
    const i = at(x, 5 + Math.floor(out / 4))
    if (out % 3 < 2 && tiles[i] === T.ROCK) tiles[i] = T.ORE
  }

  // Dock plate under the surface dock, so nobody undermines it.
  tiles.fill(T.DECK, at(DOCK_X - 2, 0), at(DOCK_X + 2, 0))
  return { tiles, chambers, plates, rooms, ruins, ...seedCreatures(tiles, chambers, rand, tough) }
}
