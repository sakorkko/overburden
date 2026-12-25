import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { float, mix, sin, smoothstep, uniform, vec3 } from 'three/tsl'
import { damp } from '../loop.ts'
import { CYCLE, inBreath } from '../sim/breath.ts'
import { WORLD_W } from '../sim/content.ts'
import { lampLight } from '../sim/dive.ts'
import { GROAN, hatchMiddle } from '../sim/keepers/index.ts'
import { HATCH, type Lease } from '../sim/lease.ts'
import { sightOf } from '../sim/rig.ts'
import { T, at, inside, solid, tileAt } from '../sim/world.ts'
import { settings } from '../settings.ts'
import { clock as time, here, lightAt } from './light.ts'
import { rockColor } from './mood.ts'
import { BRASS, INK, box, disc, line, outline, sculpt, slide } from './paint.ts'
import type { LeaseSlot } from './slots.ts'
import { KINDS, SPAN, TILE_ART, TILE_SHEET } from './tiles.ts'

const [FLARE, CHARGE, DROP, BUBBLE, PUFF, RING] = [0, 1, 2, 3, 4, 5]
const art = sculpt(6, 1, 130, g => {
  // A phosphor stick with a Trust label, burning at the top.
  box(g, INK, 0.37, 0.27, 0.26, 0.68, 0.08); box(g, slide(g, 0.4, 0, 0.6, 0, '#f4ead2', '#cbb89a', '#6e5c50'), 0.41, 0.32, 0.18, 0.59, 0.05)
  box(g, INK, 0.38, 0.55, 0.24, 0.21); box(g, '#2f6f78', 0.41, 0.58, 0.18, 0.15); for (const y of [0.62, 0.68]) line(g, '#f4ead2', 0.02, [0.44, y], [0.56, y])
  disc(g, '#ffffff', 0.5, 0.27, 0.1, 0.13)
  // Three sticks, a strap and a lamp, riveted by the lowest bidder. The fuse burns down on its own.
  g.translate(1, 0)
  for (const x of [0.32, 0.5, 0.68]) { box(g, INK, x - 0.115, 0.36, 0.23, 0.58, 0.06); box(g, slide(g, x - 0.08, 0, x + 0.08, 0, '#e8a070', '#a8482c', '#4c1c1a'), x - 0.075, 0.4, 0.15, 0.5, 0.04) }
  box(g, INK, 0.17, 0.55, 0.66, 0.2, 0.03); box(g, slide(g, 0, 0.58, 0, 0.72, '#ffe0a0', BRASS, '#7a4e20'), 0.2, 0.585, 0.6, 0.13, 0.02)
  disc(g, INK, 0.5, 0.65, 0.1); disc(g, '#ffb347', 0.5, 0.65, 0.065)
  // A drop of brine, and a bubble of gas.
  g.translate(1, 0)
  outline(g, slide(g, 0, 0.1, 0, 0.9, '#d8fdff', '#28d7e8', '#0e6f94'), 0.03, [0.5, 0.06], [0.62, 0.36], [0.74, 0.58], [0.7, 0.78], [0.5, 0.88], [0.3, 0.78], [0.26, 0.58], [0.38, 0.36])
  disc(g, '#f4ffff', 0.41, 0.58, 0.06, 0.1)
  g.translate(1, 0)
  const skin = g.createRadialGradient(0.5, 0.5, 0.2, 0.5, 0.5, 0.42)
  skin.addColorStop(0, '#c8e03020'); skin.addColorStop(0.75, '#c8e03080'); skin.addColorStop(0.92, '#f2ff86f0'); skin.addColorStop(1, '#6a7a1200')
  disc(g, skin, 0.5, 0.5, 0.43); disc(g, '#ffffe0', 0.35, 0.34, 0.07, 0.05)
  // Smoke with a fire in it, and the ring that runs ahead of it.
  g.translate(1, 0)
  for (const [x, y, r] of [[0.5, 0.5, 0.36], [0.33, 0.4, 0.26], [0.66, 0.38, 0.27], [0.64, 0.64, 0.28], [0.36, 0.66, 0.25]] as const) {
    const puff = g.createRadialGradient(x, y, 0.01, x, y, r)
    puff.addColorStop(0, '#e8a058b0'); puff.addColorStop(0.5, '#8a523460'); puff.addColorStop(1, '#3a262600')
    disc(g, puff, x, y, r)
  }
  g.translate(1, 0)
  const ring = g.createRadialGradient(0.5, 0.5, 0.43, 0.5, 0.5, 0.49)
  ring.addColorStop(0, '#ffc07000'); ring.addColorStop(0.7, '#ffc070c0'); ring.addColorStop(1, '#ffc07000')
  disc(g, ring, 0.5, 0.5, 0.49)
}, g => {
  disc(g, '#ffffff', 0.5, 0.27, 0.1, 0.13); disc(g, '#ffffff', 1.5, 0.65, 0.065)
  g.fillStyle = '#ffffff90'; g.fillRect(2, 0, 2, 1); g.fillStyle = '#ffffff'; g.fillRect(4, 0, 2, 1)
})

