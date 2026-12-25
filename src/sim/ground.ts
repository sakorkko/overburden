import { BOTTOM, DOCK_X, LIDS, ORES, PLACES, WORLD_H, WORLD_W, placeIndexAt, type OreId } from './content.ts'
import type { Chamber } from './lease.ts'
import { T, at, drillable, inside, solid } from './world.ts'

/**
 * Marks for the view to draw over the open tiles they cover; the simulation never reads them.
 * `shell`: a curled chamber in the reef, its heart in the middle.
 * `ship`: the outline of a whole hull. `rib`: one of its frames, `h` tall. `deck`: a plated floor in it, the gaps left out.
 * `pipe`: one straight run of a one-wide pipe. `pump`: the machine standing on the floor of a pump hall.
 * `gullet`: the outline of a long soft throat.
 */
export interface Ruin { kind: 'shell' | 'ship' | 'rib' | 'deck' | 'pipe' | 'pump' | 'gullet'; x: number; y: number; w: number; h: number }

export interface Spot { x: number; y: number }

/** How each ore lies: its shape, tiles in a vein, and veins per row in the middle of its band. */
const VEINS: Record<OreId, { shape: 'seam' | 'streak' | 'pocket' | 'bolt'; size: readonly [number, number]; rows: number }> = {
  tinshell: { shape: 'seam', size: [5, 9], rows: 0.55 },
  verdigris: { shape: 'streak', size: [5, 8], rows: 0.42 },
  amberwrack: { shape: 'pocket', size: [4, 8], rows: 0.6 },
  pearlstone: { shape: 'pocket', size: [3, 5], rows: 0.85 },
  stormglass: { shape: 'bolt', size: [5, 8], rows: 0.62 },
  abyssite: { shape: 'pocket', size: [4, 7], rows: 0.7 },
  heartsalt: { shape: 'pocket', size: [2, 3], rows: 0.95 },
}

/** Per place: the share of veins with loose dust on top, brine or gas beside them, or slab over them; and lone slabs. */
const GUARDS = {
  dust: [0.45, 0.25, 0.2, 0.15, 0.15],
  brine: [0, 0.35, 0.2, 0.4, 0.3],
  gas: [0, 0, 0.22, 0.15, 0.25],
  slab: [0.06, 0.2, 0.3, 0.25, 0.2],
  boulders: [2, 6, 12, 7, 5],
} as const
const LOOSE_GROUND = 3
/** Small caves with no story, per place. */
const HOLES = [3, 5, 3, 4, 5] as const

/**
 * Fills the rock around the finished chambers: caves and ruins first, then ore, then what guards it.
 * `nooks` are the good hiding places of each place, for the finds to go into; `roomOf` gets the number of every cave.
 */
