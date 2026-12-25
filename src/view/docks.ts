import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { abs, float, fract, max, mix, smoothstep, uniform, uv, vec3 } from 'three/tsl'
import { isOpen, type Lease } from '../sim/lease.ts'
import { at } from '../sim/world.ts'
import { deckLift, lampsOut, plainOf } from './film.ts'
import type { Kit } from './kit.ts'
import { ambient, here, lightAt } from './light.ts'
import { lowWater } from './lowwater.ts'
import { BRASS, INK, LAMP, TEAL, box, disc, figure, line, poly, sculpt, slide, tintOf, type Pen } from './paint.ts'
import { createPumps } from './pumps.ts'
import type { LeaseSlot } from './slots.ts'

/** Rows from which a sleeping keeper's lamp can be made out through the rock, and within which a pump is drawn. */
const HINT = 9
const NEAR = 16

/** The cage, 1.7 x 2.3: a ring to run on, bars that go behind the Bell, and a floor and two hoops in front of it. */
const cageBack = sculpt(1.7, 2.3, 110, g => {
  for (const x of [0.32, 0.6, 1.1, 1.38]) { line(g, INK, 0.1, [0.85, 0.3], [x, 0.75], [x, 2.1]); line(g, '#6a7a78', 0.045, [0.85, 0.3], [x, 0.75], [x, 2.1]) }
  disc(g, INK, 0.85, 0.24, 0.24); disc(g, BRASS, 0.85, 0.24, 0.18); disc(g, INK, 0.85, 0.24, 0.09)
})
const cageFront = sculpt(1.7, 2.3, 110, (g: Pen) => {
  for (const x of [0.13, 1.57]) { line(g, INK, 0.14, [0.85, 0.42], [x, 0.85], [x, 2.12]); line(g, TEAL, 0.075, [0.85, 0.42], [x, 0.85], [x, 2.12]); line(g, '#a8dcd4', 0.02, [x - 0.02, 0.9], [x - 0.02, 2.1]) }
  box(g, INK, 0.02, 2.04, 1.66, 0.24, 0.05); box(g, slide(g, 0, 2.06, 0, 2.26, '#c8d0ca', '#5a6a6a'), 0.07, 2.08, 1.56, 0.15, 0.03)
  for (let i = 0; i < 5; i++) poly(g, '#e8a83a', [0.2 + i * 0.3, 2.1], [0.34 + i * 0.3, 2.1], [0.27 + i * 0.3, 2.2], [0.13 + i * 0.3, 2.2])
})

/** The pump's own pipe, cut open along the way the cage takes. */
function createTube(field: Kit['field']) {
  const long = uniform(1)
  const seen = uniform(0)
  const along = uv().y.mul(long)
  const across = uv().x.sub(0.5).mul(2)
  const ring = smoothstep(0.86, 0.93, fract(along.div(1.5)))
  const wall = smoothstep(0.83, 0.87, abs(across))
  const round = float(1).sub(across.mul(across)).max(0).sqrt()
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
  const bore = mix(vec3(0.2, 0.17, 0.12), mix(vec3(0.012, 0.018, 0.022), vec3(0.06, 0.085, 0.085), round.oneMinus()).add(ring.mul(vec3(0.16, 0.11, 0.05).mul(round.oneMinus().mul(0.8).add(0.2)))), smoothstep(0.03, 0.05, abs(across)))
  const metal = tintOf('#5a8a80').mul(0.55).add(ring.mul(tintOf(BRASS)).mul(0.7))
  material.colorNode = mix(bore, metal.mul(smoothstep(1, 0.86, abs(across)).mul(0.8).add(0.2)), wall).mul(ambient.mul(2.2).add(lightAt().rgb).add(0.12))
  // Where it crosses a chamber there is only the cable.
  const rock = smoothstep(0.42, 0.56, field.shapeAt(here).r)
  const cable = smoothstep(0.05, 0.03, abs(across))
  material.opacityNode = smoothstep(1, 0.97, abs(across)).mul(max(rock, cable)).mul(seen)
  const mesh = new Mesh(new PlaneGeometry(1, 1), material)
  mesh.renderOrder = 4.6
  mesh.frustumCulled = false
  return { mesh, long, seen }
}

