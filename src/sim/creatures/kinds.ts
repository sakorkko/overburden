import type { OreId } from '../content.ts'

export const CREATURE_MODES = {
  worm: ['asleep', 'hunt', 'retreat', 'stun'],
  snapshell: ['shut', 'creak', 'snap', 'open', 'spent'],
  crab: ['asleep', 'stalk', 'cling', 'flee', 'stun'],
  jelly: ['asleep', 'drift', 'stun'],
} as const
export type CreatureKind = keyof typeof CREATURE_MODES
type ModeOf<K extends CreatureKind> = (typeof CREATURE_MODES)[K][number]

interface Base {
  /** Unique within the lease. */
  id: number
  x: number
  y: number
}

/** Siltworm: follows open tunnels only, so every tunnel dug is also a road for it. */
export interface Worm extends Base {
  kind: 'worm'
  /** Tile being crawled to. */
  tx: number
  ty: number
  /** Past head positions, newest first: the body lies along them. */
  trail: { x: number; y: number }[]
  mode: ModeOf<'worm'>
  t: number
}

/** A big fossil in the wall that is not one. Its tile is `T.SNAP`; `face` is the side its mouth is on. */
export interface Snapshell extends Base {
  kind: 'snapshell'
  face: -1 | 1
  /** `creak` is the warning, `snap` the bite, `open` the time to drill it; `spent` is shut and quiet for a while. */
  mode: ModeOf<'snapshell'>
  /** Seconds left in the mode. */
  t: number
}

/** Pilfer crab: steals the best ore aboard and digs for its burrow, sideways or down, leaving a tunnel. */
export interface Crab extends Base {
  kind: 'crab'
  /** Tile being walked to. */
  tx: number
  ty: number
  /** `cling` is a claw in the hold: get away from it, or drill it, before `t` runs out. */
  mode: ModeOf<'crab'>
  /** Seconds left: of sleep that nothing breaks, of clinging, of the stun, or in which a fleeing one cannot be caught yet. */
  t: number
  /** Tile of its burrow. */
  homeX: number
  homeY: number
  /** Chewing its way into (tx, ty), which is slower than running. */
  digs: boolean
  /** What it carries: the stolen piece, and any ore it dug through on the way. */
  loot: OreId[]
  /** Tiles left to its burrow, next one first. */
  path: { x: number; y: number }[]
}

/** Lantern jelly: drifts to the strongest light. Drill it from above or beside; its threads drain the tank from below. */
export interface Jelly extends Base {
  kind: 'jelly'
  vx: number
  vy: number
  mode: ModeOf<'jelly'>
  t: number
}

export type Creature = Worm | Snapshell | Crab | Jelly

/** Ore lying in the open for whoever drives up to it: the hoard in a burrow, or what a killed crab dropped. */
export interface Hoard { x: number; y: number; vy: number; ores: OreId[] }
