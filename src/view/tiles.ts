import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Scene } from 'three/webgpu'
import { attribute, clamp, float, floor, max, mix, normalize, positionGeometry, sin, smoothstep, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { ORES, PLACES, WORLD_H, WORLD_W, type OreId } from '../sim/content.ts'
import { shellAt } from '../sim/creatures/index.ts'
import type { Lease } from '../sim/lease.ts'
import { T, at, rng, tileAt, type World } from '../sim/world.ts'
import type { Field } from './field.ts'
import { ambient, beam, clock, here, lamp, lightAt, lit, survey, toBite, wash, type Light } from './light.ts'
import { kept, recede } from './mood.ts'
import { BRASS, INK, ball, box, disc, hex, line, mixInk, outline, poly, sculpt, slide, type Pen, type Relief } from './paint.ts'

/** The atlas: 8 cells across, one picture per cell. A cell shows SPAN tiles, so a find can spill over its own tile. */
const COLUMNS = 8
const ROWS = 6
export const SPAN = 1.3
const CELL_PX = 192

/** Tones of one mineral, from its brightest facet to its darkest. */
const tones = (c: string) => [mixInk(c, '#ffffff', 0.7), mixInk(c, '#ffffff', 0.3), c, mixInk(c, INK, 0.3), mixInk(c, INK, 0.58)] as const

/** One piece of each find, about 1 in radius and the right way up. No two share an outline, so nobody has to tell them by colour. */
const PIECES: Record<OreId, (g: Pen, c: string) => void> = {
  // A ribbed silver fan.
  tinshell: (g, c) => {
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.34
      const tip = 1.72 * (1 - Math.abs(i) * 0.05)
      const [x, y] = [Math.sin(a) * tip, 0.85 - Math.cos(a) * tip]
      g.fillStyle = slide(g, 0, 0.85, x, y, mixInk(c, '#4a4458', 0.65), c, '#ffffff')
      g.beginPath(); g.moveTo(0, 0.85); g.lineTo(Math.sin(a - 0.17) * tip, 0.85 - Math.cos(a - 0.17) * tip); g.arc(x, y, 0.29, a + Math.PI, a + Math.PI * 2); g.closePath(); g.fill()
      line(g, '#3a3446', 0.07, [0, 0.85], [Math.sin(a + 0.17) * tip * 1.05, 0.85 - Math.cos(a + 0.17) * tip * 1.05])
    }
    disc(g, ball(g, 0, 0.78, 0.3, '#ffffff', c), 0, 0.78, 0.27)
  },
  // A copper-green cube seen on its corner, a smaller square bitten into every side.
  verdigris: (g, c) => {
    const [bright, light, own, dark, deep] = tones(c)
    poly(g, light, [0, -1], [0.88, -0.5], [0, 0], [-0.88, -0.5])
    poly(g, own, [-0.88, -0.5], [0, 0], [0, 1], [-0.88, 0.5])
    poly(g, deep, [0.88, -0.5], [0, 0], [0, 1], [0.88, 0.5])
    poly(g, own, [0, -0.72], [0.46, -0.47], [0, -0.22], [-0.46, -0.47])
    poly(g, dark, [-0.66, -0.12], [-0.22, 0.13], [-0.22, 0.62], [-0.66, 0.37])
    poly(g, dark, [0.66, -0.12], [0.22, 0.13], [0.22, 0.62], [0.66, 0.37])
    line(g, bright, 0.09, [-0.88, -0.5], [0, 0], [0.88, -0.5])
    line(g, light, 0.07, [0, 0], [0, 1])
  },
  // A lump of resin with the light still inside it.
  amberwrack: (g, c) => {
    const fade = g.createRadialGradient(0.2, 0.42, 0.05, 0, 0, 1.25)
    fade.addColorStop(0, '#fff6c4'); fade.addColorStop(0.35, c); fade.addColorStop(1, mixInk(c, '#7a1c08', 0.8))
    g.fillStyle = fade
    g.beginPath(); g.moveTo(0.1, -1.25); g.bezierCurveTo(0.45, -0.75, 1.05, -0.35, 0.95, 0.3); g.bezierCurveTo(0.85, 1.05, -0.75, 1.1, -0.92, 0.3); g.bezierCurveTo(-1.02, -0.3, -0.25, -0.7, 0.1, -1.25); g.fill()
    disc(g, '#ffffffd8', -0.42, -0.05, 0.13, 0.27)
    disc(g, '#7a2a0ca0', 0.3, 0.1, 0.13, 0.08)
  },
  // A pearl.
  pearlstone: (g, c) => {
    const fade = g.createRadialGradient(-0.32, -0.36, 0.05, 0, 0, 1)
    fade.addColorStop(0, '#ffffff'); fade.addColorStop(0.4, c); fade.addColorStop(0.76, mixInk(c, '#8f78d0', 0.6)); fade.addColorStop(1, mixInk(c, '#ffd0b0', 0.55))
    disc(g, fade, 0, 0, 0.96)
    disc(g, '#ffffff', -0.36, -0.4, 0.2)
  },
  // A splinter of glass as long as three of the others, a white bolt frozen along it.
  stormglass: (g, c) => {
    const [bright, light, own, , deep] = tones(c)
    poly(g, light, [0, -1.75], [-0.44, -0.85], [-0.36, 1], [0.02, 1.45], [0.06, -0.7])
    poly(g, deep, [0, -1.75], [0.46, -0.6], [0.4, 0.95], [0.02, 1.45], [0.06, -0.7])
    poly(g, own, [0, -1.75], [0.46, -0.6], [0.06, -0.7])
    line(g, bright, 0.05, [0.06, -0.7], [0.02, 1.45])
    line(g, '#ffffff', 0.15, [-0.04, -1.2], [-0.2, -0.5], [0.12, -0.25], [-0.16, 0.45], [0.06, 0.6], [0, 1.1])
  },
  // Six flat sides round a hole that glows.
  abyssite: (g, c) => {
    const six = (r: number) => Array.from({ length: 6 }, (_, i) => [r * Math.cos(i * 1.0472), r * Math.sin(i * 1.0472)] as const)
    const [bright, light, own, dark, deep] = tones(c)
    const [outer, inner] = [six(1.04), six(0.5)]
    ;[deep, dark, own, light, bright, light].forEach((ink, i) => poly(g, ink, outer[i]!, outer[(i + 1) % 6]!, inner[(i + 1) % 6]!, inner[i]!))
    poly(g, mixInk(c, '#1a0436', 0.75), ...inner)
    poly(g, bright, ...six(0.24))
    line(g, bright, 0.05, ...outer, outer[0]!)
  },
  // A four-pointed star of red salt.
  heartsalt: (g, c) => {
    const [bright, light, own, dark, deep] = tones(c)
    for (const [r, w, turn] of [[0.85, 0.3, 0.7854], [1.4, 0.36, 0]] as const) for (let i = 0; i < 4; i++) {
      const a = i * 1.5708 + turn
      const tip = [r * Math.sin(a), -r * Math.cos(a)] as const
      const side = (by: number) => [w * Math.sin(a + by), -w * Math.cos(a + by)] as const
      const front = turn === 0
      poly(g, i === 0 || i === 3 ? (front ? bright : own) : front ? light : dark, tip, side(-0.7854), [0, 0])
      poly(g, i === 0 || i === 3 ? (front ? own : dark) : front ? dark : deep, tip, side(0.7854), [0, 0])
    }
    disc(g, '#fff4ec', 0, 0, 0.16)
  },
}
/**
 * How the pieces of one tile lie: x, y, size, turn. One is large, and the rest run up to the edge of the tile, so tiles side by
 * side make one vein. The last two are for where a vein thins out.
 */
