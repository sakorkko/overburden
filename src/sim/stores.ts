import { placeAt, type StoreId } from './content.ts'
import { HALF_H } from './dive.ts'
import type { GameEvent } from './events.ts'
import type { Lease } from './lease.ts'
import { addFuel, addHull, stat } from './rig.ts'
import { explode } from './tiles.ts'
import { T, at, inside, solid, tileAt } from './world.ts'

const FLARE_SECONDS = 40
const FUSE_SECONDS = 1.1
const CHARGE_RADIUS = 2.3
const CHARGE_HARM = 12
const PATCH_SECONDS = 3
const GRAVITY = 17

/** Uses one of the things on keys 1-5. */
export function useStore(lease: Lease, id: StoreId, out: GameEvent[]) {
  const { dive: d } = lease
  const { rig } = d
  const refuse = (reason: 'none left' | 'no room' | 'not needed') => { out.push({ type: 'denied', reason }) }
  if (!rig.stores[id]) return refuse('none left')
  const x = Math.floor(d.x)
  // The first row wholly below the feet, or a falling Bell would already be past the top of the prop.
  const under = Math.ceil(d.y + HALF_H - 1e-3)
  if (id === 'prop' && (!inside(x, under) || tileAt(d.world, x, under) !== T.EMPTY)) return refuse('no room')
  if (id === 'patch' && (lease.mending > 0 || rig.hull >= stat(rig, 'hull'))) return refuse('not needed')
  if (id === 'flask' && rig.fuel >= stat(rig, 'tank')) return refuse('not needed')
  rig.stores[id]--
  if (id === 'flare') lease.flares.push({ x: d.x, y: d.y, vy: 0, t: FLARE_SECONDS })
  if (id === 'charge') lease.charges.push({ x: d.x, y: d.y, vy: 0, t: FUSE_SECONDS })
  if (id === 'prop') d.world.tiles[at(x, under)] = T.PROP
  if (id === 'patch') lease.mending = PATCH_SECONDS
  if (id === 'flask') addFuel(rig, stat(rig, 'tank') / 2)
  out.push({ type: 'store', store: id, x: d.x, y: id === 'prop' ? under : d.y })
}

/** Falls until something carries it. */
export function drop(lease: Lease, thing: { x: number; y: number; vy: number }, dt: number) {
  thing.vy = Math.min(15, thing.vy + GRAVITY * dt)
  const next = thing.y + thing.vy * dt
  const tile = tileAt(lease.dive.world, Math.floor(thing.x), Math.floor(next + 0.2))
  if (solid(tile) || tile === T.PROP) thing.vy = 0
  else thing.y = next
}

export function stepStores(lease: Lease, dt: number, out: GameEvent[]) {
  const { dive: d } = lease
  for (const thing of [...lease.flares, ...lease.charges]) {
    thing.t -= dt
    drop(lease, thing, dt)
  }
  lease.flares = lease.flares.filter(f => f.t > 0)
  const spent = lease.charges.filter(c => c.t <= 0)
  lease.charges = lease.charges.filter(c => c.t > 0)
  for (const c of spent) explode(lease, Math.floor(c.x), Math.floor(c.y), CHARGE_RADIUS, CHARGE_HARM * placeAt(c.y).harm, 'blast', out)
  if (lease.mending > 0 && d.grounded && !d.drill && Math.abs(d.vx) < 0.3) {
    lease.mending -= dt
    addHull(d.rig, (stat(d.rig, 'hull') / 3) * (dt / PATCH_SECONDS))
  }
}
