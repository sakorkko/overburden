import { AdditiveBlending, Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { float, max, mx_noise_float, normalize, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl'
import { damp } from '../loop.ts'
import { settings } from '../settings.ts'
import type { PartId } from '../sim/content.ts'
import type { Rig } from '../sim/rig.ts'
import { aim, clock, lamp } from './light.ts'
import { BRASS, INK, TEAL, ball, box, card, disc, figure, line, mixInk, outline, paint, poly, sculpt, slide, type Pen } from './paint.ts'

const PX = 200
type Levels = Rig['levels']
const HALF = Math.PI / 2
/** Where the two jets hang, seen facing right. */
const NOZZLES = [-0.3, 0.27] as const
const SPOTS: Record<PartId, readonly [number, number]> = { drill: [0.62, 0], hull: [0, -0.2], tank: [-0.45, -0.2], hold: [-0.55, 0.14], jets: [0, 0.3], sight: [0.25, -0.45] }

/** A strapped cylinder lying on its side. */
function flask(g: Pen, x: number, y: number, w: number, h: number, tone: string, bands: number) {
  const round = Math.min(w, h) / 2
  box(g, INK, x - 0.02, y - 0.02, w + 0.04, h + 0.04, round + 0.02)
  box(g, w > h ? slide(g, 0, y, 0, y + h, mixInk(tone, '#ffffff', 0.5), tone, mixInk(tone, INK, 0.55)) : slide(g, x, 0, x + w, 0, mixInk(tone, '#ffffff', 0.5), tone, mixInk(tone, INK, 0.55)), x, y, w, h, round)
  for (let i = 1; i <= bands; i++) {
    if (w > h) box(g, INK, x + (w * i) / (bands + 1) - 0.016, y - 0.008, 0.032, h + 0.016)
    else box(g, INK, x - 0.008, y + (h * i) / (bands + 1) - 0.014, w + 0.016, 0.028)
  }
}

/** Fuel rides high on its back, one drawing per level. */
const TANKS: readonly ((g: Pen) => void)[] = [
  g => flask(g, -0.47, -0.25, 0.12, 0.25, BRASS, 1),
  g => { flask(g, -0.55, -0.22, 0.12, 0.24, BRASS, 1); flask(g, -0.44, -0.27, 0.12, 0.27, BRASS, 1) },
  g => flask(g, -0.6, -0.26, 0.36, 0.2, TEAL, 2),
  g => { flask(g, -0.62, -0.17, 0.36, 0.17, TEAL, 2); flask(g, -0.56, -0.36, 0.36, 0.17, TEAL, 2) },
  g => { flask(g, -0.72, -0.36, 0.5, 0.35, BRASS, 3); box(g, INK, -0.6, -0.45, 0.12, 0.09, 0.02); box(g, '#ffdf9a', -0.58, -0.43, 0.08, 0.05, 0.01) },
]

/** What it carries the ore in hangs low behind it. */
const HOLDS: readonly ((g: Pen) => void)[] = [
  g => {
    g.strokeStyle = INK; g.lineWidth = 0.03; g.beginPath(); g.arc(-0.49, 0.08, 0.085, Math.PI, 0); g.stroke()
    poly(g, INK, [-0.61, 0.06], [-0.37, 0.06], [-0.4, 0.27], [-0.58, 0.27]); poly(g, slide(g, -0.6, 0, -0.38, 0, '#e8eeee', '#9fb0b2', '#56676c'), [-0.585, 0.085], [-0.395, 0.085], [-0.42, 0.25], [-0.56, 0.25])
  },
  g => {
    poly(g, INK, [-0.67, 0.03], [-0.36, 0.03], [-0.38, 0.28], [-0.63, 0.28]); poly(g, '#c98f52', [-0.645, 0.055], [-0.37, 0.055], [-0.39, 0.26], [-0.615, 0.26])
    for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) box(g, (i + k) % 2 ? '#f0c484' : '#7c4d28', -0.62 + k * 0.05, 0.065 + i * 0.047, 0.046, 0.034, 0.01)
  },
  g => {
    box(g, INK, -0.7, 0.0, 0.34, 0.29, 0.03); box(g, slide(g, 0, 0, 0, 0.28, '#7fc0b8', '#3a8a8a', '#1a4a50'), -0.68, 0.02, 0.3, 0.25, 0.02)
    box(g, INK, -0.54, 0.03, 0.016, 0.23); for (const x of [-0.65, -0.5]) for (const y of [0.06, 0.1]) box(g, '#12343a', x, y, 0.08, 0.016)
    disc(g, '#ffdf9a', -0.57, 0.17, 0.018); disc(g, '#ffdf9a', -0.495, 0.17, 0.018)
  },
  g => {
    box(g, INK, -0.73, -0.02, 0.38, 0.31, 0.02); box(g, slide(g, 0, 0, 0, 0.28, '#8a98a2', '#566470', '#2a343e'), -0.71, 0.0, 0.34, 0.27, 0.01)
    for (const x of [-0.71, -0.425]) box(g, BRASS, x, 0.0, 0.055, 0.27); box(g, INK, -0.71, 0.075, 0.34, 0.02)
    disc(g, INK, -0.54, 0.165, 0.07); disc(g, '#ffdf9a', -0.54, 0.165, 0.052); line(g, INK, 0.018, [-0.54, 0.165], [-0.51, 0.135])
  },
  g => {
    box(g, INK, -0.86, -0.05, 0.51, 0.34, 0.06); box(g, slide(g, 0, -0.04, 0, 0.27, '#d89a62', '#a4603a', '#5a3020'), -0.84, -0.03, 0.47, 0.3, 0.045)
    box(g, INK, -0.84, 0.065, 0.47, 0.018)
    for (const x of [-0.76, -0.5]) { box(g, INK, x - 0.01, -0.04, 0.065, 0.32); box(g, '#ffdf9a', x, -0.03, 0.045, 0.3) }
    box(g, INK, -0.65, 0.04, 0.1, 0.085, 0.01); box(g, '#fff0c4', -0.635, 0.055, 0.07, 0.055, 0.01)
  },
]

/** One nozzle, its mouth 0.3 below the middle. */
const JETS: readonly ((g: Pen) => void)[] = [
  // The spout of a kettle.
  g => { line(g, INK, 0.11, [-0.02, 0.06], [0.03, 0.16], [0, 0.27]); line(g, '#c98a52', 0.065, [-0.02, 0.07], [0.03, 0.16], [0, 0.26]) },
  g => { poly(g, INK, [-0.06, 0.05], [0.06, 0.05], [0.115, 0.3], [-0.115, 0.3]); poly(g, slide(g, -0.1, 0, 0.1, 0, '#dfe6e2', '#8a9a9a', '#3c4a50'), [-0.045, 0.07], [0.045, 0.07], [0.09, 0.275], [-0.09, 0.275]) },
  g => { for (const x of [-0.065, 0.065]) { poly(g, INK, [x - 0.045, 0.05], [x + 0.045, 0.05], [x + 0.08, 0.31], [x - 0.08, 0.31]); poly(g, slide(g, x - 0.06, 0, x + 0.06, 0, '#dfe6e2', '#8a9a9a', '#3c4a50'), [x - 0.03, 0.07], [x + 0.03, 0.07], [x + 0.055, 0.285], [x - 0.055, 0.285]) } },
  g => {
    poly(g, INK, [-0.09, 0.03], [0.09, 0.03], [0.15, 0.32], [-0.15, 0.32]); poly(g, slide(g, -0.12, 0, 0.12, 0, '#ffd79a', '#c07a42', '#5c3018'), [-0.07, 0.05], [0.07, 0.05], [0.125, 0.295], [-0.125, 0.295])
    for (const [y, w] of [[0.1, 0.1], [0.2, 0.125]] as const) { box(g, INK, -w, y - 0.008, w * 2, 0.05, 0.02); box(g, '#e6eeea', -w + 0.012, y + 0.004, w * 2 - 0.024, 0.026, 0.012) }
  },
  g => {
    g.fillStyle = INK; g.beginPath(); g.moveTo(-0.08, 0.02); g.quadraticCurveTo(-0.08, 0.2, -0.2, 0.35); g.lineTo(0.2, 0.35); g.quadraticCurveTo(0.08, 0.2, 0.08, 0.02); g.fill()
    g.fillStyle = slide(g, -0.16, 0, 0.16, 0, '#fff0c4', BRASS, '#6a431a'); g.beginPath(); g.moveTo(-0.055, 0.04); g.quadraticCurveTo(-0.055, 0.2, -0.155, 0.32); g.lineTo(0.155, 0.32); g.quadraticCurveTo(0.055, 0.2, 0.055, 0.04); g.fill()
    disc(g, '#7ff0e4', 0, 0.32, 0.13, 0.022)
  },
]

/** The hull, drawn facing right around (0, 0). The rig's box reaches 0.4 below. */
function drawHull(g: Pen, levels: Levels) {
  HOLDS[levels.hold]!(g)
  TANKS[levels.tank]!(g)
  for (const x of NOZZLES) { g.save(); g.translate(x, 0); JETS[levels.jets]!(g); g.restore() }

  // A round dome on a short skirt, whatever is bolted to it.
  const [mid, r] = [-0.1, 0.36]
  const dome = (grow: number) => { g.beginPath(); g.arc(0, mid, r + grow, Math.PI, 0); g.lineTo(r + 0.02 + grow, 0.2 + grow); g.lineTo(-r - 0.02 - grow, 0.2 + grow); g.closePath() }
  if (levels.hull === 3) {
    // The keel plate: a steel plough under the whole hull.
    outline(g, slide(g, 0, 0.02, 0, 0.27, '#dfe8e8', '#8c9ea4', '#44525a'), 0.022, [-0.46, 0.05], [0.46, 0.05], [0.53, 0.17], [0.44, 0.26], [-0.44, 0.26], [-0.5, 0.17])
  }
  if (levels.hull === 4) for (const side of [-1, 1]) for (const [y, w] of [[-0.02, 0.1], [0.1, 0.13]] as const) outline(g, slide(g, 0, y - 0.1, 0, y + 0.14, '#fff4dc', '#c8a890', '#6e5058'), 0.02, [side * 0.34, y - 0.1], [side * (0.36 + w), y + 0.03], [side * (0.34 + w), y + 0.12], [side * 0.34, y + 0.1])
  g.fillStyle = INK; dome(0.028); g.fill()
  g.save(); dome(0); g.clip()
  box(g, ball(g, -0.04, -0.14, 0.52, '#fffdf6', '#c2b096'), -0.5, -0.5, 1, 1)
  box(g, slide(g, -0.4, 0, 0.4, 0, '#4fa6a6', '#2a7a80', '#17505a'), -0.5, 0.05, 1, 0.3)
  box(g, INK, -0.5, 0.016, 1, 0.062)
  box(g, slide(g, -0.4, 0, 0.4, 0, '#ffe4a4', BRASS, '#8c5c26'), -0.5, 0.026, 1, 0.042)
  const rivets = (y: number, tone: string) => { for (let x = -0.32; x < 0.34; x += 0.08) { disc(g, INK, x, y, 0.02); disc(g, tone, x - 0.003, y - 0.003, 0.014) } }
  const lame = (inner: number, outer: number, from: string, to: string) => {
    g.beginPath(); g.arc(0, mid, outer, Math.PI, 0); g.arc(0, mid, inner, 0, Math.PI, true); g.closePath()
    g.fillStyle = slide(g, -0.36, -0.4, 0.36, 0, from, to); g.fill()
    g.strokeStyle = INK; g.lineWidth = 0.018; g.stroke()
  }
  if (levels.hull === 0) {
    // One tin sheet with a dent and a patch.
    line(g, '#a8947a', 0.012, [-0.2, -0.42], [-0.22, 0.01]); line(g, '#c86a3a80', 0.02, [-0.31, 0.09], [-0.305, 0.18])
    box(g, '#b0a088', -0.31, -0.12, 0.1, 0.09, 0.01); box(g, '#efe6d4', -0.303, -0.113, 0.086, 0.076, 0.008)
  } else if (levels.hull < 3) {
    rivets(0.12, '#ffdf9a')
    line(g, INK, 0.016, [-0.17, -0.45], [-0.17, 0.02])
    for (let y = -0.36; y < 0; y += 0.075) disc(g, '#8c7a62', -0.205, y, 0.013)
    if (levels.hull === 2) { rivets(0.17, '#ffdf9a'); for (let y = -0.36; y < 0; y += 0.075) disc(g, '#8c7a62', -0.135, y, 0.013); lame(0.33, 0.4, '#e6eeec', '#7c8e92') }
  } else if (levels.hull === 3) {
    lame(0.315, 0.4, '#eef4f2', '#7c8e92')
    for (let a = 0.25; a < 3; a += 0.33) disc(g, '#fff8e4', -0.342 * Math.cos(a), mid - 0.342 * Math.sin(a), 0.014)
  } else {
    // Grown, not built: ribs of shell folded one over the other.
    for (const [k, o] of [[0.29, 0.4], [0.22, 0.305]] as const) lame(k, o, '#fff6e2', '#c09a94')
    for (let a = 0.12; a < 3.1; a += 0.19) line(g, '#8a6468', 0.011, [-0.3 * Math.cos(a), mid - 0.3 * Math.sin(a)], [-0.355 * Math.cos(a), mid - 0.355 * Math.sin(a)])
  }
  g.restore()
  // The porthole, big as a face.
  disc(g, INK, 0.1, -0.13, 0.215)
  disc(g, slide(g, -0.05, -0.33, 0.25, 0.08, '#ffe6a8', BRASS, '#7a4c1c'), 0.1, -0.13, 0.192)
  for (let i = 0; i < 8; i++) disc(g, '#fff0c4', 0.1 + Math.cos(i * 0.785 + 0.39) * 0.166, -0.13 + Math.sin(i * 0.785 + 0.39) * 0.166, 0.013)
  disc(g, INK, 0.1, -0.13, 0.142)
  drawGlass(g)
  if (levels.sight < 2) return
  // Sonar: one dish, then a second one, then a ring with an eye in it that sees the lot.
  const dish = (x: number, y: number, r: number) => {
    line(g, INK, 0.05, [-0.13, -0.42], [x, y]); line(g, '#a8bcb6', 0.026, [-0.13, -0.42], [x, y])
    g.save(); g.translate(x, y); g.rotate(-0.5)
    disc(g, INK, 0, 0, r * 1.25, r * 0.72); disc(g, slide(g, -r, 0, r, 0, '#eafff8', '#6cd0c2', '#256a6e'), 0, 0, r * 1.02, r * 0.5); disc(g, '#ffffff', 0, 0, r * 0.2)
    g.restore()
  }
  if (levels.sight < 4) dish(-0.17, -0.57, levels.sight === 2 ? 0.085 : 0.12)
  if (levels.sight === 3) dish(-0.33, -0.47, 0.075)
  if (levels.sight === 4) {
    line(g, INK, 0.05, [-0.14, -0.42], [-0.17, -0.55]); line(g, '#a8bcb6', 0.026, [-0.14, -0.42], [-0.17, -0.55])
    disc(g, INK, -0.18, -0.66, 0.15); disc(g, BRASS, -0.18, -0.66, 0.128); disc(g, INK, -0.18, -0.66, 0.092); disc(g, ball(g, -0.18, -0.66, 0.08, '#ffffff', '#4fd8cc'), -0.18, -0.66, 0.066)
  }
}

function drawGlass(g: Pen) {
  const fade = g.createRadialGradient(0.12, -0.09, 0.01, 0.1, -0.13, 0.13)
  fade.addColorStop(0, '#ffe9b0'); fade.addColorStop(0.55, '#ff9e3a'); fade.addColorStop(1, '#8a3410')
  disc(g, fade, 0.1, -0.13, 0.125)
  // Somebody is in there.
  g.save(); g.beginPath(); g.arc(0.1, -0.13, 0.125, 0, 7); g.clip()
  disc(g, '#4a1c10', 0.105, -0.1, 0.05); box(g, '#4a1c10', 0.035, -0.055, 0.14, 0.1, 0.045)
  g.restore()
  poly(g, '#ffffffc0', [0.02, -0.19], [0.07, -0.235], [0.105, -0.235], [0.03, -0.15])
}

/** Four frames of the running gear, a quarter of a link further on each. */
function drawTracks(g: Pen) {
  for (let frame = 0; frame < 4; frame++) {
    g.save(); g.translate(frame * 1.1 + 0.55, 0.2)
    box(g, INK, -0.47, -0.135, 0.94, 0.3, 0.145)
    box(g, '#4b5a60', -0.44, -0.108, 0.88, 0.246, 0.12)
    for (let i = -5; i < 6; i++) {
      const x = i * 0.088 + (frame / 4) * 0.088
      if (Math.abs(x) > 0.38) continue
      box(g, '#93a4a4', x - 0.026, 0.108, 0.052, 0.05, 0.012)
      box(g, '#7a8b8d', x - 0.026, -0.122, 0.052, 0.038, 0.01)
    }
    box(g, '#10181c', -0.39, -0.072, 0.78, 0.172, 0.085)
    for (const x of [-0.29, -0.1, 0.1, 0.29]) {
      disc(g, INK, x, 0.015, 0.092)
      disc(g, slide(g, x - 0.06, -0.06, x + 0.06, 0.07, '#ffe2a0', BRASS, '#6a431a'), x, 0.015, 0.076)
      const a = (frame / 4) * HALF
      for (let k = 0; k < 4; k++) line(g, '#5a3514', 0.018, [x, 0.015], [x + Math.cos(a + k * HALF) * 0.062, 0.015 + Math.sin(a + k * HALF) * 0.062])
      disc(g, '#fff0c4', x, 0.015, 0.018)
    }
    g.restore()
  }
}

/** Four frames of the bit turning. It points down from its collar; tin and steel are cones, then come two augers and a thing somebody found. */
function drawBit(g: Pen, level: number) {
  const long = [0.36, 0.41, 0.44, 0.47, 0.5][level]!
  const half = [0.15, 0.165, 0.185, 0.2, 0.2][level]!
  const metal = ['#b4bfc0', '#e4ecee', '#ffc24a', '#8ff0e4', '#b684ff'][level]!
  for (let frame = 0; frame < 4; frame++) {
    g.save(); g.translate(frame + 0.5, 0.08)
    if (level < 2) {
      poly(g, INK, [-half - 0.03, 0.02], [half + 0.03, 0.02], [0.02, long + 0.09], [-0.02, long + 0.09])
      g.save()
      g.beginPath(); g.moveTo(-half, 0.045); g.lineTo(half, 0.045); g.lineTo(0, long + 0.05); g.closePath(); g.clip()
      box(g, slide(g, -half, 0, half, 0, mixInk(metal, '#ffffff', 0.55), metal, mixInk(metal, INK, 0.6)), -half, 0, half * 2, long + 0.1)
      // Flutes climb a quarter pitch from frame to frame.
      for (let k = -1; k < 6; k++) {
        const y = 0.03 + (k + frame / 4) * 0.105
        line(g, mixInk(metal, INK, 0.75), 0.03, [-half, y + 0.075], [half, y])
        line(g, mixInk(metal, '#ffffff', 0.7), 0.012, [-half, y + 0.1], [half, y + 0.025])
      }
      g.restore()
    } else {
      const wide = (y: number) => half * (level === 4 ? 1 - (y / long) ** 2 * 0.75 : 1 - (y / long) * 0.8)
      const core = level === 4 ? '#2a1238' : mixInk(metal, INK, 0.45)
      poly(g, INK, [-half * 0.72, 0], [half * 0.72, 0], [0.02, long + 0.09], [-0.02, long + 0.09])
      poly(g, slide(g, -half * 0.4, 0, half * 0.4, 0, mixInk(core, '#ffffff', 0.35), core), [-half * 0.6, 0], [half * 0.6, 0], [0, long + 0.055])
      const pitch = level === 4 ? 0.12 : 0.1
      for (let k = -1; k < 6; k++) {
        const y = 0.03 + (k + frame / 4) * pitch
        if (y < 0.01 || y > long - 0.03) continue
        const w = wide(y)
        const blade = [[-w, y + 0.045], [w, y - 0.025], [w * 0.94, y + 0.04], [-w * 0.86, y + 0.115]] as const
        outline(g, slide(g, -w, 0, w, 0, '#ffffff', metal, mixInk(metal, INK, level === 3 ? 0.25 : 0.5)), 0.018, ...blade)
        // The found one has teeth.
        if (level === 4) outline(g, '#f4e6ff', 0.012, [w * 0.7, y - 0.012], [w + 0.045, y + 0.055], [w * 0.8, y + 0.04])
      }
    }
    box(g, INK, -half * 0.8, -0.07, half * 1.6, 0.12, 0.025)
    box(g, slide(g, -half, 0, half, 0, '#ffe4a4', BRASS, '#7a4c1c'), -half * 0.68, -0.05, half * 1.36, 0.08, 0.02)
    g.restore()
  }
}

/** The work lamp and what comes after it. A new Bell has only its porthole to see by. */
function drawLamp(g: Pen, level: number) {
  if (!level) return
  const r = 0.07 + level * 0.012
  // Points right; the hinge is at the left end.
  line(g, INK, 0.06, [0.1, 0.3], [0.24, 0.3]); line(g, '#a8bcb6', 0.032, [0.1, 0.3], [0.24, 0.3])
  poly(g, INK, [0.17, 0.3 - r * 0.8], [0.32 + r, 0.3 - r * 1.35], [0.32 + r, 0.3 + r * 1.35], [0.17, 0.3 + r * 0.8])
  poly(g, slide(g, 0, 0.3 - r, 0, 0.3 + r, '#ffe6a8', BRASS, '#7a4c1c'), [0.195, 0.3 - r * 0.55], [0.3 + r, 0.3 - r * 1.05], [0.3 + r, 0.3 + r * 1.05], [0.195, 0.3 + r * 0.55])
  disc(g, '#fff6d8', 0.31 + r, 0.3, 0.032, r * 1.02)
}

/** An ink line round the whole Bell and a soft pale light behind it, so that it stands clear of any wall. */
function drawHalo(g: Pen, hull: HTMLCanvasElement, tracks: HTMLCanvasElement, light: string) {
  const both = () => { g.drawImage(tracks, 0, 0, tracks.width / 4, tracks.height, -0.55, 0.035, 1.1, 0.4); g.drawImage(hull, -1, -1, 2, 2) }
  g.translate(1, 1)
  g.shadowColor = light
  for (const blur of [0.14, 0.05]) { g.shadowBlur = blur * PX; both() }
  g.shadowColor = INK
  g.shadowBlur = 0.03 * PX
  both(); both()
}

export interface Drive {
  facing: number
  grounded: boolean
  thrusting: boolean
  drilling: boolean
  vx: number
  vy: number
}

/** The Bell. `refit` redraws it when a part level changes, so every upgrade shows; `move` animates it. */
export function createBell() {
  const group = new Group()
  /** Everything above the springs. */
  const cab = new Group()
  // Its own lamp cannot reach it, so what lights it is what comes back off the walls ahead.
  const from = normalize(vec3(aim.x.mul(0.55), -0.62, 0.72))
  const back = { from, lamp: max(lamp.w.mul(0.45), 0), steady: true }
  const running = sculpt(4.4, 0.4, PX, drawTracks)
  const tracks = figure(running, 1.1, 0.4, 0, 0.235, 6, { ...back, frames: 4, gloss: 0.5 })
  const empty = sculpt(0.1, 0.1, 10, () => {})
  const hull = figure(empty, 2, 2, 0, 0, 6.1, { ...back, gloss: 0.9 })
  const bit = figure(empty, 1, 1, 0, 0, 5.97, { ...back, frames: 4, gloss: 1.2 })
  const halo = card(paint(2, 2, PX, () => {}), 2, 2, 0, 0, 5.85)
  const eye = figure(empty, 0.6, 0.6, 0, 0, 6.2, { ...back, gloss: 0.5 })
  const arm = new Group()
  const stalk = new Group()
  arm.add(bit.mesh)
  stalk.add(eye.mesh)
  eye.mesh.position.x = 0.2
  bit.mesh.position.y = -0.79
  const ring = card(paint(2, 2, PX, () => {}), 2, 2, 0, 0, 5.84)
  cab.add(halo, ring, arm, hull.mesh, stalk)

  const burn = uniform(0)
  const flameMaterial = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, side: 2, forceSinglePass: true })
  const across = uv().x.sub(0.5).abs().mul(2)
  const down = uv().y.oneMinus()
  const lick = mx_noise_float(vec2(uv().x.mul(5), down.mul(3).sub(clock.mul(11)))).mul(0.35)
  const body = smoothstep(1, 0.1, across.div(float(1).sub(down.mul(0.85)).max(0.05)).add(down.mul(0.35)).add(lick))
  flameMaterial.colorNode = vec3(1, 0.42, 0.12).mul(1.5).add(vec3(0.5, 0.9, 1.5).mul(smoothstep(0.55, 0, down)))
  flameMaterial.opacityNode = body.mul(burn)
  const flames = NOZZLES.map(x => {
    const mesh = new Mesh(new PlaneGeometry(1, 1), flameMaterial)
    mesh.position.x = x
    mesh.renderOrder = 5.8
    cab.add(mesh)
    return mesh
  })
  group.add(tracks.mesh, cab)

  let fitted = ''
  let jets = 0
  let turn = 1
  let bob = 0
  let bobSpeed = 0
  let press = 0
  let pressSpeed = 0
  let rolled = 0
  let bite = 0
  let swing = HALF
  let wasFalling = 0
  let fed = 0
  return {
    group,
    /** Its porthole lights up when ore drops into it, and it sinks a little under the weight. */
    feed() {
      fed = 1
      if (!settings.calm) bobSpeed -= 1.1
    },
    /** It has dropped through and hits the ground. */
    thud() { pressSpeed -= 4.5 },
    /** Whitens all of it by `amount`; `ringed` puts a bright line round it. */
    shine(amount: number, ringed: boolean) {
      hull.flash.value = tracks.flash.value = bit.flash.value = amount
      ring.visible = ringed
    },
    /** Where a part sits, from the middle of the Bell: x to the side it faces, y down. */
    spot: (part: PartId) => SPOTS[part],
    refit(levels: Levels) {
      const key = Object.values(levels).join()
      if (key === fitted) return
      fitted = key
      jets = levels.jets
      const body = sculpt(2, 2, PX, g => { g.translate(1, 1); drawHull(g, levels) }, g => { g.translate(1, 1); disc(g, '#ffffff', 0.1, -0.13, 0.125) })
      hull.wear(body)
      for (const [mesh, light] of [[halo, '#fff0d830'], [ring, '#ffd0a0']] as const) {
        mesh.material.map?.dispose()
        mesh.material.map = paint(2, 2, PX, g => drawHalo(g, body.map.image, running.map.image, light))
      }
      bit.wear(sculpt(4, 1, 160, g => drawBit(g, levels.drill)))
      eye.wear(sculpt(0.6, 0.6, PX, g => drawLamp(g, levels.sight), g => { if (levels.sight) disc(g, '#ffffff', 0.38 + levels.sight * 0.012, 0.3, 0.05, 0.13) }))
    },
    /** `aimAt` is where the drill points: 0 down, π/2 the way the Bell faces, π up. */
    move(drive: Drive, aimAt: number, dt: number, time: number) {
      const { facing, grounded, thrusting, drilling, vx, vy } = drive
      turn = damp(turn, facing, 16, dt)
      // Never edge-on for a whole frame.
      cab.scale.x = Math.abs(turn) < 0.18 ? Math.sign(facing) * 0.18 : turn
      // The hull rides on its springs: landings press it down, falls let it hang.
      const load = grounded ? 0 : Math.max(-0.05, Math.min(0.05, -vy * 0.004)) + 0.03
      if (grounded && wasFalling > 2) {
        bobSpeed -= Math.min(2.6, wasFalling * 0.2)
        pressSpeed -= Math.min(9, wasFalling * 0.75)
      }
      wasFalling = grounded ? 0 : vy
      bobSpeed += ((load - bob) * 190 - bobSpeed * 13) * dt
      bob = Math.max(-0.1, Math.min(0.08, bob + bobSpeed * dt))
      // Its shell gives: flat and wide when it lands, drawn out in a fast fall.
      // In short steps, or the spring runs away when frames are long.
      for (let left = dt; left > 0; left -= 0.008) {
        const step = Math.min(left, 0.008)
        pressSpeed += (((grounded ? 0 : Math.max(0, vy - 6) * 0.014) - press) * 560 - pressSpeed * 24) * step
        press = settings.calm ? 0 : Math.max(-0.24, Math.min(0.13, press + pressSpeed * step))
      }
      const jolt = () => settings.calm ? 0 : (Math.random() - 0.5) * 0.02
      const hum = drilling ? jolt() : Math.sin(time * 2.1) * 0.006
      cab.position.set(drilling ? jolt() : 0, bob + hum + press * 0.35, 0)
      cab.scale.y = 1 + bob * 0.8 + press
      cab.scale.x *= 1 - press * 0.6
      group.rotation.z = damp(group.rotation.z, grounded ? 0 : -vx * 0.035, 10, dt)
      cab.rotation.z = damp(cab.rotation.z, grounded ? -vx * 0.012 : 0, 9, dt)
      if (grounded) rolled += vx * dt * 11
      tracks.frame.value = ((Math.floor(rolled) % 4) + 4) % 4
      if (drilling) bite += dt * 34
      bit.frame.value = 3 - (Math.floor(bite) % 4)
      // Inside the mirrored cab the arm only ever has to know down, forward and up.
      swing = damp(swing, aimAt, 20, dt)
      arm.rotation.z = swing
      const kick = drilling ? Math.sin(time * 70) * 0.018 : 0
      arm.position.set(Math.sin(swing) * (0.05 + kick), 0.06 * Math.sin(swing) - Math.cos(swing) * (0.02 + kick) - 0.06, 0)
      stalk.position.set(0.1, 0.44, 0)
      stalk.rotation.z = damp(stalk.rotation.z, swing < 0.7 ? -0.9 : -0.12, 9, dt)
      eye.glow.value = 2.6 * lamp.value.w
      fed = Math.max(0, fed - dt * 1.5)
      // Its porthole blinks now and then.
      const awake = !settings.calm && Math.min(time % 4.7, time % 7.3) < 0.1 ? 0.15 : 1
      hull.glow.value = 0.75 * awake + Math.sin(time * 3.1) * 0.08 + Math.sin(Math.min(1, fed * 2.5) * Math.PI) * 1.6
      burn.value = damp(burn.value, thrusting ? 1 : 0, thrusting ? 30 : 14, dt)
      for (const mesh of flames) {
        const long = (0.62 + (settings.calm ? 0.06 : Math.random() * 0.12)) * (1 + jets * 0.16) * (0.4 + burn.value * 0.6)
        mesh.scale.set(0.3 + jets * 0.03, long, 1)
        mesh.position.y = -0.24 - long / 2
        mesh.visible = burn.value > 0.03
      }
      return burn.value
    },
  }
}
