/** The recorded sounds: `samples/<name>.ogg`. */
const FILES = import.meta.glob<string>('./samples/*.ogg', { query: '?url&no-inline', import: 'default', eager: true })

/** Heard in the first minute of any lease, and so fetched before anything else. */
const BELL = ['drill-stone', 'jets', 'treads', 'break-stone', 'land', 'dust-slip', 'dust-burst', 'blast', 'creak', 'coins'] as const
/** What each place needs, its ambience and its own rock first. The last is the hall, and the ends of the game. */
const PLACES = [
  ['amb-flats', 'amb-surface', 'hound-growl', 'hound-charge', 'hound-crash', 'worm-wake', 'worm-die'],
  ['amb-reef', 'drill-shell', 'break-shell', 'clam-open', 'clam-inhale', 'clam-choke', 'clam-shut', 'snap-creak', 'snap-shut', 'crab', 'crab-grab'],
  ['amb-wrecks', 'drill-metal', 'break-metal', 'crabship-dig', 'crabship-burst', 'crabship-shriek'],
  ['amb-brine', 'drill-crystal', 'break-crystal', 'trunks-groan', 'trunks-slurp', 'trunks-tear', 'jelly-pop'],
  ['amb-throat', 'drill-flesh', 'break-flesh', 'cork-moan', 'cork-in', 'cork-out', 'cork-land'],
  ['amb-hall', 'oldbell', 'oldbell-rush', 'oldbell-ram', 'amb-surface'],
] as const
const REST = ['brine', 'gas', 'lift', 'pump-start'] as const
export type ClipId = (typeof BELL)[number] | (typeof PLACES)[number][number] | (typeof REST)[number]

const ORDER: readonly ClipId[] = [...REST, ...PLACES.flat().filter(id => !id.startsWith('amb-'))]
const LINES = 3

/** Fetches the clips behind the game's back, a few at a time: the Bell's, then those for where the player is and is heading, then the rest. */
export function createClips(ctx: BaseAudioContext) {
  const held = new Map<ClipId, AudioBuffer>()
  const asked = new Set<ClipId>()
  let near: readonly ClipId[] = PLACES[0]
  let busy = 0

  const work = async () => {
    busy++
    for (let id; (id = [...BELL, ...near, ...ORDER].find(id => !asked.has(id)));) {
      asked.add(id)
      try {
        const answer = await fetch(FILES[`./samples/${id}.ogg`]!, { priority: 'low' })
        const clip = await ctx.decodeAudioData(await answer.arrayBuffer())
        // Not one that was left behind while it loaded.
        if (asked.has(id)) held.set(id, clip)
      } catch {
        // Offline, or a browser that cannot read the format: the written sound goes on standing in.
      }
    }
    busy--
  }
  const hurry = () => { for (let i = busy; i < LINES; i++) void work() }
  hurry()

  return {
    get: (id: ClipId) => held.get(id),

    /** Call on reaching a place: its clips and the next one's jump the queue, and the ambiences left behind are let go, for they are long. */
    approach(place: number) {
      near = [...PLACES[place]!, ...(PLACES[place + 1] ?? [])]
      for (const id of asked) {
        if (!id.startsWith('amb-') || near.includes(id)) continue
        held.delete(id)
        asked.delete(id)
      }
      hurry()
    },
  }
}
