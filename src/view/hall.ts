import { AdditiveBlending, Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { abs, atan, exp, length, positionLocal, sin, smoothstep, uniform, vec3 } from 'three/tsl'
import { TUNE } from '../sim/script.ts'
import { HATCH, WHEEL, hasMark, type Chamber } from '../sim/lease.ts'
import { at } from '../sim/world.ts'
import type { Kit, Now } from './kit.ts'
import { clock, here } from './light.ts'
import { INK, box, disc, figure, line, mixInk, poly, sculpt, slide, type Pen, type Spot } from './paint.ts'

const STONE = '#3a4558'
const CUT = '#0b0f1a'
const EDGE = '#7488a0'
const INLAY = '#6fc0c8'
const HUB = { x: WHEEL.x, y: WHEEL.floor - 3.55 }
const DOOR = 3.3

/** A line cut in stone: dark, with the light caught on its lower lip. */
const cut = (g: Pen, w: number, ...p: Spot[]) => { line(g, EDGE, w, ...p.map(([x, y]) => [x + w * 0.4, y + w * 0.55] as const)); line(g, CUT, w, ...p) }
const ring = (g: Pen, w: number, x: number, y: number, r: number, from = 0, to = 7) => { for (const [c, d] of [[EDGE, w * 0.5], [CUT, 0]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x + d * 0.7, y + d, r, from, to); g.stroke() } }
/** Stone left standing where the rest was taken away. */
const raise = (g: Pen, ...p: Spot[]) => { poly(g, CUT, ...p.map(([x, y]) => [x + 0.05, y + 0.06] as const)); poly(g, mixInk(STONE, '#ffffff', 0.2), ...p); line(g, mixInk(STONE, '#ffffff', 0.42), 0.025, ...p, p[0]!) }
const inlay = (g: Pen, w: number, ...p: Spot[]) => { line(g, CUT, w + 0.05, ...p); line(g, INLAY, w, ...p) }
const waves = (x0: number, x1: number, y: number, high: number, long: number): Spot[] => Array.from({ length: Math.round((x1 - x0) / 0.1) + 1 }, (_, i) => [x0 + i * 0.1, y + Math.sin(((x0 + i * 0.1) / long) * 6.283) * high] as const)

function courses(g: Pen, w: number, h: number) {
  box(g, CUT, 0, 0, w, h)
  let n = 7
  for (let y = 0, row = 0; y < h; y += 1.1, row++) for (let x = -(row % 2) * 1.05; x < w; x += 2.1) {
    n = (n * 16807) % 2147483647
    const c = mixInk(STONE, INK, 0.3 + (n % 100) / 520)
    box(g, slide(g, x, y, x + 1, y + 1.1, mixInk(c, '#ffffff', 0.1), c), x + 0.02, y + 0.02, 2.06, 1.06, 0.05)
  }
}
/** One of them: a long coat, a hood, four elbows. `lift` is how high the hands are. */
function person(g: Pen, x: number, y: number, s: number, lift: number, way = 1) {
  g.save(); g.translate(x, y); g.scale(s * way, s)
  raise(g, [-0.26, 0], [-0.2, -0.62], [-0.13, -1.02], [0.13, -1.02], [0.2, -0.62], [0.26, 0])
  for (const [y0, reach] of [[-0.92, 0.95], [-0.68, 0.8]] as const) for (const side of [1, -1]) { const hand: Spot = [side * reach * 0.62, y0 - lift * (side > 0 ? 1 : 0.7)]; const elbow: Spot = [side * reach * 0.5, y0 + 0.24 - lift * 0.3]; line(g, CUT, 0.13, [side * 0.1, y0], elbow, hand); line(g, mixInk(STONE, '#ffffff', 0.32), 0.075, [side * 0.1, y0], elbow, hand) }
  disc(g, CUT, 0.03, -1.2, 0.19, 0.22); disc(g, mixInk(STONE, '#ffffff', 0.26), 0, -1.22, 0.17, 0.2); disc(g, CUT, 0.05, -1.2, 0.08, 0.1)
  g.restore()
}
/** A ship as on the plain, stern first. */
function ship(g: Pen, x: number, y: number, s: number) {
  g.save(); g.translate(x, y); g.scale(s, s)
  raise(g, [-1, -0.42], [-0.72, 0.18], [-0.2, 0.36], [0.5, 0.3], [0.95, 0], [1.1, -0.3], [0.5, -0.12], [-0.4, -0.1])
  ring(g, 0.07, -1.05, -0.62, 0.18, -2.6, 2.4); cut(g, 0.05, [0, -0.1], [0, -1.05]); raise(g, [0.06, -1], [0.06, -0.28], [0.62, -0.34])
  g.restore()
}
const sunCut = (g: Pen, x: number, y: number, r: number) => { disc(g, CUT, x + 0.04, y + 0.05, r); disc(g, mixInk(STONE, '#ffffff', 0.3), x, y, r); for (let i = 0; i < 16; i++) { const a = i * 0.3927; cut(g, 0.045, [x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35], [x + Math.cos(a) * r * (i % 2 ? 1.7 : 2.1), y + Math.sin(a) * r * (i % 2 ? 1.7 : 2.1)]) } }

/** Three pictures, 27 by 11, with a pillar standing between each and the next: there is a sea; it gets thin and everybody builds something; it is put to bed. */
const muralArt = sculpt.bind(undefined, 27, 11, 46, g => {
  courses(g, 27, 11)
  for (const y of [0.45, 0.75]) inlay(g, 0.04, ...waves(0, 27, y, 0.12, 1.35))
  for (const y of [1.15, 9.75]) cut(g, 0.07, [0, y], [27, y])
  for (const x of [7.05, 7.95, 19.05, 19.95]) cut(g, 0.06, [x, 1.15], [x, 9.75])
  sunCut(g, 1.6, 2.4, 0.36)
  for (const [x, y] of [[4.4, 2], [5.4, 2.5], [3.5, 2.7]] as const) cut(g, 0.05, [x - 0.3, y], [x - 0.1, y - 0.14], [x, y], [x + 0.1, y - 0.14], [x + 0.3, y])
  ship(g, 2.6, 4.3, 1); ship(g, 5.4, 4.45, 0.75)
  for (let i = 0; i < 7; i++) cut(g, 0.06, ...waves(0.3, 6.8, 4.95 + i * 0.68, 0.09 + i * 0.012, 1.1 + i * 0.12))
  for (const [x, y, s] of [[1.4, 6.3, 0.5], [2.2, 6.7, 0.4], [4.9, 7.4, 0.6], [3.2, 8.4, 0.45], [5.6, 6.2, 0.36]] as const) { raise(g, [x - s * 0.7, y], [x - s * 0.2, y - s * 0.32], [x + s * 0.4, y], [x + s * 0.75, y - s * 0.26], [x + s * 0.75, y + s * 0.26], [x + s * 0.4, y], [x - s * 0.2, y + s * 0.3]) }

  // The sky has come closer, the water lower, and there is a line of people.
  sunCut(g, 9.4, 2.7, 0.62)
  cut(g, 0.05, ...waves(8.3, 11.4, 9.15, 0.06, 1.2)); cut(g, 0.05, ...waves(8.3, 11, 9.45, 0.06, 1.2))
  ring(g, 0.16, 13.5, 4.6, 1.75); ring(g, 0.07, 13.5, 4.6, 1.35); ring(g, 0.09, 13.5, 4.6, 0.4)
  for (let i = 0; i < 10; i++) { const a = i * 0.6283; cut(g, 0.08, [13.5 + Math.cos(a) * 0.45, 4.6 + Math.sin(a) * 0.45], [13.5 + Math.cos(a) * 1.35, 4.6 + Math.sin(a) * 1.35]); const p = (r: number, d: number): Spot => [13.5 + Math.cos(a + d) * r, 4.6 + Math.sin(a + d) * r]; raise(g, p(1.8, -0.13), p(2.2, -0.13), p(2.2, 0.13), p(1.8, 0.13)) }
  for (let i = 0; i < 6; i++) { raise(g, [11.2 - i * 0.02, 9.6 - i * 0.42], [15.8, 9.6 - i * 0.42], [15.8, 9.24 - i * 0.42], [11.2 + (i % 2) * 0.2, 9.24 - i * 0.42]); for (let x = 11.9; x < 15.6; x += 0.9) cut(g, 0.03, [x + (i % 2) * 0.4, 9.6 - i * 0.42], [x + (i % 2) * 0.4, 9.24 - i * 0.42]) }
  for (const [x, y, lift, way] of [[8.9, 8.9, 0.75, 1], [10.1, 8.9, 0.75, 1], [11.6, 7, 0.95, 1], [15.4, 7, 0.95, -1], [16.8, 9.6, 0.75, -1], [18.1, 9.6, 0.75, -1]] as const) { person(g, x, y, 0.95, lift, way); if (lift < 0.8) raise(g, [x - 0.42, y - 1.86], [x + 0.42, y - 1.86], [x + 0.42, y - 1.42], [x - 0.42, y - 1.42]) }
  for (let i = 0; i < 4; i++) cut(g, 0.04, ...waves(15.9 + i * 0.3, 18.8, 2 + i * 0.42, 0.05, 2.4))

  // Nothing above. Door under door, and somebody on each. Under the last, it sleeps.
  for (let i = 0; i < 5; i++) {
    const y = 2.5 + i * 1.18
    raise(g, [20.3, y], [22.3, y], [22.3, y + 0.16], [20.3, y + 0.16]); raise(g, [24.1, y], [26.6, y], [26.6, y + 0.16], [24.1, y + 0.16]); raise(g, [22.4, y - 0.02], [24, y - 0.02], [24, y + 0.2], [22.4, y + 0.2])
    const [x, r] = [23.2, 0.3 + i * 0.055]
    disc(g, CUT, x + 0.05, y - r * 0.75, r * 1.4, r * 0.86); disc(g, mixInk(STONE, '#ffffff', 0.24), x, y - r * 0.8, r * 1.4, r * 0.84); cut(g, 0.04, [x - r * 0.7, y - r * 0.8], [x - r * 0.2, y - r * 0.7]); cut(g, 0.04, [x + r * 0.2, y - r * 0.7], [x + r * 0.7, y - r * 0.8])
  }
  for (let i = 0; i < 3; i++) inlay(g, 0.05, ...waves(20.3, 26.7, 8.35 + i * 0.48, 0.1, 1.6 + i * 0.3))
  // Dark enough to stay behind a joust.
  g.globalCompositeOperation = 'multiply'
  box(g, '#7f8bb0', 0, 0, 27, 11)
}, g => { for (const y of [0.45, 0.75]) line(g, '#ffffff', 0.04, ...waves(0, 27, y, 0.12, 1.35)); for (let i = 0; i < 3; i++) line(g, '#ffffff', 0.05, ...waves(20.3, 26.7, 8.35 + i * 0.48, 0.1, 1.6 + i * 0.3)) })

/** The room below, 16 by 9 with the hatch over it. To the left one of them has a wheel, to the right one has a bell. */
const roomArt = sculpt.bind(undefined, 16, 9, 60, g => {
  courses(g, 16, 9)
  g.translate(0, 1)
  const [x, y] = [8, 4.45]
  for (let i = 0; i < 40; i++) { const a = i * 0.15708; cut(g, 0.045, [x + Math.cos(a) * 3.75, y + Math.sin(a) * 3.75], [x + Math.cos(a) * (i % 2 ? 4.15 : 4.6), y + Math.sin(a) * (i % 2 ? 4.15 : 4.6)]) }
  ring(g, 0.12, x, y, 3.6)
  person(g, 1.5, 6.9, 1.7, 0.7); ring(g, 0.13, 2.95, 4.75, 0.72); ring(g, 0.06, 2.95, 4.75, 0.2); for (let i = 0; i < 5; i++) cut(g, 0.06, [2.95 + Math.cos(i * 1.257) * 0.22, 4.75 + Math.sin(i * 1.257) * 0.22], [2.95 + Math.cos(i * 1.257) * 0.66, 4.75 + Math.sin(i * 1.257) * 0.66])
  person(g, 14.5, 6.9, 1.7, 0.7, -1); raise(g, [12.4, 5.5], [12.55, 4.6], [12.85, 4.25], [13.25, 4.25], [13.55, 4.6], [13.7, 5.5]); cut(g, 0.07, [13.05, 5.5], [13.05, 5.75]); for (const r of [0.95, 1.25]) { ring(g, 0.045, 13.05, 4.9, r, -2.4, -1.75); ring(g, 0.045, 13.05, 4.9, r, -1.4, -0.75) }
  cut(g, 0.07, [0, 7.1], [16, 7.1]); inlay(g, 0.05, ...waves(0, 16, 7.5, 0.1, 1.6))
}, g => line(g, '#ffffff', 0.05, ...waves(0, 16, 8.5, 0.1, 1.6)))

const doorArt = sculpt.bind(undefined, 7, 7, 80, g => {
  g.translate(3.5, 3.5)
  disc(g, CUT, 0, 0, DOOR); disc(g, slide(g, -2.5, -2.8, 2.5, 2.8, '#56657a', '#364154', '#1c2433'), 0, 0, DOOR - 0.06)
  for (const r of [2.9, 2.3]) ring(g, 0.07, 0, 0, r)
  for (let i = 0; i < 12; i++) { const a = i * 0.5236; cut(g, 0.06, [Math.cos(a) * 2.3, Math.sin(a) * 2.3], [Math.cos(a) * 2.9, Math.sin(a) * 2.9]) }
  for (let i = 0; i < 4; i++) cut(g, 0.05, ...waves(-1.9 + Math.abs(i - 1.5) * 0.3, 1.9 - Math.abs(i - 1.5) * 0.3, -0.9 + i * 0.6, 0.12, 1.3))
})
/** Drawn from the axle outwards: ten arms, ten teeth, and nobody's idea of a hand to fit them. */
const wheelArt = sculpt.bind(undefined, 6.2, 6.2, 100, g => {
  g.translate(3.1, 3.1)
  const bronze = slide(g, -2, -2.4, 2, 2.4, '#f0cf90', '#a87838', '#4a2f18')
  for (let i = 0; i < 10; i++) {
    g.save(); g.rotate(i * 0.6283)
    poly(g, INK, [-0.2, -0.3], [-0.13, -2.1], [0.13, -2.1], [0.2, -0.3]); poly(g, bronze, [-0.14, -0.3], [-0.075, -2.1], [0.075, -2.1], [0.14, -0.3])
    poly(g, INK, [-0.36, -1.9], [-0.5, -3.02], [0.5, -3.02], [0.36, -1.9]); poly(g, '#4a5a68', [-0.3, -1.95], [-0.43, -2.95], [0.43, -2.95], [0.3, -1.95]); poly(g, '#202a38', [-0.24, -2.12], [-0.33, -2.86], [0.33, -2.86], [0.24, -2.12])
    g.restore()
  }
  for (const [c, w, r] of [[INK, 0.44, 1.95], [bronze, 0.32, 1.95], ['#ffe9b8', 0.035, 2.05], ['#4a2f18', 0.04, 1.86]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke() }
  for (let i = 0; i < 10; i++) { const a = (i + 0.5) * 0.6283; disc(g, INK, Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0.085); disc(g, '#ffe2a0', Math.cos(a) * 1.95, Math.sin(a) * 1.95, 0.055) }
  disc(g, INK, 0, 0, 0.55); disc(g, bronze, 0, 0, 0.47); disc(g, INK, 0, 0, 0.24); disc(g, '#3a4a58', 0, 0, 0.18)
})
/** The ten marks as the interface draws them, cells of 0.8 by 1: high notes sit high. */
const marksArt = sculpt(8, 1, 110, g => drawMarks(g, INLAY), g => drawMarks(g, '#ffffff'))
function drawMarks(g: Pen, color: string) {
  for (const [n, note] of TUNE.entries()) {
    g.save(); g.translate(n * 0.8 + 0.4, 0.5); g.scale(0.0145, 0.0145); g.translate(-24, -31)
    const y = 38 - note * 2.6
    g.strokeStyle = color; g.lineWidth = 4; g.beginPath(); g.moveTo(24, n < 5 ? 9 : 14); g.lineTo(24, n < 5 ? 47 : 53); g.stroke(); g.stroke(new Path2D(n < 5 ? 'M10 16Q24 2 38 16' : 'M10 46Q24 60 38 46'))
    disc(g, color, 24, y, 6.5); for (let i = 0; i <= n % 5; i++) { const x = 24 + (i - (n % 5) / 2) * 6; line(g, color, 3, [x, n < 5 ? 50 : 5], [x, n < 5 ? 56 : 11]) }
    g.restore()
  }
}

/** The hall and the wheel: `turn` in radians, `lit` how many teeth shine, `ajar` 0 to 1 how far the sea door has given, -1 when it has gone home. */
export function createHall(kit: Kit) {
  const { group, glow, stamps, later } = kit
  const blank = sculpt(0.1, 0.1, 10, () => {})
  // Nothing down here shows before somebody has been near.
  const mask = smoothstep(0.35, 0.8, kit.field.memoryAt(here).r)
  const mural = figure(blank, 27, 11, 0, 0, 1.4, { mask, gloss: 0.25 })
  const room = figure(blank, 16, 9, WHEEL.x, WHEEL.floor - 4.5, 1.4, { mask, gloss: 0.25 })
  const door = figure(blank, 7, 7, HUB.x, HUB.y, 1.5, { mask, gloss: 0.5 })
  const wheel = figure(blank, 6.2, 6.2, HUB.x, HUB.y, 4, { mask, gloss: 0.9, fill: 0.06 })
  const marks = stamps(marksArt, { columns: 10, max: 10, layer: 4.05 })
  const all = new Group()
  // The shaft down from the last lid, wherever that is on this plot.
  const shaft = figure(blank, 1, 1, 0, 0, 1.4, { mask, gloss: 0.25 })
  let wide = 0
  all.add(shaft.mesh, mural.mesh, room.mesh, door.mesh, wheel.mesh)
  group.add(all)

  // The sea behind its door: a line of light that never holds quite still.
  const width = uniform(1)
  const force = uniform(1)
  const p = positionLocal.xy
  const angle = atan(p.y, p.x)
  const off = length(p).sub(DOOR)
  const shiver = sin(angle.mul(9).add(clock.mul(1.3))).mul(sin(angle.mul(5).sub(clock.mul(0.9)))).mul(0.35).add(0.8)
  const seam = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending })
  seam.colorNode = vec3(0.45, 1.25, 1.2).mul(smoothstep(width.mul(0.05), width.mul(0.018), abs(off))).add(vec3(0.05, 0.5, 0.56).mul(exp(abs(off).mul(-5.5).div(width.sqrt())))).mul(shiver).mul(force).mul(mask)
  const line = new Mesh(new PlaneGeometry(9.4, 9.4), seam)
  line.position.set(HUB.x, -HUB.y, 0)
  line.renderOrder = 1.6
  group.add(line)
  const sheets = [() => wheel.wear(wheelArt()), () => door.wear(doorArt()), () => room.wear(roomArt()), () => mural.wear(muralArt())]
  /** Paints one big sheet and says whether that was the last: all in one frame would stop the game. */
  const prepare = () => {
    sheets.shift()?.()
    return !sheets.length
  }

  return { prepare, draw(cork: Chamber, hall: Chamber, { lease, fight, clock, dt, row, chance }: Now, { turn, lit, ajar }: { turn: number; lit: number; ajar: number }) {
    all.visible = line.visible = row > hall.top - 17
    if (!all.visible) return
    prepare()
    const down = Math.min(Math.max(cork.hatch, hall.left), hall.right - HATCH)
    const [left, right, top, high] = [Math.min(cork.hatch, down), Math.max(cork.hatch, down) + HATCH, cork.floor, hall.top - cork.floor]
    if (wide !== right - left) {
      wide = right - left
      later(() => shaft.wear(sculpt(wide, high, 46, g => courses(g, wide, high))))
    }
    shaft.mesh.scale.set(wide, high, 1)
    shaft.mesh.position.set((left + right) / 2, -top - high / 2, 0)
    mural.mesh.position.set((hall.left + hall.right) / 2, -(hall.top + hall.floor) / 2, 0)
    // It breathes in its sleep.
    const breath = 0.5 + 0.5 * Math.sin(clock * 0.55)
    const awake = 1 + ajar
    force.value = Math.max(0, awake * (0.8 + breath * 0.45 + Math.max(0, ajar) * 2))
    width.value = 1 + Math.max(0, ajar) * 9 + breath * 0.25
    // Carved bells behind two real ones: it steps back while they ring at each other.
    mural.fade.value += ((fight ? 0.55 : 1) - mural.fade.value) * Math.min(1, dt * 2)
    mural.glow.value = 0.35 + breath * 0.5
    room.glow.value = (0.4 + breath * 0.6) * awake
    wheel.mesh.rotation.z = -turn - Math.sin(clock * 0.55) * 0.006
    for (let n = 0; n < 10; n++) {
      const a = n * 0.6283 + turn
      const [x, y] = [HUB.x + Math.sin(a) * 2.48, HUB.y - Math.cos(a) * 2.48]
      if (!lease.dive.world.seen[at(Math.floor(x), Math.floor(y))]) continue
      // The marks that have been found are on their teeth; they light up as they are rung.
      if (!hasMark(lease, n)) continue
      const on = Math.max(0.3, Math.min(1, lit - n))
      marks.put(x, y, 0.62, 0.78, { cell: n, turn: a, glow: on * 3 })
      glow(x, y, 1.5, '#8ff0ea', on * 0.7)
    }
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; glow(HUB.x + Math.cos(a) * DOOR, HUB.y + Math.sin(a) * DOOR, 3.4, '#2cc8cc', 0.42 * force.value) }
    glow(WHEEL.x, hall.floor - 5, 9, '#5a7ea8', 0.5)
    for (const x of [hall.left + 3.5, hall.right - 3.5]) glow(x, hall.floor - 5, 7, '#5a7ea8', 0.4)
    if (awake && chance(3)) { const a = Math.random() * 6.28; kit.emit({ kind: 'spark', x: HUB.x + Math.cos(a) * DOOR, y: HUB.y + Math.sin(a) * DOOR, vx: Math.cos(a) * 0.4, vy: Math.sin(a) * 0.4 - 0.2, size: 0.025, life: 1.4, color: '#7ff0e8' }) }
  } }
}
