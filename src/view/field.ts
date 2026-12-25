import { Box2, ClampToEdgeWrapping, DataTexture, LinearFilter, RGBAFormat, Vector2, type Node, type WebGPURenderer } from 'three/webgpu'
import { texture, vec2 } from 'three/tsl'
import { ORES, WORLD_H, WORLD_W } from '../sim/content.ts'
import { T, at, eternal, inside, solid as blocks, type World } from '../sim/world.ts'

/** Texels per tile, tiles of margin round the map, and the farthest distance that is stored. */
const RES = 8
const PAD = 3
export const FAR = 1.25
const TW = WORLD_W + 2 * PAD
const TH = WORLD_H + 2 * PAD
const W = TW * RES
const H = TH * RES
/** Side of what is uploaded in one go, in tiles. */
const PATCH = 16
/** About this many changed tiles are worked out in a frame. Only seeing the whole map at once has more, and that may take a moment. */
const CHANGES = 80
/** What `seen` counts up to: at 1 a tile is fully in view, and by the end the gleam of newly lit rock has dried. */
const DRY = 3

const makeMap = (data: Uint8Array<ArrayBuffer>, w: number, h: number) => {
  const map = new DataTexture(data, w, h, RGBAFormat)
  map.minFilter = map.magFilter = LinearFilter
  map.wrapS = map.wrapT = ClampToEdgeWrapping
  map.needsUpdate = true
  return map
}

/**
 * The tile map as smooth shapes. `shape` holds the distance to the nearest edge (rock above 0) and the way
 * out of the rock; `memory` holds what has been seen, how wide open the place is, where edges are straight, and how newly it was seen.
 * Only what the player has seen goes in: unseen tiles count as rock, so no light or edge can give them away.
 * `load` it with the world of a lease before drawing.
 */
