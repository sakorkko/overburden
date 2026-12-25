import { damp } from '../../loop.ts'
import { LUMP_R, PEBBLE_R, type Hinge } from '../../sim/keepers/hinge.ts'
import { INK, ball, disc, mixInk, slide, type Pen, type Spot } from '../paint.ts'
import type { KeeperSlot } from '../slots.ts'
import { createEye } from './eye.ts'
import { createPuppet, createSpring, curve, groove, joint, shape, type Joint, type Part } from './puppet.ts'

const SHELL = '#e6d6bc'
const PALE = '#fbf4e4'
const SHADE = '#76626e'
const GUM = '#4a2c40'
const FLESH = '#ff6f94'
const CORAL = '#c8764a'
const HORN = '#c0aec2'
const WEED = '#3f8a6a'

/** The fluted edge of the right half, from the seam outwards, with the middle of the floor at (0, 0). */
const EDGE: Spot[] = [[0, -1.34], [0.14, -1.66], [0.36, -1.44], [0.58, -1.74], [0.8, -1.4], [1.04, -1.56], [1.2, -1.18], [1.48, -1.22], [1.54, -0.82], [1.84, -0.74], [1.76, -0.36], [2, -0.16]]
/** Where all its ribs and rings start from. */
const ROOT: Spot = [0.12, 0.5]
const ring = (k: number) => EDGE.map(([x, y]): Spot => [ROOT[0] + (x - ROOT[0]) * k, ROOT[1] + (y - ROOT[1]) * k])
/** Where a half turns: its outer foot. */
const PIVOT = 1.85
/** How far out of the mouth the pebbles lie ready. */
const READY = 1.25

function barnacle(g: Pen, x: number, y: number, r: number) {
  shape(g, slide(g, x - r, y - r, x + r, y + r, '#f0d8b8', CORAL, '#6a3c38'), 0.022, [x - r, y + r * 0.7], [x - r * 0.75, y - r * 0.6], [x, y - r], [x + r * 0.75, y - r * 0.6], [x + r, y + r * 0.7])
  disc(g, INK, x, y - r * 0.45, r * 0.42, r * 0.28)
  for (const s of [-0.5, 0, 0.5]) curve(g, '#6a3c38', 0.016, [x + s * r * 0.7, y - r * 0.1], [x + s * r * 1.3, y + r * 0.55])
}

