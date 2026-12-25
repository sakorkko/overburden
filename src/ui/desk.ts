import { KEEPER_INFO, type KeeperId } from '../sim/keepers/kinds.ts'
import type { Lease } from '../sim/lease.ts'
import type { EndingId } from '../sim/script.ts'
import type { Game } from '../app.ts'
import type { Book } from './book.ts'
import type { Screens } from './screens.ts'

/** What every screen is handed: the game to act on, the pile of screens it lies on, and the logbook. */
export interface Desk { game: Game; screens: Screens; book: Book }

/** Dollars, short enough to print however rich somebody gets. */
export const money = (n: number) => {
  const whole = Math.round(Math.abs(n))
  if (whole >= 1e15) return 'a great deal'
  const digits = whole < 1e9 ? whole.toLocaleString('en-US') : `${(whole / 1e9).toLocaleString('en-US', { maximumFractionDigits: 2 })} bn`
  return `${n < 0 ? '-' : ''}$${digits}`
}

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** Hours and minutes, as a time clock would print them. */
export const clockTime = (seconds: number) => `${Math.floor(seconds / 3600)} h ${String(Math.floor(seconds / 60) % 60).padStart(2, '0')} min`

/** The number on the form: a lease signed after ringing the sea up is No. 10 over again. */
export const leaseNo = ({ number, after }: { number: number; after?: EndingId | undefined }) => `No. ${after === 'ring' ? '10, renewed' : number + 9}`

/** The last keeper is whoever leased the plot before: Bell Nine at first, then the player's own old Bell. */
export const keeperName = (lease: Lease, kind: KeeperId) => kind === 'bell' && lease.number > 1 ? `Bell ${lease.calledBefore}` : KEEPER_INFO[kind].name
