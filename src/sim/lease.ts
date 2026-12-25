import { BOTTOM, DOCK_X, LIDS, WORLD_W, type OreId, type StoreId } from './content.ts'
import type { Creature, Hoard } from './creatures/kinds.ts'
import { HALF_H, createDive, type Dive } from './dive.ts'
import type { Ruin } from './ground.ts'
import type { Keeper } from './keepers/index.ts'
import { createRadio, type Radio } from './radio.ts'
import { RELIC_IDS, type RelicId } from './relics.ts'
import { holdCount, stat, storeById, type Rig } from './rig.ts'
import { DOCK_NAMES, type EndingId, type FinePrintId } from './script.ts'
import { T, at, rng } from './world.ts'
import { digPlot } from './worldgen.ts'

/** What is chosen when a lease is signed. The plot is rebuilt from this, so a save only stores what changed. */
export interface Signing {
  seed: number
  /** 1 for the first lease; every later one is tougher. */
  number: number
  terms: 'standard' | 'gentle'
  print: FinePrintId[]
  /** How the lease before this one ended; undefined on the first. */
  after: EndingId | undefined
  /** The relic brought along. */
  kept: RelicId | undefined
  /** Plates (0-9) already in the logbook when it was signed; those are not buried again. */
  known: number[]
  /** What Quill called you on the lease before. */
  calledBefore: string | undefined
}

/** One lease: a plot, what has been done to it, and everything alive in it. */
export interface Lease extends Signing {
  /** Seconds played. */
  clock: number
  dive: Dive
  /** The five chambers on the lids, then the hall. */
  chambers: Chamber[]
  /** Low Water Dock first, then the pump in each of the five chambers. */
  docks: Dock[]
  /** The last dock landed on: where a tow goes. */
  home: Dock
  docked: Dock | undefined
  creatures: Creature[]
  /** In the burrows, and where a thief was killed. */
  hoards: Hoard[]
  crate: Crate | undefined
  hooks: RelicId[]
  /** Relics not offered yet, shuffled. */
  deck: RelicId[]
  /** Relics unhooked for another one: handed in, and never offered again this lease. */
  gone: RelicId[]
  /** What stands in a chamber once its keeper has let go, or lies in a casket just opened, until the player decides. */
  offers: Offer[]
  plates: Plate[]
  /** What the caves and ruins look like, for the view: see `ground.ts`. */
  ruins: Ruin[]
  flares: { x: number; y: number; vy: number; t: number }[]
  /** Lit charges. `t` is what is left of the fuse. */
  charges: { x: number; y: number; vy: number; t: number }[]
  /** Loose dust on its way down. */
  falling: { x: number; y: number; vy: number; wait: number }[]
  order: Order | undefined
  /** Tar patch at work: seconds left. */
  mending: number
  streak: { ore: OreId | undefined; n: number }
  /** The Dead Hand's Latch can still go off. */
  latch: boolean
  breath: { phase: 'calm' | 'dim' | 'in' | 'hold' | 'out'; t: number }
  radio: Radio
  deepest: number
  /** Soundings the Trust has paid for, and those taken so far: what lies between is paid at the next landing, or lost with a tow. */
  soundings: { paid: number; taken: number }
  stats: { trips: number; ore: number; earned: number; lost: number }
  /** `joust`: lost below the last lid, which only costs the attempt. */
  loss: { kind: 'towed' | 'wrecked'; t: number; moved: boolean; joust: boolean } | undefined
  ride: { from: Dock; to: Dock; t: number; seconds: number } | undefined
  finale: Finale
  /** The last open spot outside every chamber: where a crate goes when the Bell is lost inside one. */
  outside: { x: number; y: number }
  /** Stores aboard on passing the last lid: a loss below it gives them back. */
  ante: Rig['stores'] | undefined
  /** Seconds until the next complaint about a tile that will not budge. */
  nag: number
  /** Derived: what one dollar of ore pays, the size of a good haul against the first lease's, how full the hold is (0-1),
   *  and what Quill calls you now and called you last time. */
  pay: number
  scale: number
  load: number
  called: string
  calledBefore: string
}

/** `floor` is the row the Bell stands on. The deck covers two tiles either side of `x`. */
export interface Dock { index: number; x: number; floor: number; name: string; chamber: Chamber | undefined; visited: boolean }
export interface Crate { x: number; y: number; hold: Rig['hold'] }
export interface Offer { x: number; y: number; relics: RelicId[]; from: 'casket' | 'keeper' }
/** `buried` plates are `T.PLATE` tiles, the others hang on a pump. */
export interface Plate { n: number; x: number; y: number; buried: boolean; found: boolean }
/** `share` is the bonus as a part of what the ordered ore sells for, `bonus` the same in dollars. */
export interface Order { ore: OreId; n: number; share: number; bonus: number }

/** An open chamber standing on a lid. The sixth is the hall below, with Bell Nine in it. */
export interface Chamber {
  index: number
  left: number
  right: number
  top: number
  floor: number
  /** First of the HATCH columns that open once its keeper has let go. */
  hatch: number
  /** Seconds until the hatch opens, once something has set it going. See `stepHatch`. */
  opensIn: number | undefined
  open: boolean
  /** Set once the player has touched this lid and been shown which way the chamber lies. */
  told: boolean
  keeper: Keeper
}
export const HATCH = 3

