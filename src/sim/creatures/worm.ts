import { placeIndexAt } from '../content.ts'
import { hurt } from '../dive.ts'
import type { GameEvent } from '../events.ts'
import type { Lease } from '../lease.ts'
import type { Worm } from './kinds.ts'
import { crawl } from './tunnels.ts'

const SEGMENT = 0.2
const SEGMENTS = 9

export const createWorm = (id: number, x: number, y: number): Worm => ({
  kind: 'worm', id, x: x + 0.5, y: y + 0.5, tx: x, ty: y, mode: 'asleep', t: 0,
  trail: Array.from({ length: SEGMENTS }, (_, n) => ({ x: x + 0.5 + Math.cos(n * 0.9) * 0.22, y: y + 0.62 + Math.sin(n * 0.9) * 0.16 })),
})

/** Runs one that is awake. `calm` keeps it off a Bell that is docked or fighting a keeper. */
export function stepWorm(lease: Lease, worm: Worm, dt: number, calm: boolean, out: GameEvent[]) {
  const { dive: d } = lease
  worm.t -= dt
  if (worm.mode !== 'hunt' && worm.t <= 0) worm.mode = 'hunt'
  if (calm && worm.mode === 'hunt') Object.assign(worm, { mode: 'retreat', t: 0.5 })
  if (worm.mode === 'stun') return
  crawl(lease, worm, (worm.mode === 'retreat' ? 5 : 3.4 + 0.5 * placeIndexAt(worm.ty)) * dt, worm.mode === 'retreat')
  const neck = worm.trail[0]!
  if (Math.hypot(worm.x - neck.x, worm.y - neck.y) > SEGMENT) {
    worm.trail.pop()
    worm.trail.unshift({ x: worm.x, y: worm.y })
  }
  if (worm.mode !== 'hunt' || Math.hypot(worm.x - d.x, worm.y - d.y) > 0.6) return
  worm.mode = 'retreat'
  worm.t = 1.6
  if (d.safe > 0) return
  d.safe = 0.5
  hurt(d, 3 + worm.ty * 0.07, 'creature', out)
  out.push({ type: 'creature', kind: 'worm', cue: 'bite', x: worm.x, y: worm.y })
}
