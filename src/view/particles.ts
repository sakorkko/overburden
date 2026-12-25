import { BufferAttribute, Color, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, type Node } from 'three/webgpu'
import { attribute, clamp, cos, dot, float, floor, fract, fwidth, max, mix, normalize, positionGeometry, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { damp } from '../loop.ts'
import { LAMP_COLOR, ambient, beam, here, lightAt, sunlight } from './light.ts'

const MAX = 1100
/** Chips are lit scraps with weight, dust is lit haze, sparks give light instead of taking it. */
const KIND = { chip: 0, dust: 1, spark: 2 }

export interface Puff {
  kind: keyof typeof KIND
  x: number; y: number; vx: number; vy: number
  size: number; life: number; color: string
  /** Tiles/s², positive is down. */
  gravity?: number
  /** Flies out, then into the Bell, and gets there as its life ends. */
  home?: boolean
}

/** Lumpy noise, 0 to 1. The numbers in it stay small: with large ones, rounding makes neighbouring cells disagree and squares show. */
const lumps = (p: Node<'vec2'>) => {
  const cell = floor(p)
  const t = smoothstep(0, 1, fract(p))
  const at = (x: number, y: number) => fract(sin(dot(cell.add(vec2(x, y)), vec2(1.29898, 7.8233))).mul(437.585))
  return mix(mix(at(0, 0), at(1, 0), t.x), mix(at(0, 1), at(1, 1), t.x), t.y)
}

/** Fixed pool; when it is full, the oldest are reused. */
export function createParticles() {
  const live = Array.from({ length: MAX }, () => ({ x: 0, y: 0, vx: 0, vy: 0, size: 0, life: 1, gravity: 0, home: false, kind: 0, age: 1, spin: 0, turn: 0 }))
  const place = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(DynamicDrawUsage)
  const tint = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(DynamicDrawUsage)
  const shape = new InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(DynamicDrawUsage)
  const geometry = new InstancedBufferGeometry()
  geometry.instanceCount = MAX
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('place', place)
  geometry.setAttribute('tint', tint)
  geometry.setAttribute('shape', shape)

  const p = attribute<'vec4'>('place', 'vec4')
  const c = varying(attribute<'vec4'>('tint', 'vec4'))
  /** Kind, a number of its own, and how much of its life is gone. */
  const form = varying(attribute<'vec3'>('shape', 'vec3'))
  const q = positionGeometry.xy
  // A spark is drawn out along the way it flies.
  const { x: sort, y: drawn } = attribute<'vec3'>('shape', 'vec3')
  const long = q.mul(vec2(mix(1, drawn, step(1.5, sort)), 1))
  const turned = vec2(long.x.mul(cos(p.w)).sub(long.y.mul(sin(p.w))), long.x.mul(sin(p.w)).add(long.y.mul(cos(p.w)))).mul(p.z)
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
  material.positionNode = vec3(p.x.add(turned.x), p.y.negate().add(turned.y), 0)
  const at = varying(q).mul(2)
  const light = lightAt()
  const shine = LAMP_COLOR.mul(light.a).mul(beam(here)).mul(1.9)
  // Dust is a ragged little cloud that is lit from above and gets eaten away from its edges as it ages.
  const upright = varying(turned.div(p.z.max(0.001))).mul(2)
  const offset = vec2(form.y.mul(7.3), form.y.mul(3.1))
  const cloud = lumps(at.mul(1.9).add(offset)).mul(0.62).add(lumps(at.mul(4.3).add(offset)).mul(0.38))
  const puffed = dot(normalize(vec3(upright, 0.8)), vec3(-0.35, 0.6, 0.7)).mul(0.6).add(0.45).mul(cloud.mul(0.8).add(0.65))
  const thick = float(1).sub(at.length()).mul(1.1).add(cloud.sub(0.5).mul(1.3))
  const worn = form.z.sub(0.15).max(0).mul(0.85).add(0.04)
  // A chip is a scrap of stone with five straight breaks, each its own way, and three faces. `form.y` is a number of its own.
  const own = (n: number) => fract(sin(form.y.mul(12.9).add(n * 4.7)).mul(43758.5))
  const edges = Array.from({ length: 5 }, (_, i) => {
    const turn = own(i).mul(0.8).add(i * 1.2566)
    return dot(at, vec2(cos(turn), sin(turn))).div(own(i + 5).mul(0.32).add(0.56))
  }).reduce((most, edge) => max(most, edge))
  const middle = at.sub(vec2(own(11), own(12)).sub(0.5).mul(0.5))
  const chipped = mix(mix(1.3, 0.85, step(0, middle.x.sub(middle.y.mul(0.6)))), 0.5, step(middle.y.add(middle.x.mul(0.25)), -0.05)).mul(smoothstep(1, 0.8, edges).mul(0.4).add(0.6)).mul(lumps(at.mul(3).add(form.y)).mul(0.5).add(0.75))
    // Big ones have an ink line round them, like all that is drawn here.
    .mul(smoothstep(0.76, 0.84, edges).mul(smoothstep(0.2, 0.08, fwidth(edges))).mul(-0.85).add(1))
  const isDust = step(0.5, form.x).mul(step(form.x, 1.5))
  const isSpark = step(1.5, form.x)
  const soft = smoothstep(1, 0.1, at.length())
  const alpha = mix(mix(smoothstep(1, float(1).sub(fwidth(edges).mul(1.5)), edges), smoothstep(worn, worn.add(0.6), thick).mul(smoothstep(1, 0.75, at.length())), isDust), soft, isSpark).mul(c.a)
  // Smoke stays dark even over a fire.
  const lighted = ambient.mul(1.3).add(light.rgb.mul(1.1)).add(shine)
  const taken = c.rgb.mul(mix(lighted, lighted.add(0.3).min(1.1), isDust)).mul(mix(chipped, puffed, isDust))
  const day = smoothstep(1, -0.5, here.y)
  const color = mix(taken.add(c.rgb.mul(day).mul(sunlight.mul(0.75))), c.rgb.mul(4.5), isSpark)
  material.fragmentNode = vec4(color.mul(alpha), clamp(alpha.mul(float(1).sub(isSpark)), 0, 1))
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  // Behind the hull and the bit: dust must never hide the Bell.
  mesh.renderOrder = 5.95

  let next = 0
  const rgb = new Color()
  return {
    mesh,
    emit(puff: Puff) {
      const i = next
      next = (next + 1) % MAX
      Object.assign(live[i]!, { gravity: 0, home: false }, puff, { kind: KIND[puff.kind], age: 0, spin: (Math.random() - 0.5) * (puff.kind === 'dust' ? 1.2 : 18), turn: Math.random() * 6 })
      rgb.set(puff.color).toArray(tint.array, i * 4)
    },
    clear() { for (const l of live) l.age = l.life },
    /** Chips bounce off whatever `solid` says is rock. The Bell is at `bx`, `by`. */
    update(dt: number, bx: number, by: number, solid: (x: number, y: number) => boolean) {
      live.forEach((l, i) => {
        if (l.age >= l.life) return place.setZ(i, 0)
        l.age += dt
        l.vy += l.gravity * dt
        if (l.home) {
          const left = Math.max(l.life - l.age, 0.02)
          l.vx = damp(l.vx, (bx - l.x) / left, 8, dt)
          l.vy = damp(l.vy, (by - l.y) / left, 8, dt)
        }
        const drag = l.kind === KIND.dust ? Math.exp(-2.6 * dt) : 1
        l.vx *= drag
        l.vy *= drag
        if (l.kind !== KIND.dust && l.gravity) {
          if (solid(l.x + l.vx * dt, l.y)) { l.vx *= -0.35; l.spin *= 0.6 }
          if (solid(l.x, l.y + l.vy * dt)) { l.vy *= -0.32; l.vx *= 0.65; l.spin *= 0.5 }
        }
        l.x += l.vx * dt
        l.y += l.vy * dt
        l.turn += l.spin * dt
        const k = Math.max(0, 1 - l.age / l.life)
        const dust = l.kind === KIND.dust
        const spark = l.kind === KIND.spark
        place.setXYZW(i, l.x, l.y, l.size * (dust ? 3 - k * 2.1 : spark ? 0.25 + k * 0.4 : Math.min(1, k * 4)), spark ? Math.atan2(-l.vy, l.vx) : l.turn)
        shape.setXYZ(i, l.kind, spark ? Math.min(9, 2 + Math.hypot(l.vx, l.vy) * 0.8) : i % 11, 1 - k)
        tint.setW(i, dust ? Math.min(1, (1 - k) * 8) * Math.min(1, k * 2.5) * 0.6 : Math.min(1, k * 3))
      })
      place.needsUpdate = tint.needsUpdate = shape.needsUpdate = true
    },
  }
}
