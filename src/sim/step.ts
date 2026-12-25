import type { Controls } from '../controls.ts'
import { BOTTOM, ORES, STORES } from './content.ts'
import { stepBreath } from './breath.ts'
import { snapshellOpen, stepCreatures } from './creatures/index.ts'
import { lose, stepCrate, stepDocks, stepLoss, stepRide, stepSoundings } from './docking.ts'
import { EMPTY_GRACE, FEEL, HALF_H, knock, look, ping, stepDive } from './dive.ts'
import { stepDust } from './dust.ts'
import type { GameEvent } from './events.ts'
import { stepFinale, stepHall } from './finale.ts'
import { stepKeepers } from './keepers/index.ts'
import { fightIn, hasRelic, updateLoad, type Lease } from './lease.ts'
import { stepRadio } from './radio.ts'
import { applyRelics } from './relics.ts'
import { addFuel, sightOf, stat } from './rig.ts'
import { hushed, stepStory } from './story.ts'
import { stepStores, useStore } from './stores.ts'
import { breakTile, explode, readPlate } from './tiles.ts'
import { T, tileAt } from './world.ts'

/** Landing faster than this with the Anvil Keel breaks the block below. */
const ANVIL_SPEED = 10

/** Runs the whole game for `dt` seconds and returns everything that happened, in order. */
export function stepLease(lease: Lease, controls: Controls, dt: number): GameEvent[] {
  const out: GameEvent[] = []
  lease.clock += dt
  if (!stepFinale(lease, controls, dt, out)) {
    if (lease.ride) stepRide(lease, dt, out)
    else if (lease.loss) stepLoss(lease, dt, out)
    else play(lease, controls, dt, out)
  }
  stepStory(lease, out)
  stepRadio(lease, dt, hushed(lease), out)
  return out
}

function play(lease: Lease, controls: Controls, dt: number, out: GameEvent[]) {
  const { dive: d } = lease
  const { rig } = d
  const gentle = lease.terms === 'gentle'
  const running = rig.fuel > 0
  updateLoad(lease)
  Object.assign(d.mods, { drillTime: 1, safeFall: FEEL.safeFall, loadDrag: FEEL.loadDrag, perTile: 1, ratingShift: lease.print.includes('heavy') ? -20 : 0, fuelUse: gentle ? 2 / 3 : 1 })
  applyRelics(lease, dt)
  stepBreath(lease, dt)

  lease.ante = d.y > BOTTOM ? (lease.ante ?? { ...rig.stores }) : undefined
  if (controls.pressed('sonar')) ping(d, Math.max(sightOf(rig).ping, hasRelic(lease, 'fork') ? 8 : 0), out)
  for (const { id } of STORES) if (controls.pressed(id)) useStore(lease, id, out)

  const before = out.length
  stepDive(d, controls, dt, !!lease.docked, out, {
    tricks: !fightIn(lease),
    open: (x, y) => snapshellOpen(lease, x, y),
    broke: (x, y) => breakTile(lease, x, y, true, out),
  })
  nag(lease, dt, out, before)
  const landing = out.find(e => e.type === 'landed')
  if (landing && landing.speed > ANVIL_SPEED && hasRelic(lease, 'anvil')) {
    const [x, y] = [Math.floor(d.x), Math.floor(d.y + HALF_H + 0.1)]
    // A prop is there to catch the Bell.
    if (tileAt(d.world, x, y) !== T.PROP) breakTile(lease, x, y, false, out)
  }

  stepStores(lease, dt, out)
  stepCreatures(lease, dt, out)
  stepKeepers(lease, dt, out)
  stepCrate(lease, out)
  stepHall(lease, dt)
  for (const p of lease.plates) if (!p.buried && !p.found && lease.docks[(p.n + 1) / 2]?.chamber?.open && Math.hypot(p.x + 0.5 - d.x, p.y + 0.5 - d.y) < 1) readPlate(lease, p.x, p.y, out)
  look(d, dt)
  lease.deepest = Math.max(lease.deepest, d.y)
  stepSoundings(lease, out)

  if (rig.fuel <= 0) burnCargo(lease, out)
  if (running && rig.fuel <= 0) out.push({ type: 'empty' })
  if (rig.hull <= 0) wreck(lease, out)
  else if (d.still > EMPTY_GRACE) lose(lease, 'towed', out)
  // After everything that can break a tile.
  stepDust(lease, dt, out)
  if (!lease.loss) stepDocks(lease, out)
}

/** Leaning on something that will not budge complains once, not at every step. */
function nag(lease: Lease, dt: number, out: GameEvent[], from: number) {
  lease.nag = Math.max(0, lease.nag - dt)
  for (let i = out.length - 1; i >= from; i--) {
    if (out[i]!.type !== 'denied') continue
    if (lease.nag > 0) out.splice(i, 1)
    lease.nag = 1.2
  }
}

/** Galley Stove: a good meal of cargo keeps the jets lit. */
function burnCargo(lease: Lease, out: GameEvent[]) {
  const { rig, x, y } = lease.dive
  const cheapest = ORES.find(o => rig.hold[o.id] > 0)
  if (!cheapest || !hasRelic(lease, 'stove')) return
  rig.hold[cheapest.id]--
  addFuel(rig, stat(rig, 'tank') * 0.1)
  out.push({ type: 'relic', relic: 'stove', cue: 'worked', x, y, text: cheapest.name })
}

function wreck(lease: Lease, out: GameEvent[]) {
  const { dive: d } = lease
  if (!lease.latch || !hasRelic(lease, 'latch')) return lose(lease, 'wrecked', out)
  lease.latch = false
  d.rig.hull = stat(d.rig, 'hull') * 0.3
  knock(d, 0, 0)
  d.safe = 1.5
  explode(lease, Math.floor(d.x), Math.floor(d.y), 2.6, 0, 'blast', out)
  out.push({ type: 'relic', relic: 'latch', cue: 'worked', x: d.x, y: d.y, text: 'Not today' })
}
