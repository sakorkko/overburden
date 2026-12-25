import { damp } from '../../loop.ts'
import type { Jelly } from '../../sim/creatures/kinds.ts'
import { settings } from '../../settings.ts'
import { line, sculpt, type Pen } from '../paint.ts'
import type { CreatureSlot } from '../slots.ts'
import { createMemory, createRemains, nearest } from './parts.ts'

const [DOME, SKIRT, HEART, THREAD, BEAD, RAG] = [0, 1, 2, 3, 4, 5]
const dome = (g: Pen, k: number) => {
  g.beginPath()
  g.moveTo(0.5 - 0.45 * k, 0.8)
  g.bezierCurveTo(0.5 - 0.5 * k, 0.8 - 0.42 * k, 0.5 - 0.28 * k, 0.8 - 0.68 * k, 0.5, 0.8 - 0.68 * k)
  g.bezierCurveTo(0.5 + 0.28 * k, 0.8 - 0.68 * k, 0.5 + 0.5 * k, 0.8 - 0.42 * k, 0.5 + 0.45 * k, 0.8)
  g.quadraticCurveTo(0.5, 0.8 - 0.12 * k, 0.5 - 0.45 * k, 0.8)
}
/** Glass with a lamp in it: all of it is see-through, and all of it shines a little. */
const art = sculpt(6, 1, 130, g => {
  g.fillStyle = '#1a1440c0'; dome(g, 1.05); g.fill()
  const glass = g.createRadialGradient(0.46, 0.5, 0.04, 0.5, 0.52, 0.5)
  glass.addColorStop(0, '#f6f2ff60'); glass.addColorStop(0.55, '#b7a4ffa0'); glass.addColorStop(1, '#6f58e8f0')
  g.fillStyle = glass; dome(g, 1); g.fill()
  // Veins from the crown to the rim, and light on its shoulder.
  for (const x of [-0.36, -0.2, 0, 0.2, 0.36]) { g.strokeStyle = '#e8e0ffb0'; g.lineWidth = 0.014; g.beginPath(); g.moveTo(0.5 + x * 0.12, 0.15); g.quadraticCurveTo(0.5 + x * 1.05, 0.36, 0.5 + x * 1.12, 0.76); g.stroke() }
  line(g, '#ffffffe0', 0.035, [0.23, 0.4], [0.29, 0.28], [0.38, 0.2])
  for (let i = 0; i < 9; i++) { const x = 0.09 + i * 0.1025; g.fillStyle = '#f0eaff'; g.beginPath(); g.arc(x, 0.785 - Math.sin((i / 8) * Math.PI) * 0.055, 0.022, 0, 7); g.fill() }
  // The skirt: a frill with a wavy hem.
  g.translate(1, 0)
  for (const [k, color] of [[1, '#8a74f0a0'], [0.72, '#cfc0ffa0']] as const) {
    g.fillStyle = color; g.beginPath(); g.moveTo(0.5 - 0.44 * k, 0.12)
    g.quadraticCurveTo(0.5, 0.02, 0.5 + 0.44 * k, 0.12)
    for (let i = 0; i <= 24; i++) g.lineTo(0.5 + (0.44 - i * 0.03667) * k * 1.04, 0.58 * k + Math.sin(i * 1.55) * 0.1 + 0.05)
    g.fill()
  }
  for (let i = 0; i < 7; i++) line(g, '#efe8ff90', 0.016, [0.16 + i * 0.113, 0.12], [0.14 + i * 0.12, 0.42 + (i % 2) * 0.12])
  // The heart: four petals of light.
  g.translate(1, 0)
  for (const [x, y] of [[0.32, 0.5], [0.68, 0.5], [0.44, 0.36], [0.56, 0.36]] as const) {
    const petal = g.createRadialGradient(x, y, 0.02, x, y, 0.19)
    petal.addColorStop(0, '#ffffff'); petal.addColorStop(0.5, '#e2d8ff'); petal.addColorStop(1, '#a890ff00')
    g.fillStyle = petal; g.fillRect(0, 0, 1, 1)
  }
  // A length of thread, lying along x, and the drop at its end.
  g.translate(1, 0)
  line(g, '#9f8cffa0', 0.5, [0.1, 0.5], [0.9, 0.5]); line(g, '#f4f0ff', 0.24, [0.05, 0.5], [0.95, 0.5])
  g.translate(1, 0)
  const drop = g.createRadialGradient(0.46, 0.44, 0.03, 0.5, 0.5, 0.42)
  drop.addColorStop(0, '#ffffff'); drop.addColorStop(0.45, '#cdbcff'); drop.addColorStop(1, '#7a62f000')
  g.fillStyle = drop; g.fillRect(0, 0, 1, 1)
  // What is left of one.
  g.translate(1, 0)
  g.fillStyle = '#9a84ffc0'; g.beginPath(); g.moveTo(0.1, 0.3); g.quadraticCurveTo(0.5, 0.02, 0.9, 0.24); g.lineTo(0.76, 0.5); g.lineTo(0.88, 0.78); g.lineTo(0.55, 0.62); g.lineTo(0.36, 0.92); g.lineTo(0.3, 0.55); g.fill()
  line(g, '#f0eaff', 0.03, [0.14, 0.3], [0.5, 0.13], [0.86, 0.25])
}, g => {
  g.fillStyle = '#ffffff90'; g.fillRect(0, 0, 2, 1)
  g.fillStyle = '#ffffff'; g.fillRect(2, 0, 4, 1)
})

