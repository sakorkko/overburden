import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Scene } from 'three/webgpu'
import { attribute, clamp, float, floor, max, mix, normalize, positionGeometry, sin, smoothstep, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { ORES, WORLD_H, WORLD_W, type OreId } from '../sim/content.ts'
import { shellAt } from '../sim/creatures/index.ts'
import type { Lease } from '../sim/lease.ts'
import { T, at, rng } from '../sim/world.ts'
import type { Field } from './field.ts'
import { ambient, beam, bite, clock, here, lightAt, lit, survey, wash, type Light } from './light.ts'
import { BRASS, INK, ball, box, disc, hex, line, mixInk, outline, poly, sculpt, slide, type Pen, type Relief } from './paint.ts'

/** The atlas: 8 cells across, one kind per cell. A cell shows SPAN tiles, so a find can spill over its own tile. */
const COLUMNS = 8
const ROWS = 3
export const SPAN = 1.3
const CELL_PX = 192

/** A cut stone: each side its own flat facet, meeting off centre. */
function gem(g: Pen, color: string, points: readonly (readonly [number, number])[], cx: number, cy: number) {
  const tones = [mixInk(color, '#ffffff', 0.55), mixInk(color, '#ffffff', 0.2), color, mixInk(color, INK, 0.35), mixInk(color, INK, 0.55), mixInk(color, INK, 0.2)]
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!
    const a = Math.atan2((p[1] + q[1]) / 2 - cy, (p[0] + q[0]) / 2 - cx)
    // Facets towards the upper left catch the light.
    const turn = Math.abs(((a + 2.2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / Math.PI
    poly(g, tones[Math.min(5, Math.floor(turn * 5.2))]!, p, q, [cx, cy])
  })
  for (const p of points) line(g, mixInk(color, '#ffffff', 0.5), 0.012, p, [cx, cy])
  g.globalAlpha = 0.9
  line(g, mixInk(color, '#ffffff', 0.35), 0.016, ...points, points[0]!)
  g.globalAlpha = 1
}

const ORE_ART: Record<OreId, (g: Pen, c: string) => void> = {
  // A ribbed silver fan with a small one behind it.
  tinshell: (g, c) => {
    const fan = (x: number, y: number, r: number, turn: number) => {
      g.save(); g.translate(x, y); g.rotate(turn)
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.36
        const tip = r * (1 - Math.abs(i) * 0.035)
        g.fillStyle = slide(g, 0, 0, Math.sin(a) * r, -Math.cos(a) * r, mixInk(c, '#4a4458', 0.6), c, '#ffffff')
        g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.sin(a - 0.17) * tip, -Math.cos(a - 0.17) * tip); g.arc(Math.sin(a) * tip, -Math.cos(a) * tip, r * 0.17, a + Math.PI, a + Math.PI * 2); g.closePath(); g.fill()
        line(g, '#3a3446', 0.02, [0, 0], [Math.sin(a + 0.18) * tip * 1.02, -Math.cos(a + 0.18) * tip * 1.02])
      }
      disc(g, ball(g, 0, 0, r * 0.18, '#ffffff', c), 0, 0, r * 0.17)
      g.restore()
    }
    fan(0.72, 0.62, 0.25, 0.5)
    fan(0.45, 0.8, 0.5, -0.12)
  },
  // Copper-green cubes, grown into each other.
  verdigris: (g, c) => {
    for (const [x, y, s] of [[0.62, 0.3, 0.2], [0.22, 0.42, 0.24], [0.6, 0.62, 0.25], [0.38, 0.52, 0.3]] as const) {
      box(g, INK, x - s / 2 - 0.02, y - s / 2 - 0.02, s + 0.1, s + 0.1, 0.02)
      poly(g, mixInk(c, '#ffffff', 0.5), [x - s / 2, y - s / 2], [x + s / 2, y - s / 2], [x + s / 2 + 0.06, y - s / 2 - 0.06], [x - s / 2 + 0.06, y - s / 2 - 0.06])
      poly(g, mixInk(c, INK, 0.45), [x + s / 2, y - s / 2], [x + s / 2 + 0.06, y - s / 2 - 0.06], [x + s / 2 + 0.06, y + s / 2 - 0.06], [x + s / 2, y + s / 2])
      box(g, slide(g, x - s / 2, y - s / 2, x + s / 2, y + s / 2, mixInk(c, '#e8ffd8', 0.35), c, mixInk(c, '#0b4a4a', 0.4)), x - s / 2, y - s / 2, s, s)
      box(g, mixInk(c, '#0b4a4a', 0.5), x - s * 0.28, y - s * 0.28, s * 0.56, s * 0.56)
      box(g, slide(g, x - s / 4, y - s / 4, x + s / 4, y + s / 4, mixInk(c, INK, 0.2), mixInk(c, '#ffffff', 0.3)), x - s * 0.2, y - s * 0.2, s * 0.4, s * 0.4)
    }
  },
  // Drops of resin with the light still inside them.
  amberwrack: (g, c) => {
    for (const [x, y, r] of [[0.7, 0.36, 0.13], [0.34, 0.6, 0.21], [0.66, 0.72, 0.15]] as const) {
      const drop = (k: number) => { g.beginPath(); g.moveTo(x, y - r * 2.1 * k); g.bezierCurveTo(x + r * 0.3 * k, y - r * k, x + r * k, y - r * 0.4 * k, x + r * k, y + r * 0.1); g.arc(x, y + r * 0.1, r * k, 0, Math.PI); g.bezierCurveTo(x - r * k, y - r * 0.4 * k, x - r * 0.3 * k, y - r * k, x, y - r * 2.1 * k); g.fill() }
      g.fillStyle = INK; drop(1.14)
      const fade = g.createRadialGradient(x + r * 0.2, y + r * 0.45, r * 0.05, x, y, r * 1.7)
      fade.addColorStop(0, '#fff3b8'); fade.addColorStop(0.35, c); fade.addColorStop(1, mixInk(c, '#7a1c08', 0.75))
      g.fillStyle = fade; drop(1)
      disc(g, '#ffffffd0', x - r * 0.4, y - r * 0.35, r * 0.14, r * 0.26)
    }
  },
  // Pearls in a half shell of their own.
  pearlstone: (g, c) => {
    for (const [x, y, r] of [[0.7, 0.34, 0.12], [0.36, 0.36, 0.15], [0.66, 0.64, 0.19], [0.36, 0.68, 0.17]] as const) {
      disc(g, INK, x, y, r + 0.025)
      const fade = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r)
      fade.addColorStop(0, '#ffffff'); fade.addColorStop(0.45, c); fade.addColorStop(0.78, mixInk(c, '#a08ad8', 0.55)); fade.addColorStop(1, mixInk(c, '#ffd0b0', 0.5))
      disc(g, fade, x, y, r)
      disc(g, '#ffffff', x - r * 0.38, y - r * 0.42, r * 0.2)
    }
  },
  // A bolt frozen in glass: burning white at the heart, blue only where it thins out.
  stormglass: (g, c) => {
    const shard = [[0.68, 0.05], [0.22, 0.56], [0.44, 0.56], [0.31, 0.99], [0.83, 0.4], [0.58, 0.41]] as const
    line(g, INK, 0.1, ...shard, shard[0])
    poly(g, slide(g, 0.2, 0.1, 0.8, 0.9, mixInk(c, '#ffffff', 0.25), c, mixInk(c, '#1a2a9a', 0.45)), ...shard)
    poly(g, '#f6fcff', [0.62, 0.17], [0.32, 0.51], [0.53, 0.5], [0.42, 0.78], [0.71, 0.45], [0.5, 0.46])
    for (const [x, y, r] of [[0.2, 0.24, 0.1], [0.84, 0.74, 0.12]] as const) {
      poly(g, INK, [x, y - r * 1.7], [x + r * 1.15, y], [x, y + r * 1.7], [x - r * 1.15, y])
      poly(g, c, [x, y - r * 1.4], [x + r * 0.85, y], [x, y + r * 1.4], [x - r * 0.85, y])
      poly(g, '#f6fcff', [x, y - r * 0.8], [x + r * 0.45, y], [x, y + r * 0.8], [x - r * 0.45, y])
    }
  },
  // A dark ring with nothing in the middle of it.
  abyssite: (g, c) => {
    const six = (r: number, turn = 0) => Array.from({ length: 6 }, (_, i) => [0.5 + r * Math.cos(i * 1.0472 + turn), 0.52 + r * Math.sin(i * 1.0472 + turn)] as const)
    poly(g, INK, ...six(0.47))
    gem(g, c, six(0.43), 0.5, 0.52)
    poly(g, mixInk(c, '#ffffff', 0.45), ...six(0.26))
    poly(g, '#0b0318', ...six(0.225))
    for (let i = 0; i < 6; i++) disc(g, '#f0d8ff', 0.5 + 0.34 * Math.cos(i * 1.0472 + 0.52), 0.52 + 0.34 * Math.sin(i * 1.0472 + 0.52), 0.022)
  },
  // A four-pointed star of red salt, beating.
  heartsalt: (g, c) => {
    const star = (r: number, w: number, turn: number) => Array.from({ length: 8 }, (_, i) => { const k = i % 2 ? w : r; return [0.5 + k * Math.sin(i * 0.7854 + turn), 0.5 - k * Math.cos(i * 0.7854 + turn)] as const })
    gem(g, mixInk(c, '#5a0a30', 0.45), star(0.36, 0.15, 0.7854), 0.5, 0.5)
    line(g, INK, 0.05, ...star(0.5, 0.15, 0), star(0.5, 0.15, 0)[0]!)
    gem(g, c, star(0.5, 0.15, 0), 0.5, 0.5)
    disc(g, ball(g, 0.5, 0.5, 0.13, '#ffffff', '#ffb0a0'), 0.5, 0.5, 0.11)
  },
}
/** How strongly each find shines on its own, by its place in the price list: the dear ones light their surroundings. */
const oreGlow = (i: number) => Math.max(0, (i - 1.2) / (ORES.length - 1.2))