export function shapeGround(tiles: Uint8Array, roomOf: Uint8Array, chambers: readonly Chamber[], rand: () => number, looseGround: boolean) {
  const ruins: Ruin[] = []
  const nooks: Spot[][] = PLACES.map(() => [])
  const pick = (n: number) => Math.floor(rand() * n)
  const between = (from: number, to: number) => from + pick(to - from + 1)

  // Chambers keep two tiles of plain rock around them, every lid a clear road along it, every hatch a clear landing.
  const kept = new Uint8Array(tiles.length)
  const keep = (left: number, right: number, top: number, bottom: number) => {
    for (let y = Math.max(0, top); y < bottom; y++) kept.fill(1, at(Math.max(0, left), y), at(Math.min(WORLD_W, right), y))
  }
  keep(0, WORLD_W, 0, 1)
  keep(DOCK_X - 3, DOCK_X + 3, 0, 4)
  for (const c of chambers) {
    keep(c.left - 2, c.right + 2, c.top - 2, c.floor)
    keep(c.hatch - 1, c.hatch + 4, c.floor, c.floor + 5)
    keep(0, WORLD_W, c.floor - 2, c.floor + 1)
  }
  const free = (x: number, y: number) => inside(x, y) && y < BOTTOM && !kept[at(x, y)]
  const put = (x: number, y: number, tile: number) => { if (free(x, y)) tiles[at(x, y)] = tile }
  const isRock = (x: number, y: number) => free(x, y) && tiles[at(x, y)] === T.ROCK

  const rooms: Omit<Ruin, 'kind'>[] = []
  /** A free rectangle between two rows, or nothing when the place is full. */
  const room = (w: number, h: number, from: number, to: number) => {
    for (let tries = 0; tries < 60; tries++) {
      const r = { x: 1 + pick(WORLD_W - w - 1), y: from + pick(Math.max(1, to - h - from)), w, h }
      if (rooms.some(o => r.x < o.x + o.w + 2 && o.x < r.x + r.w + 2 && r.y < o.y + o.h + 2 && o.y < r.y + r.h + 2)) continue
      if (![0, 1, 2, 3, 4].every(i => [0, 1, 2, 3, 4].every(j => free(r.x + Math.round((w - 1) * i / 4), r.y + Math.round((h - 1) * j / 4))))) continue
      rooms.push(r)
      return r
    }
  }

  // Rust Flats: wide low hollows with a flat floor.
  for (let n = 0; n < 7; n++) {
    const r = room(between(8, 15), between(2, 3), 5, LIDS[0]! - 3)
    if (!r) continue
    for (let x = 0; x < r.w; x++) {
      const edge = Math.min(x, r.w - 1 - x)
      for (let y = edge > 3 ? 0 : edge > 0 ? r.h - 2 : r.h - 1; y < r.h; y++) put(r.x + x, r.y + y, T.EMPTY)
    }
  }

  // Reefbone: shells the size of a room, one turn of corridor winding in to the heart.
  for (let n = 0; n < 6; n++) {
    const turns = n < 3 ? 2 : 1.5
    const size = turns * 2
    const r = room(size * 2 + 1, size * 2 + 1, PLACES[1].from + 3, LIDS[1]! - 3)
    if (!r) continue
    const hand = rand() < 0.5 ? 1 : -1
    const start = rand() * Math.PI * 2
    const heart = { x: r.x + size, y: r.y + size }
    let last = heart
    for (let a = 0; a <= turns * Math.PI * 2; a += 0.05) {
      const far = (a / Math.PI / 2) * 2
      const next = { x: Math.round(heart.x + Math.cos(start + a * hand) * far), y: Math.round(heart.y + Math.sin(start + a * hand) * far) }
      // A corridor has no diagonal steps.
      put(last.x, next.y, T.EMPTY)
      put(next.x, next.y, T.EMPTY)
      last = next
    }
    ruins.push({ kind: 'shell', ...r })
    nooks[1]!.push(heart)
  }

  // Wreck Layer: whole ships, bow down. Plated all round; the way in is through the hatches on deck.
  // One to a stretch of rows, because two abreast could wall off the plot.
  for (let n = 0; n < 3; n++) {
    const long = between(16, 22)
    const slope = 0.12 + rand() * 0.14
    const r = room(long, 7 + Math.round(long * slope), PLACES[2].from + 3 + n * 14, PLACES[2].from + 17 + n * 14)
    if (r) ship(r, slope)
  }
  function ship(r: Omit<Ruin, 'kind'>, slope: number) {
    const bow = rand() < 0.5 ? 1 : -1
    const col = (u: number) => bow > 0 ? r.x + u : r.x + r.w - 1 - u
    const hatches = [between(2, 4), between(9, r.w - 7)]
    const ladder = between(5, 8)
    const deck = (u: number) => r.y + Math.round(u * slope)
    const keel = (u: number) => deck(u) + 6 - Math.max(0, u - (r.w - 4)) - (u === 0 ? 1 : 0)
    ruins.push({ kind: 'ship', ...r })
    for (let u = 0; u < r.w; u++) {
      const x = col(u)
      const top = deck(u)
      for (let y = top; y <= keel(u); y++) put(x, y, y === top || y === keel(u) || u === 0 || u === r.w - 1 ? T.SLAB : T.EMPTY)
      if (hatches.some(h => u === h || u === h + 1)) put(x, top, T.EMPTY)
      const inner = top + 3
      if (inner < keel(u) && u !== ladder && u !== ladder + 1 && u > 0 && u < r.w - 1) {
        put(x, inner, T.SLAB)
        ruins.push({ kind: 'deck', x, y: inner, w: 1, h: 1 })
      }
      if (u % 3 === 1 && u < r.w - 2) ruins.push({ kind: 'rib', x, y: top + 1, w: 1, h: keel(u) - top - 1 })
    }
    // The hold still has some of its cargo, forward of the ladder.
    const cargo = dearest(r.y)
    const from = ladder + 4
    for (let u = from; u < Math.min(from + between(3, 5), r.w - 4); u++) put(col(u), keel(u) - 1, cargo)
    // Aft, where the keel is level: a find on a step would block its own way in.
    const aft = keel(1) === keel(2) ? 1 : 2
    nooks[2]!.push({ x: col(aft), y: keel(aft) - 1 })
  }

  // Brineworks: pump halls joined by pipes that only turn at right angles.
  const halls: Omit<Ruin, 'kind'>[] = []
  for (let n = 0; n < 4; n++) {
    const r = room(between(7, 10), 4, PLACES[3].from + 4, LIDS[3]! - 4)
    if (!r) continue
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) put(x, y, T.EMPTY)
    ruins.push({ kind: 'pump', x: r.x + Math.floor(r.w / 2) - 1, y: r.y + 2, w: 2, h: 2 })
    nooks[3]!.push({ x: r.x + 1, y: r.y + r.h })
    halls.push(r)
  }
  const pipe = (x0: number, y0: number, x1: number, y1: number) => {
    const run = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0) + 1, h: Math.abs(y1 - y0) + 1 }
    for (let y = run.y; y < run.y + run.h; y++) for (let x = run.x; x < run.x + run.w; x++) put(x, y, T.EMPTY)
    ruins.push({ kind: 'pipe', ...run })
    // The joints have leaked for a very long time.
    if (rand() < 0.6 && isRock(x1, y1 + 1)) put(x1, y1 + 1, T.BRINE)
  }
  halls.sort((a, b) => a.y - b.y).forEach((from, i) => {
    const to = halls[i + 1]
    const [x, y] = [from.x + from.w - 1, from.y + 1]
    const turn = from.x + from.w / 2 < WORLD_W / 2 ? Math.min(WORLD_W - 3, from.x + from.w + between(3, 7)) : Math.max(2, from.x - between(3, 7))
    const end = to ? to.y + 1 : Math.min(LIDS[3]! - 5, from.y + between(6, 10))
    const out = to ? to.x + Math.floor(to.w / 2) : turn + (turn < WORLD_W / 2 ? 1 : -1) * between(5, 9)
    pipe(turn < from.x ? from.x : x, y, turn, y)
    pipe(turn, y, turn, end)
    pipe(turn, end, out, end)
  })

  // The Throat: long gullets that wind downwards.
  for (let n = 0; n < 4; n++) {
    const r = room(9, between(16, 24), PLACES[4].from + 4, LIDS[4]! - 3)
    if (!r) continue
    const phase = rand() * Math.PI * 2
    const bend = 0.22 + rand() * 0.12
    let end = 0
    for (let y = 0; y < r.h; y++) {
      const x = r.x + Math.round(3 + 3 * Math.sin(phase + y * bend))
      const wide = 2 + (rand() < 0.35 ? 1 : 0)
      for (let i = 0; i < wide; i++) put(x + i, r.y + y, T.EMPTY)
      end = x
    }
    ruins.push({ kind: 'gullet', ...r })
    nooks[4]!.push({ x: end, y: r.y + r.h })
  }

  HOLES.forEach((n, place) => {
    for (let i = 0; i < n; i++) {
      const r = room(5, 4, PLACES[place]!.from + 3, LIDS[place]! - 3)
      if (r) for (const c of pocket(r.x + 2, r.y + 1, between(5, 10))) put(c.x, c.y, T.EMPTY)
    }
  })

  // What the caves and ruins look like is known now; the numbers go on from the chambers'.
  let id = Math.max(...roomOf)
  for (const r of rooms) {
    id++
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (tiles[at(x, y)] === T.EMPTY) roomOf[at(x, y)] = id
  }

  /** The dearest ore that is at home at this depth. */
  function dearest(y: number) {
    return T.ORE + ORES.findLastIndex(o => y >= o.from + 4 && y < o.to)
  }

  /** Grows from its own tiles, so it is always in one piece. */
  function pocket(x: number, y: number, size: number): Spot[] {
    const cells = [{ x, y }]
    for (let tries = 0; cells.length < size && tries < size * 6; tries++) {
      const from = cells[pick(cells.length)]!
      const next = rand() < 0.5 ? { x: from.x + (rand() < 0.5 ? 1 : -1), y: from.y } : { x: from.x, y: from.y + (rand() < 0.5 ? 1 : -1) }
      if (!cells.some(c => c.x === next.x && c.y === next.y)) cells.push(next)
    }
    return cells
  }
  /** A line that leans: `flat` is how often it goes sideways instead of down. */
  function line(x: number, y: number, size: number, flat: number): Spot[] {
    const cells = [{ x, y }]
    const lean = rand() < 0.5 ? 1 : -1
    while (cells.length < size) {
      if (rand() < flat) x += lean
      else y++
      cells.push({ x, y })
    }
    return cells
  }
  const SHAPES = {
    seam: (x: number, y: number, size: number) => line(x, y, size, 0.85),
    streak: (x: number, y: number, size: number) => line(x, y, size, 0.5),
    bolt: (x: number, y: number, size: number) => line(x, y, size, 0.25),
    pocket,
  }

  const veins: { place: number; cells: Spot[] }[] = []
  ORES.forEach((ore, i) => {
    const { shape, size, rows } = VEINS[ore.id]
    const starts: Spot[] = []
    // Counted out along the band and kept apart, so no plot is much richer than another.
    let due = rand()
    for (let y = ore.from; y < ore.to; y++) {
      const middle = 1 - Math.abs((y - ore.from) / (ore.to - ore.from) - 0.45) * 1.4
      for (due += rows * Math.max(0.15, middle); due >= 1; due--) {
        // Measured around the edge of the plot, or the walls would collect them.
        const across = (from: number, to: number) => Math.min(Math.abs(from - to), WORLD_W - Math.abs(from - to))
        const gap = (x: number) => Math.min(99, ...starts.filter(s => y - s.y < 5).map(s => across(s.x, x) + y - s.y))
        const [x] = Array.from({ length: 4 }, () => pick(WORLD_W)).sort((a, b) => gap(b) - gap(a))
        starts.push({ x: x!, y })
        const place = placeIndexAt(y)
        const cells = SHAPES[shape](x!, y, between(...size)).filter(c => isRock(c.x, c.y) && placeIndexAt(c.y) === place)
        for (const c of cells) put(c.x, c.y, T.ORE + i)
        if (cells.length) veins.push({ place, cells })
      }
    }
  })
  // The heart of a shell is worth the winding way in, also where no find is laid over it.
  for (const heart of nooks[1]!) put(heart.x, heart.y, dearest(heart.y))

  const loose = looseGround ? LOOSE_GROUND : 1
  for (const { place, cells } of veins) {
    const top = cells.reduce((a, b) => b.y < a.y ? b : a)
    const some = cells[pick(cells.length)]!
    const lay = (x: number, y: number, tile: number) => { if (isRock(x, y)) put(x, y, tile) }
    if (rand() < GUARDS.slab[place]!) {
      const [left, right] = [Math.min(...cells.map(c => c.x)), Math.max(...cells.map(c => c.x))]
      for (let x = left - pick(2); x <= Math.min(right + pick(2), left + 4); x++) lay(x, top.y - 1, T.SLAB)
    }
    for (let n = 0; n < loose; n++) {
      if (top.y < 5 || rand() >= GUARDS.dust[place]!) continue
      const c = n ? cells[pick(cells.length)]! : top
      for (let up = 1; up <= between(1, 2); up++) lay(c.x, c.y - up, T.DUST)
    }
    if (rand() < GUARDS.brine[place]!) for (const c of pocket(some.x + (rand() < 0.5 ? 1 : -1), some.y + pick(2), between(1, 3))) lay(c.x, c.y, T.BRINE)
    if (rand() < GUARDS.gas[place]!) lay(some.x + (rand() < 0.5 ? 1 : -1), some.y, T.GAS)
  }
  GUARDS.boulders.forEach((n, place) => {
    for (let i = 0; i < n; i++) {
      const [x, y] = [pick(WORLD_W), between(Math.max(16, PLACES[place]!.from + 3), LIDS[place]! - 4)]
      // In the Wreck Layer they are loose plates, elsewhere lumps.
      for (const c of place === 2 ? line(x, y, between(3, 5), 0.6) : pocket(x, y, between(2, 4))) if (isRock(c.x, c.y)) put(c.x, c.y, T.SLAB)
    }
  })
  // Dust with nothing under it would be hanging in the air.
  for (let i = at(0, BOTTOM - 1) - 1; i >= 0; i--) if (tiles[i] === T.DUST && !solid(tiles[i + WORLD_W]!)) tiles[i] = T.ROCK

  return { ruins, nooks }
}