const LIGHT = '#a08cff'
const THREADS = 7
const JOINTS = 8
/** Tiles from the middle to the drops at the ends: just what the simulation lets them reach. */
const LONG = 1.15

/** How each mode holds itself: how fast it beats, how bright it is, how far the threads hang down and how open the bell is. */
const POSES = {
  asleep: { beat: 0.9, light: 0.3, hang: 0.34, open: 0.74 }, drift: { beat: 3.1, light: 1, hang: 1, open: 1 }, stun: { beat: 0, light: 0.1, hang: 0.8, open: 1.14 },
} as const

/** Lantern jelly: rows itself along with its bell, and trails threads that light up from below when they have caught something. */
export const jelly: CreatureSlot<Jelly> = ({ stamps, glow, sparks, flash }) => {
  const threads = stamps(art, { columns: 6, max: 1600, layer: 5.45 })
  const parts = stamps(art, { columns: 6, max: 160, layer: 5.5 })
  const remains = createRemains(parts)
  const poise = createMemory((c: Jelly) => ({ light: 0.3, hang: 0.34, open: 0.74, beat: c.id * 1.7, vx: 0, vy: 0, fed: 0 }))
  let last: readonly Jelly[] = []
  return {
    draw(jellies, { lease, clock, dt }) {
      last = jellies
      remains.draw(lease.dive.world, dt)
      for (const j of jellies) {
        const p = poise(j)
        const pose = POSES[j.mode]
        p.light = damp(p.light, pose.light, 4, dt)
        p.hang = damp(p.hang, pose.hang, 3, dt)
        p.open = damp(p.open, pose.open, 4, dt)
        p.vx = damp(p.vx, j.mode === 'drift' ? j.vx : 0, 3, dt)
        p.vy = damp(p.vy, j.mode === 'drift' ? j.vy : 0, 3, dt)
        p.beat += dt * pose.beat
        p.fed = Math.max(0, p.fed - dt / 1.2)
        // A quick squeeze and a slow opening, like something that swims.
        const squeeze = Math.max(0, Math.sin(p.beat + Math.sin(p.beat) * 0.6)) ** 2 * 0.16
        const lean = Math.max(-0.5, Math.min(0.5, p.vx * 0.22))
        const [c, s] = [Math.cos(lean), Math.sin(lean)]
        const y0 = j.y - squeeze * 0.22 + (j.mode === 'asleep' ? 0.1 : 0)
        const at = (lx: number, ly: number) => [j.x + c * lx - s * ly, y0 + s * lx + c * ly] as const
        const wide = 0.94 * p.open * (1 - squeeze)
        const tall = 0.9 * (1 + squeeze * 0.9) * (2 - p.open) ** 0.4

        for (let i = 0; i < THREADS; i++) {
          const side = i / (THREADS - 1) - 0.5
          const long = LONG * p.hang * (0.72 + 0.28 * Math.sin(i * 2.6 + j.id) ** 2)
          let [x, y] = at(side * wide * 0.72, 0.16)
          for (let k = 1; k <= JOINTS; k++) {
            const down = k / JOINTS
            const [rx, ry] = at(side * wide * 0.72, 0.16)
            // The farther down, the later it follows.
            const sway = Math.sin(clock * 1.3 + i * 0.9 + j.id - down * 3.2) * 0.1 * down + Math.sin(clock * 0.7 + i * 2.1 - down * 5) * 0.05 * down
            const nx = rx + (side * 0.22 * p.hang + sway * p.hang) * down ** 0.7 - p.vx * 0.2 * down ** 1.6
            const ny = ry + (long - 0.16) * down - p.vy * 0.1 * down ** 1.6
            const drink = p.fed ? Math.max(0, Math.sin(clock * (settings.calm ? 3 : 16) + down * 7)) * p.fed * 3 : 0
            threads.put((x + nx) / 2, (y + ny) / 2, Math.hypot(nx - x, ny - y) * 1.25, 0.1 - down * 0.045 + drink * 0.014, { cell: THREAD, turn: Math.atan2(ny - y, nx - x), glow: (0.75 + drink) * p.light + drink * 0.4, fade: 0.9 - down * 0.35 })
            ;[x, y] = [nx, ny]
          }
          threads.put(x, y, 0.1, 0.1, { cell: BEAD, glow: 1.1 * p.light + p.fed * 2 })
        }
        const [sx, sy] = at(0, 0.3 * tall)
        parts.put(sx, sy, wide * (0.86 + squeeze * 0.6), 0.42 * p.hang ** 0.5, { cell: SKIRT, turn: lean, glow: 0.7 * p.light, fade: 0.85 })
        const pulse = 1 + Math.sin(p.beat * 2) * 0.12
        const [hx, hy] = at(0, 0.02)
        parts.put(hx, hy, 0.62 * wide * pulse, 0.6 * pulse, { cell: HEART, turn: lean, glow: (3 + squeeze * 9) * p.light + p.fed * 2 })
        parts.put(...at(0, -0.06), wide, tall, { cell: DOME, turn: lean, glow: (0.55 + squeeze * 2) * p.light + p.fed, fade: 0.94 })
        // A swarm shares its light, or it would drown the cave in white.
        const crowd = jellies.reduce((n, k) => n + (k.mode === 'drift' && Math.hypot(k.x - j.x, k.y - j.y) < 3 ? 1 : 0), 0)
        const share = 1 / Math.max(1, crowd * 0.65)
        glow(j.x, j.y, 3.6, LIGHT, ((0.85 + squeeze * 2) * p.light + p.fed * 0.6) * share)
        glow(j.x, j.y + 1, 1.9, LIGHT, 0.4 * p.light * p.hang * share)
      }
    },
    react(e) {
      const j = nearest(last, e)
      if (!j) return
      if (e.cue === 'drain') { poise(j).fed = 1; sparks(e.x, e.y + 1, '#cdbcff', 12, 3) }
      if (e.cue !== 'die') return
      // Pops like a soap bubble; the rags go on glowing for a while.
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + Math.random() * 0.4
        const size = 0.24 + Math.random() * 0.26
        remains.add({ x: e.x + Math.cos(a) * 0.2, y: e.y + Math.sin(a) * 0.18, vx: Math.cos(a) * 4, vy: Math.sin(a) * 3.4 - 0.8, w: size, h: size, cell: RAG, turn: a, spin: (Math.random() - 0.5) * 5, life: 2 + Math.random() * 1.4, gravity: 1.7, drag: 2.2, glow: 1.6 })
      }
      for (let i = 0; i < 7; i++) remains.add({ x: e.x + (i - 3) * 0.12, y: e.y + 0.4 + Math.random() * 0.5, vx: (i - 3) * 0.5, vy: -0.4, w: 0.4, h: 0.05, cell: THREAD, turn: 1.2 + Math.random() * 0.6, spin: (Math.random() - 0.5) * 3, life: 1.6 + Math.random(), gravity: 2.2, drag: 2.4, glow: 1 })
      flash(e.x, e.y, 4.2, LIGHT, settings.calm ? 0.8 : 1.8, 1.6)
      sparks(e.x, e.y, '#cdbcff', 14, 4)
    },
  }
}
