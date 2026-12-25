import { Group } from 'three/webgpu'
import { HALF_H } from '../../sim/dive.ts'
import type { BellNine } from '../../sim/keepers/bellnine.ts'
import { WHEEL, type Lease } from '../../sim/lease.ts'
import { damp } from '../../loop.ts'
import { INK, ball, box, disc, figure, line, mixInk, outline, poly, sculpt, slide, type Pen, type Spot } from '../paint.ts'
import type { KeeperSlot } from '../slots.ts'
import { curve, dice, inSlices, inside } from './grown.ts'
import { createSpring } from './puppet.ts'
import { createRope, pin, swing, walk } from './rope.ts'

/** Pell's Bell is bare iron and scrap with ten plates gone from its side. The player's old one keeps its enamel, drowned grey, and its number. */
interface Livery { dome: string; tub: string; band: string; patches: readonly string[]; rest: string; number: string | undefined }
const NINE: Livery = { dome: '#57443f', tub: '#403a3e', band: '#77695c', patches: ['#95452c', '#357a76', '#a39884', '#7a3a26'], rest: '#4fe3d2', number: undefined }
const OLD: Livery = { dome: '#9fb0a8', tub: '#2f4f56', band: '#7b7a68', patches: ['#6d7f78', '#8d9a8c', '#7d5a48', '#5d6f70'], rest: '#dce8ff', number: '' }

const PINK = '#ff5f86'
const AMBER = '#ff9a1f'
/** Where the lid is hinged, from the middle of the body. */
const HINGE = { x: -0.4, y: -0.03 } as const
/** How badly knocked about: as it came, hurt, falling apart. */
const WEAR = 3
/** Light a part always gives, painted all over it so that `glow` can put it out in the dark. */
const faint = (g: Pen) => box(g, '#3c3c3c', 0, 0, 9, 9)

const rivets = (g: Pen, color: string, ...spots: Spot[]) => { for (const [x, y] of spots) { disc(g, INK, x, y + 0.006, 0.019); disc(g, color, x, y - 0.003, 0.013) } }

/** A bruise in the iron: dark where it goes in, light on the lip below. */
const dent = (g: Pen, x: number, y: number, r: number) => { disc(g, `${INK}a0`, x, y, r, r * 0.7); disc(g, '#ffffff30', x + r * 0.2, y + r * 0.5, r * 0.8, r * 0.28) }

const crack = (g: Pen, ...path: Spot[]) => { line(g, '#d9c8ac', 0.05, ...path); line(g, INK, 0.03, ...path) }

/** The lower half. Each `wear` is a cell of 1.2 x 0.6 with the middle of the body 0.1 below its top. */
const tubArt = (livery: Livery) => sculpt(1.2 * WEAR, 0.6, 180, g => {
  for (let wear = 0; wear < WEAR; wear++) {
    g.save(); g.translate(0.6 + wear * 1.2, 0.1)
    const shape = [...curve([-0.43, -0.04], [-0.46, 0.1], [-0.42, 0.22], [-0.35, 0.31]), ...curve([0.35, 0.31], [0.42, 0.22], [0.47, 0.1], [0.43, -0.04])]
    const { tub, band, patches, number } = livery
    outline(g, slide(g, -0.4, -0.05, 0.35, 0.3, mixInk(tub, '#ffffff', 0.35), tub, mixInk(tub, INK, 0.55)), 0.036, ...shape)
    inside(g, shape, () => {
      // Scrap: whatever was lying about, riveted on askew.
      for (const [i, [x, y, w, h, turn]] of ([[-0.44, 0.02, 0.2, 0.3, -0.07], [0.24, 0.1, 0.24, 0.22, 0.12]] as const).entries()) {
        g.save(); g.translate(x, y); g.rotate(turn)
        box(g, INK, -0.022, -0.022, w + 0.044, h + 0.044, 0.02); box(g, slide(g, 0, 0, w, h, mixInk(patches[i]!, '#ffffff', 0.25), patches[i]!, mixInk(patches[i]!, INK, 0.4)), 0, 0, w, h, 0.012)
        rivets(g, '#e6d8c0', [0.03, 0.03], [w - 0.03, 0.03], [0.03, h - 0.04])
        g.restore()
      }
      for (let i = 0; i < 9; i++) line(g, '#8a452c80', 0.02 + dice(i) * 0.02, [-0.4 + i * 0.1, 0.03], [-0.4 + i * 0.1 + dice(i + 9) * 0.02, 0.08 + dice(i + 20) * 0.16])
    })
    if (!number) for (const [x, y, turn] of SOCKETS) {
      // Where plate 1 to 10 used to be: a hole, a bright torn lip, a rivet that held.
      g.save(); g.translate(x, y); g.rotate(turn)
      poly(g, '#d9c8ac', [-0.058, -0.05], [0.056, -0.056], [0.062, 0.05], [-0.05, 0.056]); poly(g, INK, [-0.043, -0.038], [0.046, -0.04], [0.04, 0.012], [0.05, 0.042], [-0.02, 0.034], [-0.046, 0.044])
      g.restore()
    }
    // The band the lid closes on.
    box(g, INK, -0.47, -0.085, 0.94, 0.1, 0.03); box(g, slide(g, -0.4, 0, 0.4, 0, mixInk(band, '#ffffff', 0.4), band, mixInk(band, INK, 0.5)), -0.445, -0.062, 0.89, 0.056, 0.02)
    rivets(g, '#efe0c4', [-0.36, -0.034], [-0.12, -0.034], [0.12, -0.034], [0.36, -0.034])
    if (wear > 0) { dent(g, -0.33, 0.22, 0.08); crack(g, [0.2, -0.02], [0.28, 0.09], [0.24, 0.16], [0.34, 0.29]) }
    if (wear > 1) { crack(g, [-0.44, 0.04], [-0.31, 0.12], [-0.34, 0.2], [-0.2, 0.3]); outline(g, INK, 0.012, [0.34, -0.02], [0.47, 0.03], [0.45, 0.2], [0.33, 0.12]); line(g, '#d9c8ac', 0.02, [0.34, -0.01], [0.33, 0.12], [0.43, 0.19]) }
    g.restore()
  }
}, faint)

