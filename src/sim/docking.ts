import { BOTTOM, LIDS, ORES, PARTS, PLACES, SOUNDING, WORLD_W, placeAt, type OreId, type PartId, type StoreId } from './content.ts'
import { restock } from './creatures/seed.ts'
import { HALF_H, placeBell } from './dive.ts'
import type { GameEvent } from './events.ts'
import { restKeeper } from './keepers/index.ts'
import { chamberAt, dockUnder, fightIn, isOpen, onSale, type Dock, type Lease } from './lease.ts'
import { goodHaul } from './relics.ts'
import { addFuel, addHull, emptyHold, holdCount, holdValue, partCost, stat, storeById, type Rig } from './rig.ts'
import { stow } from './tiles.ts'
import { oreOf } from './world.ts'

/** Seconds a tow or a salvage takes, and the point in it at which the Bell is back at the dock. */
const LOSS_SECONDS = 2.4

/** Sells, refuels and mends. Also run when a tow arrives. */
export function arrive(lease: Lease, dock: Dock, out: GameEvent[]) {
  const { dive: d, stats } = lease
  const { rig } = d
  const first = !dock.visited
  dock.visited = true
  lease.docked = lease.home = dock
  lease.mending = 0
  const count = holdCount(rig.hold)
  const sale = Math.round(holdValue(rig.hold) * lease.pay)
  const bonus = settleOrder(lease, sale > 0, out)
  const earned = sale + bonus
  const withheld = Math.min(rig.owed, Math.floor(earned / 2))
  rig.cash += earned - withheld
  rig.owed -= withheld
  if (sale) {
    lease.latch = true
    stats.trips++
    stats.earned += earned
    restock(lease)
  }
  const sold = rig.hold
  const soundings = paySoundings(lease)
  rig.hold = emptyHold()
  rig.fuel = stat(rig, 'tank')
  rig.hull = stat(rig, 'hull')
  // A new pump asks for what lies around it, not for what was left behind above. What is dug out as far as the way is open is not asked for any more.
  const reach = LIDS[lease.chambers.findIndex(c => !c.open)] ?? BOTTOM
  if (first || !lease.order || left(lease, lease.order.ore, 0, reach) < lease.order.n) lease.order = newOrder(lease, dock)
  out.push({ type: 'docked', dock, first, count, sold, sale, withheld, bonus, soundings })
}

/** Pays for the depths sounded since the last landing. */
function paySoundings(lease: Lease): number {
  const { soundings, stats, dive } = lease
  let pay = 0
  while (soundings.paid < soundings.taken) pay += Math.round(placeAt(++soundings.paid * SOUNDING.every).haul * lease.scale * SOUNDING.share)
  dive.rig.cash += pay
  stats.earned += pay
  return pay
}

/** Takes a sounding when the Bell first passes its depth. */
export function stepSoundings({ soundings, dive: d }: Lease, out: GameEvent[]) {
  const depth = (soundings.taken + 1) * SOUNDING.every
  if (depth > SOUNDING.last || d.y < depth) return
  soundings.taken++
  out.push({ type: 'sounded', depth })
}

/** Pays the bonus of a filled order. */
function settleOrder(lease: Lease, sold: boolean, out: GameEvent[]): number {
  const { order } = lease
  if (!order || !sold || lease.dive.rig.hold[order.ore] < order.n) return 0
  lease.order = undefined
  out.push({ type: 'order' })
  return order.bonus
}

/** Pieces of an ore still in the ground between two rows. */
const left = ({ dive }: Lease, ore: OreId, from: number, until: number) => dive.world.tiles.subarray(from * WORLD_W, until * WORLD_W).filter(t => oreOf(t)?.id === ore).length

/** An order for something there is plenty of between this dock and the next lid, and fits in half the hold. None if it is all dug out. */
function newOrder(lease: Lease, dock: Dock): Lease['order'] {
  const place = PLACES[Math.min(dock.index, PLACES.length - 1)]!
  const until = LIDS[Math.min(dock.index, LIDS.length - 1)]!
  const most = Math.floor(stat(lease.dive.rig, 'hold') / 2)
  const near = ORES.filter(o => o.from + 16 < until && o.to - 16 > place.from && left(lease, o.id, place.from, until) >= most)
  const ore = near[Math.floor(Math.random() * near.length)]
  if (!ore) return undefined
  const n = Math.min(most, 2 + Math.floor(Math.random() * (most - 1)))
  const share = 0.4 + 0.1 * Math.floor(Math.random() * 5)
  return { ore: ore.id, n, share, bonus: Math.round(n * ore.value * lease.pay * share) }
}

export function buyPart(lease: Lease, part: PartId, out: GameEvent[]) {
  const { rig } = lease.dive
  const cost = partCost(rig, part)
  if (cost === undefined || rig.cash < cost) return false
  rig.cash -= cost
  rig.levels[part]++
  // It arrives full.
  if (part === 'tank') rig.fuel = stat(rig, 'tank')
  if (part === 'hull') rig.hull = stat(rig, 'hull')
  out.push({ type: 'bought', what: part })
  return true
}

export const storePrice = (lease: Lease, id: StoreId) => Math.round(goodHaul(lease) * storeById(id).price)

export function buyStore(lease: Lease, id: StoreId, out: GameEvent[]) {
  const { rig } = lease.dive
  const price = storePrice(lease, id)
  if (!onSale(lease, id) || rig.cash < price || rig.stores[id] >= storeById(id).carry) return false
  rig.cash -= price
  rig.stores[id]++
  out.push({ type: 'bought', what: id })
  return true
}

