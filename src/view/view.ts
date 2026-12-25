import { Color, OrthographicCamera, Scene, type Mesh, type MeshBasicNodeMaterial, type PlaneGeometry, type WebGPURenderer } from 'three/webgpu'
import { damp, lerp } from '../loop.ts'
import { settings } from '../settings.ts'
import { BOTTOM, DOCK_X, PART_IDS, PLACES, WORLD_W, oreById, placeIndexAt } from '../sim/content.ts'
import type { GameEvent } from '../sim/events.ts'
import { fightIn, type Chamber, type Lease } from '../sim/lease.ts'
import { sightOf } from '../sim/rig.ts'
import { oreOf, solid, tileAt } from '../sim/world.ts'
import { createBell } from './bell.ts'
import { createField } from './field.ts'
import { plainOf, shoot } from './film.ts'
import { createGrade, lightTint, shadowTint } from './grade.ts'
import { createKit, type Now } from './kit.ts'
import { aim, ambient, bite, clock as time, createLight, lamp, pixel, survey } from './light.ts'
import { eye, moodOf, rockColor } from './mood.ts'
import { BONE, LAMP, hex, label, sculpted } from './paint.ts'
import { createParticles } from './particles.ts'
import { onResize } from './renderer.ts'
import { createRock } from './rock.ts'
import { createRuins } from './ruins.ts'
import { buildScenery } from './scenery.ts'
import { createSlots } from './slots.ts'
import { createSonar } from './sonar.ts'
import { createTiles } from './tiles.ts'

/** Tiles from the top of the screen to the bottom, and the most it ever becomes: big rooms need more. */
const TALL = 13.4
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
  return { scene, camera, field, light, grade, particles, bell, sonar, slideScenery, ruins, tiles, tools, slots: createSlots(tools) }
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
/** Watches how long frames take. While they stay slow it eases the work step by step; a step that bought nothing is taken back, and that is the end of it. */
function createPace(ease: (by: 1 | -1) => boolean) {
  let [time, frames, before, gaps, done] = [-1, 0, 0, 0, false]
  return (dt: number) => {
    // One long gap is a hidden tab or something loading. A slow card makes one after another.
    gaps = dt >= 0.1 ? gaps + 1 : 0
    if (done || gaps === 1) return
    time += dt
    // The first second after a start or a step does not count.
    if (time < 0) return
    frames++
    if (time < PATIENCE) return
    const mean = time / frames
    time = frames = 0
    if (before && mean > before * 0.92) {
      done = true
      ease(-1)
    } else if (mean > SLOW) {
      before = mean
      time = -1
      done = !ease(1)
    } else before = 0
  }
}
let stage: ReturnType<typeof createStage> | undefined

