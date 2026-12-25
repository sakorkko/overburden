import { tileAt, solid, type World } from '../../sim/world.ts'
import type { Pose, Stamps } from '../stamps.ts'

/** Puts a picture that lies along x between two points, a little over so that joints close. */
export function limb(parts: Stamps, x0: number, y0: number, x1: number, y1: number, width: number, pose: Pose = {}) {
  parts.put((x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) + width * 0.5, width, { ...pose, turn: Math.atan2(y1 - y0, x1 - x0) })
}

/** The elbow of an arm of two bones of `bone` tiles each between a shoulder and a hand, bending towards `side`. */
export function elbow(x0: number, y0: number, x1: number, y1: number, bone: number, side: number) {
  const reach = Math.hypot(x1 - x0, y1 - y0) || 0.01
  const rise = Math.sqrt(Math.max(0, bone * bone - (reach / 2) ** 2)) * side
  return { x: (x0 + x1) / 2 + ((y1 - y0) / reach) * rise, y: (y0 + y1) / 2 - ((x1 - x0) / reach) * rise }
}

interface Bit {
  x: number; y: number; vx: number; vy: number
  w: number; h: number; cell: number
  turn: number; spin: number
  /** Seconds left; it fades over the last one. */
  life: number
  /** Tiles/s², and how fast the air stops it: a rag sinks, a shell drops. */
  gravity: number
  drag?: number
  glow?: number
}
const MOST = 140

/** What is left of whatever has just died: it tumbles, comes to rest and fades. `parts` is the sheet its pictures are in. */
export function createRemains(parts: Stamps) {
  const bits: Bit[] = []
  return {
    add(bit: Bit) {
      if (bits.length === MOST) bits.shift()
      bits.push(bit)
    },
    draw(world: World, dt: number) {
      const rock = (x: number, y: number) => solid(tileAt(world, Math.floor(x), Math.floor(y)))
      for (const b of bits) {
        b.life -= dt
        b.vy += b.gravity * dt
        const slow = Math.exp(-(b.drag ?? 0) * dt)
        b.vx *= slow
        b.vy *= slow
        const low = Math.min(Math.abs(b.w), Math.abs(b.h)) * 0.35
        if (rock(b.x + b.vx * dt, b.y)) b.vx *= -0.3
        if (rock(b.x, b.y + b.vy * dt + Math.sign(b.vy) * low)) { b.vy *= -0.25; b.vx *= 0.6; b.spin *= 0.5 }
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.turn += b.spin * dt
        const left = Math.min(1, Math.max(0, b.life))
        parts.put(b.x, b.y, b.w, b.h, { cell: b.cell, turn: b.turn, glow: (b.glow ?? 0) * left, fade: left })
      }
      while (bits[0] && bits[0].life <= 0) bits.shift()
    },
  }
}

/** The creature an event at (x, y) is about, among those drawn last: a dead one is no longer in the lease. */
export const nearest = <C extends { x: number; y: number }>(all: readonly C[], { x, y }: { x: number; y: number }) =>
  all.reduce<C | undefined>((a, b) => a && Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a : b, undefined)

/** Remembers something about each creature for as long as the creature exists. */
export function createMemory<C extends object, M>(fresh: (c: C) => M) {
  const kept = new WeakMap<C, M>()
  return (c: C) => {
    let m = kept.get(c)
    if (!m) kept.set(c, m = fresh(c))
    return m
  }
}
