import {
  BufferAttribute, Color, CustomBlending, DoubleSide, DynamicDrawUsage, Group, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial,
  OneFactor, PlaneGeometry, RenderTarget, Scene, Vector2, Vector3, Vector4, type Node, type OrthographicCamera, type WebGPURenderer,
} from 'three/webgpu'
import {
  Break, Fn, If, Loop, attribute, clamp, dot, exp, float, fract, luminance, max, min, mix, normalize, positionGeometry, positionWorld, pow, renderGroup, screenUV, sin, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl'
import type { Field } from './field.ts'
import { compileAll } from './renderer.ts'

/** Light is worked out at this many pixels per tile; shadows are soft, so more would not show. */
const LIGHT_PX = 14

/** A point in tile space: x right, y DOWN, like the world. */
export const here = vec2(positionWorld.x, positionWorld.y.negate())

// What every material reads lives in one shared buffer, written once per pass instead of once per object.

/** The Bell's lamp: x, y, reach in tiles, strength. */
export const lamp = uniform(new Vector4(0, 0, 1.5, 1)).setGroup(renderGroup)
/** Which way the lamp leans, y down. */
export const aim = uniform(new Vector2(1, 0)).setGroup(renderGroup)
/** The hole being drilled: a slot from where this bite began to the middle of the Bell (x, y, x, y), and how wide it is there and round the bit. */
export const bite = uniform(new Vector4(0, -99, 0, -99)).setGroup(renderGroup)
export const bore = uniform(new Vector2()).setGroup(renderGroup)
/** The tip of the bit while it drills, and how near the rock there is to giving, 0 to 1. */
export const target = uniform(new Vector3(0, -99, 0)).setGroup(renderGroup)
/** The keeper on stage: x, y, and 1 while there is one. The hall falls dark away from it. */
export const star = uniform(new Vector3()).setGroup(renderGroup)
/** Where the last blast went off: x, y, radius, and how many seconds ago. */
export const scorch = uniform(new Vector4(0, -99, 1, 99)).setGroup(renderGroup)
export const clock = uniform(0).setGroup(renderGroup)
/** Size of one screen pixel in tiles, for edges that stay crisp at any resolution. */
export const pixel = uniform(0.02).setGroup(renderGroup)
/** 1 when the sight upgrade shows the whole map. */
export const survey = uniform(0).setGroup(renderGroup)
/** What little light there is everywhere: the air's own colour at this depth. */
export const ambient = uniform(new Color()).setGroup(renderGroup)
export const LAMP_COLOR = vec3(1, 0.7, 0.4)
/** The sun on everything above ground: its colour, and the way to it (y down). `sky.ts` moves it. */
export const sunlight = uniform(new Vector3(1.5, 1.05, 0.68)).setGroup(renderGroup)
export const sunward = uniform(new Vector3(-0.62, -0.46, 0.63)).setGroup(renderGroup)

/** Tiles to the edge of the hole being drilled, negative inside it. */
export const toBite = (p: Node<'vec2'>) => {
  const along = bite.zw.sub(bite.xy)
  const share = clamp(dot(p.sub(bite.xy), along).div(dot(along, along).add(0.0001)), 0, 1)
  return min(p.distance(bite.xy.add(along.mul(share))).sub(bore.x), p.distance(target.xy).sub(bore.y))
}

const lightMap = new RenderTarget(16, 16, { type: HalfFloatType, depthBuffer: false })
const texel = uniform(new Vector2()).setGroup(renderGroup)
/** rgb: every light but the Bell's own. a: how much of the Bell's lamp gets here past the rock. */
export const lightAt = (dx = 0, dy = 0) => texture(lightMap.texture, screenUV.add(texel.mul(vec2(dx, dy))))

/** How bright the lamp still is after `reach`, in the open air, with the beam it throws ahead. */
export const beam = (p: Node<'vec2'>) => {
  const to = p.sub(lamp.xy)
  const far = to.length()
  const reach = lamp.z.mul(2.7).add(0.9)
  const ahead = smoothstep(0.1, 0.96, dot(to.div(far.add(0.001)), aim))
  const fade = clamp(float(1).sub(far.div(reach)), 0, 1)
  return fade.mul(fade).mul(mix(0.55, 1.7, ahead)).mul(lamp.w)
}
/** How bright the lamp is on the cut face of the rock: this one stops at the sight radius, because it is what the player can see. */
export const wash = (p: Node<'vec2'>) => {
  const far = p.distance(lamp.xy)
  return smoothstep(lamp.z.add(0.75), lamp.z.mul(0.3), far).mul(lamp.w)
}

/**
 * Light on whatever is behind the open air: the back wall of a cave and the ruins in it. It never gets as bright as rock does,
 * `recall` is what is left of it once the lamp has gone, and the Bell carries a pool of shadow, so its pale hull stands clear.
 */
export const behind = (recall: Node<'vec3'>) => {
  const spare = lightAt().rgb
  const shade = smoothstep(0.35, 1.25, here.distance(lamp.xy.add(vec2(0, 0.1)))).mul(0.45).add(0.55)
  return recall.mul(survey.mul(0.25).add(1)).add(LAMP_COLOR.mul(lightAt().a.mul(beam(here)).min(1)).mul(0.62)).add(spare.div(spare.add(0.6)).mul(0.2)).mul(shade)
}

/** Where all light but the lamp comes from, read off the slope of the light itself. */
export const slope = () => {
  const d = 2.5
  const x = luminance(lightAt(d, 0).rgb).sub(luminance(lightAt(-d, 0).rgb))
  const y = luminance(lightAt(0, d).rgb).sub(luminance(lightAt(0, -d).rgb))
  return vec2(x, y)
}

interface Surface {
  color: Node<'vec3'>
  /** x right, y down, z towards the player. */
  normal: Node<'vec3'>
  gloss: Node<'float'>
  /** Lamp light arriving here, 0 and up. */
  lamp: Node<'float'>
  glow?: Node<'vec3'>
  /** Where the lamp light comes from, if not straight from the lamp: the Bell cannot be lit by a lamp it carries. */
  from?: Node<'vec3'>
}

/** Paints a surface with everything that shines on it. Shared by rock, ore, creatures and the Bell, so they sit in the same air. */
export function lit({ color, normal, gloss, lamp: shine, glow, from }: Surface): Node<'vec3'> {
  const others = lightAt().rgb
  const toLamp = from ?? normalize(vec3(lamp.xy.sub(here), 0.85))
  const facing = clamp(dot(normal, toLamp).mul(1.15).add(0.05), 0, 1.2)
  // Warm where the lamp falls full, sliding through rose into the air's own colour where it turns away.
  const warm = mix(vec3(0.62, 0.22, 0.2), LAMP_COLOR, smoothstep(0.05, 0.7, facing))
  const side = slope()
  const bright = luminance(others).add(0.02)
  const toOther = normalize(vec3(side.div(bright).mul(0.9), 0.8))
  const rake = clamp(dot(normal, toOther).mul(1.25), 0, 1.4)
  const sky = float(0.72).sub(normal.y.mul(0.5))
  // Above ground the sun rakes in low from one side.
  const day = smoothstep(1.2, -0.4, here.y).mul(clamp(dot(normal, sunward), 0, 1))
  const flat = color.mul(sunlight.mul(day)).add(color.mul(ambient.mul(sky).add(others.mul(rake.mul(0.85).add(0.15))).add(warm.mul(facing).mul(shine).mul(2.1))))
  const half = normalize(toLamp.add(vec3(0, 0, 1)))
  const glint = pow(max(dot(normal, half), 0), 34).mul(shine).mul(gloss)
  const glintOther = pow(max(dot(normal, normalize(toOther.add(vec3(0, 0, 1)))), 0), 24).mul(gloss)
  const shone = flat.add(vec3(1, 0.86, 0.66).mul(glint).mul(1.7)).add(others.mul(glintOther).mul(0.9))
  return glow ? shone.add(glow) : shone
}

const quad = () => {
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}
const additive = () => {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor })
  return material
}