/** Half of the shell: ribbed from its root and ringed like a tree, one ring a year. `worn` 0 to 2 is how much of the edge is gone. */
const half = (worn: number): Part => ({
  at: [0.8, 0.8], zoom: 1,
  draw(g) {
    g.translate(-PIVOT, 0)
    const edge = EDGE.map(([x, y], i): Spot => (worn > 0 && i === 5) || (worn > 1 && (i === 1 || i === 3 || i === 7)) ? [x - 0.06, y + 0.34] : [x, y])
    shape(g, SHELL, 0.055, [-0.04, 0.12], ...edge, [2.02, 0.12])
    g.save()
    g.clip()
    const tones = [PALE, '#d8c0a2', SHELL, '#c4a68c', '#e0ccb0', '#b0928a', '#cdb49c', '#957a7c']
    tones.forEach((tone, i) => {
      const k = 1 - i * 0.105
      shape(g, tone, 0, [-0.2, 0.6], ...ring(k), [2.3 * k, 0.6])
      if (i) { curve(g, mixInk(SHADE, INK, 0.35), 0.032, ...ring(k)); curve(g, PALE, 0.016, ...ring(k - 0.02)) }
    })
    for (const i of [2, 4, 6, 8, 10]) { const [x, y] = EDGE[i]!; groove(g, mixInk(SHADE, INK, 0.5), PALE, 0.045, ROOT, [(x + ROOT[0]) / 2 + 0.05, (y + ROOT[1]) / 2], [x, y - 0.1]) }
    const dusk = g.createLinearGradient(0.4, -1.3, 1.2, 0.4)
    dusk.addColorStop(0.3, '#4a344800'); dusk.addColorStop(1, '#4a3448c0')
    g.fillStyle = dusk
    g.fillRect(-0.2, -2, 2.6, 2.6)
    if (worn) {
      curve(g, INK, 0.07, [1.0, -1.4], [0.86, -1.08], [1.06, -0.84], [0.84, -0.56], [0.92, -0.3])
      curve(g, INK, 0.045, [1.04, -0.86], [1.26, -0.7], [1.36, -0.48])
    }
    if (worn > 1) {
      curve(g, INK, 0.085, [0.5, -1.6], [0.42, -1.2], [0.58, -0.96], [0.36, -0.7], [0.42, -0.4])
      curve(g, INK, 0.05, [1.6, -1], [1.42, -0.7], [1.5, -0.4])
      curve(g, INK, 0.045, [0.56, -0.96], [0.74, -0.8], [0.78, -0.6])
    }
    // What has settled on it.
    for (const [x, y, r] of [[1.5, -0.2, 0.3], [0.95, 0.04, 0.26], [1.85, -0.02, 0.2], [1.2, -0.08, 0.16]] as const) disc(g, `${WEED}b0`, x, y, r, r * 0.6)
    g.restore()
    for (const [x, y, r] of [[1.62, -0.4, 0.13], [1.42, -0.24, 0.17], [1.7, -0.14, 0.15], [1.18, -0.06, 0.13], [1.5, 0.02, 0.12], [0.98, 0.02, 0.1], [0.72, -1.24, 0.09], [0.86, -1.12, 0.07]] as const) if (!(worn > 1 && y < -1)) barnacle(g, x, y, r)
  },
})

