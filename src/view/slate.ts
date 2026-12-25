import { rng } from '../sim/world.ts'

/** Side of a finished slate in pixels, and how many tiles that covers before it repeats. */
export const SLATE_PX = 1024
export const SLATE_TILES = 12
/** The slate being carved now: its side, a mask to wrap round it, and pixels per tile. `carve` sets them. */
let N = SLATE_PX
let MASK = N - 1
let PER_TILE = N / SLATE_TILES
const TAU = Math.PI * 2

export type RGB = readonly [number, number, number]
export const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
export const blend = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v)
const ramp = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Repeating value noise, 0..1, summed over octaves. `fx` and `fy` are lattice cells across the slate. */
function noise(fx: number, fy: number, octaves: number, seed: number) {
  const out = new Float32Array(N * N)
  const rand = rng(seed)
  let weight = 1
  let total = 0
  for (let o = 0; o < octaves; o++, fx *= 2, fy *= 2, weight /= 2) {
    const grid = Float32Array.from({ length: fx * fy }, rand)
    total += weight
    const left = new Int32Array(N)
    const right = new Int32Array(N)
    const mix = new Float32Array(N)
    for (let x = 0; x < N; x++) {
      const u = (x * fx) / N
      left[x] = Math.floor(u)
      right[x] = (left[x]! + 1) % fx
      const t = u - left[x]!
      mix[x] = t * t * (3 - 2 * t)
    }
    for (let y = 0; y < N; y++) {
      const v = (y * fy) / N
      const top = Math.floor(v)
      const a = top * fx
      const b = ((top + 1) % fy) * fx
      const s = v - top
      const t = s * s * (3 - 2 * s)
      for (let x = 0; x < N; x++) {
        const l = left[x]!
        const r = right[x]!
        const m = mix[x]!
        const p = grid[a + l]! + (grid[a + r]! - grid[a + l]!) * m
        const q = grid[b + l]! + (grid[b + r]! - grid[b + l]!) * m
        out[y * N + x]! += (p + (q - p) * t) * weight
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total
  return out
}

/** One repeating square of rock being carved: height in tiles, colour, wetness and inner glow per pixel. */
class Slate {
  height = new Float32Array(N * N)
  color = new Float32Array(N * N * 3)
  gloss = new Float32Array(N * N)
  glow = new Float32Array(N * N)

  each(draw: (x: number, y: number, i: number) => void) {
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) draw(x / PER_TILE, y / PER_TILE, i)
  }

  /** Visits the pixels within `r` tiles of a point, wrapping round the edges. */
  stamp(cx: number, cy: number, r: number, draw: (dx: number, dy: number, i: number) => void) {
    const px = Math.round(cx * PER_TILE)
    const py = Math.round(cy * PER_TILE)
    const reach = Math.ceil(r * PER_TILE)
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        if (x * x + y * y <= reach * reach) draw(x / PER_TILE, y / PER_TILE, ((py + y) & MASK) * N + ((px + x) & MASK))
      }
    }
  }

  paint(i: number, c: RGB, amount = 1) {
    const k = i * 3
    this.color[k]! += (c[0] - this.color[k]!) * amount
    this.color[k + 1]! += (c[1] - this.color[k + 1]!) * amount
    this.color[k + 2]! += (c[2] - this.color[k + 2]!) * amount
  }

  tone(i: number, by: number) {
    this.color[i * 3]! *= by
    this.color[i * 3 + 1]! *= by
    this.color[i * 3 + 2]! *= by
  }

  /** Lays a piece on top: it only shows where it stands higher than what is there already. */
  lay(i: number, h: number, c: RGB, gloss = 0) {
    const over = ramp(-0.012, 0.012, h - this.height[i]!)
    if (over === 0) return
    this.height[i] = Math.max(h, this.height[i]!)
    this.paint(i, c, over)
    this.gloss[i]! += (gloss - this.gloss[i]!) * over
  }

  /** Broad loaded-brush marks along `angle`, so large areas read as painted rather than as noise. */
  strokes(count: number, long: number, wide: number, amount: number, angle: (x: number, y: number) => number, seed: number) {
    const rand = rng(seed)
    for (let n = 0; n < count; n++) {
      const x = rand() * SLATE_TILES
      const y = rand() * SLATE_TILES
      const a = angle(x, y) + (rand() - 0.5) * 0.35
      const c = Math.cos(a)
      const s = Math.sin(a)
      const l = long * (0.5 + rand())
      const w = wide * (0.5 + rand())
      const light = 1 + (rand() - 0.5) * 2 * amount
      const bristle = rand() * 40
      this.stamp(x, y, l, (dx, dy, i) => {
        const u = (dx * c + dy * s) / l
        const v = (dy * c - dx * s) / w
        if (v < -1 || v > 1) return
        const dry = 0.72 + 0.28 * Math.sin(v * 9 + bristle) * Math.sin(v * 23 + bristle)
        const body = (1 - u * u) * ramp(1, 0.75, Math.abs(v) + u * u * 0.4) * dry
        this.tone(i, 1 + (light - 1) * body)
      })
    }
  }
}

