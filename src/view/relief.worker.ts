/** Box blur, twice, with clamped edges. `r` in pixels. */
function soften(source: Float32Array, w: number, h: number, r: number) {
  let from = source
  for (let pass = 0; pass < 2; pass++) {
    for (const [count, length, line, step] of [[h, w, w, 1], [w, h, 1, w]] as const) {
      const to = new Float32Array(from.length)
      const share = 1 / (2 * r + 1)
      for (let k = 0; k < count; k++) {
        const base = k * line
        const end = base + (length - 1) * step
        let sum = from[base]! * (r + 1)
        for (let j = 1; j <= r; j++) sum += from[Math.min(end, base + j * step)]!
        for (let j = 0, i = base; j < length; j++, i += step) {
          to[i] = sum * share
          sum += from[Math.min(end, i + (r + 1) * step)]! - from[Math.max(base, i - r * step)]!
        }
      }
      from = to
    }
  }
  return from
}

export interface Painting { paint: ImageData; shine: ImageData | undefined; px: number }

/** Works out the relief of one painting per message: what `sculpt` in `paint.ts` promises, off the main thread, because it takes a tenth of a second. */
addEventListener('message', ({ data: { paint: { data, width, height }, shine, px } }: MessageEvent<Painting>) => {
  const glow = shine?.data
  const mass = new Float32Array(width * height)
  for (let i = 0; i < mass.length; i++) {
    const light = (data[i * 4]! * 0.3 + data[i * 4 + 1]! * 0.59 + data[i * 4 + 2]! * 0.11) / 255
    mass[i] = (data[i * 4 + 3]! / 255) * Math.min(1, Math.max(0, (light - 0.05) * 6)) * (0.88 + light * 0.12)
  }
  const [broad, mid, fine] = [0.13, 0.045, 0.012].map(r => soften(mass, width, height, Math.max(1, Math.round(r * px)))) as [Float32Array, Float32Array, Float32Array]
  const bytes = new Uint8Array(width * height * 4)
  const tall = mass.map((_, i) => broad[i]! * 0.3 + mid[i]! * 0.1 + fine[i]! * 0.022)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x
      const i = at * 4
      const nx = (tall[x ? at - 1 : at]! - tall[x < width - 1 ? at + 1 : at]!) * px * 0.5
      const ny = (tall[y ? at - width : at]! - tall[y < height - 1 ? at + width : at]!) * px * 0.5
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1)
      bytes[i] = nx * inv * 127.5 + 127.5
      bytes[i + 1] = ny * inv * 127.5 + 127.5
      // Ink stays dull; only what is painted light can glint.
      bytes[i + 2] = mass[at]! * 255
      bytes[i + 3] = glow ? glow[i]! * (glow[i + 3]! / 255) : 0
    }
  }
  postMessage(bytes, { transfer: [bytes.buffer] })
})