/** The ten gaps: middle and turn. */
const SOCKETS = Array.from({ length: 10 }, (_, i) => [-0.25 + (i % 5) * 0.128, 0.075 + Math.floor(i / 5) * 0.128, (dice(i + 3) - 0.5) * 0.24] as const)
const holes = () => sculpt(1, 0.5, 120, g => { for (const [x, y, turn] of SOCKETS) { g.save(); g.translate(x + 0.5, y + 0.1); g.rotate(turn); box(g, PINK, -0.044, -0.04, 0.088, 0.078, 0.01); g.restore() } }, g => box(g, '#ffffff', 0, 0, 1, 1))

/** The number on an old Bell, 0.6 x 0.3. A part of its own, so that it reads the right way round whichever way the Bell faces. */
const plateArt = (number: string) => sculpt(0.6, 0.3, 180, g => {
  g.font = '900 0.27px ui-monospace, "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.lineWidth = 0.06; g.strokeStyle = INK; g.strokeText(number, 0.3, 0.16)
  g.fillStyle = '#e4e8d6'; g.fillText(number, 0.3, 0.16)
  line(g, OLD.tub, 0.016, [0.15, 0.2], [0.34, 0.08])
}, faint)

/** The upper half, cells of 1.2 x 0.9 with the middle of the body 0.72 below their top. */
const domeArt = (livery: Livery) => sculpt(1.2 * WEAR, 0.9, 180, g => {
  for (let wear = 0; wear < WEAR; wear++) {
    g.save(); g.translate(0.6 + wear * 1.2, 0.72)
    const { dome, band, patches, number } = livery
    // The stack at the back, mended with a sleeve.
    poly(g, INK, [-0.37, -0.2], [-0.4, -0.62], [-0.21, -0.65], [-0.19, -0.25]); poly(g, slide(g, -0.4, 0, -0.2, 0, '#a08d7c', '#5d4a44', '#2c2226'), [-0.34, -0.2], [-0.37, -0.59], [-0.24, -0.615], [-0.22, -0.25])
    if (wear < 2) { box(g, INK, -0.425, -0.67, 0.24, 0.08, 0.03); box(g, mixInk(band, INK, 0.2), -0.4, -0.65, 0.19, 0.04, 0.015) } else poly(g, INK, [-0.42, -0.67], [-0.3, -0.5], [-0.17, -0.67])
    // Not the round dome of the new ones: this one has been hit from above more than once.
    const shape = [...curve([-0.42, -0.03], [-0.47, -0.3], [-0.36, -0.5], [-0.12, -0.54]), ...curve([-0.05, -0.51], [0.08, -0.51], [0.12, -0.56], [0.19, -0.52]), ...curve([0.23, -0.5], [0.42, -0.4], [0.47, -0.25], [0.42, -0.03])]
    outline(g, ball(g, -0.05, -0.22, 0.55, mixInk(dome, '#ffffff', 0.45), mixInk(dome, INK, 0.45)), 0.036, ...shape)
    inside(g, shape, () => {
      for (const [i, [x, y, w, h, turn]] of ([[-0.36, -0.44, 0.2, 0.17, 0.2], [-0.44, -0.2, 0.22, 0.2, -0.1]] as const).entries()) {
        const color = patches[i + 2 - (number ? 0 : i)]!
        g.save(); g.translate(x, y); g.rotate(turn)
        box(g, INK, -0.02, -0.02, w + 0.04, h + 0.04, 0.02); box(g, slide(g, 0, 0, w, h, mixInk(color, '#ffffff', 0.3), color, mixInk(color, INK, 0.35)), 0, 0, w, h, 0.012)
        rivets(g, '#f0e4cc', [0.03, 0.03], [w - 0.03, 0.03], [w - 0.03, h - 0.03], [0.03, h - 0.03])
        g.restore()
      }
      for (let i = 0; i < 8; i++) { const x = -0.38 + i * 0.11; line(g, '#7a3d2870', 0.018 + dice(i) * 0.025, [x, -0.5], [x + 0.01, -0.36 + dice(i + 40) * 0.25]) }
      if (wear > 0) { dent(g, -0.02, -0.5, 0.11); crack(g, [-0.18, -0.55], [-0.11, -0.43], [-0.17, -0.36], [-0.1, -0.24]) }
      if (wear > 1) { dent(g, -0.27, -0.12, 0.09); dent(g, 0.37, -0.42, 0.09); crack(g, [-0.43, -0.34], [-0.33, -0.3], [-0.3, -0.21], [-0.2, -0.17], [-0.17, -0.04]) }
    })
    // The socket of the lamp takes up most of its face.
    disc(g, INK, 0.15, -0.255, 0.255); disc(g, slide(g, -0.05, -0.45, 0.35, -0.05, mixInk(band, '#ffffff', 0.5), band, mixInk(band, INK, 0.6)), 0.15, -0.255, 0.23)
    rivets(g, '#fff0d4', ...Array.from({ length: 8 }, (_, i): Spot => [0.15 + Math.cos(i * 0.785 + 0.4) * 0.208, -0.255 + Math.sin(i * 0.785 + 0.4) * 0.208]))
    disc(g, INK, 0.15, -0.255, 0.18)
    g.restore()
  }
}, faint)