const GLOWS = 320

/** The low-resolution picture of where light falls. Rendered first, then read by everything else. */
export function createLight(field: Field) {
  const scene = new Scene()

  /** Walks from here towards a lamp and returns how much of it is left, with shadows that soften with distance. */
  const reach = Fn(([to, wide]: [Node<'vec2'>, Node<'float'>]) => {
    // A point just inside a wall borrows the light of the air in front of it, which is what makes wet edges gleam.
    const edge = field.shapeAt(here)
    const depth = edge.r.sub(0.5).mul(2.5).toVar()
    const out = edge.gb.sub(0.5).mul(2)
    const from = here.add(out.mul(max(depth.add(0.14), 0))).toVar()
    const gap = to.sub(from)
    const far = gap.length().toVar()
    const way = gap.div(far.add(0.001)).toVar()
    const left = float(1).toVar()
    const t = float(0.1).toVar()
    Loop(16, () => {
      If(t.greaterThan(far.sub(0.3)).or(left.lessThan(0.02)), () => { Break() })
      const q = from.add(way.mul(t))
      const free = min(field.shapeAt(q).r.sub(0.5).mul(-2.5), 9).toVar()
      free.assign(max(free, toBite(q).negate()))
      left.assign(min(left, clamp(free.add(0.1).mul(wide).div(t), 0, 1)))
      t.addAssign(clamp(free, 0.14, 0.9))
    })
    return left.mul(smoothstep(0.75, 0.15, depth))
  })

  /** Holds the quads that cover the view, and moves with it, so that `here` means the same in every pass. */
  const view = new Group()
  scene.add(view)
  const full = new PlaneGeometry(1, 1)
  const screen = (order: number) => {
    const mesh = new Mesh(full, additive())
    mesh.frustumCulled = false
    mesh.renderOrder = order
    view.add(mesh)
    return mesh
  }

  const bell = screen(0)
  bell.material.fragmentNode = vec4(0, 0, 0, reach(lamp.xy, float(6)))

  // Low sun, straight down every open shaft.
  const sun = screen(1)
  const slant = sunward.x.mul(-0.52)
  const down = here.y.max(0)
  const shaft = reach(here.sub(vec2(slant, 1).mul(down.add(0.6))), float(9)).mul(exp(down.mul(-0.42)))
  sun.material.fragmentNode = vec4(sunlight.mul(vec3(0.5, 0.52, 0.62)).mul(mix(1, shaft.mul(1.6), step(0.0, here.y))), 0)

  // Lamps that throw shadows but are not the Bell's: a guardian's eye, an outpost, a chamber.
  const flares = Array.from({ length: 4 }, () => {
    const place = uniform(new Vector3())
    const color = uniform(new Color())
    const mesh = screen(2)
    const fade = clamp(float(1).sub(here.distance(place.xy).div(place.z)), 0, 1)
    mesh.material.fragmentNode = vec4(color.mul(fade.mul(fade)).mul(reach(place.xy, float(5))), 0)
    return { mesh, place: place.value, color: color.value }
  })

  const geometry = quad()
  const place = new InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4).setUsage(DynamicDrawUsage)
  const tint = new InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4).setUsage(DynamicDrawUsage)
  geometry.setAttribute('place', place)
  geometry.setAttribute('tint', tint)
  const soft = additive()
  const spot = attribute<'vec4'>('place', 'vec4')
  const q = positionGeometry.xy
  soft.positionNode = vec3(spot.x.add(q.x.mul(spot.z)), spot.y.negate().add(q.y.mul(spot.z)), 0)
  const across = varying(q)
  const falloff = clamp(float(1).sub(dot(across, across)), 0, 1)
  soft.fragmentNode = vec4(varying(attribute<'vec4'>('tint', 'vec4')).rgb.mul(falloff.mul(falloff)), 0)
  const glows = new Mesh(geometry, soft)
  glows.frustumCulled = false
  glows.renderOrder = 3
  scene.add(glows)

  // A moving ring of light rakes over every bump it passes.
  const ring = uniform(new Vector3())
  const ringTint = uniform(new Color())
  const sweep = screen(4)
  const behind = ring.z.sub(here.distance(ring.xy))
  const front = smoothstep(-0.1, 0.05, behind).mul(exp(behind.max(0).mul(-3.5)))
  sweep.material.fragmentNode = vec4(ringTint.mul(front), 0)

  let used = 0
  let flaring = 0
  const mixed = new Color()
  return {
    /** Makes room for a view this many tiles large; how much of the world it shows is up to the camera. */
    resize(wide: number, tall: number) {
      lightMap.setSize(Math.round(wide * LIGHT_PX), Math.round(tall * LIGHT_PX))
      texel.value.set(1 / lightMap.width, 1 / lightMap.height)
    },
    /** A small shadowless light for this frame: brine, ore, sparks, a flame. */
    glow(x: number, y: number, radius: number, color: string, power: number) {
      if (used === GLOWS) return
      place.setXYZW(used, x, y, radius, 0)
      mixed.set(color)
      tint.setXYZ(used++, mixed.r * power, mixed.g * power, mixed.b * power)
    },
    /** A big light with shadows for this frame; there is room for four. */
    flare(x: number, y: number, radius: number, color: string, power: number) {
      const spare = flares[flaring]
      if (!spare) return
      flaring++
      spare.place.set(x, y, radius)
      spare.color.set(color).multiplyScalar(power)
    },
    /** The front of a wave of light running outwards, for this frame. There is one: the last one asked for wins. */
    wave(x: number, y: number, radius: number, color: string, power: number) {
      ring.value.set(x, y, radius)
      ringTint.value.set(color).multiplyScalar(power)
      sweep.visible = true
    },
    /** Gets every kind of light ready to be drawn. */
    async prepare(renderer: WebGPURenderer, camera: OrthographicCamera) {
      renderer.setRenderTarget(lightMap)
      const done = compileAll(renderer, scene, camera, scene)
      renderer.setRenderTarget(null)
      await done
    },
    /** Light of any shape, for what is too big for `glow`: `color` is worked out at every point on screen. Show and hide the mesh that comes back. */
    sheet(color: Node<'vec3'>) {
      const mesh = screen(5)
      mesh.material.fragmentNode = vec4(color, 0)
      mesh.visible = false
      return mesh
    },
    /** Draws the light, then forgets this frame's glows and flares. `top` is the first row on screen. */
    render(renderer: WebGPURenderer, camera: OrthographicCamera, top: number) {
      view.position.set(camera.position.x, camera.position.y, 0)
      view.scale.set(camera.right - camera.left, camera.top - camera.bottom, 1)
      geometry.instanceCount = used
      glows.visible = used > 0
      place.needsUpdate = tint.needsUpdate = true
      flares.forEach((f, i) => { f.mesh.visible = i < flaring })
      sun.visible = top < 24
      renderer.setRenderTarget(lightMap)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      used = flaring = 0
      sweep.visible = false
    },
  }
}
export type Light = ReturnType<typeof createLight>