/** Cell of everything that is not ore; ore number `i` is in cell `i`. */
export const KINDS = { slab: 7, brine: 8, gas: 9, casket: 10, iron: 11, dust: 12, snap: 13, plate: 14, prop: 15, stone: 16, deck: 17 }
const CELL_OF: Partial<Record<number, number>> = {
  [T.SLAB]: KINDS.slab, [T.BRINE]: KINDS.brine, [T.GAS]: KINDS.gas, [T.CASKET]: KINDS.casket, [T.DUST]: KINDS.dust, [T.SNAP]: KINDS.snap,
  [T.PLATE]: KINDS.plate, [T.PROP]: KINDS.prop, [T.IRON]: KINDS.iron, [T.STONE]: KINDS.stone, [T.DECK]: KINDS.deck,
}

function tileArt(kind: keyof typeof KINDS, g: Pen) {
  if (kind === 'slab') {
    // One dense, polished block. Pale scars show where other drills gave up.
    const edge = [[0.0, 0.1], [0.12, -0.02], [0.86, 0.0], [1.01, 0.12], [1.0, 0.88], [0.9, 1.01], [0.14, 1.0], [-0.01, 0.9]] as const
    poly(g, '#0b0d12', ...edge.map(([x, y]) => [0.5 + (x - 0.5) * 1.05, 0.5 + (y - 0.5) * 1.05] as const))
    poly(g, slide(g, 0, 0, 1, 1, '#b4c2d0', '#7f8d9e', '#5a6674'), ...edge)
    poly(g, slide(g, 0.1, 0.1, 0.9, 0.9, '#3f4857', '#2a303c', '#1a1e28'), [0.07, 0.16], [0.17, 0.06], [0.83, 0.07], [0.93, 0.17], [0.93, 0.83], [0.83, 0.93], [0.17, 0.93], [0.07, 0.83])
    for (const [x, y, l] of [[0.24, 0.52, 0.3], [0.36, 0.66, 0.38], [0.58, 0.72, 0.2]] as const) {
      line(g, '#12141b', 0.05, [x, y], [x + l, y - l])
      line(g, '#b9c6d2', 0.022, [x + 0.01, y + 0.012], [x + l + 0.01, y - l + 0.012])
    }
  } else if (kind === 'brine') {
    // Acid eating its way out of the rock: a ragged black burn, a torn outline that never closes, and drips that have already got away.
    const rand = rng(8)
    const shore = Array.from({ length: 26 }, (_, i) => { const a = i * 0.2417; const r = 0.42 + (i % 2 ? 0.08 : -0.01) + rand() * 0.05; return [0.5 + r * Math.cos(a), 0.46 + r * Math.sin(a) * 0.9] as const })
    poly(g, '#021016', ...shore.map(([x, y]) => [0.5 + (x - 0.5) * 1.2, 0.46 + (y - 0.46) * 1.2] as const))
    const drips = [[0.2, 0.98, 0.05], [0.44, 1.1, 0.06], [0.71, 1.0, 0.045]] as const
    for (const [x, y, r] of drips) { poly(g, '#021016', [x - r * 1.9, 0.68], [x + r * 1.9, 0.68], [x + r * 1.5, y], [x - r * 1.5, y]); disc(g, '#021016', x, y, r * 1.6) }
    poly(g, slide(g, 0.5, 0.05, 0.5, 0.95, '#05303c', '#0a7484', '#23c6cc'), ...shore)
    for (const [x, y, r] of drips) { poly(g, '#23c6cc', [x - r, 0.72], [x + r, 0.72], [x + r * 0.55, y - r], [x - r * 0.55, y - r]); disc(g, '#7ff4ec', x, y, r) }
    for (let i = 0; i < 26; i += 5) line(g, '#e6fff4', 0.045, ...[0, 1, 2, 3].map(k => shore[(i + k) % 26]!))
    // It boils from below: a crust of dark scum on top, broken by rising streaks.
    for (const [x, y, l] of [[0.3, 0.42, 0.2], [0.43, 0.3, 0.36], [0.58, 0.44, 0.24], [0.7, 0.34, 0.2]] as const) line(g, '#062a34', 0.055, [x, y], [x + 0.03, y + l * 0.5], [x - 0.01, y + l])
    for (const [x, y] of [[0.37, 0.62], [0.52, 0.7], [0.65, 0.58]] as const) disc(g, '#d8fff2', x, y, 0.026)
  } else if (kind === 'gas') {
    // Blisters under a skin about to split.
    disc(g, '#1c1a08', 0.5, 0.5, 0.49, 0.47)
    for (let i = 0; i < 9; i++) { const a = i * 0.698; line(g, '#5a5a18', 0.05, [0.5 + Math.cos(a) * 0.3, 0.5 + Math.sin(a) * 0.3], [0.5 + Math.cos(a) * 0.46, 0.5 + Math.sin(a) * 0.45]) }
    for (const [x, y, r] of [[0.66, 0.34, 0.15], [0.33, 0.38, 0.17], [0.7, 0.64, 0.13], [0.45, 0.66, 0.22]] as const) {
      disc(g, '#26280a', x, y, r + 0.025)
      const fade = g.createRadialGradient(x, y + r * 0.3, r * 0.1, x, y, r)
      fade.addColorStop(0, '#6a7a12'); fade.addColorStop(0.6, '#b8cc2a'); fade.addColorStop(1, '#f2ff86')
      disc(g, fade, x, y, r)
      disc(g, '#ffffe0', x - r * 0.38, y - r * 0.4, r * 0.22, r * 0.16)
    }
  } else if (kind === 'casket') {
    // A sealed plate from the makers of the hulls: brass, with a lit line of writing.
    g.save(); g.translate(0.5, 0.52); g.rotate(-0.14)
    poly(g, INK, [-0.4, -0.22], [0, -0.52], [0.4, -0.22], [0.4, 0.47], [-0.4, 0.47])
    poly(g, slide(g, -0.35, -0.45, 0.35, 0.45, '#fff0b8', '#d6a24a', '#7c4f1e'), [-0.34, -0.19], [0, -0.44], [0.34, -0.19], [0.34, 0.41], [-0.34, 0.41])
    poly(g, '#3a2418', [-0.24, -0.12], [0, -0.3], [0.24, -0.12], [0.24, 0.31], [-0.24, 0.31])
    g.strokeStyle = '#fff6cf'; g.lineWidth = 0.045
    g.beginPath(); g.arc(0, 0.03, 0.13, 0.5, 5.2); g.stroke()
    line(g, '#fff6cf', 0.045, [0, -0.17], [0, 0.03], [0.1, 0.12])
    line(g, '#fff6cf', 0.035, [-0.15, 0.24], [0.15, 0.24])
    g.restore()
  } else if (kind === 'dust') {
    // A sack of loose grain with nothing round it, already running out below.
    const rand = rng(41)
    const heap = Array.from({ length: 22 }, (_, i) => { const a = i * 0.2856; const r = 0.47 + rand() * 0.08; return [0.5 + r * Math.cos(a), 0.48 + r * Math.sin(a) * 0.98] as const })
    outline(g, slide(g, 0, 0, 0, 1, '#f0c48e', '#d29a66', '#a86c48'), 0.02, ...heap)
    for (let i = 0; i < 90; i++) { const a = rand() * 6.28; const r = Math.sqrt(rand()) * 0.46; disc(g, ['#fbe0b4', '#8a5638', '#c08a5c'][i % 3]!, 0.5 + r * Math.cos(a), 0.48 + r * Math.sin(a), 0.014 + rand() * 0.03) }
    for (const x of [0.3, 0.52, 0.71]) { line(g, '#5a3424', 0.05, [x, 0.8], [x + 0.03, 0.98]); line(g, '#f2cc98', 0.03, [x + 0.03, 0.9], [x + 0.03, 1.14]); disc(g, '#f2cc98', x + 0.05, 1.12, 0.02) }
  } else if (kind === 'snap') {
    // A fossil as big as the tile. The creature in it is drawn over this, see creatures/snapshell.ts.
    disc(g, INK, 0.47, 0.5, 0.52)
    for (let i = 46; i >= 0; i--) {
      const a = i * 0.29
      const r = 0.055 + i * 0.0072
      disc(g, INK, 0.47 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.045 + i * 0.0026)
      disc(g, mixInk(i % 2 ? '#f0dcc2' : '#c9a78e', '#6e4a48', (1 - i / 46) * 0.4), 0.47 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.03 + i * 0.0026)
    }
  } else if (kind === 'plate') {
    // Scrap of hull, one corner bent, with somebody's scratches on it.
    g.save(); g.translate(0.5, 0.5); g.rotate(0.12)
    outline(g, slide(g, -0.4, -0.4, 0.4, 0.4, '#d6dedb', '#8b9a9c', '#4c5a62'), 0.035, [-0.45, -0.32], [0.3, -0.38], [0.46, -0.2], [0.43, 0.34], [-0.1, 0.37], [-0.2, 0.3], [-0.44, 0.33])
    poly(g, '#eef4f0', [0.3, -0.38], [0.46, -0.2], [0.27, -0.2])
    for (const [x, y] of [[-0.37, -0.24], [-0.36, 0.25], [0.35, 0.26]] as const) { disc(g, INK, x, y, 0.045); disc(g, '#b06a3a', x, y, 0.028) }
    for (const [y, w] of [[-0.14, 0.4], [-0.01, 0.52], [0.12, 0.34]] as const) for (let x = -0.26; x < -0.26 + w; x += 0.075) line(g, '#1c242a', 0.022, [x, y + 0.04], [x + 0.03 + Math.sin(x * 40 + y) * 0.02, y - 0.05])
    g.restore()
  } else if (kind === 'prop') {
    // A ledge along the top edge and two struts to the walls; the rest of the tile is open.
    for (const [x, to] of [[0.2, -0.02], [0.8, 1.02]] as const) { line(g, INK, 0.13, [x, 0.14], [to, 0.62]); line(g, '#8a5c34', 0.075, [x, 0.14], [to, 0.62]) }
    box(g, INK, -0.05, -0.02, 1.1, 0.24, 0.03)
    box(g, slide(g, 0, 0, 0, 0.2, '#e8b878', '#a06a3c', '#5c3a22'), -0.02, 0.01, 1.04, 0.17, 0.02)
    for (const y of [0.07, 0.12]) line(g, '#6a4226', 0.014, [0.02, y], [0.98, y + 0.01])
    for (const x of [0.12, 0.88]) disc(g, '#dfe8e0', x, 0.09, 0.03)
  } else if (kind === 'stone') {
    // Dressed by the makers of the hulls: dark, square, no rust, one inlaid line running on from block to block.
    box(g, '#05070b', -0.03, -0.03, 1.06, 1.06)
    box(g, slide(g, 0, 0, 1, 1, '#4a5466', '#2b3240', '#1a1e29'), 0.015, 0.015, 0.97, 0.97, 0.05)
    box(g, slide(g, 0, 0, 1, 1, '#272d3a', '#1f2430'), 0.1, 0.1, 0.8, 0.8, 0.03)
    line(g, '#5f8a92', 0.028, [0, 0.5], [0.34, 0.5], [0.42, 0.42], [0.58, 0.42], [0.66, 0.5], [1, 0.5])
  } else if (kind === 'deck') {
    box(g, '#07100f', -0.03, -0.03, 1.06, 1.06)
    box(g, slide(g, 0, 0, 0, 1, '#8ea09c', '#56696a', '#2c3c40'), 0.01, 0.01, 0.98, 0.98)
    for (let i = 0; i < 16; i++) { const [x, y] = [0.14 + (i % 4) * 0.24, 0.2 + Math.floor(i / 4) * 0.22]; const s = (i + Math.floor(i / 4)) % 2 ? 1 : -1; line(g, '#b4c4be', 0.035, [x - 0.05, y - 0.05 * s], [x + 0.05, y + 0.05 * s]) }
  } else {
    // Lid iron runs on into its neighbours; a loose slab never does.
    box(g, '#07100f', -0.2, -0.02, 1.4, 1.04)
    box(g, slide(g, 0, 0, 0, 0.3, '#9ab0ac', '#4c6a6a', '#2a4144'), -0.2, 0.03, 1.4, 0.25)
    box(g, slide(g, 0, 0.72, 0, 1, '#6d8c8a', '#36504f', '#1c2f32'), -0.2, 0.72, 1.4, 0.25)
    box(g, slide(g, 0, 0.3, 0, 0.7, '#1c3034', '#35565a', '#182a2e'), -0.2, 0.31, 1.4, 0.38)
    for (const x of [0, 0.5, 1]) poly(g, '#54787a', [x - 0.07, 0.33], [x + 0.07, 0.33], [x + 0.03, 0.67], [x - 0.03, 0.67])
    for (const x of [0.25, 0.75]) for (const y of [0.155, 0.845]) { disc(g, '#0d1a1b', x, y, 0.075); disc(g, ball(g, x, y, 0.055, '#ffe2a0', BRASS), x, y, 0.055) }
  }
}

