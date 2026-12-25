import { ORES } from '../sim/content.ts'
import { RELIC_IDS, type RelicId } from '../sim/relics.ts'
import { at } from '../sim/world.ts'
import { BRASS, INK, LAMP, box, disc, figure, line, mixInk, poly, sculpt, slide, type Pen } from './paint.ts'
import type { LeaseSlot } from './slots.ts'
import { KINDS, SPAN, TILE_ART, TILE_SHEET, looseOres } from './tiles.ts'

/** On the 48 by 48 grid of the interface's line icons, whose outlines these share. */
type Paint = { on(d: string, color: string, dark?: string): void; cut(d: string, w?: number, color?: string): void; shine(d: string, w?: number): void }
const IRON = '#8fa0a4'
const BONE = '#e6d4ae'
const WOOD = '#a86c42'
const LIGHT = '#fff2c0'

/** Each is the object its description says it is. `shine` is what gives light of its own. */
const RELIC_ART: Record<RelicId, (p: Paint) => void> = {
  anvil: p => {
    p.on('M4 16h30q7 0 10-4-1 11-13 13l2 9 6 5v4H11v-4l6-5 2-9Q7 24 4 16Z', IRON)
    p.cut('M8 18.500h27q4-.5 6-2', 1.6, '#eef4f0'); p.cut('M24 16V3', 2.6, BRASS); p.cut('M14 39h20M19 27h12'); for (const x of [13, 20, 28]) p.cut(`M${x} 22v0`, 2.4)
  },
  chorus: p => {
    p.cut('M24 7V2', 2.6, BRASS); p.on('M14 8q10-6 20 0 4 12-2 22-4 12-8 14-4-2-8-14-6-10-2-22Z', BONE); p.cut('M16 9q8-4 16 0', 1.4, '#fffaf0'); p.cut('M17 26q2 9 6 14', 0.8, '#a88a62')
    p.shine('M18 14q6 4 12 0M18 20q6 4 12 0M20 26q4 3 8 0', 1.7); p.shine('M40 14q4 6 0 12M8 14q-4 6 0 12', 1)
  },
  fork: p => {
    p.on('M13 4h5v17q0 5 6 5t6-5V4h5v18q0 8-8 9.500V45h-6V31.500Q13 30 13 22Z', '#c8a058'); p.cut('M15 6v16q0 7 7 7.500', 1, '#fff0c0'); p.cut('M21.500 35h5M21.500 39h5', 1.2)
    p.shine('M41 6q4 6 0 13M7 6q-4 6 0 13', 1.6); p.shine('M44.500 3q4 9 0 19M3.500 3q-4 9 0 19', 0.8)
  },
  stove: p => {
    p.cut('M12 40v5M36 40v5', 4, INK); p.cut('M12 40v4M36 40v4', 2, IRON); p.on('M20 18V5h8v13Z', '#6a7478'); p.on('M17 3h14v4H17Z', IRON); p.on('M9 18h30v22H9Z', '#5a5f66', '#23262e')
    p.on('M6 16h36v4H6Z', IRON); p.on('M14 23h20v13H14Z', '#c8472e', '#ff9a3a'); p.shine('M17 34q2-7 4-3 2-8 5-2 2-6 5 5', 2.2); p.cut('M21 23v13M27 23v13', 1.8)
  },
  thread: p => {
    p.cut('M24 9V2', 2.6, BRASS); p.on('M15 12h18v25H15Z', '#c8d8d4', '#7a94a0'); for (let y = 14; y < 36; y += 2.6) p.cut(`M15.500 ${y}l17 1.800`, 0.7, '#5a7480'); p.on('M12 8h24v5H12Z', WOOD); p.on('M12 36h24v5H12Z', WOOD); p.cut('M13.500 9.300h21M13.500 37.300h21', 0.9, '#e8b888')
    p.shine('M15 18l18 3M15 28l18 3', 1.1); p.shine('M33 31q12 2 8 10-3 5-7 3', 1.1)
  },
  skin: p => {
    p.cut('M24 8V2', 2.6, BRASS); p.on('M4 23l5 7 4-3 1-7-6-3ZM44 23l-5 7-4-3-1-7 6-3Z', '#a8886a', '#5a4238'); p.on('M17 6q7 5 14 0l12 9-4 8-5-2 1 21q-11 5-22 0l1-21-5 2-4-8Z', '#d8c0a0', '#8a6a54'); p.cut('M24 10v32', 1); p.cut('M17 7q7 6 14 0', 1.2, '#fff4e0')
    for (const [x, y] of [[18, 25], [21, 33], [29, 22], [30, 30], [27, 38], [16, 37], [32, 37]]) p.shine(`M${x} ${y}h0`, 1.8)
  },
  lung: p => {
    p.on('M22 14v14q-2 14-12 14-6 0-5-10Q7 18 16 14q6-2 6 0Z', '#c890a8', '#5a3458'); p.on('M26 14v14q2 14 12 14 6 0 5-10Q41 18 32 14q-6-2-6 0Z', '#c890a8', '#5a3458'); p.cut('M10 22q-3 8-2 14M31 18q5 4 7 12', 1, '#f0ccd8')
    p.cut('M24 3v16', 5, INK); p.cut('M24 3v16', 3, BRASS); p.shine('M22 20q-6 3-9 12M26 20q6 3 9 12M17 26l-5-1M31 26l5-1', 1.3)
  },
  turbine: p => {
    p.cut('M24 8V2', 2.6, BRASS); p.on('M24 7a18 18 0 1 0 .1 0Z', IRON); p.on('M24 10.500a14.500 14.500 0 1 0 .1 0Z', '#23303a', '#0f1820')
    p.on('M24 25Q18 14 24 11.500q7 3 0 13.500ZM24 25q11-6 13.500 0-3 7-13.500 0ZM24 25q6 11 0 13.500-7-3 0-13.500ZM24 25q-11 6-13.500 0 3-7 13.500 0Z', BRASS); p.shine('M24 23a2.200 2.200 0 1 0 .1 0Z', 2.2); for (let i = 0; i < 8; i++) p.cut(`M${24 + Math.cos(i * 0.785) * 16.3} ${25 + Math.sin(i * 0.785) * 16.3}h0`, 1.7, '#eef4f0')
  },
  latch: p => { p.cut('M14 11V2', 2.6, BRASS); p.on('M20 18h16q6 0 6 7t-6 7h-6v-6h5v-2H20Z', '#d8a850'); p.on('M8 10h12v30H8Z', '#7f6a52', '#3a2c28'); p.cut('M10 12.500h8', 1.2, '#d8c0a0'); for (const y of [15.5, 34.5]) p.shine(`M14 ${y}h0`, 3); p.cut('M22 20h14', 1, '#fff0c0'); p.cut('M10 20q4 3 8 0M10 25q4 3 8 0M10 30q4 3 8 0', 1.1) },
  knife: p => { p.on('M20 24V7q2-5 4-5 5 9 4 22Z', '#dfe8ea', '#8a9aa4'); p.cut('M22 21V8q1-3 2-3', 0.9, '#ffffff'); p.on('M21 28h7l1 15q-4 4-9 0Z', WOOD); p.cut('M24.500 33h0M24.500 39h0', 2.2, BRASS); p.on('M19 24h10v4H19Z', BRASS); p.shine('M27.500 21q1-9-3-17', 1) },
  ballast: p => { p.cut('M24 14V4M19 4h10', 4.4, INK); p.cut('M24 14V4M19 4h10', 2.4, BRASS); p.on('M12 16q12-7 24 0 9 11 5 21-17 9-34 0-4-10 5-21Z', '#7f8288', '#2e3038'); p.cut('M13 18.500q11-6 22-.5', 1.4, '#c4c8cc'); for (const [x, y] of [[14, 34], [35, 24], [30, 19], [12, 24]]) p.cut(`M${x} ${y}l2 1`, 1.4); p.shine('M16 27h16M19 33h10', 1.8) },
  rag: p => { p.cut('M24 9V2', 2.6, BRASS); p.on('M19 8h10l3 12q5 8 7 22-7-4-9 1-4-5-7 0-4-5-7 0-3-4-8 0 2-14 8-23Z', '#b85a44', '#5a2430'); p.cut('M20 25l-3 14M25 26v12M29 25l4 14', 1); p.cut('M20 10l-2 8M27 10l1 7', 1, '#f0a890'); p.on('M16 18.500q8 4 16.500 0l1 3.500q-9 4-18.500 0Z', BRASS); p.shine('M18 21.500q6 2 13 0', 1) },
}
const CELL = 1.1
const onGrid = (shining: boolean) => (g: Pen) => RELIC_IDS.forEach((id, i) => {
  g.save()
  g.translate(i * CELL + 0.07, 0.07)
  g.scale(0.02, 0.02)
  const stroke = (d: string, color: string, w: number) => { g.strokeStyle = color; g.lineWidth = w; g.stroke(new Path2D(d)) }
  RELIC_ART[id]({
    on(d, color, dark = mixInk(color, INK, 0.55)) {
      if (shining) return
      stroke(d, INK, 3.4)
      g.fillStyle = slide(g, 8, 4, 40, 44, mixInk(color, '#ffffff', 0.4), color, dark)
      g.fill(new Path2D(d))
    },
    cut(d, w = 1.5, color = INK) { if (!shining) stroke(d, color, w) },
    shine(d, w = 1.6) { if (!shining) stroke(d, INK, w + 1.6); stroke(d, shining ? '#ffffff' : LIGHT, w) },
  })
  g.restore()
})