const PARTS = {
  /** The far edge of the shell, behind the mouth. */
  back: { at: [0, 0.75], zoom: 0.62, draw(g) {
    const rim = [...EDGE.slice(1).reverse().map(([x, y]): Spot => [-x * 0.92, y * 0.98]), ...EDGE.slice(1).map(([x, y]): Spot => [x * 0.92, y * 0.98])]
    shape(g, slide(g, 0, -1.7, 0, 0, '#b89c98', '#7a6070', '#33202e'), 0.07, [-1.8, 0.1], ...rim, [1.8, 0.1])
    for (const [x, y] of rim) if (Math.abs(x) < 1.7) groove(g, INK, '#a88c90', 0.05, [x * 0.4, 0], [x * 0.8, y * 0.6], [x * 0.95, y * 0.88])
  } },
  /** What is between the halves: gum in folds, and the throat on top of it. */
  gullet: { at: [0, 0.75], zoom: 0.95, draw(g) {
    shape(g, slide(g, 0, -1.5, 0, 0, '#8a5a78', GUM, '#1a0e1c'), 0.045, [-1.12, 0.1], [-1.2, -0.6], [-1.05, -1.35], [-0.5, -1.62], [0.5, -1.62], [1.05, -1.35], [1.2, -0.6], [1.12, 0.1])
    for (const y of [-0.98, -0.78, -0.56, -0.34, -0.12]) groove(g, '#1a0e1c', '#8a5a78', 0.045, [-1, y - 0.12], [0, y + 0.16], [1, y - 0.12])
    disc(g, INK, 0, -1.3, 0.86, 0.27)
    disc(g, slide(g, 0, -1.55, 0, -1.05, '#0a050c', '#2a1428'), 0, -1.28, 0.78, 0.21)
    for (const k of [0.7, 0.42]) { g.strokeStyle = '#5a3450'; g.lineWidth = 0.03; g.beginPath(); g.ellipse(0, -1.27, 0.78 * k, 0.21 * k, 0, 0, 6.3); g.stroke() }
  } },
  /** The soft frill that wells up when it chokes, and the pearl in it. Both stand on the throat. */
  mantle: { at: [0, 0.5], zoom: 0.92, draw(g) {
    const frill = Array.from({ length: 23 }, (_, i): Spot => { const a = Math.PI + (i / 22) * Math.PI; const r = i % 2 ? 1.24 : 1.02; return [Math.cos(a) * r, Math.sin(a) * r * 0.62] })
    shape(g, slide(g, 0, -0.8, 0, 0.3, '#ffd4dc', FLESH, '#c83a68', '#7a1c48'), 0.045, [-1.12, 0.16], ...frill, [1.12, 0.16], [0.6, 0.34], [0, 0.3], [-0.6, 0.34])
    for (const x of [-0.92, -0.68, -0.42, -0.14, 0.14, 0.42, 0.68, 0.92]) groove(g, '#c83a68', '#ffe4e4', 0.045, [x * 0.5, 0.22], [x * 0.85, -0.1], [x * 0.98, -0.52 * Math.sqrt(1 - x * x * 0.85)])
  }, shine(g) { g.fillStyle = slide(g, 0, -0.9, 0, 0.35, '#ffffff', '#ffffffc0', '#ffffff50'); g.fillRect(-1.4, -1, 2.8, 1.5) } },
  pearl: { zoom: 1.7, draw(g) {
    disc(g, INK, 0, 0, 0.5)
    disc(g, ball(g, 0, 0, 0.47, '#ffffff', '#ff8aa8'), 0, 0, 0.465)
    for (const r of [0.34, 0.2]) { g.strokeStyle = '#ffb0c0'; g.lineWidth = 0.03; g.beginPath(); g.arc(0.03, 0.05, r, 0.3, 2.4); g.stroke() }
    disc(g, '#ffffff', -0.16, -0.19, 0.09)
  }, shine: g => disc(g, '#ffffff', 0, 0, 0.47) },
  /** Half of the bone lip, a row of blunt teeth that bars the throat. */
  lip: { at: [-0.5, 0.1], zoom: 1.6, draw(g) {
    shape(g, slide(g, 0, -0.3, 0, 0.3, PALE, SHELL, SHADE), 0.035, [-0.06, 0.16], [-0.04, -0.12], [0.3, -0.22], [0.75, -0.16], [1.06, 0.1], [0.98, 0.36], [0.5, 0.24])
    for (const [i, x] of [0.06, 0.28, 0.5, 0.72, 0.9].entries()) {
      const y = [-0.06, -0.1, -0.09, -0.03, 0.1][i]!
      shape(g, slide(g, 0, y - 0.22, 0, y + 0.2, '#ffffff', PALE, '#b8a090'), 0.026, [x - 0.12, y + 0.14], [x - 0.12, y - 0.18], [x + 0.1, y - 0.2], [x + 0.13, y + 0.14])
      curve(g, SHADE, 0.018, [x, y - 0.06], [x + 0.01, y + 0.1])
    }
  } },
  whole: half(0), chipped: half(1), broken: half(2),
  /** The setting of its eye: tidewright work, half grown over. */
  boss: { zoom: 1.9, draw(g) {
    // A wreath of overlapping scales, each cut with a wave.
    for (let i = 0; i < 11; i++) {
      g.save()
      g.rotate(i * 0.5712 + 0.3)
      shape(g, slide(g, 0.3, -0.2, 0.55, 0.2, '#d0f4dc', '#5aa898', '#1f5c63'), 0.026, [0.28, -0.17], [0.5, -0.2], [0.66, -0.02], [0.52, 0.2], [0.28, 0.15])
      curve(g, '#123840', 0.024, [0.38, -0.08], [0.52, -0.04], [0.48, 0.08])
      g.restore()
    }
    disc(g, INK, 0, 0, 0.35)
    barnacle(g, -0.42, 0.34, 0.13)
    barnacle(g, -0.24, 0.45, 0.1)
    barnacle(g, 0.44, -0.3, 0.09)
  } },
  frond: { at: [0, 0.95], zoom: 1.7, draw(g) {
    shape(g, slide(g, 0, -1.1, 0, 0, '#a8e0a0', WEED, '#1c4a44'), 0.025, [-0.05, 0.06], [-0.11, -0.3], [0.02, -0.55], [-0.1, -0.8], [0.03, -1.14], [0.12, -0.8], [0.2, -0.55], [0.08, -0.3], [0.07, 0.06])
    curve(g, '#1c4a44', 0.02, [0, 0], [0.02, -0.3], [0.09, -0.55], [0.01, -0.8], [0.03, -1])
  } },
  /** A lump of the roof's coral: knobs grown over each other, pitted. */
  lump: { zoom: 1.75, draw(g) {
    const knobs = [[-0.3, -0.24, 0.2], [0.06, -0.36, 0.17], [0.34, -0.2, 0.22], [-0.42, 0.08, 0.16], [0.43, 0.12, 0.15], [-0.26, 0.34, 0.2], [0.22, 0.36, 0.23], [-0.02, 0.45, 0.13], [-0.1, -0.06, 0.27], [0.18, 0.06, 0.2], [-0.12, 0.22, 0.14]] as const
    for (const [x, y, r] of knobs) disc(g, INK, x, y, r + 0.035)
    for (const [x, y, r] of knobs) { disc(g, '#54465e', x + 0.012, y + 0.018, r + 0.012); disc(g, ball(g, x, y, r, '#f8f0f2', mixInk(HORN, '#54465e', 0.45)), x, y, r) }
    for (const [x, y, r] of [[-0.14, -0.1, 0.05], [0.2, 0.03, 0.04], [0.36, -0.24, 0.045], [-0.29, 0.34, 0.04], [0.2, 0.4, 0.05], [-0.33, -0.28, 0.035], [0, -0.01, 0.03]] as const) disc(g, '#6a5876', x, y, r * 0.8, r * 0.5)
  } },
  /** Its stem, hanging down from the rock, then with a crack through it, then what is left of it. */
  stem: { at: [0, -0.2], zoom: 2.4, draw(g) { shape(g, slide(g, -0.15, 0, 0.15, 0, '#f4ecf0', HORN, '#54465e'), 0.028, [-0.3, -0.08], [-0.14, 0.12], [-0.1, 0.5], [0.12, 0.5], [0.13, 0.12], [0.3, -0.08]); for (const y of [0.1, 0.24, 0.38]) curve(g, '#54465e', 0.025, [-0.1, y], [0, y + 0.05], [0.1, y]) } },
  cracked: { at: [0, -0.2], zoom: 2.4, draw(g) { shape(g, slide(g, -0.15, 0, 0.15, 0, '#f4ecf0', HORN, '#54465e'), 0.028, [-0.3, -0.08], [-0.14, 0.12], [-0.1, 0.5], [0.12, 0.5], [0.13, 0.12], [0.3, -0.08]); shape(g, INK, 0, [-0.2, 0.2], [-0.04, 0.17], [0.04, 0.27], [0.2, 0.22], [0.2, 0.31], [0.02, 0.36], [-0.06, 0.27], [-0.2, 0.29]) } },
  stub: { at: [0, -0.2], zoom: 2.4, draw(g) { shape(g, slide(g, -0.15, 0, 0.15, 0, '#f4ecf0', HORN, '#54465e'), 0.028, [-0.3, -0.08], [-0.14, 0.12], [-0.12, 0.26], [-0.02, 0.18], [0.04, 0.3], [0.13, 0.12], [0.3, -0.08]) } },
  pebble: { zoom: 5, draw(g) { shape(g, slide(g, -0.18, -0.2, 0.18, 0.2, '#ffffff', SHELL, SHADE), 0.028, [-0.22, 0.02], [-0.12, -0.22], [0.14, -0.2], [0.24, 0.04], [0.1, 0.22], [-0.16, 0.18]); curve(g, SHADE, 0.02, [-0.06, -0.02], [0.02, 0.06], [0.1, 0.02]) } },
  /** A streak of air on its way in. */
  wisp: { draw(g) { shape(g, slide(g, -1, 0, 1, 0, '#e8f8ec00', '#e8f8ecb0', '#e8f8ec00'), 0, [-1, 0.16], [-0.3, -0.04], [0.3, -0.06], [1, 0.1], [0.3, 0.02], [-0.3, 0.04]) }, shine(g) { g.fillStyle = '#ffffff'; g.fillRect(-1.2, -1, 2.4, 2) } },
} satisfies Record<string, Part>

