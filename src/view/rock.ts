import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, NoColorSpace, PlaneGeometry, RGBAFormat, RepeatWrapping, SRGBColorSpace, type Node, type Scene, type Texture, type WebGPURenderer } from 'three/webgpu'
import { Fn, If, abs, clamp, dot, float, floor, fract, luminance, max, min, mix, normalize, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { BOTTOM, PLACES, WORLD_H, WORLD_W } from '../sim/content.ts'
import { FAR, type Field } from './field.ts'
import { LAMP_COLOR, aim, beam, behind, clock, curls, here, lamp, lightAt, lit, motes, pixel, scorch, star, survey, target, toBite, wash } from './light.ts'
import { SLATE_TILES, HOLLOW_PX, SLATE_PX } from './slate.ts'
import { ROCK_COLORS, eye, moodOf, recede } from './mood.ts'

/** The rock goes on this far past the map on every side. */
const MARGIN = 30
/** How far a stratum may reach up into the one above it. */
const SEAM = 1.2
/** Width of the line round every hole. */
const INK = 0.026

const slateMap = (data: Uint8Array<ArrayBuffer>, size: number, colorSpace: typeof SRGBColorSpace | typeof NoColorSpace) => {
  const map = new DataTexture(data, size, size, RGBAFormat)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.colorSpace = colorSpace
  map.needsUpdate = true
  return map
}

/** Flat dark stone, until a stratum has been carved. WebGPU keeps the sampler of the first texture, so it has to be set up like the real one. */
const blank = (r: number, g: number, b: number, a: number, colorSpace: typeof SRGBColorSpace | typeof NoColorSpace) => slateMap(new Uint8Array([r, g, b, a]), 1, colorSpace)

type Slate = Record<'paint' | 'relief' | 'cave', Uint8Array<ArrayBuffer>> & { size: number }
/** Slates as they come, coarse ones first; `onSlate` sees them all, also those that came before it was called. */
const slates: { index: number; slate: Slate }[] = []
let onSlate = (index: number, slate: Slate) => { slates.push({ index, slate }) }

// Carving starts as soon as this file loads, so there is stone by the time there is a renderer: all places coarsely, the first
// one first and at once in full, because it is what the title shows. Two at a time leave the machine something to play on.
const jobs = [SLATE_PX / 4, SLATE_PX].flatMap(size => ROCK_COLORS.map((color, index) => ({ index, color, size }))).sort((a, b) => Math.min(a.index, 1) - Math.min(b.index, 1))
for (let n = 0; n < 2; n++) {
  const worker = new Worker(new URL('./slate.worker.ts', import.meta.url), { type: 'module' })
  const next = () => {
    const job = jobs.shift()
    if (!job) return worker.terminate()
    worker.onmessage = ({ data }: MessageEvent<Slate>) => { next(); onSlate(job.index, data) }
    worker.postMessage(job)
  }
  next()
}

/** Flat faces with straight edges between them: which way each leans (xy), and how near its edge is (z). Only worked out where there is any `need`. */
const faces = Fn(([p, need]: [Node<'vec2'>, Node<'float'>]) => {
  const [first, second, lean] = [float(9).toVar(), float(9).toVar(), vec2(0).toVar()]
  If(need.greaterThan(0.3), () => {
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const cell = floor(p).add(vec2(x, y))
      const a = fract(sin(dot(cell, vec2(127.1, 311.7))).mul(43758.5))
      const b = fract(a.mul(91.7))
      const far = p.distance(cell.add(vec2(a, b).mul(0.8).add(0.1)))
      If(far.lessThan(first), () => { second.assign(first); first.assign(far); lean.assign(vec2(b, a).sub(0.5)) }).ElseIf(far.lessThan(second), () => { second.assign(far) })
    }
  })
  return vec3(lean, second.sub(first))
})

