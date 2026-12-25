import { max } from 'three/tsl'
import { damp } from '../../loop.ts'
import { ORES } from '../../sim/content.ts'
import type { Snapshell } from '../../sim/creatures/kinds.ts'
import { settings } from '../../settings.ts'
import { here, wash } from '../light.ts'
import { INK, disc, inAir, line, mixInk, outline, poly, sculpt, slide } from '../paint.ts'
import type { CreatureSlot } from '../slots.ts'
import { TILE_ART, TILE_SHEET } from '../tiles.ts'
import { createMemory, createRemains, nearest } from './parts.ts'

const [COIL, VALVE, FLESH, NECK, SHARD] = [0, 1, 2, 3, 4]
/** All face right. The coil sits in the rock; the rest comes out of it on the neck. */
const art = sculpt(5, 1, 150, g => {
  // Every rib the same width and the same distance from the next: no fossil in the rock is that tidy.
  disc(g, INK, 0.47, 0.5, 0.43)
  for (let i = 72; i >= 0; i--) {
    const a = i * 0.262
    const r = 0.03 + i * 0.0047
    const thick = 0.026 + i * 0.00138
    const [x, y] = [0.47 + Math.cos(a) * r, 0.5 + Math.sin(a) * r]
    disc(g, INK, x, y, thick + 0.012)
    disc(g, mixInk(i % 2 ? '#e6ddc8' : '#a59c94', '#4c4a58', (1 - i / 72) * 0.45), x, y, thick)
    if (i % 2 && i > 20) disc(g, '#fffaf0', x + Math.cos(a) * thick * 0.35, y + Math.sin(a) * thick * 0.35, thick * 0.3)
  }
  disc(g, '#d8fff4', 0.47, 0.5, 0.026)
  // The upper valve, hinged at its lower left; the other one is the same, mirrored.
  g.translate(1, 0)
  for (let i = 0; i < 5; i++) { const x = 0.34 + i * 0.13; poly(g, INK, [x - 0.07, 0.5], [x + 0.075, 0.5], [x + 0.03, 0.665]); poly(g, '#fffaf0', [x - 0.045, 0.49], [x + 0.05, 0.49], [x + 0.025, 0.625]) }
  outline(g, slide(g, 0, 0.08, 0, 0.55, '#fff6e6', '#dccfba', '#8d8088'), 0.035, [0.05, 0.52], [0.06, 0.34], [0.2, 0.16], [0.45, 0.08], [0.7, 0.13], [0.88, 0.28], [0.96, 0.5], [0.8, 0.535], [0.6, 0.505], [0.4, 0.535], [0.2, 0.51])
  for (const [x, y] of [[0.24, 0.17], [0.44, 0.12], [0.64, 0.14], [0.81, 0.25]] as const) line(g, '#80757e', 0.026, [0.1, 0.48], [(x + 0.1) / 2 + 0.02, (y + 0.48) / 2 - 0.06], [x, y])
  line(g, '#c8fff0', 0.022, [0.2, 0.49], [0.4, 0.51], [0.6, 0.48], [0.8, 0.51], [0.93, 0.48])
  // What it hides: soft folds round a hollow for the pearl.
  g.translate(1, 0)
  disc(g, INK, 0.48, 0.5, 0.44, 0.4)
  disc(g, slide(g, 0.1, 0.1, 0.8, 0.9, '#ffb0a4', '#e8625a', '#7c2638'), 0.48, 0.5, 0.4, 0.36)
  for (const k of [0.31, 0.24]) { g.strokeStyle = '#9c3444'; g.lineWidth = 0.028; g.beginPath(); g.ellipse(0.5, 0.5, k * 1.1, k, 0, 0.5, 5.8); g.stroke() }
  disc(g, '#4a1428', 0.54, 0.5, 0.17, 0.15)
  // The neck: a wrinkled grey sleeve.
  g.translate(1, 0)
  outline(g, slide(g, 0, 0.2, 0, 0.8, '#b8b0b4', '#777084', '#373246'), 0.03, [0.03, 0.2], [0.97, 0.26], [0.97, 0.74], [0.03, 0.8])
  for (const x of [0.2, 0.4, 0.6, 0.8]) line(g, '#3e3850', 0.03, [x, 0.27], [x + 0.05, 0.5], [x, 0.73])
  // A piece of rib, for when it has been drilled.
  g.translate(1, 0)
  outline(g, slide(g, 0.1, 0.1, 0.8, 0.9, '#fff6e6', '#c9bda8', '#7a6e78'), 0.04, [0.12, 0.62], [0.22, 0.28], [0.56, 0.14], [0.86, 0.3], [0.7, 0.46], [0.46, 0.5], [0.34, 0.78])
}, g => { g.fillStyle = '#ffffff22'; g.fillRect(0, 0, 2, 1); g.fillRect(3, 0, 1, 1); disc(g, '#ffffffa0', 2.48, 0.5, 0.4, 0.36) })
const PEARL = ORES.findIndex(o => o.id === 'pearlstone')