/** The lamp is its face. Five cells of 0.5: awake, angry, blind, tired, dead. */
const FACE = { rest: 0, amber: 1, dark: 2, low: 3, dead: 4 } as const
const lampArt = (livery: Livery) => {
  const looks: { color: string; upper: number; lower: number }[] = [
    { color: livery.rest, upper: 0.03, lower: 0 }, { color: AMBER, upper: 0.12, lower: 0.05 }, { color: '#1c2a2c', upper: 0.17, lower: 0.17 }, { color: livery.rest, upper: 0.15, lower: 0 }, { color: '#26383a', upper: 0.02, lower: 0 },
  ]
  const draw = (g: Pen, shine: boolean) => looks.forEach(({ color, upper, lower }, i) => {
    g.save(); g.translate(0.25 + i * 0.5, 0.25)
    g.beginPath(); g.arc(0, 0, 0.165, 0, 7); g.clip()
    const lit = i !== FACE.dark && i !== FACE.dead
    if (shine) box(g, lit ? '#ffffff' : '#303030', -0.2, -0.2, 0.4, 0.4)
    else {
      disc(g, ball(g, 0.04, 0.05, 0.19, mixInk(color, '#ffffff', 0.5), color), 0, 0, 0.17)
      for (const r of [0.06, 0.105, 0.145]) { g.strokeStyle = `${mixInk(color, INK, 0.5)}90`; g.lineWidth = 0.012; g.beginPath(); g.arc(0.012, 0.012, r, 0, 7); g.stroke() }
      if (i === FACE.dead) line(g, '#b8d0cc', 0.012, [-0.14, -0.05], [-0.02, 0.01], [0.03, -0.08], [0.01, 0.03], [0.12, 0.1])
    }
    // Two iron lids. The upper one comes down harder on the inside when it means it.
    const slant = i === FACE.amber ? 0.055 : i === FACE.low ? -0.03 : 0
    const iron = shine ? '#282828' : slide(g, 0, -0.17, 0, 0.17, '#b3a08c', '#6d5a50', '#4a3a38')
    if (upper) { const y = -0.17 + upper; poly(g, shine ? '#000000' : INK, [-0.2, -0.2], [0.2, -0.2], [0.2, y + slant + 0.022], [-0.2, y - slant + 0.022]); poly(g, iron, [-0.2, -0.2], [0.2, -0.2], [0.2, y + slant], [-0.2, y - slant]) }
    if (lower) { const y = 0.17 - lower; poly(g, shine ? '#000000' : INK, [-0.2, 0.2], [0.2, 0.2], [0.2, y - 0.012], [-0.2, y - 0.012]); poly(g, iron, [-0.2, 0.2], [0.2, 0.2], [0.2, y + 0.01], [-0.2, y + 0.01]) }
    g.restore()
  })
  return sculpt(2.5, 0.5, 200, g => draw(g, false), g => draw(g, true))
}

/** Quilted lining. 1 x 0.6, its foot at the bottom. */
const lining = () => sculpt(1, 0.6, 160, g => {
  const shape = [...curve([0.08, 0.6], [0.06, 0.2], [0.22, 0.1], [0.5, 0.09]), ...curve([0.5, 0.09], [0.8, 0.1], [0.95, 0.22], [0.92, 0.6])]
  outline(g, ball(g, 0.5, 0.35, 0.5, '#ffd9e2', '#ff3f74'), 0.03, ...shape)
  inside(g, shape, () => {
    for (let i = -4; i < 9; i++) { line(g, '#c21f55', 0.014, [i * 0.16, 0], [i * 0.16 + 0.5, 0.6]); line(g, '#c21f55', 0.014, [i * 0.16 + 0.5, 0], [i * 0.16, 0.6]) }
    for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) disc(g, '#fff0f4', x * 0.16 + (y % 2) * 0.08 + 0.01, 0.105 + y * 0.096, 0.017)
  })
}, g => box(g, '#ffffffd0', 0, 0, 1, 0.6))

