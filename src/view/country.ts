import { rng } from '../sim/world.ts'
import { disc, line, poly, slide, type Pen, type Spot } from './paint.ts'

/**
 * Pictures of the country behind the dock. They are not painted in colours but in how each face takes the light, so that one
 * picture does for every hour: `face(l, r, a)` is how much sun it gets from the left and from the right, and how pale it is
 * (0 old hull, 0.5 rust, 1 salt). `scenery.ts` turns that into colour.
 */
export const face = (l: number, r: number, a: number) => `#${[l, r, a].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`
type Rand = () => number

/** Everything is drawn on cards this big, in tiles. The dock is in the middle, and row 0 of the world is at GROUND. */
export const CARD_W = 60
export const CARD_H = 10
export const GROUND = 8.5

/**
 * What was an island: a stack undercut all round where the sea stood, with the old shorelines still white on it.
 * `sea` is how high above its foot the water was.
 */
function island(g: Pen, x: number, foot: number, w: number, h: number, sea: number, rand: Rand) {
  const top = foot - h
  const notch = foot - sea
  const edge = (side: number): Spot[] => {
    const lean = 0.42 + rand() * 0.05
    return [
      [x + side * w * 0.72, foot + 0.12], [x + side * w * 0.52, foot - sea * 0.34], [x + side * w * 0.4, notch + sea * 0.12], [x + side * w * 0.385, notch - sea * 0.08],
      [x + side * w * 0.47, notch - h * 0.1], [x + side * w * 0.485, notch - h * 0.2], [x + side * w * (lean + 0.02), foot - h * 0.62], [x + side * w * lean, foot - h * 0.72],
      [x + side * w * (lean - 0.05), foot - h * 0.76], [x + side * w * (lean - 0.065), top + h * 0.05], [x + side * w * (lean - 0.1), top + rand() * 0.04],
    ]
  }
  const outline = [...edge(-1), ...edge(1).reverse()]
  const across = (a: number, dim = 1) => slide(g, x - w * 0.5, 0, x + w * 0.5, 0, face(dim, 0.08, a), face(0.66 * dim, 0.24 * dim, a), face(0.4 * dim, 0.42 * dim, a), face(0.2 * dim, 0.7 * dim, a), face(0.08, dim, a))
  poly(g, across(0.66), ...outline)
  g.save()
  g.beginPath(); for (const p of outline) g.lineTo(...p); g.clip()
  // Beds of rock, each its own shade.
  for (let y = top + h * 0.1; y < notch - h * 0.06; y += h * (0.06 + rand() * 0.08)) {
    const t = h * (0.02 + rand() * 0.035)
    g.globalAlpha = 0.5
    poly(g, across(rand() < 0.4 ? 0.8 : 0.5, 0.8), [x - w, y], [x + w, y + 0.02], [x + w, y + t], [x - w, y + t * 0.8])
  }
  // Flutes down the cliff: rain that fell while there was rain.
  for (let px = x - w * 0.46; px < x + w * 0.46; px += 0.12 + rand() * 0.22) {
    const from = top + h * (0.08 + rand() * 0.25)
    const deep = 0.03 + rand() * 0.06
    g.globalAlpha = 0.55
    poly(g, face(0.05, 0.05, 0.5), [px, from], [px + deep, from + 0.08], [px + deep * 1.2, notch - h * 0.08], [px - deep * 0.3, notch - h * 0.05])
    g.globalAlpha = 0.35
    line(g, face(1, 0.9, 0.8), 0.018, [px + deep * 1.5, from + 0.06], [px + deep * 1.7, notch - h * 0.1])
  }
  // The notch the waves cut is always in shadow.
  g.globalAlpha = 0.85
  poly(g, face(0.02, 0.02, 0.4), [x - w * 0.6, notch - sea * 0.42], [x + w * 0.6, notch - sea * 0.42], [x + w * 0.6, notch + sea * 0.14], [x - w * 0.6, notch + sea * 0.14])
  g.globalAlpha = 1
  // Shorelines, one for every year or so it took to go.
  for (const [k, a] of [[0.1, 1], [-0.12, 0.8], [-0.36, 0.55], [-0.62, 0.35]] as const) {
    g.globalAlpha = a
    line(g, face(0.95, 0.95, 1), sea * 0.055, ...Array.from({ length: 13 }, (_, i) => [x - w * 0.75 + (i / 12) * w * 1.5, notch - sea * k + Math.sin(i * 1.7 + x) * 0.012] as const))
  }
  g.globalAlpha = 1
  g.restore()
  // Turf that has been dust for longer than there have been people.
  line(g, face(0.95, 0.95, 0.85), 0.035, [x - w * 0.33, top + 0.03], [x - w * 0.1, top + 0.01], [x + w * 0.2, top + 0.02], [x + w * 0.33, top + 0.035])
}