const crateArt = () => sculpt(1.3, 1.7, 130, g => {
  line(g, INK, 0.12, [0.98, 0.9], [0.98, 0.24]); line(g, '#9aa39c', 0.055, [0.98, 0.9], [0.98, 0.24])
  box(g, INK, 0.8, 0.02, 0.36, 0.34, 0.08); box(g, LIGHT, 0.86, 0.08, 0.24, 0.22, 0.05); for (const x of [0.94, 1.02]) line(g, INK, 0.025, [x, 0.06], [x, 0.32])
  g.translate(0.65, 1.2); g.rotate(-0.05); g.translate(-0.65, -1.2)
  box(g, INK, 0.05, 0.76, 1.12, 0.88, 0.05); box(g, slide(g, 0, 0.8, 1.1, 1.6, '#7fc0ba', '#3f8a8c', '#17464c'), 0.1, 0.81, 1.02, 0.78, 0.03)
  for (const y of [1.03, 1.3]) line(g, '#0f343a', 0.03, [0.12, y], [1.1, y])
  for (const x of [0.2, 0.86]) { box(g, INK, x - 0.03, 0.74, 0.21, 0.91); box(g, slide(g, x, 0, x + 0.15, 0, '#ffe0a0', BRASS, '#7a4e20'), x, 0.77, 0.15, 0.85); for (const y of [0.88, 1.5]) disc(g, INK, x + 0.075, y, 0.026) }
  g.fillStyle = '#efe5d0'; g.font = '700 .17px "Courier Prime", ui-monospace, monospace'; g.textAlign = 'center'; g.fillText('YOURS', 0.61, 1.23, 0.44)
}, g => box(g, '#ffffff', 0.86, 0.08, 0.24, 0.22, 0.05))