/** Running gear in four frames of 1.2 x 0.5: a track that fits in front, and behind it a wheel off some cart. */
const gear = () => sculpt(4.8, 0.5, 160, g => {
  for (let frame = 0; frame < 4; frame++) {
    g.save(); g.translate(frame * 1.2 + 0.6, 0.25)
    box(g, INK, -0.13, -0.135, 0.62, 0.3, 0.14); box(g, '#5b5350', -0.1, -0.105, 0.56, 0.24, 0.11)
    for (let i = -1; i < 7; i++) { const x = -0.06 + (i + frame / 4) * 0.09; if (x > -0.06 && x < 0.44) { box(g, '#a3937f', x - 0.026, 0.1, 0.052, 0.055, 0.01); box(g, '#847465', x - 0.026, -0.12, 0.052, 0.036, 0.01) } }
    box(g, '#171013', -0.05, -0.07, 0.46, 0.17, 0.08)
    for (const x of [0.04, 0.18, 0.32]) { disc(g, INK, x, 0.015, 0.08); disc(g, ball(g, x, 0.015, 0.07, '#c4a88c', '#54403a'), x, 0.015, 0.064); disc(g, INK, x + Math.cos(frame * 0.4) * 0.034, 0.015 + Math.sin(frame * 0.4) * 0.034, 0.012) }
    disc(g, INK, -0.31, -0.03, 0.215); disc(g, slide(g, -0.45, -0.2, -0.15, 0.15, '#c98a6a', '#8a4b34', '#4a2620'), -0.31, -0.03, 0.182); disc(g, INK, -0.31, -0.03, 0.132)
    for (let k = 0; k < 3; k++) { const a = (k + frame / 4) * (Math.PI / 3); line(g, '#b0745a', 0.034, [-0.31 - Math.cos(a) * 0.14, -0.03 - Math.sin(a) * 0.14], [-0.31 + Math.cos(a) * 0.14, -0.03 + Math.sin(a) * 0.14]) }
    disc(g, INK, -0.31, -0.03, 0.055); disc(g, '#d9b48f', -0.31, -0.03, 0.036)
    g.restore()
  }
}, g => box(g, '#3c3c3c', 0, 0, 5, 1))

/** Four frames of its bit, pointing down: wide, black, with teeth welded on. */
const bitArt = () => sculpt(4, 1, 150, g => {
  for (let frame = 0; frame < 4; frame++) {
    g.save(); g.translate(frame + 0.5, 0.1)
    box(g, INK, -0.15, -0.09, 0.3, 0.16, 0.03); box(g, slide(g, -0.13, 0, 0.13, 0, '#a89684', '#6d5a50', '#352a2c'), -0.12, -0.065, 0.24, 0.11, 0.02)
    const cone: Spot[] = [[-0.225, 0.05], [0.225, 0.05], [0.06, 0.6], [-0.03, 0.66]]
    outline(g, slide(g, -0.2, 0, 0.2, 0, '#e4dccf', '#8d8580', '#3a3439'), 0.032, ...cone)
    inside(g, cone, () => { for (let k = -1; k < 6; k++) { const y = 0.05 + (k + frame / 4) * 0.13; line(g, '#2a2024', 0.05, [-0.24, y + 0.1], [0.24, y]); line(g, '#fff4e0', 0.018, [-0.24, y + 0.135], [0.24, y + 0.035]) } })
    for (let k = 0; k < 4; k++) { const y = 0.05 + ((k + frame / 4) % 4) * 0.13; const w = 0.23 - y * 0.3; const side = k % 2 ? 1 : -1; poly(g, '#d8ccb8', [side * w, y], [side * (w + 0.06), y + 0.035], [side * (w - 0.02), y + 0.075]) }
    g.restore()
  }
}, g => box(g, '#3c3c3c', 0, 0, 4, 1))