/** Blurs a repeating map with a box of `r` pixels, twice, which is close enough to a soft brush. */
function blur(source: Float32Array, r: number) {
  let from = source
  for (let pass = 0; pass < 2; pass++) {
    for (const [step, line] of [[1, N], [N, 1]] as const) {
      const to = new Float32Array(N * N)
      for (let k = 0; k < N; k++) {
        const base = k * line
        let sum = 0
        for (let j = -r; j <= r; j++) sum += from[base + (j & MASK) * step]!
        for (let j = 0; j < N; j++) {
          to[base + j * step] = sum / (2 * r + 1)
          sum += from[base + ((j + r + 1) & MASK) * step]! - from[base + ((j - r) & MASK) * step]!
        }
      }
      from = to
    }
  }
  return from
}

const pick = <V>(rand: () => number, list: readonly V[]) => list[Math.floor(rand() * list.length)]!

/** Packs circles on the wrapping square, big ones first. */
function pack(rand: () => number, tries: readonly (readonly [count: number, radius: number])[], tight: number) {
  const spots: { x: number; y: number; r: number }[] = []
  const wrap = (d: number) => Math.min(Math.abs(d), SLATE_TILES - Math.abs(d))
  for (const [count, radius] of tries) {
    for (let n = 0; n < count; n++) {
      const spot = { x: rand() * SLATE_TILES, y: rand() * SLATE_TILES, r: radius * (0.8 + rand() * 0.4) }
      if (spots.every(o => Math.hypot(wrap(o.x - spot.x), wrap(o.y - spot.y)) > (o.r + spot.r) * tight)) spots.push(spot)
    }
  }
  return spots
}

const BONE = rgb('#f3e2c4')
const INK = rgb('#1a0f14')

/** Dry sea floor: beds of silt, each with its own colour and hardness, broken by faults and lenses of pebbles. */
function rustFlats(base: RGB): Slate {
  const s = new Slate()
  const rand = rng(21)
  const soft = noise(3, 5, 4, 1)
  const fine = noise(64, 128, 3, 2)
  const grain = noise(24, 160, 2, 3)
  const inks = [base, blend(base, BONE, 0.3), blend(base, rgb('#6e2620'), 0.5), blend(base, rgb('#f0a35a'), 0.4), blend(base, rgb('#7a3148'), 0.45), blend(base, rgb('#ffcf9c'), 0.55), blend(base, rgb('#c4422a'), 0.4), blend(base, rgb('#8a3a2a'), 0.5)]
  const beds: { from: number; thick: number; h: number; ink: RGB; laminated: boolean }[] = []
  let last = -1
  for (let from = 0; from < SLATE_TILES - 0.15;) {
    const thick = Math.min(SLATE_TILES - from, rand() < 0.35 ? 0.1 + rand() * 0.14 : 0.32 + rand() * 0.62)
    let ink = Math.floor(rand() * inks.length)
    if (ink === last) ink = (ink + 1) % inks.length
    last = ink
    beds.push({ from, thick, h: 0.05 + rand() * 0.2, ink: inks[ink]!, laminated: thick > 0.4 && rand() < 0.6 })
    from += thick
  }
  const bedAt = new Uint8Array(N)
  for (let y = 0; y < N; y++) bedAt[y] = Math.max(0, beds.findLastIndex(b => b.from <= y / PER_TILE))
  const faults = [[2.2, 0.42], [5.9, -0.3], [9.4, -0.12]] as const
  s.each((x, y, i) => {
    let shift = 0
    let crack = 1
    for (const [fx, by] of faults) {
      const gap = x - fx - 0.8 * Math.sin((y / SLATE_TILES) * TAU + fx) - (fine[i]! - 0.5) * 0.12
      if (gap > 0) shift += by
      crack = Math.min(crack, Math.abs(gap) / 0.05)
    }
    const deep = (y + (soft[i]! - 0.5) * 2.4 + shift + (fine[i]! - 0.5) * 0.09 + SLATE_TILES * 2) % SLATE_TILES
    const bed = beds[bedAt[Math.floor(deep * PER_TILE) & MASK]!]!
    const t = clamp((deep - bed.from) / bed.thick)
    const lip = ramp(0, 0.05 / bed.thick, t) * ramp(1, 1 - 0.14 / bed.thick, t)
    const lamina = bed.laminated ? Math.sin((deep * 5.5 + x * 2.6) * TAU) * 0.5 + 0.5 : grain[i]!
    s.height[i] = (bed.h + 0.05) * (0.35 + 0.65 * lip) + lamina * 0.022 * lip + (fine[i]! - 0.5) * 0.05
    if (crack < 1) s.height[i]! -= (1 - crack) * 0.09
    s.paint(i, bed.ink)
    s.tone(i, (0.72 + 0.28 * lip) * (1.06 - t * 0.2) * (0.9 + lamina * 0.14) * (0.86 + fine[i]! * 0.28))
  })
  // Pebbles lie along the old shorelines.
  for (let lens = 0; lens < 5; lens++) {
    const y0 = rand() * SLATE_TILES
    const x0 = rand() * SLATE_TILES
    for (let n = 0; n < 26; n++) {
      const a = (rand() - 0.5) * 3.4
      const r = 0.04 + rand() ** 2 * 0.13
      const flat = 0.6 + rand() * 0.25
      const ink = blend(pick(rand, inks), BONE, rand() * 0.35)
      const x = x0 + a
      const y = y0 + (rand() - 0.5) * 0.4 * (1 - Math.abs(a) / 1.8) - (soft[(Math.floor(y0 * PER_TILE) & MASK) * N + (Math.floor((x + SLATE_TILES) * PER_TILE) & MASK)]! - 0.5) * 2.4
      s.stamp(x, y, r, (dx, dy, i) => {
        const d = Math.hypot(dx, dy / flat) / r
        if (d < 1) s.lay(i, 0.13 + Math.sqrt(1 - d * d) * r * 0.9, blend(ink, INK, d ** 4 * 0.5), 0.1)
      })
    }
  }
  s.strokes(600, 0.7, 0.11, 0.18, () => 0, 5)
  return s
}