/** What every tile of brine and gas does over and over, each at its own pace. */
const paceOf = (x: number, y: number) => ({ offset: ((x * 37 + y * 91) % 100) / 100, spot: ((x * 53 + y * 17) % 100) / 100 })
const spread = (n: number) => (Math.random() - 0.5) * n
/** Phosphor burns cold and white, so it is never taken for the Bell's own lamp. */
const PHOSPHOR = '#dfe8ff'
const BREATH = '#8a5cff'

/** Loose and falling dust, weeping brine, bubbling gas, flares and charges, glittering hoards, and the Throat's breath. */
export const hazards: LeaseSlot = ({ group, glow, flare, emit, dust, chips, sparks, stamps, shake }) => {
  const loose = stamps(TILE_ART, { ...TILE_SHEET, max: 60, layer: 4.8 })
  const wet = stamps(art, { columns: 6, max: 160, layer: 4.6 })
  const thrown = stamps(art, { columns: 6, max: 120, layer: 5.75 })
  /** Charges lie in front of the Bell: it drops them where it stands. */
  const armed = stamps(art, { columns: 6, max: 24, layer: 6.3 })
  /** The side of the Bell each charge was set down on. */
  const sides = new WeakMap<Lease['charges'][number], number>()
  const blasts: { x: number; y: number; radius: number; t: number }[] = []

  // The breath lies over the rock like a shadow: `dim` darkens it, `lit` lets the walls glow in slow waves.
  const dim = uniform(0)
  const lit = uniform(0)
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
  const waves = sin(here.y.mul(1.1).add(sin(here.x.mul(0.9)).mul(0.8)).sub(time.mul(1.6))).mul(0.5).add(0.5)
  const shine = lit.mul(waves.mul(0.5).add(0.5))
  material.colorNode = mix(vec3(0.0012, 0, 0.003), vec3(0.055, 0.02, 0.15), shine)
  // Where lamps shine it stays lighter, or the way ahead would be lost.
  material.opacityNode = dim.mul(float(1).sub(smoothstep(0.2, 1.4, lightAt().a).mul(0.35)))
  const veil = new Mesh(new PlaneGeometry(1, 1), material)
  veil.renderOrder = 3
  veil.frustumCulled = false
  group.add(veil)

  return {
    draw(lease, { row, clock, dt, chance }) {
      const { dive: d, breath } = lease
      const { world } = d
      const open = (x: number, y: number) => inside(Math.floor(x), Math.floor(y)) && tileAt(world, Math.floor(x), Math.floor(y)) === T.EMPTY
      const color = rockColor(d.y)

      // Tells, only where the lamp falls.
      const reach = Math.min(10, Math.ceil(sightOf(d.rig).lamp))
      for (let y = Math.floor(d.y) - reach; y <= d.y + reach; y++) {
        for (let x = Math.floor(d.x) - reach; x <= d.x + reach; x++) {
          if (!inside(x, y)) continue
          const tile = world.tiles[at(x, y)]
          if ((tile !== T.BRINE && tile !== T.GAS && tile !== T.DUST) || !world.seen[at(x, y)] || lampLight(d, x, y) < 0.3) continue
          const { offset, spot } = paceOf(x, y)
          if (tile === T.BRINE) {
            // A drop swells under it, lets go and falls; walls beside it weep.
            const t = (clock * 0.45 + offset) % 1
            const px = x + 0.25 + spot * 0.5
            const fall = Math.max(0, t - 0.6) / 0.45
            const drop = 9 * fall * fall
            if (open(px, y + 1)) {
              if (open(px, y + 1.06 + drop)) wet.put(px, y + 1.04 + Math.min(1, t / 0.6) * 0.06 + drop, 0.23 * Math.min(1, t / 0.5), (0.27 + fall * 0.14) * Math.min(1, t / 0.5), { cell: DROP, glow: 1.4 })
              else if (chance(20)) emit({ kind: 'spark', x: px, y: Math.floor(y + 1.06 + drop) - 0.05, vx: spread(2.4), vy: -1.6 - Math.random(), gravity: 12, size: 0.045, life: 0.35, color: '#28d7e8' })
            }
            for (const side of [-1, 1]) if (open(x + side, y)) wet.put(x + (side < 0 ? -0.06 : 1.06), y + 0.15 + ((clock * 0.35 + offset + side * 0.3 + 1) % 1) * 0.8, 0.16, 0.28, { cell: DROP, glow: 1.2, fade: 0.9 })
          } else if (tile === T.GAS) {
            // Three bubbles swell through its skin; where there is air they get out before they burst.
            for (let i = 0; i < 3; i++) {
              const t = (clock * (0.42 + i * 0.09) + offset + i * 0.37) % 1
              const px = x + 0.2 + ((spot + i * 0.31) % 1) * 0.6
              const rise = open(px, y - 1) ? 1.15 : 0.35
              const size = (0.14 + i * 0.05) * Math.min(1, t * 3)
              wet.put(px + Math.sin(clock * 3 + i * 2) * 0.05 * t, y + 0.55 - t * rise, size * (1 + Math.sin(clock * 7 + i) * 0.08), size, { cell: BUBBLE, glow: 1.3, fade: t > 0.9 ? (1 - t) * 10 : 1 })
            }
            if (chance(0.7)) emit({ kind: 'dust', x: x + 0.5 + spread(0.6), y: y + 0.2, vx: spread(0.4), vy: -0.9, size: 0.24, life: 1.2, color: '#c8dc3c' })
          } else if (open(x, y + 1)) {
            // Thin trickles that come and go.
            const running = Math.sin(clock * 0.9 + offset * 6.3) > -0.2
            if (running && chance(16)) emit({ kind: 'chip', x: x + 0.3 + Math.floor(Math.random() * 2) * 0.35 + spread(0.05), y: y + 1.03, vx: 0, vy: 0.5, gravity: 9, size: 0.045, life: 0.8, color: '#f2cc98' })
            if (chance(0.5)) dust(x + 0.5, y + 1.1, 1, 0.3, '#d29a66')
          }
        }
      }

      // A hatch about to open: light in its seams, and what lay on it starts to run through.
      for (const c of lease.chambers) if (c.opensIn !== undefined && c.opensIn < GROAN) {
        const near = 1 - c.opensIn / GROAN
        for (let i = 0; i <= HATCH; i++) glow(c.hatch + i, c.floor + 0.5, 0.9 + near, '#ffb45e', 0.4 + near)
        flare(hatchMiddle(c), c.floor, 5, '#ffb45e', near)
        if (chance(30 + 50 * near)) emit({ kind: 'chip', x: hatchMiddle(c) + spread(HATCH), y: c.floor - 0.05, vx: spread(1.5), vy: -1.5 - near * 2, gravity: 14, size: 0.05 + Math.random() * 0.05, life: 0.6, color: '#8fb0ac' })
        if (chance(14)) dust(hatchMiddle(c) + spread(HATCH), c.floor - 0.1, 1, 0.6, '#6f8684')
      }

      for (const f of lease.falling) {
        if (f.wait > 0) {
          // It works itself loose: harder and harder shivering, and it sags out of its hole.
          const near = 1 - f.wait / 0.5
          const shiver = settings.calm ? 0 : Math.sin(clock * 90) * 0.045 * near
          loose.put(f.x + shiver, f.y + near * 0.07, SPAN * (1 - near * 0.05), SPAN * (1 + near * 0.05), { cell: KINDS.dust })
          for (let i = 0; i < 2; i++) if (chance(50)) emit({ kind: 'chip', x: f.x + spread(0.9), y: f.y + 0.54, vx: spread(0.6), vy: 1, gravity: 14, size: 0.05 + Math.random() * 0.06, life: 0.7, color: '#f2cc98' })
          if (chance(16)) dust(f.x, f.y + 0.55, 1, 0.8, '#d29a66')
        } else {
          const long = 1 + Math.min(0.28, f.vy * 0.022)
          loose.put(f.x, f.y, SPAN / long ** 0.6, SPAN * long, { cell: KINDS.dust, turn: Math.sin(f.y * 2) * 0.06 })
          if (chance(60)) emit({ kind: 'dust', x: f.x + spread(0.7), y: f.y - 0.4, vx: spread(0.5), vy: f.vy * 0.3, size: 0.2 + Math.random() * 0.2, life: 0.7, color: '#d29a66' })
        }
      }

      for (const f of lease.flares) {
        if (Math.abs(f.y - row) > 16) continue
        const gutter = settings.calm ? 0 : Math.sin(clock * 11 + f.x) * 0.07 + Math.sin(clock * 27.3) * 0.06 + Math.max(0, Math.sin(clock * 1.7) - 0.93) * -5
        const burn = Math.min(1, f.t / 5) * (0.95 + gutter)
        const lean = 0.18 + Math.sin(f.x * 9) * 0.25
        const [hx, hy] = [f.x + Math.sin(lean) * 0.26, f.y - 0.05 - Math.cos(lean) * 0.25]
        thrown.put(f.x, f.y - 0.05, 0.95, 0.95, { cell: FLARE, turn: lean, glow: 5 * burn })
        glow(hx, hy, 1.3, '#ffffff', 1.6 * burn)
        // The newest throws shadows; more than one of those would cost a fight its lamps.
        if (f === lease.flares.at(-1)) flare(hx, hy - 0.05, 9, PHOSPHOR, 1.25 * burn)
        else glow(hx, hy, 6, PHOSPHOR, 0.85 * burn)
        if (chance(26 * burn)) emit({ kind: 'spark', x: hx, y: hy, vx: spread(2.2), vy: -1.6 - Math.random() * 2, gravity: 7, size: 0.045, life: 0.5, color: '#f0f4ff' })
        if (chance(7)) emit({ kind: 'dust', x: hx + spread(0.08), y: hy - 0.15, vx: spread(0.5) + 0.2, vy: -2.4, size: 0.2 + Math.random() * 0.14, life: 1.9, color: '#c8ccd8' })
      }

      for (const c of lease.charges) {
        // The fuse is 1.1 seconds long and as long as it looks. The lamp ticks faster and faster.
        const left = Math.min(1, c.t / 1.1)
        const tick = settings.calm ? 1 - left : (3 / (c.t + 0.16)) % 1 < 0.5 ? 1 : 0
        const swell = 1 + (1 - left) ** 3 * 0.14
        // It is set down beside the Bell, on the side it faced then.
        if (!sides.has(c)) sides.set(c, d.facing)
        const px = c.x + sides.get(c)! * 0.42 * Math.max(0, 1 - Math.hypot(c.x - d.x, c.y - d.y))
        armed.put(px, c.y - 0.05, 0.92 * swell, 0.92 * swell, { cell: CHARGE, glow: 0.2 + tick * 6 })
        glow(px, c.y, 4.5, '#ffb347', 0.12 + tick * (0.5 + (1 - left) * 0.7))
        const [fx, fy] = [px + Math.sin(left * 4) * 0.16, c.y - 0.19 - left * 0.36]
        for (let k = 0; k < 1; k += 0.2) armed.put(px + Math.sin(left * k * 4) * 0.16, c.y - 0.19 - left * k * 0.36, 0.06, 0.09, { cell: DROP, glow: 0, fade: 0.9 })
        glow(fx, fy, 0.9, '#fff0c0', 1.2)
        if (chance(60)) sparks(fx, fy, '#ffe0a0', 1, 3, 1)
      }
      for (const b of blasts) {
        b.t += dt
        // Fire that swells and turns to smoke, with the shock running ahead of it.
        const k = Math.min(1, b.t / 0.8)
        const grown = 1 - (1 - k) ** 4
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9 + b.x
          const r = i ? b.radius * 0.55 * grown : 0
          const size = b.radius * (1 + (i % 3) * 0.2) * (0.4 + grown * 0.8)
          thrown.put(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r - k * k * 0.5, size, size, { cell: PUFF, turn: a + b.t * (i % 2 ? 0.7 : -0.7), glow: Math.max(0, 1 - k * 1.7) ** 2 * (settings.calm ? 1.2 : 3.2), fade: (1 - k) ** 0.8 * 0.9 })
        }
        const front = Math.min(1, b.t / 0.16)
        const size = b.radius * 2 * (0.4 + front * 1.1)
        if (front < 1) thrown.put(b.x, b.y, size, size, { cell: RING, glow: settings.calm ? 0.4 : 1.4, fade: (1 - front) ** 2 })
      }
      while (blasts[0] && blasts[0].t > 0.8) blasts.shift()

      // A hoard winks at whoever is near.
      if (!settings.calm) for (const h of lease.hoards) {
        if (Math.abs(h.y - row) > 12 || !world.seen[at(Math.floor(h.x), Math.floor(h.y))] || !chance(5)) continue
        const [x, y] = [h.x + spread(Math.min(3, h.ores.length) * 0.4), h.y + 0.15 - Math.random() * 0.4]
        for (const [vx, vy] of [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]] as const) emit({ kind: 'spark', x, y, vx, vy, size: 0.045, life: 0.28, color: '#fff0c0' })
      }

      // The breath. First the walls go dark and the dust sinks, then all that is loose goes down, hangs in the glow, and comes up.
      const felt = inBreath(lease)
      const phase = felt ? breath.phase : 'calm'
      const part = 1 - breath.t / CYCLE[breath.phase]
      const [dark, bright] = { calm: [0, 0], dim: [part * 0.8, 0], in: [0.8, 0], hold: [0.42, 1], out: [0.1 * (1 - part), 0.7 * (1 - part)] }[phase]
      dim.value = damp(dim.value, dark!, 5, dt)
      lit.value = damp(lit.value, bright!, 4, dt)
      veil.visible = dim.value > 0.005
      veil.position.set(d.x, -d.y, 0)
      veil.scale.set(60, 50, 1)
      if (lit.value > 0.02) for (const side of [-1, 1]) glow(d.x + side * 6, d.y + (phase === 'out' ? -3 : 3), 8, BREATH, lit.value * 0.42)
      if (phase === 'calm') return
      const way = phase === 'out' ? -1 : 1
      const pull = { dim: part * 0.35, in: Math.min(1, 0.4 + part * 3), hold: 0, out: Math.min(1, 0.4 + part * 3) }[phase]
      for (let i = 0; i < 9; i++) {
        const [x, y] = [d.x + spread(28), d.y + spread(17) - way * 3]
        if (x < 0 || x > WORLD_W || !open(x, y)) continue
        if (phase === 'hold') {
          if (chance(8)) emit({ kind: 'spark', x, y, vx: spread(0.3), vy: spread(0.3), size: 0.06, life: 1.2, color: '#5a3ca0' })
          continue
        }
        if (chance(40 * pull)) emit({ kind: 'spark', x, y, vx: spread(0.4), vy: way * (7 + Math.random() * 9), gravity: way * 12, size: 0.05 + Math.random() * 0.045, life: 0.8, color: '#7a5cc0' })
        if (chance(18 * pull)) emit({ kind: 'dust', x, y, vx: spread(0.6), vy: way * 15, size: 0.22 + Math.random() * 0.25, life: 1, color: '#d8b8f4' })
        // Grit comes off ledges on the way down, and off floors on the way up.
        if (solid(tileAt(world, Math.floor(x), Math.floor(y) - way)) && chance(44 * pull)) emit({ kind: 'chip', x, y: Math.floor(y) + (way > 0 ? 0.08 : 0.92), vx: spread(1), vy: way * 2, gravity: way * 22, size: 0.07 + Math.random() * 0.12, life: 0.9, color: i % 3 ? color : '#a88ad0' })
      }
      if (phase === 'dim' && part > 0.5) shake(0.03)
    },
    react(e) {
      if (e.type === 'dust' && e.cue === 'loosened') { dust(e.x, e.y + 0.5, 4, 1.4, '#d29a66'); shake(0.05) }
      if (e.type === 'dust' && e.cue === 'shattered') {
        dust(e.x, e.y + 0.35, 14, 4.5, '#d29a66')
        for (let i = 0; i < 22; i++) emit({ kind: 'chip', x: e.x + spread(0.8), y: e.y + spread(0.5), vx: spread(8), vy: -1 - Math.random() * 4, gravity: 20, size: 0.05 + Math.random() * 0.1, life: 0.6 + Math.random() * 0.7, color: i % 3 ? '#d29a66' : '#f2cc98' })
        shake(0.12)
      }
      if (e.type === 'blast') {
        blasts.push({ x: e.x, y: e.y, radius: e.radius, t: 0 })
        chips(e.x, e.y, '#4a3a38', 12, 9)
      }
    },
  }
}
