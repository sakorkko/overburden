import { Group, Vector3 } from 'three/webgpu'
import { damp } from '../../loop.ts'
import type { Cork } from '../../sim/keepers/cork.ts'
import { INK, ball, box, disc, figure, line, mixInk, outline, poly, sculpt, slide, type Figure, type Pen, type Spot } from '../paint.ts'
import type { KeeperSlot } from '../slots.ts'
import { createShade, curve, dice, inSlices, inside } from './grown.ts'
import { createRope, pin, swing, walk } from './rope.ts'

const HIDE = '#8f8894'
const PALE = '#d2ccca'
const DARK = '#413a4a'
const SHELL = '#b9b0ae'
const MOSS = '#5f7a70'
const PINK = '#ff6f94'
const AMBER = '#ffa62b'

/** Fine wrinkles inside whatever is clipped, following an arc over the box. */
const wrinkles = (g: Pen, x: number, y: number, w: number, h: number, n: number, bend: number) => {
  for (let i = 0; i < n; i++) {
    const [px, py] = [x + dice(i + 3) * w, y + dice(i + 50) * h]
    const long = 0.12 + dice(i + 90) * 0.3
    const fold = curve([px, py], [px + long * 0.3, py + bend], [px + long * 0.7, py + bend], [px + long, py + (dice(i) - 0.5) * 0.06], 6)
    line(g, mixInk(DARK, INK, 0.2), 0.02, ...fold)
    line(g, `${PALE}70`, 0.014, ...fold.map(([a, b]): Spot => [a, b + 0.024]))
  }
}
/** Leather: soft spots, lighter and darker, that the light then makes bumps of. */
const mottle = (g: Pen, x: number, y: number, w: number, h: number, n: number) => {
  for (let i = 0; i < n; i++) {
    const r = 0.018 + dice(i + 7) ** 3 * 0.07
    disc(g, i % 2 ? `${PALE}30` : `${DARK}30`, x + dice(i) * w, y + dice(i + 311) * h, r * 1.3, r)
  }
}
const barnacles = (g: Pen, spots: readonly (readonly [number, number, number])[]) => {
  for (const [x, y, r] of spots) {
    disc(g, INK, x, y, r * 1.2, r); disc(g, slide(g, x - r, y - r, x + r, y + r, '#f0ead8', '#8a8480'), x, y, r, r * 0.8); disc(g, INK, x + r * 0.1, y, r * 0.42, r * 0.34)
  }
}

/** Trunk of the beast, facing right, feet line at y = 0 in the middle. 5.8 x 3.8 */
const bodyArt = () => sculpt(5.8, 3.8, 92, g => {
  g.translate(3, 3.7)
  const shape = [
    ...curve([-2.7, -1.75], [-2.75, -2.7], [-2.1, -3.3], [-1.0, -3.4]), ...curve([-1.0, -3.4], [0, -3.5], [1.1, -3.45], [1.75, -2.9]),
    ...curve([1.75, -2.9], [2.2, -2.3], [2.1, -1.3], [1.5, -0.85]), ...curve([1.5, -0.85], [0.7, -0.42], [-1.2, -0.42], [-1.9, -0.75]), ...curve([-1.9, -0.75], [-2.5, -1.0], [-2.68, -1.4], [-2.7, -1.75]),
  ]
  // A stump of a tail, worn blunt on the door.
  outline(g, slide(g, 0, -2, 0, -0.6, HIDE, DARK), 0.05, ...curve([-2.3, -2.1], [-2.8, -1.9], [-3.0, -1.2], [-2.85, -0.75]), ...curve([-2.85, -0.75], [-2.6, -0.7], [-2.4, -1.0], [-2.1, -1.1]))
  outline(g, slide(g, -0.6, -3.4, 0.4, -0.5, PALE, HIDE, mixInk(HIDE, DARK, 0.6), DARK), 0.06, ...shape)
  inside(g, shape, () => {
    // It has grown thin: the ribs show.
    for (let i = 0; i < 6; i++) {
      const x = -1.25 + i * 0.4
      const rib = curve([x + 0.15, -2.75], [x + 0.36, -2.1], [x + 0.2, -1.4], [x - 0.12, -1.0 + Math.abs(i - 2.5) * 0.05])
      line(g, `${DARK}b0`, 0.13, ...rib.map(([a, b]): Spot => [a + 0.13, b]))
      line(g, `${PALE}90`, 0.07, ...rib)
    }
    // Hip and shoulder, the bones that carry it.
    for (const [x, y, r] of [[-1.85, -1.75, 0.82], [1.2, -1.85, 0.8]] as const) {
      disc(g, `${DARK}80`, x + 0.06, y + 0.1, r * 1.04, r * 1.14)
      disc(g, ball(g, x, y, r, PALE, mixInk(HIDE, DARK, 0.35)), x, y, r * 0.94, r * 1.04)
    }
    mottle(g, -2.7, -3.4, 4.9, 3, 900)
    // Skin hangs in long folds from the hip and the shoulder.
    for (const [x, bow] of [[-2.35, -0.1], [-1.42, 0.16], [-1.2, 0.2], [0.42, -0.18], [0.6, -0.14], [1.85, 0.12]] as const) {
      const fold = curve([x, -2.7], [x + bow, -2.2], [x + bow * 1.6, -1.6], [x + bow * 0.4, -1.0])
      line(g, `${DARK}c0`, 0.05, ...fold); line(g, `${PALE}90`, 0.03, ...fold.map(([a, b]): Spot => [a + 0.045, b]))
    }
    wrinkles(g, -2.5, -2.9, 4.2, 0.5, 14, 0.05)
    // Folds of a belly that was fuller once.
    for (let i = 0; i < 4; i++) line(g, mixInk(DARK, INK, 0.3), 0.035, ...curve([-1.7 + i * 0.25, -1.05 + i * 0.09], [-0.6, -0.72 + i * 0.08], [0.6, -0.72 + i * 0.08], [1.5 - i * 0.15, -1.1 + i * 0.09]))
    // Old wounds, long closed.
    for (const [x, y, t, s] of [[-0.6, -2.35, 0.5, 0.7], [-0.42, -2.3, 0.5, 0.55], [0.3, -1.35, -0.4, 0.5]] as const) {
      const [c, n] = [Math.cos(t) * s, Math.sin(t) * s]
      line(g, DARK, 0.055, [x, y], [x + c, y + n]); line(g, '#ece4e0', 0.03, [x, y], [x + c, y + n])
      for (let k = 0.15; k < 1; k += 0.2) line(g, '#ece4e0', 0.02, [x + c * k - n * 0.12, y + n * k + c * 0.12], [x + c * k + n * 0.12, y + n * k - c * 0.12])
    }
    barnacles(g, [[-2.35, -1.35, 0.09], [-2.2, -1.15, 0.12], [-2.42, -1.08, 0.07], [-1.95, -0.98, 0.08], [0.55, -0.88, 0.08], [0.72, -0.8, 0.11], [0.9, -0.92, 0.07]])
  })
  // The knuckles its plates turn on.
  for (let i = 0; i < 11; i++) {
    const t = i / 10
    const [x, y] = [-2.1 + t * 3.6, -3.02 - Math.sin(t * Math.PI) * 0.26]
    disc(g, INK, x, y, 0.17, 0.13); disc(g, ball(g, x, y, 0.15, '#f4eee6', mixInk(SHELL, DARK, 0.5)), x, y, 0.14, 0.1)
  }
  // The badge of its office: the wheel, in bronze, half grown over.
  disc(g, INK, 1.18, -1.95, 0.42); disc(g, slide(g, 0.8, -2.3, 1.55, -1.6, '#d8c08a', '#8a7a52', '#3f3a34'), 1.18, -1.95, 0.37); disc(g, INK, 1.18, -1.95, 0.25); disc(g, '#6f6448', 1.18, -1.95, 0.22)
  for (let i = 0; i < 3; i++) line(g, '#c8b27c', 0.055, [1.18 - Math.cos(i * 1.05 + 0.2) * 0.3, -1.95 - Math.sin(i * 1.05 + 0.2) * 0.3], [1.18 + Math.cos(i * 1.05 + 0.2) * 0.3, -1.95 + Math.sin(i * 1.05 + 0.2) * 0.3])
  disc(g, '#e0cc98', 1.18, -1.95, 0.07)
  outline(g, slide(g, 0.8, -1.8, 1.2, -1.5, PALE, HIDE), 0.03, ...curve([0.72, -2.05], [0.98, -1.95], [1.0, -1.72], [1.42, -1.6]), ...curve([1.42, -1.6], [1.2, -1.4], [0.85, -1.45], [0.72, -2.05]))
})

