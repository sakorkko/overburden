import { WORLD_H, WORLD_W } from '../sim/content.ts'
import { rng } from '../sim/world.ts'

/** Fathoms between two lines, and side of the squares the seabed is sampled in. */
const EVERY = 2
const STEP = 0.75

export interface Contour { depth: number; line: Path2D; soundings: { x: number; y: number; slope: number }[] }

/**
 * The seabed as it was sounded when there was a sea: one line for every other fathom, in tiles.
 * It wavers about the true depth by a few fathoms, always the same way for the same plot.
 */
export function contoursOf(seed: number): Contour[] {
  const rand = rng(seed)
  const [a, b, c, d, e] = Array.from({ length: 5 }, () => rand() * 7) as [number, number, number, number, number]
  const depthAt = (x: number, y: number) => y
    + 2.4 * Math.sin(x * 0.2 + a + 1.3 * Math.sin(y * 0.11 + b))
    + 1.5 * Math.sin(y * 0.21 + x * 0.14 + c)
    + 2.3 * Math.sin(x * 0.34 + d + Math.sin(y * 0.07)) * Math.sin(y * 0.43 + e + Math.sin(x * 0.16))
  const contours: Contour[] = Array.from({ length: Math.floor(WORLD_H / EVERY) }, (_, i) => ({ depth: (i + 1) * EVERY, line: new Path2D(), soundings: [] }))
  const cols = Math.ceil(WORLD_W / STEP)
  /** The last soundings written, on any line: they come in order of depth, so no older one can be close. */
  let recent: { x: number; y: number }[] = []
  let above = Array.from({ length: cols + 1 }, (_, i) => depthAt(i * STEP, 0))
  for (let y = STEP; y <= WORLD_H; y += STEP) {
    const below = above.map((_, i) => depthAt(i * STEP, y))
    for (let i = 0; i < cols; i++) {
      const x = i * STEP
      const corners = [[x, y - STEP, above[i]!], [x + STEP, y - STEP, above[i + 1]!], [x + STEP, y, below[i + 1]!], [x, y, below[i]!]] as const
      const depths = corners.map(corner => corner[2])
      for (let n = Math.ceil(Math.min(...depths) / EVERY); n * EVERY < Math.max(...depths); n++) {
        const contour = contours[n - 1]
        if (!contour) continue
        // Where the line crosses the sides of this square: two sides, or all four on a saddle.
        let crossings = 0
        for (const [side, from] of corners.entries()) {
          const to = corners[(side + 1) % 4]!
          if (from[2] < contour.depth === to[2] < contour.depth) continue
          const t = (contour.depth - from[2]) / (to[2] - from[2])
          const point = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t] as const
          if (crossings++ % 2) contour.line.lineTo(...point)
          else contour.line.moveTo(...point)
        }
        // A sounding here and there, never two close together.
        if (x > (contour.depth * 5.3) % 13 + 1 && x < WORLD_W - 2 && recent.every(s => Math.hypot(s.x - x, (s.y - y) * 1.6) > 6.5)) {
          const [dx, dy] = [corners[1][2] - corners[0][2], corners[3][2] - corners[0][2]]
          contour.soundings.push({ x: x + STEP / 2, y: y - STEP / 2, slope: Math.max(-0.5, Math.min(0.5, Math.atan2(-dx, Math.abs(dy) + 0.2))) })
          recent = [...recent.slice(-30), { x, y }]
        }
      }
    }
    above = below
  }
  return contours
}
