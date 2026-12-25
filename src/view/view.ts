import { Color, OrthographicCamera, Scene, type Mesh, type MeshBasicNodeMaterial, type PlaneGeometry, type WebGPURenderer } from 'three/webgpu'
import { damp, lerp } from '../loop.ts'
import { settings } from '../settings.ts'
import { BOTTOM, DOCK_X, ORES, PART_IDS, PLACES, WORLD_W, oreById, placeIndexAt } from '../sim/content.ts'
import { drillSeconds, type Dive } from '../sim/dive.ts'
import type { GameEvent } from '../sim/events.ts'
import { atWheel } from '../sim/finale.ts'
import { WHEEL, fightIn, type Chamber, type Lease } from '../sim/lease.ts'
import { sightOf } from '../sim/rig.ts'
import { at, oreOf, solid, tileAt } from '../sim/world.ts'
import { createBell } from './bell.ts'
import { createField } from './field.ts'
import { BELOW, plainOf, shoot } from './film.ts'
import { createGrade, lightTint, shadowTint } from './grade.ts'
import { createKit, type Now } from './kit.ts'
import { aim, ambient, bite, bore, clock as time, createLight, lamp, pixel, scorch, star, survey, target } from './light.ts'
import { eye, gloom, kept, moodOf, rockColor, shardColor } from './mood.ts'
import { BONE, LAMP, hex, label, mixInk, sculpted } from './paint.ts'
import { createParticles } from './particles.ts'
import { onResize } from './renderer.ts'
import { createRock } from './rock.ts'
import { createRuins } from './ruins.ts'
import { buildScenery } from './scenery.ts'
import { createSlots } from './slots.ts'
import { createSonar } from './sonar.ts'
import { createTiles, looseOres } from './tiles.ts'

/** Tiles from the top of the screen to the bottom, and the most it ever becomes: big rooms need more. */
const TALL = 13.4
/** The same underground, by the level of the lamp: as long as little can be seen, the view stays close. */
const CLOSE = [10.2, 11.3, 12.2, 12.9, TALL] as const
/** How long found ore hangs in the air, and then how long it flies to the Bell. */
const HANG = 0.13
const FLIGHT = 0.24
const TALLEST = 17
/** The endings are filmed at this height. */
const FILM = 16
const WHITE = new Color(0xffffff)
/** One tile the way the drill points. */
const WAYS = { left: [-1, 0], right: [1, 0], down: [0, 1], up: [0, -1] } as const
/** Lamplight falls off long before the deeper sight levels do; past this it is the survey that shows the rock. */
const LAMP_LIMIT = 7

/** Everything that is the same for every lease: it is built once and stays, so signing a new one costs no carving and no compiling. */
function createStage(renderer: WebGPURenderer) {
  const scene = new Scene()
  scene.background = new Color(0x050308)
  const camera = new OrthographicCamera()
  camera.position.z = 10
  const field = createField(renderer)
  const light = createLight(field)
  const grade = createGrade(renderer)
  const particles = createParticles()
  const bell = createBell()
  const sonar = createSonar()
  const slideScenery = buildScenery(scene)
  createRock(renderer, scene, field)
  const ruins = createRuins(scene, field)
  const tiles = createTiles(scene, field)
  scene.add(particles.mesh, bell.group, sonar.mesh)
  const tools = createKit(scene, field, light, particles)
  const finds = tools.kit.stamps(looseOres(), { columns: ORES.length, max: 40, layer: 6.4 })
  return { finds, scene, camera, field, light, grade, particles, bell, sonar, slideScenery, ruins, tiles, tools, slots: createSlots(tools) }
}

/** Paints and compiles all the player has yet to meet, a little at a time, so that meeting it never holds the game up. */
async function rehearse(renderer: WebGPURenderer, { scene, camera, light, grade, slots }: ReturnType<typeof createStage>) {
  await light.prepare(renderer, camera)
  await grade.prepare(scene, camera, scene)
  for (const prepare of slots.preparations) {
    const known = new Set(scene.children)
    while (!prepare()) await sculpted()
    await sculpted()
    for (const added of scene.children.filter(o => !known.has(o))) await grade.prepare(added, camera, scene)
  }
}

/** Seconds a frame may take, and how long it has to take longer before the picture gets coarser. */
const SLOW = 0.021
const PATIENCE = 2
/**
 * Watches how long frames take. While most of them are slow it eases the work step by step; a step that bought nothing is taken back, and
 * that is the end of it. After a good while without trouble it tries a finer picture again, each time it was wrong four times later.
 */
