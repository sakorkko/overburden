import { damp } from '../../loop.ts'
import type { Worm } from '../../sim/creatures/kinds.ts'
import { at as tileIndex } from '../../sim/world.ts'
import { settings } from '../../settings.ts'
import { rockColor } from '../mood.ts'
import { INK, disc, line, outline, poly, sculpt, slide } from '../paint.ts'
import type { CreatureSlot } from '../slots.ts'
import { createMemory, createRemains, nearest } from './parts.ts'

const [RING, MAW, LIP, BRISTLE] = [0, 1, 2, 3]
/** All of them face right, the way the worm goes. */
const art = sculpt(4, 1, 120, g => {
  // One ring: pale and wet, with the gut showing through.
  disc(g, INK, 0.5, 0.5, 0.35, 0.47)
  disc(g, slide(g, 0, 0.05, 0, 0.95, '#ffffff', '#f4ecdf', '#cfc2c0', '#8a7c92'), 0.5, 0.5, 0.33, 0.44)
  g.globalAlpha = 0.35
  disc(g, '#a07a86', 0.62, 0.54, 0.2, 0.17)
  g.globalAlpha = 1
  // The throat: a dark hole in a thick collar.
  g.translate(1, 0)
  disc(g, INK, 0.46, 0.5, 0.42, 0.46)
  disc(g, slide(g, 0, 0.05, 0, 0.95, '#fffaf0', '#d2c8c0', '#5c5268'), 0.45, 0.5, 0.38, 0.42)
  disc(g, '#241420', 0.6, 0.5, 0.25, 0.32)
  disc(g, '#9a5410', 0.58, 0.5, 0.13, 0.18)
  // A lip, hinged at the left, with the teeth on its lower edge.
  g.translate(1, 0)
  for (const x of [0.4, 0.58, 0.74]) { poly(g, INK, [x - 0.1, 0.5], [x + 0.09, 0.5], [x + 0.03, 0.82]); poly(g, '#fff8e8', [x - 0.06, 0.5], [x + 0.055, 0.5], [x + 0.025, 0.74]) }
  outline(g, slide(g, 0, 0.12, 0, 0.6, '#fffaf0', '#d6ccc4', '#7c7084'), 0.035, [0.1, 0.52], [0.13, 0.28], [0.34, 0.14], [0.62, 0.2], [0.88, 0.42], [0.86, 0.54], [0.5, 0.56])
  line(g, '#857890', 0.03, [0.3, 0.24], [0.3, 0.46]); line(g, '#857890', 0.03, [0.5, 0.24], [0.52, 0.46])
  // A bristle, rooted at the left.
  g.translate(1, 0)
  outline(g, slide(g, 0, 0.4, 0, 0.6, '#f4ecdf', '#8a7f92'), 0.03, [0.08, 0.4], [0.5, 0.36], [0.94, 0.52], [0.5, 0.54], [0.08, 0.6])
}, g => { g.fillStyle = '#ffffff26'; g.fillRect(0, 0, 4, 1); disc(g, '#ffffff', 1.58, 0.5, 0.13, 0.18) })

/** Rings along the body, and how far apart. */
const RINGS = 15
const GAP = 0.118
/** Where a ring is thickest, as a share of the way back. */
const girth = (i: number) => 0.2 + 0.24 * Math.sin(Math.PI * Math.min(1, 0.32 + (i / RINGS) * 0.68)) ** 0.8