function paintAtlas(glowing: boolean) {
  return (g: Pen) => {
    const cell = (index: number, draw: () => void) => {
      g.save()
      g.translate((index % COLUMNS) * SPAN, Math.floor(index / COLUMNS) * SPAN)
      g.beginPath(); g.rect(0, 0, SPAN, SPAN); g.clip()
      g.translate((SPAN - 1) / 2, (SPAN - 1) / 2)
      draw()
      g.restore()
    }
    ORES.forEach((ore, i) => cell(i, () => {
      if (glowing) {
        const k = oreGlow(i)
        if (!k) return
        const fade = g.createRadialGradient(0.5, 0.52, 0.05, 0.5, 0.52, 0.46)
        fade.addColorStop(0, `rgba(255,255,255,${0.3 + k * 0.7})`)
        fade.addColorStop(1, `rgba(255,255,255,${k * 0.25})`)
        g.fillStyle = fade
        g.fillRect(-0.15, -0.15, SPAN, SPAN)
        return
      }
      // Every find sits in a black socket of its own, the same in any light; plain rock and hazards never have one.
      const pit = g.createRadialGradient(0.5, 0.52, 0.3, 0.5, 0.52, 0.64)
      pit.addColorStop(0, '#060308'); pit.addColorStop(0.62, '#060308'); pit.addColorStop(1, '#06030800')
      const rand = rng(i + 3)
      g.fillStyle = pit
      g.beginPath()
      for (let a = 0; a < 14; a++) { const r = 0.5 + rand() * 0.13; g.lineTo(0.5 + r * Math.cos(a * 0.4488), 0.52 + r * Math.sin(a * 0.4488)) }
      g.fill()
      ORE_ART[ore.id](g, hex(ore.color))
    }))
    for (const kind of Object.keys(KINDS) as (keyof typeof KINDS)[]) cell(KINDS[kind], () => {
      if (!glowing) return tileArt(kind, g)
      // The steel rim of a slab shows with no lamp near it.
      if (kind === 'slab') return line(g, 'rgba(255,255,255,0.5)', 0.05, [0.15, 0.03], [0.85, 0.03], [0.97, 0.15], [0.97, 0.85], [0.85, 0.97], [0.15, 0.97], [0.03, 0.85], [0.03, 0.15], [0.15, 0.03])
      if (kind !== 'brine' && kind !== 'gas' && kind !== 'casket') return
      const [inner, outer] = { brine: [0.95, 0.7], gas: [0.75, 0.25], casket: [0.8, 0.12] }[kind]
      const fade = g.createRadialGradient(0.5, 0.52, 0.1, 0.5, 0.52, 0.5)
      fade.addColorStop(0, `rgba(255,255,255,${inner})`)
      fade.addColorStop(1, `rgba(255,255,255,${outer})`)
      g.fillStyle = fade
      g.fillRect(-0.15, -0.15, SPAN, SPAN)
    })
  }
}

