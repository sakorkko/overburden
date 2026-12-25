import { Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry, type Node } from 'three/webgpu'
import { abs, clamp, exp, float, fract, max, min, mix, sin, smoothstep, step, uniform, vec2, vec3, dot } from 'three/tsl'
import { damp } from '../../loop.ts'
import type { Siphon, Sucker, Trunk } from '../../sim/keepers/siphon.ts'
import { clock as time, here } from '../light.ts'
import { INK, ball, disc, figure, line, mixInk, outline, poly, sculpt, slide, type Pen, type Spot } from '../paint.ts'
import type { KeeperSlot } from '../slots.ts'
import { createEye } from './eye.ts'
import { curve, inSlices } from './grown.ts'
import { createRope, pin, swing, walk, type Rope } from './rope.ts'

const BONE = '#dfeae2'
const SHADE = '#7fa0a6'
const DEEP = '#234252'
const FLESH = '#3a6a76'
const GUT = '#123440'
const BRINE = '#28d7e8'
const PINK = '#ff6f94'
const AMBER = '#ffa62b'

const mirror = (points: Spot[]): Spot[] => [...points, ...points.map(([x, y]): Spot => [-x, y]).reverse()]

/** A bone scale, grown from (x, y) towards `turn` (0 is straight down): broad shoulders, a ridge, a worn point. */
function scale(g: Pen, x: number, y: number, w: number, h: number, turn: number, worn = 0) {
  g.save()
  g.translate(x, y)
  g.rotate(-turn)
  const side = curve([w * 0.3, 0], [w * 0.62, h * 0.16], [w * 0.5, h * 0.72], [0, h * (1 - worn)])
  const edge = [...side, ...side.map(([px, py]): Spot => [-px * (1 - worn * 0.5), py]).reverse()]
  outline(g, slide(g, -w * 0.5, 0, w * 0.45, h, '#fbfbec', BONE, mixInk(BONE, SHADE, 0.7), SHADE), 0.035, ...edge)
  // Years of growth, one line inside the other, and a ridge that catches the light.
  for (const k of [0.78, 0.56, 0.36]) line(g, mixInk(SHADE, DEEP, 0.35), 0.02, ...side.slice(3).map(([px, py]): Spot => [px * k, py * (0.3 + k * 0.7)]), ...side.slice(3).map(([px, py]): Spot => [-px * k, py * (0.3 + k * 0.7)]).reverse())
  line(g, '#ffffff', 0.03, [-w * 0.05, h * 0.1], [-w * 0.02, h * 0.8])
  g.restore()
}

/** What it hangs by: roots of the same flesh, gone into the roof. 9 x 2.4, the roof line at 1.2 */
const rootArt = () => sculpt(9, 2.4, 85, g => {
  g.translate(4.5, 1.2)
  const roots: [Spot, Spot, Spot, Spot, number][] = [
    [[-0.9, 0.55], [-1.9, 0.75], [-2.6, 0.0], [-4.1, 0.05], 0.36], [[0.9, 0.55], [1.7, 0.85], [2.9, 0.15], [4.2, -0.05], 0.32],
    [[-0.8, 0.4], [-1.5, 0.35], [-1.9, -0.3], [-3.1, -0.65], 0.42], [[0.8, 0.4], [1.6, 0.3], [2.1, -0.25], [2.8, -0.75], 0.46],
    [[-0.5, 0.5], [-0.9, 0.1], [-1.3, -0.5], [-1.7, -1.1], 0.6], [[0.5, 0.5], [0.8, 0], [1.1, -0.5], [1.4, -1.1], 0.55], [[0, 0.5], [0, 0], [-0.1, -0.5], [-0.2, -1.1], 0.95],
  ]
  for (const [from, a, b, to, w] of roots) {
    const spine = curve(from, a, b, to, 30)
    const taper = (extra: number, ink: string | CanvasGradient, dx = 0, dy = 0, share = 1) => spine.forEach(([x, y], i) => disc(g, ink, x + dx, y + dy, (w * share * (1.25 - i / 45) + extra) / 2))
    taper(0.1, INK)
    taper(0, slide(g, 0, -0.9, 0, 0.8, FLESH, mixInk(FLESH, GUT, 0.6), GUT))
    taper(0, mixInk(FLESH, SHADE, 0.55), -0.02, -w * 0.24, 0.3)
    for (let i = 2; i < 29; i += 2) disc(g, mixInk(GUT, INK, 0.4), spine[i]![0], spine[i]![1] + w * 0.12, 0.022, w * 0.42)
  }
  // The rock closes over them.
  g.globalCompositeOperation = 'destination-out'
  const gone = g.createRadialGradient(0, 0.9, 1.7, 0, 0.9, 4)
  gone.addColorStop(0, '#0000'); gone.addColorStop(1, '#000')
  g.fillStyle = gone; g.fillRect(-4.5, -1.2, 9, 1.75)
  g.fillStyle = slide(g, 0, -0.95, 0, -0.1, '#000', '#0000'); g.fillRect(-4.5, -1.2, 9, 1.2)
})

