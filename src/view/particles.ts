import { BufferAttribute, Color, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor } from 'three/webgpu'
import { attribute, clamp, cos, dot, float, mix, normalize, positionGeometry, sin, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { damp } from '../loop.ts'
import { LAMP_COLOR, ambient, beam, here, lightAt, sunlight } from './light.ts'

const MAX = 900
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

/** Fixed pool; when it is full, the oldest are reused. */
export function createParticles() {
  const live = Array.from({ length: MAX }, () => ({ x: 0, y: 0, vx: 0, vy: 0, size: 0, life: 1, gravity: 0, home: false, kind: 0, age: 1, spin: 0, turn: 0 }))
  const place = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(DynamicDrawUsage)
  const tint = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(DynamicDrawUsage)
  const shape = new InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(DynamicDrawUsage)
  const geometry = new InstancedBufferGeometry()
  geometry.instanceCount = MAX
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('place', place)
  geometry.setAttribute('tint', tint)
  geometry.setAttribute('shape', shape)

  const p = attribute<'vec4'>('place', 'vec4')
  const c = varying(attribute<'vec4'>('tint', 'vec4'))
  const form = varying(attribute<'vec2'>('shape', 'vec2'))
  const q = positionGeometry.xy
  // A spark is drawn out along the way it flies.
  const long = q.mul(vec2(attribute<'vec2'>('shape', 'vec2').y, 1))
  const turned = vec2(long.x.mul(cos(p.w)).sub(long.y.mul(sin(p.w))), long.x.mul(sin(p.w)).add(long.y.mul(cos(p.w)))).mul(p.z)
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
  material.positionNode = vec3(p.x.add(turned.x), p.y.negate().add(turned.y), 0)
  const at = varying(q).mul(2)
  const light = lightAt()
  const shine = LAMP_COLOR.mul(light.a).mul(beam(here)).mul(1.9)
  const side = at.div(at.length().add(0.001))
  // Dust is round enough to have a lit side and a shaded one.
  const puffed = dot(normalize(vec3(side.mul(at.length()), 0.8)), vec3(-0.35, 0.6, 0.7)).mul(0.6).add(0.55)
  const chipped = step(0, at.x.add(at.y)).mul(0.5).add(0.7)
  const isDust = step(0.5, form.x).mul(step(form.x, 1.5))
  const isSpark = step(1.5, form.x)
  const soft = smoothstep(1, 0.1, at.length())
  const alpha = mix(mix(step(at.x.abs().mul(0.8).add(at.y.abs()), 0.95), soft.mul(soft), isDust), soft, isSpark).mul(c.a)
  const taken = c.rgb.mul(ambient.mul(1.3).add(light.rgb.mul(1.1)).add(shine)).mul(mix(chipped, puffed, isDust))
  const day = smoothstep(1, -0.5, here.y)
  const color = mix(taken.add(c.rgb.mul(day).mul(sunlight.mul(0.75))), c.rgb.mul(4.5), isSpark)
  material.fragmentNode = vec4(color.mul(alpha), clamp(alpha.mul(float(1).sub(isSpark)), 0, 1))
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  // Over the drill bit, behind the hull: dust must never hide the Bell.
  mesh.renderOrder = 5.95

  let next = 0
  const rgb = new Color()
  return {
    mesh,
    emit(puff: Puff) {
      const i = next
      next = (next + 1) % MAX
      Object.assign(live[i]!, { gravity: 0, home: false }, puff, { kind: KIND[puff.kind], age: 0, spin: (Math.random() - 0.5) * 18, turn: Math.random() * 6 })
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
        place.setXYZW(i, l.x, l.y, l.size * (dust ? 2.6 - k * 1.7 : spark ? 0.4 + k * 0.6 : Math.min(1, k * 4)), spark ? Math.atan2(-l.vy, l.vx) : l.turn)
        shape.setXY(i, l.kind, spark ? 1 + Math.min(5, Math.hypot(l.vx, l.vy) * 0.35) : 1)
        tint.setW(i, dust ? Math.min(1, (1 - k) * 8) * k * 0.62 : Math.min(1, k * 3))
      })
      place.needsUpdate = tint.needsUpdate = shape.needsUpdate = true
    },
  }
}