/** One leg, from inside the body down to the ankle, and its foot. 1.3 x 1.7 and 1.5 x 0.7 */
const legArt = () => sculpt(1.3, 1.7, 110, g => {
  const shape = [...curve([0.12, 0.05], [0.2, 0.7], [0.3, 1.1], [0.24, 1.66]), ...curve([1.06, 1.66], [1.0, 1.1], [1.12, 0.7], [1.18, 0.05])]
  outline(g, slide(g, 0.1, 0, 1.2, 0, PALE, HIDE, mixInk(HIDE, DARK, 0.6), DARK), 0.05, ...shape)
  inside(g, shape, () => { for (let i = 0; i < 9; i++) { const y = 0.35 + i * 0.15; const f = curve([0.1, y], [0.4, y + 0.1], [0.9, y + 0.1], [1.2, y + dice(i) * 0.06], 8); line(g, mixInk(DARK, INK, 0.25), 0.032, ...f); line(g, `${PALE}80`, 0.018, ...f.map(([a, b]): Spot => [a, b + 0.03])) } })
})
const footArt = () => sculpt(1.5, 0.7, 110, g => {
  outline(g, slide(g, 0, 0, 0, 0.7, PALE, HIDE, DARK), 0.05, ...curve([0.12, 0.62], [0.06, 0.2], [0.35, 0.05], [0.75, 0.05]), ...curve([0.75, 0.05], [1.15, 0.05], [1.44, 0.2], [1.38, 0.62]))
  for (const [x, r] of [[0.42, 0.13], [0.74, 0.16], [1.06, 0.16], [1.28, 0.11]] as const) { disc(g, INK, x, 0.58, r + 0.03, r * 1.15 + 0.03); disc(g, ball(g, x, 0.56, r, '#e8e0cc', '#7a7068'), x, 0.57, r, r * 1.1) }
  g.clearRect(0, 0.645, 1.5, 0.1)
  line(g, mixInk(DARK, INK, 0.3), 0.03, ...curve([0.25, 0.24], [0.5, 0.33], [1, 0.33], [1.26, 0.24]))
})

