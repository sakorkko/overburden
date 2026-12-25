import type { Game } from '../app.ts'
import { shelf } from '../shelf.ts'
import type { GameEvent } from '../sim/events.ts'
import { KEEPER_IDS, type KeeperId } from '../sim/keepers/kinds.ts'
import { marks, type Lease } from '../sim/lease.ts'
import { RELIC_IDS, type RelicId } from '../sim/relics.ts'
import { CHOICES, DEPTH_LINES, FINE_PRINT, LINES, type EndingId, type FinePrintId, type LineId } from '../sim/script.ts'

const KEY = 'overburden.logbook.v1'
const LINE_IDS = Object.keys(LINES) as LineId[]

/** One lease that is over. `endings` is empty for one that was torn up. */
export interface PastLease {
  seed: number
  number: number
  /** How the lease before it ended; missing on the first and in older logbooks. */
  after?: EndingId | undefined
  /** The one seen last comes last. */
  endings: EndingId[]
  seconds: number
  deepest: number
  ore: number
  earned: number
  lost: number
  marks: number
  hooks: RelicId[]
  print: FinePrintId[]
}
interface Pages {
  plates: number[]
  radio: LineId[]
  /** Radio lines Quill never got round to saying. */
  unsent: LineId[]
  relics: RelicId[]
  keepers: KeeperId[]
  leases: PastLease[]
  /** Key hints that have done their work. */
  learnt: string[]
}

const blank = (): Pages => ({ plates: [], radio: [], unsent: [], relics: [], keepers: [], leases: [], learnt: [] })

const isPastLease = (lease: unknown): lease is PastLease => {
  if (typeof lease !== 'object' || lease === null) return false
  const field = new Map<string, unknown>(Object.entries(lease))
  const every = (key: string, known: readonly string[]) => {
    const value = field.get(key)
    return Array.isArray(value) && value.every(id => known.includes(id))
  }
  return ['seed', 'number', 'seconds', 'deepest', 'ore', 'earned', 'lost', 'marks'].every(key => Number.isFinite(field.get(key)))
    && every('endings', Object.keys(CHOICES)) && every('hooks', RELIC_IDS) && every('print', Object.keys(FINE_PRINT))
}

/** Keeps only what makes sense, so a damaged logbook loses pages and never the game. */
function load(): Pages {
  try {
    const stored: unknown = JSON.parse(shelf.read(KEY) ?? '{}')
    if (typeof stored !== 'object' || stored === null) return blank()
    const list = (key: keyof Pages): unknown[] => {
      const value = new Map<string, unknown>(Object.entries(stored)).get(key)
      return Array.isArray(value) ? value : []
    }
    // In the order they were written down.
    const known = <Id extends string | number>(key: keyof Pages, ids: readonly Id[]) => [...new Set(list(key).flatMap(id => ids.find(one => one === id) ?? []))]
    return {
      plates: known('plates', [...Array(10).keys()]), radio: known('radio', LINE_IDS), unsent: known('unsent', LINE_IDS),
      relics: known('relics', RELIC_IDS), keepers: known('keepers', KEEPER_IDS),
      leases: list('leases').filter(isPastLease), learnt: list('learnt').filter(id => typeof id === 'string'),
    }
  } catch {
    return blank()
  }
}

/** The logbook: everything the player has read, heard and finished, across leases. */
export function createBook(game: Game) {
  const pages = load()
  const save = () => shelf.keep(KEY, pages)
  const add = <Item>(list: Item[], item: Item) => {
    if (list.includes(item)) return
    list.push(item)
    save()
  }
  const summary = (lease: Lease): PastLease => ({
    seed: lease.seed, number: lease.number, after: lease.after, endings: [], seconds: Math.round(lease.clock), deepest: Math.round(lease.deepest),
    ore: lease.stats.ore, earned: lease.stats.earned, lost: lease.stats.lost, marks: marks(lease), hooks: [...lease.hooks], print: [...lease.print],
  })
  /** The entry of the present lease, if one of its endings has been seen. */
  const entry = () => pages.leases.find(past => past.seed === game.lease.seed && past.number === game.lease.number)

  return {
    pages, summary,
    /** The last lease that was seen through to an ending: what the next one follows on from. */
    get last() { return pages.leases.findLast(past => past.endings.length > 0) },
    learn: (hint: string) => add(pages.learnt, hint),
    /** Relics that have been laid out for a decision. */
    see(relics: readonly RelicId[]) { for (const id of relics) add(pages.relics, id) },
    /** A lease goes on after its ending: brings its entry up to date, for whoever is about to read it. */
    update() {
      const past = entry()
      if (past) Object.assign(past, { ...summary(game.lease), endings: past.endings })
    },
    /** The present lease is about to be torn up for a new one. */
    tearUp() {
      const { lease } = game
      if (!entry() && lease.clock >= 60) pages.leases.push(summary(lease))
      save()
    },
    /** Lease No. 10 signed afresh: the same plates lie in the ground again, so they are not in the book. */
    startOver() {
      Object.assign(pages, { plates: [], radio: [], unsent: [] })
      save()
    },
    react(e: GameEvent) {
      const { lease } = game
      const { radio } = lease
      if (e.type === 'plate') add(pages.plates, e.n)
      if (e.type === 'said') {
        const line = LINE_IDS.find(id => LINES[id][0]!.text.replaceAll('{n}', lease.called).replaceAll('{last}', lease.calledBefore) === e.card.text)
        if (line) add(pages.radio, line)
      }
      if (e.type === 'keeper' && e.cue === 'wake') add(pages.keepers, e.keeper)
      if (e.type === 'keeper' && e.cue === 'letgo') {
        for (const { line } of DEPTH_LINES) if (radio.heard.has(line) && !radio.queue.includes(line) && !pages.radio.includes(line)) add(pages.unsent, line)
      }
      if (e.type === 'ending') {
        const past = entry()
        if (past) pages.leases.splice(pages.leases.indexOf(past), 1)
        pages.leases.push({ ...summary(lease), endings: [...(past?.endings ?? []).filter(id => id !== e.ending), e.ending] })
        save()
      }
    },
  }
}
export type Book = ReturnType<typeof createBook>
