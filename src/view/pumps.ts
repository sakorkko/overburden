import { mix } from 'three/tsl'
import type { Dock } from '../sim/lease.ts'
import { ease } from './film.ts'
import type { Kit, Now } from './kit.ts'
import { star } from './light.ts'
import { BRASS, INK, LAMP, TEAL, ball, box, disc, figure, line, mixInk, poly, sculpt, slide, type Figure, type Pen, type Spot } from './paint.ts'

/** Half the width of a pump's picture. Its art is drawn with (0, 0) on the floor in the middle of the dock, up being negative. */
const HALF = 3.4
/** While a keeper is on stage its pump keeps in the background. */
const modest = mix(1, 0.55, star.z)
const BONES = '#a98f6c'
const GREEN = '#4f7f74'
const BRINE = '#3fc6cf'

const round = (g: Pen, x0: number, x1: number, color: string) => slide(g, x0, 0, x1, 0, mixInk(color, '#ffffff', 0.45), color, mixInk(color, INK, 0.62))
const curve = (g: Pen, color: string | CanvasGradient, w: number, a: Spot, b: Spot, c: Spot, d: Spot) => {
  g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1]); g.stroke()
}
/** A grown pipe: ink, body, a wet edge, and growth rings across it. */
const vein = (g: Pen, color: string, w: number, ...p: [Spot, Spot, Spot, Spot]) => {
  curve(g, INK, w + 0.1, ...p); curve(g, mixInk(color, INK, 0.25), w, ...p)
  g.setLineDash([0.035, 0.17]); g.lineCap = 'butt'; curve(g, mixInk(color, INK, 0.6), w, ...p); g.setLineDash([]); g.lineCap = 'round'
  const lift = p.map(([x, y]) => [x - w * 0.2, y - w * 0.2] as const) as [Spot, Spot, Spot, Spot]
  curve(g, mixInk(color, '#ffffff', 0.4), w * 0.2, ...lift)
}
const stud = (g: Pen, x: number, y: number, r = 0.045) => { disc(g, INK, x, y, r * 1.5); disc(g, ball(g, x, y, r, '#fff0c8', BRASS), x, y, r) }

