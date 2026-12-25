import type { Kit } from '../kit.ts'
import { INK, sculpt, type Pen, type Spot } from '../paint.ts'
import type { Pose } from '../stamps.ts'

/**
 * A place on a body in tile space, y down: where it is, how far it is turned (nose down is positive) and which way it faces.
 * `flip` is 1 to the right, -1 to the left, and in between while it turns round.
 */
export interface Joint { x: number; y: number; turn: number; flip: number }

/** The joint at (x, y) on another one: x forward, y down. */
export function joint(on: Joint, x: number, y: number, turn = 0): Joint {
  const [c, s] = [Math.cos(on.turn), Math.sin(on.turn)]
  return { x: on.x + on.flip * (x * c - y * s), y: on.y + x * s + y * c, turn: on.turn + turn, flip: on.flip }
}

export interface Part {
  /** Paints it in tiles with the joint it hangs on at (0, 0), facing right. */
  draw(g: Pen): void
  /** In white, what gives light of its own. */
  shine?(g: Pen): void
  /** Where the joint is in the cell, from its middle, and how much smaller than life it is painted. */
  at?: Spot
  zoom?: number
}

/**
 * A jointed thing in one draw call. Paint every part once, each in a square cell of `cell` tiles; then `put` them on joints
 * every frame, back to front.
 */
export function createPuppet<Name extends string>(kit: Kit, parts: Record<Name, Part>, { cell, px = 110, max, layer }: { cell: number; px?: number; max: number; layer: number }) {
  const names = Object.keys(parts) as Name[]
  const columns = Math.min(8, names.length)
  const rows = Math.ceil(names.length / columns)
  const each = (paint: 'draw' | 'shine') => (g: Pen) => names.forEach((name, i) => {
    const { at = [0, 0], zoom = 1 } = parts[name]
    g.save()
    g.beginPath()
    g.rect((i % columns) * cell, Math.floor(i / columns) * cell, cell, cell)
    g.clip()
    g.translate(((i % columns) + 0.5) * cell + at[0], (Math.floor(i / columns) + 0.5) * cell + at[1])
    g.scale(zoom, zoom)
    parts[name][paint]?.(g)
    g.restore()
  })
  const stamps = kit.stamps(sculpt(columns * cell, rows * cell, px, each('draw'), each('shine')), { columns, rows, max, layer })
  const index = Object.fromEntries(names.map((name, i) => [name, i])) as Record<Name, number>

  return {
    mesh: stamps.mesh,
    /** `wide` and `tall` stretch it away from its joint. */
    put(name: Name, on: Joint, { wide = 1, tall = 1, ...pose }: Omit<Pose, 'cell' | 'turn'> & { wide?: number; tall?: number } = {}) {
      const { at = [0, 0], zoom = 1 } = parts[name]
      const middle = joint(on, (-at[0] / zoom) * wide, (-at[1] / zoom) * tall)
      stamps.put(middle.x, middle.y, (cell / zoom) * wide * on.flip, (cell / zoom) * tall, { ...pose, cell: index[name], turn: on.flip < 0 ? -on.turn : on.turn })
    },
    /** A bone from one spot on `on` to another. The part lies along x and is `long` tiles from joint to joint. */
    span(name: Name, on: Joint, [x0, y0]: Spot, [x1, y1]: Spot, long: number, { tall = 1, ...pose }: Omit<Pose, 'cell' | 'turn'> & { tall?: number } = {}) {
      this.put(name, joint(on, x0, y0, Math.atan2(y1 - y0, x1 - x0)), { ...pose, tall, wide: Math.hypot(x1 - x0, y1 - y0) / long })
    },
  }
}

/** Where the knee goes between a hip and a foot, for two bones of these lengths; `side` 1 bends it forward. */
export function knee([hx, hy]: Spot, [fx, fy]: Spot, thigh: number, shank: number, side: number): Spot {
  const far = Math.max(0.05, Math.min(thigh + shank - 0.01, Math.hypot(fx - hx, fy - hy)))
  const along = Math.max(-thigh, Math.min(thigh, (thigh * thigh - shank * shank + far * far) / (2 * far)))
  const out = Math.sqrt(thigh * thigh - along * along) * side
  const [ux, uy] = [(fx - hx) / far, (fy - hy) / far]
  return [hx + ux * along + uy * out, hy + uy * along - ux * out]
}

/** Something that is knocked and swings back: call `hit` on the knock, `step` once per frame. */
export function createSpring(stiff: number, damping: number) {
  let [x, v] = [0, 0]
  return {
    hit(speed: number) { v += speed },
    step(dt: number) {
      // Small steps, or a slow frame would throw it off.
      for (let left = dt; left > 0; left -= 1 / 120) {
        v += (-stiff * x - damping * v) * Math.min(left, 1 / 120)
        x += v * Math.min(left, 1 / 120)
      }
      return x
    },
  }
}

/** A soft closed shape through these points, with an ink line round it. */
export function shape(g: Pen, fill: string | CanvasGradient, ink: number, ...points: Spot[]) {
  const middle = (i: number): Spot => {
    const [a, b] = [points[i % points.length]!, points[(i + 1) % points.length]!]
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  }
  g.beginPath()
  g.moveTo(...middle(0))
  for (let i = 1; i <= points.length; i++) g.quadraticCurveTo(...points[i % points.length]!, ...middle(i))
  g.closePath()
  if (ink) {
    g.strokeStyle = INK
    g.lineWidth = ink * 2
    g.stroke()
  }
  g.fillStyle = fill
  g.fill()
}

/** A soft open line through these points. */
export function curve(g: Pen, stroke: string, width: number, ...points: Spot[]) {
  g.strokeStyle = stroke
  g.lineWidth = width
  g.beginPath()
  g.moveTo(...points[0]!)
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b] = [points[i]!, points[i + 1]!]
    const last = i === points.length - 2
    g.quadraticCurveTo(...a, last ? b[0] : (a[0] + b[0]) / 2, last ? b[1] : (a[1] + b[1]) / 2)
  }
  if (points.length === 2) g.lineTo(...points[1]!)
  g.stroke()
}

/** A cut line: dark, with a lit lower edge, so that it sinks in. */
export function groove(g: Pen, dark: string, light: string, width: number, ...points: Spot[]) {
  curve(g, light, width * 0.5, ...points.map(([x, y]): Spot => [x + width * 0.4, y + width * 0.5]))
  curve(g, dark, width, ...points)
}

/** The tidewrights' mark, a wave rolled up: cut into everything they bred or built. */
export function mark(g: Pen, dark: string, light: string, x: number, y: number, r: number) {
  const points = Array.from({ length: 22 }, (_, i): Spot => { const a = i * 0.52; const far = r * (1 - i / 24); return [x + Math.cos(a) * far, y + Math.sin(a) * far] })
  groove(g, dark, light, r * 0.2, ...points)
}
