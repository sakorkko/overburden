import type { GameEvent } from './events.ts'
import type { Lease } from './lease.ts'
import { LINES, type LineId } from './script.ts'

/** One caption. */
export interface Card { from: 'Quill' | 'Pell'; text: string }

/** What is being said and what is waiting. `heard` is every line already played or dropped on this lease. */
export interface Radio {
  queue: LineId[]
  now: Card | undefined
  /** The line `now` is a card of. */
  line: LineId | undefined
  /** Cards of the current line still to come, and seconds the present one stays. */
  rest: Card[]
  t: number
  heard: Set<LineId>
}

export const createRadio = (): Radio => ({ queue: [], now: undefined, line: undefined, rest: [], t: 0, heard: new Set() })

/** Seconds a card stays: long enough to read it twice. */
const reading = (text: string) => 1.2 + text.split(' ').length * 0.42
const GAP = 0.7

/** Queues a line unless it has been said. `first` jumps the queue, for what cannot wait. */
export function say(radio: Radio, line: LineId, first = false) {
  if (radio.heard.has(line)) return
  radio.heard.add(line)
  if (first) radio.queue.unshift(line)
  else radio.queue.push(line)
}

/** `quiet` holds back the next line, never the one being said: nobody reads during a fight or on a dying hull. */
export function stepRadio(lease: Lease, dt: number, quiet: boolean, out: GameEvent[]) {
  const { radio } = lease
  radio.t -= dt
  if (radio.t > 0) return
  let next = radio.rest.shift()
  if (!next) {
    if (radio.now) {
      radio.now = undefined
      radio.t = GAP
      return
    }
    if (quiet) return
    const line = radio.queue.shift()
    if (!line) return
    const [first, ...rest] = LINES[line]
    next = first!
    radio.line = line
    radio.rest = [...rest]
  }
  radio.now = { from: next.from, text: next.text.replaceAll('{n}', lease.called).replaceAll('{last}', lease.calledBefore) }
  radio.t = reading(next.text)
  out.push({ type: 'said', card: radio.now })
}
