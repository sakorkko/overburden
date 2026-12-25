import { settings } from '../settings.ts'
import type { CreatureKind, Creature } from '../sim/creatures/kinds.ts'
import type { GameEvent } from '../sim/events.ts'
import type { Keeper } from '../sim/keepers/index.ts'
import type { Lease } from '../sim/lease.ts'
import { at, inside } from '../sim/world.ts'
import { crab } from './creatures/crab.ts'
import { jelly } from './creatures/jelly.ts'
import { snapshell } from './creatures/snapshell.ts'
import { worm } from './creatures/worm.ts'
import { docks } from './docks.ts'
import { ending } from './ending.ts'
import { castOf } from './film.ts'
import { finds } from './finds.ts'
import { hazards } from './hazards.ts'
import { bellnine } from './keepers/bellnine.ts'
import { cork } from './keepers/cork.ts'
import { doorstop } from './keepers/doorstop.ts'
import { hinge } from './keepers/hinge.ts'
import { siphon } from './keepers/siphon.ts'
import { stowaway } from './keepers/stowaway.ts'
import type { Now, Slot, createKit } from './kit.ts'

/** Gets the keeper of its kind and that keeper's cues. */
export type KeeperSlot<K extends Keeper> = Slot<K, Extract<GameEvent, { type: 'keeper' }>>
/** Gets all creatures of its kind that are near and have been seen, and the cues of that kind. */
export type CreatureSlot<C extends Creature> = Slot<readonly C[], Extract<GameEvent, { type: 'creature' }>>
/** Gets the lease in every frame and every event there is. */
export type LeaseSlot = Slot<Lease, GameEvent>

/** Rows from the middle of the screen within which things are drawn. */
const NEAR = 15

/** Every slot there is, each in its file. Nothing else has to change to draw something differently. */
export function createSlots(tools: ReturnType<typeof createKit>) {
  /** Runs the slot the first time it has something to draw. When it has not, it gets `idle` if there is one, and is hidden otherwise. */
  const hold = <T, E>(slot: Slot<T, E>, idle?: T) => {
    let made: { kit: ReturnType<typeof tools.for>; art: ReturnType<Slot<T, E>> } | undefined
    const make = () => {
      const kit = tools.for()
      kit.group.visible = false
      return { kit, art: slot(kit) }
    }
    return {
      prepare: () => (made ??= make()).art.prepare?.() ?? true,
      /** `jolt` pushes all of it aside. */
      draw(near: T | undefined, now: Now, jolt = 0) {
        if (near !== undefined) made ??= make()
        if (!made) return
        const subject = near ?? idle
        made.kit.group.visible = subject !== undefined
        made.kit.group.position.x = made.kit.loose.position.x = jolt
        if (subject !== undefined) made.art.draw(subject, now)
      },
      react(event: E) { made?.art.react?.(event) },
    }
  }
  const keepers = {
    doorstop: hold(doorstop), hinge: hold(hinge), stowaway: hold(stowaway), siphon: hold(siphon), cork: hold(cork), bell: hold(bellnine),
  }
  // Drawn even without any, because the last one to die still leaves something behind.
  const creatures = { worm: hold(worm, []), snapshell: hold(snapshell, []), crab: hold(crab, []), jelly: hold(jelly, []) }
  const lands = [docks, finds, hazards, ending].map(land => hold(land))

  return {
    /** One for each slot, in the order the player may come across them: paints some of it, and returns true once all of it is there. */
    preparations: [...lands, creatures.worm, creatures.snapshell, creatures.crab, keepers.doorstop, keepers.hinge, creatures.jelly, keepers.stowaway, keepers.siphon, keepers.cork, keepers.bell].map(slot => slot.prepare),
    react(e: GameEvent) {
      for (const land of lands) land.react(e)
      if (e.type === 'keeper') keepers[e.keeper].react(e)
      if (e.type === 'creature') creatures[e.kind].react(e)
    },
    draw(now: Now) {
      const { lease, row } = now
      const { seen } = lease.dive.world
      const known = (x: number, y: number) => inside(Math.floor(x), Math.floor(y)) && seen[at(Math.floor(x), Math.floor(y))] === 1
      for (const land of lands) land.draw(lease, now)

      const cast = castOf(lease)
      const close = cast.chambers.filter(c => row > Math.min(c.top, c.keeper.y) - NEAR && row < Math.max(c.floor, c.keeper.y) + NEAR && (c.keeper.awake || known(c.keeper.x, c.floor - 1))).map(c => c.keeper)
      const then = { ...now, lease: cast }
      const meet = <K extends Keeper['kind']>(kind: K) => {
        const k = close.find((k): k is Extract<Keeper, { kind: K }> => k.kind === kind)
        // One that has just been hit gives way.
        return [k, then, !settings.calm && !lease.loss && k && k.flash > 0 ? Math.sin(now.clock * 95) * 0.1 : 0] as const
      }
      keepers.doorstop.draw(...meet('doorstop'))
      keepers.hinge.draw(...meet('hinge'))
      keepers.stowaway.draw(...meet('stowaway'))
      keepers.siphon.draw(...meet('siphon'))
      keepers.cork.draw(...meet('cork'))
      keepers.bell.draw(...meet('bell'))

      const some = <K extends CreatureKind>(kind: K) => {
        const all = lease.creatures.filter((c): c is Extract<Creature, { kind: K }> => c.kind === kind && Math.abs(c.y - row) < NEAR && known(c.x, c.y))
        return all.length ? all : undefined
      }
      creatures.worm.draw(some('worm'), now)
      creatures.snapshell.draw(some('snapshell'), now)
      creatures.crab.draw(some('crab'), now)
      creatures.jelly.draw(some('jelly'), now)
    },
  }
}
