import { settings } from '../settings.ts'
import { LIDS, WORLD_W } from '../sim/content.ts'
import { HATCH, WHEEL } from '../sim/lease.ts'
import { at, solid } from '../sim/world.ts'
import { ease, flood, hatchShut, plainOf, seaRow, shoot, swimway } from './film.ts'
import { createHall } from './hall.ts'
import { INK, box, disc, line, poly, sculpt, slide } from './paint.ts'
import type { LeaseSlot } from './slots.ts'
import { KINDS, SPAN, TILE_ART, TILE_SHEET } from './tiles.ts'
import { createWater } from './water.ts'

const FRY = 34
/** A thing that swims, lit from inside, then a plate with a fresh weld round it. Cells of one tile. */
const smallArt = sculpt(2, 1, 100, g => {
  poly(g, '#0c3a4a', [0.98, 0.5], [0.72, 0.36], [0.4, 0.36], [0.2, 0.5], [0.02, 0.32], [0.08, 0.5], [0.02, 0.68], [0.2, 0.5], [0.4, 0.64], [0.72, 0.64])
  poly(g, '#e8fffa', [0.94, 0.5], [0.74, 0.4], [0.46, 0.39], [0.24, 0.5], [0.08, 0.38], [0.12, 0.5], [0.08, 0.62], [0.24, 0.5], [0.46, 0.61], [0.74, 0.6]); poly(g, '#58c8c8', [0.6, 0.38], [0.46, 0.24], [0.4, 0.4]); disc(g, '#0c3a4a', 0.8, 0.47, 0.035)
  g.translate(1, 0)
  box(g, INK, 0, 0.2, 1, 0.42, 0.03); box(g, slide(g, 0, 0.22, 0, 0.6, '#c8d0ca', '#75838a', '#39464e'), 0.03, 0.23, 0.94, 0.36, 0.02)
  line(g, '#3a4a50', 0.03, [0.1, 0.41], [0.9, 0.41]); for (let i = 0; i < 9; i++) disc(g, i % 2 ? '#e8a060' : '#8a4a2a', 0.06 + i * 0.11, 0.23, 0.05, 0.035)
}, g => { disc(g, '#ffffff', 0.56, 0.5, 0.36, 0.1) })

