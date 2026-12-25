import { shelf } from '../shelf.ts'
import { PART_IDS, PARTS, WORLD_H, WORLD_W } from './content.ts'
import { CREATURE_MODES } from './creatures/kinds.ts'
import { HALF_H, placeBell } from './dive.ts'
import { createLease, openHatch, type Lease, type Signing } from './lease.ts'
import { RELICS } from './relics.ts'
import { ENDINGS, FINE_PRINT, LINES, type LineId } from './script.ts'
import { stat } from './rig.ts'
import { T, at, solid, tileAt } from './world.ts'

export const LEASE_KEY = 'overburden.lease.v3'
const TILES = WORLD_W * WORLD_H

const pack = (on: (i: number) => boolean) => {
  const bytes = new Uint8Array(TILES / 8)
  for (let i = 0; i < TILES; i++) if (on(i)) bytes[i >> 3]! |= 1 << (i & 7)
  return btoa(String.fromCharCode(...bytes))
}

const unpack = (text: string, each: (i: number) => void) => {
  const bytes = atob(text)
  if (bytes.length !== TILES / 8) throw new Error('wrong map size')
  for (let i = 0; i < TILES; i++) if (bytes.charCodeAt(i >> 3) & (1 << (i & 7))) each(i)
}

/** Fields stored as they are. The plot is rebuilt from the signing, so only what changed in it is kept. */
const PLAIN = ['clock', 'creatures', 'hoards', 'crate', 'hooks', 'deck', 'gone', 'offers', 'order', 'streak', 'latch', 'deepest', 'soundings', 'stats', 'finale', 'outside', 'ante', 'mending', 'flares', 'charges', 'falling'] as const

function toSave(lease: Lease) {
  const { dive: d, radio } = lease
  const { seed, number, terms, print, after, kept, known, calledBefore } = lease
  // A tow, a ride or an ending in progress is stored as already over. A lost joust is stored where the Bell is, ready for another try.
  const resting = !!lease.ride || (!!lease.loss && !lease.loss.joust)
  return {
    signing: { seed, number, terms, print, after, kept, known, calledBefore },
    dug: pack(i => d.world.tiles[i] === T.EMPTY), seen: pack(i => d.world.seen[i] === 1),
    props: [...d.world.tiles.keys()].filter(i => d.world.tiles[i] === T.PROP),
    // Paid for once: whoever comes back to a wreck finds it mended.
    rig: lease.loss ? { ...d.rig, fuel: stat(d.rig, 'tank'), hull: stat(d.rig, 'hull') } : d.rig,
    x: resting ? lease.home.x : (d.drill?.fromX ?? d.x), y: resting ? lease.home.floor - HALF_H : (d.drill?.fromY ?? d.y),
    home: lease.home.index, visited: lease.docks.map(k => k.visited),
    chambers: lease.chambers.map(c => ({ open: c.open, told: c.told, opensIn: c.opensIn, beaten: c.keeper.beaten, hp: c.keeper.hp, x: c.keeper.x, y: c.keeper.y })),
    found: lease.plates.filter(p => p.found).map(p => p.n),
    heard: [...radio.heard],
    // A line cut short is said again from its start; the last words of an ending belong to that ending.
    queue: lease.finale.ending ? [] : radio.now && radio.line ? [radio.line, ...radio.queue] : radio.queue,
    lease: {
      ...Object.fromEntries(PLAIN.map(key => [key, lease[key]])) as Pick<Lease, (typeof PLAIN)[number]>,
      ...(lease.loss && { flares: [], charges: [], mending: 0 }),
    },
  }
}
type Save = ReturnType<typeof toSave>

/** False when the browser would not keep it. */
export const saveLease = (lease: Lease) => shelf.keep(LEASE_KEY, toSave(lease))

/** The stored lease; undefined when there is none, 'unreadable' when there is one but it makes no sense. */
export function loadLease(): Lease | 'unreadable' | undefined {
  const text = shelf.read(LEASE_KEY)
  if (text === null) return undefined
  try {
    return fromSave(JSON.parse(text))
  } catch {
    return 'unreadable'
  }
}

/** Whether `value` has all that `model` has, each of the same type and every number a real one. What a list holds is not looked at. */
const like = (model: unknown, value: unknown): boolean => {
  if (typeof model === 'number') return Number.isFinite(value)
  if (typeof model !== 'object' || model === null) return model === undefined || typeof value === typeof model
  if (typeof value !== 'object' || value === null || Array.isArray(value) !== Array.isArray(model)) return false
  const parts = new Map<string, unknown>(Object.entries(value))
  return Array.isArray(model) || Object.entries(model).every(([key, part]) => like(part, parts.get(key)))
}

