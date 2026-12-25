import { Color, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector2, Vector3 } from 'three/webgpu'
import { dot, exp, float, fract, max, mix, normalize, renderGroup, sin, smoothstep, step, uniform, vec2, vec3 } from 'three/tsl'
import { curls, here, sunlight, sunward } from './light.ts'
import { eye } from './mood.ts'

/**
 * The hour of the day: what the sky is painted with, and what it does to the light on everything above ground.
 * `turnTo` lets it change by itself, `show` sets it to a point between two hours (the endings do that).
 */
interface Hour {
  /** The sky at the horizon, a little up, and overhead. */
  low: string; mid: string; high: string
  /** Dust in front of far things. */
  haze: string
  /** The blue ring fine dust makes round the sun, and the sun itself. */
  ring: string
  sun: number
  /** Where the sun stands from the middle of the picture, in tiles: right, and up from the horizon. */
  at: readonly [number, number]
  /** Sunlit and shaded faces of the country behind the dock. */
  lit: string; shade: string
  /** Sunlight on what stands in front, as red, green, blue. */
  light: readonly [number, number, number]
  stars: number
  /** How much of the far lamps can be made out. */
  lamps: number
}

const HOURS = {
  morning: { low: '#f0bf86', mid: '#cf8f58', high: '#7d4a34', haze: '#e0a873', ring: '#b9cdea', sun: 1, at: [-7.4, 6.4], lit: '#ffe0b0', shade: '#8a5648', light: [1.5, 1.05, 0.68], stars: 0, lamps: 0.12 },
  dusk: { low: '#f0a268', mid: '#a85f4a', high: '#38243c', haze: '#c47c58', ring: '#8fb8f0', sun: 0.85, at: [8.1, 1.75], lit: '#f0a07a', shade: '#3a2238', light: [0.66, 0.36, 0.28], stars: 0.35, lamps: 1 },
  night: { low: '#3a3350', mid: '#1b1b34', high: '#080a1a', haze: '#2a2844', ring: '#1b1b34', sun: 0, at: [8.1, -5], lit: '#5a6690', shade: '#151628', light: [0.1, 0.13, 0.24], stars: 1, lamps: 1 },
  dawn: { low: '#ffae78', mid: '#96627e', high: '#1c2450', haze: '#8a6078', ring: '#a8d4ff', sun: 0.9, at: [-6.6, 0.75], lit: '#f0a48c', shade: '#2a2644', light: [0.6, 0.4, 0.4], stars: 0.6, lamps: 0.9 },
  noon: { low: '#d8ecf4', mid: '#7fc0e8', high: '#2f78c0', haze: '#c4e0ee', ring: '#ffffff', sun: 1.25, at: [-5.8, 6.9], lit: '#fff4dc', shade: '#7f8a94', light: [1.6, 1.45, 1.2], stars: 0, lamps: 0 },
  autumn: { low: '#d2ccc8', mid: '#a5a09e', high: '#6c6a72', haze: '#c6c0bc', ring: '#d9d4d0', sun: 0.3, at: [6.2, 4.2], lit: '#dcd8d4', shade: '#807c80', light: [0.62, 0.6, 0.6], stars: 0, lamps: 0.1 },
  /** Over a held sea: clear, cold and without a breath of wind. */
  hush: { low: '#dfb48e', mid: '#a88478', high: '#4d4358', haze: '#c9a48c', ring: '#c6d4ea', sun: 0.95, at: [-7.4, 5.4], lit: '#f2d6b8', shade: '#6d5358', light: [1.2, 0.95, 0.76], stars: 0.12, lamps: 0.12 },
} satisfies Record<string, Hour>
export type HourName = keyof typeof HOURS

const tint = (color: string) => { const { r, g, b } = new Color(color); return uniform(new Vector3(r, g, b)).setGroup(renderGroup) }
const amount = (n: number) => uniform(n).setGroup(renderGroup)
const start = HOURS.dusk
/** What is painted right now. */
export const sky = {
  low: tint(start.low), mid: tint(start.mid), high: tint(start.high), haze: tint(start.haze), ring: tint(start.ring), lit: tint(start.lit), shade: tint(start.shade),
  sun: amount(start.sun), stars: amount(start.stars), lamps: amount(start.lamps),
  at: uniform(new Vector2()).setGroup(renderGroup),
  /** 0 when the sun is on the left, 1 on the right. */
  west: amount(1),
  /** Seconds of weather. It goes on while the game stands still, so the title is never a photograph. */
  wind: amount(0),
}

/** A point in the sky: right from the middle of the picture, and up from the horizon. */
const inSky = here.sub(eye.mul(vec2(1, 0.9))).add(vec2(0, 0.05)).mul(vec2(1, -1))
/** How far a point on screen is from the sun. */
export const fromSun = inSky.distance(sky.at)

