/** A hanging thing made of points that remember where they were, so it sags, swings and lags behind what pulls it. Tile space, y down. */
export interface Rope { x: number[]; y: number[]; oldX: number[]; oldY: number[] }

/** Hangs straight down from (x, y). */
export function createRope(points: number, x: number, y: number, length: number): Rope {
  const xs = Array.from({ length: points }, () => x)
  const ys = xs.map((_, i) => y + (i / (points - 1)) * length)
  return { x: xs, y: ys, oldX: [...xs], oldY: [...ys] }
}

/** Pins a point; -1 is the last. */
export function pin(rope: Rope, i: number, x: number, y: number) {
  const at = i < 0 ? rope.x.length + i : i
  rope.x[at] = rope.oldX[at] = x
  rope.y[at] = rope.oldY[at] = y
}

const TICK = 1 / 120
/** Moves it on by `dt`. `hold` pins the ends anew; `drag` is how much of its speed it loses per second; nothing sinks below `floor`. */
export function swing(rope: Rope, dt: number, length: number, hold: () => void, { gravity = 26, wind = 0, drag = 2.2, floor = Infinity } = {}) {
  const { x, y, oldX, oldY } = rope
  const n = x.length
  const gap = length / (n - 1)
  const keep = Math.exp(-drag * TICK)
  for (let left = dt; left > TICK / 2; left -= TICK) {
    for (let i = 0; i < n; i++) {
      const [px, py] = [x[i]!, y[i]!]
      x[i] = px + (px - oldX[i]!) * keep + wind * TICK * TICK
      y[i] = Math.min(floor, py + (py - oldY[i]!) * keep + gravity * TICK * TICK)
      oldX[i] = py >= floor - 0.01 ? px + (x[i]! - px) * 0.6 : px
      oldY[i] = py
    }
    for (let pass = 0; pass < 10; pass++) {
      hold()
      for (let i = 1; i < n; i++) {
        const [dx, dy] = [x[i]! - x[i - 1]!, y[i]! - y[i - 1]!]
        const far = Math.sqrt(dx * dx + dy * dy) || 1e-6
        const pull = ((far - gap) / far) * 0.5
        x[i - 1]! += dx * pull; y[i - 1]! += dy * pull
        x[i]! -= dx * pull; y[i]! -= dy * pull
      }
    }
    hold()
  }
}

/**
 * Walks a smooth line through the points from the last one back to the first, stopping every `step` tiles.
 * `turn` is the way the rope runs there, away from the first point.
 */
export function walk(rope: Rope, step: number, visit: (x: number, y: number, turn: number, far: number) => void) {
  const { x, y } = rope
  const n = x.length
  const smooth = (v: number[], i: number, t: number) => {
    const [a, b, c, d] = [v[Math.min(n - 1, i + 1)]!, v[i]!, v[i - 1]!, v[Math.max(0, i - 2)]!]
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  }
  let [px, py] = [x[n - 1]!, y[n - 1]!]
  let [far, next] = [0, 0]
  for (let i = n - 1; i > 0; i--) {
    for (let k = 1; k <= 6; k++) {
      const [qx, qy] = [smooth(x, i, k / 6), smooth(y, i, k / 6)]
      const long = Math.hypot(qx - px, qy - py)
      const turn = Math.atan2(py - qy, px - qx)
      while (next <= far + long && long) {
        const t = (next - far) / long
        visit(px + (qx - px) * t, py + (qy - py) * t, turn, next)
        next += step
      }
      far += long
      px = qx; py = qy
    }
  }
}
