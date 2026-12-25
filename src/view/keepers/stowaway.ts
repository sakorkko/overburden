import { positionWorld, uniform } from 'three/tsl'
import { Vector4 } from 'three/webgpu'
import { damp } from '../../loop.ts'
import { RIVET_R, type Stowaway } from '../../sim/keepers/stowaway.ts'
import { INK, ball, disc, mixInk, slide, type Pen, type Spot } from '../paint.ts'
import type { KeeperSlot } from '../slots.ts'
import { createEye } from './eye.ts'
import { createPuppet, createSpring, curve, groove, joint, knee, mark, shape, type Joint, type Part } from './puppet.ts'

const WOOD = ['#c2b08c', '#8f9c90', '#a8906c', '#7f9490', '#b49c78', '#8a7c68']
const HORN = '#d0824a'
const RIND = '#6a3438'
const FLESH = '#ff6f94'
const IRON = '#5f7378'
const BRONZE = '#d8a45a'

const rivet = (g: Pen, x: number, y: number, r = 0.035) => { disc(g, INK, x, y, r * 1.6); disc(g, ball(g, x, y, r, '#fff0c0', BRONZE), x, y, r) }

/** The broken bow of a ship, its stem to the right. `lost` planks are gone. */
const bow = (lost: number): Part => ({
  at: [-0.42, 0.12], zoom: 0.98,
  draw(g) {
    const hull: Spot[] = [[-0.62, -0.72], [-0.1, -0.78], [0.6, -0.84], [1.24, -0.98], [1.36, -0.5], [1.2, 0], [0.86, 0.42], [0.4, 0.62], [-0.42, 0.62], [-0.56, 0.5], [-0.36, 0.3], [-0.66, 0.16], [-0.42, -0.04], [-0.74, -0.22], [-0.46, -0.42]]
    shape(g, '#2a2026', 0.055, ...hull)
    g.save()
    g.clip()
    // Its ribs show where planks are gone.
    for (const x of [-0.3, 0.06, 0.42, 0.78]) curve(g, '#7a6450', 0.09, [x + 0.12, -0.9], [x, -0.1], [x + 0.02, 0.7])
    const strake = (i: number, x: number) => { const t = i / 6; const to = Math.min(1, Math.max(0, (x + 0.7) / 2)); return -0.86 + t * 1.5 + (1 - t) * -0.12 * to ** 2 - t * 0.62 * to ** 2.4 }
    for (let i = 0; i < 6; i++) {
      // The planks that go first are those in the middle.
      const until = [9, lost > 1 ? 0.5 : 9, lost > 0 ? 0.62 : 9, 9, lost > 1 ? 0.28 : 9, 9][i]!
      const from = [-1, -1, lost > 0 ? -0.1 : -1, -1, lost > 1 ? -0.34 : -1, -1][i]!
      const pieces = until === 9 ? [[-1, 1.5]] as const : [[-1, from], [until, 1.5]] as const
      for (const [a, b] of pieces) {
        if (b <= a) continue
        const xs = Array.from({ length: 9 }, (_, n) => a + ((b - a) * n) / 8)
        const lower = xs.map((x): Spot => [x, strake(i + 1, x) + 0.02])
        const upper = xs.map((x): Spot => [x, strake(i, x)])
        // Broken ends are splintered.
        if (b < 1.5) { upper.push([b + 0.14, strake(i, b) + 0.06], [b + 0.02, strake(i, b) + 0.12]) }
        g.beginPath()
        for (const [x, y] of [...upper, ...lower.reverse()]) g.lineTo(x, y)
        g.closePath()
        g.strokeStyle = INK
        g.lineWidth = 0.045
        g.stroke()
        g.fillStyle = slide(g, 0, strake(i, 0), 0, strake(i + 1, 0), mixInk(WOOD[i]!, '#ffffff', 0.35), WOOD[i]!, mixInk(WOOD[i]!, INK, 0.4))
        g.fill()
        for (const [n, x] of [-0.42, -0.02, 0.36, 0.72, 1.02].entries()) if (x > a && x < b) {
          const y = (strake(i, x) + strake(i + 1, x)) / 2
          if ((n + i) % 2) curve(g, mixInk(WOOD[i]!, INK, 0.5), 0.016, [x - 0.16, y + 0.02], [x, y - 0.02], [x + 0.18, y + 0.01])
          else rivet(g, x, y, 0.028)
        }
      }
    }
    g.restore()
    // The rail along the deck, and the stem: one carved piece that curls over at the top.
    curve(g, INK, 0.17, [-0.6, -0.78], [0.4, -0.8], [1.14, -0.96])
    curve(g, '#d8c8a0', 0.1, [-0.58, -0.79], [0.4, -0.81], [1.14, -0.97])
    const stem: Spot[] = [[0.42, 0.62], [0.9, 0.44], [1.24, 0], [1.38, -0.5], [1.34, -0.98]]
    curve(g, INK, 0.24, ...stem)
    curve(g, '#8a7450', 0.17, ...stem)
    curve(g, '#ecdcb4', 0.07, ...stem.map(([x, y]): Spot => [x - 0.03, y - 0.02]))
    disc(g, INK, 1.24, -1.06, 0.23)
    disc(g, ball(g, 1.24, -1.06, 0.19, '#fff0c8', '#a08858'), 1.24, -1.06, 0.18)
    mark(g, '#5a4430', '#fff0c8', 1.24, -1.06, 0.13)
    // The hole its anchor ran through, which it looks out of.
    disc(g, INK, 0.44, -0.12, 0.33)
    disc(g, slide(g, 0.2, -0.4, 0.7, 0.2, '#fff0c0', BRONZE, '#6a4428'), 0.44, -0.12, 0.3)
    disc(g, INK, 0.44, -0.12, 0.23)
    for (let a = 0.3; a < 6.3; a += 1.05) disc(g, '#6a4428', 0.44 + Math.cos(a) * 0.265, -0.12 + Math.sin(a) * 0.265, 0.02)
    // Weed that has grown on it.
    for (const [x, y] of [[-0.5, 0.56], [-0.3, 0.6], [0.1, 0.6]] as const) shape(g, slide(g, 0, y - 0.1, 0, y + 0.3, '#7ab88a', '#1f5c4a'), 0.02, [x - 0.06, y - 0.08], [x + 0.06, y - 0.08], [x + 0.07, y + 0.16], [x - 0.02, y + 0.32], [x - 0.05, y + 0.1])
  },
})

