import { damp } from '../../loop.ts'
import { ORES } from '../../sim/content.ts'
import type { Crab } from '../../sim/creatures/kinds.ts'
import { solid, tileAt } from '../../sim/world.ts'
import { settings } from '../../settings.ts'
import { rockColor } from '../mood.ts'
import { BRASS, INK, ball, box, disc, hex, line, outline, poly, sculpt, slide, type Pen } from '../paint.ts'
import type { CreatureSlot } from '../slots.ts'
import { looseOres } from '../tiles.ts'
import { createMemory, createRemains, elbow, limb, nearest } from './parts.ts'

const [HEAP, BODY, HAND, FIST, ARM, LEG, EYE, LID, CUP, GEAR, PORT, SPOON] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const SHEET = { columns: 4, rows: 3 }

/** What it has made its shell from, each drawn around (0, 0) and about a third of a tile across. */
const cup = (g: Pen) => {
  g.strokeStyle = INK; g.lineWidth = 0.09; g.beginPath(); g.arc(0.15, 0, 0.09, 0, 7); g.stroke()
  g.strokeStyle = '#d8e4e0'; g.lineWidth = 0.04; g.stroke()
  outline(g, slide(g, -0.14, 0, 0.14, 0, '#ffffff', '#c8d6d2', '#6c8286'), 0.025, [-0.14, -0.15], [0.14, -0.15], [0.11, 0.16], [-0.11, 0.16])
  line(g, '#2f6f78', 0.035, [-0.12, -0.08], [0.12, -0.08]); line(g, INK, 0.018, [0.03, 0.15], [0.06, 0.04], [0.01, -0.02])
}
const gear = (g: Pen) => {
  for (const [r, color] of [[0.03, INK], [0, BRASS]] as const) { for (let a = 0; a < 6.2; a += 0.785) line(g, color, 0.075 + r, [Math.cos(a) * 0.1, Math.sin(a) * 0.1], [Math.cos(a) * 0.17, Math.sin(a) * 0.17]); disc(g, color, 0, 0, 0.135 + r / 2) }
  disc(g, ball(g, 0, 0, 0.13, '#ffe2a0', '#9a6428'), 0, 0, 0.12); disc(g, INK, 0, 0, 0.05)
}
const port = (g: Pen) => {
  disc(g, INK, 0, 0, 0.21); disc(g, ball(g, 0, 0, 0.19, '#ffe2a0', '#8a5a26'), 0, 0, 0.185); disc(g, INK, 0, 0, 0.13)
  disc(g, ball(g, 0, 0, 0.11, '#bfeee6', '#1c4a55'), 0, 0, 0.11); line(g, '#f4fffc', 0.02, [-0.06, 0.02], [0.02, -0.06])
  for (let a = 0.4; a < 6.4; a += 1.257) disc(g, '#4a2c14', Math.cos(a) * 0.157, Math.sin(a) * 0.157, 0.017)
}
const spoon = (g: Pen) => {
  line(g, INK, 0.085, [-0.2, 0], [0.1, 0]); disc(g, INK, 0.14, 0, 0.1, 0.085)
  line(g, '#c4d0ce', 0.04, [-0.2, 0], [0.1, 0]); disc(g, ball(g, 0.14, 0, 0.09, '#ffffff', '#7c8c90'), 0.14, 0, 0.078, 0.062)
}
const art = sculpt(4, 3, 170, g => {
  const cell = (index: number, draw: () => void) => { g.save(); g.translate(index % 4 + 0.5, Math.floor(index / 4) + 0.5); draw(); g.restore() }
  const set = (item: (g: Pen) => void, x: number, y: number, turn: number, size = 1) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(size, size); item(g); g.restore() }
  cell(HEAP, () => {
    set(spoon, 0.28, -0.24, -1); set(spoon, -0.33, -0.12, -2.4, 0.9); set(cup, -0.17, -0.25, -0.35)
    // A Trust bucket turned over, and everything else leaning on it.
    outline(g, slide(g, -0.4, 0, 0.4, 0, '#6fa8a4', '#2f6f78', '#123c44'), 0.03, [-0.42, 0.26], [-0.33, -0.06], [-0.18, -0.2], [0.16, -0.22], [0.34, -0.08], [0.43, 0.26])
    line(g, INK, 0.06, [-0.42, 0.2], [0.42, 0.2]); line(g, '#a8d4cc', 0.03, [-0.4, 0.2], [0.4, 0.2])
    set(gear, 0.22, -0.02, 0.2, 1.05); set(port, -0.13, 0, 0, 0.98)
    // Somebody's paid receipt, still pinned on.
    outline(g, '#f4ead2', 0.02, [0.04, 0.04], [0.2, 0.08], [0.17, 0.22], [0.02, 0.18]); for (const y of [0.1, 0.14]) line(g, '#8a7a6a', 0.012, [0.065, y], [0.15, y + 0.02])
  })
  cell(BODY, () => {
    outline(g, slide(g, 0, -0.2, 0, 0.25, '#c9a8e8', '#7d5aa8', '#33205a'), 0.035, [-0.4, -0.05], [-0.28, -0.2], [0, -0.25], [0.28, -0.2], [0.4, -0.05], [0.33, 0.14], [0.14, 0.24], [-0.14, 0.24], [-0.33, 0.14])
    for (const x of [-0.27, 0.27]) disc(g, '#e4ccf4', x, -0.06, 0.035)
    // A sideways grin, one tooth short.
    poly(g, INK, [-0.17, 0.06], [0, 0.1], [0.17, 0.05], [0.11, 0.17], [-0.09, 0.18])
    for (const x of [-0.11, -0.04, 0.09]) box(g, '#fff6e0', x - 0.025, 0.075, 0.05, 0.05, 0.01)
  })
  cell(HAND, () => {
    // Lies along x, wrist at the left: three fat fingers and a thumb.
    const finger = (w: number, color: string) => { for (const [x, y] of [[0.42, -0.2], [0.46, 0], [0.4, 0.2]] as const) line(g, color, w, [0, y * 0.5], [x * 0.7, y * 1.1], [x, y * 1.15]); line(g, color, w, [-0.1, -0.12], [0.02, -0.38]) }
    finger(0.21, INK); disc(g, INK, -0.08, 0, 0.27); finger(0.13, '#f0e0d0'); disc(g, slide(g, 0, -0.2, 0, 0.2, '#fff8ec', '#cdb4c0'), -0.08, 0, 0.22)
    line(g, INK, 0.09, [-0.32, -0.16], [-0.32, 0.16]); line(g, '#c9a8e8', 0.05, [-0.32, -0.14], [-0.32, 0.14])
  })
  cell(FIST, () => {
    disc(g, INK, 0.02, 0, 0.33, 0.3); disc(g, slide(g, 0, -0.25, 0, 0.25, '#fff8ec', '#cdb4c0'), 0.02, 0, 0.28, 0.25)
    for (const y of [-0.12, 0, 0.12]) line(g, '#7a6078', 0.03, [0.08, y], [0.27, y])
    line(g, INK, 0.09, [-0.32, -0.16], [-0.32, 0.16]); line(g, '#c9a8e8', 0.05, [-0.32, -0.14], [-0.32, 0.14])
  })
  cell(ARM, () => { line(g, INK, 0.8, [-0.1, 0], [0.1, 0]); box(g, INK, -0.5, -0.4, 1, 0.8, 0.35); box(g, slide(g, 0, -0.3, 0, 0.3, '#c9a8e8', '#7d5aa8', '#3d2868'), -0.46, -0.24, 0.92, 0.48, 0.24) })
  cell(LEG, () => { poly(g, INK, [-0.5, -0.4], [0.2, -0.36], [0.5, 0], [0.2, 0.36], [-0.5, 0.4]); poly(g, slide(g, 0, -0.3, 0, 0.3, '#b08cd4', '#4e3480'), [-0.46, -0.2], [0.16, -0.18], [0.38, 0], [0.16, 0.18], [-0.46, 0.2]) })
  cell(EYE, () => { disc(g, INK, 0, 0, 0.47); disc(g, ball(g, 0, 0, 0.4, '#fffbe6', '#ffc24a'), 0, 0, 0.38) })
  cell(LID, () => { disc(g, INK, 0, 0, 0.47); disc(g, slide(g, 0, -0.4, 0, 0.4, '#c9a8e8', '#6a4896'), 0, 0, 0.38); line(g, INK, 0.09, [-0.3, 0.06], [0, 0.18], [0.3, 0.06]) })
  for (const [index, item] of [[CUP, cup], [GEAR, gear], [PORT, port], [SPOON, spoon]] as const) cell(index, () => set(item, 0, 0, 0, 2))
}, g => disc(g, '#ffffff', 2.5, 1.5, 0.38))

