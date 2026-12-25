import { FUEL, PLACES, WORLD_H, WORLD_W, placeIndexAt } from './content.ts'
import { FEEL, lift } from './dive.ts'
import { isOpen, type Lease } from './lease.ts'
import { stat } from './rig.ts'
import { T, at, inside, tileAt } from './world.ts'

/** Speeding up, slowing down, steering and a moment of thought cost this much over a perfect climb. */
const MARGIN = 1.6
/** Row 0 is the air just above the ground, so tile row y is stored at y + 1. */
const cost = new Float32Array(WORLD_W * (WORLD_H + 1))
const MOVES = [[0, 1], [1, 0], [-1, 0], [0, -1]] as const

/** Fuel to the nearest open dock along the cheapest way through tunnels the player has seen, or Infinity. */
export function fuelHome({ dive: d, docks }: Lease): number {
  const { world, rig, drill } = d
  const passable = (x: number, y: number) => {
    if (x < 0 || x >= WORLD_W || y === -1) return x >= 0 && x < WORLD_W
    if (!inside(x, y) || world.seen[at(x, y)] !== 1) return false
    const tile = world.tiles[at(x, y)]
    return tile === T.EMPTY || tile === T.PROP
  }
  const use = d.mods.fuelUse * MARGIN
  const flying = PLACES.map(p => (FUEL.thrustPerSecond * p.air + FUEL.idlePerSecond) * use)
  const rise = FEEL.maxRise * stat(rig, 'jets')
  // Seconds the jets lose on every climb that starts from a floor: about what the first tile takes, a lot with a full hold.
  const start = Math.sqrt(2 / lift(d)) / MARGIN
  const drive = (FUEL.idlePerSecond / FEEL.maxRun) * use

  // Spreads outwards from the docks, so every step is priced in the direction the Bell will take it.
  cost.fill(Infinity)
  const queue: number[] = []
  for (const dock of docks.filter(isOpen)) {
    for (let x = dock.x - 2; x < dock.x + 2; x++) {
      cost[dock.floor * WORLD_W + x] = 0
      queue.push(dock.floor * WORLD_W + x)
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!
    const x = i % WORLD_W
    const y = Math.floor(i / WORLD_W) - 1
    const fly = flying[placeIndexAt(y)]!
    for (const [sx, sy] of MOVES) {
      const nx = x + sx
      const ny = y + sy
      if (!passable(nx, ny)) continue
      const floored = tileAt(world, x, y + 1) !== T.EMPTY && tileAt(world, nx, ny + 1) !== T.EMPTY
      const step = sy === 1 ? fly * (1 / rise + (tileAt(world, nx, ny + 1) === T.EMPTY ? 0 : start)) : sy === -1 || floored ? drive : fly / FEEL.maxRun
      const total = cost[i]! + step
      const n = (ny + 1) * WORLD_W + nx
      if (total >= cost[n]! - 1e-4) continue
      cost[n] = total
      queue.push(n)
    }
  }
  const { x, y } = drill ? { x: drill.fromX, y: drill.fromY } : d
  return cost[(Math.max(-1, Math.floor(y)) + 1) * WORLD_W + Math.floor(x)] ?? Infinity
}