function createPace(ease: (by: 1 | -1) => boolean) {
  let [time, before, gaps, calm, wait, tried, done] = [-1, 0, 0, 0, 12, false, false]
  let frames: number[] = []
  return (dt: number) => {
    // One long gap is a hidden tab or something loading. A slow card makes one after another.
    gaps = dt >= 0.1 ? gaps + 1 : 0
    if (done || gaps === 1) return
    time += dt
    // The first second after a start or a step does not count.
    if (time < 0) return
    frames.push(dt)
    if (time < PATIENCE) return
    // Without the longest tenth of them: a few long frames while something is being prepared say nothing about the card.
    const most = frames.sort((a, b) => a - b).slice(0, Math.ceil(frames.length * 0.9))
    const usual = most.reduce((sum, frame) => sum + frame, 0) / most.length
    calm = usual > SLOW ? 0 : calm + time
    time = 0
    frames = []
    if (before && usual > SLOW && usual > before * 0.92) {
      done = true
      ease(-1)
    } else if (usual > SLOW) {
      if (tried) wait *= 4
      tried = false
      // At the coarsest step there is nothing to compare with later.
      before = ease(1) ? usual : 0
      time = -1
    } else {
      before = 0
      tried = false
      if (calm < wait || !ease(-1)) return
      tried = true
      calm = 0
      time = -1
    }
  }
}
let stage: ReturnType<typeof createStage> | undefined

