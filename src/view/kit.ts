import { Group, type Scene } from 'three/webgpu'
import { settings } from '../settings.ts'
import type { Chamber, Lease } from '../sim/lease.ts'
import type { Field } from './field.ts'
import type { Light } from './light.ts'
import type { Relief } from './paint.ts'
import type { Puff, createParticles } from './particles.ts'
import { createStamps, type Stamps } from './stamps.ts'

/** What a frame looks like to whoever draws in it. */
export interface Now {
  lease: Lease
  /** The chamber on stage: where the fight is, and for two seconds more where a keeper has just let go. */
  fight: Chamber | undefined
  /** Depth of the middle of the screen, in tiles. */
  row: number
  /** Where the Bell is drawn this frame, between two steps of the simulation. */
  bell: { x: number; y: number }
  /** Seconds for swaying, pulsing and trembling. Stands still while the game does, and runs slowly for players who want calm; how long ago something was is for `lease.clock`. */
  clock: number
  /** Seconds since the last frame; 0 while the game stands still. */
  dt: number
  /** True `perSecond` times a second on average, and never while the game stands still. For emitting. */
  chance(perSecond: number): boolean
}

/**
 * One thing to draw, in a file of its own, registered in `slots.ts`. The function runs once per page, when the thing first
 * comes near: paint art and build meshes there. `draw` runs every frame it is near; `react` gets its events. Both only read.
 * Art too big for one frame can come in pieces: `prepare` paints the next one, long before it is needed, until it returns true.
 * How to go about it is written above `keepers/doorstop.ts`.
 */
export type Slot<T, E> = (kit: Kit) => { draw(subject: T, now: Now): void; react?(event: E): void; prepare?(): boolean }

/** Everything a slot may touch. Positions are in tile space: x right, y DOWN. */
export type Kit = ReturnType<typeof createKit>['kit']

/** The shared tools; `for` hands a slot its own group in the scene. */
export function createKit(scene: Scene, field: Field, light: Light, particles: ReturnType<typeof createParticles>) {
  const jobs: (() => void)[] = []
  const flashes: { x: number; y: number; radius: number; color: string; power: number; t: number; seconds: number }[] = []
  const sheets: Stamps[] = []
  let shake = 0
  const spread = (n: number) => (Math.random() - 0.5) * n
  const { emit } = particles
  const { glow, flare, sheet } = light
  const kit = {
    /** Goes in the scene and is hidden while the slot has nothing to draw. */
    group: new Group(),
    /** Light for this frame, no shadows, cheap: use it freely. `power` 0.3 is a glimmer, 1 a lamp. */
    glow,
    /** Light with shadows for this frame. Four on screen in all, and a fight takes two for the chamber. */
    flare,
    /** Light of any shape, worked out per point; see `light.ts` and, for how to use it, `water.ts`. */
    sheet,
    /** The tile map as distances, for what has to follow the walls of a tunnel. */
    field,
    /** Runs `job` soon, one a frame: for art too big to paint in the frame that first needs it. */
    later(job: () => void) { jobs.push(job) },
    /** One particle. `chip` is a lit scrap that bounces, `dust` a lit puff, `spark` gives light. */
    emit(puff: Puff) { emit(puff) },
    /** A light that dies away by itself. */
    flash(x: number, y: number, radius: number, color: string, power: number, seconds: number) { flashes.push({ x, y, radius, color, power, seconds, t: 0 }) },
    /** Scraps flying every way. */
    chips(x: number, y: number, color: string, n: number, speed: number) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28
        const v = speed * (0.3 + Math.random())
        emit({ kind: 'chip', x: x + spread(0.6), y: y + spread(0.6), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2.5, size: 0.07 + Math.random() ** 2 * 0.2, life: 0.7 + Math.random() * 0.8, gravity: 20, color })
      }
    },
    /** Puffs spreading `wide` tiles a second to either side. */
    dust(x: number, y: number, n: number, wide: number, color = '#c79a7c') {
      for (let i = 0; i < n; i++) emit({ kind: 'dust', x: x + spread(0.7), y: y + spread(0.2), vx: spread(wide * 1.5), vy: -Math.random() * wide * 0.4, size: 0.3 + Math.random() * 0.4, life: 0.6 + Math.random() * 0.9, color })
    },
    sparks(x: number, y: number, color: string, n: number, speed: number, up = 0) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28
        const v = speed * (0.3 + Math.random())
        emit({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, size: 0.05 + Math.random() * 0.05, life: 0.25 + Math.random() * 0.45, gravity: 12, color })
      }
    },
    /** Shakes the camera: 0.1 is a broken tile, 1 a disaster. */
    shake(amount: number) { shake = Math.max(shake, amount) },
    /** Many small pictures from one sheet, see `stamps.ts`. Make it once, `put` every frame. */
    stamps(art: Relief, sheet: Parameters<typeof createStamps>[1]) {
      const stamps = createStamps(art, sheet)
      sheets.push(stamps)
      // Not in the group: a sheet nobody has put anything on hides itself.
      scene.add(stamps.mesh)
      return stamps
    },
  }
  return {
    kit,
    /** What the camera still has left to shake, dying down. */
    settle(dt: number) {
      shake *= Math.exp(-6 * dt)
      return settings.shake && !settings.calm ? shake : 0
    },
    for() {
      const group = new Group()
      /** Its stamps. They are never hidden with the group, but can be pushed aside with it. */
      const loose = new Group()
      scene.add(group, loose)
      const stamps: typeof kit.stamps = (art, sheet) => {
        const made = kit.stamps(art, sheet)
        loose.add(made.mesh)
        return made
      }
      return { ...kit, group, loose, stamps }
    },
    /** Dying lights, once per frame and before `flush`. */
    fade(dt: number) {
      for (const f of flashes) {
        f.t += dt
        const k = Math.max(0, 1 - f.t / f.seconds)
        // With calm on, a flash is a glow that comes up softly and never gets bright.
        const power = settings.calm ? Math.min(0.8, f.power) * Math.min(1, f.t * 5) : f.power
        light.glow(f.x, f.y, f.radius * (0.7 + (1 - k) * 0.4), f.color, power * k * k)
      }
      while (flashes[0] && flashes[0].t > flashes[0].seconds) flashes.shift()
    },
    flush() {
      for (const s of sheets) s.flush()
      jobs.shift()?.()
    },
    clear() {
      flashes.length = 0
      shake = 0
    },
  }
}