/** One leaf of a casket, the plinth a keeper leaves its things on, and the hook a plate hangs from: cells of 1.2 tiles. */
const holdersArt = sculpt(3.6, 1.2, 130, g => {
  poly(g, INK, [0.1, 0.42], [1.14, 0.02], [1.14, 1.18], [0.1, 1.18]); poly(g, slide(g, 0.1, 0, 1.1, 1.1, '#fff0b8', '#d6a24a', '#7c4f1e'), [0.17, 0.47], [1.08, 0.12], [1.08, 1.11], [0.17, 1.11])
  poly(g, '#3a2418', [0.34, 0.6], [0.94, 0.38], [0.94, 0.95], [0.34, 0.95]); g.strokeStyle = '#fff6cf'; g.lineWidth = 0.05; g.beginPath(); g.arc(0.94, 0.68, 0.2, 1.7, 4.6); g.stroke()
  g.translate(1.2, 0)
  box(g, INK, 0.02, 0.42, 1.16, 0.3, 0.05); box(g, slide(g, 0, 0.45, 0, 0.7, '#7f93a8', '#3c4658'), 0.06, 0.46, 1.08, 0.22, 0.03); box(g, INK, 0.14, 0.66, 0.92, 0.54); box(g, slide(g, 0.1, 0, 1.1, 0, '#5a687c', '#2f3848', '#1c2230'), 0.18, 0.7, 0.84, 0.5)
  line(g, '#7fc4cc', 0.035, [0.18, 0.94], [0.42, 0.94], [0.52, 0.84], [0.68, 0.84], [0.78, 0.94], [1.02, 0.94])
  g.translate(1.2, 0)
  line(g, INK, 0.13, [0.6, 0], [0.6, 0.5]); line(g, '#9aa39c', 0.06, [0.6, 0], [0.6, 0.5]); for (const [c, w] of [[INK, 0.13], [BRASS, 0.065]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0.6, 0.68, 0.18, -1.57, 2.4); g.stroke() }
}, g => { g.strokeStyle = '#ffffff'; g.lineWidth = 0.05; g.beginPath(); g.arc(0.94, 0.68, 0.2, 1.7, 4.6); g.stroke(); line(g, '#ffffff', 0.035, [1.38, 0.94], [1.62, 0.94], [1.72, 0.84], [1.88, 0.84], [1.98, 0.94], [2.22, 0.94]) })
const [LEAF, PLINTH, HOOK] = [0, 1, 2]