/** Siltworm: rows itself along the way its head came. Its throat lights up amber when it is about to bite. */
export const worm: CreatureSlot<Worm> = ({ stamps, glow, dust, chips, emit }) => {
  const parts = stamps(art, { columns: 4, max: 900, layer: 5.7 })
  const remains = createRemains(parts)
  const poise = createMemory((_: Worm) => ({ gape: 0, wave: 0, beat: Math.random() * 6 }))
  let last: readonly Worm[] = []

  /** Points at even steps along the path of the head, so nothing jumps when the trail does. */
  const spine = (w: Worm) => {
    const path = [w, ...w.trail]
    const points: { x: number; y: number }[] = []
    let [leg, along] = [0, 0]
    for (let i = 0; i < RINGS; i++) {
      for (;;) {
        const [a, b] = [path[leg]!, path[leg + 1]!]
        const long = Math.hypot(b.x - a.x, b.y - a.y)
        if (along <= long || leg === path.length - 2) {
          const k = long ? along / long : 0
          points.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })
          break
        }
        along -= long
        leg++
      }
      along += GAP
    }
    return points
  }

  return {
    draw(worms, { lease, clock, dt, chance }) {
      last = worms
      remains.draw(lease.dive.world, dt)
      const { world, x: bx, y: by } = lease.dive
      for (const w of worms) {
        const p = poise(w)
        const asleep = w.mode === 'asleep'
        const near = w.mode === 'hunt' ? Math.max(0, Math.min(1, 2.6 - Math.hypot(w.x - bx, w.y - by))) : 0
        p.gape = damp(p.gape, { asleep: 0, hunt: 0.22 + near * 0.75, retreat: 0.05, stun: 0.6 }[w.mode], 12, dt)
        p.wave = damp(p.wave, { asleep: 0, hunt: 0.1, retreat: 0.07, stun: 0 }[w.mode], 6, dt)
        p.beat += dt * { asleep: 1.2, hunt: 11, retreat: 17, stun: 0 }[w.mode]
        const shiver = w.mode === 'stun' && !settings.calm ? Math.sin(clock * 55) * 0.014 : 0

        const points = spine(w)
        const at = points.map((q, i) => {
          const [a, b] = [points[Math.max(0, i - 1)]!, points[Math.min(RINGS - 1, i + 1)]!]
          const turn = Math.atan2(a.y - b.y, a.x - b.x)
          const off = Math.sin(p.beat - i * 0.62) * p.wave * Math.min(1, 0.35 + i / 9) + shiver * (i % 2 ? 1 : -1)
          return { x: q.x - Math.sin(turn) * off, y: q.y + Math.cos(turn) * off, turn: turn + Math.cos(p.beat - i * 0.62) * p.wave * 2.2 }
        })
        // Head first: each ring then shows its front edge, which is the one the Bell lights. The mouth comes over them all.
        for (let i = 1; i < RINGS; i++) {
          const { x, y, turn } = at[i]!
          // It may come out of tunnels nobody has seen, and must not give them away.
          if (!world.seen[tileIndex(Math.floor(x), Math.floor(y))]) continue
          const size = girth(i) * (1 + Math.sin(asleep ? clock * 1.7 - i * 0.3 : p.beat * 0.5 - i * 0.8) * 0.06)
          if (i % 2 && i < RINGS - 2) for (const side of [-1, 1]) {
            const sweep = turn + side * (1.95 + (asleep ? 0.55 : Math.sin(p.beat - i * 0.8) * 0.5))
            const long = size * 0.62
            parts.put(x + Math.cos(sweep) * (size * 0.3 + long * 0.3), y + Math.sin(sweep) * (size * 0.3 + long * 0.3), long, 0.2 * -side, { cell: BRISTLE, turn: sweep })
          }
          parts.put(x, y, size, size, { cell: RING, turn })
        }
        const { x, y, turn } = at[1]!
        const [c, s] = [Math.cos(turn), Math.sin(turn)]
        const [hx, hy] = [x + c * 0.09, y + s * 0.09]
        parts.put(hx, hy, 0.5, 0.48, { cell: MAW, turn, glow: 0.4 + near * 9 })
        for (const side of [1, -1]) {
          const open = -side * p.gape * 0.85
          const [lx, ly] = [0.02 + 0.17 * Math.cos(open), side * (-0.02 - p.gape * 0.1) + 0.17 * Math.sin(open)]
          parts.put(hx + c * lx - s * ly, hy + s * lx + c * ly, 0.42, 0.4 * side, { cell: LIP, turn: turn + open })
        }
        if (near) glow(hx + c * 0.2, hy + s * 0.2, 1.3, '#ffa62b', near * 0.7)
        if ((w.mode === 'hunt' || w.mode === 'retreat') && chance(9)) { const q = at[4 + Math.floor(Math.random() * 10)]!; emit({ kind: 'dust', x: q.x, y: q.y + 0.12, vx: (Math.random() - 0.5) * 0.8, vy: 0.2, size: 0.1 + Math.random() * 0.1, life: 0.8, color: rockColor(q.y) }) }
      }
    },
    react(e) {
      if (e.cue === 'stunned') dust(e.x, e.y, 3, 1, '#9fe0dc')
      if (e.cue !== 'die') return
      const w = nearest(last, e)
      if (!w) return
      // Bitten through: the front flops one way, the tail the other.
      spine(w).forEach((q, i) => {
        const half = i < RINGS / 2 ? 1 : -1
        const size = girth(i)
        remains.add({ x: q.x, y: q.y, vx: half * 1.6 + (Math.random() - 0.5) * 0.7, vy: -2.6 - Math.abs(i - RINGS / 2) * 0.12, w: size, h: size, cell: i ? RING : MAW, turn: Math.random() * 6, spin: half * 5, life: 1.6 + Math.random() * 0.8, gravity: 15 })
      })
      chips(e.x, e.y, '#e8dfd2', 5, 3)
      dust(e.x, e.y, 6, 2, '#d8cfc8')
    },
  }
}