/** What each pump is, left of the pipe. The moving parts go on top, see `MOVING`. */
const ORGANS: Record<number, (g: Pen) => void> = {
  // Reef: a shell that was grown for the job, coiled round its wheel.
  1: g => {
    const [cx, cy] = [-1.75, -1.62]
    const coil = (a: number, k: number): Spot => { const r = 0.42 + 0.98 * Math.pow(a / 9.6, 1.35); return [cx + Math.cos(a - 1.9) * r * k, cy + Math.sin(a - 1.9) * r * k] }
    vein(g, GREEN, 0.4, [-1.6, -2.95], [-1, -3.4], [-0.3, -3.2], [0, -3.7])
    disc(g, INK, cx, cy, 1.5); disc(g, slide(g, cx - 1.2, cy - 1.3, cx + 1.1, cy + 1.2, '#e8d2a4', BONES, '#4e3a30'), cx, cy, 1.43)
    for (let a = 3.2; a < 9.6; a += 0.21) { const out = coil(a, 1.03); const inn = coil(Math.max(0, a - 0.35), 0.72); line(g, '#4a362c', 0.05, inn, out); line(g, '#fff0cc70', 0.022, [inn[0] - 0.035, inn[1] - 0.03], [out[0] - 0.035, out[1] - 0.03]) }
    const spiral: Spot[] = []; for (let a = 0; a < 9.6; a += 0.12) spiral.push(coil(a, 1))
    line(g, INK, 0.11, ...spiral); line(g, '#f4dfb4', 0.03, ...spiral.map(([x, y]) => [x + 0.05, y + 0.05] as const))
    disc(g, INK, cx, cy, 0.62); disc(g, slide(g, 0, cy - 0.6, 0, cy + 0.6, '#1a1218', '#3a2c30'), cx, cy, 0.53)
    for (let i = 0; i < 8; i++) stud(g, cx + Math.cos(i * 0.785) * 0.66, cy + Math.sin(i * 0.785) * 0.66)
    poly(g, INK, [-3, 0.02], [-2.6, -0.5], [-0.9, -0.5], [-0.55, 0.02]); poly(g, slide(g, 0, -0.45, 0, 0, '#6f9a8c', '#24443f'), [-2.92, 0], [-2.55, -0.44], [-0.95, -0.44], [-0.64, 0])
  },
  // Keel: two ribs of a ship stood on end, and a beam between them.
  2: g => {
    for (const [a, b] of [[-2.75, -1.9], [-0.95, -1.7]] as const) { curve(g, INK, 0.34, [a, 0], [a, -1.2], [b, -2], [-1.8, -3.1]); curve(g, '#7a4f34', 0.23, [a, 0], [a, -1.2], [b, -2], [-1.8, -3.1]); curve(g, '#d09a68', 0.05, [a - 0.05, 0], [a - 0.05, -1.2], [b - 0.05, -2], [-1.85, -3.1]) }
    vein(g, GREEN, 0.34, [-0.75, -0.25], [-0.5, -0.1], [-0.4, -0.5], [0, -0.7])
    for (const x of [-2.95, -0.98]) { box(g, INK, x - 0.02, -1.02, 0.6, 1.04, 0.1); box(g, round(g, x, x + 0.56, BRASS), x + 0.03, -0.97, 0.5, 0.94, 0.07); for (const y of [-0.78, -0.3]) { box(g, INK, x, y, 0.56, 0.06); box(g, '#ffe2a0', x + 0.02, y + 0.06, 0.52, 0.02) } }
    disc(g, INK, -1.8, -3.1, 0.3); disc(g, ball(g, -1.8, -3.1, 0.24, '#fff0c8', BRASS), -1.8, -3.1, 0.23)
    box(g, INK, -3.1, -0.12, 2.8, 0.14, 0.04); box(g, '#8a5a3a', -3.06, -0.09, 2.72, 0.08, 0.02)
  },
  // Brine: three tall glasses and what climbs in them.
  3: g => {
    vein(g, GREEN, 0.34, [-2.6, -3.9], [-1.9, -4.5], [-0.8, -4.3], [0, -4.6])
    for (const [i, x] of [-2.65, -1.8, -0.95].entries()) {
      const h = 3.5 + (i % 2) * 0.35
      box(g, INK, x - 0.36, -h, 0.72, h, 0.3); box(g, slide(g, x - 0.3, 0, x + 0.3, 0, '#2c6a72', '#0e2a34', '#17424c'), x - 0.29, -h + 0.07, 0.58, h - 0.14, 0.25)
      for (const y of [-h + 0.28, -h / 2, -0.45]) { box(g, INK, x - 0.4, y - 0.03, 0.8, 0.24, 0.05); box(g, round(g, x - 0.36, x + 0.36, BRASS), x - 0.37, y, 0.74, 0.18, 0.04); stud(g, x - 0.24, y + 0.09, 0.03); stud(g, x + 0.24, y + 0.09, 0.03) }
      line(g, '#c8f4f470', 0.05, [x - 0.17, -h + 0.7], [x - 0.17, -0.8])
      disc(g, INK, x, -h - 0.06, 0.24, 0.16); disc(g, ball(g, x, -h - 0.06, 0.19, '#fff0c8', BRASS), x, -h - 0.06, 0.18, 0.12)
    }
    poly(g, INK, [-3.15, 0.02], [-3.05, -0.3], [-0.55, -0.3], [-0.45, 0.02]); poly(g, slide(g, 0, -0.25, 0, 0, '#6f9a8c', '#24443f'), [-3.08, 0], [-3, -0.25], [-0.6, -0.25], [-0.52, 0])
  },
  // Throat: a chest. The two lungs are moving parts.
  4: g => {
    vein(g, '#6f6fa0', 0.46, [-1.75, -1.2], [-1.75, -3], [-1, -3.7], [0, -3.8])
    for (const s of [-1, 1]) vein(g, '#6f6fa0', 0.24, [-1.75, -2.6], [-1.75 + s * 0.3, -3], [-1.75 + s * 0.8, -3], [-1.75 + s * 0.78, -2.4])
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = -2.3 + i * 0.5; curve(g, INK, 0.13, [-1.75, y], [-1.75 + s * 0.8, y - 0.35], [-1.75 + s * 1.55, y], [-1.75 + s * 1.25, y + 0.5]); curve(g, '#c4b49a', 0.065, [-1.75, y], [-1.75 + s * 0.8, y - 0.35], [-1.75 + s * 1.55, y], [-1.75 + s * 1.25, y + 0.5]) }
    poly(g, INK, [-2.7, 0.02], [-2.2, -0.42], [-1.3, -0.42], [-0.8, 0.02]); poly(g, slide(g, 0, -0.4, 0, 0, '#8a8ab4', '#2c2c50'), [-2.6, 0], [-2.16, -0.36], [-1.34, -0.36], [-0.9, 0])
  },
  // Last: anybody could have built it. A post, a spout, a handle.
  5: g => {
    box(g, INK, -2.06, -2.5, 0.62, 2.52, 0.12); box(g, round(g, -2, -1.5, '#6f8a80'), -2, -2.44, 0.5, 2.42, 0.08)
    for (const y of [-2.2, -0.35]) { box(g, INK, -2.16, y - 0.03, 0.82, 0.22, 0.05); box(g, round(g, -2.1, -1.4, BRASS), -2.13, y, 0.76, 0.16, 0.04) }
    vein(g, GREEN, 0.28, [-1.5, -0.7], [-1, -0.7], [-0.8, -0.3], [0, -0.4])
    curve(g, INK, 0.34, [-2, -1.85], [-2.5, -1.95], [-2.72, -1.8], [-2.72, -1.35]); curve(g, '#6f8a80', 0.24, [-2, -1.85], [-2.5, -1.95], [-2.72, -1.8], [-2.72, -1.35]); curve(g, '#c4dcd0', 0.05, [-2, -1.92], [-2.5, -2.02], [-2.8, -1.85], [-2.8, -1.35])
    poly(g, INK, [-3.08, -0.56], [-2.36, -0.56], [-2.46, 0.02], [-2.98, 0.02]); poly(g, round(g, -3, -2.4, '#8a6a4a'), [-3.02, -0.5], [-2.42, -0.5], [-2.5, 0], [-2.94, 0]); disc(g, '#2a1a14', -2.72, -0.5, 0.3, 0.06)
  },
}