/** A light for ships, on an island. */
function beacon(g: Pen, x: number, y: number, s: number) {
  poly(g, slide(g, x - 0.12 * s, 0, x + 0.12 * s, 0, face(0.9, 0.1, 0.6), face(0.4, 0.4, 0.6), face(0.1, 0.9, 0.6)), [x - 0.13 * s, y], [x - 0.07 * s, y - 0.7 * s], [x + 0.07 * s, y - 0.7 * s], [x + 0.13 * s, y])
  for (const [dy, r] of [[0.72, 0.12], [0.94, 0.09]] as const) line(g, face(0.6, 0.6, 0.55), 0.05 * s, [x - r * s, y - dy * s], [x + r * s, y - dy * s])
  for (const dx of [-0.07, 0.07]) line(g, face(0.4, 0.4, 0.4), 0.025 * s, [x + dx * s, y - 0.72 * s], [x + dx * s, y - 0.94 * s])
  poly(g, face(0.5, 0.5, 0.5), [x - 0.1 * s, y - 0.95 * s], [x, y - 1.12 * s], [x + 0.1 * s, y - 0.95 * s])
}

type Curve = readonly [Spot, Spot, Spot, Spot]
const along = ([a, b, c, d]: Curve, t: number): Spot => {
  const u = 1 - t
  const at = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]
  return [at(0), at(1)]
}
/** Deck line and keel, stern to bow. */
const SHEER: Curve = [[-4.5, -2.9], [-3.9, -0.3], [0.4, -0.35], [5.7, -1.15]]
const KEEL: Curve = [[-4.95, -2.6], [-5.4, 2.6], [2.2, 2.5], [5.75, -1.05]]
/** A point on the hull's side: `u` from stern to bow, `v` from the deck line down to the keel. */
const side = (u: number, v: number): Spot => {
  const [a, b] = [along(SHEER, u), along(KEEL, u)]
  return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v]
}

/**
 * A tidewright ship, ten units long and going down by the bow, the way they all do: grown ribs, planks laid like scales, and a
 * scroll of a stern with a ring for a lamp. `air` lifts its shades, for one that stands further off.
 */
