import { placeAt } from './content.ts'
import { killCreature } from './creatures/index.ts'
import { HALF_H, HALF_W, hurt } from './dive.ts'
import type { GameEvent } from './events.ts'
import type { Lease } from './lease.ts'
import { T, at, solid, tileAt } from './world.ts'

/** Seconds between losing its support and falling. */
const WAIT = 0.5
const HARM = 8

/** Loose dust: whatever was dug this step may have been holding some up. It falls, hurts what it lands on and is gone. */
export function stepDust(lease: Lease, dt: number, out: GameEvent[]) {
  const { dive: d, falling } = lease
  const loosen = (x: number, y: number) => {
    if (tileAt(d.world, x, y) !== T.DUST || falling.some(f => f.wait > 0 && Math.floor(f.x) === x && Math.floor(f.y) === y)) return
    falling.push({ x: x + 0.5, y: y + 0.5, vy: 0, wait: WAIT })
    out.push({ type: 'dust', cue: 'loosened', x: x + 0.5, y: y + 0.5 })
  }
  for (const e of [...out]) if (e.type === 'dug') loosen(e.x, e.y - 1)

  for (const f of falling) {
    const x = Math.floor(f.x)
    if (f.wait > 0) {
      f.wait -= dt
      // Drilled or blown up while it was still hanging.
      if (tileAt(d.world, x, Math.floor(f.y)) !== T.DUST) f.wait = NaN
      else if (f.wait <= 0) {
        d.world.tiles[at(x, Math.floor(f.y))] = T.EMPTY
        out.push({ type: 'dust', cue: 'fell', x: f.x, y: f.y })
        loosen(x, Math.floor(f.y) - 1)
      }
      continue
    }
    f.vy = Math.min(15, f.vy + 17 * dt)
    f.y += f.vy * dt
    const onBell = Math.abs(d.x - f.x) < 0.45 + HALF_W && Math.abs(d.y - f.y) < 0.45 + HALF_H
    if (onBell) hurt(d, HARM * placeAt(f.y).harm, 'dust', out)
    for (const c of lease.creatures.filter(c => c.kind !== 'snapshell' && Math.hypot(c.x - f.x, c.y - f.y) < 0.8)) killCreature(lease, c, out)
    const under = tileAt(d.world, x, Math.floor(f.y + 0.5))
    if (!onBell && !solid(under) && under !== T.PROP) continue
    out.push({ type: 'dust', cue: 'shattered', x: f.x, y: f.y })
    f.wait = NaN
  }
  lease.falling = falling.filter(f => !Number.isNaN(f.wait))
}
