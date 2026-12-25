import type { Game } from './app.ts'
import { PART_IDS, STORES } from './sim/content.ts'
import { placeBell } from './sim/dive.ts'
import { fuelHome } from './sim/route.ts'
import { stat } from './sim/rig.ts'
import { T, at, inside } from './sim/world.ts'

/** Behind `?dev`: `window.__game`, for driving the game from a test script or the console. */
export function createDev(game: Game) {
  const dev = {
    get lease() { return game.lease },
    get d() { return game.lease.dive },
    act: game.act,
    sign: game.sign,
    need: () => fuelHome(game.lease),
    /** Puts the Bell on a floor at (x, y), digging the spot out if it has to. */
    warp(x: number, y: number) {
      const { dive: d } = game.lease
      for (const row of [y - 1, y - 2]) if (inside(Math.floor(x), row)) d.world.tiles[at(Math.floor(x), row)] = T.EMPTY
      game.lease.docked = undefined
      placeBell(d, x, y)
    },
    /** Stands the Bell just inside the left wall of a chamber: 0-4 on the lids, 5 for the hall. */
    chamber(index: number) {
      const c = game.lease.chambers[index]!
      dev.warp(c.left + 1.5, c.floor)
    },
    /** Sets every part to one level, fills everything up and hands out stores and money. */
    kit(level: number, cash = 0) {
      const { rig } = game.lease.dive
      for (const part of PART_IDS) rig.levels[part] = level
      for (const { id, carry } of STORES) rig.stores[id] = carry
      Object.assign(rig, { fuel: stat(rig, 'tank'), hull: stat(rig, 'hull'), cash: rig.cash + cash })
    },
    /** Lifts the fog off the whole plot. */
    survey() { game.lease.dive.world.seen.fill(1) },
  }
  Object.assign(window, { __game: dev })
  return dev
}