/** The body, drawn round the middle of its lowest edge: a mantle of scales over flesh, never quite even. 5.6 x 3.4 */
const bodyArt = () => sculpt(5.6, 3.4, 95, g => {
  g.translate(2.8, 3)
  // Three muscles that end in trunks.
  for (const [x, y, w] of [[-1.3, 0.05, 0.96], [1.3, 0.05, 0.92], [0, 0.12, 1.02]] as const) {
    const half = curve([w * 0.36, -1.1], [w * 0.62, -0.7], [w * 0.56, -0.3], [w * 0.36, 0.1])
    const all = [...half.map(([px, py]): Spot => [x + px, y + py]), ...half.map(([px, py]): Spot => [x - px, y + py]).reverse()]
    outline(g, slide(g, x - w / 2, 0, x + w / 2, 0, mixInk(FLESH, SHADE, 0.5), FLESH, GUT), 0.05, ...all)
    for (const k of [-0.62, -0.4, -0.2, -0.03]) line(g, mixInk(GUT, INK, 0.45), 0.035, ...curve([x - w * 0.46, y + k], [x - w * 0.2, y + k + 0.13], [x + w * 0.2, y + k + 0.13], [x + w * 0.46, y + k]))
  }
  // Flesh under the mantle.
  const half = curve([0.62, -2.9], [0.75, -2.3], [1.9, -2.2], [2.1, -1.3]).concat(curve([2.1, -1.3], [2.1, -0.75], [1.2, -0.45], [0, -0.42]))
  outline(g, slide(g, -1.6, -2.2, 1.4, -0.3, mixInk(FLESH, SHADE, 0.4), FLESH, GUT), 0.06, ...mirror(half))
  // Scales, the lowest first, so that each row hangs over the one below.
  const rows: [number, number, number, number, number, number][] = [[-1.32, 1.78, 7, 0.68, 0.98, 0.62], [-1.78, 1.4, 6, 0.66, 0.92, 0.6], [-2.2, 0.98, 5, 0.56, 0.86, 0.5], [-2.62, 0.62, 4, 0.46, 0.8, 0.36]]
  rows.forEach(([y, wide, n, w, h, fan], r) => {
    for (let k = 0; k < n; k++) {
      // From the sides to the middle, so the middle lies on top.
      const i = k % 2 ? n - 1 - (k >> 1) : k >> 1
      const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0
      const odd = Math.sin(i * 7.3 + r * 3.1)
      scale(g, u * wide, y + u * u * 0.16 + odd * 0.03, w * (1 - Math.abs(u) * 0.18) * (1 + odd * 0.08), h * (1 + odd * 0.1), u * fan, r === 0 && i === 1 ? 0.3 : 0)
    }
  })
  // Its top has grown together with the rock.
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = slide(g, 0, -2.95, 0, -2.6, '#000', '#0000'); g.fillRect(-2.8, -3, 5.6, 0.4)
  g.globalCompositeOperation = 'source-over'
  // The eye looks out between them, sunk in folds.
  for (const [k, ink] of [[1, INK], [0.92, FLESH], [0.8, mixInk(GUT, INK, 0.3)], [0.74, mixInk(FLESH, SHADE, 0.45)], [0.62, INK]] as const) {
    const lid = curve([-0.92 * k, -0.98], [-0.45 * k, -0.98 - 0.86 * k], [0.45 * k, -0.98 - 0.86 * k], [0.92 * k, -0.98])
    const low = curve([0.92 * k, -0.98], [0.45 * k, -0.98 + 0.74 * k], [-0.45 * k, -0.98 + 0.74 * k], [-0.92 * k, -0.98])
    poly(g, ink, ...lid, ...low)
  }
}, g => {
  // Light leaks out from between the scales.
  g.translate(2.8, 3)
  for (const [x, y, w] of [[-1.3, 0.05, 0.96], [1.3, 0.05, 0.92], [0, 0.12, 1.02]] as const) for (const k of [-0.5, -0.3, -0.11]) line(g, '#40d8e050', 0.05, ...curve([x - w * 0.4, y + k], [x - w * 0.2, y + k + 0.12], [x + w * 0.2, y + k + 0.12], [x + w * 0.4, y + k]))
})

/** One eyelid, its edge at the bottom, to be squeezed up into the brow. 1.3 x 0.6 */
const lidArt = () => sculpt(1.3, 0.6, 120, g => {
  const brow = curve([0.03, 0.56], [0.32, -0.12], [0.98, -0.12], [1.27, 0.56], 16)
  outline(g, slide(g, 0, 0, 0, 0.6, mixInk(FLESH, BONE, 0.6), FLESH, GUT), 0.03, ...brow)
  for (const k of [0.75, 0.5, 0.25]) line(g, mixInk(GUT, INK, 0.3), 0.025, ...brow.map(([x, y]): Spot => [0.65 + (x - 0.65) * (0.7 + k * 0.28), 0.56 + (y - 0.56) * k]))
  line(g, INK, 0.07, [0.04, 0.56], [1.26, 0.56])
})

