import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Scene } from 'three/webgpu'
import { attribute, float, mix, positionGeometry, smoothstep, step, texture, varying, vec2, vec3 } from 'three/tsl'
import type { Ruin } from '../sim/ground.ts'
import { rng } from '../sim/world.ts'
import { FAR, type Field } from './field.ts'
import { behind, bite, here } from './light.ts'
import { INK, box, disc, line, paint, poly, slide, type Pen } from './paint.ts'

/** The sheet, in tiles, and how finely it is painted: scenery in the back row may be a little soft. */
const WIDE = 30
const HIGH = 17
const PX = 56
/** Where each picture lies on the sheet: x, y, w, h in tiles. A `ship` is painted bow right, on an even keel. */
const CELLS = {
  shell: [0, 0, 9, 9], gullet: [9.5, 0, 9, 6], pump: [19, 0, 5, 4], rib: [24.5, 0, 1, 5], joist: [26, 0, 1, 1], pipe: [26, 1.5, 3, 1], flange: [26, 3, 1, 1],
  ship: [0, 9.5, 20, 7],
} as const

const TAU = Math.PI * 2

/** Half of a giant's shell, sawn open: walls curling in to a heart, and the chambers it left behind as it grew. */
function shell(g: Pen) {
  g.translate(4.5, 4.5)
  const at = (a: number, k = 1) => { const r = 0.93 * Math.exp(a * 0.105) * k; return [Math.cos(a) * r, Math.sin(a) * r] as const }
  // It grows on past the edge of the sheet, so no corridor of it is left bare.
  const end = TAU * 3.4
  box(g, '#3b5a54', -4.5, -4.5, 9, 9)
  // Mother of pearl, paler towards the outer wall of each turn.
  for (let a = 0; a < end; a += 0.05) for (const [k, c] of [[0.58, '#4a6e66'], [0.72, '#648a7c'], [0.85, '#86a992'], [0.94, '#a5c2a4']] as const) {
    const [x, y] = at(a, k)
    disc(g, `${c}90`, x, y, 0.13 * Math.exp(a * 0.085))
  }
  // The walls between its chambers all bow the same way.
  for (let a = 0.8; a < end - 0.3; a += 0.27) {
    const steps = Array.from({ length: 9 }, (_, i) => at(a - Math.sin((i / 8) * Math.PI) * 0.17, 0.52 + (i / 8) * 0.48))
    line(g, '#1d3431', 0.045 * Math.exp(a * 0.05), ...steps)
    line(g, '#d2e4c8', 0.02 * Math.exp(a * 0.05), ...steps.map(([x, y]) => [x + 0.03, y + 0.03] as const))
  }
  const wall = Array.from({ length: 340 }, (_, i) => at((i / 339) * end))
  line(g, '#152926', 0.3, ...wall)
  line(g, '#a9c4aa', 0.13, ...wall)
  line(g, '#e6ead0', 0.035, ...wall.map(([x, y]) => [x - 0.03, y - 0.03] as const))
  disc(g, '#152926', 0, 0, 0.62); disc(g, '#e6d8c0', 0, 0, 0.52); disc(g, '#fff4e0', -0.14, -0.16, 0.2)
}

/** The inside of a hull: strakes of plating drawing together at the bow, two rows of ports, a tangle hanging from the deck. */
function ship(g: Pen) {
  const rand = rng(12)
  const draw = (x: number, k: number) => { const pinch = Math.max(0, (x - 13) / 7) ** 1.8; return 0.15 + (k * (1 - pinch * 0.62) + pinch * 0.12) * 6.7 }
  const strake = (k: number) => Array.from({ length: 41 }, (_, i) => [i / 2, draw(i / 2, k)] as const)
  poly(g, slide(g, 0, 0, 0, 7, '#3a2e30', '#4b3a36', '#2c2428'), ...strake(0), ...strake(1).reverse())
  for (let row = 0; row < 7; row++) {
    const [top, low] = [strake(row / 7), strake((row + 1) / 7)]
    poly(g, ['#6a4a3a50', '#3c4a5050', '#7a523c50'][row % 3]!, ...top, ...low.reverse())
    line(g, '#17121a', 0.07, ...top)
    line(g, '#8d6e5c', 0.022, ...top.map(([x, y]) => [x, y + 0.055] as const))
    for (let x = 0.3 + rand(); x < 20; x += 1.6 + rand() * 1.8) line(g, '#17121a', 0.05, [x, draw(x, row / 7)], [x, draw(x, (row + 1) / 7)])
    for (let x = 0.2; x < 19.8; x += 0.4) disc(g, '#a08470', x, draw(x, row / 7) + 0.15, 0.028)
  }
  // Lamps nobody has lit since, one row to a deck.
  for (const [k, r] of [[0.24, 0.42], [0.76, 0.3]] as const) for (let x = 1.6; x < 16.5; x += 3) {
    const y = draw(x, k)
    disc(g, INK, x, y, r + 0.09); disc(g, '#9a7850', x, y, r + 0.03); disc(g, '#1a2a33', x, y, r - 0.07)
    poly(g, '#5d8a9058', [x - r * 0.6, y - r * 0.1], [x - r * 0.05, y - r * 0.68], [x + r * 0.2, y - r * 0.62], [x - r * 0.45, y + r * 0.2])
    for (let i = 0; i < 8; i++) disc(g, '#cba878', x + Math.cos(i * 0.785) * (r - 0.02), y + Math.sin(i * 0.785) * (r - 0.02), 0.026)
  }
  for (let x = 0.8; x < 17; x += 1.3 + rand() * 1.6) {
    const long = 0.4 + rand() * 0.9
    line(g, '#120e14', 0.04, [x, draw(x, 0)], [x + 0.1, draw(x, 0) + long * 0.6], [x, draw(x, 0) + long])
  }
}

