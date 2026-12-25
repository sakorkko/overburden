import { CustomBlending, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, type Node } from 'three/webgpu'
import { clamp, exp, float, max, min, mix, sin, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { WORLD_H } from '../sim/content.ts'
import { clock, here, lamp } from './light.ts'
import type { Kit } from './kit.ts'
import { eye } from './mood.ts'
import { tintOf } from './paint.ts'

/**
 * THE WATER. One body of it with one level: it fills whatever is open in the rock below a row, lies in front of what stands in
 * it, and lights the walls with moving light. To use it: `const pool = createWater(kit, { ...colours })` once in a slot (that adds
 * it to the slot's group), then `pool.set(row, now)` every frame, or `pool.set(undefined, now)` while there is none.
 * It is cheap: one quad no bigger than the screen, and one sheet in the small light picture. Nothing is refracted.
 *
 * `wild` 0 is still water that glows from inside, 1 is a wall of foam on its way up.
 */
interface Kind {
  /** Just under the surface, and far below it. */
  shallow: string
  deep: string
  /** What it throws on the rock. */
  light: string
  layer: number
  /** How much of what stands in it still shows, 0 to 1. */
  clear?: number
}

/** The web of light on the bottom of a pool, 0 to about 1. */
const caustics = (p: Node<'vec2'>, speed = 1) => {
  const t = clock.mul(speed)
  const q = p.mul(1.25).add(vec2(sin(p.y.mul(1.31).add(t.mul(0.43))), sin(p.x.mul(1.13).sub(t.mul(0.37)))).mul(0.55))
  const a = sin(q.x.mul(1.9).add(sin(q.y.mul(1.4).add(t.mul(0.51))).mul(1.3))).abs()
  const b = sin(q.y.mul(2.1).add(sin(q.x.mul(1.6).sub(t.mul(0.46))).mul(1.3))).abs()
  const web = float(1).sub(min(a, b))
  // Never the same strength everywhere: it gathers and lets go.
  const gather = sin(p.x.mul(0.47).add(t.mul(0.31))).mul(sin(p.y.mul(0.41).sub(t.mul(0.23)))).mul(0.45).add(0.55)
  return web.mul(web).mul(web).mul(web).mul(gather)
}

/** Cheap churning noise, 0 to 1. */
const churn = (p: Node<'vec2'>) => {
  const q = p.add(vec2(sin(p.y.mul(1.7)), sin(p.x.mul(1.3).add(1))).mul(0.8))
  return sin(q.x.mul(2.1)).mul(sin(q.y.mul(1.9).add(sin(q.x.mul(0.7)).mul(2)))).mul(0.5).add(sin(q.x.mul(4.7).add(q.y.mul(3.1))).mul(sin(q.y.mul(5.3).sub(q.x))).mul(0.3)).add(0.5)
}

export function createWater({ group, sheet, field }: Kit, { shallow, deep, light, layer, clear = 0.45 }: Kind) {
  const level = uniform(0)
  const wild = uniform(0)
  const swell = uniform(0.03)
  const power = uniform(1)
  const p = here

  // The surface: slow swells, and when it runs wild, heaps of foam that climb over each other.
  const wave = sin(p.x.mul(0.9).add(clock.mul(1.1))).add(sin(p.x.mul(2.3).sub(clock.mul(1.7))).mul(0.45)).add(sin(p.x.mul(0.31).sub(clock.mul(0.6))).mul(0.9)).mul(swell)
  const lump = (long: number, run: number) => sin(p.x.mul(long).add(clock.mul(run)).add(sin(p.x.mul(0.37).add(clock)).mul(1.3))).abs()
  const fingers = lump(0.55, 1.3).mul(1.1).add(lump(1.3, -2.1).mul(0.5)).add(lump(3.1, 3.4).mul(0.18)).mul(wild).negate()
  const under = p.y.sub(level).sub(wave).sub(fingers).toVar()
  const rock = field.shapeAt(p).r.sub(0.5).mul(2.5).toVar()
  // It runs a little way over the edge, where wet stone shines anyway, so no dry seam shows between the two.
  const open = smoothstep(0.16, -0.05, rock)
  const wet = smoothstep(-0.02, 0.03, under).mul(open).toVar()

  const web = caustics(p)
  const depth = float(1).sub(exp(under.max(0).mul(-0.13)))
  const shafts = sin(p.x.mul(1.7).add(p.y.mul(0.55)).add(clock.mul(0.23))).mul(sin(p.x.mul(0.61).add(p.y.mul(0.2)).sub(clock.mul(0.11)))).mul(0.5).add(0.5)
  const body = mix(tintOf(shallow), tintOf(deep), depth)
    .mul(shafts.mul(exp(under.max(0).mul(-0.16))).mul(0.85).add(0.32))
    .add(tintOf(light).mul(web.mul(0.04)))
    // Brighter close to the walls: that is where the light comes back.
    .add(tintOf(light).mul(smoothstep(-0.75, 0.05, rock)).mul(0.13))
  const skin = smoothstep(0.075, 0.0, under.sub(0.03).abs())
  const glowBelow = exp(under.max(0).mul(-2.6))
  // The Bell's lamp clears the water round it.
  const lampOn = smoothstep(3.2, 1, p.distance(lamp.xy)).mul(lamp.w)
  const calm = body.mul(0.6).mul(lampOn.mul(-0.6).add(1)).mul(power).add(tintOf(light).mul(glowBelow).mul(0.35)).add(vec3(0.75, 1, 1).mul(skin).mul(1.5))
  // Foam: thick at the front, torn into streaks further down.
  const streaks = churn(vec2(p.x.mul(2.4), p.y.mul(0.7).add(clock.mul(6)))).mul(0.65).add(churn(vec2(p.x.mul(5.1), p.y.mul(1.6).add(clock.mul(9)))).mul(0.35))
  const foam = clamp(streaks.mul(1.5).sub(0.35).add(exp(under.max(0).mul(-0.55)).mul(1.25)).sub(under.mul(0.05)), 0, 1).mul(wild)
  const color = mix(calm, vec3(0.82, 0.95, 1).mul(streaks.mul(0.55).add(0.75)), foam.mul(0.92))
  const solid = mix(float(1).sub(clear).mul(lampOn.mul(-0.7).add(1)), 0.97, foam).add(skin.mul(0.3))

  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
  material.fragmentNode = vec4(color.mul(wet), clamp(solid, 0, 1).mul(wet))
  const mesh = new Mesh(new PlaneGeometry(1, 1), material)
  mesh.renderOrder = layer
  mesh.visible = false
  group.add(mesh)

  // What it throws on the rock, for about a tile into it, and a little on what hangs over the surface.
  const reach = smoothstep(1.15, -0.1, rock)
  const near = smoothstep(-2.6, 0.4, under)
  const beam = sheet(mix(tintOf(light).mul(web.mul(0.8).add(0.42)), vec3(1.0, 1.25, 1.4).mul(streaks.add(0.4)), wild).mul(reach.mul(reach)).mul(near).mul(power).mul(exp(max(under, 0).mul(-0.035))))

  return {
    /** 0 to 1, height of the waves in tiles, and how strongly it glows. */
    wild, swell, power,
    set(row: number | undefined, { row: middle }: { row: number }) {
      const top = Math.max(middle - 10, (row ?? 0) - 3)
      const bottom = Math.min(middle + 10, WORLD_H - 0.6)
      mesh.visible = beam.visible = row !== undefined && top < bottom
      if (row === undefined || !mesh.visible) return
      level.value = row
      const [from, to] = [Math.max(-60, eye.value.x - 34), Math.min(110, eye.value.x + 34)]
      mesh.position.set((from + to) / 2, -(top + bottom) / 2, 0)
      mesh.scale.set(to - from, bottom - top, 1)
    },
  }
}