/**
 * Every tile the Bell can get into without a single charge, coming down the hatch above: it digs down anywhere,
 * sideways only with something underfoot, and goes up only through what is already open.
 */
export function wayIn(tiles: Uint8Array, chambers: readonly Chamber[]) {
  const reached = new Uint8Array(WORLD_W * WORLD_H)
  const queue: number[] = []
  const enter = (i: number) => {
    if (reached[i]) return
    reached[i] = 1
    queue.push(i)
  }
  for (let x = 0; x < WORLD_W; x++) if (drillable(tiles[x]!)) enter(x)
  for (const c of chambers) enter(at(c.hatch, c.floor + 1))
  for (const i of queue) {
    const x = i % WORLD_W
    const floored = i + WORLD_W >= tiles.length || solid(tiles[i + WORLD_W]!)
    for (const n of [x > 0 ? i - 1 : i, x < WORLD_W - 1 ? i + 1 : i]) if (tiles[n] === T.EMPTY || (floored && drillable(tiles[n]!))) enter(n)
    if (tiles[i + WORLD_W] === T.EMPTY || drillable(tiles[i + WORLD_W] ?? T.STONE)) enter(i + WORLD_W)
    if (tiles[i - WORLD_W] === T.EMPTY) enter(i - WORLD_W)
  }
  return (x: number, y: number) => reached[at(x, y)] === 1
}
