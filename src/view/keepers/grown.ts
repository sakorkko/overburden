import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector2, type Group } from 'three/webgpu'
import { min, smoothstep, uniform, uv, vec3 } from 'three/tsl'
import type { Keeper } from '../../sim/keepers/index.ts'
import type { Kit } from '../kit.ts'
import { poly, type Pen, type Relief, type Spot } from '../paint.ts'
import type { KeeperSlot } from '../slots.ts'

/** What the last three keepers are painted with. Tidewright things are grown: their outlines bend. */

/** Points along a bend from one spot to another, for `outline`, `line` and `poly`. */
export const curve = (from: Spot, a: Spot, b: Spot, to: Spot, n = 10): Spot[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n
  const s = 1 - t
  const at = (k: 0 | 1) => s * s * s * from[k] + 3 * s * s * t * a[k] + 3 * s * t * t * b[k] + t * t * t * to[k]
  return [at(0), at(1)]
})

/** Paints only inside an outline. */
export function inside(g: Pen, points: Spot[], draw: () => void) {
  g.save()
  poly(g, '#0000', ...points)
  g.clip()
  draw()
  g.restore()
}

/** Numbers from 0 to 1 that look thrown but come out the same every time. */
export function dice(i: number) {
  const v = Math.sin(i * 127.1 + 1.7) * 43758.5
  return v - Math.floor(v)
}

/** Takes the light out of the air behind a keeper: the haze of the Throat is as bright as its flesh, and pink has to mean one thing. */
export function createShade(group: Group) {
  const power = uniform(0)
  const size = uniform(new Vector2(1, 1))
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
  const edge = uv().mul(size)
  const near = min(min(edge.x, size.x.sub(edge.x)), min(edge.y, size.y.sub(edge.y)))
  material.colorNode = vec3(0.022, 0.018, 0.04)
  material.opacityNode = smoothstep(0, 1.1, near).mul(power)
  const mesh = new Mesh(new PlaneGeometry(1, 1), material)
  mesh.renderOrder = 1.5
  group.add(mesh)
  return (room: { left: number; right: number; top: number; floor: number }, strength: number) => {
    power.value = strength
    mesh.position.set((room.left + room.right) / 2, -(room.top + room.floor) / 2, 0)
    // Its soft edge lies behind the walls.
    mesh.scale.set(room.right - room.left + 1.4, room.floor - room.top + 1.4, 1)
    size.value.set(mesh.scale.x, mesh.scale.y)
  }
}

/** A slot whose art is painted one sheet a frame: these are big, and all at once would stop the game. It is drawn once all of it is there. */
export function inSlices<K extends Keeper, Name extends string>(paint: Record<Name, () => Relief>, build: (kit: Kit, art: Record<Name, Relief>) => ReturnType<KeeperSlot<K>>): KeeperSlot<K> {
  return kit => {
    const left = Object.keys(paint) as Name[]
    const art = {} as Record<Name, Relief>
    let made: ReturnType<KeeperSlot<K>> | undefined
    const prepare = () => {
      const name = left.shift()
      if (name) art[name] = paint[name]()
      else made ??= build(kit, art)
      return !!made
    }
    return {
      prepare,
      draw(k, now) {
        prepare()
        made?.draw(k, now)
      },
      react(e) { made?.react?.(e) },
    }
  }
}
