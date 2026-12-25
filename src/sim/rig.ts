import { ORES, PARTS, SIGHT, STORES, TRICKS, type OreId, type PartId, type StoreId } from './content.ts'

/** The Bell as a list of numbers: what it carries and what it is made of. */
export interface Rig {
  fuel: number
  hull: number
  cash: number
  /** Fees not paid yet; taken from the next sales. */
  owed: number
  hold: Record<OreId, number>
  levels: Record<PartId, number>
  stores: Record<StoreId, number>
}

export const emptyHold = (): Rig['hold'] => ({ tinshell: 0, verdigris: 0, amberwrack: 0, pearlstone: 0, stormglass: 0, abyssite: 0, heartsalt: 0 })

/** `level` is 0 on the first lease, which also starts without the stores its pumps have yet to bring. */
export const createRig = (level: number): Rig => ({
  fuel: PARTS.tank.values[level]!,
  hull: PARTS.hull.values[level]!,
  cash: 0,
  owed: 0,
  hold: emptyHold(),
  levels: { drill: level, tank: level, hull: level, hold: level, jets: level, sight: level },
  stores: { flask: 1, patch: 1, charge: level, prop: level, flare: level },
})

export const stat = (rig: Rig, part: PartId): number => PARTS[part].values[rig.levels[part]]!
export const can = (rig: Rig, trick: keyof typeof TRICKS) => rig.levels[TRICKS[trick].part] >= TRICKS[trick].level
export const sightOf = (rig: Rig) => SIGHT[rig.levels.sight]!
export const holdCount = (hold: Rig['hold']) => ORES.reduce((n, o) => n + hold[o.id], 0)
export const holdValue = (hold: Rig['hold']) => ORES.reduce((n, o) => n + hold[o.id] * o.value, 0)
export const partCost = (rig: Rig, part: PartId): number | undefined => PARTS[part].cost[rig.levels[part]]
export const storeById = (id: StoreId) => STORES.find(s => s.id === id)!

/** Fills up without passing the top. */
export const addFuel = (rig: Rig, amount: number) => { rig.fuel = Math.min(stat(rig, 'tank'), rig.fuel + amount) }
export const addHull = (rig: Rig, amount: number) => { rig.hull = Math.min(stat(rig, 'hull'), rig.hull + amount) }