/** Small parts, in cells of one tile. */
const [JOINT, DEAD, MOUTH, HOSE, PETAL, CHIPPED, BULB, STUMP, DROP, PRISM, SEAT] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const CELLS = 11
/** Everything on a rope is drawn running to the right, away from the body. A joint is a fold of hide with a scale on its back. */
const joint = (g: Pen, hide: string, dark: string, bone: string, shade: string) => {
  const fold = curve([0.16, 0.14], [0.5, 0.0], [0.86, 0.04], [0.84, 0.5]).concat(curve([0.84, 0.5], [0.86, 0.96], [0.5, 1.0], [0.16, 0.86]))
  outline(g, slide(g, 0, 0.05, 0, 0.95, mixInk(hide, bone, 0.5), hide, dark), 0.035, ...fold)
  for (const [x, k] of [[0.42, 0.9], [0.6, 1], [0.73, 0.9]] as const) line(g, mixInk(dark, INK, 0.35), 0.03, ...curve([x - 0.06, 0.5 - 0.4 * k], [x + 0.07, 0.36], [x + 0.07, 0.64], [x - 0.06, 0.5 + 0.4 * k]))
  outline(g, slide(g, 0, 0, 0.3, 0.45, mixInk(bone, '#ffffff', 0.6), bone, shade), 0.03, ...curve([0.08, 0.2], [0.3, -0.04], [0.7, -0.02], [0.99, 0.2]), ...curve([0.99, 0.2], [0.76, 0.34], [0.4, 0.44], [0.08, 0.2]))
  line(g, shade, 0.022, [0.2, 0.2], [0.8, 0.18])
}
/** One half of the cup over a sucker, hinged at the left; its flat edge meets the other half's. */
const petal = (g: Pen) => {
  const back = curve([0.04, 0.6], [0.08, 0.02], [0.7, -0.02], [0.97, 0.9])
  outline(g, slide(g, 0.2, 0, 0.6, 0.95, '#fbfbec', BONE, SHADE, DEEP), 0.045, ...back, [0.5, 0.93], [0.06, 0.9])
  for (const k of [0.78, 0.55, 0.32]) line(g, mixInk(SHADE, DEEP, 0.3), 0.03, ...back.slice(1).map(([x, y]): Spot => [0.08 + (x - 0.08) * (0.3 + k * 0.7), 0.9 + (y - 0.9) * k]))
}
const partArt = () => sculpt(CELLS, 1, 110, g => {
  const cell = (i: number, draw: () => void) => { g.save(); g.translate(i, 0); draw(); g.restore() }
  cell(JOINT, () => joint(g, FLESH, GUT, BONE, SHADE))
  cell(DEAD, () => joint(g, '#4a565c', '#1c2830', '#98a09c', '#5c686c'))
  cell(MOUTH, () => {
    // Soft lips in three lobes round a dark throat, seen a little from the side.
    outline(g, slide(g, 0, 0.05, 0, 0.95, mixInk(FLESH, BONE, 0.55), FLESH, GUT), 0.035, ...curve([0.02, 0.28], [0.3, 0.28], [0.5, 0.2], [0.66, 0.04]), [0.8, 0.12], [0.82, 0.34], [0.9, 0.5], [0.82, 0.66], [0.8, 0.88], ...curve([0.66, 0.96], [0.5, 0.8], [0.3, 0.72], [0.02, 0.72]))
    for (const x of [0.16, 0.3, 0.44]) line(g, mixInk(GUT, INK, 0.35), 0.03, ...curve([x, 0.3 - x * 0.12], [x + 0.08, 0.42], [x + 0.08, 0.58], [x, 0.7 + x * 0.12]))
    outline(g, slide(g, 0, 0.05, 0, 0.95, '#d4efe6', '#6fb0b4', '#235c68'), 0.03, [0.66, 0.05], [0.8, 0.12], [0.82, 0.34], [0.9, 0.5], [0.82, 0.66], [0.8, 0.88], [0.66, 0.95], [0.58, 0.7], [0.56, 0.5], [0.58, 0.3])
    disc(g, INK, 0.72, 0.5, 0.11, 0.33); disc(g, '#04141c', 0.735, 0.5, 0.085, 0.28)
  })
  cell(HOSE, () => {
    outline(g, slide(g, 0, 0.14, 0, 0.86, mixInk(FLESH, BONE, 0.45), FLESH, GUT), 0.035, ...curve([0.05, 0.3], [0.3, 0.1], [0.7, 0.1], [0.95, 0.3]), ...curve([0.95, 0.7], [0.7, 0.9], [0.3, 0.9], [0.05, 0.7]))
    line(g, mixInk(GUT, INK, 0.3), 0.04, [0.2, 0.24], [0.25, 0.5], [0.2, 0.76]); line(g, mixInk(GUT, INK, 0.3), 0.04, [0.8, 0.24], [0.85, 0.5], [0.8, 0.76])
    line(g, mixInk(FLESH, '#a8f0ec', 0.45), 0.05, [0.32, 0.36], [0.68, 0.36])
  })
  cell(PETAL, () => petal(g))
  cell(CHIPPED, () => {
    petal(g)
    g.globalCompositeOperation = 'destination-out'
    poly(g, '#000', [1, 0], [0.68, 0], [0.76, 0.24], [0.6, 0.34], [0.78, 0.5], [0.66, 0.62], [0.84, 0.9], [1, 1])
    g.globalCompositeOperation = 'source-over'
    line(g, INK, 0.04, [0.66, 0.1], [0.74, 0.25], [0.58, 0.35], [0.76, 0.51], [0.64, 0.63], [0.74, 0.76]); line(g, INK, 0.028, [0.58, 0.35], [0.34, 0.3], [0.26, 0.45])
  })
  cell(BULB, () => {
    disc(g, INK, 0.46, 0.5, 0.45, 0.48); disc(g, ball(g, 0.46, 0.5, 0.46, '#ffc2bc', '#d8365a'), 0.46, 0.5, 0.41, 0.44)
    for (const y of [0.18, 0.34, 0.66, 0.82]) line(g, '#ffc4d0', 0.045, [0.14, 0.5 + (y - 0.5) * 0.8], [0.5, 0.5 + (y - 0.5) * 1.1], [0.74, 0.5 + (y - 0.5) * 0.7])
    disc(g, '#a01844', 0.77, 0.5, 0.13, 0.26); disc(g, '#ffd8dc', 0.755, 0.5, 0.11, 0.22); disc(g, '#4a0620', 0.78, 0.5, 0.075, 0.15)
  })
  cell(STUMP, () => {
    outline(g, slide(g, 0, 0.1, 0, 0.9, BONE, SHADE, DEEP), 0.035, [0.06, 0.18], [0.5, 0.12], [0.62, 0.24], [0.52, 0.36], [0.74, 0.46], [0.56, 0.6], [0.68, 0.76], [0.48, 0.88], [0.06, 0.82])
    poly(g, '#5a2436', [0.44, 0.2], [0.54, 0.24], [0.46, 0.36], [0.66, 0.46], [0.49, 0.58], [0.6, 0.75], [0.44, 0.8], [0.36, 0.5])
  })
  cell(DROP, () => {
    outline(g, ball(g, 0.6, 0.5, 0.4, '#f4ffff', '#18a8c0'), 0.03, ...curve([0.04, 0.5], [0.4, 0.42], [0.5, 0.14], [0.72, 0.16]), ...curve([0.72, 0.16], [1.06, 0.2], [1.06, 0.8], [0.72, 0.84]), ...curve([0.72, 0.84], [0.5, 0.86], [0.4, 0.58], [0.04, 0.5]))
  })
  cell(PRISM, () => {
    // A drop that set hard, hanging down.
    line(g, GUT, 0.05, [0.5, 0], [0.5, 0.2])
    outline(g, slide(g, 0.3, 0.2, 0.7, 0.9, '#f2ffff', '#7fd4dc', '#1e6c80'), 0.035, [0.5, 0.16], [0.68, 0.52], [0.62, 0.8], [0.5, 0.97], [0.38, 0.8], [0.32, 0.52])
    line(g, '#ffffff', 0.03, [0.46, 0.3], [0.4, 0.55], [0.46, 0.84]); line(g, '#2a8ca0', 0.025, [0.5, 0.2], [0.55, 0.55], [0.5, 0.95])
  })
  cell(SEAT, () => {
    // Where a sucker sits in the wall: a knuckle of bone, open to the right.
    outline(g, slide(g, 0, 0, 0.6, 1, BONE, SHADE, DEEP), 0.045, ...curve([0.6, 0.04], [0.2, 0.0], [0.04, 0.2], [0.06, 0.5]), ...curve([0.06, 0.5], [0.04, 0.8], [0.2, 1], [0.6, 0.96]), [0.72, 0.8], [0.74, 0.5], [0.72, 0.2])
    disc(g, INK, 0.64, 0.5, 0.14, 0.4); disc(g, '#2a1420', 0.65, 0.5, 0.1, 0.35)
    for (const y of [0.2, 0.36, 0.64, 0.8]) line(g, DEEP, 0.03, [0.16 + Math.abs(y - 0.5) * 0.3, y], [0.5, 0.5 + (y - 0.5) * 1.2])
  })
}, g => {
  const at = (i: number, draw: () => void) => { g.save(); g.translate(i, 0); draw(); g.restore() }
  at(HOSE, () => { disc(g, '#50e8f0a0', 0.52, 0.5, 0.4, 0.3) })
  at(MOUTH, () => disc(g, AMBER, 0.72, 0.5, 0.16, 0.42))
  at(BULB, () => disc(g, '#ffffffb0', 0.46, 0.5, 0.42, 0.45))
  at(DROP, () => disc(g, '#ffffffd0', 0.7, 0.5, 0.3, 0.32))
  at(PRISM, () => poly(g, '#ffffff60', [0.5, 0.2], [0.66, 0.52], [0.5, 0.95], [0.34, 0.52]))
})