/** Dust hanging in the air, two depths of it, only worth drawing where there is light to catch it. */
export const motes = (p: Node<'vec2'>, eye: Node<'vec2'>) => {
  const layer = (scale: number, slide: number, size: number, seed: number) => {
    const q = p.sub(eye.mul(slide)).mul(scale).add(vec2(sin(clock.mul(0.21).add(seed)).mul(0.5).add(clock.mul(0.05)), clock.mul(-0.07).add(seed)))
    const id = q.floor()
    const jitter = fract(sin(dot(id, vec2(127.1, 311.7)).add(seed)).mul(43758.5))
    const jitter2 = fract(jitter.mul(91.7))
    const at = fract(q).sub(vec2(jitter, jitter2).mul(0.7).add(0.15))
    const grain = jitter2.mul(jitter2).mul(size * 1.2).add(size * 0.4)
    return smoothstep(grain, grain.mul(0.2), at.length()).mul(step(0.78, fract(jitter.mul(37.3)))).mul(sin(clock.mul(jitter2.mul(2).add(0.6)).add(jitter.mul(40))).mul(0.4).add(0.6))
  }
  return layer(1.5, 0, 0.055, 3).add(layer(2.6, 0.25, 0.06, 11).mul(0.6))
}

/** Slow curls in the haze, around 1. */
export const curls = (p: Node<'vec2'>) => {
  const warp = vec2(sin(p.y.mul(1.13).add(clock.mul(0.19))), sin(p.x.mul(0.71).sub(clock.mul(0.13)).add(2)))
  const q = p.mul(vec2(0.83, 1.21)).add(warp.mul(1.5))
  return sin(q.x.add(clock.mul(0.1))).mul(sin(q.y)).add(sin(q.x.mul(2.3).add(q.y.mul(1.7)).add(1)).mul(0.35)).mul(0.3).add(1)
}