const leg = (dim: number) => (g: Pen) => {
  shape(g, slide(g, 0, -0.1, 0, 0.1, ...[mixInk(HORN, '#ffffff', 0.4), HORN, RIND].map(c => mixInk(c, '#1c1620', dim))), 0.028, [-0.1, -0.08], [0.1, -0.14], [0.44, -0.08], [0.58, 0], [0.44, 0.08], [0.1, 0.1], [-0.1, 0.08])
  for (const x of [0.12, 0.28]) curve(g, mixInk(RIND, INK, 0.4), 0.02, [x, -0.09], [x + 0.03, 0], [x, 0.08])
}
const foot = (dim: number) => (g: Pen) => shape(g, slide(g, 0, 0, 0.6, 0, ...[HORN, RIND, '#f0dcb8'].map(c => mixInk(c, '#1c1620', dim))), 0.028, [-0.08, -0.08], [0.16, -0.1], [0.44, -0.04], [0.7, 0.03], [0.4, 0.07], [0.1, 0.08], [-0.08, 0.06])

const claw = (cracked: boolean): Part => ({ at: [-0.42, 0.05], zoom: 1.55, draw(g) {
  shape(g, ball(g, 0.3, -0.05, 0.6, '#ffd8a0', mixInk(HORN, RIND, 0.55)), 0.04, [-0.12, 0.08], [-0.02, -0.26], [0.36, -0.4], [0.84, -0.3], [1.12, 0.02], [0.8, -0.04], [0.5, 0], [0.42, 0.18], [0.1, 0.24])
  for (const [x, y] of [[0.62, -0.05], [0.78, -0.05]] as const) shape(g, '#fff0d0', 0.016, [x - 0.06, y - 0.05], [x + 0.06, y - 0.05], [x, y + 0.09])
  curve(g, '#ffe8c0', 0.03, [0.06, -0.2], [0.36, -0.3], [0.74, -0.24])
  if (cracked) { curve(g, INK, 0.06, [0.3, -0.42], [0.36, -0.24], [0.26, -0.12], [0.4, 0.06]); curve(g, INK, 0.04, [0.34, -0.2], [0.52, -0.16], [0.6, -0.24]) }
} })