/** The head looks right, its neck at (0.5, 1.25) of 2.9 x 2.2. */
const [HX, HY] = [0.5, 1.25]
/** The comb it breathes through, long and uneven, some teeth gone. */
const combArt = () => sculpt(2.9, 2.2, 110, g => {
  g.translate(HX, HY)
  for (let i = 0; i < 13; i++) {
    if (i === 5 || i === 9) continue
    const x = 0.62 + i * 0.115
    const long = 0.62 + dice(i + 7) * 0.16 - i * 0.012
    outline(g, slide(g, x, 0.1, x, 0.8, '#efe6cc', '#b8a888', '#6a5c54'), 0.022, [x - 0.045, 0.1], [x + 0.045, 0.1], [x + 0.03 - 0.03, 0.1 + long], [x - 0.05, 0.1 + long * 0.94])
  }
})
const EYE: Spot = [0.98, -0.42]
const skullArt = () => sculpt(2.9, 2.2, 120, g => {
  g.translate(HX, HY)
  const shape = [
    ...curve([-0.35, 0.4], [-0.55, 0.0], [-0.45, -0.8], [0.25, -1.02]), ...curve([0.25, -1.02], [0.7, -1.12], [1.05, -1.05], [1.32, -0.82]), ...curve([1.32, -0.82], [1.7, -0.62], [2.05, -0.55], [2.18, -0.2]),
    ...curve([2.18, -0.2], [2.27, 0.05], [2.2, 0.26], [2.0, 0.26]), ...curve([2.0, 0.26], [1.6, 0.18], [1.0, 0.3], [0.55, 0.36]), ...curve([0.55, 0.36], [0.3, 0.62], [-0.15, 0.62], [-0.35, 0.4]),
  ]
  outline(g, slide(g, 0, -1, 0.7, 0.4, mixInk(PALE, '#ffffff', 0.3), PALE, HIDE, mixInk(HIDE, DARK, 0.55)), 0.055, ...shape)
  inside(g, shape, () => {
    mottle(g, -0.5, -1.1, 2.7, 1.7, 260); wrinkles(g, -0.35, -0.5, 0.6, 0.7, 9, 0.05); wrinkles(g, 1.45, -0.5, 0.6, 0.5, 9, 0.03)
    // Bags under the eye, one for every thousand years.
    for (const k of [0.62, 0.78, 0.95]) line(g, mixInk(DARK, INK, 0.1), 0.035, ...curve([EYE[0] - 0.62 * k, EYE[1] + 0.14], [EYE[0] - 0.4 * k, EYE[1] + 0.8 * k], [EYE[0] + 0.4 * k, EYE[1] + 0.8 * k], [EYE[0] + 0.62 * k, EYE[1] + 0.1]))
    line(g, DARK, 0.06, ...curve([0.55, 0.2], [1.0, 0.18], [1.6, 0.06], [2.0, 0.16]))
    barnacles(g, [[0.05, -0.78, 0.1], [0.24, -0.88, 0.07], [-0.08, -0.6, 0.06], [1.72, -0.42, 0.06]])
  })
  disc(g, INK, 2.0, -0.2, 0.09, 0.06)
  disc(g, INK, ...EYE, 0.43, 0.41)
})
/** A ridge of bone that does most of its talking. 1.5 x 0.6 */
const browArt = () => sculpt(1.5, 0.6, 130, g => {
  const ridge = [...curve([0.05, 0.5], [0.3, -0.02], [1.0, -0.06], [1.45, 0.46]), ...curve([1.45, 0.46], [1.1, 0.26], [0.45, 0.3], [0.05, 0.5])]
  outline(g, slide(g, 0, 0, 0, 0.5, '#f4eee8', PALE, HIDE, DARK), 0.035, ...ridge)
  inside(g, ridge, () => mottle(g, 0, 0, 1.5, 0.6, 60))
})
/** Folds and moss where the neck goes into the shoulders. 1.9 x 2.9 */
const ruffArt = () => sculpt(1.9, 2.9, 110, g => {
  for (let row = 0; row < 3; row++) for (let i = 9; i >= 0; i--) {
    const t = i / 9
    const x = 0.45 + row * 0.24 + Math.sin(t * Math.PI) * 0.3 - 0.1
    const y = 0.12 + t * 1.6 + (1 - Math.sin(t * Math.PI)) * 0.1 + row * 0.05
    const long = 0.5 + dice(i + row * 9) * 0.35 + t * 0.2
    const lock = [...curve([x + 0.02, y - 0.12], [x - 0.36, y + long * 0.2], [x - 0.12, y + long * 0.8], [x - 0.02 - t * 0.1, y + long]), ...curve([x - 0.02 - t * 0.1, y + long], [x + 0.16, y + long * 0.7], [x + 0.4, y + long * 0.1], [x + 0.02, y - 0.12])]
    const tone = mixInk(HIDE, i % 3 ? MOSS : DARK, 0.3 + dice(i * 3 + row) * 0.35)
    outline(g, slide(g, x, y, x, y + long, mixInk(tone, PALE, 0.45), tone, mixInk(tone, INK, 0.45)), 0.025, ...lock)
    line(g, mixInk(tone, INK, 0.5), 0.02, [x, y + 0.1], [x - 0.03, y + long * 0.8])
  }
})
/** Lower jaw, hinged at (0.35, 0.3). 2.6 x 1.1 */
const jawArt = () => sculpt(2.6, 1.1, 120, g => {
  g.translate(0.35, 0.3)
  const shape: Spot[] = [...curve([-0.1, -0.05], [0.4, -0.02], [1.4, -0.12], [2.0, -0.1]), ...curve([2.0, -0.1], [2.14, 0.0], [2.08, 0.26], [1.8, 0.36]), ...curve([1.8, 0.36], [1.2, 0.56], [0.7, 0.75], [0.2, 0.66]), ...curve([0.2, 0.66], [-0.1, 0.55], [-0.28, 0.1], [-0.1, -0.05])]
  outline(g, slide(g, 0, -0.1, 0, 0.7, PALE, HIDE, DARK), 0.05, ...shape)
  inside(g, shape, () => { mottle(g, -0.3, -0.2, 2.4, 1, 150); for (let i = 0; i < 5; i++) line(g, mixInk(DARK, INK, 0.2), 0.03, ...curve([0.0 + i * 0.1, 0.16 + i * 0.1], [0.7, 0.32 + i * 0.08], [1.3, 0.22 + i * 0.08], [1.95 - i * 0.12, 0.06 + i * 0.07])) })
})
/** What is behind the comb: nothing that ends. 2 x 1.4 */
const throatArt = () => sculpt(2, 1.4, 60, g => { const f = g.createRadialGradient(0.8, 0.6, 0.1, 0.9, 0.7, 0.95); f.addColorStop(0, '#08050c'); f.addColorStop(0.7, '#1c1420'); f.addColorStop(1, '#3a2c3c'); disc(g, f, 1, 0.7, 0.98, 0.68) })