const LIES = [
  [[0.88, 0.14, 0.1, 0.5], [0.06, 0.66, 0.11, -0.9], [0.8, 0.78, 0.17, 0.55], [0.26, 0.96, 0.08, 0.2], [0.44, 0.42, 0.34, -0.35]],
  [[0.14, 0.16, 0.12, -0.5], [0.95, 0.3, 0.09, 0.9], [0.16, 0.86, 0.14, 0.3], [0.9, 0.88, 0.1, -0.4], [0.56, 0.54, 0.36, 0.2]],
  [[0.36, 0.06, 0.09, 0.1], [0.78, 0.3, 0.22, 0.45], [0.97, 0.78, 0.09, -0.7], [0.06, 0.3, 0.1, 0.8], [0.6, 0.95, 0.09, 0.4], [0.34, 0.62, 0.29, -0.2]],
  [[0.76, 0.3, 0.09, 0.5], [0.66, 0.8, 0.12, -0.4], [0.36, 0.5, 0.24, 0.3]],
  [[0.28, 0.26, 0.11, -0.7], [0.86, 0.62, 0.08, 0.6], [0.24, 0.8, 0.09, 0.1], [0.56, 0.52, 0.2, -0.25]],
] as const
const DENSE = LIES.length - 2

/** A tile's worth of one find, sunk in the rock: each piece sits in a hole of its own, and the rock laps over its edge. */
function seam(g: Pen, ore: (typeof ORES)[number], lie: (typeof LIES)[number], seed: number) {
  const rand = rng(seed)
  const color = hex(ore.color)
  const tall = ore.id === 'stormglass' ? 1.45 : ore.id === 'heartsalt' ? 1.25 : 1
  const round = ore.id === 'pearlstone' ? 0.86 : 1
  for (const [x, y, size, turn] of lie) {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.scale(size * round, size * round)
    const shore = Array.from({ length: 11 }, (_, i) => { const r = 0.8 + rand() ** 1.5 * 0.42; return [r * Math.cos(i * 0.5712), r * Math.sin(i * 0.5712) * tall] as const })
    poly(g, mixInk(color, '#1c0d14', 0.82) + 'c0', ...shore.map(([px, py]) => [px * 1.1, py * 1.1 + 0.05] as const))
    g.beginPath()
    for (const [px, py] of shore) g.lineTo(px, py)
    g.clip()
    PIECES[ore.id](g, color)
    g.restore()
  }
}
/** How strongly each find shines on its own, by its place in the price list: the dear ones light their surroundings. */
const oreGlow = (i: number) => Math.max(0, (i - 1.2) / (ORES.length - 1.2))