/** Cells of 1 x 1: flame, its charge with the light off and on, a link of cable, and Pell riding, standing and pushing twice. */
const BIT = { flame: 0, charge: 1, lit: 2, cable: 3, ride: 4, stand: 5, push: 6 } as const
function drawPell(g: Pen, pose: 'ride' | 'stand' | 'push', step: number) {
  const suit = slide(g, 0.3, 0.3, 0.7, 0.8, '#b8b59a', '#7d846e', '#454f48')
  const limb = (width: number, ...path: Spot[]) => { line(g, INK, width + 0.05, ...path); line(g, suit, width, ...path) }
  const glove = (x: number, y: number) => { disc(g, INK, x, y, 0.062); disc(g, '#8a4b34', x, y, 0.042) }
  const lean = pose === 'push' ? -0.16 : 0
  const hip: Spot = [0.54, 0.66]
  const neck: Spot = [0.54 + lean, 0.4 - Math.abs(lean) * 0.1 + step * 0.02]
  if (pose !== 'ride') for (const side of [-1, 1]) {
    const foot: Spot = pose === 'push' ? [0.64 + side * (0.14 - step * 0.1), 0.93] : [0.54 + side * 0.09, 0.93]
    limb(0.12, hip, [(hip[0] + foot[0]) / 2 - (pose === 'push' ? 0.03 : 0), 0.8], foot)
    box(g, INK, foot[0] - 0.12, 0.885, 0.2, 0.115, 0.03); box(g, '#5d4a44', foot[0] - 0.095, 0.905, 0.15, 0.07, 0.02)
  }
  outline(g, suit, 0.028, ...curve([neck[0] - 0.13, neck[1]], [neck[0] - 0.2, 0.52], [hip[0] - 0.16, 0.62], [hip[0] - 0.13, 0.75]), ...curve([hip[0] + 0.13, 0.75], [hip[0] + 0.18, 0.62], [neck[0] + 0.2, 0.52], [neck[0] + 0.13, neck[1]]))
  if (pose === 'push') { limb(0.09, [neck[0] - 0.04, 0.48], [0.2, 0.47 + step * 0.03]); glove(0.17, 0.46 + step * 0.03) }
  else if (pose === 'ride') { limb(0.09, [neck[0] - 0.12, 0.47], [0.3, 0.36], [0.27, 0.2]); glove(0.27, 0.16); limb(0.09, [neck[0] + 0.13, 0.47], [0.72, 0.62]) }
  else { limb(0.09, [neck[0] - 0.13, 0.46], [0.36, 0.58], [0.4, 0.7]); limb(0.09, [neck[0] + 0.13, 0.46], [0.72, 0.58], [0.68, 0.7]); glove(0.4, 0.71); glove(0.68, 0.71) }
  // The collar the helmet screws on, a scarf, white hair in a knot and a face that has seen the bottom.
  disc(g, INK, neck[0], neck[1], 0.17, 0.075); disc(g, slide(g, 0.4, 0, 0.7, 0, '#fff0c4', '#b98a4a', '#5a3a1c'), neck[0], neck[1], 0.143, 0.05)
  const [x, y] = [neck[0] - 0.01 + lean * 0.3, neck[1] - 0.15]
  box(g, '#2f7d7c', x - 0.09, y + 0.07, 0.19, 0.07, 0.03)
  disc(g, INK, x + 0.11, y - 0.1, 0.085); disc(g, '#e9e6de', x + 0.11, y - 0.1, 0.06)
  disc(g, INK, x, y, 0.15); disc(g, '#f2efe6', x + 0.015, y - 0.015, 0.122); disc(g, '#a8694c', x - 0.035, y + 0.025, 0.088)
  disc(g, INK, x - 0.07, y + 0.01, 0.014); disc(g, INK, x - 0.005, y + 0.01, 0.014); line(g, '#5a2a20', 0.013, [x - 0.065, y + 0.068], [x - 0.035, y + 0.076], [x - 0.005, y + 0.065])
}
const bits = () => sculpt(4, 2, 150, g => {
  const cell = (i: number, draw: () => void) => { g.save(); g.translate(i % 4, Math.floor(i / 4)); draw(); g.restore() }
  cell(BIT.flame, () => { poly(g, '#ff7a3a', ...curve([0.3, 0.02], [0.2, 0.4], [0.42, 0.6], [0.48, 0.98]), ...curve([0.52, 0.98], [0.6, 0.6], [0.8, 0.4], [0.7, 0.02])); poly(g, '#ffe0b0', ...curve([0.38, 0.02], [0.36, 0.3], [0.47, 0.4], [0.5, 0.62]), ...curve([0.5, 0.62], [0.55, 0.4], [0.64, 0.3], [0.62, 0.02])) })
  for (const i of [BIT.charge, BIT.lit]) cell(i, () => {
    box(g, INK, 0.2, 0.2, 0.6, 0.74, 0.1); box(g, slide(g, 0.24, 0, 0.76, 0, '#8d8079', '#4d4344', '#221a20'), 0.25, 0.25, 0.5, 0.64, 0.07)
    for (const y of [0.34, 0.74]) box(g, '#c9bfae', 0.25, y, 0.5, 0.06)
    disc(g, INK, 0.5, 0.57, 0.16); disc(g, i === BIT.lit ? '#ffffff' : '#5a2020', 0.5, 0.57, 0.12)
    line(g, INK, 0.09, [0.5, 0.22], [0.56, 0.1], [0.68, 0.08]); line(g, '#a3937f', 0.045, [0.5, 0.22], [0.56, 0.1], [0.68, 0.08])
  })
  cell(BIT.cable, () => { box(g, INK, 0, 0.28, 1, 0.44, 0.1); box(g, slide(g, 0, 0.3, 0, 0.7, '#a3937f', '#4d4344'), 0, 0.36, 1, 0.28, 0.05); for (const x of [0.2, 0.5, 0.8]) line(g, INK, 0.07, [x - 0.08, 0.34], [x + 0.08, 0.66]) })
  cell(BIT.ride, () => drawPell(g, 'ride', 0)); cell(BIT.stand, () => drawPell(g, 'stand', 0)); cell(BIT.push, () => drawPell(g, 'push', 0)); cell(BIT.push + 1, () => drawPell(g, 'push', 1))
}, g => { box(g, '#383838', 0, 0, 4, 2); box(g, '#ffffff', 0, 0, 1, 1); disc(g, '#ffffff', 2.5, 0.57, 0.12) })