/** One band of rock per place, made once and kept for every lease: the lit face, the tunnels cut into it, the caves behind them and the dark. */
export function createRock(renderer: WebGPURenderer, scene: Scene, field: Field) {
  const bands = PLACES.map((stratum, index) => {
    const top = index === 0 ? -1 : stratum.from - SEAM
    const bottom = (PLACES[index + 1]?.from ?? WORLD_H + MARGIN) + SEAM
    const mood = moodOf(index)
    const paint = texture(blank(60, 50, 50, 128, SRGBColorSpace))
    const relief = texture(blank(128, 128, 60, 0, NoColorSpace))
    const cave = texture(blank(0, 0, 0, 0, NoColorSpace))
    // Uniforms, not constants: every band then runs the same program, which is compiled once, before the first picture and not at a lid.
    const tint = (c: Color) => uniform(c)
    const part = (n: number) => uniform(n)

    // No slate is shown over and over: the rock is laid in patches some seven tiles wide, each from another part of it, and where two
    // meet the higher stone lies on top. The size of a pixel is given by hand, because it cannot be told from neighbours across a border.
    const read = (map: typeof paint, uv: Node<'vec2'>, soft = 1) => map.sample(uv).grad(vec2(pixel.mul(soft / SLATE_TILES), 0), vec2(0, pixel.mul(soft / SLATE_TILES)))
    const lay = here.x.mul(0.1).add(sin(here.x.mul(0.21).add(here.y.mul(0.34))).mul(0.75)).add(sin(here.y.mul(0.27).sub(here.x.mul(0.13)).add(2)).mul(0.75)).add(20)
    const partOf = (n: Node<'float'>) => here.div(SLATE_TILES).add(fract(sin(vec2(n.mul(12.7), n.mul(31.17))).mul(4375.85)))
    const [uvA, uvB] = [partOf(floor(lay)).toVar(), partOf(floor(lay).add(1)).toVar()]
    const [skinA, skinB] = [read(paint, uvA).toVar(), read(paint, uvB).toVar()]
    const over = smoothstep(-0.02, 0.02, fract(lay).sub(0.5).add(skinB.a.sub(skinA.a).mul(0.14))).toVar()
    const uv = mix(uvA, uvB, step(0.5, over)).toVar()
    const skin = mix(skinA, skinB, over).mul(vec4(vec3(over.mul(over.oneMinus()).mul(4).mul(part(mood.fault)).oneMinus()), 1)).toVar()
    const cuts = mix(read(relief, uvA), read(relief, uvB), over).toVar()
    // What has been seen ends along a wandering line, not along a row of tiles.
    const known = field.memoryAt(here.add(vec2(sin(here.y.mul(1.7).add(sin(here.x.mul(1.1)))), sin(here.x.mul(1.9).add(sin(here.y.mul(1.3))))).mul(0.26)).add(vec2(sin(here.y.mul(4.9).add(here.x)), sin(here.x.mul(5.3).sub(here.y))).mul(0.1))).toVar()
    // Iron and dressed stone, and all there is below the last lid, have straight edges and no beds.
    const rough = smoothstep(BOTTOM + 0.5, BOTTOM - 0.5, here.y).mul(known.b.oneMinus())
    // The drill does not cut straight lines: the whole outline wanders a little.
    const stray = vec2(sin(here.y.mul(1.9).add(sin(here.x.mul(0.8)).mul(1.4))), sin(here.x.mul(2.1).add(sin(here.y.mul(0.9)).mul(1.4)))).mul(0.075).mul(smoothstep(0, 1.5, here.y)).mul(rough)
    const shape = field.shapeAt(here.add(stray)).toVar()
    const inPlot = step(0, here.x).mul(step(here.x, WORLD_W))

    // The rock's own relief decides where exactly the edge runs, so beds stick out as ledges and plates end in torn corners.
    // Read from a smaller copy of the slate: in the full one a bed can end in splinters thinner than the line of light along them.
    const coarse = paint.sample(uv).level(float(2.3)).toVar()
    const cut = coarse.a.sub(0.5).mul(part(mood.ragged)).mul(rough)
    const out = shape.gb.sub(0.5).mul(2)
    // It takes one bite a tile, and between two bites the wall and the roof keep a cusp.
    const cusp = (v: Node<'float'>) => sin(fract(v).mul(Math.PI)).oneMinus().mul(fract(sin(floor(v.add(0.5)).mul(12.99)).mul(4375.8)).mul(0.7).add(0.3))
    const bites = cusp(here.y).mul(abs(out.x)).add(cusp(here.x).mul(out.y.max(0))).mul(0.12).mul(rough)
    const measured = shape.r.sub(0.5).mul(2 * FAR).add(cut).add(bites)
    const bitten = toBite(here).add(cut.mul(0.5))
    const depth = min(measured, bitten).toVar()
    const solid = smoothstep(pixel.negate(), pixel, depth).toVar()

    // Rock ----------------------------------------------------------------------------------------------------------
    const bevel = smoothstep(skin.a.mul(0.12).add(0.09), 0.0, depth)
    const bumps = cuts.rg.sub(0.5).mul(2)
    // Ore stains the rock it lies in. The stain runs on from tile to tile, so finds side by side are one vein.
    const meander = vec2(sin(here.y.mul(2.7).add(sin(here.x.mul(1.3)).mul(2))), sin(here.x.mul(2.3).add(sin(here.y.mul(1.7)).mul(2)))).mul(0.17).add(vec2(sin(here.y.mul(7.9).add(here.x)), sin(here.x.mul(8.3).sub(here.y))).mul(0.06))
    const ore = field.veinAt(here.add(meander)).toVar()
    const pure = ore.rgb.div(ore.a.max(0.01))
    const reach = ore.a.add(skin.a.sub(0.5).mul(0.85)).add(sin(here.x.mul(3.1).add(sin(here.y.mul(2.3)))).mul(0.06))
    const vein = smoothstep(0.5, 0.66, reach).toVar()
    const shore = smoothstep(0.38, 0.52, reach).mul(vein.oneMinus())
    // Every tile is its own block: a shade of its own, leaning its own way, with a crack between it and the next.
    const joints = part(mood.joints).mul(inPlot).mul(vein.oneMinus()).toVar()
    const wobble = vec2(sin(here.y.mul(5.3).add(sin(here.x.mul(3.1)))), sin(here.x.mul(4.7).add(sin(here.y.mul(2.9))))).mul(0.045)
    const block = here.add(wobble)
    const id = floor(block)
    const dice = fract(sin(dot(id, vec2(12.9898, 78.233))).mul(43758.5))
    const dice2 = fract(dice.mul(57.31))
    const side = abs(fract(block).sub(0.5))
    const toCrack = float(0.5).sub(max(side.x, side.y))
    const worn = smoothstep(0.15, 0.75, fract(dice.mul(7.7).add(skin.a.mul(1.3))))
    const crack = smoothstep(0.035, 0.0, toCrack).mul(worn.mul(0.6).add(0.4)).mul(joints)
    const chamfer = smoothstep(0.13, 0.02, toCrack).mul(joints)
    const outward = fract(block).sub(0.5).sign().mul(step(vec2(side.y, side.x), side))
    const lean = vec2(dice, dice2).sub(0.5).mul(0.42).mul(joints)
    // Round the tip of the bit the rock breaks into shards; how far out depends on how near it is to giving.
    const strain = smoothstep(target.z.mul(0.55).add(0.3), 0.1, here.distance(target.xy)).mul(step(0.01, target.z)).toVar()
    const shard = faces(here.mul(2.4), strain.add(0.29))
    // Never quite 0: a smoothstep without any width between its ends is undefined, and black on some cards.
    const gape = strain.mul(target.z.mul(0.13).add(0.09)).mul(smoothstep(0.6, 0.95, target.z).add(1)).mul(skin.a.mul(1.1).add(0.45)).add(0.001)
    const split = smoothstep(gape, gape.mul(0.4), shard.z).mul(smoothstep(0, 0.25, strain)).toVar()
    const lip = smoothstep(gape.add(0.12), gape.add(0.03), shard.z).mul(split.oneMinus()).mul(strain)
    const flat = bumps.mul(0.95).add(out.mul(bevel).mul(0.6)).add(lean).add(outward.mul(chamfer).mul(0.3)).add(shard.xy.mul(strain).mul(0.9))
    const plainStone = skin.rgb.mul(dice2.mul(0.2).mul(joints).add(0.9)).mul(crack.mul(-0.55).add(1)).mul(split.mul(-0.9).add(1)).mul(lip.mul(0.45).add(1))
    // Grains of it are strewn through the stain, one here and there.
    const sown = floor(here.mul(9))
    const luck = fract(sin(dot(sown, vec2(12.9898, 78.233))).mul(43758.5))
    const luck2 = fract(luck.mul(91.7))
    const fleck = smoothstep(luck2.mul(0.16).add(0.12), 0.05, fract(here.mul(9)).sub(vec2(luck, luck2).mul(0.5).add(0.25)).length()).mul(step(0.55, fract(luck.mul(37.3)))).mul(vein)
    const ground = mix(plainStone.mul(shore.mul(-0.45).add(1)), pure.mul(pure).mul(luminance(plainStone).mul(1.5).add(0.05)), vein.mul(part(mood.stain))).add(pure.mul(pure).mul(fleck).mul(0.35))

    const matter = field.matterAt(here.add(meander.mul(0.6)).add(bumps.mul(0.03))).toVar()
    // Slab: black stone as hard as glass, one mass however many tiles it fills, broken into flat faces that each lean their own way.
    const slab = smoothstep(0.4, 0.43, matter.r).toVar()
    const facet = faces(here.mul(1.9), matter.r)
    const chilled = smoothstep(0.07, 0.02, facet.z).mul(0.5)
    const glass = mix(vec3(0.05, 0.056, 0.078), tint(new Color(ROCK_COLORS[index])), 0.16).mul(facet.x.mul(0.7).sub(facet.y).add(0.75)).add(vec3(0.06, 0.075, 0.105).mul(chilled)).mul(skin.a.mul(0.3).add(0.8)).mul(smoothstep(0.42, 0.52, matter.r).mul(0.85).add(0.15)).mul(split.mul(-0.7).add(1))
    // Brine: a pocket of it eats its way through the rock, boiling, with a black burn all round.
    const eaten = matter.g.add(skin.a.sub(0.5).mul(0.3)).add(sin(here.x.mul(11).add(sin(here.y.mul(7)).mul(2))).mul(sin(here.y.mul(10).add(sin(here.x.mul(6)).mul(2)))).mul(0.09)).add(sin(here.x.mul(6).add(clock)).mul(sin(here.y.mul(5).sub(clock.mul(0.8)))).mul(0.02)).toVar()
    const pool = smoothstep(0.42, 0.47, eaten).toVar()
    const burnt = smoothstep(0.16, 0.4, eaten)
    const boil = abs(sin(here.x.mul(5.3).add(sin(here.y.mul(4.1).add(clock.mul(1.1))).mul(1.3))).add(sin(here.y.mul(6.1).add(clock.mul(1.7)).add(sin(here.x.mul(3.7).sub(clock.mul(0.6))).mul(1.5))))).mul(0.5)
    const caustic = smoothstep(0.32, 0.0, boil)
    const brine = mix(vec3(0.002, 0.05, 0.075), vec3(0.06, 0.62, 0.62), caustic).mul(smoothstep(0.42, 0.62, eaten).mul(0.7).add(0.3))

    // A blast leaves its hole black, and for a moment glowing.
    const sooty = smoothstep(scorch.z.add(0.7), scorch.z.sub(0.3), here.distance(scorch.xy)).mul(smoothstep(6, 3, scorch.w)).toVar()
    const dyed = mix(mix(ground, glass, slab).mul(burnt.mul(-0.85).add(1)).mul(sooty.mul(smoothstep(0.6, 0, depth)).mul(-0.8).add(1)), vec3(0.01, 0.05, 0.06), pool)
    const normal = normalize(vec3(mix(mix(flat, facet.xy.mul(1.1).add(bumps.mul(0.1)).add(out.mul(bevel).mul(0.5)), slab), vec2(0, -0.2), pool), 0.75))

    const near = wash(here)
    // Warm light on blue or purple stone is only grey, so close to the lamp the stone gives up some of its own colour.
    const stone = mix(dyed, vec3(luminance(dyed)), near.mul(part(mood.yields))).toVar()
    const spill = lightAt().a.mul(beam(here)).toVar()
    // Edges facing the open tunnel take the lamp's beam even where the face behind them is already dark.
    const shine = max(near, spill.mul(smoothstep(0.42, 0.02, depth)).mul(1.15)).toVar()
    const glowing = skin.rgb.mul(cuts.a).mul(part(mood.pores)).mul(sin(clock.mul(1.3).add(here.x.mul(0.7)).add(here.y)).mul(0.35).add(0.65)).mul(slab.oneMinus()).add(brine.mul(pool).mul(1.15))
      .add(vec3(1, 0.33, 0.06).mul(smoothstep(gape.mul(0.45), 0, shard.z).mul(strain).mul(smoothstep(0.75, 1, target.z)).mul(0.8).add(sooty.mul(smoothstep(0.16, 0.02, depth)).mul(smoothstep(0.35, 0.75, skin.a)).mul(smoothstep(1.6, 0, scorch.w)).mul(1.6))))
    // Light catches the edges that look up. Walls have less of it, and ceilings next to none, so the rock has a top and an underside.
    const upward = out.y.negate().max(0)
    const rim = smoothstep(skin.a.mul(0.07).add(0.05), 0.02, depth).mul(upward.mul(0.7).add(abs(out.x).mul(0.32))).mul(smoothstep(0.32, 0.6, skin.a).mul(0.8).add(0.2)).mul(shine.add(luminance(lightAt().rgb)).add(0.35).min(1)).mul(known.b.mul(-0.85).add(1)).mul(part(mood.rim))
    const faceOf = lit({ color: stone, normal, gloss: mix(cuts.b.mul(part(mood.wet)).add(vein.mul(0.4)), 0.4, slab).mul(smoothstep(0, 0.12, toCrack).oneMinus().mul(joints).oneMinus()), lamp: shine, glow: glowing.add(tint(mood.edge).mul(rim)) })
    // Memory: a face seen before keeps its shapes, painted thin in the air's colour.
    const faded = mix(vec3(luminance(stone)), stone, part(mood.vivid))
    const recall = faded.mul(tint(mood.recall)).mul(float(0.75).sub(normal.y.mul(0.45)).sub(normal.x.mul(0.25)))
    // Rock the light has only just found is still wet: its high places gleam, then dry.
    const wet = known.a.mul(smoothstep(0.5, 0.85, skin.a.add(cuts.b.mul(0.2)))).mul(clamp(float(0.35).sub(normal.y.mul(0.7)), 0, 1))
    const face = faceOf.add(recall.mul(survey.mul(0.12).add(part(mood.kept))).mul(recede(here.distance(lamp.xy))).mul(smoothstep(0.5, 1, known.r).mul(0.75).add(0.25))).add(tint(mood.edge).mul(wet).mul(0.2))

    // Tunnel ----------------------------------------------------------------------------------------------------------
    const drift = here.sub(eye.xy.mul(0.03))
    const inward = clamp(depth.negate(), 0, 1)
    // The rock overhangs the wall behind it: dark close in, darkest under a ceiling.
    const contact = smoothstep(0, 0.22, inward).mul(0.35).add(0.65)
    // Whatever stands in front throws its shadow down on the wall, so the rock looks as thick as it is.
    const above = field.shapeAt(here.add(vec2(-0.08, -0.24))).r.sub(0.5).mul(2 * FAR)
    const cast = smoothstep(-0.2, 0.12, above).mul(-0.24).add(1)
    // The wall is the same stone further back: soft, greyer and never as bright as in front, so the crisp cut stands clear of it.
    const wallOf = (map: typeof paint) => {
      const far = drift.sub(here).div(SLATE_TILES).add(vec2(0.4, 0.35))
      return mix(read(map, uvA.add(far), 5), read(map, uvB.add(far), 5), smoothstep(0.35, 0.65, fract(lay)))
    }
    const wallSkin = wallOf(paint).toVar()
    // The bit left its rounds on it, wherever nothing has worn them off.
    const spun = here.sub(floor(here)).sub(0.5).add(vec2(dice, dice2).sub(0.5).mul(0.3))
    const round = sin(spun.length().mul((2 * Math.PI) / 0.21)).mul(smoothstep(0.35, 0.6, wallSkin.a)).mul(rough)
    const wallBumps = wallOf(relief).rg.sub(0.5).mul(1.3).add(normalize(spun.add(0.001)).mul(round).mul(0.16))
    const slant = float(0.8).sub(wallBumps.y.mul(0.75)).add(dot(wallBumps, normalize(lamp.xy.sub(here).add(0.001))).mul(spill.min(1)).mul(0.8)).clamp(0.15, 1.7)
    const spare = lightAt().rgb
    const others = spare.div(spare.add(0.6))
    const lamped = LAMP_COLOR.mul(spill.min(1))
    const lightHere = behind(tint(mood.recall).rgb).toVar()
    const wall = mix(vec3(luminance(wallSkin.rgb)), wallSkin.rgb, 0.4).add(0.03).mul(tint(mood.wall)).mul(part(mood.back)).mul(round.mul(0.04).add(1)).mul(slant).mul(cast).mul(sooty.mul(-0.5).add(1)).mul(lightHere).mul(part(mood.kept / 1.7)).mul(recede(here.distance(lamp.xy)).max(0.85)).toVar()
    // Where the cave is wide the back wall is gone, and there are rows of pillars standing in the haze, each row darker than the one behind it.
    const wide = smoothstep(0.42, 0.72, known.g).mul(smoothstep(0.25, 0.8, inward))
    const nearUv = here.sub(eye.xy.mul(0.3)).div(SLATE_TILES)
    const pillar = cave.sample(nearUv).r.toVar()
    const nearRow = smoothstep(0.2, 0.5, pillar)
    const farRow = cave.sample(here.sub(eye.xy.mul(0.55)).div(SLATE_TILES).mul(1.35).add(0.21))
    const air = tint(mood.haze).mul(curls(here).mul(0.3).add(0.7)).mul(lightHere.add(0.1))
    // The pillars are stone like all the rest, and have an edge on the side of the lamp; mist lies along the floor.
    const hewn = wallSkin.a.sub(0.5).mul(1.6).add(1).mul(smoothstep(0.4, 1, pillar).mul(0.7).add(0.6))
    const towards = normalize(lamp.xy.sub(here).add(0.001)).mul(0.09 / SLATE_TILES)
    const ridge = nearRow.mul(smoothstep(0.2, 0.5, cave.sample(nearUv.add(towards)).r).oneMinus()).mul(spill.min(1).mul(0.9).add(0.12))
    const mist = air.mul(upward.mul(inward.oneMinus()).mul(0.7))
    const deepest = air.add(tint(mood.edge).mul(farRow.b).mul(0.12)).add(wall.mul(0.35)).mul(1.25)
    const hall = mix(mix(deepest, air.mul(0.55).mul(hewn.mul(0.5).add(0.5)).add(wall.mul(0.2)), farRow.g.mul(0.55)), air.mul(0.28).mul(hewn).add(wall.mul(0.24)), nearRow)
      .add(tint(mood.edge).mul(ridge).mul(0.3)).mul(out.y.max(0).mul(inward.oneMinus()).mul(-0.45).add(1)).add(mist)
    // While a keeper is on stage the hall falls dark away from it.
    const staged = mix(1, smoothstep(9, 3, here.distance(star.xy)).mul(0.6).add(0.5), star.z)
    const plainBack = mix(wall, hall, wide).mul(contact).mul(staged)
    // The cut edge has a side to it, the stone of the edge drawn on into the dark; what the drill broke off lies along the floors.
    const thick = abs(out.x).mul(0.06).add(out.y.max(0).mul(0.13)).add(0.03).mul(coarse.a.mul(0.8).add(0.6)).mul(rough)
    const deepIn = inward.div(thick.add(0.001))
    const cutFace = mix(vec3(luminance(coarse.rgb)), coarse.rgb, 0.6).mul(mix(0.85, 0.45, deepIn.min(1)))
    const gravel = paint.sample(here.mul(2.3 / SLATE_TILES).add(0.21)).toVar()
    const heap = gravel.a.mul(0.17).sub(0.015).mul(smoothstep(0.35, 0.8, upward)).mul(rough)
    const heaped = smoothstep(heap, heap.sub(pixel.mul(2)), inward)
    const drawn = mix(mix(plainBack, cutFace.mul(lightHere).mul(part(mood.kept)), step(inward, thick)), gravel.rgb.mul(1.1).mul(lightHere).mul(part(mood.kept)), heaped)
    // An ink line runs round every hole where that side ends, like the one round the Bell.
    // Heavy under a roof, fine along the walls, so a shaft keeps its width.
    const line = skin.a.mul(INK).add(INK * 0.5).mul(out.y.max(0).mul(0.5).add(0.5))
    const ink = smoothstep(line.add(pixel), line, abs(inward.sub(thick))).mul(rough).mul(-0.8).add(1)
    // Dust turns the lamp's beam into something you can see: a warm wedge with an edge to it.
    const wedge = smoothstep(0.8, 0.97, dot(normalize(here.sub(lamp.xy).add(0.001)), aim)).mul(spill)
    const scatter = LAMP_COLOR.mul(spill.mul(0.02).add(wedge.mul(0.07))).mul(curls(here.mul(1.7).add(aim.mul(clock).mul(-0.12)))).mul(part(mood.dust))
    const floating = lamped.add(others.mul(0.5)).mul(motes(here, eye.xy)).mul(0.4)
    // The slot the bit is cutting lies in the shade of the hull.
    const shaded = smoothstep(0, -0.12, toBite(here)).mul(-0.55).add(1)
    const open = drawn.add(scatter).add(floating).mul(ink).mul(shaded)

    // The dark --------------------------------------------------------------------------------------------------------
    // The beds run on past the light, grey and faint, and close by the lamp still finds them. They are the stone of the place and nothing
    // else, so what lies in it stays hidden, and their black folds are lifted, or they would pass for caves.
    const halo = smoothstep(lamp.z.add(5.5), lamp.z.sub(0.5), here.distance(lamp.xy))
    const leaning = float(0.75).sub(bumps.y.mul(0.6)).sub(bumps.x.mul(0.3)).max(0.1)
    const even = skin.rgb.mul(mix(1, float(0.2).div(luminance(skin.rgb).add(0.04)), 0.6)).toVar()
    const found = smoothstep(lamp.z.add(2.4), lamp.z.mul(0.3), here.distance(lamp.xy)).mul(lamp.w)
    const night = tint(mood.dark).mul(0.22).add(mix(vec3(luminance(even)), even, 0.5).mul(tint(mood.recall)).mul(leaning).mul(halo.mul(halo).mul(0.5).add(0.22)).mul(part((mood.kept / 1.7) ** 1.5))).add(even.mul(LAMP_COLOR).mul(leaning).mul(found.mul(found)).mul(0.9))

    const cutOut = mix(open, face, solid)
    // Sight ends in a torn edge that follows the rock instead of a row of squares.
    const sure = smoothstep(0.3, 0.72, known.r.add(skin.a.sub(0.5).mul(known.a.mul(0.4).add(0.6))))
    const margin = smoothstep(0.0, 0.5, max(here.x.negate(), here.x.sub(WORLD_W)))
    const shown = mix(night, cutOut, sure)
    const plain = smoothstep(1.6, 0.1, here.y).mul(margin)
    const finished = mix(shown, mix(night.mul(0.7), face, plain), margin)

    // One stratum laps over the last along a line of its own.
    const seam = sin(here.x.mul(0.55)).mul(0.35).add(sin(here.x.mul(1.7).add(1)).mul(0.16)).add(skin.a.sub(0.5).mul(0.9))
    const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
    material.colorNode = finished
    // Above ground the rock is only what stands proud of the plain; the sky is another mesh.
    material.opacityNode = mix(smoothstep(-0.06, 0.06, here.y.sub(part(stratum.from)).add(seam)), mix(solid, 1, smoothstep(-0.02, 0.02, here.y)), part(index === 0 ? 1 : 0))
    const mesh = new Mesh(new PlaneGeometry(WORLD_W + 2 * MARGIN, bottom - top), material)
    mesh.position.set(WORLD_W / 2, -(top + bottom) / 2, 0)
    mesh.renderOrder = 1
    scene.add(mesh)
    return { paint, relief, cave }
  })

  // One texture between two frames: each is a few megabytes with its smaller copies.
  const waiting: (() => void)[] = []
  const swapNext = () => {
    waiting.shift()!()
    if (waiting.length) requestAnimationFrame(swapNext)
  }
  const swap = (node: { value: Texture }, map: Texture) => {
    if (!waiting.length) requestAnimationFrame(swapNext)
    waiting.push(() => {
      renderer.initTexture(map)
      const old = node.value
      node.value = map
      old.dispose()
    })
  }
  onSlate = (index, { size, paint, relief, cave }) => {
    const band = bands[index]!
    swap(band.paint, slateMap(paint, size, SRGBColorSpace))
    swap(band.relief, slateMap(relief, size, NoColorSpace))
    if (size === SLATE_PX) swap(band.cave, slateMap(cave, HOLLOW_PX, NoColorSpace))
  }
  for (const { index, slate } of slates.splice(0)) onSlate(index, slate)
}
