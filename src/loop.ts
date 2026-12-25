export const STEP = 1 / 120

/** Fixed-step simulation with interpolated rendering. `alpha` blends the last two steps. */
export function runLoop(step: (dt: number) => void, render: (alpha: number, frameDt: number) => void) {
  let last = performance.now()
  let bank = 0
  const frame = (now: number) => {
    // After a slow start the first frame can be stamped before the loop began, by seconds; time must never run backwards.
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    bank += dt
    while (bank >= STEP) {
      step(STEP)
      bank -= STEP
    }
    render(bank / STEP, dt)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Frame-rate independent smoothing: `rate` is roughly how many times per second the gap closes. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt))