/** Throws on what later steps would choke on. A number that is only absurd, which takes an edit by hand, is let through. */
function fromSave(save: Save): Lease {
  const signing: Signing = save.signing
  const check = (ok: boolean, what: string) => { if (!ok) throw new Error(`bad ${what}`) }
  const relicsKnown = (ids: readonly string[]) => ids.every(id => id in RELICS)
  const spots = (list: readonly unknown[]) => list.every(spot => like({ x: 0, y: 0 }, spot))
  check(like({ seed: 0, number: 0, terms: '', print: [], known: [] }, signing) && signing.print.every(id => id in FINE_PRINT), 'signing')
  check((!signing.after || signing.after in ENDINGS) && (!signing.kept || signing.kept in RELICS), 'signing')
  const lease = createLease(signing)
  const { dive: d } = lease
  check(like({ rig: d.rig, x: 0, y: 0 }, save), 'rig')
  for (const part of PART_IDS) check(PARTS[part].values[save.rig.levels[part]] !== undefined, part)
  // Older saves do not have these four.
  const { mending = 0, flares = [], charges = [], falling = [] } = save.lease
  const rest = { ...save.lease, mending, flares, charges, falling }
  for (const key of PLAIN) check(like(lease[key], rest[key]), key)
  check(rest.crate === undefined || like({ x: 0, y: 0, hold: d.rig.hold }, rest.crate), 'crate')
  check(rest.ante === undefined || like(d.rig.stores, rest.ante), 'ante')
  check(rest.order === undefined || (rest.order.ore in d.rig.hold && like({ n: 0, share: 0, bonus: 0 }, rest.order)), 'order')
  check(relicsKnown(rest.hooks) && relicsKnown(rest.deck) && relicsKnown(rest.gone) && spots(rest.offers) && rest.offers.every(o => relicsKnown(o.relics)), 'relics')
  check(rest.creatures.every(c => c.kind in CREATURE_MODES && CREATURE_MODES[c.kind].some(mode => mode === c.mode) && like(lease.creatures.find(born => born.kind === c.kind), c)), 'creatures')
  const oresKnown = (ids: readonly string[]) => ids.every(id => id in d.rig.hold)
  check(rest.creatures.every(c => c.kind === 'worm' ? c.trail.length > 0 && spots(c.trail) : c.kind !== 'crab' || (spots(c.path) && oresKnown(c.loot))), 'creatures')
  check(rest.hoards.every(h => like({ x: 0, y: 0, vy: 0 }, h) && oresKnown(h.ores)), 'hoards')
  check([...rest.flares, ...rest.charges].every(f => like({ x: 0, y: 0, vy: 0, t: 0 }, f)) && rest.falling.every(f => like({ x: 0, y: 0, vy: 0, wait: 0 }, f)), 'things in the air')

  Object.assign(d.rig, save.rig)
  Object.assign(lease, rest)
  unpack(save.dug, i => { d.world.tiles[i] = T.EMPTY })
  unpack(save.seen, i => { d.world.seen[i] = 1 })
  lease.chambers.forEach((c, i) => {
    const was = save.chambers[i]!
    check([was.opensIn, was.hp, was.x, was.y].every(n => n === undefined || Number.isFinite(n)), 'chamber')
    Object.assign(c, { open: was.open, told: was.told, opensIn: was.opensIn })
    if (was.beaten) {
      // Older saves do not say where it lay down.
      const { keeper } = c
      Object.assign(keeper, { beaten: true, hp: was.hp ?? 0, x: was.x ?? keeper.x, y: was.y ?? keeper.y })
      keeper.rest()
    }
    if (d.world.tiles[at(c.hatch, c.floor)] === T.EMPTY) openHatch(lease, c)
  })
  // After the hatches, for one may stand in an open hatch.
  for (const i of save.props) d.world.tiles[i] = T.PROP
  lease.docks.forEach((k, i) => { k.visited = save.visited[i] === true })
  for (const p of lease.plates) p.found = save.found.includes(p.n)
  const isLine = (id: string): id is LineId => id in LINES
  lease.radio.heard = new Set(save.heard.filter(isLine))
  lease.radio.queue = save.queue.filter(isLine)
  if (lease.finale.stage !== 'locked') Object.assign(lease.finale, { stage: 'wheel', ending: undefined, notes: 0, t: 0 })

  const home = lease.docks[save.home]
  check(!!home, 'dock')
  lease.home = home!
  lease.docked = undefined
  placeBell(d, save.x, save.y + HALF_H)
  d.grounded = false
  if (solid(tileAt(d.world, Math.floor(save.x), Math.floor(save.y)))) placeBell(d, home!.x, home!.floor)
  return lease
}
