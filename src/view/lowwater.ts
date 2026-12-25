import { Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { abs, positionGeometry, sin, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl'
import { settings } from '../settings.ts'
import { DOCK_X } from '../sim/content.ts'
import type { Lease } from '../sim/lease.ts'
import { T, at } from '../sim/world.ts'
import type { Kit, Now } from './kit.ts'
import { ambient, curls, here, lightAt, sunlight } from './light.ts'
import { BRASS, INK, LAMP, TEAL, ball, box, disc, figure, line, mixInk, paint, poly, sculpt, slide, type Pen, type Spot } from './paint.ts'
import { sky } from './sky.ts'

const TIN = '#8d9a98'
const RUST = '#a5522c'
const PAPER = '#efe5d0'
const FONT = '"Courier Prime", ui-monospace, monospace'

/** Two strokes: ink, and the thing itself with a light edge. */
const beam = (g: Pen, color: string, w: number, ...points: Spot[]) => {
  line(g, INK, w + 0.07, ...points)
  line(g, color, w, ...points)
  line(g, mixInk(color, '#ffffff', 0.4), w * 0.22, ...points.map(([x, y]) => [x - w * 0.22, y - w * 0.22] as const))
}
const rivets = (g: Pen, x0: number, y0: number, x1: number, y1: number, n: number, r = 0.026) => {
  for (let i = 0; i < n; i++) {
    const [x, y] = [x0 + ((x1 - x0) * i) / (n - 1), y0 + ((y1 - y0) * i) / (n - 1)]
    disc(g, INK, x + 0.006, y + 0.01, r * 1.35); disc(g, '#dfe4dc', x, y, r)
  }
}
/** Rust running down from a point. */
const weep = (g: Pen, x: number, y: number, long: number, w: number) => {
  const fade = g.createLinearGradient(0, y, 0, y + long)
  fade.addColorStop(0, `${RUST}c0`); fade.addColorStop(1, `${RUST}00`)
  poly(g, fade, [x - w, y], [x + w, y], [x + w * 0.4, y + long], [x - w * 0.3, y + long])
}
/** A lattice of angle iron between two rails. */
const lattice = (g: Pen, color: string, a: Spot, b: Spot, half: number, n: number) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const long = Math.hypot(dx, dy)
  const [nx, ny] = [(-dy / long) * half, (dx / long) * half]
  const at = (t: number, s: number): Spot => [a[0] + dx * t + nx * s, a[1] + dy * t + ny * s]
  for (let i = 0; i < n; i++) for (const s of [1, -1]) { line(g, INK, 0.085, at(i / n, s), at((i + 1) / n, -s)); line(g, mixInk(color, INK, 0.25), 0.04, at(i / n, s), at((i + 1) / n, -s)) }
  for (const s of [1, -1]) beam(g, color, 0.085, at(0, s), at(1, s))
  for (let i = 0; i <= n; i++) for (const s of [1, -1]) { const [x, y] = at(i / n, s); disc(g, INK, x, y, 0.034); disc(g, '#dfe4dc', x, y, 0.022) }
}

/** The crane. 6 x 6.6, its mast standing at x = 1.2 on the bottom edge. */
const craneArt = (g: Pen) => {
  const foot = 6.6
  // Stays first, they run behind.
  for (const [a, b] of [[[1.2, 0.2], [5.55, 1.18]], [[1.2, 0.2], [3.5, 1.2]], [[1.2, 0.2], [0.18, 1.2]]] as const) { line(g, INK, 0.055, a, b); line(g, '#9aa39c', 0.022, a, b) }
  poly(g, INK, [0.42, foot], [0.74, foot - 0.42], [1.66, foot - 0.42], [1.98, foot]); poly(g, slide(g, 0, foot - 0.4, 0, foot, '#a9b2ae', '#59666a'), [0.52, foot], [0.79, foot - 0.36], [1.61, foot - 0.36], [1.88, foot])
  rivets(g, 0.86, foot - 0.12, 1.54, foot - 0.12, 4)
  lattice(g, TEAL, [1.2, foot - 0.4], [1.2, 0.28], 0.23, 10)
  lattice(g, TEAL, [0.2, 1.28], [5.6, 1.28], 0.14, 13)
  // Paint has let go here and there.
  for (const [x, y, w, h] of [[1.0, 4.2, 0.06, 0.5], [1.4, 2.6, 0.06, 0.7], [2.6, 1.13, 0.5, 0.05], [4.3, 1.4, 0.6, 0.05]] as const) box(g, RUST, x - w / 2, y, w, h, 0.02)
  // The counterweight is a crate of something nobody claimed.
  box(g, INK, -0.02 + 0.03, 1.4, 0.62, 0.62, 0.04); box(g, slide(g, 0, 1.4, 0.6, 2, '#b98a58', '#8a5a34', '#5a3420'), 0.06, 1.45, 0.52, 0.52, 0.02); line(g, '#5a3420', 0.03, [0.08, 1.71], [0.56, 1.71]); line(g, INK, 0.04, [0.32, 1.28], [0.32, 1.45])
  disc(g, INK, 1.2, 0.24, 0.19); disc(g, ball(g, 1.2, 0.24, 0.15, '#ffe2a0', BRASS), 1.2, 0.24, 0.14); disc(g, INK, 1.2, 0.24, 0.045)
  // Winch, and the hose on its reel.
  disc(g, INK, 1.2, 4.55, 0.43); disc(g, slide(g, 0.8, 4.2, 1.6, 5, '#d88a5a', '#a8502e', '#5c2618'), 1.2, 4.55, 0.38)
  for (const r of [0.31, 0.25, 0.19]) { g.strokeStyle = '#5c2618'; g.lineWidth = 0.022; g.beginPath(); g.arc(1.2, 4.55, r, 0, 7); g.stroke() }
  disc(g, INK, 1.2, 4.55, 0.13); disc(g, BRASS, 1.2, 4.55, 0.09)
  for (const [c, w] of [[INK, 0.15], ['#b4552f', 0.09], ['#e8976a', 0.022]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(1.5, 4.78); g.bezierCurveTo(2.2, 5.3, 1.6, 6.3, 2.3, 6.46); g.stroke() }
  // Fall block over the deck.
  for (const x of [3.86, 4.02]) line(g, INK, 0.035, [x, 1.4], [x, 2.62])
  box(g, INK, 3.74, 2.56, 0.4, 0.4, 0.08); box(g, slide(g, 3.74, 0, 4.14, 0, '#ffd98a', BRASS, '#7a4e20'), 3.78, 2.6, 0.32, 0.32, 0.06); disc(g, INK, 3.94, 2.76, 0.07)
  for (const [c, w] of [[INK, 0.13], ['#c8d0ca', 0.065]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(3.94, 2.95); g.lineTo(3.94, 3.12); g.arc(3.94, 3.26, 0.14, -1.4, 2.5); g.stroke() }
}
/** The printed sign, hung by its top edge. 2.9 x 0.95 */
const signArt = (g: Pen) => {
  for (const x of [0.3, 2.6]) { line(g, INK, 0.05, [x, 0], [x, 0.26]); line(g, '#9aa39c', 0.02, [x, 0], [x, 0.26]) }
  box(g, INK, 0.03, 0.2, 2.84, 0.72, 0.05)
  box(g, slide(g, 0, 0.2, 0, 0.9, '#fff6e2', PAPER, '#cdbd9e'), 0.08, 0.25, 2.74, 0.62, 0.03)
  g.strokeStyle = TEAL; g.lineWidth = 0.025; g.strokeRect(0.15, 0.31, 2.6, 0.5)
  g.fillStyle = '#23353a'; g.font = `700 .33px ${FONT}`; g.textAlign = 'center'
  g.fillText('LOW WATER DOCK', 1.45, 0.61, 2.4)
  g.font = `700 .125px ${FONT}`; g.fillStyle = '#5a6a68'
  g.fillText('TIDEWATER TRUST. SEABEDS LET.', 1.45, 0.755, 2.3)
  weep(g, 0.3, 0.3, 0.5, 0.03); weep(g, 2.6, 0.3, 0.42, 0.03)
  rivets(g, 0.14, 0.3, 0.14, 0.82, 2, 0.02); rivets(g, 2.76, 0.3, 2.76, 0.82, 2, 0.02)
}
const lanternArt = sculpt(0.7, 0.9, 130, g => {
  line(g, INK, 0.05, [0.35, 0], [0.35, 0.3])
  poly(g, INK, [0.05, 0.62], [0.2, 0.24], [0.5, 0.24], [0.65, 0.62]); poly(g, slide(g, 0.1, 0, 0.6, 0, '#7fb0aa', TEAL, '#123a40'), [0.11, 0.58], [0.23, 0.28], [0.47, 0.28], [0.59, 0.58])
  disc(g, INK, 0.35, 0.62, 0.2, 0.15); disc(g, '#fff0c0', 0.35, 0.63, 0.15, 0.115)
}, g => disc(g, '#ffffff', 0.35, 0.63, 0.16, 0.12))

/** The deck. 4.4 x 0.62 */
const deckArt = (g: Pen) => {
  for (const x of [0.02, 4.02]) { box(g, INK, x, 0.05, 0.36, 0.5, 0.1); box(g, slide(g, x, 0, x + 0.36, 0, '#7a4a34', '#54301f', '#2c1810'), x + 0.04, 0.09, 0.28, 0.42, 0.07) }
  box(g, INK, 0.08, 0, 4.24, 0.42, 0.05)
  box(g, slide(g, 0, 0, 0, 0.4, '#b4c0ba', '#657a78', '#2c4145'), 0.12, 0.04, 4.16, 0.33, 0.03)
  for (let i = 0; i < 11; i++) poly(g, '#e8a83a', [i * 0.38 + 0.2, 0.05], [i * 0.38 + 0.38, 0.05], [i * 0.38 + 0.29, 0.16], [i * 0.38 + 0.11, 0.16])
  for (const x of [0.9, 2.3, 3.5]) weep(g, x, 0.18, 0.19, 0.05)
  rivets(g, 0.28, 0.28, 4.12, 0.28, 10, 0.03)
}

const HUT = { w: 5.6, h: 4.6 }
/** Where the glass is on the hut's picture. */
const PANE = { x: 0.98, y: 2.28, w: 1.72, h: 1.06 }
/** Dispatch: half a drum of corrugated steel on two floats, patched, wired and lived in. */
const hutArt = (g: Pen) => {
  const base = 3.98
  // Two floats, which on dry land is somebody's joke or somebody's hope.
  for (const x of [0.5, 3.3]) { box(g, INK, x, base - 0.04, 1.75, 0.6, 0.27); box(g, slide(g, 0, base, 0, base + 0.55, '#d8784a', '#a04a2c', '#4e2016'), x + 0.05, base + 0.01, 1.65, 0.5, 0.23); for (const k of [0.45, 1.2]) box(g, '#4e2016', x + k, base + 0.01, 0.06, 0.5) }
  // The drum.
  const shape = (k: number) => {
    g.beginPath()
    g.moveTo(0.22 - k, base + k); g.lineTo(0.22 - k, 2.45)
    g.bezierCurveTo(0.22 - k, 1.5 - k, 0.72, 1.24 - k, 1.4, 1.24 - k); g.lineTo(4.1, 1.24 - k)
    g.bezierCurveTo(4.8, 1.24 - k, 5.3 + k, 1.5 - k, 5.3 + k, 2.45); g.lineTo(5.3 + k, base + k); g.closePath()
  }
  g.fillStyle = INK; shape(0.06); g.fill()
  g.save(); shape(0); g.clip()
  box(g, slide(g, 0, 1.2, 0, base, '#f4ecd8', '#d9ccb0', '#a8967a', '#6d5b4a'), 0, 1, 6, 3.2)
  for (let x = 0.3; x < 5.3; x += 0.15) { line(g, '#7a6a5478', 0.035, [x, 1.2], [x, base]); line(g, '#fffaf070', 0.03, [x + 0.055, 1.2], [x + 0.055, base]) }
  // Teal to the knees, and where it has worn off.
  box(g, slide(g, 0, 3.3, 0, base, '#4b8f8e', '#2a666a', '#153c42'), 0, 3.42, 6, 0.7)
  line(g, INK, 0.03, [0, 3.42], [6, 3.42])
  for (let x = 0.3; x < 5.3; x += 0.15) line(g, '#0c2a3060', 0.03, [x, 3.42], [x, base])
  // A patch from another hut.
  g.save(); g.translate(3.32, 1.42); g.rotate(-0.03); box(g, INK, 0, 0, 0.84, 0.6, 0.02); box(g, slide(g, 0, 0, 0.8, 0.6, '#c98a62', '#9a5a3c', '#6e3a28'), 0.03, 0.03, 0.78, 0.54, 0.01); rivets(g, 0.08, 0.08, 0.76, 0.08, 4, 0.02); rivets(g, 0.08, 0.52, 0.76, 0.52, 4, 0.02); g.restore()
  for (const [x, y, l] of [[0.7, 1.6, 0.8], [3.02, 1.3, 1.3], [4.75, 1.7, 1.2], [2.0, 3.45, 0.4]] as const) weep(g, x, y, l, 0.05)
  g.restore()
  for (const x of [0.32, 2.98, 5.2]) { box(g, INK, x - 0.055, x === 2.98 ? 1.2 : 2.1, 0.11, base - (x === 2.98 ? 1.2 : 2.1)); box(g, slide(g, x - 0.04, 0, x + 0.04, 0, '#c8d0ca', TIN, '#4c5a5c'), x - 0.035, x === 2.98 ? 1.22 : 2.12, 0.07, base - (x === 2.98 ? 1.24 : 2.14)); rivets(g, x, 2.25, x, 3.85, 9, 0.018) }
  // The window. What is behind it is a picture of its own.
  const { x, y, w, h } = PANE
  box(g, INK, x - 0.17, y - 0.17, w + 0.34, h + 0.36, 0.09); box(g, slide(g, 0, y - 0.15, 0, y + h + 0.15, '#ffe2a0', BRASS, '#7a4a1c'), x - 0.12, y - 0.12, w + 0.24, h + 0.24, 0.07); box(g, INK, x - 0.03, y - 0.03, w + 0.06, h + 0.06, 0.03)
  rivets(g, x - 0.07, y - 0.07, x + w + 0.07, y - 0.07, 9, 0.02); rivets(g, x - 0.07, y + h + 0.07, x + w + 0.07, y + h + 0.07, 9, 0.02)
  box(g, INK, x - 0.26, y + h + 0.12, w + 0.52, 0.13, 0.03); box(g, '#b8c0b8', x - 0.22, y + h + 0.145, w + 0.44, 0.06, 0.02)
  // An awning, for the rain.
  poly(g, INK, [x - 0.3, y - 0.02], [x - 0.16, y - 0.36], [x + w + 0.16, y - 0.36], [x + w + 0.3, y - 0.02])
  for (let i = 0; i < 8; i++) { const t = (k: number, s: number) => x - (s ? 0.25 : 0.13) + ((w + (s ? 0.5 : 0.26)) * k) / 8; poly(g, i % 2 ? '#efe5d0' : '#2f7a7c', [t(i, 0), y - 0.32], [t(i + 1, 0), y - 0.32], [t(i + 1, 1), y - 0.06], [t(i, 1), y - 0.06]) }
  // The way in: an old hatch with a wheel on it.
  box(g, INK, 3.5, 2.28, 1.2, 1.72, 0.5); box(g, slide(g, 3.5, 2.3, 4.7, 4, '#ffdc98', BRASS, '#6e431a'), 3.55, 2.33, 1.1, 1.62, 0.46); box(g, INK, 3.66, 2.44, 0.88, 1.5, 0.38)
  box(g, slide(g, 3.6, 2.5, 4.6, 3.9, '#6aa3a0', '#2f6d70', '#143c42'), 3.7, 2.48, 0.8, 1.44, 0.35)
  g.strokeStyle = INK; g.lineWidth = 0.12; g.beginPath(); g.arc(4.1, 3.26, 0.2, 0, 7); g.stroke(); g.strokeStyle = '#ffd98a'; g.lineWidth = 0.055; g.beginPath(); g.arc(4.1, 3.26, 0.2, 0, 7); g.stroke()
  for (let i = 0; i < 3; i++) line(g, '#ffd98a', 0.045, [4.1 - Math.cos(i * 1.05) * 0.2, 3.26 - Math.sin(i * 1.05) * 0.2], [4.1 + Math.cos(i * 1.05) * 0.2, 3.26 + Math.sin(i * 1.05) * 0.2])
  disc(g, INK, 4.1, 2.74, 0.13); disc(g, ball(g, 4.1, 2.74, 0.1, '#ffe9b0', '#d8862a'), 4.1, 2.74, 0.095)
  g.fillStyle = '#23353a'; g.font = `700 .2px ${FONT}`; g.textAlign = 'center'; g.fillText('DISPATCH', 4.1, 2.18)
  // On the roof: the stove's pipe, a horn that says everything twice, the aerial.
  line(g, INK, 0.21, [1.25, 1.3], [1.25, 0.62]); line(g, slide(g, 1.17, 0, 1.33, 0, '#a8b0aa', '#59666a', '#2c383c'), 0.13, [1.25, 1.3], [1.25, 0.62]); poly(g, INK, [1.02, 0.6], [1.25, 0.38], [1.48, 0.6]); poly(g, '#7d8a88', [1.1, 0.57], [1.25, 0.43], [1.4, 0.57])
  line(g, INK, 0.07, [2.42, 1.26], [2.42, 0.95]); poly(g, INK, [2.3, 0.87], [2.3, 1.03], [2.86, 1.24], [2.86, 0.66]); poly(g, slide(g, 0, 0.7, 0, 1.2, '#d6ddd6', '#7d8a88', '#3f4c50'), [2.35, 0.91], [2.35, 0.99], [2.81, 1.17], [2.81, 0.73])
  for (const [c, w] of [[INK, 0.075], ['#9aa39c', 0.03]] as const) { line(g, c, w, [4.35, 1.3], [4.35, 0.05]); for (const [dy, half] of [[0.12, 0.2], [0.34, 0.3], [0.56, 0.2]] as const) line(g, c, w * 0.75, [4.35 - half, dy], [4.35 + half, dy]) }
  line(g, INK, 0.018, [4.35, 0.1], [5.1, 1.7]); line(g, INK, 0.018, [4.35, 0.1], [3.4, 1.3])
}

/** What can be seen of the one lit room: a stove with a kettle, the set, a calendar with a boat on it. */
const roomArt = (g: Pen) => {
  const { w, h } = PANE
  const warm = g.createRadialGradient(0.95, 0.2, 0.05, 0.95, 0.3, 1.25)
  warm.addColorStop(0, '#ffe9b4'); warm.addColorStop(0.45, '#e8a552'); warm.addColorStop(1, '#6e3318')
  g.fillStyle = warm; g.fillRect(0, 0, w, h)
  for (let x = 0.08; x < w; x += 0.13) line(g, '#8a481f38', 0.012, [x, 0], [x, h])
  // The bulb.
  line(g, '#4a2412', 0.016, [0.95, 0], [0.95, 0.13]); disc(g, '#fffbe6', 0.95, 0.17, 0.045)
  // Stove, pipe, and a day's worth of water.
  line(g, '#2a1510', 0.09, [0.25, 0.42], [0.25, 0]); box(g, '#2a1510', 0.06, 0.55, 0.4, 0.51, 0.06); box(g, '#4a2a20', 0.09, 0.58, 0.34, 0.06, 0.02); box(g, '#ff8a30', 0.14, 0.72, 0.24, 0.13, 0.03); for (let i = 0; i < 4; i++) line(g, '#2a1510', 0.018, [0.17 + i * 0.06, 0.72], [0.17 + i * 0.06, 0.85])
  disc(g, '#3c6f70', 0.28, 0.47, 0.105, 0.085); line(g, '#3c6f70', 0.035, [0.36, 0.46], [0.44, 0.38]); g.strokeStyle = '#3c6f70'; g.lineWidth = 0.02; g.beginPath(); g.arc(0.28, 0.41, 0.09, Math.PI, 0); g.stroke(); disc(g, '#a8d8d0', 0.25, 0.44, 0.022)
  // The calendar. The only blue thing on the plain.
  box(g, '#5a2c16', 1.32, 0.13, 0.31, 0.43); box(g, '#fff8ea', 1.335, 0.145, 0.28, 0.4); box(g, '#3f9ed8', 1.35, 0.165, 0.25, 0.2); box(g, '#1f6cb0', 1.35, 0.29, 0.25, 0.075); poly(g, '#ffffff', [1.47, 0.18], [1.47, 0.28], [1.56, 0.28]); poly(g, '#c8472e', [1.41, 0.29], [1.56, 0.29], [1.53, 0.325], [1.44, 0.325])
  for (let i = 0; i < 12; i++) box(g, '#8a7a68', 1.36 + (i % 4) * 0.062, 0.4 + Math.floor(i / 4) * 0.045, 0.035, 0.022)
  // The desk and the set.
  box(g, '#43200f', 0.6, 0.86, 1.2, 0.3); box(g, '#7a4020', 0.6, 0.85, 1.2, 0.035)
  box(g, '#2c4a48', 1.22, 0.58, 0.42, 0.28, 0.03); disc(g, '#ffd98a', 1.32, 0.68, 0.055); for (const x of [1.44, 1.52, 1.6]) disc(g, '#c8d0ca', x, 0.67, 0.022); line(g, '#ffb347', 0.014, [1.32, 0.68], [1.35, 0.645]); box(g, '#162a2a', 1.41, 0.74, 0.2, 0.07)
  line(g, '#1a0e0a', 0.02, [1.1, 0.86], [1.12, 0.7]); disc(g, '#1a0e0a', 1.12, 0.67, 0.035, 0.045)
}
/** Whoever is on the radio, from behind the light: a back, a chair, a pair of headphones. 0.8 x 0.95 */
const quillArt = (g: Pen) => {
  const dark = '#2e150e'
  box(g, '#1c0c08', 0.08, 0.45, 0.075, 0.5, 0.03); box(g, '#1c0c08', 0.08, 0.72, 0.42, 0.06, 0.02)
  g.fillStyle = dark; g.beginPath(); g.moveTo(0.13, 0.95); g.bezierCurveTo(0.1, 0.55, 0.16, 0.42, 0.34, 0.4); g.bezierCurveTo(0.52, 0.4, 0.56, 0.52, 0.57, 0.66); g.lineTo(0.72, 0.72); g.lineTo(0.71, 0.79); g.lineTo(0.52, 0.8); g.lineTo(0.52, 0.95); g.fill()
  disc(g, dark, 0.38, 0.27, 0.135, 0.15)
  g.strokeStyle = '#8a4a24'; g.lineWidth = 0.028; g.beginPath(); g.arc(0.38, 0.25, 0.155, Math.PI * 1.05, Math.PI * 1.9); g.stroke(); disc(g, '#8a4a24', 0.36, 0.29, 0.05, 0.065); line(g, '#8a4a24', 0.018, [0.4, 0.33], [0.5, 0.37])
}

/** Things that stand about on the ground: cells of 1.4 tiles, standing on the bottom edge. */
const CLUTTER = ['crates', 'butt', 'bits', 'anchor', 'bollard', 'pipes', 'chair', 'scope'] as const
const cluttered: Record<(typeof CLUTTER)[number], (g: Pen) => void> = {
  crates: g => {
    for (const [x, y, s, c] of [[0.08, 0.78, 0.6, '#9a6a3e'], [0.72, 0.86, 0.52, TEAL], [0.26, 0.26, 0.5, '#b88a54']] as const) {
      box(g, INK, x - 0.03, y - 0.03, s + 0.06, s + 0.06, 0.03); box(g, slide(g, x, y, x + s, y + s, mixInk(c, '#ffffff', 0.35), c, mixInk(c, INK, 0.45)), x, y, s, s, 0.02)
      for (const k of [0.33, 0.66]) line(g, mixInk(c, INK, 0.5), 0.022, [x + 0.03, y + s * k], [x + s - 0.03, y + s * k])
      for (const k of [0.09, 0.91]) box(g, mixInk(c, INK, 0.3), x + s * k - 0.035, y, 0.07, s)
    }
  },
  // One kettle a day, under seal.
  butt: g => {
    box(g, INK, 0.28, 0.26, 0.82, 1.12, 0.16); box(g, slide(g, 0.3, 0, 1.1, 0, '#a8d0cc', '#4b8f8e', '#1c4a50'), 0.33, 0.31, 0.72, 1.02, 0.13); for (const y of [0.5, 1.06]) { box(g, INK, 0.26, y, 0.86, 0.11); box(g, TIN, 0.28, y + 0.025, 0.82, 0.05) }
    box(g, INK, 1.02, 0.86, 0.26, 0.1, 0.03); box(g, BRASS, 1.04, 0.875, 0.22, 0.06, 0.02); line(g, BRASS, 0.05, [1.22, 0.92], [1.22, 1.02])
    box(g, PAPER, 0.44, 0.66, 0.46, 0.32); g.fillStyle = '#23353a'; g.font = `700 .13px ${FONT}`; g.textAlign = 'center'; g.fillText('WATER', 0.67, 0.79, 0.4); g.font = `700 .085px ${FONT}`; g.fillText('1 KETTLE', 0.67, 0.91, 0.4)
  },
  bits: g => {
    box(g, INK, 0.1, 1.16, 1.2, 0.24, 0.03); box(g, slide(g, 0, 1.16, 0, 1.4, '#b98a58', '#6e4426'), 0.13, 1.19, 1.14, 0.18, 0.02)
    for (const [x, s] of [[0.36, 0.95], [0.72, 1.1], [1.06, 0.82]] as const) { poly(g, INK, [x - 0.19 * s, 1.2], [x + 0.19 * s, 1.2], [x + 0.02, 1.16 - 0.82 * s], [x - 0.02, 1.16 - 0.82 * s]); poly(g, slide(g, x - 0.16, 0, x + 0.16, 0, '#eef2ec', '#9aa6a4', '#444f54'), [x - 0.145 * s, 1.17], [x + 0.145 * s, 1.17], [x, 1.2 - 0.76 * s]); for (let i = 0; i < 4; i++) { const k = i / 5; line(g, '#39464a', 0.028, [x - 0.145 * s * (1 - k), 1.14 - k * 0.72 * s], [x + 0.13 * s * (1 - k), 1.04 - k * 0.72 * s]) } }
  },
  // Theirs. It was on the plot when the dock was put up, and too heavy to move.
  anchor: g => {
    g.translate(0.7, 0.72); g.rotate(-0.5)
    for (const [c, w] of [[INK, 0.24], ['#7a5a4a', 0.14], ['#b08a70', 0.035]] as const) { line(g, c, w, [0, -0.5], [0, 0.42]); g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0.02, 0.44, 0.35, Math.PI - 0.35); g.stroke(); g.lineWidth = w * 0.7; g.beginPath(); g.arc(0, -0.6, 0.11, 0, 7); g.stroke() }
    for (const s of [-1, 1]) { g.strokeStyle = INK; g.lineWidth = 0.13; g.beginPath(); g.arc(s * 0.5, 0.04, 0.12, 0, 5); g.stroke(); g.strokeStyle = '#8a6a56'; g.lineWidth = 0.07; g.beginPath(); g.arc(s * 0.5, 0.04, 0.12, 0, 5); g.stroke() }
  },
  bollard: g => {
    poly(g, INK, [0.4, 1.4], [0.46, 0.7], [0.94, 0.7], [1, 1.4]); poly(g, slide(g, 0.4, 0, 1, 0, '#7d8a88', '#4a5a5c', '#1f2c30'), [0.46, 1.38], [0.51, 0.75], [0.89, 0.75], [0.94, 1.38]); disc(g, INK, 0.7, 0.7, 0.35, 0.15); disc(g, slide(g, 0.4, 0, 1, 0, '#a8b4b0', '#6a7a7a', '#2c3a3e'), 0.7, 0.69, 0.3, 0.11)
    for (const y of [0.92, 1.01, 1.1]) { line(g, INK, 0.12, [0.42, y], [0.98, y + 0.03]); line(g, '#c8a06a', 0.07, [0.44, y], [0.96, y + 0.03]) }
    g.strokeStyle = INK; g.lineWidth = 0.1; g.beginPath(); g.moveTo(0.95, 1.13); g.quadraticCurveTo(1.16, 1.34, 1.38, 1.34); g.stroke(); g.strokeStyle = '#c8a06a'; g.lineWidth = 0.055; g.stroke()
  },
  pipes: g => { for (const [x, y] of [[0.25, 1.2], [0.66, 1.2], [1.07, 1.2], [0.45, 0.86], [0.87, 0.86]] as const) { disc(g, INK, x, y, 0.21); disc(g, slide(g, x - 0.2, y - 0.2, x + 0.2, y + 0.2, '#d8a07a', '#9a5a3c', '#4e2a1c'), x, y, 0.17); disc(g, '#1a0e0c', x, y, 0.1) } },
  // The view, by the day.
  chair: g => {
    for (const [a, b] of [[[0.2, 1.36], [1.0, 0.42]], [[1.18, 1.36], [0.42, 0.9]], [[0.3, 1.36], [0.6, 0.96]]] as const) { line(g, INK, 0.1, a, b); line(g, '#b98a58', 0.05, a, b) }
    const canvas = [[0.98, 0.4], [1.08, 0.46], [0.74, 1.08], [0.38, 1.0], [0.4, 0.92], [0.68, 0.94]] as const
    line(g, INK, 0.07, ...canvas, canvas[0]); poly(g, '#efe5d0', ...canvas); for (const k of [0.15, 0.45, 0.75]) line(g, '#c8472e', 0.06, [1.02 - k * 0.32, 0.46 + k * 0.62], [1.03 - k * 0.3 + 0.03, 0.5 + k * 0.62])
  },
  scope: g => {
    line(g, INK, 0.16, [0.7, 1.4], [0.7, 0.6]); line(g, TIN, 0.09, [0.7, 1.4], [0.7, 0.6]); box(g, INK, 0.44, 1.26, 0.52, 0.14, 0.04); box(g, TIN, 0.47, 1.29, 0.46, 0.08, 0.02)
    g.translate(0.7, 0.5); g.rotate(-0.12); box(g, INK, -0.42, -0.16, 0.84, 0.32, 0.12); box(g, slide(g, 0, -0.12, 0, 0.12, '#ffdf9a', BRASS, '#6e431a'), -0.38, -0.12, 0.76, 0.24, 0.09); box(g, INK, 0.36, -0.2, 0.14, 0.4, 0.04); box(g, '#8fd0e0', 0.45, -0.13, 0.04, 0.26); box(g, PAPER, -0.16, -0.06, 0.24, 0.12)
  },
}
const clutterArt = (g: Pen) => CLUTTER.forEach((name, i) => { g.save(); g.translate(i * 1.4, 0); cluttered[name](g); g.restore() })

/** What the plain looks like the autumn after. 3 x 2.6 */
const noticeArt = (g: Pen) => {
  for (const x of [0.5, 2.5]) { line(g, INK, 0.17, [x, 0.3], [x + 0.03, 2.6]); line(g, '#a88a68', 0.1, [x, 0.3], [x + 0.03, 2.6]) }
  g.save(); g.translate(1.5, 0.95); g.rotate(-0.025)
  box(g, INK, -1.4, -0.82, 2.8, 1.52, 0.05); box(g, slide(g, 0, -0.8, 0, 0.7, '#fffaf0', PAPER, '#c9bca4'), -1.34, -0.76, 2.68, 1.4, 0.03)
  box(g, TEAL, -1.34, -0.76, 2.68, 0.3)
  g.textAlign = 'center'; g.fillStyle = PAPER; g.font = `700 .2px ${FONT}`; g.fillText('TIDEWATER TRUST', 0, -0.55, 2.4)
  g.fillStyle = '#2c2430'; g.font = `700 .44px ${FONT}`; g.fillText('NO SWIMMING', 0, -0.02, 2.45)
  g.font = `700 .15px ${FONT}`; g.fillText('By order. This sea is closed', 0, 0.25, 2.4); g.fillText('until further notice.', 0, 0.42, 2.4)
  for (const [x, y] of [[-1.24, -0.62], [1.24, -0.62], [-1.24, 0.54], [1.24, 0.54]] as const) { disc(g, INK, x, y, 0.045); disc(g, '#dfe4dc', x, y, 0.028); if (y > 0) weep(g, x, y, 0.1, 0.03) }
  g.restore()
}

/** What the end of a lease leaves lying about the dock. */
interface Weather {
  /** Rows the floating things stand higher than the ground, below 0 on the sea. */
  lift: number
  /** 0 to 1: the notice board and what holidaymakers left. */
  autumn: number
  quiet: boolean
  salt: number
}

/** Low Water Dock: the Trust's cheap steel, and the one lit window for miles. Returns what draws it each frame. */
export function lowWater(kit: Kit) {
  const { group, glow, emit, stamps } = kit
  const root = new Group()
  /** What floats, once there is something to float on. */
  const rafts = [new Group(), new Group()] as const
  root.add(...rafts)
  group.add(root)
  const [deckRaft, hutRaft] = rafts

  const crane = figure(sculpt(6, 6.6, 110, craneArt), 6, 6.6, DOCK_X - 3 + 1.8, -3.3 + 0.02, 3, { gloss: 0.5 })
  const sign = new Group()
  const board = figure(sculpt(2.9, 0.95, 120, signArt), 2.9, 0.95, 0, 0.475, 3.1, { gloss: 0.4 })
  sign.add(board.mesh)
  sign.position.set(DOCK_X - 1.35, 5.18, 0)
  const lantern = new Group()
  const lamp = figure(lanternArt, 0.7, 0.9, 0, 0.45, 3.2, { gloss: 0.8 })
  lantern.add(lamp.mesh)
  lantern.position.set(DOCK_X + 1.12, 5.2, 0)
  root.add(crane.mesh, sign, lantern)
  deckRaft.add(figure(sculpt(4.4, 0.62, 120, deckArt), 4.4, 0.62, DOCK_X, 0.27, 4, { gloss: 0.8 }).mesh)

  const hutX = DOCK_X + 5.75
  const [left, top] = [hutX - HUT.w / 2, -HUT.h + 0.03]
  const inPane = (x: number, y: number) => [left + PANE.x + x, top + PANE.y + y] as const
  const hut = figure(sculpt(HUT.w, HUT.h, 120, hutArt, g => { disc(g, '#ffffff', 4.1, 2.74, 0.1) }), HUT.w, HUT.h, hutX, top + HUT.h / 2, 3, { gloss: 0.5 })
  const all = (g: Pen) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 9, 9) }
  const room = figure(sculpt(PANE.w, PANE.h, 190, roomArt, all), PANE.w, PANE.h, ...inPane(PANE.w / 2, PANE.h / 2), 3.02)
  const quill = figure(sculpt(0.8, 0.95, 190, quillArt, all), 0.8, 0.95, ...inPane(0.95, 0.62), 3.04)
  const glass = figure(sculpt(PANE.w, PANE.h, 120, g => {
    line(g, INK, 0.07, [PANE.w / 2 + 0.12, 0], [PANE.w / 2 + 0.12, PANE.h]); line(g, BRASS, 0.035, [PANE.w / 2 + 0.12, 0], [PANE.w / 2 + 0.12, PANE.h])
    g.globalAlpha = 0.16; poly(g, '#ffffff', [0.1, 0], [0.5, 0], [0.06, PANE.h], [0, PANE.h], [0, 0.4]); poly(g, '#ffffff', [1.3, 0], [1.45, 0], [1.02, PANE.h], [0.9, PANE.h])
  }), PANE.w, PANE.h, ...inPane(PANE.w / 2, PANE.h / 2), 3.06)
  hutRaft.add(hut.mesh, room.mesh, quill.mesh, glass.mesh)

  // The Trust's pennant, on the aerial.
  const calm = uniform(0)
  const cloth = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: 2 })
  const along = uv().x
  const flap = sin(along.mul(7).sub(sky.wind.mul(6.5))).mul(0.6).add(sin(along.mul(12).sub(sky.wind.mul(10.3))).mul(0.25))
  const flag = texture(paint(1.2, 0.5, 90, g => { poly(g, INK, [0, 0.02], [1.18, 0.25], [0, 0.48]); poly(g, '#2f7a7c', [0.02, 0.06], [1.08, 0.25], [0.02, 0.44]); disc(g, PAPER, 0.24, 0.25, 0.1); line(g, '#23353a', 0.03, [0.17, 0.25], [0.31, 0.25]) }))
  cloth.positionNode = vec3(positionGeometry.x.mul(calm.oneMinus().mul(0.75).add(0.25)), positionGeometry.y.add(flap.mul(along).mul(0.13).mul(calm.oneMinus())).sub(along.mul(along).mul(calm.mul(0.75).add(0.05))), 0)
  cloth.colorNode = flag.rgb.mul(ambient.mul(1.2).add(sunlight.mul(flap.mul(0.22).add(0.72))).add(lightAt().rgb.mul(0.6)))
  cloth.opacityNode = flag.a
  const pennant = new Mesh(new PlaneGeometry(1.2, 0.5, 14, 1).translate(0.6, 0, 0), cloth)
  pennant.renderOrder = 3.1
  pennant.position.set(left + 4.36, -top - 0.24, 0)
  hutRaft.add(pennant)

  // What the sea left on the ground it stood on.
  const salted = uniform(0)
  const deep = here.y.sub(curls(vec2(here.x.mul(1.4), 3)).mul(0.16)).sub(curls(vec2(here.x.mul(5), 9)).mul(0.05))
  const plates = smoothstep(0.02, 0.09, abs(sin(here.x.mul(2.1).add(curls(here.mul(3)).mul(2)))))
  const crust = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
  crust.colorNode = sunlight.mul(0.62).add(ambient).add(lightAt().rgb.mul(0.7)).mul(plates.mul(0.22).add(0.78)).mul(vec3(0.97, 0.95, 0.94))
  crust.opacityNode = salted.mul(smoothstep(0.1, 0.02, deep)).mul(smoothstep(0.3, 0.5, kit.field.shapeAt(here.add(vec2(0, 0.25))).r))
  const bed = new Mesh(new PlaneGeometry(64, 0.7), crust)
  bed.position.set(DOCK_X, -0.25, 0)
  bed.renderOrder = 2.9
  root.add(bed)

  const things = stamps(sculpt(CLUTTER.length * 1.4, 1.4, 110, clutterArt), { columns: CLUTTER.length, max: 20, layer: 3.3 })
  const standing = [[DOCK_X + 9.15, 'crates'], [DOCK_X + 10.6, 'butt'], [DOCK_X - 4.3, 'bits'], [DOCK_X - 6.1, 'anchor'], [DOCK_X - 8.4, 'pipes'], [DOCK_X + 12.4, 'bollard'], [DOCK_X - 11, 'bollard']] as const
  let notice: ReturnType<typeof figure> | undefined
  let puff = 0

  return (lease: Lease, { dt }: Now, { lift, autumn, quiet, salt }: Weather) => {
    const t = sky.wind.value
    const gust = quiet ? 0 : Math.sin(t * 0.7) * 0.5 + Math.sin(t * 1.9) * 0.3
    sign.rotation.z = gust * 0.018
    lantern.rotation.z = gust * 0.06 + (quiet ? 0 : Math.sin(t * 2.3) * 0.02)
    calm.value = quiet ? 1 : 0
    const afloat = lift < 0 ? 1 : 0
    rafts.forEach((raft, i) => {
      raft.position.y = -lift + afloat * Math.sin(t * 1.1 + i * 2) * 0.06
      // Turned about its own middle, not about the edge of the world.
      const turn = afloat * Math.sin(t * 0.83 + i * 1.7) * 0.012
      const middle = i ? hutX : DOCK_X
      raft.rotation.z = turn
      raft.position.x = middle - middle * Math.cos(turn)
      raft.position.y -= middle * Math.sin(turn)
    })
    // It leans in to say something, and sits back.
    const talking = lease.radio.now?.from === 'Quill'
    quill.mesh.position.x = left + PANE.x + 0.93 + Math.sin(t * 0.37) * 0.015 + (talking ? 0.035 : 0)
    quill.mesh.position.y = -(top + PANE.y + 0.62) + Math.sin(t * 1.3) * 0.004 + (talking ? Math.sin(t * 7) * 0.004 : 0)
    quill.mesh.rotation.z = Math.sin(t * 0.37) * 0.015 - (talking ? 0.05 : 0)
    const dark = 0.35 + sky.lamps.value * 0.65
    const flicker = settings.calm ? 0.95 : 0.94 + Math.sin(t * 9.1) * 0.03 + Math.sin(t * 23) * 0.02
    room.glow.value = 0.5 + dark * 0.6 * flicker
    quill.glow.value = 0.5
    hut.glow.value = quiet ? 0.15 : 0.8 + dark * 1.8
    // After a shut door there is one light on, and it is not outside.
    const outside = quiet ? 0 : dark * flicker
    lamp.glow.value = quiet ? 0.1 : 0.9 + dark * 2.6 * flicker
    const ground = -lift
    glow(left + PANE.x + 0.9, top + PANE.y + 0.6 - ground, 3.2, '#ffb45e', 0.75 * (dark - 0.2) * flicker)
    glow(left + PANE.x + 0.9, 0.2 - ground, 2.2, '#ffa24a', 0.55 * dark)
    glow(left + 4.1, top + 2.8 - ground, 1.7, LAMP, 0.45 * outside)
    glow(DOCK_X + 1.12, -4.5, 4.6, LAMP, 0.85 * outside)
    glow(DOCK_X + 1.6, -0.4, 3.2, LAMP, 0.35 * outside)

    puff -= dt
    if (dt && puff < 0) {
      puff = 0.42
      emit({ kind: 'dust', x: left + 1.25, y: top + 0.35 - ground, vx: quiet ? 0.05 : 0.55 + gust * 0.4, vy: -0.75, size: 0.17, life: 3.2, color: '#b8a89c' })
    }
    salted.value = salt
    bed.visible = salt > 0
    const { tiles } = lease.dive.world
    if (autumn < 0.5) for (const [x, name] of standing) if (tiles[at(Math.floor(x), 0)] !== T.EMPTY && lift >= 0) things.put(x, -0.68, 1.4, 1.4, { cell: CLUTTER.indexOf(name) })
    if (autumn > 0 && !notice) {
      notice = figure(sculpt(3, 2.6, 120, noticeArt), 3, 2.6, DOCK_X - 6.6, -1.28, 3.2, { gloss: 0.3 })
      root.add(notice.mesh)
    }
    if (notice) {
      notice.mesh.visible = autumn > 0
      notice.fade.value = autumn
    }
    if (autumn > 0) for (const [x, name] of [[DOCK_X + 9.6, 'chair'], [DOCK_X + 11, 'chair'], [DOCK_X - 9.6, 'scope']] as const) things.put(x, -0.66, 1.4, 1.4, { cell: CLUTTER.indexOf(name), fade: autumn })
  }
}
