import { BOTTOM, PLACES } from './content.ts'
import { lift } from './dive.ts'
import { inChamber, type Lease } from './lease.ts'

/** The Throat breathes every 40 seconds: the walls dim, it pulls down, rests with a glow, and lifts. */
export const CYCLE = { calm: 28, dim: 2, in: 4, hold: 2, out: 4 } as const
const NEXT = { calm: 'dim', dim: 'in', in: 'hold', hold: 'out', out: 'calm' } as const
/** Pull as a share of `lift`, so the jets always beat it. */
const PULL = 0.36
/** In tiles/s²; gravity is 17, so the out-breath just carries a Bell that keeps still. */
const LIFT = -20

/** Whether the breath is felt at this spot. Chambers are sheltered, and so is everything below the last lid. */
export const inBreath = (lease: Lease) => {
  const { x, y } = lease.dive
  return y > (lease.print.includes('breath') ? 2 : PLACES[4].from) && y < BOTTOM && !lease.chambers.some(c => inChamber(c, x, y))
}

export function stepBreath(lease: Lease, dt: number) {
  const { breath, dive: d } = lease
  breath.t -= dt
  if (breath.t <= 0) {
    breath.phase = NEXT[breath.phase]
    breath.t = CYCLE[breath.phase]
  }
  if (inBreath(lease)) d.windY += breath.phase === 'in' ? PULL * lift(d) : breath.phase === 'out' ? LIFT : 0
}