/** The pump behind each keeper: the pipe up through the rock, the organ beside it, the Trust's counter bolted on. */
const bodyArt = (index: number, tall: number) => (g: Pen) => {
  g.translate(HALF, tall)
  const metal = index === 4 ? '#6f6fa0' : '#5a8a80'
  // The pipe, and where it goes into the ceiling.
  box(g, INK, -0.36, -tall, 0.72, tall); box(g, round(g, -0.3, 0.3, metal), -0.3, -tall, 0.6, tall)
  for (let y = -tall + 0.9; y < -0.3; y += 1.15) { box(g, INK, -0.42, y - 0.04, 0.84, 0.28, 0.1); box(g, round(g, -0.38, 0.38, BRASS), -0.38, y, 0.76, 0.2, 0.07) }
  for (let y = -tall + 0.2; y < -0.1; y += 0.115) line(g, `${INK}48`, 0.025, [-0.29, y], [0.29, y])
  poly(g, INK, [-0.95, -tall], [-0.45, -tall + 0.62], [0.45, -tall + 0.62], [0.95, -tall]); poly(g, round(g, -0.9, 0.9, metal), [-0.88, -tall], [-0.4, -tall + 0.55], [0.4, -tall + 0.55], [0.88, -tall])
  ORGANS[index]!(g)
  // A string of lamps from the organ to the counter.
  curve(g, INK, 0.045, [-2.9, -4.15], [-1.4, -3.75], [1, -3.9], [2.95, -4.35])
  // The Trust's counter.
  box(g, INK, 1.02, -1.78, 1.86, 1.8, 0.08); box(g, slide(g, 0, -1.7, 0, 0, '#5a9a98', TEAL, '#123a40'), 1.08, -1.72, 1.74, 1.7, 0.05)
  box(g, INK, 1.2, -1.5, 1.5, 0.92, 0.04); box(g, slide(g, 0, -1.5, 0, -0.6, '#3a2418', '#7a4a24'), 1.25, -1.45, 1.4, 0.82, 0.02)
  // What it sells: a flask, a bit, a coil, tins.
  line(g, '#2a1810', 0.04, [1.25, -1.06], [2.65, -1.06])
  for (const [x, c] of [[1.36, '#c8472e'], [1.54, '#e8d2a4'], [1.72, '#3f8a8c']] as const) box(g, c, x, -1.24, 0.13, 0.18, 0.03)
  poly(g, '#dfe4dc', [2, -1.08], [2.24, -1.08], [2.12, -1.4]); disc(g, BRASS, 2.45, -1.2, 0.12); disc(g, '#3a2418', 2.45, -1.2, 0.05)
  box(g, INK, 0.94, -0.62, 2.02, 0.17, 0.04); box(g, slide(g, 0, -0.6, 0, -0.48, '#ffe2a0', '#8a5a24'), 0.98, -0.59, 1.94, 0.11, 0.03)
  g.fillStyle = '#efe5d0'; g.font = '700 .19px "Courier Prime", ui-monospace, monospace'; g.textAlign = 'center'; g.fillText('STORES', 1.95, -0.22)
  for (const x of [1.18, 2.72]) for (const y of [-1.62, -0.12]) stud(g, x, y, 0.03)
}
const signArt = (name: string) => sculpt(2.7, 0.9, 110, g => {
  for (const x of [0.2, 2.5]) { line(g, INK, 0.06, [x, 0], [x, 0.3]); line(g, '#c8d0ca', 0.022, [x, 0], [x, 0.3]) }
  box(g, INK, 0.02, 0.24, 2.66, 0.62, 0.05); box(g, slide(g, 0, 0.26, 0, 0.84, '#fff6e2', '#efe5d0', '#b9a888'), 0.07, 0.29, 2.56, 0.52, 0.03)
  g.fillStyle = '#23353a'; g.font = '700 .3px "Courier Prime", ui-monospace, monospace'; g.textAlign = 'center'; g.fillText(name.toUpperCase(), 1.35, 0.59, 2.3)
  g.font = '700 .11px "Courier Prime", ui-monospace, monospace'; g.fillStyle = '#5a6a68'; g.fillText('A TIDEWATER TRUST FACILITY', 1.35, 0.73, 2.2)
  for (const x of [0.15, 2.55]) { stud(g, x, 0.37, 0.022); stud(g, x, 0.73, 0.022) }
})