/** Shows one lease. It reads the lease and never writes to it; what happened comes in through `react`. */
export function createView(renderer: WebGPURenderer, lease: Lease) {
  const first = !stage
  stage ??= createStage(renderer)
  const { scene, camera, field, light, grade, particles, bell, sonar, slideScenery, ruins, tiles, tools, slots } = stage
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
      emit({ kind: 'dust', x: x + way * 0.35, y: floor - 0.08, vx: way * speed * (0.4 + Math.random()), vy: -Math.random() * speed * 0.2, size: 0.18 + Math.random() * 0.25, life: 0.5 + Math.random() * 0.6, color: rockColor(floor) })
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

  /** Which way the bit points. It stays up from the first push against a roof until the key is let go, also between two bites. */
  const pointing = () => WAYS[d.drill?.dir ?? (d.push?.dir === 'up' ? 'up' : d.aim === 'down' ? 'down' : d.facing < 0 ? 'left' : 'right')]

  const drawRig = (x: number, y: number, { dt, clock }: Now) => {
    const { loss, ride } = lease
    bell.refit(rig.levels)
    const { drill } = d
    const thrusting = d.thrusting && !loss && !ride
    bell.group.position.set(x, -y, 0)
    // Blinks while a creature cannot hurt it again, or glows for players who want calm.
    bell.group.visible = (!loss || loss.moved) && !(d.safe > 0 && !settings.calm && clock % 0.16 < 0.06)
    if (d.safe > 0 && settings.calm) light.glow(x, y, 2.4, '#bfe8ff', 0.9)
    const [dx, dy] = pointing()
    const burn = bell.move({ facing: dx || d.facing, grounded: d.grounded, thrusting, drilling: !!drill, vx: d.vx, vy: d.vy }, Math.acos(dy), dt, clock)
    if (burn > 0.05) light.glow(x, y + 0.7, 2.6, '#ff8a3a', burn * (0.9 + flicker() * 0.25))

    const [px, py] = [x + dx * 0.55, y + dy * 0.55]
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
      const color = ore && Math.random() < 0.5 ? hex(ore.color) : rockColor(drill.ty)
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
        chips(x, y, rockColor(e.y), ore ? 8 : 13, 4)
        dust(x, y + 0.1, 5, 2.4, rockColor(e.y))
        // Crabs dig too, out of sight.
        if (Math.hypot(x - d.x, y - d.y) < 3) shake(ore ? 0.14 : 0.06)
        if (!ore) return
        const color = hex(ore.color)
        chips(x, y, color, 7, 5)
        sparks(x, y, color, 16, 6, 2)
        flash(x, y, 3.4, color, 1.7, 0.45)
      }
      if (e.type === 'ore') {
        const { name, color } = oreById(e.ore)
        if (e.kept) {
          bell.feed()
          for (let i = 0; i < 18; i++) {
            const a = Math.random() * 6.28
            emit({ kind: 'spark', x: e.x + 0.5, y: e.y + 0.5, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, size: 0.08 + Math.random() * 0.05, life: 0.4 + Math.random() * 0.3, home: true, color: hex(color) })
          }
        }
        float(e.kept ? `+${name}` : `Hold full: ${name} lost`, e.kept ? hex(color) : '#ff5d52', e.x + 0.5, e.y - 0.4)
      }
      if (e.type === 'money') float(`+$${e.amount}`, '#fff3b0', e.x, e.y - 1)
      if (e.type === 'docked' && e.sale) float(`+$${e.sale.toLocaleString('en-US')}`, LAMP, d.x, d.y - 1)
      if (e.type === 'landed' && e.speed > 3) {
        shake(e.speed * 0.03)
        skim(d.x, d.y + 0.45, Math.round(e.speed * 1.5), e.speed * 0.4)
        if (e.speed > 7) chips(d.x, d.y + 0.35, rockColor(d.y + 1), Math.round(e.speed), 3)
      }
      // Pressure and standing in brine hurt a little at every step: the gauge shows those.
      if (e.type === 'hurt' && e.amount >= 1) {
        shake(Math.min(0.9, 0.3 + e.amount / 40))
        float(`-${Math.ceil(e.amount)} hull`, '#ff5d52', d.x, d.y - 0.8)
      }
      if (e.type === 'blast') {
        const { x, y, radius } = e
        shake(0.8)
        flash(x, y, radius * 6, '#ffb060', 5, 0.7)
        sparks(x, y, '#ffb45a', 70, 14, 2)
        chips(x, y, rockColor(y), 40, 11)
        wave = { x, y, r: 0.5, reach: radius * 6, color: '#ff9a4a', power: 1.6 }
        for (let i = 0; i < 46; i++) {
          const a = Math.random() * 6.28
          const speed = radius * (1 + Math.random() * 3)
          emit({ kind: 'dust', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, size: 0.3 + Math.random() * 0.6, life: 0.7 + Math.random() * 1.6, gravity: -0.8, color: i % 4 ? '#6a5048' : '#ff9a4a' })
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
        if (e.cue === 'hit') chips(e.x, e.y, '#ff6f7a', 14, 7)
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
      const { x, y } = film?.bell ?? { x: lerp(d.px, d.x, alpha), y: lerp(d.py, d.y, alpha) }
      const [dx, dy] = pointing()
      const step = still ? 0 : dt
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
      const wanted = Math.max(TALL, Math.min(TALLEST, room))
      if (Math.abs(wanted - tall) > 0.001) {
        tall = damp(tall, wanted, 1.6, pan)
        zoom()
      }
      const halfW = (tall / 2) * aspect
      const min = halfW - 2.5
      const max = WORLD_W + 2.5 - halfW
      // A held picture is reached gently; the Bell itself is kept up with. A film is cut to the camera, which only has to get into step.
      quick = film ? 2.5 + film.t * 9 : ride ? 14 : damp(Math.min(quick, 14), fight ? 3 : 8, 2, dt)
      // In a fight the camera holds the chamber: its ends and the keeper stay on screen, its floor above the gauges.
      const goalX = film ? film.x : fight ? lerp((fight.left + fight.right) / 2, x, 0.3) : x + lead.x
      const goalY = film ? film.row : fight ? lerp(fight.floor + 2.4 - tall / 2, y, 0.15) : y + lead.y - 2.1 * Math.max(0, Math.min(1, 1.2 - y * 0.4))
      cam.x = damp(cam.x, max > min ? Math.max(min, Math.min(max, goalX)) : DOCK_X, quick, pan)
      cam.y = damp(cam.y, goalY, quick, pan)
      const shaking = tools.settle(dt)
      camera.position.x = cam.x + Math.sin(clock * 71) * shaking * 0.4
      camera.position.y = -cam.y + Math.sin(clock * 83 + 1) * shaking * 0.4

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
      if (d.drill) bite.value.set(x + dx * 0.08, y + dy * 0.1, 0.47)
      else bite.value.set(0, -99, 0.01)
      time.value = beat
      eye.value.set(cam.x, cam.y)
      const mood = moodOf(placeIndexAt(cam.y))
      ambient.value.lerp(mood.ambient, slide)
      shadowTint.value.lerp(mood.shadow, slide)
      lightTint.value.lerp(mood.light, slide)
      // Over open water the light is white.
      const plain = plainOf(lease)
      lightTint.value.lerp(WHITE, plain.tide)

      const now: Now = { lease, fight, clock: beat, dt: step, row: cam.y, bell: { x, y }, chance: perSecond => Math.random() < perSecond * step }
      slideScenery(cam.x, cam.y, dt, plain, clock > opened)
      tiles.shine(light, cam.y - tall / 2, cam.y + tall / 2, beat)
      slots.draw(now)
      drawRig(x, y, now)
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