/** What lies in the open for whoever drives up to it: the lost hold, hoards, relics on offer, and plates hung on a pump. */
export const finds: LeaseSlot = ({ group, glow, stamps, sparks, flash, emit }) => {
  const crate = figure(crateArt(), 1.3, 1.7, 0, 0, 5, { gloss: 0.6, fill: 0.1 })
  group.add(crate.mesh)
  const holders = stamps(holdersArt, { columns: 3, max: 40, layer: 4.4 })
  const lying = stamps(TILE_ART, { ...TILE_SHEET, max: 20, layer: 4.5 })
  const ores = stamps(looseOres(), { columns: ORES.length, max: 80, layer: 4.5 })
  // In front of the keepers: one that is beaten beside its hatch lies down over what it leaves.
  const relics = stamps(sculpt(RELIC_IDS.length * CELL, CELL, 120, onGrid(false), onGrid(true)), { columns: RELIC_IDS.length, max: 24, layer: 5.55 })
  /** A casket that has just come open, and since when, by the wall clock: the game holds its breath while a relic is on offer. */
  let opening: { x: number; y: number; since: number } | undefined

  return {
    react(e) {
      if (e.type === 'found' && e.what === 'casket') {
        opening = { x: e.x, y: e.y, since: performance.now() }
        flash(e.x, e.y, 5, '#ffe2a0', 2, 1)
      }
      if (e.type === 'relic' && e.cue === 'hooked') sparks(e.x, e.y, '#ffe2a0', 18, 5, 2)
    },
    draw(lease, { clock, row, chance }) {
      const { seen } = lease.dive.world
      const near = ({ x, y }: { x: number; y: number }) => Math.abs(y - row) < 12 && seen[at(Math.floor(x), Math.floor(y))] === 1
      crate.mesh.visible = !!lease.crate
      if (lease.crate) {
        const { x, y } = lease.crate
        // A slow lamp: on, and a long breath, and on.
        const beat = 0.55 + 0.45 * Math.sin(clock * 2.1)
        crate.mesh.position.set(x, 0.38 - y, 0)
        crate.glow.value = 1.2 + beat * 3
        glow(x + 0.33, y - 1.05, 1.4, LIGHT, 0.5 + beat * 0.5)
        glow(x + 0.33, y - 1, 7, LAMP, 0.25 + beat * 0.4)
      }
      for (const h of lease.hoards.filter(near)) {
        const wide = Math.min(3, h.ores.length)
        h.ores.forEach((id, i) => {
          const [k, up] = [i % 3, Math.floor(i / 3)]
          ores.put(h.x + (k - (wide - 1) / 2) * 0.42 + (up % 2) * 0.16, h.y + 0.22 - up * 0.3, 0.56, 0.56, { cell: ORES.findIndex(o => o.id === id), turn: Math.sin(i * 7.3) * 0.5, glow: 1 + Math.max(0, Math.sin(clock * 1.9 - i * 1.3)) * 0.6 })
        })
        glow(h.x, h.y, 2.2, '#ffe0a0', 0.4)
        if (chance(1.2)) emit({ kind: 'spark', x: h.x + (Math.random() - 0.5) * 1.2, y: h.y + 0.2 - Math.random() * 0.5, vx: 0, vy: -0.3, size: 0.035, life: 0.7, color: '#fff6d0' })
      }
      for (const o of lease.offers.filter(near)) {
        const count = o.relics.length
        const kept = o.from === 'keeper'
        const fresh = opening && Math.abs(opening.x - o.x) + Math.abs(opening.y - o.y) < 0.1
        const open = fresh ? Math.min(1, (performance.now() - opening!.since) / 1100) : 1
        const wide = 1 - (1 - open) ** 3
        // The leaves turn on their outer edges: seen from the front they only get narrower.
        if (!kept) for (const s of [-1, 1]) holders.put(o.x + s * (0.22 + wide * 0.34), o.y - 0.02, s * -0.44 * (1 - wide * 0.55), 0.96, { cell: LEAF, turn: s * wide * 0.12, glow: 1.5 })
        o.relics.forEach((id, i) => {
          const x = o.x + (i - (count - 1) / 2) * 1.12
          const y = o.y - (kept ? 0.62 : 0.05 + wide * 0.35) + Math.sin(clock * 1.6 + i * 2) * 0.05
          if (kept) holders.put(x, o.y + 0.2, 1, 0.6, { cell: PLINTH, glow: 0.8 + Math.sin(clock * 1.6 + i * 2) * 0.3 })
          const size = kept ? 0.95 : 0.3 + wide * 0.6
          relics.put(x, y, size, size, { cell: RELIC_IDS.indexOf(id), turn: Math.sin(clock * 0.9 + i * 1.7) * 0.07, glow: 1.6 + Math.sin(clock * 2.2 + i) * 0.4 })
          glow(x, y, 1.9, '#ffe6a8', 0.75)
          if (chance(1.5)) emit({ kind: 'spark', x: x + (Math.random() - 0.5) * 0.8, y: y + 0.3, vx: 0, vy: -0.6, size: 0.03, life: 1, color: '#ffeebc' })
        })
        if (!kept && open < 1) glow(o.x, o.y, 4, '#fff0c0', (1 - open) * 1.6)
      }
      for (const p of lease.plates) if (!p.buried && !p.found && near(p)) {
        const sway = Math.sin(clock * 1.1 + p.n) * 0.05
        holders.put(p.x + 0.5, p.y - 0.18, 0.8, 0.8, { cell: HOOK })
        lying.put(p.x + 0.5 + sway * 0.4, p.y + 0.42, SPAN, SPAN, { cell: KINDS.plate, turn: -sway, flash: Math.max(0, Math.sin(clock * 0.8 + p.n) - 0.985) * 14 })
        glow(p.x + 0.5, p.y + 0.4, 1.8, '#d8f0ec', 0.4)
      }
    },
  }
}
