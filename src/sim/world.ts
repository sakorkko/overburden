import { ORES, WORLD_H, WORLD_W } from './content.ts'

/**
 * Tile codes. An ore tile is `ORE + index into ORES`.
 * DUST is loose and falls when undermined. SNAP is a snapshell in the wall. PROP is a one-way ledge.
 * IRON is a lid, STONE is tidewright stone, DECK is dock plate: nothing marks those three.
 */
export const T = { EMPTY: 0, ROCK: 1, SLAB: 2, BRINE: 3, GAS: 4, CASKET: 5, DUST: 6, SNAP: 7, PLATE: 8, PROP: 9, ORE: 10, IRON: 20, STONE: 21, DECK: 22 } as const

export const oreOf = (tile: number) => ORES[tile - T.ORE]
/** Stops the Bell. A prop only stops it from above, which `dive` handles. */
export const solid = (tile: number) => tile !== T.EMPTY && tile !== T.PROP
export const eternal = (tile: number) => tile >= T.IRON
export const drillable = (tile: number) => tile !== T.EMPTY && tile !== T.SLAB && !eternal(tile)

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * The seabed. x runs right, y runs DOWN, and tile (x, y) covers [x, x+1] by [y, y+1].
 * Row 0 is the surface crust; negative rows are open air.
 */
export interface World {
  tiles: Uint8Array
  /** 1 once the player has seen the tile. Drives the fog and the chart. */
  seen: Uint8Array
  /** Number of the cave, ruin or chamber a tile belongs to, 0 for none and for a room that has been entered. */
  rooms: Uint8Array
}

export const inside = (x: number, y: number) => x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H
export const at = (x: number, y: number) => y * WORLD_W + x

/** Everything beside and below the map is solid; everything above it is air. */
export const tileAt = (w: World, x: number, y: number): number =>
  inside(x, y) ? w.tiles[at(x, y)]! : y < 0 && x >= 0 && x < WORLD_W ? T.EMPTY : T.STONE

/** Shows the whole of a room with its walls, once the Bell at (x, y) is in it or nothing solid is left between them. */
export function enterRoom(world: World, x: number, y: number) {
  const roomAt = (x: number, y: number) => inside(x, y) ? world.rooms[at(x, y)]! : 0
  const [col, row] = [Math.floor(x), Math.floor(y)]
  const id = roomAt(col, row) || roomAt(col, row + 1) || roomAt(col - 1, row) || roomAt(col + 1, row) || roomAt(col, row - 1)
  if (!id) return
  world.rooms.forEach((room, i) => {
    if (room !== id) return
    world.rooms[i] = 0
    reveal(world, i % WORLD_W + 0.5, Math.floor(i / WORLD_W) + 0.5, 1.5)
  })
}

export function reveal(world: World, cx: number, cy: number, radius: number) {
  const top = Math.max(0, Math.floor(cy - radius))
  const bottom = Math.min(WORLD_H - 1, Math.floor(cy + radius))
  const left = Math.max(0, Math.floor(cx - radius))
  const right = Math.min(WORLD_W - 1, Math.floor(cx + radius))
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= radius ** 2) world.seen[at(x, y)] = 1
    }
  }
}