const paintings = { tub: () => tubArt(NINE), dome: () => domeArt(NINE), lamp: () => lampArt(NINE), plate: () => plateArt(''), holes, lining, gear, bitArt, bits }

/**
 * Bell Nine. The lamp is its face: teal at rest, amber and narrowed before a move, shut in the dark, low when it has given up.
 * Stuck, its lid springs open on a pink lining that also shows through the ten gaps in its side.
 */
export const bellnine: KeeperSlot<BellNine> = inSlices(paintings, ({ group, stamps, glow, emit, dust, sparks, flash }, art) => {
  const body = new Group()
  const lid = new Group()
  const arm = new Group()
  const wheels = figure(art.gear, 1.2, 0.5, 0, 0.29, 5.42, { frames: 4, gloss: 0.4 })
  const tub = figure(art.tub, 1.2, 0.6, 0, 0.2, 5.46, { frames: WEAR, gloss: 0.7 })
  const gaps = figure(art.holes, 1, 0.5, 0, 0.15, 5.47)
  const plate = figure(art.plate, 0.6, 0.3, 0, 0.14, 5.47)
  const soft = figure(art.lining, 0.86, 0.52, 0.02, 0, 5.44, { gloss: 0.9 })
  const dome = figure(art.dome, 1.2, 0.9, -HINGE.x, -0.27 - HINGE.y, 5.5, { frames: WEAR, gloss: 0.9 })
  const lamp = figure(art.lamp, 0.5, 0.5, 0.15 - HINGE.x, -0.255 - HINGE.y, 5.52, { frames: 5, gloss: 1.2 })
  const bit = figure(art.bitArt, 1, 1, 0, 0.72, 5.4, { frames: 4, gloss: 1.2 })
  arm.add(bit.mesh)
  lid.add(dome.mesh, lamp.mesh)
  lid.position.set(HINGE.x, -HINGE.y, 0)
  body.add(arm, soft.mesh, wheels.mesh, tub.mesh, gaps.mesh, plate.mesh, lid)
  group.add(body)
  const under = stamps(art.bits, { columns: 4, rows: 2, max: 90, layer: 5.35 })
  const over = stamps(art.bits, { columns: 4, rows: 2, max: 6, layer: 5.6 })
  const cable = createRope(12, 0, 0, 1)

  const tilt = createSpring(170, 13)
  const gape = createSpring(230, 11)
  const squash = createSpring(320, 15)
  const back = createSpring(200, 18)
  let [leaning, lifted, stretched, drawn] = [0, 0, 0, 0]
  let livery = NINE
  let turn = -1
  let swung = Math.PI / 2
  let rolled = 0
  let drilled = 0
  let burn = 0
  let blink = 3

  const dress = ({ number }: Lease) => {
    const next = number === 1 ? NINE : { ...OLD, number: String(number + 8) }
    if (next.number === livery.number) return
    livery = next
    tub.wear(tubArt(next)); plate.wear(plateArt(next.number ?? '')); dome.wear(domeArt(next)); lamp.wear(lampArt(next))
  }

  return {
    react(e) {
      if (e.cue === 'slam') { squash.hit(-5); tilt.hit(turn * -4); dust(e.x, e.y, 10, 5, '#8d8079'); sparks(e.x, e.y, '#ffd9a0', 16, 9, 2) }
      if (e.cue === 'open') { gape.hit(9); for (let i = 0; i < 7; i++) emit({ kind: 'dust', x: e.x, y: e.y - 0.3, vx: (Math.random() - 0.5) * 3, vy: -2 - Math.random() * 2, size: 0.3, life: 0.9, color: '#c9a6ac' }) }
      if (e.cue === 'hit') { gape.hit(4); squash.hit(-2.5); tilt.hit((Math.random() - 0.5) * 5) }
      if (e.cue === 'clash') { tilt.hit(turn * 3); squash.hit(-1.5) }
      if (e.cue === 'tell') flash(e.x, e.y, 3.4, AMBER, 1.6, 0.35)
      if (e.cue === 'attack') { back.hit(-4); squash.hit(3) }
    },
    draw(k, { lease, clock, dt, chance }) {
      dress(lease)
      const hall = lease.chambers.at(-1)!
      const { stage, truce, ending } = lease.finale
      const asleep = k.mode === 'sleep'
      const flat = Math.abs(k.dirX) >= Math.abs(k.dirY) * 0.4
      const facing = asleep ? (k.x < WHEEL.x ? 1 : -1) : flat ? Math.sign(k.dirX) : Math.sign(turn)
      turn = damp(turn, facing, 15, dt)
      const y = k.y - HALF_H
      const airborne = k.awake && k.mode !== 'stuck' && y < hall.floor - HALF_H - 0.05
      // A truce empties its health from the half it had left.
      const hurt = truce ? 0.5 : 1 - k.hp / k.max
      const wrecked = asleep && !truce
      const aiming = k.mode === 'aim' || (k.mode === 'back' && k.lamp === 'amber')
      const down = k.move === 'drop'

      // It gathers itself backwards, goes nose first, and shudders in the wall.
      const lean = k.mode === 'aim' && !down ? 0.24 * turn : k.mode === 'rush' && !down ? -0.2 * turn : k.mode === 'stuck' ? -0.13 * turn : wrecked ? -0.17 * turn : airborne ? -k.vx * 0.045 : 0
      leaning = damp(leaning, lean, 14, dt)
      body.rotation.z = leaning + tilt.step(dt) + (k.mode === 'stuck' ? Math.sin(clock * 47) * 0.02 : aiming ? Math.sin(clock * 60) * 0.013 : 0)
      drawn = damp(drawn, k.mode === 'aim' ? 0.24 : 0, 12, dt)
      const draw = drawn + back.step(dt)
      const hover = airborne ? Math.sin(clock * 2.3) * 0.03 : 0
      body.position.set(k.x - k.dirX * draw, -(y - k.dirY * draw + hover + (wrecked ? 0.04 : 0)), 0)
      stretched = damp(stretched, k.mode === 'rush' ? 0.13 : k.mode === 'aim' ? -0.08 : 0, 18, dt)
      const long = stretched + squash.step(dt) + (asleep ? Math.sin(clock * 1.3) * 0.006 : Math.sin(clock * 21) * 0.006)
      // Never edge-on for a whole frame.
      const wide = Math.abs(turn) < 0.18 ? facing * 0.18 : turn
      body.scale.set(wide * 1.1 * (down ? 1 - long : 1 + long), 1.1 * (down ? 1 + long : 1 - long), 1)

      // The driver looks out once it is over, and again from the dock.
      const ashore = k.y < 2
      const manned = asleep && lease.number === 1 && (stage === 'locked' || stage === 'wheel' || ashore)
      lifted = damp(lifted, k.mode === 'stuck' ? 1.05 : manned ? 1.2 : wrecked ? 0.3 : 0, 14, dt)
      lid.rotation.z = Math.max(0, lifted + gape.step(dt)) + (hurt > 0.5 && !asleep ? Math.sin(clock * 33) * 0.02 : 0)
      soft.mesh.visible = k.open > 0.02
      soft.mesh.scale.y = k.open * (1 + Math.sin(clock * 9) * 0.05)
      soft.mesh.position.y = soft.mesh.scale.y * 0.24
      soft.glow.value = 1.5; gaps.glow.value = 2.2
      gaps.fade.value = k.open
      gaps.mesh.visible = k.open > 0.02 && !livery.number
      plate.mesh.scale.x = Math.sign(turn)

      const seen = k.lamp === 'dark' && !asleep && k.mode !== 'stuck' ? 0.12 : 1
      for (const part of [tub, dome, wheels, bit]) { part.glow.value = damp(part.glow.value, seen * 1.1, 9, dt); part.flash.value = k.flash > 0 ? 0.3 : 0; part.fade.value = damp(part.fade.value, seen < 1 ? 0.6 : 1, 9, dt) }
      soft.flash.value = k.flash > 0 ? 0.5 : 0
      tub.frame.value = dome.frame.value = Math.min(WEAR - 1, Math.floor(hurt * WEAR))

      blink -= dt
      if (blink < -0.12) blink = 2 + Math.random() * 3
      const face = wrecked ? (Math.sin(clock * 1.9) + Math.sin(clock * 7.3) * 0.5 > 0.9 ? 'dead' : 'low') : asleep ? 'rest' : k.mode === 'stuck' ? 'dead' : k.lamp === 'amber' ? 'amber' : k.lamp === 'dark' || (blink < 0 && k.mode !== 'rush') ? 'dark' : 'rest'
      lamp.frame.value = FACE[face]
      lamp.glow.value = face === 'amber' ? 1.5 + Math.sin(clock * 40) * 0.25 : face === 'low' ? 0.5 : 0.9
      const [ex, ey] = [body.position.x + 0.3 * turn, -body.position.y - 0.3]
      if (face === 'amber') glow(ex + k.dirX * 0.6, ey + k.dirY * 0.6, 4, AMBER, 1.5)
      else if (face === 'rest') glow(ex + k.dirX * 0.8, ey + k.dirY * 0.8, 4, livery.rest, 0.75)
      else if (face === 'low') glow(ex, ey, 1.8, livery.rest, 0.3)
      if (k.open > 0.05) glow(k.x, y - 0.35, 3, PINK, k.open * 1.1)

      // The bit points where it is going, and inside the mirrored body that is only ever down to forward.
      swung = damp(swung, asleep ? Math.PI / 2 : Math.abs(Math.atan2(k.dirX, k.dirY)), 18, dt)
      arm.rotation.z = swung
      const biting = k.mode === 'aim' || k.mode === 'rush' || (k.mode === 'stuck' && k.t > 0.4)
      const thrust = k.mode === 'rush' ? 0.12 : k.mode === 'aim' ? -0.06 : 0
      arm.position.set(Math.sin(swung) * thrust, 0.02 - Math.cos(swung) * thrust, 0)
      bit.mesh.position.y = -0.66 + (biting ? Math.sin(clock * 75) * 0.015 : 0)
      if (biting) drilled += dt * 40
      bit.frame.value = 3 - (Math.floor(drilled) % 4)
      if (!airborne || k.mode === 'rush') rolled += (k.mode === 'rush' ? 14 : k.vx * turn) * dt * 11
      wheels.frame.value = ((Math.floor(rolled) % 4) + 4) % 4

      // Jets, soot, and whatever comes loose.
      burn = damp(burn, (airborne && k.lamp !== 'dark') || k.mode === 'rush' ? 1 : airborne ? 0.25 : 0, 16, dt)
      if (burn > 0.05) for (const side of [-0.28, 0.26]) {
        const rushing = k.mode === 'rush'
        const push = rushing ? Math.atan2(-k.dirY, -k.dirX) - Math.PI / 2 : k.vx * 0.05
        const size = (rushing ? 1.25 : 0.5 + Math.max(0, -k.vy) * 0.04) * burn * (0.85 + Math.random() * 0.3)
        const [fx, fy] = rushing && !down ? [k.x - k.dirX * 0.42, y - k.dirY * 0.42 + side * 0.5] : [k.x + side, y + 0.3 * (rushing ? -1 : 1)]
        under.put(fx - Math.sin(push) * size * 0.45, fy + Math.cos(push) * size * 0.45, 0.34, size, { cell: BIT.flame, turn: push, glow: 2.4 * burn, fade: 0.9 })
      }
      if (burn > 0.5) glow(k.x - k.dirX * 0.4, y + 0.6, 2, '#ff8a4a', 0.4)
      if (!asleep && chance(4 + hurt * 16)) emit({ kind: 'dust', x: k.x - 0.32 * turn, y: y - 0.75, vx: -k.vx * 0.2 - turn * 0.4, vy: -1.2, size: 0.16 + hurt * 0.14, life: 0.8, color: '#4a4048' })
      if (wrecked && chance(5)) emit({ kind: 'dust', x: k.x - 0.32 * turn, y: y - 0.7, vx: 0.2, vy: -0.9, size: 0.2, life: 1.6, color: '#5a5058' })
      if (hurt > 0.4 && !asleep && chance(hurt * 7)) sparks(k.x + 0.25 * turn, y + 0.05, '#cfe8ff', 3, 3, 1)
      if (k.mode === 'rush' && chance(50)) sparks(k.x - k.dirX * 0.5, y - k.dirY * 0.5 + 0.2, '#ffb070', 1, 2)
      if (k.mode === 'stuck' && k.t > 0.4 && chance(30)) sparks(k.x + k.dirX * 0.9, y + k.dirY * 0.9, '#ffe0b0', 2, 5, 1)
      if (k.open > 0.5 && chance(14)) emit({ kind: 'dust', x: k.x + 0.1 * turn, y: y - 0.4, vx: 0, vy: -1.6, size: 0.22, life: 0.8, color: '#d8a8b0' })

      // Nine cut its cable long ago. Head office has the old Bell on a new one, unless somebody chose to hold the door.
      const wired = lease.number > 1 && lease.after !== 'shut'
      const [tx, ty] = [body.position.x - 0.05 * turn - Math.sin(lid.rotation.z) * 0.35 * turn, -body.position.y - 0.58 - Math.sin(lid.rotation.z) * 0.15]
      const root = { x: (hall.left + hall.right) / 2, y: hall.top }
      const reach = wired && !asleep ? Math.hypot(tx - root.x, ty - root.y) * 1.03 + 0.1 : 0.6
      // Hung anew when it is put back at its door, or the cable would whip across the hall.
      if (Math.hypot(cable.x[0]! - tx, cable.y[0]! - ty) > 3) for (let i = 0; i < 12; i++) pin(cable, i, tx, ty + i * 0.05)
      swing(cable, dt, reach, () => { pin(cable, 0, tx, ty); if (wired && !asleep) pin(cable, -1, root.x, root.y) }, { floor: k.y - 0.03 })
      walk(cable, wired ? 0.26 : 0.13, (cx, cy, way) => under.put(cx, cy, wired ? 0.3 : 0.17, wired ? 0.2 : 0.15, { cell: BIT.cable, turn: way }))

      if (k.charge) {
        const { x, y: cy, t } = k.charge
        const on = (t * (t < 1 ? 9 : 3.5)) % 1 < 0.5
        over.put(x, cy - 0.1, 0.72, 0.72, { cell: on ? BIT.lit : BIT.charge, glow: on ? 4 : 1 })
        if (on) glow(x, cy, 3, '#ffe8dc', t < 1 ? 1.4 : 0.8)
      }

      if (manned) under.put(k.x + 0.12 * turn, y - 0.33 + Math.sin(clock * 1.6) * 0.012, -1.05 * turn, 1.05, { cell: BIT.ride, turn: truce ? Math.sin(clock * 2.2) * 0.04 : 0 })
      if (ending && stage !== 'wheel' && !ashore) {
        // By the wheel: watching, or with both shoulders to it.
        const works = ending !== 'open'
        over.put(WHEEL.x + (works ? 1.5 : 2.9), WHEEL.floor - 0.57, 1.2, 1.2, { cell: works ? BIT.push + (Math.floor(clock * 2) % 2) : BIT.stand })
      }
    },
  }
})