/** Fossil reef: coral domes, coiled shells, fans, pipes and stems, half sunk in the pale stone that buried them. */
function reefbone(base: RGB): Slate {
  const s = new Slate()
  const rand = rng(8)
  const soft = noise(5, 5, 4, 11)
  const fine = noise(96, 96, 2, 12)
  const mud = noise(4, 6, 4, 13)
  const inks = [blend(base, BONE, 0.42), blend(base, rgb('#e98a78'), 0.4), blend(base, rgb('#ffcf96'), 0.4), blend(base, rgb('#c8707c'), 0.35), blend(base, rgb('#8fb0a0'), 0.42), blend(base, BONE, 0.25), base]
  s.height.fill(-0.2)
  const spots = pack(rand, [[70, 1.35], [260, 0.85], [700, 0.5], [2200, 0.24]], 0.8)
  spots.forEach(({ x, y, r }, n) => {
    const ink = pick(rand, inks)
    const shade = blend(ink, rgb('#4a3040'), 0.6)
    const spin = rand() * TAU
    const hand = rand() < 0.5 ? 1 : -1
    // How deep this one sank into the mud: some barely show.
    const sunk = rand() * 0.12
    const kind = r < 0.3 ? 'bead' : r > 0.95 ? pick(rand, ['brain', 'coil', 'fan'] as const) : pick(rand, ['coil', 'fan', 'pipes', 'brain', 'fan', 'brain'] as const)
    if (kind === 'coil') {
      const grow = 1.75
      s.stamp(x, y, r, (dx, dy, i) => {
        const d = Math.hypot(dx, dy) / r
        const turn = ((((Math.atan2(dy, dx) * hand + spin) / TAU) % 1) + 1) % 1
        const edge = grow ** (turn - 1)
        if (d > edge) return
        const whorl = (((Math.log(Math.max(d, 0.02)) / Math.log(grow) - turn) % 1) + 1) % 1
        const round = Math.sqrt(Math.max(0, 1 - (2 * whorl - 1) ** 2))
        const rib = 0.5 + 0.5 * Math.cos(turn * TAU * 20 + whorl * 1.6)
        // The mouth of the shell slopes back into the stone instead of ending in a step.
        const mouth = d > edge / grow ? ramp(1, 0.93, turn) : 1
        s.lay(i, 0.03 - sunk + (round * 0.17 * (0.35 + d) + rib * round * 0.035) * mouth, blend(shade, ink, clamp(round * 1.15 - 0.1) * (0.8 + rib * 0.2)), 0.3)
      })
    } else if (kind === 'fan') {
      const open = 1.15
      s.stamp(x - Math.cos(spin) * r * 0.55, y - Math.sin(spin) * r * 0.55, r * 1.6, (dx, dy, i) => {
        const d = Math.hypot(dx, dy) / (r * 1.5)
        const a = Math.atan2(dy * Math.cos(spin) - dx * Math.sin(spin), dx * Math.cos(spin) + dy * Math.sin(spin))
        const rib = Math.abs(Math.cos(a * 8.2))
        if (Math.abs(a) > open || d > 0.92 + rib * 0.08) return
        const side = Math.sqrt(1 - (a / open) ** 2)
        const ring = 0.5 + 0.5 * Math.sin(d * 34)
        s.lay(i, side * 0.16 * Math.sin(Math.min(1, d * 1.15) * 2.4) + rib * 0.05 * d - sunk, blend(shade, ink, clamp(0.3 + rib * 0.55 + ring * 0.15)), 0.2)
      })
    } else if (kind === 'brain') {
      const wander = Math.floor(rand() * N) * N
      s.stamp(x, y, r * 1.12, (dx, dy, i) => {
        const d = Math.hypot(dx, dy) / (r * (0.82 + soft[i]! * 0.4))
        if (d > 1) return
        const dome = Math.sqrt(1 - d * d)
        const ridge = 1 - Math.abs(Math.sin(soft[(i + wander) % (N * N)]! * 62 + d * 7)) ** 1.6
        s.lay(i, dome * 0.22 * Math.min(1, r * 1.4) + ridge * 0.04 - sunk, blend(shade, ink, clamp(ridge * 0.9 + 0.25) * (0.6 + dome * 0.4)), 0.1)
      })
    } else if (kind === 'pipes') {
      const pipe = 0.08 + rand() * 0.04
      s.stamp(x, y, r, (dx, dy, i) => {
        // Hexagonal rows of tubes, seen from the open end.
        const row = Math.round(dy / (pipe * 1.72))
        const off = (row & 1) * pipe
        const ox = Math.round((dx - off) / (pipe * 2)) * pipe * 2 + off
        const d = Math.hypot(dx - ox, dy - row * pipe * 1.72) / pipe
        const from = Math.hypot(dx, dy) / r
        const lip = 0.18 * (1 - from * from) - sunk
        if (d < 0.5) s.lay(i, lip - 0.02, blend(INK, shade, 0.35 + d), 0)
        else s.lay(i, lip + 0.04 * Math.sin(clamp((d - 0.5) / 0.6) * Math.PI), blend(ink, shade, ramp(0.85, 1.1, d)), 0.1)
      })
    } else {
      s.stamp(x, y, r, (dx, dy, i) => {
        const d = Math.hypot(dx, dy) / r
        s.lay(i, Math.sqrt(Math.max(0, 1 - d * d)) * r * 0.5 - sunk, blend(ink, shade, d ** 3 * 0.8 + (n % 3 === 0 && d < 0.3 ? 0.5 : 0)), 0.15)
      })
    }
  })
  // Sea-lily stems lie across the lot, ringed like stacked coins.
  for (let n = 0; n < 9; n++) {
    let [x, y, a] = [rand() * SLATE_TILES, rand() * SLATE_TILES, rand() * TAU]
    const ink = pick(rand, inks)
    const bend = (rand() - 0.5) * 0.12
    for (let k = 0; k < 38; k++) {
      x += Math.cos(a) * 0.05
      y += Math.sin(a) * 0.05
      a += bend + (rand() - 0.5) * 0.08
      const r = k % 2 ? 0.065 : 0.085
      s.stamp((x + SLATE_TILES) % SLATE_TILES, (y + SLATE_TILES) % SLATE_TILES, r, (dx, dy, i) => {
        const d = Math.hypot(dx, dy) / r
        s.lay(i, 0.12 + Math.sqrt(Math.max(0, 1 - d * d)) * r * 0.7, k % 2 ? blend(ink, INK, 0.4) : ink, 0.2)
      })
    }
  }
  // The mud goes on last and drowns whatever lies low, so every fossil has its own shoreline.
  const silt = rgb('#6e5a5c')
  s.each((_, __, i) => {
    const level = 0.005 + (mud[i]! - 0.5) * 0.42 + (fine[i]! - 0.5) * 0.02
    const over = ramp(-0.02, 0.02, level - s.height[i]!)
    s.height[i] = Math.max(s.height[i]!, level)
    s.paint(i, blend(base, silt, 0.3 + (soft[i]! - 0.5) * 1.1), over * 0.94)
    s.tone(i, 0.88 + fine[i]! * 0.24)
    s.gloss[i]! *= 1 - over
  })
  s.strokes(700, 0.45, 0.1, 0.16, (x, y) => Math.sin(x) + Math.cos(y), 6)
  return s
}