export function ship(g: Pen, x: number, y: number, size: number, lean: number, seed: number, air = 0) {
  const rand = rng(seed)
  const tone = (l: number, r: number, a: number) => face(l * 0.88 + air * 0.2, r * 0.88 + air * 0.2, a * 0.72 + air)
  g.save()
  g.translate(x, y)
  g.rotate(lean)
  g.scale(size, size)
  const rib = (u: number, tall: number, bow: number, wide: number, l: number, r: number) => {
    const [px, py] = side(u, 0.05)
    const [mx, my, tx, ty] = [px + bow * 0.1, py - tall * 0.62, px + bow, py - tall]
    for (const [w, c, dx] of [[wide, tone(l, r, 0.24), 0], [wide * 0.34, tone(0.95, 0.12, 0.4), -wide * 0.32], [wide * 0.34, tone(0.12, 0.95, 0.4), wide * 0.32]] as const) {
      g.strokeStyle = c; g.lineWidth = w
      g.beginPath(); g.moveTo(px + dx, py + 0.2); g.quadraticCurveTo(mx + dx, my, tx + dx * 0.6, ty); g.stroke()
    }
  }
  const height = (u: number) => 1.0 + Math.sin(Math.min(1, u * 1.15) * Math.PI) * 1.7
  // The far side of her first, thin against the sky.
  for (let u = 0.2; u < 0.84; u += 0.068) rib(u + 0.02, height(u) * (0.8 + rand() * 0.12), 0.95, 0.1, 0.3, 0.3)
  // A mast, snapped, still holding on to its yard.
  g.strokeStyle = tone(0.3, 0.45, 0.2); g.lineWidth = 0.17
  g.beginPath(); g.moveTo(...side(0.47, 0.3)); g.quadraticCurveTo(0.1, -2.6, 0.75, -4.3); g.stroke()
  line(g, tone(0.35, 0.5, 0.2), 0.09, [-1.0, -3.0], [2.1, -3.75])
  for (const [a, b] of [[[-1, -3], side(0.3, 0)], [[2.1, -3.75], side(0.78, 0)], [[0.7, -4.2], side(0.92, 0)]] as const) { g.strokeStyle = tone(0.25, 0.3, 0.2); g.lineWidth = 0.03; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo((a[0] + b[0]) / 2 - 0.2, (a[1] + b[1]) / 2 + 0.7, b[0], b[1]); g.stroke() }

  const strip = (v0: number, v1: number, u0 = 0, u1 = 1) => [...Array.from({ length: 25 }, (_, i) => side(u0 + (u1 - u0) * (i / 24), v0)), ...Array.from({ length: 25 }, (_, i) => side(u1 - (u1 - u0) * (i / 24), v1))]
  // What shows inside where planks are gone.
  poly(g, tone(0.02, 0.02, 0.05), ...strip(0, 1))
  for (let u = 0.08; u < 0.95; u += 0.055) line(g, tone(0.2, 0.22, 0.18), 0.09, side(u, 0), side(u, 0.5), side(u, 1))
  // Planks like scales, some missing.
  const rows = 9
  for (let i = rows - 1; i >= 0; i--) {
    const [v0, v1] = [i / rows, (i + 1.15) / rows]
    let u = 0
    while (u < 1) {
      const to = Math.min(1, u + 0.12 + rand() * 0.2)
      const gone = i < 6 && u > 0.12 && rand() < 0.2 - i * 0.015
      if (!gone) {
        const [sx, sy] = side((u + to) / 2, v0)
        const [ex, ey] = side((u + to) / 2, v1)
        const shade = 1 - v0 * 0.75
        const wear = rand() * 0.12
        poly(g, slide(g, sx, sy, ex, ey, tone(0.75 * shade, 0.8 * shade, 0.2 + wear), tone(0.4 * shade, 0.44 * shade, 0.14 + wear), tone(0.14, 0.16, 0.08)), ...strip(v0, v1, u, to))
        line(g, tone(0.9 * shade, 0.95 * shade, 0.42), 0.028, ...Array.from({ length: 7 }, (_, k) => side(u + (to - u) * (k / 6), v0 + 0.012)))
        for (const e of [u + 0.008, to - 0.008]) { const [nx, ny] = side(e, (v0 + v1) / 2); disc(g, tone(0.1, 0.1, 0.1), nx, ny, 0.028) }
      }
      u = to
    }
  }
  // The rail, carved with the one thing they carved most: waves.
  line(g, tone(0.35, 0.4, 0.25), 0.21, ...Array.from({ length: 31 }, (_, i) => side(i / 30, 0.0)))
  line(g, tone(1, 1, 0.5), 0.05, ...Array.from({ length: 31 }, (_, i) => { const [a, b] = side(i / 30, 0); return [a, b - 0.09] as const }))
  for (let i = 1; i < 44; i++) { const [a, b] = side(i / 45, 0.0); g.strokeStyle = tone(0.75, 0.8, 0.45); g.lineWidth = 0.025; g.beginPath(); g.arc(a, b + 0.02, 0.06, Math.PI, Math.PI * 1.9); g.stroke() }
  // Ports, dark for longer than there have been people.
  for (let i = 0; i < 9; i++) { const [a, b] = side(0.17 + i * 0.078, 0.36); disc(g, tone(0.7, 0.75, 0.35), a, b, 0.125); disc(g, tone(0.01, 0.01, 0.02), a + 0.01, b + 0.01, 0.092) }
  // Ribs that outlived the planking.
  for (let u = 0.17; u < 0.86; u += 0.076) rib(u, height(u) * (rand() < 0.2 ? 0.45 : 0.86 + rand() * 0.22), 0.72, 0.17, 0.5, 0.55)
  for (const k of [0.42, 0.74]) { g.strokeStyle = tone(0.5, 0.55, 0.3); g.lineWidth = 0.055; g.beginPath(); for (let u = 0.2; u < 0.72; u += 0.05) { const [a, b] = side(u, 0); g.lineTo(a + 0.72 * k * k, b - height(u) * k) } g.stroke() }
  // The stern: a scroll, with a ring where a lamp hung.
  for (let i = 0; i <= 54; i++) {
    const t = i / 54
    const a = 0.55 + t * 7.6
    const r = 0.86 * (1 - t * 0.86)
    const [px, py] = [-5.12 + Math.cos(a) * r, -3.42 + Math.sin(a) * r * 1.02]
    disc(g, tone(0.72 - t * 0.2, 0.42, 0.24), px, py, 0.21 * (1 - t * 0.55))
  }
  for (let i = 0; i <= 54; i++) {
    const t = i / 54
    const a = 0.55 + t * 7.6
    const r = 0.92 * (1 - t * 0.86)
    disc(g, tone(0.5, 0.95, 0.42), -5.12 + Math.cos(a) * r, -3.42 + Math.sin(a) * r * 1.02, 0.045)
  }
  g.strokeStyle = tone(0.6, 0.6, 0.4); g.lineWidth = 0.06; g.beginPath(); g.arc(-5.12, -2.35, 0.17, 0, 7); g.stroke()
  // Steering oar.
  line(g, tone(0.4, 0.5, 0.2), 0.13, [-3.95, -2.1], [-5.25, 1.1])
  poly(g, tone(0.36, 0.3, 0.12), [-5.05, 0.55], [-5.42, 0.4], [-6.0, 1.7], [-5.95, 2.35], [-5.5, 2.45], [-5.2, 1.9])
  line(g, tone(0.95, 0.4, 0.35), 0.045, [-5.42, 0.42], [-6.0, 1.7], [-5.95, 2.33])
  line(g, tone(0.12, 0.12, 0.1), 0.04, [-5.25, 0.7], [-5.6, 2.25])
  g.restore()
}

