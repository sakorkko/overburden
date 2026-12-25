import { ORES, placeAt, type OreId } from './content.ts'
import { blastCreatures, killCreature, shellAt } from './creatures/index.ts'
import { blast, hurt } from './dive.ts'
import type { GameEvent } from './events.ts'
import { fightFor } from './keepers/index.ts'
import { fightIn, hasRelic, type Lease } from './lease.ts'
import { draw } from './relics.ts'
import { addFuel, holdCount, stat, storeById } from './rig.ts'
import { T, at, eternal, inside, oreOf, tileAt } from './world.ts'

/** Damage at the surface of Rust Flats; each place multiplies it by its `harm`. */
const BRINE = 9
const GAS = 13
const GAS_RADIUS = 1.6

/** Puts one ore aboard. In a full hold dearer ore pushes out the cheapest. What the standing order still lacks goes before all of it. */
export function stow(lease: Lease, ore: OreId): { kept: boolean; pushedOut?: OreId } {
  const { order, dive: { rig } } = lease
  if (holdCount(rig.hold) < stat(rig, 'hold')) {
    rig.hold[ore]++
    return { kept: true }
  }
  const worth = ORES.findIndex(o => o.id === ore)
  const lacking = order ? order.n - rig.hold[order.ore] : 0
  const cheapest = ORES.find((o, i) => rig.hold[o.id] > 0 && (o.id !== order?.ore || lacking < 0) && (i < worth || (ore === order?.ore && lacking > 0)))
  if (!cheapest) return { kept: false }
  rig.hold[cheapest.id]--
  rig.hold[ore]++
  return { kept: true, pushedOut: cheapest.id }
}

/** Takes one tile out of the world and lets whatever was in it happen. `drilled` is false for tiles something else broke. */
export function breakTile(lease: Lease, x: number, y: number, drilled: boolean, out: GameEvent[]) {
  const { dive: d } = lease
  const tile = tileAt(d.world, x, y)
  if (!inside(x, y) || tile === T.EMPTY || eternal(tile)) return
  d.world.tiles[at(x, y)] = T.EMPTY
  out.push({ type: 'dug', x, y, tile })
  const middle = { x: x + 0.5, y: y + 0.5 }
  const ore = oreOf(tile)
  if (ore) return takeOre(lease, ore, x, y, drilled, out)
  if (tile === T.BRINE) {
    if (!hasRelic(lease, 'skin')) return hurt(d, BRINE * placeAt(y).harm, 'brine', out)
    addFuel(d.rig, stat(d.rig, 'tank') * 0.08)
    out.push({ type: 'relic', relic: 'skin', cue: 'worked', ...middle, text: 'Fuel' })
  }
  if (tile === T.GAS) {
    if (!hasRelic(lease, 'lung')) return explode(lease, x, y, GAS_RADIUS, GAS * placeAt(y).harm, 'gas', out)
    const room = d.rig.stores.charge < storeById('charge').carry
    if (room) d.rig.stores.charge++
    out.push({ type: 'relic', relic: 'lung', cue: 'worked', ...middle, text: room ? '+1 charge' : 'Let out' })
  }
  if (tile === T.CASKET) {
    const relics = draw(lease, 1)
    // Empty once every relic has been laid out.
    if (relics.length) {
      lease.offers.push({ ...middle, relics, from: 'casket' })
      out.push({ type: 'found', what: 'casket', ...middle })
    }
  }
  if (tile === T.PLATE) readPlate(lease, x, y, out)
  if (tile === T.SNAP) {
    const shell = shellAt(lease, x, y)
    if (shell) killCreature(lease, shell, out)
    takeOre(lease, ORES[3], x, y, false, out)
  }
}

function takeOre(lease: Lease, ore: (typeof ORES)[number], x: number, y: number, drilled: boolean, out: GameEvent[]) {
  const { dive: d, streak } = lease
  const stowed = stow(lease, ore.id)
  out.push({ type: 'ore', x, y, ore: ore.id, ...stowed })
  if (stowed.kept) lease.stats.ore++
  if (!drilled) return
  if (stowed.kept) lease.streak = { ore: ore.id, n: streak.ore === ore.id ? streak.n + 1 : 1 }
  if (stowed.kept && hasRelic(lease, 'chorus') && lease.streak.n % 3 === 0) {
    const amount = Math.round(ore.value * lease.pay)
    d.rig.cash += amount
    out.push({ type: 'money', amount, x: x + 0.5, y })
  }
  if (!hasRelic(lease, 'thread')) return
  // The whole vein comes, not only its neighbours. The thread stops at a full hold rather than waste any.
  const vein = [{ x, y }]
  for (const from of vein) {
    for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = { x: from.x + sx, y: from.y + sy }
      if (oreOf(tileAt(d.world, next.x, next.y)) !== ore || holdCount(d.rig.hold) >= stat(d.rig, 'hold')) continue
      breakTile(lease, next.x, next.y, false, out)
      vein.push(next)
    }
  }
}

/** Marks the plate at (or hanging above) this tile as found. */
export function readPlate(lease: Lease, x: number, y: number, out: GameEvent[]) {
  const plate = lease.plates.find(p => p.x === x && p.y === y && !p.found)
  if (!plate) return
  plate.found = true
  out.push({ type: 'plate', n: plate.n, x: x + 0.5, y: y + 0.5 })
}

/** A round hole, and everything alive in it hurt: the Bell too, by `harm`. */
export function explode(lease: Lease, x: number, y: number, radius: number, harm: number, cause: 'gas' | 'blast', out: GameEvent[]) {
  const { dive: d } = lease
  blast(d, x, y, radius, out)
  if (harm && Math.hypot(d.x - x - 0.5, d.y - y - 0.5) < radius + 0.5) hurt(d, harm, cause, out)
  blastCreatures(lease, x + 0.5, y + 0.5, radius, out)
  const chamber = fightIn(lease)
  if (chamber) chamber.keeper.blast(fightFor(lease, chamber, out), x + 0.5, y + 0.5, radius)
}