/** Hulls nobody on Earth built, pressed flat: bent plating, ribs, hatches and pipes under centuries of rust. */
function wreckLayer(base: RGB): Slate {
  const s = new Slate()
  const rand = rng(31)
  const soft = noise(3, 3, 4, 21)
  const fine = noise(80, 80, 3, 22)
  const blotch = noise(9, 9, 4, 23)
  const streak = noise(70, 7, 2, 24)
  const inks = [base, blend(base, rgb('#8a5a44'), 0.55), blend(base, rgb('#3e4a55'), 0.6), blend(base, rgb('#97a09a'), 0.35), blend(base, rgb('#4a2b2c'), 0.5), blend(base, rgb('#2f4f52'), 0.55)]
  const rust = rgb('#c8602c')
  const patina = rgb('#5fae98')
  const scab = rgb('#6b2a1c')
  const rows = [0, 1.35, 3.1, 4.3, 6.15, 7.3, 9.2, 10.4, SLATE_TILES]
  const plates = rows.slice(0, -1).flatMap((y, row) => {
    const cuts = [rand() * 1.5]
    while (cuts.at(-1)! < SLATE_TILES + cuts[0]! - 2.4) cuts.push(cuts.at(-1)! + 1.5 + rand() * 1.9)
    return cuts.map((x, k) => {
      const w = (cuts[k + 1] ?? cuts[0]! + SLATE_TILES) - x
      const h = rows[row + 1]! - y
      const kind = rand()
      return { x, y, w, h, row, lift: 0.03 + rand() * 0.17, tilt: (rand() - 0.5) * 0.11, ink: pick(rand, inks), kind: kind < 0.2 ? 'grate' : kind < 0.38 && h > 1.3 ? 'hatch' : kind < 0.55 ? 'ribs' : 'plain' }
    })
  })
  s.each((x, y, i) => {
    // The plating bows, so no seam is quite straight.
    const by = (y + Math.sin((x / SLATE_TILES) * TAU) * 0.34 + (soft[i]! - 0.5) * 0.5 + SLATE_TILES) % SLATE_TILES
    const bx = (x + Math.sin((y / SLATE_TILES) * TAU * 2) * 0.16 + SLATE_TILES) % SLATE_TILES
    let plate = plates[0]!
    for (const p of plates) if (by >= p.y && by < p.y + p.h && (bx - p.x + SLATE_TILES) % SLATE_TILES < p.w) { plate = p; break }
    const u = (bx - plate.x + SLATE_TILES) % SLATE_TILES
    const v = by - plate.y
    const edge = Math.min(u, plate.w - u, v, plate.h - v)
    let h = plate.lift + plate.tilt * (u / plate.w - 0.5) + ramp(0, 0.05, edge) * 0.05 + 0.02 * Math.sin(u * 2.1) * Math.sin(v * 2.6)
    let ink = plate.ink
    let gloss = 0.4
    if (edge < 0.022) { h -= 0.08; ink = INK; gloss = 0 }
    if (plate.kind === 'grate' && edge > 0.22) {
      const slot = Math.abs(((v * 5.2) % 1) - 0.5) * 2
      const open = ramp(0.45, 0.62, slot)
      h -= open * 0.12
      ink = blend(ink, INK, open * 0.85)
    }
    if (plate.kind === 'ribs') {
      const rib = Math.abs((((u + v * 0.25) * 1.9) % 1) - 0.5) * 2
      h += ramp(0.5, 0.92, rib) * 0.13
      ink = blend(ink, blend(ink, BONE, 0.3), ramp(0.6, 1, rib))
    }
    if (plate.kind === 'hatch') {
      const d = Math.hypot(u - plate.w / 2, v - plate.h / 2) / (Math.min(plate.w, plate.h) * 0.37)
      if (d < 1.15) {
        h += ramp(1.12, 1, d) * 0.1 - ramp(0.8, 0.72, d) * 0.13
        const a = Math.atan2(v - plate.h / 2, u - plate.w / 2)
        const spoke = ramp(0.86, 0.97, Math.abs(Math.cos(a * 2.5))) * ramp(0.8, 0.7, d)
        h += spoke * 0.09
        ink = blend(ink, INK, ramp(0.8, 0.72, d) * 0.62 * (1 - spoke))
        if (d < 0.2) h += 0.06
      }
    }
    // A rivet every third of a tile along each seam.
    if (plate.kind !== 'grate' && edge > 0.05 && edge < 0.2) {
      const along = Math.min(u, plate.w - u) < Math.min(v, plate.h - v) ? v : u
      const d = Math.hypot(((along * 3 + 0.5) % 1) / 3 - 1 / 6, edge - 0.12) / 0.042
      if (d < 1) { h += Math.sqrt(1 - d * d) * 0.05; ink = blend(ink, BONE, 0.22) }
      else if (d < 1.5) ink = blend(ink, INK, 0.4)
    }
    const old = ramp(0.5, 0.64, blotch[i]! * 0.75 + streak[i]! * 0.25 + (fine[i]! - 0.5) * 0.16)
    const run = ramp(0.6, 0.8, streak[i]!) * ramp(0.7, 0, v / plate.h) * 0.5
    const green = ramp(0.62, 0.72, soft[(i * 7 + Math.round(N * 0.03) * N) % (N * N)]! * 0.45 + blotch[(i + Math.round(N * 0.39) * N) % (N * N)]! * 0.62)
    s.height[i] = h - old * 0.035 + (fine[i]! - 0.5) * (0.018 + old * 0.05)
    s.paint(i, ink)
    s.paint(i, blend(rust, scab, fine[i]! * 0.9), old * 0.72 + run * 0.6)
    s.paint(i, patina, green * 0.5)
    s.tone(i, 0.82 + fine[i]! * 0.34)
    s.gloss[i] = gloss * (1 - old * 0.85)
  })
  // Pipes cross the plating, flanged every so often.
  for (const [y0, r, ink] of [[2.3, 0.13, inks[3]!], [8.2, 0.17, inks[1]!], [8.62, 0.1, inks[2]!]] as const) {
    s.each((x, y, i) => {
      const v = y - y0 - Math.sin((x / SLATE_TILES) * TAU * 2 + y0) * 0.28
      const flange = Math.abs(((x + y0) % 1.7) - 0.85) < 0.07
      const d = Math.abs(v) / (flange ? r * 1.4 : r)
      if (d >= 1) return
      const wear = ramp(0.45, 0.62, blotch[i]!)
      s.lay(i, 0.22 + Math.sqrt(1 - d * d) * r, blend(blend(ink, rust, wear * 0.7), INK, d ** 3 * 0.6), 0.6 * (1 - wear))
    })
  }
  s.strokes(450, 0.55, 0.1, 0.16, () => 1.3, 7)
  return s
}