/** Another leaseholder's dock, far off: a crane, a tank and a lamp. */
export function outpost(g: Pen, x: number, y: number, s: number) {
  const dark = face(0.12, 0.14, 0.22)
  line(g, dark, 0.055 * s, [x, y], [x, y - 1.15 * s], [x + 0.62 * s, y - 1.15 * s])
  line(g, dark, 0.03 * s, [x, y - 0.75 * s], [x + 0.34 * s, y - 1.14 * s])
  line(g, dark, 0.02 * s, [x + 0.56 * s, y - 1.15 * s], [x + 0.56 * s, y - 0.92 * s])
  poly(g, face(0.45, 0.4, 0.5), [x + 0.75 * s, y], [x + 0.75 * s, y - 0.34 * s], [x + 0.86 * s, y - 0.46 * s], [x + 1.3 * s, y - 0.46 * s], [x + 1.41 * s, y - 0.34 * s], [x + 1.41 * s, y])
}

/** Long low swells of the sea floor. `top` is their row on the card. */
function floor(g: Pen, top: number, rough: number, pale: number, seed: number) {
  const crest = Array.from({ length: 121 }, (_, i) => [(i / 120) * CARD_W, top + (Math.sin(i * 0.31 + seed) * 0.5 + Math.sin(i * 0.83 + seed * 2) * 0.24 + Math.sin(i * 2.1 + seed) * 0.08) * rough] as const)
  poly(g, slide(g, 0, top - rough, 0, top + 1.7, face(0.72, 0.72, pale), face(0.55, 0.55, pale - 0.08), face(0.4, 0.4, pale - 0.16)), ...crest, [CARD_W, CARD_H], [0, CARD_H])
  line(g, face(0.95, 0.95, pale + 0.12), 0.03, ...crest)
}