/** One frame of a hull, kneed at the top and the bottom. */
function rib(g: Pen) {
  poly(g, '#17121a', [0.02, 0], [0.98, 0], [0.72, 0.6], [0.7, 4.4], [0.98, 5], [0.02, 5], [0.3, 4.4], [0.28, 0.6])
  poly(g, slide(g, 0.3, 0, 0.7, 0, '#a3866e', '#6f5648', '#3f3230'), [0.1, 0], [0.9, 0], [0.65, 0.64], [0.64, 4.36], [0.9, 5], [0.1, 5], [0.36, 4.36], [0.35, 0.64])
  for (const y of [1.05, 2.05, 3.05, 4.05]) { disc(g, '#17121a', 0.5, y, 0.12); disc(g, '#2a2226', 0.5, y, 0.095) }
  line(g, '#c4a68a', 0.03, [0.38, 0.66], [0.39, 4.34])
}

/** A length of pipe seen from the inside: round, seamed, streaked with what ran through it. */
function pipe(g: Pen) {
  const rand = rng(5)
  box(g, slide(g, 0, 0, 0, 1, '#0c1e2c', '#1f4350', '#3d7078', '#4c848a', '#2b5561', '#0c1e2c'), 0, 0, 3, 1)
  for (let i = 0; i < 16; i++) { const y = 0.15 + rand() * 0.7; const x = rand() * 2.4; line(g, i % 3 ? '#0c1e2c50' : '#86b8b050', 0.02 + rand() * 0.03, [x, y], [x + 0.3 + rand() * 0.5, y]) }
  for (const x of [0, 1.5, 3]) {
    box(g, '#081620', x - 0.13, 0, 0.26, 1)
    box(g, slide(g, 0, 0, 0, 1, '#24424c', '#6b9a9a', '#8dbab2', '#4a777e', '#1a3440'), x - 0.085, 0, 0.17, 1)
    for (const y of [0.17, 0.39, 0.61, 0.83]) disc(g, '#081620', x, y, 0.035)
  }
}

/** Where two pipes meet: a collar with its bolts. */
function flange(g: Pen) {
  disc(g, '#081620', 0.5, 0.5, 0.5)
  disc(g, slide(g, 0.1, 0.1, 0.9, 0.9, '#8dbab2', '#4a777e', '#1f3e4a'), 0.5, 0.5, 0.46)
  disc(g, '#081620', 0.5, 0.5, 0.33); disc(g, '#12303c', 0.5, 0.5, 0.3)
  for (let i = 0; i < 8; i++) disc(g, '#b9d6c8', 0.5 + Math.cos(i * 0.785) * 0.395, 0.5 + Math.sin(i * 0.785) * 0.395, 0.034)
}