/** Old eyeball, iris, pupil, and the light of whoever stands in front of it. Cells of one tile. */
const eyeball = () => sculpt(1, 1, 130, g => {
  disc(g, INK, 0.5, 0.5, 0.49); disc(g, ball(g, 0.5, 0.5, 0.45, '#fff6e6', '#8f7f80'), 0.5, 0.5, 0.44)
  for (let i = 0; i < 14; i++) { const a = i * 0.45 + dice(i) * 0.3; line(g, '#a8686a90', 0.012, [0.5 + Math.cos(a) * 0.43, 0.5 + Math.sin(a) * 0.43], [0.5 + Math.cos(a + 0.12) * 0.32, 0.5 + Math.sin(a + 0.12) * 0.32], [0.5 + Math.cos(a - 0.08) * 0.24, 0.5 + Math.sin(a - 0.08) * 0.24]) }
})
const iris = (rim: string, mid: string, core: string) => sculpt(0.7, 0.7, 150, g => {
  disc(g, INK, 0.35, 0.35, 0.33)
  const f = g.createRadialGradient(0.35, 0.35, 0.05, 0.35, 0.35, 0.31); f.addColorStop(0, core); f.addColorStop(0.6, mid); f.addColorStop(1, rim)
  disc(g, f, 0.35, 0.35, 0.3)
  for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283; line(g, i % 2 ? `${core}c0` : `${rim}a0`, 0.012, [0.35 + Math.cos(a) * 0.12, 0.35 + Math.sin(a) * 0.12], [0.35 + Math.cos(a) * (0.24 + dice(i) * 0.05), 0.35 + Math.sin(a) * (0.24 + dice(i) * 0.05)]) }
}, g => disc(g, '#ffffff', 0.35, 0.35, 0.3))
const pupilArt = () => sculpt(0.4, 0.6, 130, g => poly(g, INK, ...curve([0.2, 0.02], [0.44, 0.2], [0.44, 0.4], [0.2, 0.58]), ...curve([0.2, 0.58], [-0.04, 0.4], [-0.04, 0.2], [0.2, 0.02])))
const lightArt = () => sculpt(0.6, 0.6, 130, g => { disc(g, '#ffffff', 0.18, 0.17, 0.075, 0.06); disc(g, '#ffe0b0', 0.4, 0.42, 0.035) }, g => { disc(g, '#ffffff', 0.18, 0.17, 0.075, 0.06); disc(g, '#ffffff', 0.4, 0.42, 0.035) })
/** An eyelid, heavy, its edge at the bottom. 1.1 x 0.6 */
const lidArt = () => sculpt(1.1, 0.6, 130, g => {
  const brow = curve([0.03, 0.56], [0.2, -0.13], [0.9, -0.13], [1.07, 0.56], 16)
  outline(g, slide(g, 0, 0, 0, 0.6, '#e6deda', HIDE, DARK), 0.03, ...brow)
  for (const k of [0.82, 0.62, 0.42, 0.22]) line(g, mixInk(DARK, INK, 0.2), 0.022, ...brow.map(([x, y]): Spot => [0.55 + (x - 0.55) * (0.7 + k * 0.28), 0.56 + (y - 0.56) * k]))
  line(g, INK, 0.05, [0.04, 0.565], [1.06, 0.565])
})

/** The soft back, standing on its base line. 4.2 x 1.4 */
const softArt = () => sculpt(4.2, 1.4, 110, g => {
  g.translate(2.1, 1.34)
  const dome = [...curve([-1.98, 0], [-1.9, -0.95], [-0.95, -1.22], [0, -1.24]), ...curve([0, -1.24], [0.95, -1.22], [1.9, -0.95], [1.98, 0])]
  outline(g, slide(g, 0, -1.2, 0, 0.1, '#ffc9c4', '#f0607c', '#a02a50', '#5a1434'), 0.05, ...dome)
  inside(g, dome, () => {
    for (let i = -4; i <= 4; i++) { const f = curve([i * 0.46, 0.05], [i * 0.45, -0.6], [i * 0.36, -0.95], [i * 0.24, -1.22]); line(g, '#8a2048', 0.05, ...f.map(([x, y]): Spot => [x + 0.05, y])); line(g, '#ffb4b4', 0.045, ...f) }
    for (let i = 0; i < 16; i++) disc(g, '#ffd8d0', -1.7 + dice(i) * 3.4, -0.2 - dice(i + 30) * 0.8, 0.03 + dice(i + 60) * 0.035)
  })
}, g => { g.translate(2.1, 1.34); disc(g, '#ffffffb0', 0, -0.3, 1.9, 0.95) })