/** The wheel, the last hall, and the end of the game: the sea, and all that comes and goes with it. `film.ts` says when. */
export const ending: LeaseSlot = kit => {
  const { glow, stamps, emit, flash, sparks } = kit
  const hall = createHall(kit)
  const still = createWater(kit, { shallow: '#2aa2d0', deep: '#0b4a86', light: '#6fe8ea', layer: 6.6, clear: 0.66 })
  const wild = createWater(kit, { shallow: '#3f9ed0', deep: '#0f4f94', light: '#a8dcf4', layer: 7, clear: 0.3 })
  const small = stamps(smallArt, { columns: 2, max: 90, layer: 5.8 })
  const iron = stamps(TILE_ART, { ...TILE_SHEET, max: 20, layer: 5.72 })

  return {
    prepare: hall.prepare,
    react(e) {
      if (e.type === 'note' && !settings.calm) flash(WHEEL.x, WHEEL.floor - 3.5, 11, '#58e8e0', 1.3, 1.8)
    },
    draw(lease, now) {
      const { clock, dt, row, chance } = now
      const { stage, ending: chosen, notes, t: since } = lease.finale
      const film = shoot(lease)
      const t = film?.t ?? 0
      const ringing = stage === 'ringing'
      const run = stage === 'climb' || stage === 'done'
      const rung = notes ? notes - 1 + ease(since, 0, 0.7) : 0
      const turn = chosen === 'ring' ? (ringing ? rung : 10) * 0.6283 : !run ? 0 : chosen === 'open' ? ease(t, 0, 3) * 7.5 : -ease(t, 0.3, 2.4) * 1.1
      const ajar = chosen === 'ring' ? (ringing ? rung : 10) * 0.05 : !run ? 0 : chosen === 'open' ? ease(t, 0, 1) * 2 : -ease(t, 0.6, 2.8)
      hall.draw(lease.chambers[LIDS.length - 1]!, lease.chambers[LIDS.length]!, now, { turn, lit: chosen === 'ring' ? (ringing ? rung + 0.001 : 10) : 0, ajar })

      const sea = seaRow(lease)
      const calm = chosen === 'ring' ? sea : undefined
      still.swell.value = 0.035
      // It wakes the way you would want to be woken.
      still.power.value = ringing ? 0.75 + 0.4 * ease(since, 0, 0.4) * (1 - ease(since, 0.6, 2.4)) : 0.85
      still.set(calm, now)

      const top = flood(lease)
      const tide = chosen === 'open' && run ? (top ?? (t > 44 ? undefined : sea)) : undefined
      wild.wild.value = 1 - ease(t, 36.3, 37.5)
      wild.swell.value = 0.05 + 0.12 * ease(t, 36, 37.5)
      wild.set(tide, now)
      if (tide !== undefined && t < 37 && dt) {
        // It throws itself ahead of itself.
        const x = film!.bell?.x ?? WHEEL.x
        for (let i = 0; i < 3; i++) emit({ kind: 'dust', x: x + (Math.random() - 0.5) * 3, y: tide - 0.3, vx: (Math.random() - 0.5) * 5, vy: -9 - Math.random() * 7, size: 0.2 + Math.random() * 0.45, life: 0.7, gravity: 12, color: '#eafaff' })
        glow(x, tide - 1, 8, '#bfeaff', 0.9)
      }
      if (chosen === 'open' && t > 35.7 && t < 37.6 && dt) for (let i = 0; i < 7; i++) {
        const x = WORLD_W / 2 + (Math.random() - 0.5) * 9
        emit({ kind: i % 4 ? 'chip' : 'dust', x, y: -0.4, vx: (x - WORLD_W / 2) * 0.9 + (Math.random() - 0.5) * 3, vy: -11 - Math.random() * 9, size: i % 4 ? 0.04 + Math.random() * 0.09 : 0.2 + Math.random() * 0.35, life: 1.8, gravity: 15, color: i % 4 ? '#e8f8ff' : '#7fa8c0' })
      }

      // Whatever slept in the water all this time.
      if (calm !== undefined) {
        const { way, near } = swimway(lease, row)
        const rooms = lease.chambers.filter(c => c.top < row + 9 && c.floor > row - 9)
        for (let i = 0; i < FRY; i++) {
          const shoal = Math.floor(i / 5)
          const span = 60
          const speed = 1.6 + (shoal % 3) * 0.5
          const s = near - span / 2 + ((shoal * 17.3 + (i % 5) * 1.1 + clock * speed) % span)
          const [a, b] = [way[Math.floor(s)], way[Math.floor(s) + 1]]
          if (!a || !b) continue
          const k = s - Math.floor(s)
          // In a chamber there is room to spread out.
          const wobble = Math.sin(clock * 1.3 + i * 1.7) * 0.22
          const room = rooms.some(c => a.y > c.top + 1 && a.y < c.floor - 2 && a.x > c.left + 1 && a.x < c.right - 2) ? ((i % 5) - 2) * 0.55 + Math.sin(clock * 0.5 + shoal) * 0.5 : 0
          const [dx, dy] = [b.x - a.x, b.y - a.y]
          const [x, y] = [a.x + 0.5 + dx * k + dy * wobble + room, a.y + 0.5 + dy * k + dx * wobble + room * 0.4]
          if (y < calm + 0.5) continue
          const size = 0.8 + (i % 4) * 0.12
          small.put(x, y, size, size * (0.95 + Math.sin(clock * 11 + i) * 0.2), { cell: 0, turn: Math.atan2(dy, dx) + wobble * 0.8, glow: 1.6 })
          glow(x, y, 1.1, '#7ff0e0', 0.35)
        }
        if (chance(14)) {
          const cell = way[Math.max(0, Math.min(way.length - 1, near + Math.floor((Math.random() - 0.5) * 24)))]!
          if (cell.y > calm + 1) emit({ kind: 'spark', x: cell.x + Math.random(), y: cell.y + Math.random(), vx: 0, vy: -1.4, size: 0.035, life: 1.6, color: '#c8fff8' })
        }
      }

      // Somebody has been round with a torch.
      const { tiles } = lease.dive.world
      if (row < 12 && plainOf(lease).weld) {
        if (t < 39.5 && !settings.calm && chance(26)) sparks(WORLD_W / 2 + 2.6, 0.1, '#ffe0a0', 4, 5, 2)
        for (let x = 0; x < WORLD_W; x++) if (!solid(tiles[at(x, 0)]!)) small.put(x + 0.5, 0.22, 1.04, 1, { cell: 1 })
      }

      if (run && chosen === 'shut') for (const c of lease.chambers) {
        const shut = hatchShut(lease, c)
        if (shut && Math.abs(row - c.floor) < 12) for (let i = 0; i < HATCH; i++) iron.put(c.hatch + 0.5 + i + (1 - shut) * HATCH, c.floor + 0.5, SPAN, SPAN, { cell: KINDS.iron, fade: Math.min(1, shut * 4) })
      }
    },
  }
}