const FRONDS = [[-2.12, 0.55], [-1.86, 0.85], [-1.5, 0.5], [1.4, 0.55], [1.78, 0.9], [2.08, 0.6]] as const

/** A giant clam grown into the floor. It gapes by lifting its two halves; the lip bars the throat until it chokes. */
export const hinge: KeeperSlot<Hinge> = kit => {
  const { glow, emit, dust, chips } = kit
  const puppet = createPuppet(kit, PARTS, { cell: 2.6, px: 82, max: 80, layer: 5.2 })
  const look = createEye(kit, 0.6, 5.4, '#cdb898')
  const jolt = createSpring(320, 11)
  let [lid, pull, calm, aimed] = [1, 0, 0, 0]
  const stone = (x: number, y: number, turn: number) => puppet.put('pebble', { x, y, turn, flip: 1 }, { wide: PEBBLE_R / 0.2, tall: PEBBLE_R / 0.2 })

  return {
    draw(k, { clock, dt, chance, lease }) {
      const { mode } = k
      const flash = k.flash > 0 ? 0.28 : 0
      const mouth = k.y - k.h
      const room = lease.chambers.find(c => c.keeper === k)!
      const [aim, gape, inhale, choke] = (['aim', 'gape', 'inhale', 'choke'] as const).map(m => k.awake && mode === m) as [boolean, boolean, boolean, boolean]
      calm = k.beaten ? calm + dt : 0
      lid = damp(lid, !k.awake ? 1 : aim ? 0.3 : choke ? 0 : gape ? 0.12 : 0.22, k.awake ? 14 : 2, dt)
      pull = damp(pull, inhale ? 1 : 0, 6, dt)
      aimed = aim ? aimed + dt : 0
      // A sigh when it lets go, then it sleeps a little ajar.
      const sigh = k.beaten ? Math.max(0, 1 - calm / 2.5) * 0.7 + 0.1 : 0
      const breath = k.awake ? Math.sin(clock * 2.6) * 0.012 : Math.sin(clock * 1.2) * 0.035
      const shiver = gape || inhale ? Math.sin(clock * 52) * 0.012 * (gape ? 1.6 : 1) : 0
      const gag = choke ? Math.sin(clock * 15) * 0.03 : 0
      const open = Math.max(k.gape, sigh) + breath + gag
      const squash = jolt.step(dt)
      const tall = 1 + squash * 0.1 + breath * 0.5

      // Air on its way in, bent round towards the mouth.
      if (pull > 0.05) for (let i = 0; i < 24; i++) {
        const t = (clock * 1.15 + i * 0.618) % 1
        const far = 0.5 + (1 - t) ** 1.6 * 6
        const a = -Math.PI * ((i * i * 0.37 + i * 0.713) % 1) + (i % 2 ? 1 : -1) * t * 0.5
        const at = { x: k.x + Math.cos(a) * far, y: mouth + Math.sin(a) * far * 0.8, turn: 0, flip: 1 }
        puppet.put('wisp', { ...at, turn: Math.atan2(mouth - at.y, k.x - at.x) + (i % 2 ? 0.2 : -0.2) }, { fade: Math.sin(t * Math.PI) * 0.85 * pull, wide: 0.6 + t * 0.8, tall: (i % 2 ? 1 : -1) * 0.85, glow: 0.8 })
      }

      const root: Joint = { x: k.x + shiver * 2, y: k.y, turn: 0, flip: 1 }
      puppet.put('back', joint(root, 0, -open * 0.28), { flash, tall })
      puppet.put('gullet', root, { flash, tall: tall * (0.93 + open * 0.07) })
      const worn = k.beaten ? 0.8 : 1 - k.hp / k.max
      for (const flip of [-1, 1]) {
        const side = { ...root, flip }
        // The lip closes in front of the pearl, stands round the throat, and falls away when it chokes.
        puppet.put('lip', joint(side, 0.02 + k.gape * 0.2 * (1 - k.open) + k.open * 0.52, -1.26 + k.open * 0.2, k.open * 0.45 + shiver * 3), { flash, tall })
        const stage = worn + (flip > 0 ? 0.12 : 0)
        puppet.put(stage > 0.72 ? 'broken' : stage > 0.36 ? 'chipped' : 'whole', joint(side, PIVOT + open * 0.16, 0, open * 0.31), { flash, tall })
      }
      // The whole top is soft while it chokes: the frill wells up over both halves.
      if (k.open > 0.03) {
        const swell = k.open * (1 + Math.sin(clock * 9) * 0.04)
        const soft = 0.5 + Math.sin(clock * 9) * 0.15
        puppet.put('mantle', joint(root, 0, -1.32), { flash, wide: 0.6 + swell * 0.72, tall: swell * tall * 0.95, glow: soft })
        puppet.put('pearl', joint(root, 0, -1.2 - swell * 0.5), { flash, wide: 0.4 + swell * 0.4, tall: 0.4 + swell * 0.4, glow: soft })
        glow(k.x, mouth - 0.3, 2.6, FLESH, k.open * soft)
      }
      // What it chokes on sticks in the corner of its mouth.
      if (choke && k.lumps.some(l => l.mode === 'gone')) puppet.put('lump', joint(root, 0.78, -1.66 + gag, 0.5 + gag * 3), { wide: 0.5, tall: 0.5 })
      for (const [i, [x, size]] of FRONDS.entries()) puppet.put('frond', joint(root, x, 0.04, Math.sin(clock * 1.4 + i * 1.7) * 0.12 - Math.sign(x) * pull * (0.75 + Math.sin(clock * 21 + i) * 0.08) + squash * 0.3), { wide: size, tall: size * (1 + pull * 0.2) })
      const brow = joint(root, 0, -0.56 + squash * 0.05 + (inhale ? 0.06 : 0))
      puppet.put('boss', brow, { flash })
      look(brow.x, brow.y, k.lookX, k.lookY, aim || gape || inhale, k.awake ? 1 : 0.3, { shut: lid })

      // The pearl shines through the seam, more so before it opens.
      const leak = k.awake ? 0.22 + (gape ? 0.5 : 0) + k.gape * 0.3 : 0.12 + breath * 2
      if (k.open < 0.5) glow(k.x, mouth + 0.15, 2 + k.gape, '#ffd0d0', leak)

      // The fan lies ready on the lip, each pebble the way it will fly.
      if (aim) for (let i = -2; i <= 2; i++) {
        const a = Math.atan2(k.lookY - mouth, k.lookX - k.x) + i * 0.36
        const out = 0.2 + (READY - 0.2) * Math.min(1, aimed * 3.2)
        stone(k.x + Math.cos(a) * out, mouth + Math.sin(a) * out + Math.sin(clock * 50 + i) * 0.015, 0)
      }
      for (const p of k.pebbles) {
        // Those that lay ready wait there until the real ones have come that far.
        const wait = Math.max(0, READY / Math.hypot(p.vx, p.vy) - p.age)
        stone(p.x + p.vx * wait, p.y + p.vy * wait, p.age * 9 * Math.sign(p.vx))
        if (chance(16)) emit({ kind: 'dust', x: p.x, y: p.y, vx: p.vx * 0.1, vy: p.vy * 0.1, size: 0.14, life: 0.35, color: '#f0e4d0' })
      }

      for (const l of k.lumps) {
        const roof: Joint = { x: l.homeX, y: room.top, turn: 0, flip: l.homeX < k.x ? -1 : 1 }
        const lean = pull * 0.12 * Math.sign(k.x - l.homeX) + Math.sin(clock * 1.1 + l.homeX) * 0.02
        if (l.mode === 'hang' || l.mode === 'loose') {
          const loose = l.mode === 'loose'
          const size = 0.25 + l.grown * 0.75
          puppet.put(loose ? 'cracked' : 'stem', roof, { tall: Math.max(0.1, (l.y - room.top) / 0.75), wide: size })
          puppet.put('lump', { x: l.x + lean * 0.5 + (loose ? Math.sin(clock * 70) * 0.045 : 0), y: l.y + (loose ? 0.06 : 0), turn: loose ? Math.sin(clock * 38) * 0.1 : lean, flip: roof.flip }, { wide: size, tall: size })
          if (loose && chance(40)) emit({ kind: 'chip', x: l.x, y: room.top + 0.3, vx: Math.random() * 3 - 1.5, vy: 0, size: 0.08, life: 0.7, gravity: 18, color: HORN })
        } else {
          puppet.put('stub', roof)
          if (l.mode === 'fall') puppet.put('lump', { x: l.x, y: l.y, turn: (l.x - l.homeX) * 0.9 + l.vy * 0.03, flip: roof.flip }, { wide: 2 * LUMP_R, tall: 2 * LUMP_R })
        }
      }

      if (inhale) {
        if (chance(80)) {
          const a = -Math.random() * Math.PI
          const far = 3 + Math.random() * 3
          const [x, y] = [k.x + Math.cos(a) * far, mouth + Math.sin(a) * far * 0.8]
          emit({ kind: 'dust', x, y, vx: (k.x - x) * 1.7, vy: (mouth - y) * 1.7, size: 0.2, life: 0.6, color: '#f0e4d0' })
        }
        if (chance(26)) {
          const side = Math.random() < 0.5 ? -1 : 1
          emit({ kind: 'chip', x: k.x + side * (3 + Math.random() * 3), y: k.y - 0.2, vx: -side * 9, vy: -5.5, size: 0.09, life: 0.6, gravity: 9, color: Math.random() < 0.5 ? CORAL : SHELL })
        }
      }
      if (gape && chance(24)) emit({ kind: 'dust', x: k.x + (Math.random() - 0.5) * 3, y: mouth + 0.3, vx: 0, vy: 0.6, size: 0.16, life: 0.8, color: '#e0d0bc' })
      // Breathes out through the crack it sleeps with.
      if (!k.awake && Math.cos(clock * 1.2) < -0.5 && chance(5)) emit({ kind: 'dust', x: k.x + (Math.random() - 0.5) * 0.5, y: mouth, vx: Math.random() - 0.5, vy: -0.5, size: 0.16, life: 1.2, color: '#f0dcd0' })
    },
    react(e) {
      if (e.cue === 'attack') { jolt.hit(-26); dust(e.x, e.y, 8, 3, '#f0e4d0') }
      if (e.cue === 'slam' || e.cue === 'clash' || e.cue === 'hit') jolt.hit(e.cue === 'slam' ? -22 : -10)
      if (e.cue === 'trick') { chips(e.x, e.y - 0.4, HORN, 8, 3); dust(e.x, e.y - 0.5, 4, 1.5, '#e0d4e0') }
      if (e.cue === 'spit' || e.cue === 'letgo') { jolt.hit(-30); chips(e.x, e.y - 0.4, HORN, 12, 8); for (let i = 0; i < 14; i++) emit({ kind: 'dust', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 5, vy: -3 - Math.random() * 5, size: 0.35, life: 0.9, color: '#f0e4d0' }) }
    },
  }
}