/** Six plates of its back and a broken one, each worn its own way, hinged at the bottom middle. 1.5 x 1.7 each */
const PLATES = 8
const plateArt = () => sculpt(1.5 * PLATES, 1.7, 100, g => {
  for (let n = 0; n < PLATES; n++) {
    g.save(); g.translate(n * 1.5 + 0.75, 1.62)
    const side = (s: number): Spot[] => curve([s * 0.46, 0], [s * 0.74, -0.5], [s * (0.72 + dice(n + (s > 0 ? 5 : 9)) * 0.1), -1.15], [s * 0.3, -1.42 - dice(n + 20) * 0.1])
    const rim: Spot[] = Array.from({ length: 5 }, (_, i) => [0.24 - i * 0.12, -1.46 - dice(n * 7 + i) * 0.13])
    const broken: Spot[] = n < 6 ? rim : [[0.42, -1.0], [0.2, -0.86], [0.12, -1.12], [-0.1, -0.74], [-0.3, -0.95], [-0.42, -0.7]]
    const shape: Spot[] = [...side(1).slice(0, n < 6 ? 11 : 6), ...broken, ...side(-1).slice(0, n < 6 ? 11 : 5).reverse(), ...curve([-0.46, 0], [-0.32, 0.07], [0.32, 0.07], [0.46, 0])]
    outline(g, slide(g, -0.6, -1.5, 0.6, 0, '#eee6e0', SHELL, mixInk(SHELL, DARK, 0.5), DARK), 0.05, ...shape)
    inside(g, shape, () => {
      // One ring for every age it sat through.
      for (const k of [0.88, 0.76, 0.63, 0.5, 0.36]) {
        const ring = [...side(1), ...rim, ...side(-1).reverse()].map(([x, y]): Spot => [x * k, y * k])
        line(g, mixInk(DARK, SHELL, 0.25), 0.035, ...ring); line(g, '#f4eee6a0', 0.016, ...ring.map(([x, y]): Spot => [x + 0.015, y + 0.03]))
      }
      line(g, mixInk(DARK, INK, 0.3), 0.022, [0.2 - dice(n) * 0.5, -1.5], [0.1, -1.1], [-0.12 + dice(n + 3) * 0.3, -0.85], [0, -0.5])
      // Moss sits in the wet corners.
      for (let i = 0; i < 9; i++) disc(g, mixInk(MOSS, i % 2 ? '#a8c0a0' : DARK, 0.35), -0.55 + dice(n * 11 + i) * 0.6, -0.12 - dice(n * 13 + i) * 0.3, 0.05 + dice(i + n) * 0.05, 0.035)
      if (n % 2) barnacles(g, [[0.32, -1.0, 0.075], [0.42, -0.82, 0.055], [0.24, -0.8, 0.045]])
    })
    g.restore()
  }
})
/** A strand of its beard. */
const hairArt = () => sculpt(1, 1, 60, g => outline(g, slide(g, 0, 0.2, 0, 0.8, '#d8d8c8', '#8a9488', '#3c443f'), 0.05, [0, 0.3], [1, 0.36], [1, 0.64], [0, 0.7]))

/** Everything above is drawn at a smaller size than it stands. */
const BIG = 1.3

interface Pose {
  /** How high the body is carried, and how much it is pressed flat. */
  up: number
  squash: number
  /** Nose-up turn of the body, and of the head on top of that. */
  lean: number
  nod: number
  /** Where the neck is, over and above its place. */
  headX: number
  headY: number
  gape: number
  /** Air in it. */
  swell: number
  /** Eyelid, 0 shut to 1 wide. */
  lid: number
  /** How far apart the feet stand. */
  spread: number
}
const pose = (p: Partial<Pose>): Pose => ({ up: 0, squash: 0, lean: 0, nod: 0, headX: 0, headY: 0, gape: 0.05, swell: 0.3, lid: 0.55, spread: 1, ...p })
const POSES: Record<Cork['mode'] | 'sleep', Pose> = {
  sleep: pose({ up: -0.36, squash: 0.05, nod: -0.16, headX: 0.1, headY: -0.42, gape: 0, swell: 0.2, lid: 0, spread: 1.12 }),
  wake: pose({ up: 0.1, headY: -0.1, lid: 0.5 }),
  crouch: pose({ up: -0.3, squash: 0.1, lean: 0.1, nod: 0.12, headX: -0.18, headY: -0.12, gape: 0, swell: 0.45, lid: 0.9, spread: 1.16 }),
  leap: pose({ up: 0.45, squash: -0.09, lean: 0.12, nod: 0.05, headX: 0.12, gape: 0.25, swell: 0.6, lid: 1, spread: 0.8 }),
  land: pose({ up: -0.32, squash: 0.12, lean: -0.05, nod: -0.22, headY: -0.42, gape: 0.18, swell: 0.05, lid: 0.35, spread: 1.24 }),
  in: pose({ up: 0.36, squash: -0.05, lean: -0.05, nod: 0.02, headX: 0.14, headY: -0.75, gape: 1, swell: 1, lid: 0.7 }),
  hold: pose({ up: 0.5, squash: -0.07, lean: 0.03, nod: 0.12, headX: -0.1, headY: 0, gape: 0, swell: 1.15, lid: 0.95 }),
  out: pose({ up: 0.18, squash: 0.03, nod: 0.3, headX: -0.05, headY: 0.05, gape: 0.35, swell: -0.1, lid: 0.3 }),
  sag: pose({ up: -0.08, squash: 0.07, lean: -0.04, nod: -0.2, headY: -0.45, gape: 0.24, swell: -0.2, lid: 0.35, spread: 1.1 }),
  look: pose({ up: -0.34, squash: 0.06, lean: 0.02, nod: 0.14, headX: 0.12, headY: 0.12, gape: 0.02, swell: 0, lid: 0.98, spread: 1.12 }),
}
/** Feet from back to front: where they stand, and whether they are on the far side. */
const FEET = [[-1.25, true], [1.0, true], [-1.95, false], [0.35, false]] as const

/** A streak of moving air, flying right: thin, and gone at both ends. */
const airArt = () => sculpt(2, 0.25, 64, g => {
  const along = g.createLinearGradient(0, 0, 2, 0)
  for (const [at, a] of [[0, 0], [0.7, 0.5], [0.92, 0.8], [1, 0]] as const) along.addColorStop(at, `rgba(226,212,226,${a})`)
  poly(g, along, ...curve([0, 0.125], [0.9, 0.1], [1.7, 0.02], [2, 0.125]), ...curve([2, 0.125], [1.7, 0.23], [0.9, 0.15], [0, 0.125]))
}, g => box(g, '#808080', 0, 0, 2, 1))
const STREAKS = 54

const paintings = {
  bodyArt, legArt, footArt, combArt, skullArt, browArt, ruffArt, jawArt, throatArt, eyeball, pupilArt, lightArt, lidArt, softArt, plateArt, hairArt, airArt,
  paleIris: () => iris('#3c4a52', '#8fa6a4', '#e8ecd8'), amberIris: () => iris('#8a3a08', '#ff9a1a', '#fff0b0'),
}

