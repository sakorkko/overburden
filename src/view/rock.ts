import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, NoColorSpace, PlaneGeometry, RGBAFormat, RepeatWrapping, SRGBColorSpace, type Scene, type Texture, type WebGPURenderer } from 'three/webgpu'
import { abs, clamp, dot, float, floor, fract, max, min, mix, normalize, sin, smoothstep, step, texture, uniform, vec2, vec3 } from 'three/tsl'
import { BOTTOM, PLACES, WORLD_H, WORLD_W } from '../sim/content.ts'
import { FAR, type Field } from './field.ts'
import { LAMP_COLOR, aim, beam, behind, bite, clock, curls, here, lamp, lightAt, lit, motes, pixel, survey, wash } from './light.ts'
import { SLATE_TILES, HOLLOW_PX, SLATE_PX } from './slate.ts'
import { ROCK_COLORS, eye, moodOf } from './mood.ts'

/** The rock goes on this far past the map on every side. */
const MARGIN = 30
/** How far a stratum may reach up into the one above it. */
const SEAM = 1.2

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
// one first, and then in full while the game runs. Two at a time leave the machine something to play on.
const jobs = [SLATE_PX / 4, SLATE_PX].flatMap(size => ROCK_COLORS.map((color, index) => ({ index, color, size })))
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

    const uv = here.div(SLATE_TILES)
    const skin = paint.sample(uv).toVar()
    const cuts = relief.sample(uv).toVar()
    const known = field.memoryAt(here).toVar()
    // Slabs and dressed stone, and all there is below the last lid, have straight edges and no beds.
    const rough = smoothstep(BOTTOM + 0.5, BOTTOM - 0.5, here.y).mul(known.b.oneMinus())
    // The drill does not cut straight lines: the whole outline wanders a little.
    const stray = vec2(sin(here.y.mul(1.9).add(sin(here.x.mul(0.8)).mul(1.4))), sin(here.x.mul(2.1).add(sin(here.y.mul(0.9)).mul(1.4)))).mul(0.075).mul(smoothstep(0, 1.5, here.y)).mul(rough)
    const shape = field.shapeAt(here.add(stray)).toVar()
    const inPlot = step(0, here.x).mul(step(here.x, WORLD_W))

    // The rock's own relief decides where exactly the edge runs, so beds stick out as ledges and plates end in torn corners.
    const cut = skin.a.sub(0.5).mul(part(mood.ragged)).mul(rough)
    const measured = shape.r.sub(0.5).mul(2 * FAR).add(cut)
    const bitten = here.distance(bite.xy).sub(bite.z).add(cut.mul(0.7))
    const depth = min(measured, bitten).toVar()
    const solid = smoothstep(pixel.negate(), pixel, depth).toVar()

    // Rock ----------------------------------------------------------------------------------------------------------
    const out = shape.gb.sub(0.5).mul(2)
    const bevel = smoothstep(0.3, 0.0, depth)
    const bumps = cuts.rg.sub(0.5).mul(2)
    // Every tile is its own block: a shade of its own, leaning its own way, with a crack between it and the next.
    const wobble = bumps.yx.mul(0.05).add(vec2(sin(here.y.mul(5.3)), sin(here.x.mul(4.7))).mul(0.03))
    const block = here.add(wobble)
    const id = floor(block)
    const dice = fract(sin(dot(id, vec2(12.9898, 78.233))).mul(43758.5))
    const dice2 = fract(dice.mul(57.31))
    const side = abs(fract(block).sub(0.5))
    const toCrack = float(0.5).sub(max(side.x, side.y))
    const worn = smoothstep(0.15, 0.75, fract(dice.mul(7.7).add(skin.a.mul(1.3))))
    const crack = smoothstep(0.035, 0.0, toCrack).mul(worn.mul(0.6).add(0.4)).mul(inPlot)
    const chamfer = smoothstep(0.13, 0.02, toCrack).mul(inPlot)
    const outward = fract(block).sub(0.5).sign().mul(step(vec2(side.y, side.x), side))
    const lean = vec2(dice, dice2).sub(0.5).mul(0.42).mul(inPlot)
    const flat = bumps.mul(0.95).add(out.mul(bevel).mul(0.9)).add(lean).add(outward.mul(chamfer).mul(0.38))
    const normal = normalize(vec3(flat, 0.75))
    const stone = skin.rgb.mul(dice2.mul(0.2).add(0.9)).mul(crack.mul(-0.55).add(1)).toVar()

    const near = wash(here)
    const spill = lightAt().a.mul(beam(here)).toVar()
    // Edges facing the open tunnel take the lamp's beam even where the face behind them is already dark.
    const shine = max(near, spill.mul(smoothstep(0.42, 0.02, depth)).mul(1.15)).toVar()
    const glowing = skin.rgb.mul(cuts.a).mul(part(mood.pores)).mul(sin(clock.mul(1.3).add(here.x.mul(0.7)).add(here.y)).mul(0.35).add(0.65))
    // One unbroken line of light runs along every cut edge, lamp or no lamp: it is what says where the rock ends.
    const rim = smoothstep(0.085, 0.03, depth).mul(0.34).mul(known.b.mul(-0.85).add(1)).add(smoothstep(0.3, 0, depth).mul(0.05))
    const faceOf = lit({ color: stone, normal, gloss: cuts.b.mul(part(mood.wet)), lamp: shine, glow: glowing.add(tint(mood.edge).mul(rim)) })
    // Memory: a face seen before keeps its shapes, painted thin in the air's colour.
    const recall = stone.mul(tint(mood.recall)).mul(float(0.75).sub(normal.y.mul(0.45)).sub(normal.x.mul(0.25)))
    // Rock the light has only just found is still wet: its high places gleam, then dry.
    const wet = known.a.mul(smoothstep(0.5, 0.85, skin.a.add(cuts.b.mul(0.2)))).mul(clamp(float(0.35).sub(normal.y.mul(0.7)), 0, 1))
    const face = faceOf.add(recall.mul(survey.mul(0.35).add(1.7))).add(tint(mood.edge).mul(wet).mul(0.55))

    // Tunnel ----------------------------------------------------------------------------------------------------------
    const drift = here.sub(eye.xy.mul(0.07))
    const inward = clamp(depth.negate(), 0, 1)
    // The rock overhangs the wall behind it: dark close in, darkest under a ceiling.
    const contact = smoothstep(-0.02, 0.5, inward).mul(0.7).add(0.3).mul(out.y.mul(smoothstep(0.55, 0, inward)).mul(-0.35).add(1))
    // Open space is the darker and the calmer of the two, whatever shines on it: one flat tone, a breath of the stone's own grain, and never a glint.
    const grain = paint.sample(drift.div(SLATE_TILES).mul(0.83).add(0.37)).a.sub(0.5).mul(0.35).add(1)
    const spare = lightAt().rgb
    const others = spare.div(spare.add(0.6))
    const lamped = LAMP_COLOR.mul(spill.min(1))
    const lightHere = behind(tint(mood.recall).rgb).toVar()
    const wall = tint(mood.wall).mul(grain).mul(lightHere)
    // Where the cave is wide the back wall is gone, and there are rows of pillars standing in the haze, each row darker than the one behind it.
    const wide = smoothstep(0.42, 0.72, known.g).mul(smoothstep(0.25, 0.8, inward))
    const nearRow = cave.sample(here.sub(eye.xy.mul(0.3)).div(SLATE_TILES)).r
    const farRow = cave.sample(here.sub(eye.xy.mul(0.55)).div(SLATE_TILES).mul(1.35).add(0.21))
    const air = tint(mood.haze).mul(curls(here).mul(0.3).add(0.7)).mul(lightHere.add(0.1))
    const deepest = air.add(tint(mood.edge).mul(farRow.b).mul(0.12))
    const hall = mix(mix(deepest, air.mul(0.62), farRow.g), air.mul(0.34), nearRow)
    const back = mix(wall, hall, wide).mul(contact)
    // Dust turns the lamp's beam into something you can see: a warm wedge with an edge to it.
    const wedge = smoothstep(0.8, 0.97, dot(normalize(here.sub(lamp.xy).add(0.001)), aim)).mul(spill)
    const scatter = LAMP_COLOR.mul(spill.mul(0.02).add(wedge.mul(0.07))).mul(curls(here.mul(1.7).add(aim.mul(clock).mul(-0.12)))).mul(part(mood.dust))
    const floating = lamped.add(others.mul(0.5)).mul(motes(here, eye.xy)).mul(0.4)
    const open = back.add(scatter).add(floating)

    // The dark --------------------------------------------------------------------------------------------------------
    // Built from the position alone and at a different scale, so it can never hint at what lies there.
    const ghost = relief.sample(here.sub(eye.xy.mul(0.16)).div(SLATE_TILES).mul(0.31)).rg.sub(0.5).mul(2)
    const swell = curls(here.mul(0.55).sub(eye.xy.mul(0.2)))
    const lift = clamp(ghost.y.mul(-0.55).add(ghost.x.mul(-0.3)).add(0.32), 0, 1)
    const halo = smoothstep(lamp.z.add(5.5), lamp.z, here.distance(lamp.xy))
    const night = tint(mood.dark).mul(lift.mul(swell).mul(0.62).add(0.26)).mul(halo.mul(0.9).add(1)).add(tint(mood.edge).mul(motes(here.mul(0.6), eye.xy.mul(0.4))).mul(0.045))

    const cutOut = mix(open, face, solid)
    // Sight ends in a torn edge that follows the rock instead of a row of squares.
    const sure = smoothstep(0.3, 0.72, known.r.add(skin.a.sub(0.5).mul(known.a.mul(0.5).add(0.42))))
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