/** Sky, sun, two moons and stars. Hangs behind everything and hardly moves. */
export function createSky() {
  const up = inSky.y
  const base = mix(mix(sky.low, sky.mid, smoothstep(0, 4.2, up)), sky.high, smoothstep(2.6, 11, up))
  // Fine dust scatters red away from the sun, so close to it the sky turns blue. Low down the ring is drawn out along the horizon.
  const flat = inSky.sub(sky.at).mul(vec2(0.82, 1)).length()
  const ring = exp(flat.mul(flat).mul(-0.052))
  const blue = mix(base, sky.ring.mul(1.02), ring.mul(0.88).mul(sky.sun.min(1)))
  const veils = curls(vec2(inSky.x.mul(0.33).add(sky.wind.mul(0.05)), up.mul(1.5)))
  const bands = curls(vec2(inSky.x.mul(0.12).sub(sky.wind.mul(0.03)).add(4), up.mul(3.6)))
  const hazy = blue.mul(veils.mul(0.12).add(bands.mul(0.07)).add(0.81))
  const disk = smoothstep(0.43, 0.38, fromSun)
  const glare = exp(fromSun.mul(-1.15))

  const stars = (scale: number, seed: number) => {
    const q = vec2(inSky.x.add(sky.wind.mul(0.004)), up).mul(scale)
    const id = q.floor()
    const dice = fract(sin(dot(id, vec2(127.1, 311.7)).add(seed)).mul(43758.5))
    const dice2 = fract(dice.mul(91.7))
    const at = fract(q).sub(vec2(dice, dice2).mul(0.8).add(0.1))
    const size = dice2.mul(dice2).mul(0.05).add(0.035)
    return smoothstep(size, 0, at.length()).mul(step(0.72, fract(dice.mul(37.3)))).mul(sin(sky.wind.mul(dice2.mul(1.6).add(0.5)).add(dice.mul(40))).mul(0.22).add(0.78))
  }
  const field = stars(1.9, 3).add(stars(3.1, 17).mul(0.6)).mul(smoothstep(0.4, 5, up)).mul(sky.stars).mul(ring.oneMinus())
  // The one that is steady and blue is somewhere to be from.
  const home = smoothstep(0.075, 0.01, inSky.sub(vec2(1.6, 6.4)).length()).mul(sky.stars)

  const moon = (at: readonly [number, number], r: number, squash: number) => {
    const q = inSky.sub(vec2(...at)).mul(vec2(1, squash)).div(r)
    const face = smoothstep(1, 0.86, q.length())
    const pits = smoothstep(0.3, 0.1, q.sub(vec2(0.25, -0.2)).length()).mul(0.25).add(smoothstep(0.2, 0.08, q.sub(vec2(-0.3, 0.35)).length()).mul(0.2))
    // Always the side towards the sun.
    const lit = smoothstep(-0.3, 0.55, dot(normalize(vec3(q, 0.55)), normalize(vec3(sky.at.x.mul(0.12), -0.12, 0.3))))
    return face.mul(lit).mul(float(1).sub(pits))
  }
  const moons = moon([4.4, 5.9], 0.42, 1.28).mul(0.6).add(moon([-1.9, 7.3], 0.16, 1).mul(0.7))

  const material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false })
  material.colorNode = hazy
    .add(vec3(0.95, 0.97, 1.08).mul(disk.mul(2.6).add(glare.mul(0.8))).mul(sky.sun))
    .add(vec3(1, 0.9, 0.78).mul(moons).mul(mix(float(0.55), 1.1, sky.stars)))
    .add(vec3(0.85, 0.92, 1.15).mul(field).mul(1.5)).add(vec3(0.45, 0.75, 1.4).mul(home).mul(1.6))
    .add(sky.low.mul(exp(max(up, 0).mul(-0.75))).mul(0.12))
  const mesh = new Mesh(new PlaneGeometry(90, 40), material)
  mesh.renderOrder = 0
  return mesh
}

const [from, to] = [new Color(), new Color()]
const TINTS = ['low', 'mid', 'high', 'haze', 'ring', 'lit', 'shade'] as const
const ease = (k: number) => k * k * (3 - 2 * k)

/** Paints the hour `k` of the way from one to another, and lights the ground with it. */
export function show(a: HourName, b: HourName, k: number) {
  const [p, q] = [HOURS[a], HOURS[b]]
  const mid = (u: number, v: number) => u + (v - u) * k
  for (const key of TINTS) {
    const { r, g, b } = from.set(p[key]).lerp(to.set(q[key]), k)
    sky[key].value.set(r, g, b)
  }
  for (const key of ['sun', 'stars', 'lamps'] as const) sky[key].value = mid(p[key], q[key])
  // It goes down on one side and comes up on the other.
  const x = p.at[1] < 0 ? q.at[0] : q.at[1] < 0 ? p.at[0] : mid(p.at[0], q.at[0])
  const drift = Math.sin(sky.wind.value * 0.011) * 0.35
  sky.at.value.set(x + drift, mid(p.at[1], q.at[1]) + drift * 0.3)
  sky.west.value = x > 0 ? 1 : 0
  sunlight.value.set(mid(p.light[0], q.light[0]), mid(p.light[1], q.light[1]), mid(p.light[2], q.light[2]))
  const rise = Math.max(0.12, Math.min(0.6, sky.at.value.y * 0.075))
  sunward.value.set(Math.sign(x) * 0.66, -rise, 0.62).normalize()
}

/** Lets the sky go to `goal` by itself, through the night if it has to. Nobody asks while the Bell is below ground, and by the time it is back the hour has passed. */
export function createHours() {
  let last: HourName = 'dusk'
  let next: HourName = 'dusk'
  let k = 1
  let asked = performance.now()
  return (goal: HourName, dt: number) => {
    const now = performance.now()
    if (now - asked > 1000) {
      last = next = goal
      k = 1
    }
    asked = now
    if (k >= 1) last = next
    if (last !== goal && k >= 1) {
      next = last === 'dusk' ? 'night' : goal
      k = 0
    }
    k = Math.min(1, k + dt / 3.2)
    show(last, next, ease(k))
  }
}