/**
 * The end of the game. `locked`: Bell Nine not met. `wheel`: the choice is open. `ringing`: `notes` of ten have been rung.
 * `climb`: the camera rises through the mine, `t` seconds in.
 */
export interface Finale {
  stage: 'locked' | 'wheel' | 'ringing' | 'climb' | 'done'
  /** Pell stopped fighting, or has been shown all ten marks since. */
  truce: boolean
  ending: EndingId | undefined
  notes: number
  t: number
}
export const WHEEL = { x: DOCK_X, floor: BOTTOM + 27 }

const NUMBERS = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty']
/** After ringing the sea up you stay Ten; otherwise you are the number on the form. */
export const callsYou = ({ number, after }: { number: number; after?: EndingId | undefined }) => after === 'ring' ? 'Ten' : NUMBERS[number - 1] ?? `Number ${number + 9}`

/** How much harder everything hits, and how much more keepers take, on this lease. From the fourth on only the fine print goes on growing: past that the fights stop being fun. */
export const toughness = (number: number) => 1 + 0.25 * Math.min(number - 1, 3)

export function createLease(signing: Signing): Lease {
  const later = signing.number > 1
  const rand = rng(signing.seed ^ 0x51ab)
  const plot = digPlot(signing, rand)
  const dive = createDive({ tiles: plot.tiles, seen: new Uint8Array(plot.tiles.length), rooms: plot.rooms }, later ? 1 : 0)
  dive.world.seen.fill(1, 0, WORLD_W)
  dive.harm = toughness(signing.number) * (signing.terms === 'gentle' ? 0.5 : 1)
  const surface: Dock = { index: 0, x: DOCK_X, floor: 0, name: DOCK_NAMES[0], chamber: undefined, visited: true }
  const docks = [surface, ...plot.chambers.slice(0, LIDS.length).map((c, i): Dock => ({ index: i + 1, x: c.left + 3, floor: c.floor, name: DOCK_NAMES[i + 1]!, chamber: c, visited: false }))]
  const deck = RELIC_IDS.filter(id => id !== signing.kept).map(id => ({ id, r: rand() })).sort((a, b) => a.r - b.r).map(e => e.id)
  const hung = docks.slice(1).map((dock, i): Plate => ({ n: i * 2 + 1, x: dock.x + 3, y: dock.floor - 1, buried: false, found: false }))
  return {
    ...signing,
    clock: 0, dive, chambers: plot.chambers, ruins: plot.ruins, docks, home: surface, docked: surface, creatures: plot.creatures, hoards: plot.hoards, crate: undefined,
    hooks: signing.kept ? [signing.kept] : [], deck, gone: [], offers: [], plates: [...plot.plates, ...hung].filter(p => !signing.known.includes(p.n)),
    flares: [], charges: [], falling: [], order: undefined, mending: 0, streak: { ore: undefined, n: 0 }, latch: true,
    breath: { phase: 'calm', t: 30 }, radio: createRadio(), deepest: 0, soundings: { paid: 0, taken: 0 },
    stats: { trips: 0, ore: 0, earned: 0, lost: 0 },
    loss: undefined, ride: undefined, finale: { stage: 'locked', truce: false, ending: undefined, notes: 0, t: 0 },
    outside: { x: dive.x, y: dive.y }, ante: undefined, nag: 0,
    pay: (later ? 2 : 1) * (1 + 0.15 * signing.print.length), scale: later ? 2 : 1, load: 0,
    called: callsYou(signing), calledBefore: signing.calledBefore ?? callsYou({ number: Math.max(1, signing.number - 1) }),
  }
}

export const isOpen = (dock: Dock) => dock.chamber?.open ?? true
/** Later leases sell everything from the start. */
export const onSale = (lease: Lease, id: StoreId) => lease.number > 1 || isOpen(lease.docks[storeById(id).dock]!)
export const inChamber = (c: Chamber, x: number, y: number) => x > c.left && x < c.right && y > c.top && y < c.floor
export const chamberAt = (lease: Lease, x: number, y: number) => lease.chambers.find(c => inChamber(c, x, y))
/** The chamber whose keeper is awake right now. */
export const fightIn = (lease: Lease) => lease.chambers.find(c => c.keeper.awake)
export const hasRelic = (lease: Lease, id: RelicId) => lease.hooks.includes(id)

export function dockUnder({ dive, docks }: Lease) {
  const { x, y, grounded, drill } = dive
  if (!grounded || drill) return undefined
  return docks.find(k => isOpen(k) && Math.abs(x - k.x) < 2 && Math.abs(y + HALF_H - k.floor) < 0.05)
}

/** Clears the way down through a chamber's floor. */
export function openHatch(lease: Lease, c: Chamber) {
  const { tiles, seen } = lease.dive.world
  for (let x = c.hatch; x < c.hatch + HATCH; x++) {
    tiles[at(x, c.floor)] = T.EMPTY
    seen[at(x, c.floor)] = 1
  }
}

/** Marks in the logbook plus those found on this lease. */
export const marks = (lease: Lease) => 10 - lease.plates.filter(p => !p.found).length
/** Whether mark `n` is on the wall of this Bell. */
export const hasMark = (lease: Lease, n: number) => !lease.plates.some(p => p.n === n && !p.found)

export const updateLoad = (lease: Lease) => { lease.load = holdCount(lease.dive.rig.hold) / stat(lease.dive.rig, 'hold') }