/** The burning brine: one flat glowing line, alive from edge to edge. Drawn once behind the Bell and once, thin, over it. */
function createBrine(chop: Node<'float'>) {
  const level = uniform(0)
  const [left, right] = [uniform(0), uniform(0)]
  const wave = (k: number, v: number, seed: number) => sin(here.x.mul(k).add(time.mul(v)).add(seed))
  const surface = level.add(wave(1.7, 1.3, 0).mul(0.02).add(wave(4.1, -2.3, 1).mul(0.014))).add(wave(2.9, 4.7, 2).mul(wave(1.3, -3.1, 4)).add(wave(8.3, 9, 5).mul(0.35)).mul(chop).mul(0.1))
  const down = here.y.sub(surface).toVar()
  const wall = min(here.x.sub(left), right.sub(here.x)).toVar()
  const inside = smoothstep(-0.45, 0.02, wall)
  const under = smoothstep(-0.015, 0.02, down)
  // Light nets, stretched and folding.
  const net = (scale: number, v: number, seed: number) => {
    const p = vec2(here.x, down.mul(1.5)).mul(scale)
    const bend = vec2(sin(p.y.mul(1.7).add(time.mul(v)).add(seed)), sin(p.x.mul(1.3).sub(time.mul(v * 0.8)))).mul(0.7)
    const q = p.add(bend)
    return abs(sin(q.x).add(sin(q.y))).mul(0.5).oneMinus().pow(6)
  }
  const nets = net(1.5, 0.9, 0).add(net(2.7, -1.2, 2).mul(0.6)).mul(exp(down.mul(-0.55)))
  // Bubbles, each in a cell of its own, all on their way up.
  const bubbles = (scale: number, v: number, seed: number) => {
    const q = vec2(here.x, here.y.add(time.mul(v))).mul(scale).add(seed)
    const id = q.floor()
    const dice = fract(sin(dot(id, vec2(127.1, 311.7))).mul(43758.5))
    const off = fract(q).sub(0.5).sub(vec2(dice.sub(0.5).mul(0.5).add(sin(time.mul(3).add(dice.mul(30))).mul(0.08)), 0))
    const r = dice.mul(0.12).add(0.05)
    return smoothstep(r, r.mul(0.7), off.length()).mul(smoothstep(r.mul(0.45), r.mul(0.85), off.length()).add(0.15)).mul(step(0.8, fract(dice.mul(19.7))))
  }
  const rising = bubbles(1.8, 0.9, 0).add(bubbles(3.1, 1.5, 7).mul(0.7)).mul(smoothstep(0, 0.3, down))
  // Foam lies along the surface, and heaps up against stone.
  const crowd = exp(max(wall, 0).mul(-2.2)).mul(0.24).add(chop.mul(0.05)).add(0.035)
  const lather = sin(here.x.mul(13).add(sin(here.x.mul(5.1).add(time)).mul(2)).add(time.mul(1.7))).mul(sin(here.x.mul(23).sub(time.mul(2.3)))).mul(0.5).add(0.6)
  const foam = smoothstep(crowd.mul(lather), crowd.mul(lather).mul(0.3), down).mul(under)
  const lip = exp(down.mul(-11))
  const deep = smoothstep(0, 5, down)
  const body = mix(vec3(0.01, 0.17, 0.25), vec3(0.002, 0.03, 0.065), deep.sqrt())
  const skin = body.add(vec3(0.1, 0.85, 0.9).mul(nets).mul(0.2)).add(vec3(0.5, 1, 1).mul(rising).mul(0.6)).add(vec3(0.5, 1.9, 2).mul(lip)).add(vec3(1.5, 2.4, 2.3).mul(foam))
  // It burns: a shiver of light stands on it.
  const fume = exp(down.mul(3.4)).mul(under.oneMinus()).mul(sin(here.x.mul(3.1).add(time.mul(1.9))).mul(sin(here.x.mul(1.27).sub(time.mul(1.1)))).mul(0.35).add(0.65))

  const cover = (thick: number, layer: number) => {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
    material.colorNode = mix(vec3(0.12, 0.9, 1), skin, under)
    material.opacityNode = clamp(mix(fume.mul(0.3), max(float(0.7).add(deep.mul(0.16)), max(lip, foam)), under).mul(inside).mul(thick), 0, 1)
    const mesh = new Mesh(new PlaneGeometry(1, 1), material)
    mesh.renderOrder = layer
    return mesh
  }
  const sheets = [cover(1, 5.75), cover(0.34, 6.3)]
  return {
    sheets,
    /** Fills a room up to `row`. Nothing shows while it is dry. */
    fill(room: { left: number; right: number; floor: number }, row: number) {
      level.value = row
      left.value = room.left
      right.value = room.right
      const top = row - 1.4
      for (const mesh of sheets) {
        mesh.visible = row < room.floor - 0.03
        mesh.scale.set(room.right - room.left + 0.8, room.floor - top, 1)
        mesh.position.set((room.left + room.right) / 2, -(top + room.floor) / 2, 0)
      }
    },
  }
}