/** Ripples the last tide left, wider apart the nearer they are. */
function ripples(g: Pen, from: number, to: number, n: number, pale: number, rand: Rand) {
  for (let i = 0; i < n; i++) {
    const k = rand()
    const y = from + (to - from) * k * k
    const x = rand() * CARD_W
    const long = (0.5 + rand() * 1.8) * (0.4 + k)
    const bend = (rand() - 0.5) * 0.05
    g.globalAlpha = 0.25 + rand() * 0.35
    g.lineWidth = 0.018 + k * 0.03
    for (const [c, dy] of [[face(0.12, 0.12, pale - 0.15), 0.03], [face(1, 1, pale + 0.2), 0]] as const) { g.strokeStyle = c; g.beginPath(); g.moveTo(x, y + dy); g.quadraticCurveTo(x + long / 2, y + bend + dy, x + long, y + dy); g.stroke() }
  }
  g.globalAlpha = 1
}

function stone(g: Pen, x: number, y: number, r: number) {
  g.globalAlpha = 0.6; disc(g, face(0.02, 0.02, 0.4), x, y + r * 0.42, r * 1.25, r * 0.26); g.globalAlpha = 1
  disc(g, slide(g, x - r, y - r, x + r, y + r * 0.4, face(0.95, 0.3, 0.6), face(0.4, 0.4, 0.52), face(0.15, 0.85, 0.5)), x, y, r, r * 0.66)
  disc(g, face(0.9, 0.9, 0.72), x, y - r * 0.4, r * 0.5, r * 0.13)
}

/** The far row: islands on the horizon, a fleet between them, other people's docks. */
export function farCountry(g: Pen) {
  const rand = rng(77)
  const foot = GROUND - 2.02
  for (const [x, w, h] of [[5, 5.5, 1.5], [12.5, 3.4, 2.1], [18.4, 6.2, 1.7], [24.2, 1.5, 1.2], [31.3, 2.6, 2.9], [35.2, 1.1, 1.5], [45.4, 5.4, 2.3], [49.6, 1.3, 1.7], [55.5, 6.8, 1.6]] as const) island(g, x, foot, w, h, 0.36, rand)
  beacon(g, 45.9, foot - 2.28, 0.62)
  for (const [x, s] of [[2.2, 0.13], [9.4, 0.17], [15.6, 0.12], [27.6, 0.16], [39.4, 0.2], [42.1, 0.12], [52.4, 0.17]] as const) ship(g, x, foot + 0.02, s, 0.3, Math.round(x * 10), 0.2)
  for (const { x, s } of FAR_DOCKS) outpost(g, x, foot + 0.12, s)
  floor(g, foot + 0.06, 0.05, 0.62, 3)
  ripples(g, foot + 0.1, foot + 1, 130, 0.62, rand)
}
/** The middle row. */
export function midCountry(g: Pen) {
  const rand = rng(41)
  const foot = GROUND - 1.42
  island(g, 8.2, foot, 4.6, 3.3, 0.5, rand)
  ship(g, 21.5, foot + 0.12, 0.36, 0.3, 12, 0.08)
  ship(g, 47.6, foot + 0.16, 0.42, 0.29, 31, 0.08)
  for (const { x, s } of MID_DOCKS) outpost(g, x, foot + 0.1, s)
  floor(g, foot, 0.1, 0.54, 11)
  ripples(g, foot + 0.12, foot + 1.3, 150, 0.54, rand)
  for (let i = 0; i < 40; i++) stone(g, rand() * CARD_W, foot + 0.12 + rand() * 0.6, 0.03 + rand() ** 3 * 0.12)
}
/** The near row: one great ship on either side, and the ground the dock stands on. */
export function nearCountry(g: Pen) {
  const rand = rng(5)
  const foot = GROUND - 0.72
  ship(g, 14.2, foot + 0.05, 0.86, 0.29, 77)
  ship(g, 44.9, foot + 0.02, 0.94, 0.3, 9)
  floor(g, foot, 0.14, 0.46, 23)
  ripples(g, foot + 0.12, foot + 1.2, 190, 0.46, rand)
  for (let i = 0; i < 70; i++) stone(g, rand() * CARD_W, foot + 0.15 + rand() * 0.62, 0.04 + rand() ** 3 * 0.24)
}