/** The atlas as a sheet for `stamps`, for finds and tiles that have left the rock. Every cell is SPAN tiles wide. */
export const TILE_ART = sculpt(COLUMNS * SPAN, ROWS * SPAN, CELL_PX / SPAN, paintAtlas(false), paintAtlas(true))
export const TILE_SHEET = { columns: COLUMNS, rows: ROWS }

let loose: Relief | undefined
/** Ore out of the rock, without the hollow it lay in: `ORES.length` columns, one tile each. Painted when first asked for. */
export const looseOres = () => loose ??= sculpt(ORES.length, 1, 110, g => ORES.forEach((ore, i) => {
  g.save(); g.translate(i, 0)
  ORE_ART[ore.id](g, hex(ore.color))
  g.restore()
}), g => { g.fillStyle = '#ffffff50'; g.fillRect(0, 0, ORES.length, 1) })

/** Everything set into the rock: ore, hazards, buried finds, iron and stone, drawn over it and lit with it. `rebuild` after a change. */
export function createTiles(scene: Scene, field: Field) {
  const max_ = WORLD_W * WORLD_H
  const cells = new InstancedBufferAttribute(new Float32Array(max_ * 4), 4)
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('cell', cells)

  const cell = attribute<'vec4'>('cell', 'vec4')
  const corner = positionGeometry.xy
  const kind = varying(cell.z)
  const mirrored = varying(cell.w)
  const row = floor(kind.add(0.5).div(COLUMNS))
  const inCell = varying(corner)
  const liquid = smoothstep(0.6, 0.4, kind.sub(KINDS.brine).abs())
  // Brine is never still.
  const ripple = vec2(sin(here.y.mul(9).add(clock.mul(2.1))), sin(here.x.mul(7).sub(clock.mul(1.7)))).mul(0.022).mul(liquid)
  const spot = clamp(vec2(inCell.x.mul(mirrored), inCell.y.negate()).add(ripple).add(0.5), 0.01, 0.99).add(vec2(floor(kind.add(0.5)).sub(row.mul(COLUMNS)), row)).div(vec2(COLUMNS, ROWS))
  const sheetUv = vec2(spot.x, float(1).sub(spot.y))
  const raw = texture(TILE_ART.map, sheetUv)
  // A canvas forgets the colour of nearly clear pixels, and strong light would show it.
  const skin = vec4(raw.rgb.mul(smoothstep(0, 0.25, raw.a)), raw.a)
  const relief = texture(TILE_ART.relief, sheetUv)
  const bump = relief.rg.sub(0.5).mul(2).mul(vec2(mirrored, 1))
  const shape = field.shapeAt(here)
  const depth = shape.r.sub(0.5).mul(2.5)
  const spill = lightAt().a.mul(beam(here)).mul(smoothstep(0.5, 0, depth))
  const shine = max(wash(here), spill)
  const pulse = sin(clock.mul(2.2).add(here.x.mul(1.9)).add(here.y.mul(1.3))).mul(smoothstep(0.5, 0.6, kind.sub(KINDS.slab).abs())).mul(0.25).add(0.85)
  // A slow glint walks across everything worth picking up.
  const walk = here.x.add(here.y.mul(0.6)).mul(0.9).sub(clock.mul(1.1)).fract()
  const glint = smoothstep(0.08, 0, walk.sub(0.5).abs()).mul(smoothstep(0.35, 0.8, skin.g)).mul(smoothstep(KINDS.slab - 0.4, KINDS.slab - 0.6, kind))
  const face = lit({ color: skin.rgb, normal: normalize(vec3(bump, 0.6)), gloss: relief.b.mul(1.1), lamp: shine, glow: skin.rgb.mul(relief.a).mul(pulse).mul(liquid.mul(0.7).add(0.55)).add(skin.rgb.mul(glint).mul(shine.add(survey.mul(0.6))).mul(1.6)) })
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, forceSinglePass: true })
  material.positionNode = vec3(cell.x.add(0.5).add(corner.x.mul(SPAN)), cell.y.add(0.5).negate().add(corner.y.mul(SPAN)), 0)
  // Remembered finds stay legible, thinner than lit ones.
  material.colorNode = face.add(skin.rgb.mul(mix(vec3(0.34), ambient, 0.3)).mul(survey.mul(1.6).add(1)))
  const chewed = smoothstep(-0.03, 0.03, here.distance(bite.xy).sub(bite.z))
  const sure = smoothstep(0.35, 0.8, field.memoryAt(here).r)
  material.opacityNode = skin.a.mul(chewed).mul(sure)
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  scene.add(mesh)

  const glowing: { x: number; y: number; kind: number; phase: number }[] = []
  const rebuild = (lease: Lease) => {
    const { world } = lease.dive
    let n = 0
    glowing.length = 0
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        const tile = world.tiles[at(x, y)]!
        if (tile <= T.ROCK || !world.seen[at(x, y)]) continue
        const k = CELL_OF[tile] ?? tile - T.ORE
        const mirrored = tile === T.SNAP ? shellAt(lease, x, y)?.face === -1 : k < ORES.length && (x * 7 + y * 13) % 3 === 0
        cells.setXYZW(n++, x, y, k, mirrored ? -1 : 1)
        if (k < ORES.length ? oreGlow(k) > 0.15 : k === KINDS.brine || k === KINDS.gas || k === KINDS.casket) glowing.push({ x: x + 0.5, y: y + 0.5, kind: k, phase: x * 1.7 + y * 2.9 })
      }
    }
    geometry.instanceCount = n
    cells.clearUpdateRanges()
    cells.addUpdateRange(0, n * 4)
    cells.needsUpdate = true
  }
  return {
    rebuild,
    /** Hands this frame's light from brine, gas and rare ore between two rows to `light`. */
    shine(light: Light, top: number, bottom: number, clock: number) {
      for (const s of glowing) {
        if (s.y < top - 3 || s.y > bottom + 3) continue
        const beat = 0.85 + 0.15 * Math.sin(clock * 2.2 + s.phase)
        if (s.kind === KINDS.brine) light.glow(s.x, s.y, 2.3, '#1fd0e8', 0.5 * beat)
        else if (s.kind === KINDS.gas) light.glow(s.x, s.y, 1.9, '#c8e030', 0.32 * beat)
        else if (s.kind === KINDS.casket) light.glow(s.x, s.y, 2.4, '#ffd98a', 0.5 * beat)
        else light.glow(s.x, s.y, 1.1 + 1.4 * oreGlow(s.kind), hex(ORES[s.kind]!.color), (0.12 + 0.42 * oreGlow(s.kind)) * beat)
      }
    },
  }
}
