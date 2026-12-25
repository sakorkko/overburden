/** Game data: the plot, its places and ores, and what the Bell is made of. Depth is in fathoms (one tile). */

export const WORLD_W = 48
export const WORLD_H = 264
export const DOCK_X = WORLD_W / 2

/**
 * `haul` is one good haul in dollars: every price, fee and hand-in is a share of it. `air` multiplies thrust fuel,
 * `harm` everything that hurts there, so a hull bought for a place takes about the same number of knocks in each.
 */
export const PLACES = [
  { name: 'Rust Flats', from: 0, hardness: 1.9, haul: 200, air: 1, harm: 1 },
  { name: 'Reefbone', from: 40, hardness: 3.3, haul: 1000, air: 1.3, harm: 1.6 },
  { name: 'Wreck Layer', from: 86, hardness: 5.5, haul: 4000, air: 2.1, harm: 2.4 },
  { name: 'Brineworks', from: 134, hardness: 8.8, haul: 10_000, air: 3.6, harm: 3.4 },
  { name: 'The Throat', from: 186, hardness: 14, haul: 18_000, air: 6.1, harm: 4.6 },
] as const

/** The last lid. Below it is tidewright stone with only the hall and the wheel in it. */
export const BOTTOM = 236
/** Rows of the five lids, one under each place. */
export const LIDS = [...PLACES.slice(1).map(p => p.from), BOTTOM]

export const placeIndexAt = (depth: number) => Math.max(0, PLACES.findLastIndex(p => depth >= p.from))
export const placeAt = (depth: number) => PLACES[placeIndexAt(depth)]!

/** `from`/`to` bound the depths a vein can appear at; it is most common in the middle. */
export const ORES = [
  { id: 'tinshell', name: 'Tinshell', value: 20, from: 1, to: 62, color: 0xd9dde0 },
  { id: 'verdigris', name: 'Verdigris', value: 45, from: 13, to: 98, color: 0x46c9a0 },
  { id: 'amberwrack', name: 'Amberwrack', value: 100, from: 43, to: 138, color: 0xffa62b },
  { id: 'pearlstone', name: 'Pearlstone', value: 220, from: 74, to: 178, color: 0xffd6ea },
  { id: 'stormglass', name: 'Stormglass', value: 450, from: 112, to: 214, color: 0x59a8ff },
  { id: 'abyssite', name: 'Abyssite', value: 700, from: 154, to: 236, color: 0xa45cff },
  { id: 'heartsalt', name: 'Heartsalt', value: 1000, from: 190, to: 236, color: 0xff4d5e },
] as const

export type OreId = (typeof ORES)[number]['id']
export const oreById = (id: OreId) => ORES.find(o => o.id === id)!

/** Level 0 is what the Bell starts with. `cost[n]` buys level n + 1. */
export const PARTS = {
  drill: { label: 'Drill', values: [1, 1.6, 2.6, 4.2, 7], cost: [160, 1300, 6500, 25_000] },
  tank: { label: 'Tank', values: [75, 110, 165, 240, 350], cost: [140, 1150, 5900, 22_500] },
  hull: { label: 'Hull', values: [40, 65, 100, 150, 220], cost: [170, 1300, 6500, 25_000] },
  hold: { label: 'Hold', values: [8, 14, 22, 32, 44], cost: [160, 1250, 6200, 24_000] },
  jets: { label: 'Jets', values: [0.66, 0.78, 0.96, 1.24, 1.6], cost: [160, 1150, 6000, 24_000] },
  sight: { label: 'Sight', values: [0, 1, 2, 3, 4], cost: [150, 700, 6000, 24_500] },
} as const

/** What the Bell can do from a certain level of a part on, in the words of the shop. */
export const TRICKS = {
  sonar: { part: 'sight', level: 2, text: 'Space hears through rock' },
  sideways: { part: 'jets', level: 3, text: 'Drills sideways in mid-air' },
  up: { part: 'drill', level: 4, text: 'Drills upwards' },
  survey: { part: 'sight', level: 4, text: 'Shows the whole plot' },
} as const

export type PartId = keyof typeof PARTS
export const PART_IDS = Object.keys(PARTS) as PartId[]

/**
 * What each Sight level gives. `lamp` is a live radius in tiles around the Bell;
 * `ping` is the radius of an on-demand sonar sweep (0 = no sonar fitted).
 */
export const SIGHT = [
  { lamp: 1.5, ping: 0 },
  { lamp: 2.8, ping: 0 },
  { lamp: 2.8, ping: 8 },
  { lamp: 4.2, ping: 14 },
  { lamp: Infinity, ping: 14 },
] as const

/** Digging is charged per tile, so a faster drill saves time, not fuel. Thrust is also multiplied by the place's `air`. */
export const FUEL = { idlePerSecond: 0.12, thrustPerSecond: 3, perTile: 0.33, perPing: 2 } as const

/** Below this depth a hull of the given level slowly buckles. */
export const PRESSURE_RATING = [55, 98, 150, 204, Infinity] as const

/**
 * Consumables, used with keys 1-5 in this order. `price` is a share of a good haul in the deepest open place;
 * `dock` is the dock that brings it, and once that is open every dock sells it.
 */
export const STORES = [
  { id: 'flask', name: 'Spare flask', price: 0.15, carry: 1, dock: 0, text: 'Half a tank of fuel' },
  { id: 'patch', name: 'Tar patch', price: 0.08, carry: 3, dock: 0, text: 'Mends the hull while you stand still' },
  { id: 'charge', name: 'Blasting charge', price: 0.06, carry: 3, dock: 1, text: 'Blows a round hole, slabs too' },
  { id: 'prop', name: 'Pit prop', price: 0.04, carry: 3, dock: 2, text: 'A ledge to stand on' },
  { id: 'flare', name: 'Phosphor flare', price: 0.03, carry: 3, dock: 3, text: 'Draws creatures away from you' },
] as const
/** The number key that uses a store, and buys it at a dock. */
export const storeKey = (id: StoreId) => STORES.findIndex(s => s.id === id) + 1

/** The Trust pays once for every so many fathoms sounded, a share of a good haul of the place that depth lies in. */
export const SOUNDING = { every: 20, last: 220, share: 0.25 } as const

export type StoreId = (typeof STORES)[number]['id']