/** Cells of everything else that is set into the rock. They come after the ores, which have one cell for each way of lying. Slab and brine are part of the rock itself, see `rock.ts`. */
const FIRST = ORES.length * LIES.length
export const KINDS = { gas: FIRST, casket: FIRST + 1, iron: FIRST + 2, dust: FIRST + 3, snap: FIRST + 4, plate: FIRST + 5, prop: FIRST + 6, stone: FIRST + 7, deck: FIRST + 8 }
const CELL_OF: Partial<Record<number, number>> = {
  [T.GAS]: KINDS.gas, [T.CASKET]: KINDS.casket, [T.DUST]: KINDS.dust, [T.SNAP]: KINDS.snap,
  [T.PLATE]: KINDS.plate, [T.PROP]: KINDS.prop, [T.IRON]: KINDS.iron, [T.STONE]: KINDS.stone, [T.DECK]: KINDS.deck,
}

function tileArt(kind: keyof typeof KINDS, g: Pen) {
  if (kind === 'gas') {
    // Blisters under a skin about to split.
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
    ORES.forEach((ore, i) => LIES.forEach((lie, n) => cell(i * LIES.length + n, () => {
      if (!glowing) return seam(g, ore, lie, i * 7 + n + 3)
      const k = oreGlow(i)
      if (!k) return
      g.fillStyle = `rgba(255,255,255,${0.2 + k * 0.5})`
      g.fillRect(-0.15, -0.15, SPAN, SPAN)
    })))
    for (const kind of Object.keys(KINDS) as (keyof typeof KINDS)[]) cell(KINDS[kind], () => {
      if (!glowing) return tileArt(kind, g)
      if (kind !== 'gas' && kind !== 'casket') return
      const [inner, outer] = { gas: [0.75, 0.25], casket: [0.8, 0.12] }[kind]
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

/** One piece of ore on its own, in the middle of a tile. */
export const drawOre = (g: Pen, id: OreId) => {
  g.translate(0.5, 0.52)
  const size = id === 'stormglass' ? 0.3 : id === 'heartsalt' ? 0.33 : 0.38
  if (id === 'stormglass') g.rotate(0.5)
  g.scale(size, size)
  PIECES[id](g, hex(ORES.find(o => o.id === id)!.color))
}

let loose: Relief | undefined
/** Ore out of the rock: `ORES.length` columns, one tile and one piece each. Painted when first asked for. */
export const looseOres = () => loose ??= sculpt(ORES.length, 1, 110, g => ORES.forEach((ore, i) => {
  g.save()
  g.translate(i, 0)
  drawOre(g, ore.id)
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
  const spot = clamp(vec2(inCell.x.mul(mirrored), inCell.y.negate()).add(0.5), 0.01, 0.99).add(vec2(floor(kind.add(0.5)).sub(row.mul(COLUMNS)), row)).div(vec2(COLUMNS, ROWS))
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
  const pulse = sin(clock.mul(2.2).add(here.x.mul(1.9)).add(here.y.mul(1.3))).mul(0.25).add(0.85)
  // A slow glint walks across everything worth picking up.
  const walk = here.x.add(here.y.mul(0.6)).mul(0.9).sub(clock.mul(1.1)).fract()
  const glint = smoothstep(0.08, 0, walk.sub(0.5).abs()).mul(smoothstep(0.35, 0.8, skin.g)).mul(smoothstep(FIRST - 0.4, FIRST - 0.6, kind))
  const face = lit({ color: skin.rgb, normal: normalize(vec3(bump, 0.6)), gloss: relief.b.mul(1.1), lamp: shine, glow: skin.rgb.mul(relief.a).mul(pulse).mul(0.55).add(skin.rgb.mul(glint).mul(shine.add(survey.mul(0.6))).mul(1.6)) })
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, forceSinglePass: true })
  material.positionNode = vec3(cell.x.add(0.5).add(corner.x.mul(SPAN)), cell.y.add(0.5).negate().add(corner.y.mul(SPAN)), 0)
  // Remembered finds stay legible, thinner than lit ones.
  material.colorNode = face.add(skin.rgb.mul(mix(vec3(0.34), ambient, 0.3)).mul(survey.mul(0.6).add(0.8)).mul(kept).mul(recede(here.distance(lamp.xy))))
  const chewed = smoothstep(-0.03, 0.03, toBite(here))
  const sure = smoothstep(0.35, 0.8, field.memoryAt(here).r)
  material.opacityNode = skin.a.mul(chewed).mul(sure)
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  scene.add(mesh)

  const glowing: { x: number; y: number; kind: number | undefined; ore: number; phase: number }[] = []
  /** How each piece of ore lies, settled when it is first seen: digging beside it does not move it, and it tells nothing of ore still in the dark. */
  const lies = new Map<number, number>()
  let of: World | undefined
  const lieOf = (world: World, x: number, y: number) => {
    const i = at(x, y)
    let lie = lies.get(i)
    if (lie === undefined) {
      // Where few others of its kind lie beside it, a vein is running out.
      const beside = ([[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const).filter(([a, b]) => tileAt(world, a, b) === world.tiles[i] && world.seen[at(a, b)]).length
      lies.set(i, lie = beside < 2 ? DENSE + (x + y) % 2 : (x * 5 + y * 11) % DENSE)
    }
    return lie
  }
  const rebuild = (lease: Lease) => {
    const { world } = lease.dive
    if (of !== world) lies.clear()
    of = world
    let n = 0
    glowing.length = 0
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        const tile = world.tiles[at(x, y)]!
        if (tile <= T.ROCK || !world.seen[at(x, y)]) continue
        if (tile === T.SLAB) continue
        if (tile === T.BRINE) { glowing.push({ x: x + 0.5, y: y + 0.5, kind: undefined, ore: -1, phase: x * 1.7 + y * 2.9 }); continue }
        const kind = CELL_OF[tile]
        const ore = kind === undefined ? tile - T.ORE : -1
        const lie = ore < 0 ? 0 : lieOf(world, x, y)
        const mirrored = tile === T.SNAP ? shellAt(lease, x, y)?.face === -1 : ore >= 0 && (x * 7 + y * 13) % 2 === 0
        cells.setXYZW(n++, x, y, (kind ?? ore * LIES.length) + lie, mirrored ? -1 : 1)
        if (ore >= 0 ? oreGlow(ore) > 0.15 : kind === KINDS.gas || kind === KINDS.casket) glowing.push({ x: x + 0.5, y: y + 0.5, kind, ore, phase: x * 1.7 + y * 2.9 })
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
        if (s.kind === KINDS.gas) light.glow(s.x, s.y, 1.9, '#c8e030', 0.32 * beat)
        else if (s.kind === KINDS.casket) light.glow(s.x, s.y, 2.4, '#ffd98a', 0.5 * beat)
        else if (s.ore < 0) light.glow(s.x, s.y, 2.3, '#1fd0e8', 0.45 * beat)
        else light.glow(s.x, s.y, 0.9 + 1.1 * oreGlow(s.ore), hex(ORES[s.ore]!.color), (0.12 + 0.42 * oreGlow(s.ore)) * beat * (s.y < PLACES[4]!.from ? 0.8 : 0.5))
      }
    },
  }
}
