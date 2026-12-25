import { CustomBlending, Mesh, MeshBasicNodeMaterial, NoColorSpace, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, type Scene } from 'three/webgpu'
import { clamp, exp, float, fract, max, mix, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { DOCK_X, WORLD_H, WORLD_W } from '../sim/content.ts'
import { CARD_H, CARD_W, FAR_DOCKS, GROUND, MID_DOCKS, NEAR_WELLS, farCountry, lights, midCountry, nearCountry } from './country.ts'
import { curls, here } from './light.ts'
import { eye } from './mood.ts'
import { INK, box, card, figure, line, paint, sculpt, slide, tintOf, type Pen } from './paint.ts'
import { createHours, createSky, fromSun, show, sky, type HourName } from './sky.ts'

/** What has become of the surface. `hour` fixes the sky at a point between two hours, otherwise it goes its own way. */
export interface Plain { salt: number; wells: number; tide: number; quiet: boolean; hour: readonly [HourName, HourName, number] | undefined }

/** Row of the camera while it rests at the dock. */
const REST = -2.5

/** What an ending has left on the plain: salt, wet ground with lit wells, or neither; and how high the sea stands, 0 to 1. `others` are the neighbours' lamps. */
const land = { salt: uniform(0), wells: uniform(0), others: uniform(1), tide: uniform(0), wind: uniform(1) }

/** A row of country. It is painted in how it takes the light; here it gets the colours of the hour, and the air in front of it. */
function createRow(scene: Scene, art: (g: Pen) => void, { layer, air, foot }: { layer: number; air: number; foot: number }) {
  const map = paint(CARD_W, CARD_H, 64, art)
  // Amounts of light, not colours.
  map.colorSpace = NoColorSpace
  const skin = texture(map)
  const down = uv().y.oneMinus().mul(CARD_H)
  const side = mix(skin.r, skin.g, sky.west)
  const stuff = mix(mix(tintOf('#4a3230'), tintOf('#a8623c'), smoothstep(0, 0.5, skin.b)), tintOf('#f2d2a0'), smoothstep(0.5, 1, skin.b))
  const floor = smoothstep(foot - 0.03, foot + 0.14, down)
  const p = vec2(uv().x.mul(CARD_W), down)
  // Salt lies where the water stood longest, in plates.
  const plates = curls(vec2(p.x.mul(0.6), p.y.mul(3)).add(layer * 31))
  const salted = mix(stuff, vec3(0.98, 0.95, 0.92), land.salt.mul(max(floor.mul(smoothstep(0.55, 0.95, plates.add(0.12))), smoothstep(0.75, 1, skin.b).mul(0.6))).mul(0.92))
  const puddle = smoothstep(1.06, 1.22, curls(vec2(p.x.mul(0.9), p.y.mul(5)).add(layer * 17))).mul(floor).mul(land.wells)
  const damp = salted.mul(mix(vec3(1), vec3(0.62, 0.58, 0.64), land.wells.mul(floor)))
  const shaded = mix(damp.mul(mix(sky.shade, sky.lit, side)).mul(1.12), sky.mid.mul(0.75).add(sky.low.mul(0.5)), puddle.mul(0.85))
  // Air thickens with distance, close to the ground, and shines towards the sun.
  const near = exp(fromSun.mul(-0.21))
  const haze = mix(sky.haze, mix(sky.low, sky.ring, 0.35), near.mul(sky.sun.min(1)).mul(0.75))
  const thick = clamp(smoothstep(foot - 1.7, foot + 0.25, down).mul(floor.mul(-0.6).add(1)).mul(0.42).mul(1 - air * 0.4).add(air), 0, 1)
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
  material.colorNode = mix(shaded, haze, thick)
  material.opacityNode = skin.a
  const mesh = new Mesh(new PlaneGeometry(CARD_W, CARD_H), material)
  mesh.renderOrder = layer
  scene.add(mesh)
  return mesh
}

/** Lamps, wells and the old light, over their row. */
function createLamps(scene: Scene, art: (g: Pen) => void, layer: number) {
  const map = paint(CARD_W, CARD_H, 40, art)
  map.colorSpace = NoColorSpace
  const lit = texture(map)
  const id = uv().x.mul(CARD_W / 2.5).floor()
  const flicker = sin(sky.wind.mul(fract(id.mul(0.37)).mul(5).add(3)).add(id.mul(2.4))).mul(0.16).add(0.86)
  // Lamps only add light; a well is so full of it that the plain behind does not show through.
  const well = lit.g.mul(land.wells).mul(sin(sky.wind.mul(0.8).add(id)).mul(0.1).add(1)).toVar()
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
  const color = vec3(1, 0.56, 0.2).mul(lit.r).mul(sky.lamps).mul(land.others).mul(flicker).mul(1.7)
    .add(vec3(0.1, 0.78, 0.95).mul(well).mul(1.9).add(vec3(0.7, 0.5, 0.4).mul(well.pow(3))))
    // It turns slowly, so it comes and goes.
    .add(vec3(1, 0.9, 0.6).mul(lit.b).mul(land.wells).mul(sin(sky.wind.mul(0.9)).mul(0.5).add(0.5).pow(3).mul(2.4).add(0.4)))
  material.fragmentNode = vec4(color, well.mul(0.85).min(1))
  const mesh = new Mesh(new PlaneGeometry(CARD_W, CARD_H), material)
  mesh.renderOrder = layer
  scene.add(mesh)
  return mesh
}

/** Open water in front of a row of country, while there is any: it stands exactly where the islands are undercut. */
function createSea(scene: Scene, { layer, top, air }: { layer: number; top: number; air: number }) {
  const down = uv().y.oneMinus().mul(CARD_H)
  const x = uv().x.mul(CARD_W)
  const near = 1.35 - air
  const t = sky.wind
  const roll = sin(x.mul(1.1 / near).add(t.mul(0.7))).mul(0.6).add(sin(x.mul(2.7 / near).sub(t.mul(1.1)))).mul(0.035 * near * near)
  const level = float(top).add(land.tide.oneMinus().mul(1.6)).add(roll)
  const under = down.sub(level)
  // Rows of waves, closer together the further off they are.
  const deep = under.max(0.001).pow(0.62).mul(9 / near)
  const wave = sin(deep.mul(3.1).add(sin(x.mul(1.3 / near).add(t.mul(0.35))).mul(1.7)).sub(t.mul(1.25)))
  const chop = sin(x.mul(5.2 / near).add(deep.mul(4)).add(t.mul(1.9))).mul(sin(x.mul(2.2 / near).sub(t.mul(1.3)).add(deep)))
  const across = here.x.sub(eye.x).sub(sky.at.x)
  const shine = smoothstep(0.35, 0.95, chop.mul(0.6).add(wave.mul(0.5))).mul(exp(across.mul(across).mul(-0.028)))
  const blue = mix(tintOf('#4fa8d8'), tintOf('#0f4f94'), smoothstep(0, 1.6, under)).mul(sky.sun.mul(0.72).add(0.3))
  const lit = blue.mul(wave.mul(0.13).add(chop.mul(0.09)).add(0.95)).add(vec3(1, 0.97, 0.88).mul(shine).mul(sky.sun).mul(1.1))
  const crest = smoothstep(0.93, 1, wave).mul(smoothstep(0.15, 0.6, chop)).add(smoothstep(0.06, 0, under.sub(0.02).abs()).mul(0.6))
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
  material.colorNode = mix(mix(lit, vec3(0.95, 0.99, 1), crest.mul(0.8)), sky.low, float(air * 0.8).mul(smoothstep(1.2, 0, under)))
  material.opacityNode = smoothstep(0, 0.03, under).mul(smoothstep(0.02, 0.12, land.tide))
  const mesh = new Mesh(new PlaneGeometry(CARD_W, CARD_H), material)
  mesh.renderOrder = layer
  scene.add(mesh)
  return mesh
}

/** Dust driven along the ground between two rows of country. */
function createDrift(scene: Scene, layer: number, thick: number) {
  const x = uv().x.mul(CARD_W)
  const down = uv().y.oneMinus()
  const run = sky.wind.mul(0.75)
  const tongues = curls(vec2(x.mul(0.35).sub(run), down.mul(3.1).add(layer * 40))).mul(curls(vec2(x.mul(0.9).sub(run.mul(1.7)), down.mul(7))))
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
  material.colorNode = mix(sky.haze, sky.low, exp(fromSun.mul(-0.25)))
  material.opacityNode = smoothstep(0.72, 1.7, tongues).mul(smoothstep(0, 0.5, down)).mul(smoothstep(1, 0.72, down)).mul(thick).mul(land.wind).mul(land.tide.oneMinus())
  const mesh = new Mesh(new PlaneGeometry(CARD_W, 2.6), material)
  mesh.renderOrder = layer
  scene.add(mesh)
  return mesh
}

/** A dust devil: a thin twisting column that wanders, leans, and thins out again. */
function createDevil(scene: Scene, layer: number) {
  const life = uniform(0)
  const seed = uniform(0)
  const [u, v] = [uv().x.sub(0.5), uv().y]
  const spin = sky.wind.mul(5)
  const bend = sin(v.mul(4.2).add(sky.wind.mul(1.1)).add(seed)).mul(v).mul(0.09)
  const wide = v.pow(1.7).mul(0.26).add(0.035)
  const off = u.sub(bend).div(wide)
  const rope = sin(v.mul(26).sub(spin.mul(1.6)).add(off.mul(2.6))).mul(0.22).add(sin(v.mul(11).sub(spin).add(off.mul(-3)).add(seed)).mul(0.2)).add(0.62)
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
  // Lit on the sun's side, like anything round.
  const lit = off.mul(sky.west.mul(2).sub(1)).mul(0.5).add(0.5)
  material.colorNode = mix(sky.haze.mul(0.72), sky.low, lit)
  material.opacityNode = smoothstep(1, 0.15, off.abs()).mul(rope).mul(smoothstep(1, 0.45, v)).mul(smoothstep(0, 0.02, v)).mul(life).mul(0.62)
  const mesh = new Mesh(new PlaneGeometry(2.6, 4.6), material)
  mesh.renderOrder = layer
  scene.add(mesh)
  return { mesh, life, seed }
}

/** The sky, the country behind the dock, the ends of the plot and the depth marks: all that is the same for every lease. Returns what has to follow the camera. */
export function buildScenery(scene: Scene) {
  const heaven = createSky()
  scene.add(heaven)

  // Three rows of country, each sliding slower than the one in front.
  const rows = [
    { k: 0.8, meshes: [
      createRow(scene, farCountry, { layer: 0.1, air: 0.42, foot: GROUND - 1.96 }), createLamps(scene, lights(FAR_DOCKS, GROUND - 1.9, { old: true }), 0.11),
      createSea(scene, { layer: 0.12, top: GROUND - 2.4, air: 0.6 }), createDrift(scene, 0.15, 0.5),
    ] },
    { k: 0.56, meshes: [
      createRow(scene, midCountry, { layer: 0.2, air: 0.17, foot: GROUND - 1.42 }), createLamps(scene, lights(MID_DOCKS, GROUND - 1.32), 0.21),
      createSea(scene, { layer: 0.22, top: GROUND - 1.74, air: 0.25 }), createDrift(scene, 0.25, 0.55),
    ] },
    { k: 0.26, meshes: [
      createRow(scene, nearCountry, { layer: 0.3, air: 0.02, foot: GROUND - 0.72 }), createLamps(scene, lights(NEAR_WELLS, GROUND - 0.6, { lamps: false }), 0.31), createSea(scene, { layer: 0.32, top: GROUND - 1.02, air: 0 }), createDrift(scene, 0.35, 0.4),
    ] },
  ]
  const devils = [{ k: 0.8, layer: 0.16, size: 0.62, row: -2, every: 47 }, { k: 0.56, layer: 0.26, size: 1, row: -1.5, every: 71 }].map((d, i) => ({ ...d, i, ...createDevil(scene, d.layer) }))
  const hours = createHours()

  // The ends of the lease.
  const post = sculpt(1.2, 2, 110, g => {
    line(g, INK, 0.16, [0.6, 0.6], [0.6, 2]); line(g, '#7d8c8a', 0.08, [0.6, 0.6], [0.6, 2])
    g.translate(0.6, 0.45); g.rotate(-0.05)
    box(g, INK, -0.52, -0.32, 1.04, 0.62, 0.05); box(g, slide(g, 0, -0.3, 0, 0.3, '#fff4dc', '#c4b294'), -0.47, -0.27, 0.94, 0.52, 0.03)
    g.fillStyle = '#2c2430'; g.font = '700 .19px ui-monospace, monospace'; g.textAlign = 'center'
    g.fillText('LEASE', 0, -0.04); g.fillText('ENDS', 0, 0.17)
  })
  for (const x of [-0.7, WORLD_W + 0.7]) scene.add(figure(post, 1.2, 2, x, -0.95, 3).mesh)

  // Off the plot nothing may be dug; brass marks on that rock measure the depth.
  const ruler = paint(0.6, 10, 32, g => { for (let i = 0; i < 10; i++) line(g, i ? '#8a7350' : '#e0b468', i ? 0.045 : 0.07, [0.06, i + 0.04], [i ? 0.22 : 0.5, i + 0.04]) })
  for (let y = 0; y < WORLD_H; y += 10) {
    for (const side of [-1, 1]) {
      const marks = card(ruler, 0.6, 10, side < 0 ? -0.36 : WORLD_W + 0.36, y + 5, 3)
      marks.scale.x = side
      marks.material.side = 2
      scene.add(marks)
    }
  }

  /** `plain` says what the endings, this one or the last, have made of the place; `playing` is false until the game first moves. */
  return (cx: number, cy: number, dt: number, plain: Plain, playing: boolean) => {
    const above = cy < 12
    heaven.visible = above
    for (const { meshes } of rows) for (const mesh of meshes) mesh.visible = above
    for (const { mesh } of devils) mesh.visible = above
    if (!above) return
    sky.wind.value += dt
    if (plain.hour) show(...plain.hour)
    else hours(playing ? plain.quiet ? 'hush' : 'morning' : 'dusk', dt)
    land.salt.value = plain.salt
    land.wells.value = plain.wells
    land.tide.value = plain.tide
    land.others.value = plain.quiet ? 0 : 1
    land.wind.value = plain.quiet ? 0 : 1
    heaven.position.set(cx, -cy, 0)
    const sink = cy - REST
    for (const { meshes, k } of rows) {
      const [card, ...over] = meshes
      card!.position.set(DOCK_X + (cx - DOCK_X) * k, GROUND - CARD_H / 2 - sink * k * 0.35, 0)
      for (const mesh of over) mesh.position.copy(card!.position)
      // The last one is the dust, a low strip along the ground.
      over.at(-1)!.position.y = card!.position.y + CARD_H / 2 - GROUND + k * 1.9
    }
    const t = sky.wind.value
    for (const { mesh, life, seed, k, size, row, every, i } of devils) {
      const n = Math.floor(t / every + i * 0.5)
      const at = (t / every + i * 0.5) % 1
      life.value = plain.quiet || plain.tide > 0.05 ? 0 : Math.max(0, Math.min(1, at * 6, (0.8 - at) * 5))
      seed.value = n * 1.7
      mesh.position.set(cx + ((n * 7.3 + i * 5) % 16) - 6 + at * 7 - (cx - DOCK_X) * (1 - k), -row + 2.2 * size - sink * k * 0.35, 0)
      mesh.scale.setScalar(size)
    }
  }
}