/** Wet blue salt: sheaves of six-sided crystals growing out of a white crust. */
function brineworks(base: RGB): Slate {
  const s = new Slate()
  const rand = rng(44)
  const soft = noise(5, 5, 4, 31)
  const fine = noise(128, 128, 2, 32)
  const crust = blend(base, rgb('#d5f0ee'), 0.55)
  const deep = blend(base, rgb('#0c2350'), 0.62)
  s.height.fill(-1)
  const clear = blend(base, rgb('#2a7f9c'), 0.4)
  // Behind the sheaves the salt is one mass of broad, tilted cleavage planes.
  for (const { x, y } of pack(rand, [[900, 0.95]], 0.45)) {
    const [tx, ty] = [(rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5]
    const lift = rand() * 0.05 - 0.02
    const ink = blend(blend(deep, clear, rand() * 0.85), crust, rand() ** 3 * 0.3)
    s.stamp(x, y, 1.25, (dx, dy, i) => {
      // Six-sided cones stand in for growth fronts: whichever is nearest wins, in straight edges.
      const away = Math.max(Math.abs(dx), Math.abs(dx * 0.5 + dy * 0.87), Math.abs(dx * 0.5 - dy * 0.87))
      const h = lift - away * 0.55
      if (h <= s.height[i]!) return
      s.height[i] = h
      s.color.set(ink, i * 3)
      s.gloss[i] = 0.7
      s.glow[i] = dx * tx + dy * ty
    })
  }
  // The planes were only used to pick owners; what is left standing is each owner's own tilt.
  s.each((_, __, i) => {
    const pale = ramp(0.55, 0.72, soft[i]!)
    s.height[i] = s.glow[i]! * 0.55 + pale * 0.05 + fine[i]! * 0.05 * pale - 0.08
    s.glow[i] = 0
    s.paint(i, crust, pale * 0.55)
    s.tone(i, 0.85 + fine[i]! * 0.25)
    s.gloss[i]! *= 1 - pale * 0.6
  })
  const inks = [base, blend(base, rgb('#24569a'), 0.4), blend(base, rgb('#5fa8b4'), 0.4), blend(base, rgb('#8fb4bc'), 0.3), blend(base, rgb('#2b7f9a'), 0.5), blend(base, rgb('#4b4f9a'), 0.35)]
  const prism = (x: number, y: number, a: number, long: number, wide: number, lift: number, ink: RGB) => {
    const c = Math.cos(a)
    const sn = Math.sin(a)
    const skew = (rand() - 0.5) * 0.5
    const light = blend(ink, rgb('#b8dce0'), 0.22)
    const dark = blend(ink, rgb('#0a1c4a'), 0.5)
    s.stamp((x + (c * long) / 2 + SLATE_TILES) % SLATE_TILES, (y + (sn * long) / 2 + SLATE_TILES) % SLATE_TILES, long * 0.62 + wide, (dx, dy, i) => {
      const u = dx * c + dy * sn + long / 2
      const v = (dy * c - dx * sn) / wide
      // The tip is cut by two planes that meet off centre.
      const tip = long - wide * 1.5 * Math.abs(v - skew)
      const side = Math.abs(v)
      if (u < -0.06 || u > tip || side > 1) return
      const face = v < -0.42 ? 0 : v > 0.36 ? 2 : 1
      const slope = face === 0 ? (v + 1) * 0.72 : face === 2 ? (1 - v) * 0.66 : 0.42
      const cap = clamp((tip - u) / (wide * 1.1))
      const h = lift + wide * slope * (0.25 + 0.75 * cap) * 1.25 + u * 0.05
      const seam = Math.min(Math.abs(v + 0.42), Math.abs(v - 0.36), Math.abs(1 - side), (tip - u) * 1.2 / wide)
      const body = blend(face === 0 ? light : face === 2 ? dark : ink, light, ramp(0, 1.3, u / long) * 0.35)
      s.lay(i, h, blend(body, rgb('#a8d4d8'), ramp(0.1, 0, seam) * 0.35), 0.45)
    })
  }
  // A sheaf here and there, dull as old glass: whatever really shines down here is worth money.
  const roots = pack(rand, [[7, 1.5], [22, 0.95], [40, 0.5]], 1.05)
  for (const { x, y, r } of roots) {
    const lean = rand() * TAU
    const count = 5 + Math.floor(rand() * 5)
    for (let n = 0; n < count; n++) {
      const a = lean + (n / count - 0.5) * 2.7 + (rand() - 0.5) * 0.3
      const long = r * (0.65 + rand() * 0.6)
      prism(x, y, a, long, 0.07 + long * (0.09 + rand() * 0.08), 0.06 + rand() * 0.1, pick(rand, inks))
    }
  }
  s.strokes(500, 0.3, 0.08, 0.1, (x, y) => x + y * 2, 8)
  return s
}

/** The Throat: slick muscle in long folds, with rows of pores that shine. */
function theThroat(base: RGB): Slate {
  const s = new Slate()
  const rand = rng(57)
  const flow = noise(3, 2, 2, 41)
  const soft = noise(8, 8, 3, 42)
  const fine = noise(100, 100, 2, 43)
  const flesh = blend(base, rgb('#8c2f5e'), 0.5)
  const inks = [base, flesh, blend(base, rgb('#5b3f9a'), 0.5), blend(base, rgb('#b04a72'), 0.45), blend(base, rgb('#20183a'), 0.5), blend(base, rgb('#7d63b8'), 0.4)]
  s.each((_, __, i) => {
    s.height[i] = soft[i]! * 0.08 - 0.12
    // Deep flesh between the folds, never black: only a hole is.
    s.paint(i, blend(rgb('#63294e'), flesh, soft[i]! * 0.6))
    s.gloss[i] = 0.4
  })
  const aim = (x: number, y: number) => {
    const i = (Math.floor(((y + SLATE_TILES) % SLATE_TILES) * PER_TILE) & MASK) * N + (Math.floor(((x + SLATE_TILES) % SLATE_TILES) * PER_TILE) & MASK)
    return 0.35 + (flow[i]! - 0.5) * 5.2
  }
  const starts = pack(rand, [[900, 0.5]], 0.62)
  starts.forEach(({ x, y }, n) => {
    const ink = pick(rand, inks)
    const crest = blend(ink, rgb('#ff9fb4'), 0.34)
    const under = blend(ink, rgb('#1c0c30'), 0.6)
    // The first folds lie deepest and widest; thin cords come last, on top.
    const early = 1 - n / starts.length
    const thick = 0.13 + early * 0.3 + rand() * 0.08
    const length = 34 + Math.floor(rand() * 40)
    const lift = (1 - early) * 0.22
    const pores = n % 7 === 0
    let [px, py] = [x, y]
    for (let k = 0; k < length; k++) {
      const a = aim(px, py)
      const c = Math.cos(a)
      const sn = Math.sin(a)
      px += c * 0.085
      py += sn * 0.085
      const taper = Math.sin(((k + 1) / (length + 1)) * Math.PI) ** 0.6
      const r = thick * taper
      const band = 0.5 + 0.5 * Math.sin(k * 0.9)
      s.stamp((px + SLATE_TILES * 2) % SLATE_TILES, (py + SLATE_TILES * 2) % SLATE_TILES, r, (dx, dy, i) => {
        // Only a slice across the fold: the next step lays the next slice.
        if (k > 1 && k < length - 2 && Math.abs(dx * c + dy * sn) > 0.075) return
        const v = (dy * c - dx * sn) / r
        const round = Math.sqrt(Math.max(0, 1 - v * v)) * ramp(1, 0.8, Math.hypot(dx, dy) / r)
        s.lay(i, lift + round * (0.08 + r * 0.55), blend(under, blend(ink, crest, ramp(0.1, -0.8, v) * 0.9), clamp(round * 1.3 - 0.15) * (0.92 + band * 0.08)), 0.85)
      })
      if (pores && k % 7 === 3 && taper > 0.6) {
        const pore = 0.05 + r * 0.2
        const lamp = rgb(n % 2 ? '#5df0e0' : '#ff7ad0')
        const top = lift + 0.08 + r * 0.55
        s.stamp((px + SLATE_TILES * 2) % SLATE_TILES, (py + SLATE_TILES * 2) % SLATE_TILES, pore, (dx, dy, i) => {
          const d = Math.hypot(dx, dy) / pore
          const lip = Math.sin(clamp((d - 0.45) / 0.55) * Math.PI)
          s.height[i] = Math.max(s.height[i]!, top - 0.05 * ramp(0.62, 0.4, d) + lip * 0.035)
          s.paint(i, d < 0.55 ? lamp : crest, d < 0.55 ? ramp(0.55, 0.3, d) : lip * 0.7)
          s.glow[i] = Math.max(s.glow[i]!, ramp(0.6, 0.15, d))
        })
      }
    }
  })
  s.each((_, __, i) => s.tone(i, 0.84 + fine[i]! * 0.3))
  s.strokes(500, 0.5, 0.08, 0.14, aim, 9)
  return s
}

const CARVERS = [rustFlats, reefbone, wreckLayer, brineworks, theThroat]

/**
 * Carves the repeating rock of stratum `index` around its `color`, `size` pixels wide, a power of two. Both maps are RGBA bytes, row 0 on top:
 * `paint` is colour with height in alpha, `relief` is the surface normal (x right, y down), wetness and inner glow.
 */
export function carve(index: number, color: string, size: number) {
  N = size
  MASK = N - 1
  PER_TILE = N / SLATE_TILES
  const s = CARVERS[index % CARVERS.length]!(rgb(color))
  const paint = new Uint8Array(N * N * 4)
  const relief = new Uint8Array(N * N * 4)
  const wide = blur(s.height, Math.round(PER_TILE * 0.16))
  const near = blur(s.height, Math.max(1, Math.round(PER_TILE * 0.035)))
  // In the deep places wet things end in steps, which would glitter in every pixel: there the slopes are read a little softer.
  const form = index < 3 ? s.height : blur(s.height, 1)
  const floor = index === 4 ? 0.68 : 0.42
  let low = Infinity
  let high = -Infinity
  for (const h of s.height) { low = Math.min(low, h); high = Math.max(high, h) }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x
      const h = s.height[i]!
      // Hollows are painted darker and crests lighter, so the forms hold even in flat light.
      const cavity = clamp(1 + (h - wide[i]!) * 3.2 + (h - near[i]!) * 5, floor, 1.3)
      let dx = (form[y * N + ((x + 1) & MASK)]! - form[y * N + ((x - 1) & MASK)]!) * PER_TILE * 0.5
      let dy = (form[((y + 1) & MASK) * N + x]! - form[((y - 1) & MASK) * N + x]!) * PER_TILE * 0.5
      const steep = Math.min(1, 1.8 / Math.hypot(dx, dy, 0.001))
      dx *= steep
      dy *= steep
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1)
      for (let c = 0; c < 3; c++) paint[i * 4 + c] = clamp(s.color[i * 3 + c]! * cavity) * 255
      paint[i * 4 + 3] = ((h - low) / (high - low)) * 255
      relief[i * 4] = (-dx * inv * 0.5 + 0.5) * 255
      relief[i * 4 + 1] = (-dy * inv * 0.5 + 0.5) * 255
      relief[i * 4 + 2] = clamp(s.gloss[i]!) * 255
      relief[i * 4 + 3] = clamp(s.glow[i]!) * 255
    }
  }
  return { paint, relief }
}