const TRUNK = 1.75
const LOOSE = 3.4
const POINTS = 12

/** A chandelier of trunks that grew into the roof. Hoses run from it to its suckers in the walls, and the tide it draws up is the only lamp it needs. */
export const siphon: KeeperSlot<Siphon> = inSlices({ rootArt, bodyArt, lidArt, partArt }, (kit, art) => {
  const { group, stamps, glow, flare, emit, dust, chips, sparks, shake } = kit
  const chop = uniform(0)
  const brine = createBrine(chop)
  const root = figure(art.rootArt, 9, 2.4, 0, 0, 4.85, { gloss: 0.8 })
  const body = new Group()
  const hull = figure(art.bodyArt, 5.6, 3.4, 0, 0, 5.55, { gloss: 1 })
  const lids = [1, -1].map(side => {
    const f = figure(art.lidArt, 1.3, 0.6, 0, 0, 5.62, { gloss: 0.8 })
    f.mesh.scale.y = side
    return { f, side }
  })
  body.add(hull.mesh, ...lids.map(l => l.f.mesh))
  group.add(root.mesh, body, ...brine.sheets)
  const back = stamps(art.partArt, { columns: CELLS, max: 400, layer: 4.9 })
  const front = stamps(art.partArt, { columns: CELLS, max: 200, layer: 5.5 })
  const over = stamps(art.partArt, { columns: CELLS, max: 30, layer: 5.85 })
  const look = createEye(kit, 0.86, 5.58)

  let of: Siphon | undefined
  /** `swell` is how full the mouth is, `back` how far it is drawn back to spit, `face` the way it points, `dry` until a torn one meets the brine. */
  let trunks: { rope: Rope; long: number; swell: number; back: number; face: number; dry: boolean }[] = []
  /** Garlands from the body along the roof and down the walls, one list of lengths per sucker. */
  let hoses: { rope: Rope; long: number; from: Spot | undefined; to: Spot }[][] = []
  /** Turn of the whole body about the roof and its speed, how far it has come down, how wide the eye is, the row the brine is drawn at. */
  let tilt = 0
  let tiltSpeed = 0
  let drop = 0
  let dropSpeed = 0
  let lid = 0
  let row = 0
  /** Seconds of light its fall still gets: the lamps of the fight are out by then. */
  let mourn = 0
  /** Seconds its ropes still have to swing to hang at rest: run off in the first few frames, since all at once is a hitch. */
  let unrest = 0

  const place = (k: Siphon, down: number) => {
    of = k
    trunks = k.trunks.map(t => ({ rope: createRope(POINTS, t.root, k.y, TRUNK), long: TRUNK, swell: 0, back: 0, face: Math.PI / 2, dry: t.mode !== 'torn' }))
    hoses = k.suckers.map((s, i) => {
      const roof = k.y - 1.9
      const near = s.x + s.side * 0.2
      // The lowest one runs behind the highest.
      const hooks: Spot[] = [[k.x + s.side * (i ? 4.3 : 5.2), roof + (i ? 0.35 : 0.15)], [near - s.side * (i ? 0.35 : 0), roof + (i ? 0.5 : 0.3)], [near, s.y - 0.3]]
      return hooks.map((to, n) => {
        const from = n ? hooks[n - 1] : undefined
        const [x, y] = from ?? [k.x, roof + 0.5]
        const long = Math.hypot(to[0] - x, to[1] - y) * [1.12, 1.16, 1.03][n]! - (n ? 0 : 0.9)
        return { rope: createRope(9, (x + to[0]) / 2, y, long), long, from, to }
      })
    })
    tilt = tiltSpeed = dropSpeed = 0
    drop = down
    lid = mourn = 0
    row = k.level
    unrest = 3
  }

  /** From the body's own axes to the room. */
  const at = (k: Siphon, x: number, y: number): Spot => {
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)]
    const up = y + 1.9
    return [k.x + x * c - up * s, k.y - 1.9 + drop + x * s + up * c]
  }

  const moveRopes = (k: Siphon, dt: number, floor: number) => {
    k.trunks.forEach((t, i) => {
      const it = trunks[i]!
      const [rx, ry] = at(k, t.root - k.x, 0)
      const torn = t.mode === 'torn'
      const chord = Math.hypot(t.x - rx, t.y - ry)
      it.long = damp(it.long, torn ? LOOSE : Math.max(TRUNK, chord * (t.mode === 'sweep' ? 1.14 : 1.18)), 14, dt)
      it.back = damp(it.back, t.mode === 'aim' ? 0.75 : 0, t.mode === 'aim' ? 5 : 30, dt)
      const away = Math.hypot(t.aimX - t.x, t.aimY - t.y) || 1
      const [tx, ty] = [t.x - ((t.aimX - t.x) / away) * it.back, t.y - ((t.aimY - t.y) / away) * it.back]
      // Torn off it falls, and lies where it fell.
      swing(it.rope, dt, it.long, () => { if (!torn) { pin(it.rope, 0, rx, ry); pin(it.rope, -1, tx, ty) } }, torn ? { floor: floor - 0.22, drag: 1.2 } : { gravity: 30, drag: 3 })
    })
    k.suckers.forEach((s, i) => hoses[i]!.forEach(({ rope, long, from, to }, n) => {
      const start = from ?? at(k, s.side * 0.95, -1.75)
      swing(rope, dt, long, () => {
        if (!from || !k.beaten) pin(rope, 0, ...start)
        if (!k.beaten && (n < 2 || s.hp > 0)) pin(rope, -1, ...to)
      }, { gravity: 18, drag: 3, floor: floor - 0.15 })
    }))
  }

  const drawTrunk = (k: Siphon, t: Trunk, i: number, clock: number, dt: number) => {
    const it = trunks[i]!
    const { rope, swell } = it
    const torn = t.mode === 'torn'
    const spitting = t.mode === 'squirt' || t.mode === 'aim'
    const flash = k.flash > 0 ? 0.5 : 0
    const n = rope.x.length
    const lastTurn = Math.atan2(rope.y[n - 1]! - rope.y[n - 3]!, rope.x[n - 1]! - rope.x[n - 3]!)
    const want = spitting ? Math.atan2(t.aimY - t.y, t.aimX - t.x) : t.mode === 'sweep' ? (t.dir > 0 ? 0 : Math.PI) : lastTurn
    // The short way round.
    it.face += Math.atan2(Math.sin(want - it.face), Math.cos(want - it.face)) * (1 - Math.exp(-14 * dt))
    const mouth = 0.86 + swell * 0.34 + Math.sin(clock * 2.2 + i * 2) * 0.03
    // A mouth about to do something is seen through the brine.
    const sheet = swell > 0.3 ? over : front
    sheet.put(rope.x[n - 1]!, rope.y[n - 1]!, 0.86, mouth, { cell: torn ? DEAD : MOUTH, turn: it.face, glow: torn ? 0 : swell * 4 })
    walk(rope, 0.24, (x, y, turn, far) => {
      if (far < 0.22) return
      // A gulp runs down to the mouth before it spits.
      const gulp = swell * Math.exp(-((far - 0.5 - ((clock * 5) % 2)) ** 2) * 5) * 0.3
      const w = Math.min(0.96, 0.6 + far * 0.2) + gulp
      front.put(x, y, 0.5, (torn ? w * 0.9 : w) * (Math.cos(turn) < 0 ? -1 : 1), { cell: torn ? DEAD : JOINT, turn, flash })
    })
    if (!torn) return
    const [x, y] = at(k, t.root - k.x, 0.12)
    front.put(x, y, 0.6, 0.62, { cell: STUMP, turn: Math.PI / 2 + tilt })
  }

  const drawSucker = (k: Siphon, s: Sucker, i: number, clock: number, chance: (n: number) => boolean) => {
    const turn = s.side > 0 ? Math.PI : 0
    const out = -s.side
    const wall = s.x + s.side * 0.35
    const dead = s.hp <= 0
    // Its hose carries what it drinks, one gulp after the other.
    let run = 0
    for (const { rope } of [...hoses[i]!].reverse()) {
      let last = 0
      walk(rope, 0.27, (x, y, along, far) => {
        last = far
        const gulp = dead ? 0 : Math.max(0, Math.sin((run + far) * 1.5 + clock * (s.open > 0.5 ? 9 : 1.6))) ** 6
        back.put(x, y, 0.4, 0.42 + gulp * (0.05 + s.open * 0.2), { cell: HOSE, turn: along, glow: gulp * (0.7 + s.open * 3) })
      })
      run += last
    }
    if (!k.beaten) for (const { to } of hoses[i]!.slice(0, 2)) back.put(to[0], to[1] - 0.12, 0.8, 0.66, { cell: SEAT, turn: Math.PI / 2 })
    // Drops that set hard hang from the two lengths under the roof.
    if (!k.beaten && i) for (const { rope } of hoses[i]!.slice(0, 2)) walk(rope, 0.5, (x, y, _, far) => {
      const h = 0.5 + 0.28 * Math.sin(far * 4.1 + i)
      const sway = Math.sin(clock * 1.3 + x) * 0.06 - tiltSpeed * 0.5
      back.put(x - Math.sin(sway) * h * 0.5, y + 0.1 + h * 0.5, h * 0.8, h, { cell: PRISM, turn: sway, glow: 0.5 + 0.4 * Math.sin(clock * 1.7 + x * 3) })
    })
    back.put(wall + out * 0.12, s.y, 0.95, 1.5, { cell: SEAT, turn })
    if (dead) {
      back.put(wall + out * 0.42, s.y, 0.55, 0.8, { cell: STUMP, turn })
      if (chance(3)) emit({ kind: 'spark', x: wall + out * 0.6, y: s.y + 0.25, vx: out * 0.4, vy: 0.5, gravity: 9, size: 0.06, life: 0.9, color: BRINE })
      return
    }
    const beat = Math.sin(clock * 9) * 0.5 + 0.5
    const swell = s.open * (1.12 + beat * 0.1)
    if (s.open > 0) back.put(wall + out * (0.14 + s.open * 0.36), s.y, swell, swell * 1.08, { cell: BULB, turn, glow: 0.2 + s.open * (0.55 + beat * 0.45), flash: k.flash > 0 ? 0.5 : 0 })
    // Shut, the two halves of its cup meet in a beak; open, they fold back against the wall.
    const tremble = s.open > 0 && s.open < 1 ? Math.sin(clock * 70) * 0.05 : 0
    for (const side of [-1, 1]) {
      const angle = side * out * (s.open * 1.75 + tremble)
      const [c, n] = [Math.cos(angle), Math.sin(angle)]
      const [hx, hy] = [out * 0.42, side * 0.24]
      back.put(wall + out * 0.2 + hx * c - hy * n, s.y + side * (0.02 + s.open * 0.3) + hx * n + hy * c, out * 0.95, side * -0.72, { cell: side < 0 && s.hp < k.max / 6 + 1e-6 ? CHIPPED : PETAL, turn: angle })
    }
    if (s.open > 0.05) glow(s.x + out * 0.4, s.y, 3, PINK, s.open * (0.8 + beat * 0.3))
  }

  return {
    draw(k, { lease, clock, dt, chance }) {
      const room = lease.chambers.find(c => c.keeper === k)!
      const { floor } = room
      // Beaten it comes down. The endings that wake it find it back under its roof.
      const { ending } = lease.finale
      const down = k.beaten && ending !== 'ring' && ending !== 'shut' ? floor - k.y - 0.1 : 0
      if (of !== k) place(k, down)

      // The tide. After a fight ends it runs off instead of being gone.
      row = Math.abs(k.level - row) > 0.3 ? row + Math.sign(k.level - row) * Math.min(Math.abs(k.level - row), 4 * dt) : k.level
      const running = k.awake && (k.mode === 'move' || k.mode === 'dip')
      const restless = k.awake && k.mode === 'rest' && k.t < 0.7
      chop.value = damp(chop.value, running ? 0.75 : restless ? 1 : 0.18, 5, dt)
      brine.fill(room, row)
      const wet = row < floor - 0.03
      if (wet) {
        const wide = room.right - room.left
        for (let x = 0; x < 8; x++) glow(room.left + ((x + 0.5) * wide) / 8, row + 0.2, 4.4, BRINE, 0.25 + 0.08 * Math.sin(clock * 3 + x * 1.9) + chop.value * 0.12)
        if (chance(16 + chop.value * 30)) emit({ kind: 'dust', x: room.left + Math.random() * wide, y: row - 0.05, vx: 0, vy: -0.8, size: 0.16, life: 0.9, color: '#8fe8ec' })
        if (chance(10 * chop.value)) emit({ kind: 'spark', x: room.left + Math.random() * wide, y: row, vx: (Math.random() - 0.5) * 2, vy: -2.4, gravity: 9, size: 0.05, life: 0.5, color: BRINE })
      }

      // The body swings from the roof, pushed about by its own trunks and by whatever hits it.
      const pull = k.trunks.reduce((sum, t) => sum + (t.mode === 'torn' ? 0 : t.x - t.root), 0)
      const lame = (k.trunks[0]!.mode === 'torn' ? 0.05 : 0) - (k.trunks[2]!.mode === 'torn' ? 0.05 : 0)
      if (down) {
        mourn = Math.max(0, mourn - dt)
        if (mourn) flare(k.x, k.y + drop * 0.7 - 1, 11, '#ffd3a4', Math.min(1, mourn))
        if (drop < down) {
          dropSpeed += 24 * dt
          drop = Math.min(down, drop + dropSpeed * dt)
          if (drop === down) {
            shake(0.9)
            dust(k.x, floor - 0.2, 30, 9, '#7fa0b0')
            chips(k.x, floor - 0.6, BONE, 26, 8)
            dropSpeed = 0
          }
        }
      } else {
        drop = 0
        mourn = 4
      }
      const lean = k.beaten ? (drop > 1 ? 0.16 : 0) : lame + Math.max(-0.12, Math.min(0.12, -pull * 0.02)) + Math.sin(clock * 0.9) * (k.awake ? 0.018 : 0.01)
      tiltSpeed += ((lean - tilt) * 40 - tiltSpeed * 5) * dt
      if (k.flash > 0.1) tiltSpeed += (Math.random() - 0.5) * 2
      tilt += tiltSpeed * dt
      moveRopes(k, unrest > 0 ? 0.2 : dt, floor)
      unrest = Math.max(0, unrest - 0.2)

      root.mesh.position.set(k.x, 1.9 - k.y, 0)
      const breath = Math.sin(clock * (k.awake ? 2.4 : 1.1))
      body.position.set(k.x, 1.9 - k.y - drop, 0)
      body.rotation.z = -tilt
      hull.mesh.position.set(0, -1.9 + 1.3, 0)
      hull.mesh.scale.set(1 - breath * 0.012, 1 + breath * 0.014, 1)
      hull.glow.value = k.awake ? 1.4 + breath * 0.5 : 0.25 + breath * 0.15
      hull.flash.value = root.flash.value = k.flash > 0 ? 0.5 : 0

      const gone = k.suckers.filter(s => s.hp <= 0).length
      lid = damp(lid, !k.awake ? 0 : k.amber ? 1 : 0.78 - gone * 0.12, k.amber ? 16 : 5, dt)
      const [ex, ey] = at(k, 0, -0.98)
      look(ex, ey, k.lookX, k.lookY, k.amber, lid)
      const blink = k.awake && clock % 4.3 < 0.12 ? 0.1 : 1
      for (const { f, side } of lids) {
        const cover = 1 - lid * blink * (side > 0 ? 1 : 0.9)
        f.mesh.scale.set(1, side * Math.max(0.12, cover), 1)
        f.mesh.position.set(0, -0.98 + side * (0.52 - 0.3 * Math.max(0.12, cover)), 0)
        f.mesh.rotation.z = side > 0 && k.amber ? 0.12 : 0
      }

      k.suckers.forEach((s, i) => drawSucker(k, s, i, clock, chance))
      for (const [x, y, h] of [[-1.98, -0.55, 0.7], [-0.78, -0.2, 0.55], [-0.52, -0.1, 0.8], [0.55, -0.1, 0.8], [0.8, -0.2, 0.55], [1.96, -0.6, 0.75]] as const) {
        const [px, py] = at(k, x, y + h / 2)
        back.put(px, py, h * 0.8, h, { cell: PRISM, turn: tilt - tiltSpeed * 0.4, glow: 0.5 + 0.4 * Math.sin(clock * 1.7 + x * 5) })
      }
      k.trunks.forEach((t, i) => {
        const it = trunks[i]!
        const warning = t.mode === 'draw' || t.mode === 'aim'
        it.swell = damp(it.swell, warning || t.mode === 'squirt' ? 1 : t.mode === 'sweep' ? 0.6 : 0, 9, dt)
        drawTrunk(k, t, i, clock, dt)
        const low = Math.max(...it.rope.y)
        if (t.mode === 'torn' && it.dry && low > row) {
          it.dry = false
          sparks(it.rope.x[0]!, row, BRINE, 26, 5, 4)
          dust(it.rope.x[0]!, row, 8, 3, '#8fe8ec')
        }
        if (warning) glow(t.x, t.y, 2.2, AMBER, it.swell * 0.9)
        if (wet && t.mode === 'hang' && chance(0.7)) emit({ kind: 'spark', x: t.x, y: t.y + 0.4, vx: 0, vy: 0.5, gravity: 9, size: 0.05, life: 0.9, color: BRINE })
      })
      for (const d of k.drops) {
        over.put(d.x, d.y, 0.75, 0.55, { cell: DROP, turn: Math.atan2(d.vy, d.vx), glow: 1.3 })
        glow(d.x, d.y, 1.8, BRINE, 0.8)
        if (chance(30)) emit({ kind: 'spark', x: d.x, y: d.y, vx: (Math.random() - 0.5) * 1.5, vy: 0, gravity: 9, size: 0.05, life: 0.4, color: BRINE })
      }
    },
  }
})