export function createField(renderer: WebGPURenderer) {
  let world: World
  const shape = new Uint8Array(W * H * 4)
  const memory = new Uint8Array(TW * TH * 4)
  const seen = new Float32Array(TW * TH)
  const raw = new Float32Array(W * H)
  const soft = new Float32Array(W * H)
  const half = new Float32Array(W * H)
  const solid = new Uint8Array(TW * TH)
  const shapeMap = makeMap(shape, W, H)
  const memoryMap = makeMap(memory, TW, TH)
  const veins = new Uint8Array(TW * TH * 4)
  const veinMap = makeMap(veins, TW, TH)
  const matter = new Uint8Array(TW * TH * 4)
  const matterMap = makeMap(matter, TW, TH)
  /** Marks what lies in the rock, as far as it has been seen. */
  const stain = () => {
    veins.fill(0)
    matter.fill(0)
    for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) {
      if (!world.seen[at(x, y)]) continue
      const tile = world.tiles[at(x, y)]!
      const i = ((y + PAD) * TW + x + PAD) * 4
      const ore = ORES[tile - T.ORE]
      if (ore) veins.set([ore.color >> 16, (ore.color >> 8) & 255, ore.color & 255, 255], i)
      if (tile === T.SLAB) matter[i] = 255
      if (tile === T.BRINE) matter[i + 1] = 255
    }
    veinMap.needsUpdate = matterMap.needsUpdate = true
  }
  const patch = new Uint8Array((PATCH * RES) ** 2 * 4)
  const patchMap = makeMap(patch, PATCH * RES, PATCH * RES)

  const isSolid = (x: number, y: number) => {
    if (y < 0) return 0
    return !inside(x, y) || blocks(world.tiles[at(x, y)]!) || !world.seen[at(x, y)] ? 1 : 0
  }
  const cell = (tx: number, ty: number) => solid[Math.max(0, Math.min(TH - 1, ty)) * TW + Math.max(0, Math.min(TW - 1, tx))]!

  /** Tiles whose texels have to be worked out again: 2 where distances changed, 1 where only their blur did. */
  const stale = new Uint8Array(TW * TH)
  /** The block around everything stale. */
  const block = { x0: TW, y0: TH, x1: 0, y1: 0 }
  const disturb = (tx: number, ty: number) => {
    for (let y = Math.max(0, ty - 3); y < Math.min(TH, ty + 4); y++) {
      for (let x = Math.max(0, tx - 3); x < Math.min(TW, tx + 4); x++) {
        if (Math.abs(x - tx) < 3 && Math.abs(y - ty) < 3) stale[y * TW + x] = 2
        else stale[y * TW + x] ||= 1
      }
    }
    block.x0 = Math.min(block.x0, Math.max(0, tx - 3)); block.x1 = Math.max(block.x1, Math.min(TW, tx + 4))
    block.y0 = Math.min(block.y0, Math.max(0, ty - 3)); block.y1 = Math.max(block.y1, Math.min(TH, ty + 4))
  }
  const visit = (least: number, work: (tx: number, ty: number) => void) => {
    for (let ty = block.y0; ty < block.y1; ty++) for (let tx = block.x0; tx < block.x1; tx++) if (stale[ty * TW + tx]! >= least) work(tx, ty)
  }
  const texels = (least: number, work: (i: number, x: number, y: number) => void) => visit(least, (tx, ty) => {
    for (let y = ty * RES; y < (ty + 1) * RES; y++) for (let x = tx * RES; x < (tx + 1) * RES; x++) work(y * W + x, x, y)
  })
  // Samples two texels apart: wide enough to round the corners of a tile, narrow enough to keep a shaft its full width.
  const blurred = (from: Float32Array, i: number, step: number) => (from[i - 2 * step]! + 4 * from[i - step]! + 6 * from[i]! + 4 * from[i + step]! + from[i + 2 * step]!) / 16
  const others: number[] = []

  /** Works out everything that is stale. */
  const measure = () => {
    visit(2, (tx, ty) => {
      const mine = cell(tx, ty)
      others.length = 0
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (cell(tx + dx, ty + dy) !== mine) others.push(dx, dy)
      for (let sy = 0; sy < RES; sy++) {
        for (let sx = 0; sx < RES; sx++) {
          const px = (sx + 0.5) / RES
          const py = (sy + 0.5) / RES
          let near = FAR * FAR
          for (let k = 0; k < others.length; k += 2) {
            const ox = Math.max(others[k]! - px, 0, px - others[k]! - 1)
            const oy = Math.max(others[k + 1]! - py, 0, py - others[k + 1]! - 1)
            near = Math.min(near, ox * ox + oy * oy)
          }
          raw[(ty * RES + sy) * W + tx * RES + sx] = mine ? Math.sqrt(near) : -Math.sqrt(near)
        }
      }
    })
    texels(1, (i, x) => { half[i] = x < 4 || x >= W - 4 ? raw[i]! : blurred(raw, i, 2) })
    texels(1, (i, _, y) => { soft[i] = y < 4 || y >= H - 4 ? half[i]! : blurred(half, i, 2 * W) })
    texels(1, (i, x, y) => {
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return
      const gx = (soft[i - 1]! - soft[i + 1]!) * RES * 0.5
      const gy = (soft[i - W]! - soft[i + W]!) * RES * 0.5
      shape[i * 4] = (soft[i]! / FAR) * 127.5 + 127.5
      shape[i * 4 + 1] = Math.max(-1, Math.min(1, gx)) * 127.5 + 127.5
      shape[i * 4 + 2] = Math.max(-1, Math.min(1, gy)) * 127.5 + 127.5
    })
    visit(1, (tx, ty) => {
      let open = 0
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) open += (1 - cell(tx + dx, ty + dy)) * (Math.abs(dx) + Math.abs(dy) < 2 ? 1.5 : 1)
      memory[(ty * TW + tx) * 4 + 1] = (open / 27.5) * 255
      dress(tx, ty)
    })
  }
  const settle = () => {
    stale.fill(0)
    Object.assign(block, { x0: TW, y0: TH, x1: 0, y1: 0 })
  }
  /** Sends only the stale part of the shape to the graphics card, a patch at a time: the whole of it is almost 4 MB. */
  const upload = () => {
    for (let ty = block.y0; ty < block.y1; ty += PATCH) {
      for (let tx = block.x0; tx < block.x1; tx += PATCH) {
        const [wide, tall] = [Math.min(PATCH, block.x1 - tx), Math.min(PATCH, block.y1 - ty)]
        let touched = false
        for (let y = ty; y < ty + tall; y++) for (let x = tx; x < tx + wide; x++) touched ||= stale[y * TW + x]! > 0
        if (!touched) continue
        for (let y = 0; y < tall * RES; y++) {
          const from = ((ty * RES + y) * W + tx * RES) * 4
          patch.set(shape.subarray(from, from + wide * RES * 4), y * PATCH * RES * 4)
        }
        patchMap.needsUpdate = true
        renderer.copyTextureToTexture(patchMap, shapeMap, new Box2(new Vector2(0, 0), new Vector2(wide * RES, tall * RES)), new Vector2(tx * RES, ty * RES))
      }
    }
  }

  /** Dressed stone and iron keep straight edges: marks a tile that is one, or touches one. */
  const dress = (tx: number, ty: number) => {
    let hard = 0
    for (let y = ty - PAD - 1; y <= ty - PAD + 1; y++) {
      for (let x = tx - PAD - 1; x <= tx - PAD + 1; x++) {
        if (!inside(x, y) || !world.seen[at(x, y)]) continue
        if (eternal(world.tiles[at(x, y)]!)) hard = 255
      }
    }
    memory[(ty * TW + tx) * 4 + 2] = hard
  }
  const uv = (p: Node<'vec2'>) => p.add(PAD).div(vec2(TW, TH))
  /** Finds tiles whose solidity changed, from row `middle` outwards, and works out what lies around them. Returns whether that was all of them. */
  const refresh = (middle: number) => {
    let left = CHANGES
    for (let n = 0; n < 2 * TH && left > 0; n++) {
      const ty = middle + PAD + (n % 2 ? -(n + 1) / 2 : n / 2)
      if (ty < 0 || ty >= TH) continue
      for (let tx = 0; tx < TW; tx++) {
        const now = isSolid(tx - PAD, ty - PAD)
        if (solid[ty * TW + tx] === now) continue
        solid[ty * TW + tx] = now
        disturb(tx, ty)
        left--
      }
    }
    if (left === CHANGES) return true
    measure()
    upload()
    settle()
    return left > 0
  }
  let behind = false

  return {
    shapeAt: (p: Node<'vec2'>) => texture(shapeMap, uv(p)),
    memoryAt: (p: Node<'vec2'>) => texture(memoryMap, uv(p)),
    /** Ore in the rock: how much of it is near (a), and its colour times that. */
    veinAt: (p: Node<'vec2'>) => texture(veinMap, uv(p)),
    /** Slab (r) and brine (g) in the rock: how much of it is near. */
    matterAt: (p: Node<'vec2'>) => texture(matterMap, uv(p)),
    /** Starts over with another world. */
    load(next: World) {
      world = next
      seen.fill(0)
      memory.fill(0)
      for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) solid[ty * TW + tx] = isSolid(tx - PAD, ty - PAD)
      stale.fill(2)
      Object.assign(block, { x0: 0, y0: 0, x1: TW, y1: TH })
      measure()
      settle()
      stain()
      shapeMap.needsUpdate = true
      memoryMap.needsUpdate = true
    },
    /**
     * Once per frame. `changed` says a tile was dug; newly seen tiles are found here, and come into view from `cx`, `cy` outwards.
     * Returns whether there are any.
     */
    sync(changed: boolean, cx: number, cy: number, dt: number) {
      let fresh = false
      let fading = false
      for (let y = 0; y < WORLD_H; y++) {
        for (let x = 0; x < WORLD_W; x++) {
          const i = (y + PAD) * TW + x + PAD
          if (!world.seen[at(x, y)] || seen[i] === DRY) continue
          if (seen[i] === 0) {
            fresh = true
            // Open air is there at once, or a falling Bell would drop through painted rock; stone comes into view more slowly.
            seen[i] = -Math.min(1, Math.hypot(x + 0.5 - cx, y + 0.5 - cy) * (blocks(world.tiles[at(x, y)]!) ? 0.14 : 0.1))
            if (eternal(world.tiles[at(x, y)]!)) for (let ty = y + PAD - 1; ty <= y + PAD + 1; ty++) for (let tx = x + PAD - 1; tx <= x + PAD + 1; tx++) dress(tx, ty)
          }
          const now = seen[i] = Math.min(DRY, seen[i]! + dt * (blocks(world.tiles[at(x, y)]!) ? 3.6 : 14))
          memory[i * 4] = Math.max(0, Math.min(1, now)) * 255
          memory[i * 4 + 3] = Math.max(0, Math.min(now, (DRY - now) / (DRY - 1))) * 255
          fading = true
        }
      }
      if (fresh || changed) stain()
      if (fresh || changed || behind) behind = !refresh(Math.floor(cy))
      if (fading || changed) memoryMap.needsUpdate = true
      return fresh
    },
  }
}
export type Field = ReturnType<typeof createField>