/** Side of a cavern map in pixels; it repeats over the same number of tiles as a slate. */
export const HOLLOW_PX = 512

/** One pillar of the scenery behind the tunnels: how far (x, y) lies inside it, in tiles; `n` tells pillars apart. */
type Pillar = (x: number, y: number, n: number, wide: number) => number
const wave = (y: number, k: number, n: number) => Math.sin((y / SLATE_TILES) * TAU * k + n * 2.3)
const PILLARS: readonly Pillar[] = [
  // Wind-cut stacks: ledges one above the other.
  (x, y, n, wide) => {
    const bed = (y / SLATE_TILES) * 14
    const ledge = (k: number) => Math.sin((((k % 14) + 14) % 14) * 91.7 + n * 13.1)
    const low = Math.floor(bed)
    const jut = ledge(low) + (ledge(low + 1) - ledge(low)) * ramp(0.45, 1, bed - low)
    return wide * (0.75 + jut * 0.4) + wave(y, 9, n) * 0.04 - Math.abs(x + wave(y, 1, n) * 0.16)
  },
  // Coral trunks: bulbs on a stem.
  (x, y, n, wide) => {
    const bulb = Math.abs(wave(y, 4, n)) ** 0.5
    const knob = Math.max(0, wave(y, 9, n * 1.7)) * 0.2
    return wide * (0.35 + bulb * 0.55) + knob - Math.abs(x + wave(y, 2, n) * 0.3)
  },
  // Ship's frames: bowed ribs with cross-ties.
  (x, y, n, wide) => {
    const off = x + wave(y, 1, n) * 0.9
    const rib = wide * 0.34 - Math.abs(off)
    const second = wide * 0.16 - Math.abs(off - wide * 0.9)
    const tie = Math.abs(((((y / SLATE_TILES) * 8 + n * 0.37) % 1) + 1) % 1 - 0.5) < 0.055 ? wide * 0.45 - Math.abs(off - wide * 0.45) : -1
    return Math.max(rib, second, tie)
  },
  // Salt blades: tall spindles crossing at an angle.
  (x, y, n, wide) => {
    const saw = (k: number, s: number) => Math.abs((((y / SLATE_TILES) * k + s) % 1 + 1) % 1 - 0.5) * 2
    return Math.max(wide * 0.95 * saw(2, n * 0.31) - Math.abs(x - (saw(1, n * 0.2) - 0.5) * 2.2), wide * 0.6 * saw(3, n * 0.77) - Math.abs(x + (saw(1, n * 0.43) - 0.5) * 2.8))
  },
  // Sinews: pairs of strands that swell, part and meet again.
  (x, y, n, wide) => {
    const part = wave(y, 2, n) * 0.55
    const thick = wide * (0.28 + 0.16 * wave(y, 3, n * 1.3))
    return Math.max(thick - Math.abs(x - part + wave(y, 1, n) * 0.5), thick * 0.8 - Math.abs(x + part + wave(y, 1, n) * 0.5))
  },
]