const HANDS = 6
interface Memory {
  /** Turn of the surface it walks on. */
  turn: number
  /** Where it is drawn, seen from where it is. */
  dx: number; dy: number
  /** Where it was in the last frame, and how fast it goes. */
  x: number; y: number; vx: number; vy: number
  /** How far its legs have run, which way it faces, how open its eyes are, and 1 when it lies on its back. */
  step: number; dir: number; open: number; flip: number
  hands: { x: number; y: number }[]
}
const fresh = (c: Crab): Memory => ({ turn: 0, dx: 0, dy: 0, x: c.x, y: c.y, vx: 0, vy: 0, step: 0, dir: 1, open: 0, flip: 0, hands: Array.from({ length: HANDS }, (_, i) => ({ x: i % 2 ? 0.2 : -0.2, y: 0.2 })) })
const near = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** Pilfer crab: walks on any wall there is, under a shell of other people's things, with six hands that are never still. */
export const crab: CreatureSlot<Crab> = ({ stamps, glow, dust, chips, emit, sparks }) => {
  const loot = stamps(looseOres(), { columns: ORES.length, max: 60, layer: 5.55 })
  const parts = stamps(art, { ...SHEET, max: 700, layer: 5.6 })
  const pupils = stamps(sculpt(1, 1, 48, g => disc(g, '#0a060c', 0.5, 0.5, 0.45)), { columns: 1, max: 60, layer: 5.65 })
  const remains = createRemains(parts)
  const poise = createMemory(fresh)
  let last: readonly Crab[] = []
  return {
    draw(crabs, { lease, clock, dt, chance }) {
      last = crabs
      const { dive: { world, x: bx, y: by } } = lease
      remains.draw(world, dt)
      for (const c of crabs) {
        const p = poise(c)
        const { mode } = c
        if (dt) {
          p.vx = damp(p.vx, (c.x - p.x) / dt, 14, dt)
          p.vy = damp(p.vy, (c.y - p.y) / dt, 14, dt)
          ;[p.x, p.y] = [c.x, c.y]
        }
        const speed = Math.min(6, Math.hypot(p.vx, p.vy))
        const digging = mode === 'flee' && c.digs
        p.step += speed * dt * 7
        if (Math.abs(p.vx) > 0.4) p.dir = damp(p.dir, Math.sign(p.vx), 10, dt)

        // It keeps its feet on whatever rock there is: the floor first, then a wall, then the roof.
        const [tx, ty] = [Math.floor(c.x), Math.floor(c.y)]
        const rock = (dx: number, dy: number) => solid(tileAt(world, tx + dx, ty + dy))
        const surface = rock(0, 1) ? 0 : rock(-1, 0) ? Math.PI / 2 : rock(1, 0) ? -Math.PI / 2 : rock(0, -1) ? Math.PI : 0
        p.turn = damp(p.turn, near(p.turn, mode === 'cling' ? Math.atan2(c.x - bx, 0.9) * 0.5 : surface), 9, dt)
        p.flip = damp(p.flip, mode === 'stun' ? 1 : 0, 7, dt)
        p.open = damp(p.open, mode === 'asleep' || mode === 'stun' ? 0 : 1, 9, dt)

        // Clinging, it hangs on the outside of the Bell, where it can be seen.
        const side = c.x < bx ? -1 : 1
        const goal = mode === 'cling' ? { x: bx + side * 0.5 - c.x, y: by - (solid(tileAt(world, Math.floor(bx), Math.floor(by - 1))) ? 0.24 : 0.5) - c.y } : { x: 0, y: 0 }
        p.dx = damp(p.dx, goal.x, 13, dt)
        p.dy = damp(p.dy, goal.y, 13, dt)

        const breath = Math.sin(clock * (mode === 'asleep' ? 1.6 : 5) + c.id)
        const wiggle = (mode === 'cling' && !settings.calm ? Math.sin(clock * 34) * 0.05 : 0) + (mode === 'stun' && !settings.calm ? Math.sin(clock * 9) * 0.06 : 0)
        const bob = Math.abs(Math.sin(p.step)) * 0.05 * Math.min(1, speed)
        const low = { asleep: 0.27, stalk: 0.2, cling: 0.05, flee: 0.13, stun: 0.06 }[mode]
        const lean = Math.max(-0.3, Math.min(0.3, (p.vx * Math.cos(p.turn) + p.vy * Math.sin(p.turn)) * 0.06))
        const [fc, fs] = [Math.cos(p.turn), Math.sin(p.turn)]
        const [ox, oy] = [c.x + p.dx, c.y + p.dy]
        /** From its own frame, y towards the surface it is on, to the world. */
        const at = (lx: number, ly: number) => ({ x: ox + fc * lx - fs * ly, y: oy + fs * lx + fc * ly })
        const turned = p.turn + lean + wiggle + p.flip * Math.PI
        const [bc, bs] = [Math.cos(turned - p.turn), Math.sin(turned - p.turn)]
        const height = low - bob + breath * 0.008
        /** The same for what is fixed to its body. */
        const on = (lx: number, ly: number) => at(bc * lx - bs * ly, height + bs * lx + bc * ly)

        // Six thin legs behind everything, each with its knee up.
        for (let i = 0; i < 6; i++) {
          const way = i % 2 ? 1 : -1
          const k = Math.floor(i / 2)
          const swing = p.step + i * 2.1
          const hip = on(way * (0.18 + k * 0.05), 0.08)
          const kick = p.flip * Math.sin(clock * 5 + i * 2) * 0.05
          const foot = p.flip > 0.5 ? on(way * (0.24 + k * 0.1) + kick, 0.36 + kick)
            : mode === 'cling' ? { x: bx + side * (0.28 + k * 0.06), y: by + 0.02 + i * 0.05 }
              : at(way * (0.24 + k * 0.1) * (mode === 'asleep' ? 0.8 : 1) + Math.sin(swing) * 0.1 * Math.min(1, speed), 0.47 - Math.max(0, Math.cos(swing)) * 0.13 * Math.min(1, speed))
          const knee = elbow(hip.x, hip.y, foot.x, foot.y, 0.21, way * (p.flip > 0.5 ? -1 : 1))
          limb(parts, hip.x, hip.y, knee.x, knee.y, 0.085, { cell: ARM })
          limb(parts, knee.x, knee.y, foot.x, foot.y, 0.085, { cell: LEG })
        }
        const heap = on(-p.dir * 0.03, -0.2 + breath * 0.008)
        parts.put(heap.x, heap.y, 0.98, 0.98 * (1 + breath * 0.012), { cell: HEAP, turn: turned - lean * 1.6 + (mode === 'cling' ? wiggle : 0) })
        const body = on(0, 0.06)
        parts.put(body.x, body.y, 0.9, 0.86, { cell: BODY, turn: turned })

        // Eyes on stalks, which look where it is going; asleep they are down and shut.
        const look = mode === 'stalk' || mode === 'cling' ? Math.atan2(by - oy, bx - ox) : Math.atan2(p.vy, p.vx + 0.01)
        for (const way of [-1, 1]) {
          const eye = on(way * 0.13 + p.dir * 0.03, -0.06 - p.open * (0.13 + 0.03 * Math.sin(clock * 3.1 + way)))
          const root = on(way * 0.1, 0)
          limb(parts, root.x, root.y, eye.x, eye.y, 0.07, { cell: ARM })
          const size = 0.2 + (mode === 'cling' ? 0.03 : 0)
          const blink = p.open < 0.5 || (clock * 0.4 + c.id * 0.37) % 1 < 0.03
          parts.put(eye.x, eye.y, size, size, { cell: blink ? LID : EYE, turn: blink ? turned : 0, glow: 1.1 })
          if (!blink) pupils.put(eye.x + Math.cos(look) * 0.035, eye.y + Math.sin(look) * 0.035, 0.09, 0.11)
        }

        // The prize goes over its head, for everyone to see.
        const carry = c.loot.length > 0
        const hoist = -0.78 + Math.sin(p.step * 0.5) * 0.04
        c.loot.forEach((id, i) => {
          const q = on((i - (c.loot.length - 1) / 2) * 0.24, hoist - (i % 2) * 0.12)
          loot.put(q.x, q.y, i ? 0.44 : 0.62, i ? 0.44 : 0.62, { cell: ORES.findIndex(o => o.id === id), turn: turned + Math.sin(p.step * 0.5 + i) * 0.12, glow: 1.6 })
          if (!i) glow(q.x, q.y, 1.6, hex(ORES.find(o => o.id === id)!.color), 0.5)
        })
        const ahead = { x: c.tx + 0.5 - c.x, y: c.ty + 0.5 - c.y }
        const far = Math.hypot(ahead.x, ahead.y) || 1
        for (let i = 0; i < HANDS; i++) {
          const way = i % 2 ? 1 : -1
          const pair = Math.floor(i / 2)
          const wave = clock * 9 + i * 1.9
          const shoulder = on(way * (0.22 + pair * 0.05), 0.02 + pair * 0.05)
          const rest = on(way * (0.4 + pair * 0.06), 0.1 + pair * 0.08)
          let to = rest
          let grip = false
          if (mode === 'asleep') { to = on(way * (0.09 + pair * 0.1), 0.13 + pair * 0.035 + breath * 0.01); grip = true }
          else if (mode === 'stun') to = on(way * (0.46 + pair * 0.03), 0.14 + pair * 0.1 + Math.sin(wave * 0.5) * 0.03)
          // Two rub together, two reach out, two keep its balance.
          else if (mode === 'stalk') to = pair === 0 ? on(way * (0.045 + Math.sin(wave) * 0.03), 0.17 + Math.cos(wave) * 0.02 * way) : pair === 1 ? on(Math.sign(p.dir) * 0.42 + way * 0.1, -0.1 + Math.sin(wave) * 0.07) : on(way * 0.5, -0.12 + Math.sin(wave * 0.6) * 0.05)
          else if (mode === 'cling') { to = { x: bx + side * (0.36 - pair * 0.05) - side * Math.max(0, Math.sin(wave * 1.7)) * 0.05, y: by - 0.36 + i * 0.1 + Math.sin(wave * 1.7) * 0.06 }; grip = Math.sin(wave * 1.7) > 0 }
          else if (carry && pair === 0) { to = on(way * 0.22, hoist + 0.14); grip = true }
          else if (digging) { const a = p.step * 1.2 + i * 1.6; to = { x: ox + (ahead.x / far) * (0.42 + Math.cos(a) * 0.14) - (ahead.y / far) * Math.sin(a) * 0.24, y: oy + 0.05 + (ahead.y / far) * (0.42 + Math.cos(a) * 0.14) + (ahead.x / far) * Math.sin(a) * 0.24 } }
          else if (mode === 'flee') to = on(way * (0.44 + Math.sin(p.step + i) * 0.06), -0.2 + pair * 0.1 + Math.cos(p.step + i * 2) * 0.12)
          const h = p.hands[i]!
          // Kept as offsets, so that a hand moves with the crab and only chases its pose.
          h.x = damp(h.x, to.x - ox, 20, dt)
          h.y = damp(h.y, to.y - oy, 20, dt)
          const [hx, hy] = [ox + h.x, oy + h.y]
          const mid = elbow(shoulder.x, shoulder.y, hx, hy, 0.27, way * (hy < shoulder.y ? -1 : 1))
          limb(parts, shoulder.x, shoulder.y, mid.x, mid.y, 0.075, { cell: ARM })
          limb(parts, mid.x, mid.y, hx, hy, 0.065, { cell: ARM })
          const point = Math.atan2(hy - mid.y, hx - mid.x)
          parts.put(hx, hy, 0.21, 0.21 * way, { cell: grip ? FIST : HAND, turn: point + (grip ? 0 : Math.sin(wave) * 0.15) })
        }

        if (mode === 'stalk' || mode === 'cling') { const face = on(0, -0.15); glow(face.x, face.y, 1.1, '#ffc24a', 0.28) }
        if (digging && chance(46)) {
          const [ux, uy] = [ahead.x / far, ahead.y / far]
          emit({ kind: 'chip', x: ox + ux * 0.3, y: oy + uy * 0.3, vx: -ux * (3 + Math.random() * 4) + (Math.random() - 0.5) * 2.5, vy: -uy * 3 - 2 - Math.random() * 3, size: 0.06 + Math.random() * 0.1, life: 0.9, gravity: 18, color: rockColor(c.y) })
          if (chance(9)) emit({ kind: 'dust', x: ox + ux * 0.5, y: oy + uy * 0.5, vx: -ux * 2, vy: -1, size: 0.12 + Math.random() * 0.12, life: 0.8, color: rockColor(c.y) })
        } else if (mode === 'flee' && speed > 1 && chance(9)) { const heel = at(-p.dir * 0.45, 0.42); emit({ kind: 'dust', ...heel, vx: -p.vx * 0.2, vy: -0.3, size: 0.12 + Math.random() * 0.1, life: 0.6, color: rockColor(c.y) }) }
      }
    },
    react(e) {
      const c = nearest(last, e)
      if (!c) return
      if (e.cue === 'wake') poise(c).open = 1.5
      if (e.cue === 'steal') { chips(e.x, e.y, '#ffe2a0', 6, 4); sparks(e.x, e.y, '#ffe2a0', 6, 4, 2) }
      if (e.cue !== 'die') return
      // Nothing is left of it but what was never its own.
      for (const [i, cell] of [HEAP, CUP, GEAR, PORT, SPOON, SPOON, HAND, HAND].entries()) {
        const size = cell === HEAP ? 0.9 : cell === HAND ? 0.24 : 0.5
        const a = -Math.PI * (0.1 + (0.8 * i) / 7)
        remains.add({ x: e.x + Math.cos(a) * 0.15, y: e.y - 0.1, vx: Math.cos(a) * (cell === HEAP ? 0.5 : 3), vy: Math.sin(a) * 4 - 1.5, w: size, h: size, cell, turn: 0, spin: (i % 2 ? 1 : -1) * (cell === HEAP ? 1.5 : 8), life: 2.4 + Math.random(), gravity: 16 })
      }
      dust(e.x, e.y, 5, 1.6, '#b8a0c8')
    },
  }
}