export const cork: KeeperSlot<Cork> = inSlices(paintings, (kit, art) => {
  const { group, glow, emit, stamps, dust } = kit
  const all: Figure[] = []
  const part = (...args: Parameters<typeof figure>) => { const f = figure(...args); all.push(f); return f }
  const root = new Group()
  const body = new Group()
  const head = new Group()
  const jaw = new Group()

  const legs = FEET.map(([, far]) => {
    const layer = far ? 5 : 5.15
    const leg = part(art.legArt, 1.3, 1.7, 0, 0, layer, { gloss: 0.35 })
    const foot = part(art.footArt, 1.5, 0.7, 0, 0, layer + 0.01, { gloss: 0.5 })
    root.add(leg.mesh, foot.mesh)
    return { leg, foot, x: 0, y: 0 }
  })
  // The far row of plates stands behind the soft back, the near row in front of it.
  const plates = [0, 1, 2, 3, 4, 5, 6, 7].map(i => {
    const near = i < 4
    const hinge = new Group()
    const f = part(art.plateArt, 1.5, 1.7, 0, -0.8, near ? 5.17 + (i === 1 || i === 2 ? 0.01 : 0) : 5.06, { gloss: 0.6, frames: PLATES })
    f.frame.value = i % 6
    hinge.add(f.mesh)
    body.add(hinge)
    const u = near ? (i - 1.5) / 1.5 : (i - 5.5) / 1.5
    return { hinge, f, u, near }
  })
  const soft = part(art.softArt, 4.2, 1.4, 0, 0, 5.1, { gloss: 1.3 })
  const hull = part(art.bodyArt, 5.8, 3.8, 0.1, -1.8, 5.2, { gloss: 0.4 })
  body.add(soft.mesh, hull.mesh)
  const throat = part(art.throatArt, 1.7, 1.1, 1.15, 0.35, 5.36)
  const skull = part(art.skullArt, 2.9, 2.2, 1.45 - HX, 1.1 - HY, 5.4, { gloss: 0.5 })
  const chin = part(art.jawArt, 2.6, 1.1, 0.95, 0.25, 5.39, { gloss: 0.45 })
  const comb = part(art.combArt, 2.9, 2.2, 1.45 - HX, 1.1 - HY, 5.37, { gloss: 0.5 })
  const brow = part(art.browArt, 1.5, 0.6, 0, 0, 5.49, { gloss: 0.5 })
  const ruff = part(art.ruffArt, 1.9, 2.9, 0, 0, 5.35, { gloss: 0.25 })
  jaw.position.set(0.1, -0.26, 0)
  jaw.add(chin.mesh)
  // The eye.
  const eye = new Group()
  const irises = [part(art.paleIris, 0.7, 0.7, 0, 0, 5.47), part(art.amberIris, 0.7, 0.7, 0, 0, 5.472)] as const
  const pupil = part(art.pupilArt, 0.4, 0.6, 0, 0, 5.475)
  const light = part(art.lightArt, 0.6, 0.6, 0, 0, 5.478)
  const stare = new Group()
  stare.add(irises[0].mesh, irises[1].mesh, pupil.mesh)
  const lids = [1, -1].map(side => ({ side, f: part(art.lidArt, 1.1, 0.6, 0, 0, 5.48, { gloss: 0.6 }) }))
  eye.add(part(art.eyeball, 1, 1, 0, 0, 5.46, { gloss: 1.4 }).mesh, stare, light.mesh, ...lids.map(l => l.f.mesh))
  eye.position.set(EYE[0], -EYE[1], 0)
  eye.scale.setScalar(0.8)
  head.add(throat.mesh, comb.mesh, skull.mesh, jaw, eye, brow.mesh)
  body.add(ruff.mesh, head)
  root.add(body)

  const shade = createShade(group)
  group.add(root)
  const hair = stamps(art.hairArt, { columns: 1, max: 160, layer: 5.38 })
  const air = stamps(art.airArt, { columns: 1, max: STREAKS, layer: 5.7 })
  const beard = [0.35, 0.62, 0.9, 1.16, 1.42, 1.66].map((x, i) => ({ x, long: 0.75 + dice(i + 2) * 0.5, rope: createRope(6, 0, 0, 0.8) }))

  const now: Pose = { ...POSES.sleep }
  const tip = new Vector3()
  let of: Cork | undefined
  let x = 0
  let face = 1
  let stride = 0
  let hush = 0
  let frown = 0
  let fall = 0
  let [drawn, blown] = [0, 0]

  return {
    draw(k, { clock, dt, chance, lease }) {
      const room = lease.chambers.find(c => c.keeper === k)!
      const wide = room.right - room.left
      if (of !== k) {
        of = k
        x = k.x
        face = k.face
        Object.assign(now, POSES.sleep)
        for (const { rope } of beard) rope.x.forEach((_, i) => pin(rope, i, k.x, k.y - 1))
      }
      const mode = k.awake ? k.mode : 'sleep'
      // Let go, it walks back to the middle on its own feet before it lies down.
      const walking = !k.awake && Math.abs(k.x - x) > 0.05
      x = k.awake || !k.beaten ? k.x : x + Math.sign(k.x - x) * Math.min(Math.abs(k.x - x), 1.1 * dt)
      if (walking) stride += dt * 3.2
      const goal = walking ? POSES.wake : POSES[mode]
      const weak = k.hp < k.max / 2 || k.beaten
      const quick = mode === 'land' ? 16 : mode === 'leap' ? 12 : mode === 'look' ? 1.6 : k.awake ? 5 : 1.4
      for (const key of Object.keys(now) as (keyof Pose)[]) now[key] = damp(now[key], goal[key] * (key === 'lid' && weak && mode !== 'look' ? 0.8 : 1), key === 'lid' ? quick * 1.4 : quick, dt)
      // Rises on the way up, reaches for the floor on the way down.
      const drop = mode === 'leap' ? Math.max(-1, Math.min(1, (k.y - fall) / (dt || 1) / 9)) : 0
      fall = k.y
      face = damp(face, walking ? Math.sign(k.x - x) : k.face, 7, dt)
      const turn = Math.abs(face) < 0.25 ? 0.25 * Math.sign(face || 1) : face

      const slow = k.awake ? (weak ? 1.7 : 2.2) : 1
      const breath = mode === 'in' || mode === 'hold' ? 0 : Math.sin(clock * slow)
      const deep = mode === 'sag' || mode === 'land' ? 0.05 : mode === 'look' ? 0.02 : 0.025
      const tremble = k.amber ? Math.sin(clock * 47) * 0.02 : mode === 'out' ? Math.sin(clock * 60) * 0.015 : 0
      root.position.set(x + tremble, -k.y, 0)
      root.scale.set(turn * BIG, BIG, 1)
      const tall = 1 - now.squash + breath * deep + now.swell * 0.035
      body.position.set(0, now.up + (walking ? Math.abs(Math.sin(stride)) * 0.06 : 0), 0)
      body.rotation.z = now.lean + drop * -0.1 + (walking ? Math.sin(stride) * 0.02 : 0)
      body.scale.set(1 + now.squash * 0.5 + now.swell * 0.02, tall, 1)
      hull.mesh.position.set(-0.1, 1.8, 0)

      legs.forEach((it, i) => {
        const [fx] = FEET[i]!
        const phase = stride + i * 1.7
        const airborne = mode === 'leap'
        const wantX = fx * now.spread + (walking ? Math.cos(phase) * 0.22 : 0) + (airborne ? -drop * 0.15 : 0)
        const wantY = walking ? Math.max(0, Math.sin(phase)) * 0.16 : airborne ? -0.12 - drop * 0.12 : 0
        it.x = damp(it.x, wantX, 18, dt)
        it.y = damp(it.y, wantY, 18, dt)
        const hip = 1.5 + now.up + now.lean * fx
        const reach = hip - it.y
        it.foot.mesh.position.set(it.x + 0.05, it.y + 0.34, 0)
        it.leg.mesh.position.set((it.x + fx) / 2, it.y + 0.25 + reach / 2, 0)
        it.leg.mesh.scale.set(1 + (1.3 - reach) * 0.12, reach / 1.55, 1)
        it.leg.mesh.rotation.z = Math.atan2(it.x - fx, reach)
      })

      // The plates: shut like a roof, or parted to both sides, slowly and not quite together.
      const stiff = weak ? 0.12 : 0
      plates.forEach(({ hinge, f, u, near }, i) => {
        const open = Math.max(0, Math.min(1, k.open * 1.25 - Math.abs(u) * 0.12 - stiff * dice(i)))
        const flutter = k.open > 0.5 && mode === 'out' ? Math.sin(clock * 31 + i * 2) * 0.05 : 0
        const side = Math.sign(u)
        const tall = 1.12 - Math.abs(u) * 0.2
        hinge.position.set(u * (near ? 1.42 : 1.2) + side * open * (near ? 0.62 : 0.5), 2.68 - Math.abs(u) * 0.12 - open * (near ? 0.55 : 0.14), 0)
        hinge.rotation.z = -u * 0.36 - side * (open * (near ? 1.3 : 0.62) + flutter)
        hinge.scale.set(near ? 1.24 : 1.3, near ? tall : tall * (0.92 + open * 0.12), 1)
        f.frame.value = (i === 2 && k.hp < k.max * 0.7) || (i === 0 && k.hp < k.max * 0.35) || k.beaten && (i === 0 || i === 2) ? 6 + (i >> 1) : i % 6
      })
      const heave = mode === 'sag' ? Math.sin(clock * 5) * 0.05 : breath * 0.03
      const swell = 0.4 + k.open * 0.85 + heave * k.open
      soft.mesh.position.set(0, 2.5 + 0.64 * swell, 0)
      soft.mesh.scale.set(0.86 + k.open * 0.08, swell, 1)
      soft.glow.value = k.open * (1.15 + 0.35 * Math.sin(clock * 6)) * (weak ? 0.8 : 1)

      head.position.set(0.85 + now.headX, 1.95 + now.headY, 0)
      head.rotation.z = now.nod + breath * 0.012
      ruff.mesh.position.set(0.72 + now.headX * 0.6, 1.62 + now.headY * 0.5, 0)
      ruff.mesh.rotation.z = now.nod * 0.5 + breath * 0.015
      jaw.rotation.z = -now.gape * 0.5
      throat.mesh.scale.set(1, 0.25 + now.gape * 0.9, 1)
      const cheeks = mode === 'hold' ? 1.06 : 1
      skull.mesh.scale.set(cheeks, cheeks, 1)

      // Where it looks, as seen from its own turned head.
      const [ex, ey] = [x + turn * BIG * (0.85 + now.headX + EYE[0]), k.y - BIG * (1.95 + now.headY - EYE[1] + now.up)]
      const away = Math.hypot(k.lookX - ex, k.lookY - ey) || 1
      const quiet = mode === 'look'
      stare.position.set((((k.lookX - ex) * Math.sign(turn)) / away) * 0.15, ((ey - k.lookY) / away) * 0.13, 0)
      const wideOpen = mode === 'look' ? 1.35 : k.amber ? 0.55 : 0.85
      pupil.mesh.scale.x = damp(pupil.mesh.scale.x, wideOpen, 4, dt)
      irises[1].fade.value = damp(irises[1].fade.value, k.amber ? 1 : 0, 14, dt)
      irises[0].glow.value = k.awake ? (quiet ? 0.75 : 0.35) : 0
      irises[1].glow.value = 2.6
      light.glow.value = k.awake ? 1.6 : 0
      const blink = k.awake && clock % 5.7 < 0.16 && !quiet && !k.amber ? 0.1 : 1
      const lid = now.lid * blink
      for (const { f, side } of lids) {
        const cover = side > 0 ? 1.02 - lid * 0.82 : 0.78 - lid * 0.5
        f.mesh.scale.set(1, side * Math.max(0.08, cover), 1)
        f.mesh.position.set(0, side * (0.5 - 0.28 * Math.max(0.08, cover)), 0)
      }
      // Down over the eye when it means it, up at the inner end when it does not any more.
      frown = damp(frown, k.amber ? -0.26 : quiet ? 0.24 : weak ? 0.12 : 0, 5, dt)
      brow.mesh.position.set(EYE[0] + 0.02, 0.36 - EYE[1] + frown * 0.18, 0)
      brow.mesh.rotation.z = frown
      if (k.amber) glow(ex, ey, 3.2, AMBER, 1.1)
      else if (!k.awake) glow(x, k.y - 3.5, 7, '#c8a888', 0.45)
      else if (quiet) glow(ex, ey, 3.4, '#e8dcc0', 0.55)

      for (const f of all) f.flash.value = k.flash > 0 ? 0.28 : 0
      if (k.open > 0.05) glow(x, k.y - k.h - 0.5, 3.4, PINK, k.open * (weak ? 0.4 : 0.55))

      // Its beard goes where the air goes.
      const wind = mode === 'in' ? 30 : mode === 'out' ? -14 : 0
      jaw.updateWorldMatrix(true, false)
      for (const { x: along, long, rope } of beard) {
        jaw.localToWorld(tip.set(along, -0.42, 0))
        const [px, py] = [tip.x, -tip.y]
        // A leap carries it along.
        const [mx, my] = [px - rope.x[0]!, py - rope.y[0]!]
        if (Math.hypot(mx, my) > 3) rope.x.forEach((_, i) => pin(rope, i, px, py + (i / 5) * long))
        else if (mode === 'leap') rope.x.forEach((_, i) => { rope.x[i]! += mx; rope.oldX[i]! += mx; rope.y[i]! += my; rope.oldY[i]! += my })
        swing(rope, dt, long, () => pin(rope, 0, px, py), { gravity: 24, drag: 3, floor: k.y - 0.05, wind: (Math.sin(clock * 1.1 + along * 3) * 1.5 - wind) * Math.sign(turn) })
        walk(rope, 0.1, (qx, qy, angle, far) => hair.put(qx, qy, 0.13, 0.07 + Math.min(0.13, far * 0.16), { turn: angle }))
      }

      // The air of the room. In: along the floor to the mouth, faster the nearer. Out: up, from its back and all round it.
      drawn = damp(drawn, mode === 'in' ? 1 : 0, mode === 'in' ? 5 : 9, dt)
      blown = damp(blown, mode === 'out' ? 1 : 0, 6, dt)
      const mouth = x + k.face * 3
      const reach = Math.abs((k.face < 0 ? room.left : room.right) - mouth)
      for (let i = 0; i < STREAKS; i++) {
        const u = (clock * (0.75 + dice(i) * 0.5) + dice(i + 60)) % 1
        const show = Math.sin(u * Math.PI)
        if (drawn > 0.02) {
          const high = 0.25 + dice(i + 120) * 6
          const at = (t: number): Spot => [mouth + k.face * reach * (1 - t * t), k.y - high + (high - 1.5) * t * t]
          const [[ax, ay], [bx, by]] = [at(u), at(u + 0.03)]
          air.put(ax, ay, 0.8 + u * 2.2, 0.1 + dice(i + 9) * 0.08, { turn: Math.atan2(by - ay, bx - ax), glow: 0.8, fade: drawn * show * 0.75 })
        } else if (blown > 0.02 && i % 2) {
          const px = room.left + 0.4 + dice(i + 120) * (wide - 0.8)
          const from = Math.abs(px - x) < k.w / 2 ? k.y - k.h : k.y
          air.put(px, from - u * (from - room.top) * 0.95, 2.2 + dice(i + 9) * 2, 0.34, { turn: -Math.PI / 2, glow: 0.8, fade: blown * show * 0.28 })
        }
      }
      if (mode === 'in' && chance(70)) {
        const px = mouth + k.face * Math.random() * reach
        const far = Math.abs(mouth - px) + 0.5
        const v = 9 + 14 / (0.6 + far * 0.3)
        emit({ kind: 'dust', x: px, y: k.y - 0.2 - Math.random() * 0.5, vx: -k.face * v, vy: -1.5 / (far / v + 0.3), size: 0.24, life: Math.min(0.9, far / v), color: '#c8b8cc' })
      }
      if (mode === 'out' && chance(45)) emit({ kind: 'dust', x: room.left + Math.random() * wide, y: room.floor - 0.2, vx: 0, vy: -9, size: 0.2, life: 1.1, color: '#b8a8bc' })
      if (mode === 'out' && chance(60)) emit({ kind: 'dust', x: x + (Math.random() - 0.5) * 3, y: k.y - k.h, vx: (Math.random() - 0.5) * 2.5, vy: -7 - Math.random() * 6, size: 0.36, life: 1, color: '#e0c4c8' })
      if (mode === 'sleep' && chance(0.6)) emit({ kind: 'dust', x: x + turn * 3, y: k.y - 0.5, vx: turn * 0.7, vy: -0.1, size: 0.16, life: 1.6, color: '#a89ca8' })
      if (mode === 'crouch' && chance(18)) dust(x + (Math.random() - 0.5) * 4, k.y - 0.1, 1, 1.4, '#8a7c90')

      hush = damp(hush, quiet ? 1 : k.beaten ? 0.35 : 0, 1.2, dt)
      shade(room, 0.4 + hush * 0.3)
    },
  }
})
