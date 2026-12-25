import { placeAt } from '../content.ts'
import { HALF_H, HALF_W, hurt, knock } from '../dive.ts'
import type { GameEvent } from '../events.ts'
import type { Lease } from '../lease.ts'
import { T, tileAt } from '../world.ts'
import type { Snapshell } from './kinds.ts'

/** Seconds of each mode, and what follows it. `shut` lasts until something comes near. */
const NEXT = { creak: 'snap', snap: 'open', open: 'spent', spent: 'shut' } as const
const SECONDS = { creak: 0.8, snap: 0.12, open: 1.5, spent: 1.5, shut: 0 } as const
/** How near the Bell's side comes to the shell before it creaks, and how far out of the wall it bites, in tiles. */
const HEARS = 0.9
const REACH = 0.6
const HARM = 7

export const createSnapshell = (id: number, x: number, y: number, face: -1 | 1): Snapshell =>
  ({ kind: 'snapshell', id, x: x + 0.5, y: y + 0.5, face, mode: 'shut', t: 0 })

/** Creaks at whatever touches it or passes its mouth, bites only there, then stands open. A prop or rock before the mouth takes the bite. */
export function stepSnapshell(lease: Lease, shell: Snapshell, dt: number, out: GameEvent[]) {
  const { dive: d, flares } = lease
  const { x, y, face } = shell
  const cue = (cue: 'creak' | 'snap' | 'open' | 'bite') => { out.push({ type: 'creature', kind: 'snapshell', cue, x, y }) }
  const mouthFree = tileAt(d.world, Math.floor(x) + face, Math.floor(y)) === T.EMPTY
  if (shell.mode === 'shut') {
    const passes = (px: number, py: number, w: number, h: number) => {
      const gap = (px - x) * face - 0.5 - w
      return mouthFree && gap > -0.1 && gap < HEARS && Math.abs(py - y) < 0.5 + h
    }
    // Pressing on it from above or behind counts too, so it never bars the way for long.
    const touches = Math.abs(d.x - x) < 0.6 + HALF_W && Math.abs(d.y - y) < 0.6 + HALF_H
    if (!touches && !passes(d.x, d.y, HALF_W, HALF_H) && !(flares.length && flares.some(f => passes(f.x, f.y, 0, 0.1)))) return
    Object.assign(shell, { mode: 'creak', t: SECONDS.creak })
    return cue('creak')
  }
  if ((shell.t -= dt) > 0) return
  shell.mode = NEXT[shell.mode]
  shell.t = SECONDS[shell.mode]
  if (shell.mode === 'open') return cue('open')
  if (shell.mode !== 'snap') return
  cue('snap')
  const gap = (d.x - x) * face - 0.5 - HALF_W
  if (!mouthFree || gap < -0.1 || gap > REACH || Math.abs(d.y - y) > 0.4 + HALF_H || d.safe > 0) return
  d.safe = 0.5
  hurt(d, HARM * placeAt(y).harm, 'creature', out)
  knock(d, face * 6, -3)
  cue('bite')
}