const PARTS = {
  whole: bow(0), torn: bow(1), wreck: bow(2),
  /** What it is with the bow on: rind and horn. */
  body: { zoom: 1.12, draw(g) {
    shape(g, ball(g, 0, -0.1, 0.95, mixInk(HORN, '#ffffff', 0.35), RIND), 0.05, [-0.92, 0.1], [-0.86, -0.46], [-0.3, -0.76], [0.42, -0.72], [0.9, -0.3], [0.86, 0.3], [0.4, 0.62], [-0.4, 0.62], [-0.84, 0.42])
    for (const x of [-0.66, -0.42, -0.16]) groove(g, mixInk(RIND, INK, 0.5), '#f0b078', 0.045, [x, -0.62], [x - 0.12, -0.05], [x + 0.04, 0.52])
    for (const [x, y] of [[-0.72, -0.3], [-0.52, -0.5], [-0.3, -0.62]] as const) shape(g, '#f0dcb8', 0.022, [x - 0.08, y + 0.04], [x - 0.09, y - 0.16], [x + 0.06, y - 0.05])
  } },
  /** What it is without: soft all over, small and furious. */
  naked: { zoom: 1.2, draw(g) {
    const skin = g.createRadialGradient(-0.15, -0.35, 0.05, 0, 0, 0.9)
    for (const [at, color] of [[0, '#fff0f0'], [0.4, '#ff9db4'], [0.75, FLESH], [1, '#b02a5c']] as const) skin.addColorStop(at, color)
    shape(g, skin, 0.045, [-0.76, 0.16], [-0.74, -0.34], [-0.36, -0.64], [0.24, -0.7], [0.7, -0.4], [0.78, 0.12], [0.44, 0.52], [-0.4, 0.54])
    for (const x of [-0.46, -0.2, 0.08]) groove(g, '#c83a68', '#ffd8dc', 0.045, [x, -0.54], [x - 0.12, -0.04], [x + 0.02, 0.44])
    curve(g, '#7a1c48', 0.045, [0.44, 0.24], [0.58, 0.14], [0.7, 0.2])
    // Rivets it has stuck in its own hide, to throw.
    for (const [x, y] of [[-0.5, -0.44], [-0.24, -0.58], [0.04, -0.62]] as const) rivet(g, x, y, 0.06)
  }, shine(g) { g.fillStyle = slide(g, 0, -0.7, 0, 0.6, '#ffffff', '#ffffff80'); g.fillRect(-1, -0.9, 2, 1.6); for (const [x, y] of [[-0.5, -0.44], [-0.24, -0.58], [0.04, -0.62]] as const) disc(g, INK, x, y, 0.09) } },
  /** One ring of the soft tail, largest at the body. */
  ring: { zoom: 1.6, draw(g) {
    shape(g, ball(g, 0, 0, 0.62, '#ffe4e4', '#e04476'), 0.035, [-0.36, -0.34], [0, -0.58], [0.34, -0.46], [0.4, 0], [0.34, 0.46], [0, 0.58], [-0.36, 0.34], [-0.48, 0])
    groove(g, '#c83a68', '#fff0f0', 0.05, [0.12, -0.42], [0.22, 0], [0.12, 0.42])
  }, shine(g) { disc(g, '#ffffffd0', 0, 0, 0.5) } },
  /** Horn that covers the tail while it is tucked in. */
  rump: { at: [0.3, 0], zoom: 1.6, draw(g) { for (const x of [-0.44, -0.22, 0]) shape(g, slide(g, x, -0.5, x, 0.5, '#f4c890', HORN, RIND), 0.032, [x - 0.12, -0.3 - x * 0.2], [x + 0.16, -0.46 - x * 0.3], [x + 0.26, 0], [x + 0.16, 0.46 + x * 0.3], [x - 0.12, 0.3 + x * 0.2], [x - 0.26, 0]) } },
  leg: { at: [-0.3, 0], zoom: 2, draw: leg(0) }, foot: { at: [-0.3, 0], zoom: 2, draw: foot(0) },
  legFar: { at: [-0.3, 0], zoom: 2, draw: leg(0.55) }, footFar: { at: [-0.3, 0], zoom: 2, draw: foot(0.55) },
  /** The claw and the finger that shuts on it, both hanging on its wrist and pointing along x. */
  claw: claw(false), chipped: claw(true),
  finger: { at: [-0.42, -0.05], zoom: 1.55, draw(g) { shape(g, slide(g, 0, 0, 0, 0.3, HORN, RIND), 0.036, [0.2, 0.06], [0.48, 0.02], [0.8, 0.08], [1.04, 0.0], [0.84, 0.26], [0.5, 0.32], [0.2, 0.24]); for (const x of [0.6, 0.76]) shape(g, '#fff0d0', 0.016, [x - 0.05, 0.1], [x + 0.05, 0.1], [x, -0.02]) } },
  /** One of two flaps of plate that bend outwards over the hole it comes through; hinged at its left end, lying along x. */
  flap: { at: [-0.35, 0.1], zoom: 1.9, draw(g) {
    shape(g, slide(g, 0, -0.2, 0, 0.16, '#b8c8c4', IRON, '#28343a'), 0.036, [-0.1, 0.1], [-0.1, -0.14], [0.3, -0.18], [0.66, -0.2], [0.78, -0.04], [0.62, 0.0], [0.72, 0.12], [0.3, 0.12])
    for (const x of [0.02, 0.24, 0.46]) rivet(g, x, -0.03, 0.035)
  } },
  hole: { draw(g) { const dark = g.createRadialGradient(0, 0, 0.1, 0, 0, 0.8); dark.addColorStop(0, INK); dark.addColorStop(0.7, INK); dark.addColorStop(1, `${INK}00`); disc(g, dark, 0, 0, 0.8, 0.3) } },
  rivet: { zoom: 4.2, draw(g) {
    shape(g, slide(g, 0, -0.08, 0, 0.08, '#e8f0ec', '#8a9ca0', '#38464c'), 0.024, [-0.1, -0.09], [0.34, -0.09], [0.4, 0], [0.34, 0.09], [-0.1, 0.09])
    shape(g, slide(g, 0, -0.17, 0, 0.17, '#e8f0ec', IRON, '#28343a'), 0.024, [-0.06, -0.18], [-0.08, 0.18], [-0.22, 0.16], [-0.26, 0], [-0.22, -0.16])
  } },
} satisfies Record<string, Part>