/** How far the head is out of the rock in tiles, how wide it gapes in radians, and how quickly it gets there. */
const POSES = {
  shut: { out: -0.24, gape: 0, rate: 5 }, creak: { out: -0.06, gape: 0.3, rate: 6 }, snap: { out: 0.6, gape: 0, rate: 45 },
  open: { out: 0.2, gape: 0.92, rate: 11 }, spent: { out: -0.26, gape: 0.03, rate: 7 },
} satisfies Record<Snapshell['mode'], { out: number; gape: number; rate: number }>

/** Snapshell: breathes, creaks with an amber light in the crack, bites, and hangs open round its pearl. */
export const snapshell: CreatureSlot<Snapshell> = ({ stamps, glow, dust, chips, emit, sparks, flash }) => {
  // The coil is lit the way the rock face round it is.
  const set = stamps(art, { columns: 5, max: 40, layer: 2.5, lamp: max(wash(here), inAir()) })
  const parts = stamps(art, { columns: 5, max: 260, layer: 5.55 })
  const pearls = stamps(TILE_ART, { ...TILE_SHEET, max: 20, layer: 5.56 })
  const lids = stamps(art, { columns: 5, max: 80, layer: 5.57 })
  const remains = createRemains(parts)
  const poise = createMemory((_: Snapshell) => ({ out: POSES.shut.out, gape: 0, breath: Math.random() }))
  let last: readonly Snapshell[] = []
  return {
    draw(shells, { lease, clock, dt }) {
      last = shells
      const { world, drill } = lease.dive
      remains.draw(world, dt)
      for (const c of shells) {
        const { x, face, mode } = c
        const p = poise(c)
        const pose = POSES[mode]
        const still = settings.calm ? 0 : 1
        const drilled = drill?.tx === Math.floor(x) && drill.ty === Math.floor(c.y)
        // One breath in three seconds, let out in a puff at the lips: the fair warning.
        const before = p.breath
        p.breath = (p.breath + dt / (mode === 'spent' ? 1.1 : 3)) % 1
        const sigh = mode === 'shut' || mode === 'spent' ? Math.max(0, Math.sin(p.breath * Math.PI * 2)) ** 3 : 0
        if (sigh && before < 0.2 && p.breath >= 0.2) for (let i = 0; i < 4; i++) emit({ kind: 'dust', x: x + face * 0.6, y: c.y + (Math.random() - 0.5) * 0.3, vx: face * (1 + Math.random() * 1.4), vy: -0.5 - Math.random() * 0.7, size: 0.05 + Math.random() * 0.05, life: 1.1 + Math.random() * 0.8, color: '#e8fff6' })
        p.out = damp(p.out, pose.out, pose.rate, dt)
        p.gape = damp(p.gape, pose.gape, pose.rate, dt)
        const tremble = ((mode === 'creak' ? 0.02 : 0) + (drilled ? 0.03 : 0)) * Math.sin(clock * 61) * still
        // Hanging open it slowly gives in, and shuts in good time.
        const gape = p.gape + sigh * 0.07 + (mode === 'open' ? Math.sin(clock * 7) * 0.03 - Math.max(0, 0.35 - c.t) * 1.1 : 0) + tremble * 2
        const y = c.y + tremble
        const swell = 1 + sigh * 0.02 + (mode === 'creak' ? 0.03 : 0)
        set.put(x - face * 0.03, y, 1.2 * swell * face, 1.2 * swell, { cell: COIL, turn: -face * Math.max(0, p.out) * 0.25 })

        // The jaw: `hinge` is where both valves are held.
        // Shut, they are drawn in and only lips to the coil, so that it passes for a fossil.
        const size = Math.max(0.6, Math.min(1, 0.6 + (p.out + 0.24) * 1.2))
        const hinge = x + face * (0.12 + p.out + (1 - size) * 0.62)
        if (p.out > 0.08) parts.put(x + face * (0.2 + p.out / 2), y, (p.out + 0.35) * face, 0.62 - p.out * 0.25, { cell: NECK })
        if (gape > 0.1) {
          const show = Math.min(1, gape / 0.5)
          parts.put(hinge + face * 0.3, y, 0.66 * face, 0.2 + 0.52 * show, { cell: FLESH, glow: mode === 'open' ? 1.5 + Math.sin(clock * 5) * 0.2 * still : 0.2 })
          if (show > 0.4) pearls.put(hinge + face * 0.36, y, 0.62 * show, 0.62 * show, { cell: PEARL, glow: 2 })
        }
        for (const side of [1, -1]) {
          const turn = -gape * face * side
          const [vx, vy] = [face * 0.29 * size * Math.cos(turn), face * 0.29 * size * Math.sin(turn)]
          lids.put(hinge + vx, y + vy, 0.68 * size * face, 0.86 * size * side, { cell: VALVE, turn })
        }
        if (mode === 'creak') glow(x + face * 0.5, y, 1.7, '#ffb347', 0.55 + (0.8 - c.t) * 0.8)
        if (mode === 'open') { glow(hinge + face * 0.45, y, 2.2, '#ff8a80', 0.55); glow(hinge + face * 0.4, y, 1, '#ffe8f4', 0.5) }
      }
    },
    react(e) {
      const c = nearest(last, e)
      if (!c) return
      const lip = c.x + c.face * 0.55
      if (e.cue === 'creak') dust(lip, c.y, 5, 1.2, '#cfe0d6')
      if (e.cue === 'snap') { dust(lip + c.face * 0.4, c.y, 4, 2.4, '#cfe0d6'); chips(lip + c.face * 0.55, c.y, '#fff6e6', 4, 3) }
      if (e.cue !== 'die') return
      // It comes apart along its tidy ribs; the two valves clatter down last.
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7
        remains.add({ x: c.x + Math.cos(a) * 0.3, y: c.y + Math.sin(a) * 0.3, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 2 - 2, w: 0.42, h: 0.42, cell: SHARD, turn: a, spin: (i % 2 ? 1 : -1) * 5, life: 1.6 + Math.random(), gravity: 15 })
      }
      for (const side of [1, -1]) remains.add({ x: c.x + c.face * 0.3, y: c.y - side * 0.15, vx: c.face * (1 + side * 0.6), vy: -3 - side, w: 0.68 * c.face, h: 0.86 * side, cell: VALVE, turn: 0, spin: side * 6, life: 2.8, gravity: 15 })
      sparks(c.x, c.y, '#ffe8f4', 10, 4, 2)
      flash(c.x, c.y, 2.4, '#ffe8f4', settings.calm ? 0.4 : 1, 0.6)
    },
  }
}