/** Shows one lease. It reads the lease and never writes to it; what happened comes in through `react`. */
export function createView(renderer: WebGPURenderer, lease: Lease) {
  const first = !stage
  stage ??= createStage(renderer)
  const { finds, scene, camera, field, light, grade, particles, bell, sonar, slideScenery, ruins, tiles, tools, slots } = stage
  const { chips, dust, sparks, flash, shake, emit } = tools.kit
  const d = lease.dive
  const { world, rig } = d
  let aspect = 1
  let tall = TALL
  /** Fits the camera to `tall`. */
  const zoom = () => {
    Object.assign(camera, { left: (-tall / 2) * aspect, right: (tall / 2) * aspect, top: tall / 2, bottom: -tall / 2 })
    camera.updateProjectionMatrix()
    pixel.value = tall / grade.rows()
  }
  const unhook = onResize((w, h) => {
    renderer.setSize(w, h)
    aspect = w / h
    light.resize(TALL * aspect, TALL)
    grade.resize(w, h)
    zoom()
  })
  field.load(world)
  ruins.load(lease.ruins)
  // Nothing of the last lease is left on this plot.
  scorch.value.set(0, -99, 1, 99)
  star.value.z = 0

  const pace = createPace(by => {
    const eased = grade.ease(by)
    zoom()
    return eased
  })
  if (first) void rehearse(renderer, stage)
  const cam = { x: d.x, y: d.y - 1 }
  /** How far the camera looks ahead of the Bell, and how fast it follows. Both change slowly, so turning round never swings the picture. */
  const lead = { x: 0, y: 0 }
  let quick = 4
  let reach = Math.min(LAMP_LIMIT, sightOf(rig).lamp)
  /** A front of light running out from something big that happened. */
  let wave: { x: number; y: number; r: number; reach: number; color: string; power: number } | undefined
  let place = placeIndexAt(d.y)
  /** 1 when the Bell has just crossed into another place, then down to 0. */
  let crossing = 0
  /** Ore on its way into the Bell. */
  const flying: { cell: number; x: number; y: number; t: number; turn: number }[] = []
  /** Finds that have been called by their name. */
  const named = new Set<string>()
  /** Seconds since the Bell was last hurt. */
  let sore = 9
  /** The whole picture gives way for a moment: along the drill when a tile breaks, towards you when a keeper is hit. */
  const recoil = { x: 0, y: 0, zoom: 0 }
  const floats: { mesh: Mesh<PlaneGeometry, MeshBasicNodeMaterial>; age: number }[] = []
  let settled = false
  /** An ending was on the screen a frame ago: from its last picture there is a cut, not a pan. */
  let filmed = false
  let changed = true
  let dustIn = 0
  let beat = 0
  let stand: Chamber | undefined
  let linger = 0
  /** On the title nothing has moved yet since this lease was shown. */
  const opened = lease.clock

  const spread = (n: number) => (Math.random() - 0.5) * n
  /** 0 to 1, another every frame; steady for players who want calm. */
  const flicker = () => settings.calm ? 0.5 : Math.random()
  /** Dust running along the floor to both sides. */
  const skim = (x: number, floor: number, n: number, speed: number) => {
    for (let i = 0; i < n; i++) {
      const way = Math.random() < 0.5 ? -1 : 1
      if (solid(tileAt(world, Math.floor(x) + way, Math.floor(floor - 0.5)))) continue
      emit({ kind: 'dust', x: x + way * 0.35, y: floor - 0.08, vx: way * speed * (0.4 + Math.random()), vy: -Math.random() * speed * 0.2, size: 0.2 + Math.random() * 0.3, life: 0.5 + Math.random() * 0.6, color: mixInk(rockColor(floor), BONE, 0.45) })
    }
  }
  const float = (text: string, color: string, x: number, y: number) => {
    const mesh = label(text, color, 0.46, x, y - floats.filter(f => f.age < 0.3).length * 0.56, 9)
    scene.add(mesh)
    floats.push({ mesh, age: 0 })
  }
  const dropFloat = () => {
    const { mesh } = floats.shift()!
    scene.remove(mesh)
    mesh.geometry.dispose()
    mesh.material.map?.dispose()
    mesh.material.dispose()
  }

  /** 0 to 1: how heavily the Bell works. A fast drill has no time for it. */
  const labour = (row: number) => settings.calm ? 0 : Math.max(0, Math.min(1, (drillSeconds(d, row) - 0.15) / 0.25))
  /** It leans on a tile without getting far into it. When that bursts it drops through, in this many seconds, and hits the ground. */
  const DROP = 0.11
  /** How far it leans on a tile at most, and so how deep it drops when that bursts. */
  const LEAN = 0.55
  const drop = { x: 0, y: 0, t: DROP }
  /** What it was drilling when the last picture was drawn. */
  let cutting: Dive['drill'] = null
  /** How far the drawn Bell is behind the real one. */
  const lag = () => {
    const [dx, dy] = pointing()
    const lean = d.drill && !d.drill.jets ? d.drill.t * LEAN * labour(d.drill.ty) : 0
    const left = 1 - (drop.t / DROP) ** 2
    return { x: drop.x * left + dx * lean, y: drop.y * left + dy * lean }
  }

  /** Which way the bit points. It stays up from the first push against a roof until the key is let go, also between two bites. */
  const pointing = () => WAYS[d.drill?.dir ?? (d.push?.dir === 'up' ? 'up' : d.aim === 'down' ? 'down' : d.facing < 0 ? 'left' : 'right')]

  const drawRig = (x: number, y: number, { dt, clock }: Now) => {
    const { loss, ride } = lease
    bell.refit(rig.levels)
    const { drill } = d
    const thrusting = d.thrusting && !loss && !ride
    bell.group.position.set(x, -y, 0)
    bell.group.visible = !loss || loss.moved
    // White for a blink when hurt, and then its outline blinks for as long as no creature can hurt it again.
    sore += dt
    bell.shine(!settings.calm && sore < 0.08 ? 0.4 : 0, !settings.calm && d.safe > 0 && Math.sin(clock * 50) > 0)
    if (d.safe > 0 && settings.calm) light.glow(x, y, 2.4, '#bfe8ff', 0.9)
    const [dx, dy] = pointing()
    const burn = bell.move({ facing: dx || d.facing, grounded: d.grounded, thrusting, drilling: !!drill, vx: d.vx, vy: d.vy }, Math.acos(dy), dt, clock)
    if (burn > 0.05) light.glow(x, y + 0.7, 2.6, '#ff8a3a', burn * (0.9 + flicker() * 0.25))

    const [px, py] = [x + dx * 0.8, y + dy * 0.8]
    if (drill) light.glow(px, py, 1.3, '#ffa040', 0.35 + flicker() * 0.4)

    dustIn -= dt
    if (dustIn > 0 || !dt || loss || ride) return
    dustIn = 0.028
    if (thrusting) {
      const nozzle = (Math.random() < 0.5 ? -0.3 : 0.27) * d.facing
      emit({ kind: 'spark', x: x + nozzle, y: y + 0.5, vx: spread(1.4), vy: 6 + Math.random() * 3, size: 0.06, life: 0.3, color: '#ff9a3d' })
      if (Math.random() < 0.6) emit({ kind: 'dust', x: x + nozzle, y: y + 0.85, vx: spread(1.6), vy: 3.4, size: 0.24, life: 0.8, color: '#a89890' })
      // Close to the ground the jets sweep it clean.
      const floor = [1, 2, 3].find(n => solid(tileAt(world, Math.floor(x), Math.floor(y) + n)))
      if (floor && Math.random() < 0.9 / floor) skim(x, Math.floor(y) + floor, 1, 5 - floor)
    }
    if (drill) {
      const ore = oreOf(tileAt(world, drill.tx, drill.ty))
      const color = ore && Math.random() < 0.5 ? hex(ore.color) : shardColor(drill.ty)
      // From a roof the rubble comes down on both sides of the Bell.
      for (let i = 0; i < 2; i++) emit({ kind: 'chip', x: px + spread(dy < 0 ? 0.9 : 0.4), y: py + spread(0.3), vx: -dx * 3 + spread(6), vy: dy < 0 ? Math.random() * 3 : -dy * 2 - Math.random() * 4.5, size: 0.05 + Math.random() * 0.1, life: 0.9, gravity: 20, color })
      sparks(px, py, '#ffb04a', 2, 5, 1.5)
      if (Math.random() < 0.6) dust(px, py, 1, 1.6, color)
    }
    if (d.grounded && !drill && Math.abs(d.vx) > 2 && Math.random() < 0.35) dust(x - d.facing * 0.4, y + 0.36, 1, 0.8, rockColor(y))
  }

  return {
    /** Light, scraps and shaking for whatever just happened. What only one creature, keeper or place does is up to its slot. */
    react(e: GameEvent) {
      slots.react(e)
      if (e.type === 'dug') {
        changed = true
        const ore = oreOf(e.tile)
        const [x, y] = [e.x + 0.5, e.y + 0.5]
        const stone = rockColor(e.y)
        // What a blast tears out flies away from it, all in one go.
        const { x: bx, y: by, z: wide, w: ago } = scorch.value
        if (ago < 0.05 && Math.hypot(x - bx, y - by) < wide + 1) {
          for (let i = 0; i < 3; i++) emit({ kind: 'chip', x: x + spread(0.5), y: y + spread(0.5), vx: (x - bx) * (3 + Math.random() * 4) + spread(3), vy: (y - by) * (3 + Math.random() * 4) - 2 + spread(3), gravity: 22, size: 0.16 + Math.random() * 0.26, life: 1.6 + Math.random() * 1.6, color: ore && i ? hex(ore.color) : shardColor(e.y) })
          return
        }
        // A crab digging out of sight gives nothing away.
        if (!world.seen[at(e.x, e.y)]) return
        for (let i = 0; i < 6; i++) chips(x, y, shardColor(e.y), 1, 4)
        dust(x, y + 0.1, 3, 3, mixInk(stone, BONE, 0.4))
        // The tile bursts into lumps, a big one, two smaller and crumbs, each from where it sat, and they lie about for a while.
        // Those from under the Bell fly up past it, or nobody would see them.
        const past = pointing()[1] > 0 ? 3.5 : 0
        for (const [i, size] of [0.42, 0.28, 0.25, 0.12, 0.1, 0.12, 0.09].entries()) {
          const a = (i + Math.random() * 0.5) * 0.9
          const [out, up] = [Math.cos(a), Math.sin(a)]
          emit({ kind: 'chip', x: x + out * 0.3, y: y + up * 0.3, vx: out * (3.5 + Math.random() * 2.5), vy: up * 3 - 3.5 - past - Math.random() * 2.5, gravity: 22, size, life: 2 + Math.random() * 1.6, color: shardColor(e.y) })
        }
        flash(x, y, 1.5, '#ffb468', 0.9, 0.16)
        // Crabs dig too, out of sight.
        if (Math.hypot(x - d.x, y - d.y) < 1.5) {
          shake(ore ? 0.14 : 0.08)
          // Only for what the Bell itself has drilled; and on the jets it does not lean, so there is nothing to drop from.
          if (cutting?.tx === e.x && cutting.ty === e.y) {
            const [dx, dy] = WAYS[cutting.dir]
            const heavy = cutting.jets ? 0 : cutting.t * labour(e.y) * LEAN
            Object.assign(recoil, { x: dx * 0.09, y: dy * 0.09 })
            if (heavy) Object.assign(drop, { x: dx * heavy, y: dy * heavy, t: 0 })
          }
        }
        if (!ore) return
        const color = hex(ore.color)
        chips(x, y, color, 7, 5)
        sparks(x, y, color, 16, 6, 2)
        flash(x, y, 3.4, color, 1.7, 0.45)
      }
      if (e.type === 'ore') {
        const { name, color } = oreById(e.ore)
        if (e.kept) {
          for (let i = 0; i < 3; i++) flying.push({ cell: ORES.findIndex(o => o.id === e.ore), x: e.x + 0.5 + (i - 1) * 0.55, y: e.y + 0.4 + spread(0.3), t: -((i * 2 + 1) % 3) * 0.08, turn: spread(2) })
          for (let i = 0; i < 9; i++) {
            const a = Math.random() * 6.28
            emit({ kind: 'spark', x: e.x + 0.5, y: e.y + 0.5, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, size: 0.06 + Math.random() * 0.04, life: 0.4 + Math.random() * 0.3, home: true, color: hex(color) })
          }
          // One name each: from then on the ore speaks for itself.
          if (!named.has(name)) float(name, hex(color), e.x + 0.5, e.y - 0.4)
          named.add(name)
        } else float(`Hold full: ${name} lost`, '#ff5d52', e.x + 0.5, e.y - 0.4)
      }
      if (e.type === 'money') float(`+$${e.amount}`, '#fff3b0', e.x, e.y - 1)
      if (e.type === 'docked' && e.sale) float(`+$${e.sale.toLocaleString('en-US')}`, LAMP, d.x, d.y - 1)
      if (e.type === 'landed' && e.speed > 3) {
        shake(e.speed * 0.03)
        skim(d.x, d.y + 0.45, Math.round(e.speed * 2.2), e.speed * 0.4)
        // Down a shaft the dust has nowhere to go but up its walls, and grit comes off them.
        for (const side of [-1, 1]) if (solid(tileAt(world, Math.floor(d.x) + side, Math.floor(d.y)))) for (let i = 0; i < e.speed; i++) {
          const x = Math.floor(d.x) + 0.5 + side * (0.36 + Math.random() * 0.1)
          emit({ kind: 'dust', x, y: d.y + 0.35 - Math.random() * 0.3, vx: -side * Math.random() * 0.5, vy: -(2.5 + Math.random() * 0.7 * e.speed), size: 0.3 + Math.random() * 0.3, life: 0.5 + Math.random() * 0.5, color: mixInk(rockColor(d.y), BONE, 0.5) })
          if (i % 3 === 0) emit({ kind: 'chip', x, y: d.y - 0.6 - Math.random() * 1.5, vx: -side * Math.random() * 1.5, vy: 0, gravity: 18, size: 0.05 + Math.random() * 0.07, life: 0.9, color: shardColor(d.y) })
        }
        recoil.y = Math.min(0.32, e.speed * 0.022)
        if (e.speed > 7) chips(d.x, d.y + 0.35, rockColor(d.y + 1), Math.round(e.speed), 3)
      }
      // Pressure and standing in brine hurt a little at every step: the gauge shows those.
      if (e.type === 'hurt' && e.amount >= 1) {
        shake(Math.min(0.9, 0.3 + e.amount / 40))
        sore = 0
        float(`-${Math.ceil(e.amount)}`, '#ff5d52', d.x, d.y - 0.8)
      }
      if (e.type === 'blast') {
        const { x, y, radius } = e
        scorch.value.set(x, y, radius, 0)
        shake(0.8)
        flash(x, y, radius * 5, '#ffb060', 2.6, 0.5)
        flash(x, y, radius * 1.6, '#fff0d0', 4, 0.12)
        sparks(x, y, '#ffb45a', 70, 14, 2)
        chips(x, y, rockColor(y), 40, 11)
        wave = { x, y, r: 0.5, reach: radius * 6, color: '#ff9a4a', power: 0.8 }
        // Smoke first, so that the fire is in front of it: it is in no hurry and stays when the fire is gone.
        for (let i = 0; i < 26; i++) {
          const [a, far] = [Math.random() * 6.28, Math.sqrt(Math.random()) * radius]
          emit({ kind: 'dust', x: x + Math.cos(a) * far * 0.6, y: y + Math.sin(a) * far * 0.6, vx: Math.cos(a) * far * 2.2, vy: Math.sin(a) * far * 2.2, size: 0.5 + Math.random() * 0.6, life: 1.4 + Math.random() * 1.8, gravity: -0.8, color: i % 3 ? '#4a3a38' : '#7a6258' })
        }
        // It cools from pale to red, as the palest puffs go first.
        for (let i = 0; i < 54; i++) {
          const [a, far] = [Math.random() * 6.28, Math.sqrt(Math.random()) * radius]
          emit({ kind: 'dust', x: x + Math.cos(a) * far * 0.3, y: y + Math.sin(a) * far * 0.3, vx: Math.cos(a) * far * 5, vy: Math.sin(a) * far * 5, size: 0.5 + Math.random() * 0.5, life: 0.22 + (i % 3) * 0.16 + Math.random() * 0.2, color: ['#ffd890', '#ff8a2a', '#d8441a'][i % 3]! })
        }
        // Embers hang about after the bang.
        for (let i = 0; i < 24; i++) emit({ kind: 'spark', x: x + spread(radius * 1.6), y: y + spread(radius * 1.6), vx: spread(2), vy: spread(2), size: 0.035, life: 1 + Math.random() * 1.6, gravity: -0.7, color: '#ff8a3a' })
      }
      if ((e.type === 'store' && e.store === 'prop') || (e.type === 'dust' && e.cue === 'fell')) changed = true
      const part = e.type === 'bought' && PART_IDS.find(id => id === e.what)
      if (part) {
        const [dx, dy] = bell.spot(part)
        const [x, y] = [d.x + dx * d.facing, d.y + dy]
        sparks(x, y, '#ffe0a0', 26, 3.5, 1.5)
        flash(x, y, 2.4, LAMP, 1.6, 0.9)
        for (let i = 0; i < 10; i++) emit({ kind: 'spark', x: x + spread(0.5), y: y + spread(0.4), vx: spread(0.6), vy: -0.4 - Math.random() * 0.8, size: 0.04, life: 0.8 + Math.random(), color: '#fff3d0' })
      }
      if (e.type === 'creature' && e.cue === 'die') chips(e.x, e.y, '#f0cfc4', 14, 6)
      if (e.type === 'lost' && e.kind === 'wrecked') {
        shake(1)
        chips(d.x, d.y, BONE, 40, 9)
        flash(d.x, d.y, 8, '#ff9a4a', 3, 0.8)
      }
      if (e.type === 'keeper') {
        if (e.cue === 'slam') dust(e.x, e.y, 24, 8, rockColor(e.y))
        if (e.cue === 'slam' || e.cue === 'letgo' || e.cue === 'bite') shake(e.cue === 'letgo' ? 1 : 0.7)
        if (e.cue === 'hit') {
          chips(e.x, e.y, '#ff6f7a', 16, 8)
          sparks(e.x, e.y, '#fff0d0', 22, 10, 2)
          flash(e.x, e.y, 1.6, '#ffd0b0', 0.35, 0.1)
          for (let i = 0; i < 8; i++) emit({ kind: 'chip', x: e.x + spread(0.8), y: e.y, vx: spread(9), vy: -4 - Math.random() * 5, gravity: 22, size: 0.18 + Math.random() * 0.17, life: 1.4 + Math.random(), color: i % 2 ? '#e8707a' : '#f0cfc4' })
          shake(0.3)
          recoil.zoom = 0.025
        }
        if (e.cue === 'clash') sparks(e.x, e.y, '#ffe0a0', 14, 7, 2)
      }
      if (e.type === 'hatch') shake(e.cue === 'opens' ? 0.7 : 0.35)
      if (e.type === 'hatch' && e.cue === 'opens') {
        // Nobody dug it, and yet the ground has changed.
        changed = true
        for (const side of [-1, 0, 1]) {
          chips(e.x + side, e.y + 0.4, '#8fb0ac', 10, 5)
          dust(e.x + side, e.y + 0.2, 8, 3, '#6f8684')
        }
      }
    },
    /** The stage stays for the next lease; only what belongs to this one goes. */
    dispose() {
      unhook()
      while (floats.length) dropFloat()
      particles.clear()
      tools.clear()
    },

    /** `alpha` blends the last two simulation steps; `still` means nothing moves this frame. */
    render(alpha: number, dt: number, still: boolean) {
      pace(dt)
      const { ride, loss, clock } = lease
      const film = shoot(lease)
      const [dx, dy] = pointing()
      const step = still ? 0 : dt
      cutting = d.drill && { ...d.drill }
      const falling = drop.t < DROP
      drop.t = Math.min(DROP, drop.t + step)
      if (falling && drop.t === DROP && drop.y > 0 && d.grounded) {
        bell.thud()
        recoil.y = Math.max(recoil.y, 0.12)
      }
      const behind = lag()
      const real = film?.bell ?? { x: lerp(d.px, d.x, alpha), y: lerp(d.py, d.y, alpha) }
      const { x, y } = film ? real : { x: real.x - behind.x, y: real.y - behind.y }
      const awake = fightIn(lease)
      stand = awake ?? stand
      // A beaten keeper gets two more seconds on stage, unless the Bell drops out of its chamber.
      linger = awake ? 2 : stand?.keeper.beaten && y < stand.floor + 3 ? linger - step : 0
      const fight = linger > 0 ? stand : undefined
      const far = settings.calm ? 0.5 : 1
      lead.x = damp(lead.x, ride || (d.drill && dy) ? 0 : (d.facing * 0.5 + d.vx * 0.35) * far, 1.8, dt)
      lead.y = damp(lead.y, ride ? 0 : d.drill ? dy * 1.5 * far : Math.max(-2.5, Math.min(3.4, d.vy * 0.4)) * far, 2.2, dt)
      const under = placeIndexAt(y)
      if (under !== place && !crossing && !ride && !loss && !film) {
        crossing = 1
        const color = `#${moodOf(under).edge.getHexString()}`
        wave = { x, y, r: 0.5, reach: 17, color, power: 1.1 }
        for (let i = 0; i < 20; i++) dust(x + spread(7), PLACES[Math.max(under, place)]!.from, 1, 0.8, rockColor(y))
      }
      place = under
      crossing = Math.max(0, crossing - dt * 0.4)
      const pan = settled && !(filmed && !film) ? dt : Infinity
      filmed = !!film
      // A chamber fits on the screen with its walls, and the works below the last lid get air around them.
      const room = film ? FILM : fight ? Math.max(fight.floor - fight.top + 4.6, (fight.right - fight.left + 3) / aspect) : y > BOTTOM + 2 ? 16 : crossing > 0.3 && !settings.calm ? TALL + 1.6 : 0
      // A pipe is no hall; and calm screens keep one height.
      const hall = settings.calm || !!ride || lease.ruins.some(r => Math.min(r.w, r.h) > 2 && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h)
      const wanted = room ? Math.max(TALL, Math.min(TALLEST, room)) : y < 1.5 || hall ? TALL : CLOSE[rig.levels.sight]!
      if (Math.abs(wanted - tall) > 0.001) {
        tall = damp(tall, wanted, 1.6, pan)
        zoom()
      }
      const halfW = (tall / 2) * aspect
      // The choice is made in front of the wheel itself.
      const steering = atWheel(lease) || (lease.finale.stage === 'wheel' && !!lease.finale.ending)
      const min = halfW - 2.5
      const max = WORLD_W + 2.5 - halfW
      // A held picture is reached gently; the Bell itself is kept up with. A film is cut to the camera, which only has to get into step.
      quick = film ? 2.5 + film.t * 9 : ride ? 14 : damp(Math.min(quick, 14), fight ? 3 : 8, 2, dt)
      // In a fight the camera holds the chamber: its ends and the keeper stay on screen, its floor above the gauges.
      const goalX = film ? film.x : steering ? WHEEL.x : fight ? lerp((fight.left + fight.right) / 2, x, 0.3) : real.x + lead.x
      const goalY = film ? film.row : steering ? BELOW : fight ? lerp(fight.floor + 2.4 - tall / 2, y, 0.15) : real.y + lead.y - 2.1 * Math.max(0, Math.min(1, 1.2 - y * 0.4))
      cam.x = damp(cam.x, max > min ? Math.max(min, Math.min(max, goalX)) : DOCK_X, quick, pan)
      // The camera waits while the Bell drops through a tile, or the drop would not show: the deeper the drop, the more.
      cam.y = damp(cam.y, goalY, quick, falling ? Math.min(pan, 1) * (1 - Math.abs(drop.y) / LEAN) : pan)
      const shaking = tools.settle(dt)
      const give = settings.shake && !settings.calm ? 1 : 0
      camera.position.x = cam.x + Math.sin(clock * 71) * shaking * 0.4 + recoil.x * give
      camera.position.y = -cam.y + Math.sin(clock * 83 + 1) * shaking * 0.4 - recoil.y * give
      camera.zoom = 1 + recoil.zoom * give
      camera.updateProjectionMatrix()
      recoil.x = damp(recoil.x, 0, 14, dt)
      recoil.y = damp(recoil.y, 0, 14, dt)
      recoil.zoom = damp(recoil.zoom, 0, 9, dt)

      const fresh = field.sync(changed, x, y, dt)
      if (changed || fresh) tiles.rebuild(lease)
      changed = false

      beat += settings.calm ? step * 0.3 : step
      const { lamp: sight } = sightOf(rig)
      // A better lamp warms up instead of switching over.
      reach = damp(reach, Math.min(LAMP_LIMIT, sight), 1.6, dt)
      const unsteady = 1 + Math.sin(beat * 13) * 0.02 + Math.sin(beat * 31.7) * 0.015
      // At a border the lamp draws breath, and the new place shows itself by its own light first.
      lamp.value.set(x, y - 0.1, reach, loss && !loss.moved ? 0 : unsteady * (1 - 0.55 * Math.sin(crossing * Math.PI) ** 2))
      const slide = settled ? 1 - Math.exp(-2.5 * dt) : 1
      settled = true
      survey.value = lerp(survey.value, sight === Infinity && !film ? 1 : 0, slide)
      const [ax, ay] = dy ? [0, dy] : [dx * 0.99, 0.12]
      aim.value.set(damp(aim.value.x, ax, 9, dt), damp(aim.value.y, ay, 9, dt))
      // The hole opens just ahead of the hull, so the bit is always seen to do the work.
      if (d.drill) {
        const { fromX, fromY, toX, toY, t } = d.drill
        bite.value.set(dx ? fromX : toX, dy ? fromY : toY, dx ? x + dx * 0.08 : toX, dy ? y + dy * 0.1 : toY)
        bore.value.set(0.47 + t * 0.04, 0.08 + t * 0.26)
        target.value.set(x + dx * 0.74, y + dy * 0.74, damp(target.value.z, 0.35 + t * 0.65, 14, dt))
      } else {
        bite.value.set(0, -99, 0, -99)
        target.value.set(0, -99, 0)
      }
      star.value.set(fight ? fight.keeper.x : x, fight ? fight.keeper.y : y, damp(star.value.z, fight && !fight.keeper.beaten ? 1 : 0, 1.5, dt))
      time.value = beat
      scorch.value.w += step
      eye.value.set(cam.x, cam.y)
      const mood = moodOf(placeIndexAt(cam.y))
      ambient.value.lerp(mood.ambient, slide)
      shadowTint.value.lerp(mood.shadow, slide)
      lightTint.value.lerp(mood.light, slide)
      kept.value = lerp(kept.value, mood.kept / 1.7, slide)
      gloom.value = lerp(gloom.value, mood.gloom, slide)
      // Over open water the light is white.
      const plain = plainOf(lease)
      lightTint.value.lerp(WHITE, plain.tide)

      const now: Now = { lease, fight, clock: beat, dt: step, row: cam.y, bell: { x, y }, chance: perSecond => Math.random() < perSecond * step }
      slideScenery(cam.x, cam.y, dt, plain, clock > opened)
      tiles.shine(light, cam.y - tall / 2, cam.y + tall / 2, beat)
      slots.draw(now)
      drawRig(x, y, now)
      for (const f of [...flying]) {
        f.t += step
        if (f.t < 0) continue
        const k = Math.min(1, Math.max(0, f.t - HANG) / FLIGHT)
        const up = Math.min(1, f.t / HANG)
        const [hx, hy] = bell.spot('hold')
        const size = 0.62 * up * (1 - k * 0.45)
        finds.put(lerp(f.x, x + hx * d.facing, k * k), lerp(f.y - 0.45 * up, y + hy, k * k) - Math.sin(k * Math.PI) * 0.35, size, size, { cell: f.cell, turn: f.turn * (1 - k), glow: 1.5 })
        if (k < 1) continue
        flying.splice(flying.indexOf(f), 1)
        bell.feed()
      }
      tools.fade(dt)
      tools.flush()
      // The tile being bitten already has room for rubble to fall through.
      particles.update(dt, x, y, (px, py) => {
        const [tx, ty] = [Math.floor(px), Math.floor(py)]
        return solid(tileAt(world, tx, ty)) && !(d.drill?.tx === tx && d.drill.ty === ty)
      })
      const ping = d.pings[0]
      sonar.mesh.visible = !!ping
      if (wave) {
        light.wave(wave.x, wave.y, wave.r, wave.color, wave.power * (settings.calm ? 0.4 : 1) * (1 - wave.r / wave.reach))
        wave.r += dt * 15
        if (wave.r > wave.reach) wave = undefined
      }
      if (ping) {
        const strength = Math.min(1, (1 - ping.r / ping.max) * 2)
        sonar.at.set(ping.x, ping.y, ping.r)
        sonar.mesh.position.set(ping.x, -ping.y, 0)
        sonar.strength.value = strength
        light.wave(ping.x, ping.y, ping.r, '#61cbbf', strength)
      }
      for (const f of floats) {
        f.age += dt
        if (settings.calm) continue
        f.mesh.position.y += dt * 1.1
        f.mesh.scale.setScalar(Math.min(1, 0.6 + f.age * 5))
      }
      while (floats[0] && floats[0].age > 1.2) dropFloat()
      light.render(renderer, camera, cam.y - tall / 2)
      grade.render(scene, camera)
    },
  }
}
export type View = ReturnType<typeof createView>