/** Where the other docks are, and so where their lamps are, and after the best ending their wells. */
export const FAR_DOCKS = [{ x: 3.8, s: 0.3 }, { x: 14.6, s: 0.34 }, { x: 21.4, s: 0.3 }, { x: 28.9, s: 0.34 }, { x: 36.8, s: 0.36 }, { x: 40.9, s: 0.3 }, { x: 51.2, s: 0.34 }, { x: 57, s: 0.3 }] as const
/** Wells nobody has put a dock at, close by. */
export const NEAR_WELLS = [{ x: 9.6, s: 1.15 }, { x: 22.3, s: 1.05 }, { x: 39.6, s: 0.72 }] as const
export const MID_DOCKS = [{ x: 3.2, s: 0.62 }, { x: 27.4, s: 0.58 }, { x: 38.6, s: 0.62 }, { x: 54.8, s: 0.62 }] as const

/** Lamps in red, wells in green, the light on the island in blue: all on their own card, so that each can be lit by itself. */
export const lights = (docks: readonly { x: number; s: number }[], foot: number, { lamps = true, old = false } = {}) => (g: Pen) => {
  const halo = (x: number, y: number, r: number, rgb: string) => {
    const fade = g.createRadialGradient(x, y, 0, x, y, r)
    fade.addColorStop(0, `rgba(${rgb},1)`); fade.addColorStop(0.09, `rgba(${rgb},.95)`); fade.addColorStop(0.16, `rgba(${rgb},.3)`); fade.addColorStop(1, `rgba(${rgb},0)`)
    g.fillStyle = fade
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  g.fillStyle = '#000000'
  g.fillRect(0, 0, CARD_W, CARD_H)
  g.globalCompositeOperation = 'lighter'
  for (const { x, s } of docks) {
    if (lamps) {
      halo(x + 0.56 * s, foot - 0.88 * s, 1.05 * s + 0.1, '255,0,0')
      halo(x + 1.1 * s, foot - 0.2 * s, 0.6 * s, '150,0,0')
    }
    // A well: light coming up out of the ground.
    const [wx, high, wide] = [x + 0.35 * s, 1 + 3.4 * s, 0.12 + 0.62 * s]
    const well = g.createLinearGradient(0, foot - high, 0, foot + 0.05)
    well.addColorStop(0, 'rgba(0,255,0,0)'); well.addColorStop(0.55, 'rgba(0,230,0,.28)'); well.addColorStop(1, 'rgba(0,230,0,.85)')
    poly(g, well, [wx - wide, foot - high], [wx + wide, foot - high], [wx + wide * 0.35, foot + 0.05], [wx - wide * 0.35, foot + 0.05])
    halo(wx, foot, 0.4 + 1.7 * s, '0,255,0')
  }
  if (old) halo(45.9, GROUND - 2.02 - 2.28 - 0.83 * 0.62, 1.2, '0,0,255')
}