/** A beam engine as high as its hall: boiler, flywheel, a rod to the ceiling and a main along the wall. */
function pump(g: Pen) {
  const steel = (x0: number, x1: number) => slide(g, x0, 0, x1, 0, '#8fb0aa', '#4c7278', '#1c3642')
  box(g, '#081620', 0.1, 0.5, 4.8, 0.56); box(g, slide(g, 0, 0.5, 0, 1.06, '#28505c', '#5d9094', '#1a3a46'), 0.1, 0.56, 4.8, 0.44)
  for (const x of [0, 2.4, 3.6, 4.8]) { box(g, '#081620', x, 0.4, 0.2, 0.76); box(g, '#7ba39f', x + 0.04, 0.44, 0.12, 0.68) }
  box(g, '#081620', 0.95, 0, 0.62, 2.4); box(g, steel(1, 1.5), 1.02, 0, 0.48, 2.4)
  for (const y of [0.35, 1.2, 1.9]) { box(g, '#081620', 0.86, y, 0.8, 0.2, 0.05); box(g, '#9ab8ae', 0.9, y + 0.04, 0.72, 0.11, 0.04) }
  box(g, '#081620', 0.55, 1.85, 1.75, 2.2, 0.5); box(g, steel(0.6, 2.25), 0.62, 1.92, 1.61, 2.1, 0.45)
  for (const y of [2.35, 3.3]) box(g, '#0c222c', 0.6, y, 1.65, 0.09)
  disc(g, '#081620', 1.42, 2.85, 0.33); disc(g, '#c2a060', 1.42, 2.85, 0.27); disc(g, '#efe2b8', 1.42, 2.85, 0.2); line(g, '#7a2a1c', 0.04, [1.42, 2.85], [1.55, 2.72])
  const [x, y, r] = [3.3, 2.7, 1.12]
  for (const [c, w] of [['#081620', 0.34], ['#6b9296', 0.2], ['#a8c8bc', 0.05]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke() }
  for (let i = 0; i < 6; i++) { const p = [x + Math.cos(i * 1.047 + 0.3) * r, y + Math.sin(i * 1.047 + 0.3) * r] as const; line(g, '#081620', 0.17, [x, y], p); line(g, '#6b9296', 0.09, [x, y], p) }
  disc(g, '#081620', x, y, 0.28); disc(g, '#c2a060', x, y, 0.2)
  line(g, '#081620', 0.2, [2.2, 2.1], [3.75, 2.05]); line(g, '#a8c8bc', 0.1, [2.2, 2.1], [3.75, 2.05])
  poly(g, '#081620', [2.9, 4], [3.15, 2.8], [3.45, 2.8], [3.7, 4]); poly(g, '#3c626a', [3.0, 4], [3.21, 2.9], [3.39, 2.9], [3.6, 4])
}

/** The wall of a gullet, six rows that repeat: soft folds hanging like drapery, slick along the hem. Nothing in it lies level. */
function gullet(g: Pen) {
  box(g, '#4a1c42', 0, 0, 9, 6)
  // Seven hems to the sheet, each shifted by a seventh of a fold, so that the last one meets the first.
  const hem = (x: number, n: number) => 1.15 * Math.abs(Math.sin((x / 3 + n * 3 / 7) * Math.PI))
  // From the bottom up: each fold hangs over the one below it.
  for (let n = 7; n > -3; n--) {
    const y = n * 0.857
    const fold = (off: number) => Array.from({ length: 91 }, (_, i) => [i / 10, y + off + hem(i / 10, n)] as const)
    poly(g, slide(g, 0, y, 0, y + 1.3, '#4a1c40', '#7a3262', '#a04c78'), [0, y - 1.2], [9, y - 1.2], ...fold(0).reverse())
    line(g, '#260d26', 0.13, ...fold(0.06))
    line(g, '#e08cae', 0.06, ...fold(-0.05))
    for (let i = 0; i < 9; i++) { const x = 0.35 + i + ((n + 7) % 2) * 0.4; line(g, '#260d2660', 0.05, [x, y + hem(x, n) - 0.75], [x + 0.04, y + hem(x, n) - 0.12]) }
    for (let i = 0; i < 3; i++) { const x = i * 3 + 1.5 - (((n + 7) * 9 / 7) % 3); if (x > 0) { disc(g, '#260d26', x, y + hem(x, n) - 0.3, 0.09); disc(g, '#8fe0d4', x, y + hem(x, n) - 0.3, 0.04) } }
  }
}

function joist(g: Pen) {
  poly(g, '#17121a', [0, 0], [1, 0], [1, 0.24], [0.62, 0.3], [0.38, 0.3], [0, 0.24])
  box(g, slide(g, 0, 0, 0, 0.22, '#a3866e', '#5a463e'), 0, 0.02, 1, 0.16)
  for (const x of [0.2, 0.5, 0.8]) disc(g, '#17121a', x, 0.1, 0.04)
}

const ART = { shell, gullet, pump, rib, joist, pipe, flange, ship }
const MAX = 900

/** What is left of ships, pumps, shells and throats, on the back wall of the caves they made. Behind everything, and seen only where the wall is. */
export function createRuins(scene: Scene, field: Field) {
  const sheet = paint(WIDE, HIGH, PX, g => {
    for (const [kind, [x, y, w, h]] of Object.entries(CELLS) as [keyof typeof CELLS, typeof CELLS[keyof typeof CELLS]][]) {
      g.save()
      g.beginPath(); g.rect(x, y, w, h); g.clip()
      g.translate(x, y)
      ART[kind](g)
      g.restore()
    }
  })
  const buffer = (size: number) => new InstancedBufferAttribute(new Float32Array(MAX * size), size)
  const [place, spot, pose, ground] = [buffer(4), buffer(4), buffer(2), buffer(4)]
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('place', place)
  geometry.setAttribute('spot', spot)
  geometry.setAttribute('pose', pose)
  geometry.setAttribute('ground', ground)

  const p = attribute<'vec4'>('place', 'vec4')
  const cell = attribute<'vec4'>('spot', 'vec4')
  const { x: turned, y: slope } = attribute<'vec2'>('pose', 'vec2')
  const around = attribute<'vec4'>('ground', 'vec4')
  const q = vec2(positionGeometry.x, positionGeometry.y.negate())
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, forceSinglePass: true })
  material.positionNode = vec3(p.x.add(q.x.mul(p.z)), p.y.add(q.y.mul(p.w)).add(q.x.mul(p.z).mul(slope)).negate(), 0)
  const along = mix(q, q.yx, turned).add(0.5).mul(cell.zw).add(cell.xy).div(vec2(WIDE, HIGH))
  const skin = texture(sheet, varying(vec2(along.x, float(1).sub(along.y))))
  // Only ever on the open side of the edge, and in its shadow close to it.
  const inward = field.shapeAt(here).r.sub(0.5).mul(-2 * FAR).max(bite.z.sub(here.distance(bite.xy)))
  // A tunnel dug across the border of a shell or a throat must not find the picture cut off.
  const fromBorder = here.sub(around.xy).min(around.zw.sub(here))
  material.colorNode = skin.rgb.mul(behind(vec3(0.3, 0.32, 0.38))).mul(smoothstep(0.05, 0.6, inward).mul(0.75).add(0.25))
  material.opacityNode = skin.a.mul(0.92).mul(smoothstep(0.06, 0.24, inward)).mul(smoothstep(0.4, 0.85, field.memoryAt(here).r)).mul(step(0, here.y)).mul(smoothstep(0, 1, fromBorder.x.min(fromBorder.y)))
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 1.5
  scene.add(mesh)

  return {
    /** Lays out the ruins of a lease. */
    load(ruins: readonly Ruin[]) {
      let n = 0
      /** A picture on the rectangle from (x, y); `part` is the share of its cell to show, for cells that repeat; it fades out towards the sides of `fade`. */
      const put = (kind: keyof typeof CELLS, x: number, y: number, w: number, h: number, { flip = false, turn = false, slope = 0, from = 0, part = CELLS[kind][2] as number, fade = [-99, -99, 999, 999] } = {}) => {
        const [cx, cy, , ch] = CELLS[kind]
        place.setXYZW(n, x + w / 2, y + h / 2, w, h)
        spot.setXYZW(n, cx + from + (flip ? part : 0), cy, flip ? -part : part, ch)
        ground.set(fade, n * 4)
        pose.setXY(n++, turn ? 1 : 0, slope)
      }
      ruins.forEach(({ kind, x, y, w, h }, i) => {
        // One tile wider than what is hollow, to fade out in.
        const fade = [x - 1, y - 1, x + w + 1, y + h + 1]
        if (kind === 'shell') put('shell', x - 1, y - 1, w + 2, h + 2, { flip: i % 2 === 1, fade })
        else if (kind === 'ship') {
          // Its first frame stands next to the stern, so that is where the bow is not.
          const bow = ruins.slice(i).find(r => r.kind === 'rib')!.x < x + w / 2 ? 1 : -1
          const drop = h - 7
          put('ship', x, y + drop / 2, w, 7, { flip: bow < 0, slope: (bow * drop) / w })
        } else if (kind === 'rib') put('rib', x, y, 1, h)
        else if (kind === 'deck') put('joist', x, y + 1, 1, 1)
        else if (kind === 'pump') put('pump', x - 1.5, y - 2, 5, 4)
        else if (kind === 'gullet') for (let row = -1; row <= h; row += 6) {
          const tall = Math.min(6, h + 1 - row)
          put('gullet', x - 1, y + row, w + 2, tall, { fade })
          spot.setW(n - 1, tall)
        } else {
          const [long, turn] = [Math.max(w, h), h > w]
          for (let k = 0; k < long; k++) put('pipe', turn ? x : x + k, turn ? y + k : y, 1, 1, { turn, from: k % 3, part: 1 })
          put('flange', x, y, 1, 1)
          put('flange', x + w - 1, y + h - 1, 1, 1)
        }
      })
      geometry.instanceCount = n
      place.needsUpdate = spot.needsUpdate = pose.needsUpdate = ground.needsUpdate = true
    },
  }
}
