import type { OreId, PartId, StoreId } from './content.ts'
import type { CreatureKind } from './creatures/kinds.ts'
import type { KeeperId } from './keepers/kinds.ts'
import type { Dock } from './lease.ts'
import type { RelicId } from './relics.ts'
import type { Rig } from './rig.ts'
import type { Card } from './radio.ts'
import type { EndingId } from './script.ts'

export type HurtCause = 'fall' | 'brine' | 'gas' | 'pressure' | 'dust' | 'blast' | 'creature' | 'keeper'
export type Denied = 'slab' | 'iron' | 'stone' | 'no sonar' | 'cooldown' | 'none left' | 'no room' | 'not needed'

/**
 * Everything the simulation reports. `stepLease` returns them in order; the view, the sound and the interface
 * each turn the ones they care about into light, noise and words, and never write back.
 * Positions are in tiles, y down.
 */
export type GameEvent =
  // The Bell
  | { type: 'dug'; x: number; y: number; tile: number }
  | { type: 'ore'; x: number; y: number; ore: OreId; kept: boolean; pushedOut?: OreId }
  | { type: 'landed'; speed: number }
  | { type: 'hurt'; amount: number; cause: HurtCause }
  | { type: 'ping'; x: number; y: number; radius: number }
  | { type: 'denied'; reason: Denied }
  | { type: 'store'; store: StoreId; x: number; y: number }
  | { type: 'blast'; x: number; y: number; radius: number }
  // Things found and changed
  | { type: 'found'; what: 'casket' | 'crate' | 'offer' | 'hoard'; x: number; y: number }
  | { type: 'plate'; n: number; x: number; y: number }
  | { type: 'relic'; relic: RelicId; x: number; y: number; cue: 'hooked' | 'handed in' | 'worked'; text?: string }
  | { type: 'money'; amount: number; x: number; y: number }
  | { type: 'bought'; what: PartId | StoreId }
  | { type: 'docked'; dock: Dock; first: boolean; count: number; sold: Rig['hold']; sale: number; withheld: number; bonus: number; soundings: number }
  | { type: 'order' }
  | { type: 'undocked' }
  | { type: 'sounded'; depth: number }
  | { type: 'lift'; from: Dock; to: Dock }
  | { type: 'lost'; kind: 'towed' | 'wrecked'; count: number; fee: number }
  | { type: 'empty' }
  // Everything else that moves
  | { type: 'dust'; cue: 'loosened' | 'fell' | 'shattered'; x: number; y: number }
  /** `ore` is what a crab has just stolen. */
  | { type: 'creature'; kind: CreatureKind; cue: 'wake' | 'bite' | 'die' | 'steal' | 'creak' | 'snap' | 'open' | 'drain' | 'stunned'; x: number; y: number; ore?: OreId }
  | { type: 'keeper'; keeper: KeeperId; cue: KeeperCue; x: number; y: number }
  /** The way out below a beaten keeper: a warning, and two seconds later it is open. */
  | { type: 'hatch'; cue: 'groans' | 'opens'; x: number; y: number }
  | { type: 'said'; card: Card }
  | { type: 'note'; n: number }
  | { type: 'ending'; ending: EndingId }

/** `tell` = the eye turns amber. `slam` = something heavy hit something hard. `hit` = pink was struck. `clash` = drill on plate or drill on drill. `trick` = anything of its own. */
export type KeeperCue = 'wake' | 'settle' | 'tell' | 'attack' | 'slam' | 'open' | 'close' | 'hit' | 'clash' | 'bite' | 'inhale' | 'exhale' | 'spit' | 'trick' | 'stage' | 'letgo'