/** The caves behind the caves, as silhouettes: r is the near row (its edge up to a half, above that how far in), g the far row, b a scatter of far-off lights. */
export function hollow(index: number) {
  const M = HOLLOW_PX
  const map = new Uint8Array(M * M * 4)
  const rand = rng(90 + index)
  const pillar = PILLARS[index % PILLARS.length]!
  const row = (count: number, wide: number) => Array.from({ length: count }, (_, n) => ({ x: ((n + rand() * 0.6) / count) * SLATE_TILES, wide: wide * (0.6 + rand() * 0.8), n: rand() * 40 }))
  const rows = [row(3, 0.95), row(7, 0.5)]
  for (let y = 0; y < M; y++) {
    for (let x = 0; x < M; x++) {
      const px = (x / M) * SLATE_TILES
      const py = (y / M) * SLATE_TILES
      rows.forEach((pillars, layer) => {
        let inside = -9
        for (const p of pillars) {
          const dx = ((((px - p.x) % SLATE_TILES) + SLATE_TILES * 1.5) % SLATE_TILES) - SLATE_TILES / 2
          inside = Math.max(inside, pillar(dx, py, p.n, p.wide))
        }
        map[(y * M + x) * 4 + layer] = (layer ? ramp(-0.06, 0.06, inside) : (ramp(-0.03, 0.03, inside) + ramp(0.03, 0.4, inside)) / 2) * 255
      })
    }
  }
  for (let n = 0; n < 60; n++) {
    const [cx, cy, r] = [rand() * M, rand() * M, 2 + rand() ** 3 * 5]
    for (let dy = -8; dy <= 8; dy++) {
      for (let dx = -8; dx <= 8; dx++) {
        const i = ((Math.floor(cy) + dy + M) % M) * M + ((Math.floor(cx) + dx + M) % M)
        map[i * 4 + 2] = Math.max(map[i * 4 + 2]!, ramp(r, 0, Math.hypot(dx, dy)) * 255)
      }
    }
  }
  return map
}