/** Low Water Dock, the pumps, the lift that joins them, and the lights of a fight. */
export const docks: LeaseSlot = kit => {
  const { group, glow, flare } = kit
  const surface = lowWater(kit)
  const pumps = createPumps(kit)
  const tube = createTube(kit.field)
  const cage = [figure(cageBack, 1.7, 2.3, 0, 0, 5.85, { fill: 0.2 }), figure(cageFront, 1.7, 2.3, 0, 0, 6.3, { gloss: 0.7, fill: 0.2 })]
  group.add(tube.mesh, ...cage.map(c => c.mesh))
  let shown: Lease | undefined
  /** When each pump was let run, by the clock of the lease it stands in. */
  const started = new Map<string, number>()

  return {
    react(e) {
      if (e.type === 'keeper' && e.cue === 'letgo' && shown) started.set(e.keeper, shown.clock)
    },
    draw(lease, now) {
      const { clock, row, bell, fight } = now
      if (lease !== shown) {
        started.clear()
        pumps.clear()
      }
      shown = lease
      if (row < 14) surface(lease, now, { lift: deckLift(lease), ...plainOf(lease) })
      if (lease.docked) pumps.prepare(lease.docks)
      for (const dock of lease.docks) {
        const { chamber } = dock
        const away = Math.abs(row - dock.floor)
        if (!chamber || away > NEAR || !lease.dive.world.seen[at(dock.x, dock.floor - 1)]) continue
        const since = started.get(chamber.keeper.kind)
        pumps.draw(dock, now, !isOpen(dock) ? -1 : since === undefined ? Infinity : lease.clock - since, lampsOut(lease, chamber))
        if (!chamber.open && !chamber.keeper.awake) glow(dock.x, dock.floor - 1.5, 4.5, LAMP, Math.max(0, 1 - away / HINT) * (0.25 + 0.15 * Math.sin(clock * 3)))
      }

      const { ride } = lease
      tube.mesh.visible = !!ride
      for (const c of cage) c.mesh.visible = !!ride
      if (ride) {
        const [ax, ay, bx, by] = [ride.from.x, ride.from.floor - 0.5, ride.to.x, ride.to.floor - 0.5]
        const passed = ride.t * ride.seconds
        const close = Math.min(1, passed / 0.18, (ride.seconds - passed) / 0.18)
        tube.long.value = Math.hypot(bx - ax, by - ay) + 1.6
        tube.seen.value = close
        tube.mesh.position.set((ax + bx) / 2, -(ay + by) / 2, 0)
        tube.mesh.scale.set(2.1, tube.long.value, 1)
        tube.mesh.rotation.z = Math.atan2(bx - ax, by - ay)
        for (const c of cage) {
          c.mesh.position.set(bell.x, -(bell.y - 0.62 - (1 - close) * 1.2), 0)
          c.fade.value = close
        }
        // A lamp every so many rows, there and gone.
        const [top, bottom] = [Math.min(ay, by), Math.max(ay, by)]
        for (let y = Math.ceil(Math.max(top, bell.y - 9) / 6) * 6; y < Math.min(bottom, bell.y + 9); y += 6) glow(ax + ((bx - ax) * (y - ay)) / (by - ay) + 0.8, y, 2.6, LAMP, 0.7 * close)
      }

      if (!fight) return
      // Two lamps: with one, half of every fight would be in shadow.
      const third = (fight.right - fight.left) / 3
      for (const x of [fight.left + third * 0.7, fight.right - third * 0.7]) flare(x, fight.top + 0.9, (fight.right - fight.left) * 0.85, '#ffd3a4', 1 + Math.sin(clock * 9 + x) * 0.03)
    },
  }
}