const PARTS = ['dead', 'lamp', 'valve', 'rotor', 'beam', 'piston', 'lung', 'lever', 'swell', 'shutter', 'gauge', 'needle', 'fluid'] as const
type Part = (typeof PARTS)[number]
/** One moving part per cell, two units across, drawn round its middle. */
const partArt: Record<Part, (g: Pen) => void> = {
  dead: g => { line(g, INK, 0.12, [0, -0.8], [0, -0.4]); poly(g, INK, [-0.62, 0.1], [-0.28, -0.5], [0.28, -0.5], [0.62, 0.1]); poly(g, round(g, -0.5, 0.5, TEAL), [-0.5, 0.03], [-0.22, -0.42], [0.22, -0.42], [0.5, 0.03]); disc(g, INK, 0, 0.16, 0.38, 0.32); disc(g, '#5a4a40', 0, 0.17, 0.29, 0.24) },
  lamp: g => { partArt.dead(g); disc(g, '#fff0c0', 0, 0.17, 0.3, 0.25) },
  valve: g => {
    for (const [c, w] of [[INK, 0.3], [BRASS, 0.18]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, 0.76, 0, 7); g.stroke(); for (let i = 0; i < 5; i++) line(g, c, w * 0.8, [0, 0], [Math.cos(i * 1.257) * 0.76, Math.sin(i * 1.257) * 0.76]) }
    g.strokeStyle = '#ffe9b0'; g.lineWidth = 0.045; g.beginPath(); g.arc(0, 0, 0.8, 0, 7); g.stroke(); disc(g, INK, 0, 0, 0.27); disc(g, ball(g, 0, 0, 0.2, '#fff0c8', '#c8472e'), 0, 0, 0.2)
  },
  rotor: g => { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * 1.047); g.fillStyle = INK; g.beginPath(); g.moveTo(0, -0.12); g.quadraticCurveTo(0.6, -0.6, 0.96, -0.1); g.quadraticCurveTo(0.6, 0.08, 0, 0.16); g.fill(); g.fillStyle = slide(g, 0, -0.4, 0.9, 0.1, '#ffe2a0', BRASS, '#7a4e20'); g.beginPath(); g.moveTo(0.1, -0.1); g.quadraticCurveTo(0.6, -0.48, 0.86, -0.13); g.quadraticCurveTo(0.6, 0, 0.1, 0.06); g.fill(); g.restore() } disc(g, INK, 0, 0, 0.24); disc(g, ball(g, 0, 0, 0.18, '#fff0c8', BRASS), 0, 0, 0.18) },
  // A keel on its back, going up and down as it did before.
  beam: g => {
    const hull = (k: number) => { g.beginPath(); g.moveTo(-0.97 + k, -0.32 + k * 0.5); g.quadraticCurveTo(-0.6, 0.12, 0, 0.18 - k); g.quadraticCurveTo(0.6, 0.12, 0.97 - k, -0.32 + k * 0.5); g.quadraticCurveTo(0.5, -0.12, 0, -0.12 + k); g.quadraticCurveTo(-0.5, -0.12, -0.97 + k, -0.32 + k * 0.5); g.fill() }
    g.fillStyle = INK; hull(0); g.fillStyle = slide(g, 0, -0.2, 0, 0.18, '#e0ac78', '#9a6440', '#4e2c1c'); hull(0.035)
    for (let i = -4; i < 5; i++) line(g, '#4e2c1c', 0.018, [i * 0.16, -0.12], [i * 0.15, 0.1])
    disc(g, INK, 0, 0, 0.1); disc(g, ball(g, 0, 0, 0.07, '#fff0c8', BRASS), 0, 0, 0.07)
  },
  piston: g => { box(g, INK, -0.82, -0.4, 1.64, 0.8, 0.16); box(g, round(g, -0.7, 0.7, BRASS), -0.74, -0.32, 1.48, 0.64, 0.12); for (const y of [-0.12, 0.12]) line(g, INK, 0.07, [-0.7, y], [0.7, y]) },
  lung: g => {
    disc(g, INK, 0, 0.05, 0.72, 0.9); disc(g, ball(g, 0, -0.05, 0.95, '#c8b4e8', '#4a3a78'), 0, 0.05, 0.65, 0.83)
    for (let i = 0; i < 5; i++) { const a = 0.45 + i * 0.56; curve(g, '#e8dcff70', 0.035, [0, -0.7], [Math.cos(a) * 0.3, -0.3], [Math.cos(a) * 0.55, 0.1], [Math.cos(a) * 0.52, 0.05 + Math.sin(a) * 0.66]) }
    disc(g, INK, 0, -0.84, 0.2, 0.12); disc(g, BRASS, 0, -0.85, 0.15, 0.08)
  },
  // Its pivot is in the middle; the hand end is on the right.
  lever: g => { line(g, INK, 0.15, [-0.24, 0.06], [0, 0], [0.6, 0.1], [0.94, 0.3]); line(g, '#8aa49a', 0.085, [-0.24, 0.06], [0, 0], [0.6, 0.1], [0.94, 0.3]); line(g, '#e8f4e8', 0.02, [-0.22, 0.03], [0, -0.03], [0.6, 0.07], [0.92, 0.27]); disc(g, INK, 0, 0, 0.12); disc(g, BRASS, 0, 0, 0.08); line(g, '#a8502e', 0.12, [0.78, 0.2], [0.94, 0.3]) },
  swell: g => { disc(g, INK, 0, 0, 0.9, 0.62); disc(g, slide(g, -0.8, 0, 0.8, 0, '#a8c8bc', '#5a8a80', '#1f3a38'), 0, 0, 0.82, 0.54); for (const x of [-0.4, 0, 0.4]) curve(g, `${INK}50`, 0.04, [x, -0.45], [x * 1.4, -0.15], [x * 1.4, 0.15], [x, 0.45]) },
  shutter: g => { box(g, INK, -1, -1, 2, 2); for (let i = 0; i < 7; i++) box(g, slide(g, 0, -0.96 + i * 0.28, 0, -0.7 + i * 0.28, '#a8b8b4', '#5a6a6a', '#2c383c'), -0.96, -0.96 + i * 0.28, 1.92, 0.25) },
  gauge: g => { disc(g, INK, 0, 0, 0.9); disc(g, slide(g, -0.8, -0.8, 0.8, 0.8, '#ffe2a0', BRASS, '#6e431a'), 0, 0, 0.8); disc(g, INK, 0, 0, 0.64); disc(g, '#fff4dc', 0, 0, 0.58); for (let i = 0; i < 7; i++) { const a = 2.6 + i * 0.68; line(g, i > 4 ? '#c8472e' : '#3a2c28', 0.06, [Math.cos(a) * 0.4, Math.sin(a) * 0.4], [Math.cos(a) * 0.52, Math.sin(a) * 0.52]) } },
  fluid: g => { box(g, slide(g, 0, -1, 0, 1, '#58d8dc', '#1f9fae', '#0f5a70'), -1, -1, 2, 2); line(g, '#e8ffff', 0.12, [-1, -0.98], [1, -0.98]) },
  needle: g => { line(g, '#c8472e', 0.09, [-0.12, 0], [0.46, 0]); disc(g, INK, 0, 0, 0.12) },
}
const lampAt = (i: number): Spot => { const t = [0.05, 0.31, 0.66, 0.93][i]!; const u = 1 - t; const b = (p: number, q: number, r: number, s: number) => u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s; return [b(-2.9, -1.4, 1, 2.95), b(-4.15, -3.75, -3.9, -4.35) + 0.32] }