/** Turns so that "up" points out of that face of the chamber. */
const FACING = { floor: 0, left: Math.PI / 2, ceiling: Math.PI, right: -Math.PI / 2 } as const
/** Where the claws are in each state, seen from the middle of the body: the big one, then the small one. */
const CLAWS = {
  crawl: [[0.98, 0.42], [0.8, 0.5]], burst: [[1.34, 0.1], [1.2, 0.42]], land: [[1.2, 0.5], [0.4, 0.62]], aim: [[-0.1, -1.12], [0.95, 0.36]], dig: [[1.15, 0.3], [1.1, -0.2]], sleep: [[0.82, 0.56], [0.62, 0.62]],
} as const satisfies Record<string, readonly [Spot, Spot]>
const [UPPER, LOWER] = [0.46, 0.56]
/** Seconds it takes to dig itself in when it is woken. */
const WAKING = 1.1
const turnTo = (from: number, to: number, rate: number, dt: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * (1 - Math.exp(-rate * dt))

/** A crab in the bow of a ship. Whatever of it is behind the face of the chamber is not drawn. */
export const stowaway: KeeperSlot<Stowaway> = kit => {
  const { glow, dust, emit, chips } = kit
  const puppet = createPuppet(kit, PARTS, { cell: 2.3, px: 86, max: 70, layer: 5.2 })
  const room = uniform(new Vector4())
  puppet.mesh.material.maskNode = positionWorld.x.greaterThan(room.x).and(positionWorld.x.lessThan(room.y)).and(positionWorld.y.lessThan(room.z)).and(positionWorld.y.greaterThan(room.w))
  const look = createEye(kit, 0.46, 5.4, '#b8683e')
  const jolt = createSpring(280, 12)
  let seen: Stowaway | undefined
  let [x, y, angle, flip, stride, ground, tuck, lid] = [0, 0, 0, 1, 0, 1, 0, 1]
  /** How far round the chamber the running dust is: along the floor, up the right, back along the roof and down the left. */
  let run = 0
  let wreck: Joint | undefined
  /** Seconds awake: it opens its eye and digs itself in, for it slept as a wreck among wrecks. */
  let woke = 0
  const claws = [[0.8, 0.5], [0.6, 0.6]].map(([cx, cy]) => ({ x: cx!, y: cy! }))
  /** Holes it has come and gone through, the last ones first. */
  const holes: { x: number; y: number; turn: number; age: number }[] = []

  return {
    draw(k, { lease, clock, dt, chance }) {
      const c = lease.chambers.find(c => c.keeper === k)!
      const [wide, high] = [c.right - c.left, c.floor - c.top]
      if (seen !== k) {
        ;[seen, x, y, angle, flip, wreck] = [k, k.x, k.y, 0, 1, undefined]
        holes.length = 0
      }
      // Rock is uneven, so it may overlap a little; the floor is flat.
      room.value.set(c.left - 0.32, c.right + 0.32, -c.top + 0.32, -c.floor - 0.1)
      const flash = k.flash > 0 ? 0.28 : 0
      woke = k.awake ? woke + dt : 0
      const waking = woke < WAKING && k.awake && k.mode === 'lurk'
      // Beaten it has dragged its bow back on once there is no wreck.
      const stage = k.beaten ? !wreck : k.bow
      const asleep = !k.awake
      const hidden = k.awake && !waking && (k.mode === 'lurk' || k.mode === 'peek' || k.mode === 'bulge')
      const warned = k.awake && (k.mode === 'peek' || k.mode === 'bulge')
      const squash = jolt.step(dt)

      for (const h of holes) {
        h.age += dt
        const fade = Math.min(1, 3 - h.age)
        const hole = { x: h.x, y: h.y, turn: h.turn, flip: 1 }
        puppet.put('hole', hole, { fade })
        for (const side of [-1, 1]) puppet.put('flap', { ...joint(hole, side * -0.92, 0.04), turn: h.turn * side - 1.05 + Math.min(0.75, h.age * 0.3), flip: side }, { fade })
      }
      while (holes.length && holes.at(-1)!.age > 3) holes.pop()

      if (hidden) {
        // It runs behind the walls after the Bell, and the dust it shakes loose gives it away.
        const round = 2 * (wide + high)
        const at = (px: number, py: number, face: Stowaway['side']) => face === 'floor' ? px - c.left : face === 'right' ? wide + c.floor - py : face === 'ceiling' ? wide + high + c.right - px : 2 * wide + high + py - c.top
        const { x: dx, y: dy } = lease.dive
        const near = Math.min(dx - c.left, c.right - dx) < 3 ? (dx - c.left < c.right - dx ? 'left' : 'right') : c.floor - dy < high * 0.6 ? 'floor' : 'ceiling'
        const goal = warned ? at(k.spotX, k.spotY, k.side) : at(dx, dy, near)
        let way = (((goal - run) % round) + round) % round
        if (way > round / 2) way -= round
        run += Math.sign(way) * Math.min(Math.abs(way), (warned ? 26 : 8) * dt)
        const s = ((run % round) + round) % round
        const [rx, ry, face] = s < wide ? [c.left + s, c.floor, 'floor'] as const : s < wide + high ? [c.right, c.floor - (s - wide), 'right'] as const : s < 2 * wide + high ? [c.right - (s - wide - high), c.top, 'ceiling'] as const : [c.left, c.top + (s - 2 * wide - high), 'left'] as const
        if (!warned && Math.abs(way) > 0.2) {
          const lump = { x: rx, y: ry, turn: FACING[face], flip: 1 }
          for (const side of [-1, 1]) puppet.put('flap', { ...joint(lump, side * -0.72, 0.06), turn: FACING[face] * side - 0.24 - Math.sin(clock * 34) * 0.07, flip: side }, { wide: 0.9, tall: 0.95 })
          if (chance(60)) emit({ kind: 'dust', x: rx + (Math.random() - 0.5) * 0.8, y: ry, vx: Math.sin(FACING[face]) * 2 + Math.random() - 0.5, vy: -Math.cos(FACING[face]) * 2, size: 0.34, life: 0.9, color: '#d0c0a4' })
          if (chance(14)) emit({ kind: 'chip', x: rx, y: ry, vx: Math.sin(FACING[face]) * 4 + Math.random() * 2 - 1, vy: -Math.cos(FACING[face]) * 4, size: 0.09, life: 0.6, gravity: 18, color: IRON })
        }
      }
      if (warned) {
        // The plates bulge, then stand open a crack with the eye in it.
        const push = Math.min(1, 1.15 - k.t / (k.mode === 'peek' ? 0.8 : 1))
        const turn = FACING[k.side]
        const lump = { x: k.spotX, y: k.spotY, turn, flip: 1 }
        const shudder = Math.sin(clock * 55) * 0.05 * push
        if (push > 0.4) puppet.put('hole', joint(lump, 0, 0.05), { wide: push, tall: push })
        for (const side of [-1, 1]) puppet.put('flap', { ...joint(lump, side * -0.92, 0.04), turn: turn * side - push * (k.mode === 'peek' ? 0.42 : 0.62) + shudder, flip: side }, { wide: 1.16, tall: 1.2 })
        glow(lump.x, lump.y, 2 + push, '#ffa62b', 0.3 + push * 0.3)
        // Dust from both ends, so that it does not hide the eye.
        if (chance(20 + push * 40)) { const end = joint(lump, Math.random() < 0.5 ? -0.95 : 0.95, -0.05); dust(end.x, end.y, 1, 1.6, '#c8b498') }
        if (chance(push * 16)) emit({ kind: 'chip', x: k.spotX, y: k.spotY, vx: Math.sin(turn) * 4 + (Math.random() - 0.5) * 3, vy: -Math.cos(turn) * 4, size: 0.09, life: 0.7, gravity: 18, color: Math.random() < 0.5 ? IRON : WOOD[0]! })
        const peep = joint(lump, 0, 0.12 - 0.4 * push)
        look(peep.x, peep.y, k.lookX, k.lookY, true, 1, { shut: Math.max(0, 1 - push * 1.5), seen: push > 0.3 })
      }

      // Its old bow, tumbling and then lying where it fell. Beaten, it pulls it over and goes to sleep in it.
      if (k.shed) {
        const lies = k.shed.y > c.floor - 0.61
        const was: number = wreck?.turn ?? 0
        wreck = { x: k.shed.x, y: k.shed.y, turn: lies ? turnTo(was, 0.22, 12, dt) : was - dt * 8, flip: -1 }
      } else if (k.beaten && wreck) {
        const by = k.x - 0.4
        wreck = { x: damp(wreck.x, by, 2.6, dt), y: damp(wreck.y, c.floor - 0.6, 8, dt), turn: turnTo(wreck.turn, 0, 3, dt), flip: -1 }
        if (chance(30)) dust(wreck.x, c.floor - 0.05, 1, 1.6, '#b8a890')
        if (Math.abs(wreck.x - by) < 0.12 && x === k.x) {
          wreck = undefined
          jolt.hit(16)
          dust(k.x, c.floor - 0.1, 8, 3, '#b8a890')
        }
      } else wreck = undefined
      if (wreck) puppet.put('wreck', joint(wreck, -0.4, 0.06))

      if (hidden) { if (!warned) look(0, 0, 0, 0, false, 0, { seen: false }) } else {
        const wasX = x
        // Beaten it may have some way to go before it lies down. An ending wakes it again, and then moves it.
        const alone = k.beaten && !k.awake
        if (alone) { x += Math.sign(k.x - x) * Math.min(Math.abs(k.x - x), 3.2 * dt); y = damp(y, k.y + 0.12, 7, dt) } else [x, y] = [k.x, k.y + Math.max(0, woke / WAKING - 0.3) ** 2 * (waking ? 5 : 0)]
        const crawling = Math.abs(x - wasX) > 1e-4 && (k.mode === 'crawl' || alone)
        const down = asleep || k.mode === 'land' || k.mode === 'aim' || k.mode === 'crawl'
        const goalAngle = alone ? (crawling && k.x > x ? 0 : Math.PI) : asleep ? 0 : waking ? Math.min(1, woke * 2) * Math.PI / 2 : k.angle
        angle = down || waking ? turnTo(angle, goalAngle, 16, dt) : k.angle
        // It turns over sideways, never on its back.
        const face = Math.abs(Math.cos(goalAngle)) < 0.25 ? Math.sign(flip) : Math.sign(Math.cos(goalAngle))
        flip = damp(flip, face, 24, dt)
        const side = Math.sign(flip) * Math.max(0.4, Math.abs(flip))
        const nose = Math.atan2(Math.sin(angle), Math.cos(angle) * Math.sign(side))
        const digging = !asleep && (waking ? woke > 0.3 : k.mode === 'dig')
        const furious = !stage && k.awake
        const breath = asleep ? Math.sin(clock * 1.5) * 0.03 : Math.sin(clock * (furious ? 9 : 4)) * 0.015
        const tremble = k.mode === 'aim' && k.awake ? Math.sin(clock * 60) * 0.025 : 0
        const root: Joint = { x: x + tremble, y: y + squash * 0.14 - breath * 0.6 + (crawling ? Math.abs(Math.sin(stride * 6.28)) * -0.05 : 0), turn: nose + (digging ? Math.sin(clock * 26) * 0.05 : 0), flip: side }
        const size = stage ? 1 : 0.94
        ground = damp(ground, down ? 1 : 0, 18, dt)
        stride += Math.abs(x - wasX) / 0.8

        const limb = (i: number, far: boolean) => {
          const name = far ? 'Far' : ''
          const hip: Spot = [-0.34 + i * 0.3 + (far ? 0.1 : 0), 0.3]
          const u = (((stride + i * 0.37 + (far ? 0.5 : 0)) % 1) + 1) % 1
          const step = crawling ? (u < 0.6 ? 0.5 - u / 0.6 : (u - 0.6) / 0.4 - 0.5) * 0.48 : 0
          const lift = crawling && u > 0.6 ? Math.sin(((u - 0.6) / 0.4) * Math.PI) * 0.2 : 0
          const spread = (i - 1) * 0.5 + (far ? 0.12 : -0.12)
          const stand: Spot = [hip[0] + spread + step, (c.floor - root.y) - 0.02 - lift]
          const paddle = clock * (digging ? 30 : 16) + i * 2 + (far ? 1 : 0)
          const swim: Spot = [hip[0] - 0.42 + Math.cos(paddle) * 0.16, 0.86 + Math.sin(paddle) * 0.12]
          const tip: Spot = [swim[0] + (stand[0] - swim[0]) * ground, swim[1] + (stand[1] - swim[1]) * ground]
          const bend = knee(hip, tip, UPPER, LOWER, tip[0] >= hip[0] ? 1 : -1)
          puppet.span(`leg${name}`, root, hip, bend, UPPER, { flash })
          puppet.span(`foot${name}`, root, bend, tip, LOWER, { flash })
        }
        const pose = asleep ? 'sleep' : k.mode === 'flee' || waking ? 'dig' : k.mode === 'land' || k.mode === 'aim' || k.mode === 'crawl' || k.mode === 'dig' || k.mode === 'burst' ? k.mode : 'crawl'
        const arm = (i: 0 | 1) => {
          const claw = claws[i]!
          const [gx, gy] = CLAWS[pose][i]
          const busy = digging ? clock * 24 + i * 3 : 0
          claw.x = damp(claw.x, gx + (digging ? Math.cos(busy) * 0.2 : 0), pose === 'crawl' && !stage ? 26 : 14, dt)
          claw.y = damp(claw.y, gy + (digging ? Math.sin(busy) * 0.26 : 0), 14, dt)
          const shoulder: Spot = [0.4, 0.28]
          const wrist: Spot = [claw.x, claw.y]
          const bend = knee(shoulder, wrist, 0.5, 0.5, pose === 'aim' && i === 0 ? -1 : 1)
          const big = (i ? 0.62 : 0.88) * (stage ? 1 : 1.06)
          puppet.span(i ? 'legFar' : 'leg', root, shoulder, bend, UPPER, { flash, tall: 1.3 })
          puppet.span(i ? 'legFar' : 'leg', root, bend, wrist, UPPER, { flash, tall: 1.2 })
          const point = pose === 'aim' && i === 0 ? -1.9 : pose === 'burst' ? -0.1 : pose === 'sleep' ? 0.25 : pose === 'land' ? 0.5 : 0
          const hand = joint(root, wrist[0], wrist[1], point - nose * ground)
          const gape = pose === 'burst' ? 0.55 : pose === 'aim' && i === 0 ? 0.3 : asleep ? 0.05 : 0.16 + Math.max(0, Math.sin(clock * (furious ? 14 : 5) + i * 2)) * 0.22
          puppet.put('finger', joint(hand, 0, 0, gape), { flash, wide: big, tall: big })
          if (pose === 'aim' && i === 0) for (const n of [-1, 0, 1]) puppet.put('rivet', joint(hand, 0.72 * big + n * 0.06, 0.02 + n * 0.17, 1.4 + n * 0.5), {})
          puppet.put(!k.bow && k.hp < k.max * 0.3 ? 'chipped' : 'claw', joint(hand, 0, 0, -gape * 0.4), { flash, wide: big, tall: big })
        }

        arm(1)
        for (const i of [0, 1, 2]) limb(i, true)
        // The soft tail: tucked under the horn, or up and kicking.
        tuck = damp(tuck, stage && asleep ? 0 : k.beaten ? 0.55 : stage ? k.open : asleep ? 0 : 0.8 + k.open * 0.2, 14, dt)
        const soft = asleep ? 0.12 : 0.55 + Math.sin(clock * 10) * 0.18
        if (tuck > 0.05) {
          const kick = digging ? Math.sin(clock * 21) * 0.3 : Math.sin(clock * (asleep ? 1.5 : 7)) * 0.06
          let tail = joint(root, -0.52 * size, 0.04, kick * 0.5)
          const rings: Joint[] = []
          for (let i = 0; i < 5; i++) {
            rings.push(tail)
            tail = joint(tail, -0.27 * tuck, 0, (kick + (asleep ? -0.42 : 0.2)) * (0.5 + i * 0.35))
          }
          for (const [i, ring] of [...rings.entries()].reverse()) puppet.put('ring', ring, { flash, glow: soft, wide: (0.98 - i * 0.12) * (0.5 + tuck * 0.5), tall: (1 - i * 0.13) * (0.5 + tuck * 0.5) })
          if (k.awake) glow(rings[3]!.x, rings[3]!.y, 2.4, FLESH, tuck * soft * 0.8)
        }
        if (stage && tuck < 0.6) puppet.put('rump', joint(root, -0.56 + tuck * 0.4, 0.04), { flash, wide: 1 - tuck * 0.5 })
        puppet.put(stage ? 'body' : 'naked', root, { flash, glow: soft, wide: size, tall: size * (1 + breath - squash * 0.12) })
        for (const i of [0, 1, 2]) limb(i, false)
        if (stage) {
          const worn = (1 - k.hp / k.max) * 2
          puppet.put(worn > 0.62 ? 'wreck' : worn > 0.24 ? 'torn' : 'whole', joint(root, squash * 0.1, 0, squash * 0.08), { flash })
        } else if (k.awake) glow(x, y, 2.6, FLESH, soft * 0.7)
        arm(0)

        lid = damp(lid, asleep ? 1 : waking ? 0 : furious ? 0.28 : 0.1, asleep ? 2.5 : 14, dt)
        const eye = joint(root, stage ? 0.44 : 0.42, stage ? -0.12 : -0.2)
        const buried = eye.x < c.left || eye.x > c.right || eye.y > c.floor || eye.y < c.top
        look(eye.x, eye.y, k.awake ? k.lookX : eye.x + side, k.awake ? k.lookY : eye.y + 1, k.awake && (k.mode === 'aim' || k.mode === 'burst'), k.awake ? 1 : 0.3, { shut: lid, turn: (root.turn + (furious ? 0.35 : 0.1)) * Math.sign(side), seen: !buried })
        if (digging && chance(50)) emit({ kind: 'chip', x: k.spotX + (Math.random() - 0.5), y: Math.min(k.spotY, c.floor - 0.05), vx: (Math.random() - 0.5) * 7 + Math.sin(FACING[k.side]) * 4, vy: -3 - Math.random() * 4, size: 0.09, life: 0.7, gravity: 18, color: Math.random() < 0.5 ? IRON : WOOD[2]! })
        if (crawling && chance(16)) dust(x, c.floor - 0.05, 1, 1.4, '#b8a890')
        // It bubbles in its sleep.
        if (asleep && Math.cos(clock * 1.5) > 0.6 && chance(5)) emit({ kind: 'dust', x: eye.x + side * 0.4, y: eye.y + 0.3, vx: side * 0.3, vy: -0.4, size: 0.14, life: 1.1, color: '#d8e8e0' })
        run = x - c.left
      }

      for (const r of k.rivets) {
        puppet.put('rivet', { x: r.x, y: r.y, turn: r.age * 14, flip: 1 }, { wide: RIVET_R / 0.17, tall: RIVET_R / 0.17 })
        if (chance(26)) emit({ kind: 'spark', x: r.x, y: r.y, vx: -r.vx * 0.1, vy: -r.vy * 0.1, size: 0.04, life: 0.3, gravity: 4, color: '#ffc27a' })
      }
    },
    react(e) {
      if (!seen) return
      const { spotX, spotY, side } = seen
      if (e.cue === 'attack' || (e.cue === 'close' && seen.mode === 'lurk')) {
        holes.unshift({ x: spotX, y: spotY, turn: FACING[side], age: 0 })
        if (e.cue === 'close') return dust(spotX, spotY, 8, 3, '#b8a890')
        chips(spotX, spotY, WOOD[0]!, 18, 9)
        chips(spotX, spotY, IRON, 12, 8)
        dust(spotX, spotY, 12, 5, '#c8b498')
      }
      if (e.cue === 'wake') { woke = 0; holes.unshift({ x: seen.x, y: seen.y + 0.8, turn: 0, age: 0 }); dust(seen.x, seen.y + 0.7, 6, 3, '#b8a890') }
      if (e.cue === 'slam') jolt.hit(20)
      if (e.cue === 'hit') jolt.hit(14)
      if (e.cue === 'stage') { chips(e.x, e.y, WOOD[0]!, 30, 11); chips(e.x, e.y, BRONZE, 10, 9) }
      if (e.cue === 'spit') { claws[0]!.x = 1.35; claws[0]!.y = -0.2 }
    },
  }
}