/** The lift between docks: it only stops where a pump runs. */
export function rideTo(lease: Lease, to: Dock, out: GameEvent[]) {
  const from = lease.docked
  if (!from || from === to || !isOpen(to)) return
  lease.ride = { from, to, t: 0, seconds: 1 + Math.abs(to.floor - from.floor) / 90 }
  out.push({ type: 'lift', from, to })
}

export function stepRide(lease: Lease, dt: number, out: GameEvent[]) {
  const { ride, dive: d } = lease
  if (!ride) return
  ride.t = Math.min(1, ride.t + dt / ride.seconds)
  const k = ride.t * ride.t * (3 - 2 * ride.t)
  d.px = d.x
  d.py = d.y
  d.x = ride.from.x + (ride.to.x - ride.from.x) * k
  d.y = ride.from.floor + (ride.to.floor - ride.from.floor) * k - HALF_H
  if (ride.t < 1) return
  lease.ride = undefined
  placeBell(d, ride.to.x, ride.to.floor)
  arrive(lease, ride.to, out)
}

/** Lands on and leaves docks. */
export function stepDocks(lease: Lease, out: GameEvent[]) {
  const here = dockUnder(lease)
  if (here && here !== lease.docked) arrive(lease, here, out)
  else if (!here && lease.docked) {
    lease.docked = undefined
    out.push({ type: 'undocked' })
  }
  if (!here) return
  // Standing on a dock keeps the tank topped up.
  addFuel(lease.dive.rig, Infinity)
  addHull(lease.dive.rig, Infinity)
}

/** Out of fuel or out of hull. The haul stays behind in a crate and the Trust sends a bill. */
export function lose(lease: Lease, kind: 'towed' | 'wrecked', out: GameEvent[]) {
  const { dive: d } = lease
  const { rig } = d
  const chamber = chamberAt(lease, d.x, d.y)
  // Below the last lid a loss costs nothing but the attempt.
  const joust = d.y > LIDS.at(-1)!
  if (joust) {
    if (lease.ante) rig.stores = { ...lease.ante }
    lease.loss = { kind, t: 0, moved: false, joust }
    out.push({ type: 'lost', kind, count: 0, fee: 0 })
    return
  }
  lease.soundings.taken = lease.soundings.paid
  const count = holdCount(rig.hold)
  if (count) {
    const here = chamber ? lease.outside : d.drill ? { x: d.drill.fromX, y: d.drill.fromY } : { x: d.x, y: d.y }
    const old = lease.crate
    const hold = { ...rig.hold }
    if (old) for (const o of ORES) hold[o.id] += old.hold[o.id]
    lease.crate = { ...(old && old.y > here.y ? { x: old.x, y: old.y } : here), hold }
  }
  rig.hold = emptyHold()
  const gentle = lease.terms === 'gentle' ? 0.5 : 1
  const haul = placeAt(d.y).haul * lease.scale * gentle
  const fee = Math.round(Math.max(haul * (kind === 'towed' ? 0.2 : 0.35), rig.cash * (kind === 'towed' ? 0.1 : 0.25) * gentle))
  const paid = Math.min(rig.cash, fee)
  rig.cash -= paid
  rig.owed = Math.round(Math.min(rig.owed + fee - paid, Math.max(rig.owed, haul * 0.35)))
  lease.stats.lost++
  lease.docked = undefined
  lease.loss = { kind, t: 0, moved: false, joust }
  out.push({ type: 'lost', kind, count, fee })
}

/** The tow plays out; the Bell is out of the player's hands until it is over. */
export function stepLoss(lease: Lease, dt: number, out: GameEvent[]) {
  const { loss, dive: d } = lease
  if (!loss) return
  loss.t += dt
  if (loss.t > LOSS_SECONDS / 2 && !loss.moved) {
    loss.moved = true
    const fight = fightIn(lease)
    if (fight) restKeeper(fight.keeper)
    const hall = lease.chambers[LIDS.length]!
    if (loss.joust) placeBell(d, hall.left + 1.5, hall.floor)
    else placeBell(d, lease.home.x, lease.home.floor)
    d.rig.fuel = stat(d.rig, 'tank')
    d.rig.hull = stat(d.rig, 'hull')
    lease.flares = []
    lease.charges = []
    lease.mending = 0
  }
  if (loss.t < LOSS_SECONDS) return
  lease.loss = undefined
  if (!loss.joust) arrive(lease, lease.home, out)
}

/** Driving up to the crate takes what fits, dearest first; the rest stays in it. */
export function stepCrate(lease: Lease, out: GameEvent[]) {
  const { crate, dive: d } = lease
  if (!crate || Math.hypot(crate.x - d.x, crate.y - d.y) > 0.9 || holdCount(d.rig.hold) >= stat(d.rig, 'hold')) return
  for (const o of [...ORES].reverse()) {
    while (crate.hold[o.id] > 0 && holdCount(d.rig.hold) < stat(d.rig, 'hold')) {
      crate.hold[o.id]--
      stow(lease, o.id)
    }
  }
  out.push({ type: 'found', what: 'crate', x: crate.x, y: crate.y })
  if (!holdCount(crate.hold)) lease.crate = undefined
}

/** What is still for sale, for the shop screen. */
export const canBuy = (rig: Rig, part: PartId) => rig.levels[part] < PARTS[part].cost.length && rig.cash >= partCost(rig, part)!