/**
 * The pumps the tidewrights left, one per chamber. `t` is seconds since it was let run, Infinity if that is long ago and
 * negative while it is dead; `dim` 0 to 1 puts its lamps out again.
 */
export function createPumps(kit: Kit) {
  const { group, glow, flare, emit } = kit
  const parts = kit.stamps(sculpt(PARTS.length * 2, 2, 72, g => PARTS.forEach((name, i) => { g.save(); g.beginPath(); g.rect(i * 2, 0, 2, 2); g.clip(); g.translate(i * 2 + 1, 1); partArt[name](g); g.restore() }), g => { disc(g, '#ffffff', 3, 1.17, 0.3, 0.25); box(g, '#ffffff', PARTS.indexOf('fluid') * 2, 0, 2, 2) }), { columns: PARTS.length, max: 90, layer: 4.1 })
  const part = (name: Part, x: number, y: number, w: number, h = w, pose: { turn?: number; glow?: number; fade?: number } = {}) => parts.put(x, y, w, h, { cell: PARTS.indexOf(name), ...pose })
  const built = new Map<number, { body: Figure; sign: Figure }>()

  /** Everything beside the pipe that moves, by dock. `turns` is how far it has run, `run` 0 to 1 how hard. */
  const moving = (index: number, x: number, y: number, turns: number, run: number, chance: Now['chance']) => {
    const beat = Math.sin(turns * 1.7)
    if (index === 1) part('rotor', x - 1.75, y - 1.62, 1, 1, { turn: turns * 2.2 })
    if (index === 2) {
      const tilt = beat * 0.2
      const reach = Math.sin(tilt) * 0.95
      // Rods first, the beam lies over them.
      for (const s of [-1, 1]) parts.put(x - 1.8 + s * 0.98, y - 2.25 + s * reach * 0.5, 0.15, 2.5, { cell: PARTS.indexOf('shutter') })
      part('beam', x - 1.8, y - 3.1, 3, 3, { turn: tilt })
    }
    if (index === 3) for (const [i, at] of [-2.65, -1.8, -0.95].entries()) {
      const level = 1.75 + Math.sin(turns * 1.7 + i * 2.1) * 0.85
      part('fluid', x + at, y - 0.3 - (level - 0.3) / 2, 0.5, level - 0.3, { glow: 0.04 + run * 0.2, fade: 0.75 })
      part('piston', x + at, y - level, 0.52, 0.42)
      glow(x + at, y - level / 2, 1.1, BRINE, 0.4 * run)
    }
    if (index === 4) for (const s of [-1, 1]) {
      const breath = 1 + Math.sin(turns * 1.1 + (s > 0 ? 0.5 : 0)) * 0.13 * run - (1 - run) * 0.22
      part('lung', x - 1.75 + s * 0.78, y - 1.5, 1.45 * breath, 1.85 * (0.55 + breath * 0.45))
    }
    if (index === 5) {
      part('lever', x - 1.75, y - 2.52, 3.1, 3.1, { turn: 0.35 - run * 0.35 + beat * 0.3 * run })
      if (run === 1 && beat > 0.6 && chance(15)) emit({ kind: 'chip', x: x - 2.72, y: y - 1.25, vx: 0, vy: 1, size: 0.05, life: 0.35, gravity: 14, color: '#a8f0f0' })
    }
  }

  const tallOf = ({ floor, chamber }: Dock) => floor - chamber!.top + 0.12
  const build = (dock: Dock) => {
    const { x, floor, index } = dock
    const tall = tallOf(dock)
    const blank = sculpt(0.1, 0.1, 10, () => {})
    const body = figure(blank, HALF * 2, tall, x, floor - tall / 2, 4, { gloss: 0.7, dim: modest })
    const sign = figure(blank, 2.7, 0.9, 0, 0, 4.2, { gloss: 0.5, dim: modest })
    // Hangs by its left chain, so that is what it turns about.
    sign.mesh.geometry.translate(1.15, -0.45, 0)
    body.mesh.visible = sign.mesh.visible = false
    group.add(body.mesh, sign.mesh)
    kit.later(() => body.wear(sculpt(HALF * 2, tall, 72, bodyArt(index, tall))))
    kit.later(() => sign.wear(signArt(dock.name)))
    const made = { body, sign }
    built.set(index, made)
    return made
  }

  const draw = (dock: Dock, { clock, dt, chance }: Now, t: number, dim = 0) => {
    const { x, floor, index } = dock
    const tall = tallOf(dock)
    const made = built.get(index) ?? build(dock)
    made.body.mesh.position.set(x, tall / 2 - floor, 0)
    made.body.mesh.visible = made.sign.mesh.visible = true
    const run = ease(t, 2.6, 6)
    const turns = t < 0 ? index : t === Infinity ? clock * 1.6 : Math.max(0, t - 2.6) ** 1.3 * 0.9 + index
    moving(index, x, floor, turns, run, chance)

    // The valve, a full turn and a half and then a little back.
    const opened = ease(t, 0.7, 2.2) * 9.6 - ease(t, 2.2, 2.5) * 0.4
    part('valve', x, floor - 2.3, 0.86, 0.86, { turn: t === Infinity ? 9.2 : opened })
    part('gauge', x + 0.62, floor - 3.05, 0.5)
    part('needle', x + 0.62, floor - 3.05, 0.5, 0.5, { turn: 2.6 + run * 2.4 + (run ? Math.sin(clock * 5.3) * 0.08 + Math.sin(clock * 1.7) * 0.2 : 0) })

    // Water going up, a mouthful at a time.
    if (run) for (let i = 0; i < 3; i++) {
      const k = ((t === Infinity ? clock : t) * 0.3 + i / 3) % 1
      const up = k * tall
      if (up > 0.6 && up < tall - 0.7) part('swell', x, floor - up, 0.86 + 0.08 * run, 0.7, { fade: Math.min(1, (up - 0.6) * 2, (tall - 0.7 - up) * 2) })
    }
    if (t > 3 && t < 5.4 && dt && Math.random() < 0.35) emit({ kind: 'chip', x: x + (Math.random() - 0.5) * 0.7, y: floor - 1 - Math.random() * 3, vx: (Math.random() - 0.5) * 3, vy: -1, size: 0.05, life: 0.6, gravity: 16, color: '#a8f0f0' })

    // Lamps, one by one, left to right. Put out, they go the other way.
    let lit = 0
    for (let i = 0; i < 4; i++) {
      const [lx, ly] = lampAt(i)
      const on = ease(t, 2.4 + i * 0.4, 2.65 + i * 0.4) * (1 - ease(dim, (3 - i) * 0.25, (3 - i) * 0.25 + 0.12))
      const sway = Math.sin(clock * 1.3 + i * 1.9) * 0.04 * (run || 0.2)
      part(on > 0.02 ? 'lamp' : 'dead', x + lx, floor + ly + 0.06, 0.72, 0.72, { turn: sway, glow: on * 2.4 })
      if (on) glow(x + lx, floor + ly + 0.15, 2.3, LAMP, 0.6 * on)
      lit += on / 4
    }
    if (lit) flare(x + 0.4, floor - 3.3, 8.5, '#ffb45e', 0.85 * lit)
    glow(x + 1.95, floor - 1.1, 1.6, '#ffc070', 0.7 * lit * ease(t, 5, 5.8))

    // Hangs by one chain until somebody cares.
    const caught = ease(t, 4, 4.35)
    made.sign.mesh.rotation.z = -(1 - caught) * 0.42 + (t > 4.2 && t < 9 ? Math.exp(-(t - 4.2) * 1.2) * Math.sin((t - 4.2) * 7) * 0.09 : 0) + Math.sin(clock * 0.9 + index) * 0.004
    made.sign.mesh.position.set(x + 0.78, 3.35 - floor, 0)

    const up = ease(t, 5, 5.7)
    if (up < 1) parts.put(x + 1.95, floor - 1.5 + 0.46 * (1 - up), 1.5, 0.92 * (1 - up), { cell: PARTS.indexOf('shutter') })
  }

  return {
    draw,
    /** Takes every pump away until it is drawn again: a new lease has yet to find them. */
    clear() { for (const { body, sign } of built.values()) body.mesh.visible = sign.mesh.visible = false },
    /** Paints the first pump not painted yet, down to the one below the last dock reached. Call it while the Bell stands still: it takes a moment. */
    prepare(docks: readonly Dock[]) {
      const next = docks.find((dock, i) => dock.chamber && !built.has(dock.index) && docks[i - 1]?.visited)
      if (next) build(next)
    },
  }
}
