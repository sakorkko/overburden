import { PLACES } from './content.ts'
import type { GameEvent } from './events.ts'
import type { Lease, Offer } from './lease.ts'
import { stat } from './rig.ts'

/** Tidewright things, and what they do. The effects live where they happen. */
export const RELICS = {
  anvil: { name: 'Anvil Keel', text: 'Hard landings break the block, not the hull.' },
  chorus: { name: 'Chorus Tooth', text: 'Every third ore of a kind in a row pays double.' },
  fork: { name: 'Drowned Fork', text: 'Gives sonar, and sonar stuns creatures.' },
  stove: { name: 'Galley Stove', text: 'An empty tank burns your cheapest ore.' },
  thread: { name: 'Long Thread', text: 'Drilling an ore pulls out its whole vein.' },
  skin: { name: 'Salted Skin', text: 'Brine gives fuel instead of burning.' },
  lung: { name: 'Second Lung', text: 'Gas pockets become blasting charges.' },
  turbine: { name: 'Idle Turbine', text: 'Falling fast winds up free thrust.' },
  latch: { name: 'Dead Hand’s Latch', text: 'Once per haul, you survive a wreck.' },
  knife: { name: 'Galley Knife', text: 'Kills mend the hull and give fuel.' },
  ballast: { name: 'Ballast Stone', text: 'Cargo never slows you. A full hold drills faster.' },
  rag: { name: 'Clapper Rag', text: 'Creatures no longer wake when you come near.' },
} as const

export type RelicId = keyof typeof RELICS
export const RELIC_IDS = Object.keys(RELICS) as RelicId[]
export const HOOKS = 4

/** One good haul in the deepest open place: what the Trust pays for a relic, and what the price of stores is a share of. */
export const goodHaul = (lease: Lease) => PLACES[Math.min(PLACES.length - 1, lease.chambers.filter(c => c.open).length)]!.haul * lease.scale

/** Takes the next relics off the shuffled deck; refused ones only come back once it is empty. */
export function draw(lease: Lease, n: number): RelicId[] {
  if (lease.deck.length < n) {
    const taken = new Set([...lease.deck, ...lease.hooks, ...lease.gone, ...lease.offers.flatMap(o => o.relics)])
    lease.deck.push(...RELIC_IDS.filter(id => !taken.has(id)))
  }
  return lease.deck.splice(0, n)
}

/** Hangs a relic on the Bell. With all four hooks taken, `instead` names the one that is handed in. */
export function hook(lease: Lease, relic: RelicId, instead: RelicId | undefined, out: GameEvent[]) {
  if (instead) handIn(lease, instead, out)
  lease.hooks.push(relic)
  out.push({ type: 'relic', relic, cue: 'hooked', x: lease.dive.x, y: lease.dive.y })
}

/** Gives a relic to the Trust for money. It is gone for this lease. */
function handIn(lease: Lease, relic: RelicId, out: GameEvent[]) {
  lease.hooks = lease.hooks.filter(id => id !== relic)
  lease.gone.push(relic)
  lease.dive.rig.cash += goodHaul(lease)
  out.push({ type: 'relic', relic, cue: 'handed in', x: lease.dive.x, y: lease.dive.y })
}

/** Standing effects of the hooked relics on how the Bell handles, on top of what `step` has set for the lease. */
export function applyRelics(lease: Lease, dt: number) {
  const { dive: d, hooks } = lease
  if (hooks.includes('anvil')) d.mods.safeFall = Infinity
  if (hooks.includes('ballast')) {
    d.mods.loadDrag = 0
    d.mods.drillTime *= 1 - 0.4 * lease.load
  }
  // The spring holds at most a quarter of what the climb out of this place costs, and two seconds of falling fill it.
  const spring = stat(d.rig, 'tank') * 0.07
  if (hooks.includes('turbine') && d.vy > 8 && !lease.docked) d.mods.freeThrust = Math.min(spring, d.mods.freeThrust + (spring / 2) * dt)
  if (lease.docked || !hooks.includes('turbine')) d.mods.freeThrust = 0
}

/** What stands within reach of the Bell, waiting for a decision. */
export const offerNear = ({ offers, dive: d }: Lease) => offers.find(o => Math.hypot(o.x - d.x, o.y - d.y) < 1.3)

/** Settles an offer: hang `relic` (unhooking `instead` when all hooks are taken), or without a relic, hand the offer in. */
export function settleOffer(lease: Lease, offer: Offer, relic: RelicId | undefined, instead: RelicId | undefined, out: GameEvent[]) {
  lease.offers = lease.offers.filter(o => o !== offer)
  if (relic) return hook(lease, relic, instead, out)
  lease.dive.rig.cash += goodHaul(lease)
  out.push({ type: 'relic', relic: offer.relics[0]!, cue: 'handed in', x: lease.dive.x, y: lease.dive.y })
}
