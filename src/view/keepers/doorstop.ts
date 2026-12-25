import { damp } from '../../loop.ts'
import type { Doorstop } from '../../sim/keepers/doorstop.ts'
import { INK, disc, mixInk, slide, type Pen, type Spot } from '../paint.ts'
import type { KeeperSlot } from '../slots.ts'
import { createEye } from './eye.ts'
import { createPuppet, createSpring, curve, groove, joint, knee, mark, shape, type Joint, type Part } from './puppet.ts'

/**
 * HOW TO DRAW A NEW THING. The Doorstop is the worked example; everything else in `keepers/` and `creatures/` works the same.
 *
 * 1. A file exports one slot, `const thing: KeeperSlot<Thing> = kit => { ...build...; return { draw, react } }`, and `slots.ts`
 *    lists it. The function runs once per page, so nothing in it may depend on a lease; `draw` gets the state in every frame.
 *    Read that state from `src/sim`, never write to it. Do not keep your own clocks for what the state already times.
 * 2. Paint each part once with `sculpt(w, h, pxPerTile, draw, shine?)`: a canvas in tile units, (0,0) at the top left. The relief
 *    is worked out from the painting: patches of colour swell, INK sinks. Give every part an ink outline (`outline`) and a light
 *    upper left (`slide`, `ball`). `shine` paints in white what gives light of its own. 100 to 130 pixels per tile is plenty.
 * 3. A thing of few parts: `figure(art, w, h, x, y, layer)` makes a lit mesh. Nest figures in `Group`s, add the root to `kit.group`,
 *    and move them in `draw`. Its uniforms: `glow` (own light), `flash` (white hit), `fade`, and `wear(art)` swaps the painting.
 *    The simulation counts y DOWN, three.js counts it up: place things at `(x, -y)`, and turn them by minus the simulated angle.
 * 4. A thing with joints, like this one: `createPuppet` (`puppet.ts`) paints all parts on one sheet and draws them in one call.
 *    `joint` hangs a place on another, `put` a part on it, `span` a bone between two spots. All in tile space, y down.
 *    More than a handful of the same (drops, rivets, rings)? `kit.stamps`, and `put` them every frame, back to front.
 * 5. Light: `kit.glow(x, y, radius, colour, power)` every frame it should shine. `kit.flash` dies away by itself.
 *    Particles: `kit.emit`, `dust`, `chips`, `sparks`; in `draw` only behind `now.chance(perSecond)`.
 * 6. Drive poses with `damp(value, goal, rate, dt)` towards one pose per `mode`, so every state has its own outline.
 *
 * Layers: rock 1, tiles 2, station 4, things that lie about 4.5, keepers and creatures 5 to 5.7, bit 5.9, particles 5.95,
 * the Bell 6 to 6.2, sonar 8, numbers 9. Nothing alive goes over the Bell.
 * Already done for every keeper by `view.ts`: pink scraps on `hit`, sparks on `clash`, shaking on `slam`, `bite` and `letgo`.
 * The rules of the game's language: the eye turns amber before an attack (`eye.ts`), pink is the only thing worth drilling.
 */

const SHELL = '#e4d4b8'
const SHADE = '#6a5058'
const HIDE = '#6a4a50'
const FLESH = '#ff6f94'
const PALE = mixInk(SHELL, '#ffffff', 0.55)

const bone = (g: Pen, y0: number, y1: number) => slide(g, -0.2, y0, 0.15, y1, PALE, SHELL, mixInk(SHELL, SHADE, 0.55), SHADE)
const hide = (g: Pen, y0: number, y1: number, dim = 0) => slide(g, 0, y0, 0, y1, ...['#a87c7a', HIDE, mixInk(HIDE, INK, 0.55)].map(c => mixInk(c, '#2a1a26', dim)))
const fang = (g: Pen, x: number, y: number, tip: number) => shape(g, slide(g, x - 0.05, y, x + 0.06, y, '#fffaf0', '#c0a890'), 0.022, [x - 0.09, y], [x - 0.05, y + tip * 0.6], [x + 0.03, y + tip * 1.25], [x + 0.07, y + tip * 0.5], [x + 0.08, y])

/** A back plate standing on its hinge, keeled and ringed like horn. `lost` is how much of its top has broken away. */
const plate = (cracked: boolean, lost: number): Part => ({
  at: [0, 0.5],
  draw(g) {
    const top = -0.98 * (1 - lost)
    const crown: Spot[] = lost ? [[-0.36, top], [-0.2, top + 0.16], [-0.08, top - 0.05], [0.08, top + 0.14], [0.2, top - 0.02], [0.4, top + 0.1]] : [[-0.4, -0.72], [-0.2, -0.95], [0.06, -1.06], [0.2, -0.94], [0.4, -0.7]]
    shape(g, bone(g, -0.95, 0.1), 0.045, [-0.34, 0.16], [-0.5, -0.3], ...crown, [0.5, -0.3], [0.34, 0.16])
    g.save()
    g.clip()
    for (const k of [0.78, 0.56, 0.36]) groove(g, mixInk(SHADE, INK, 0.4), PALE, 0.03, [-0.5 * k - 0.04, 0.1], [-0.52 * k, -0.6 * k], [0, -1.12 * k], [0.52 * k, -0.6 * k], [0.5 * k + 0.04, 0.1])
    // The keel down its middle catches the light.
    curve(g, PALE, 0.05, [-0.02, -0.9], [-0.05, -0.4], [-0.02, 0.05])
    if (cracked) {
      curve(g, INK, 0.085, [0.12, -1.05], [0.02, -0.78], [0.16, -0.6], [0, -0.4], [0.1, -0.2])
      curve(g, INK, 0.06, [0.1, -0.62], [0.26, -0.5], [0.42, -0.52])
      curve(g, INK, 0.05, [0.04, -0.42], [-0.16, -0.36], [-0.24, -0.2])
    }
    g.restore()
  },
})

/** Legs come twice: the far pair is painted in shadow. */
const thigh = (dim: number): Part => ({ at: [-0.2, 0], zoom: 1.4, draw(g) { shape(g, hide(g, -0.25, 0.25, dim), 0.035, [-0.28, -0.1], [-0.1, -0.3], [0.2, -0.24], [0.52, -0.13], [0.54, 0.12], [0.2, 0.2], [-0.12, 0.28], [-0.28, 0.12]); groove(g, mixInk(HIDE, INK, 0.6), mixInk('#a87c7a', INK, dim), 0.025, [-0.1, 0.16], [0.12, 0.1], [0.4, 0.05]) } })
const shank = (dim: number): Part => ({ at: [-0.2, 0], zoom: 1.4, draw(g) {
  shape(g, hide(g, -0.18, 0.18, dim), 0.035, [-0.14, -0.12], [0.1, -0.17], [0.46, -0.13], [0.5, 0.13], [0.1, 0.15], [-0.14, 0.12])
  // A greave of the same horn as the back.
  shape(g, slide(g, 0, -0.16, 0, 0.06, ...[PALE, SHELL, SHADE].map(c => mixInk(c, '#3a2430', dim))), 0.022, [-0.06, -0.16], [0.2, -0.22], [0.42, -0.13], [0.36, 0.04], [0.02, 0.05])
} })
const paw = (dim: number): Part => ({ at: [-0.1, 0], zoom: 1.4, draw(g) {
  shape(g, hide(g, -0.16, 0.16, dim), 0.035, [-0.2, 0.17], [-0.2, -0.08], [0, -0.17], [0.24, -0.1], [0.4, 0.04], [0.4, 0.17])
  for (const x of [0.1, 0.24, 0.38]) shape(g, mixInk(PALE, '#3a2430', dim), 0.02, [x - 0.06, 0], [x + 0.04, 0.01], [x + 0.1, 0.17], [x - 0.04, 0.17])
} })

const PARTS = {
  trunk: { zoom: 0.78, draw(g) {
    shape(g, hide(g, -0.45, 0.4), 0.05, [-1.2, -0.05], [-1.02, -0.44], [-0.3, -0.5], [0.5, -0.54], [1.08, -0.44], [1.24, -0.02], [1.04, 0.36], [0.5, 0.4], [-0.15, 0.24], [-0.75, 0.38], [-1.12, 0.3])
    for (const x of [-0.7, -0.42, -0.1, 0.24, 0.55]) groove(g, mixInk(HIDE, INK, 0.6), '#a87c7a', 0.03, [x, 0.02], [x + 0.06, 0.16], [x - 0.02, 0.32])
    curve(g, '#a87c7a', 0.03, [0.72, -0.28], [1, -0.16], [1.06, 0.12])
  } },
  /** The soft back: it stands on its base line and is stretched to swell. */
  dome: { at: [0, 0.5], zoom: 0.98, draw(g) {
    const fade = g.createRadialGradient(-0.25, -0.62, 0.05, 0, -0.2, 0.95)
    for (const [at, color] of [[0, '#fff0f0'], [0.35, '#ff9db4'], [0.7, FLESH], [1, '#b02a5c']] as const) fade.addColorStop(at, color)
    shape(g, fade, 0.04, [-0.9, 0.2], [-0.94, -0.4], [-0.62, -0.92], [0, -1.08], [0.62, -0.92], [0.94, -0.4], [0.9, 0.2])
    // Folds between soft lobes, and veins of light in them.
    for (const x of [-0.6, -0.32, 0, 0.32, 0.6]) groove(g, '#c83a68', '#ffd8dc', 0.045, [x * 1.2, 0.05], [x * 1.25, -0.5], [x * 0.55, -0.88])
    for (const [x, y, r] of [[-0.48, -0.42, 0.06], [0.16, -0.6, 0.075], [0.5, -0.32, 0.055], [-0.16, -0.26, 0.045]] as const) disc(g, '#fff4ee', x, y, r)
  }, shine(g) { const f = g.createRadialGradient(0, -0.4, 0.05, 0, -0.1, 1); f.addColorStop(0, '#ffffff'); f.addColorStop(1, '#ffffff50'); g.fillStyle = f; g.fillRect(-1, -1.5, 2, 2) } },
  plate: plate(false, 0),
  cracked: plate(true, 0),
  broken: plate(true, 0.36),
  /** The scales along its flank, over the hinges of the plates. */
  skirt: { zoom: 0.78, draw(g) {
    for (const row of [0, 1]) for (let i = 0; i < 7 - row; i++) {
      const x = 0.96 - i * 0.32 - row * 0.16
      const y = -0.2 + row * 0.13 + Math.abs(x) * 0.06
      shape(g, bone(g, y - 0.12, y + 0.24), 0.028, [x - 0.2, y - 0.14], [x + 0.18, y - 0.14], [x + 0.2, y + 0.08], [x, y + 0.27], [x - 0.2, y + 0.08])
      curve(g, SHADE, 0.022, [x - 0.09, y + 0.02], [x, y + 0.12], [x + 0.09, y + 0.02])
    }
  } },
  /** One ring of neck or tail, along x. */
  ring: { zoom: 2.2, draw(g) {
    shape(g, hide(g, -0.34, 0.34), 0.03, [-0.2, -0.32], [0.18, -0.34], [0.24, 0], [0.18, 0.34], [-0.2, 0.32], [-0.26, 0])
    shape(g, bone(g, -0.38, 0.1), 0.025, [-0.24, -0.38], [0.16, -0.42], [0.24, -0.14], [0.1, 0.06], [-0.2, 0.02], [-0.28, -0.16])
  } },
  /** Tidewright work: a band of carved green stone, worn smooth. */
  collar: { zoom: 2, draw(g) {
    shape(g, slide(g, -0.1, -0.4, 0.1, 0.4, '#c8f0d8', '#4a9a90', '#1f5c63', '#123840'), 0.03, [-0.12, -0.46], [0.1, -0.46], [0.16, 0], [0.08, 0.46], [-0.12, 0.44], [-0.06, 0])
    for (const y of [-0.28, -0.12, 0.05, 0.22]) curve(g, '#123840', 0.025, [-0.05, y], [0.03, y + 0.05], [0.1, y])
  } },
  tag: { at: [0, -0.2], zoom: 2.4, draw(g) {
    curve(g, INK, 0.07, [0, 0], [0, 0.1])
    disc(g, INK, 0, 0.23, 0.17)
    disc(g, slide(g, -0.1, 0.1, 0.1, 0.4, '#d0f4dc', '#4a9a90', '#1a4c54'), 0, 0.23, 0.145)
    mark(g, '#123840', '#d0f4dc', 0, 0.23, 0.09)
  } },
  /** The head hangs on the hinge of its jaw. */
  skull: { at: [-0.32, 0.12], zoom: 1.2, draw(g) {
    shape(g, hide(g, -0.5, 0.25), 0.045, [-0.36, 0.2], [-0.46, -0.2], [-0.2, -0.54], [0.18, -0.58], [0.44, -0.36], [0.86, -0.34], [1.08, -0.16], [1.06, 0.12], [0.8, 0.24], [0.3, 0.14], [0, 0.26])
    // Folds of cheek, the kind that hangs.
    for (const [x, y] of [[0.02, 0.0], [0.16, -0.02], [0.3, -0.04]] as const) groove(g, mixInk(HIDE, INK, 0.65), '#a87c7a', 0.028, [x - 0.06, y - 0.08], [x + 0.06, y + 0.02], [x - 0.02, y + 0.16])
    // Forehead and muzzle are armoured like its back.
    shape(g, bone(g, -0.6, -0.2), 0.03, [-0.42, -0.28], [-0.2, -0.58], [0.16, -0.64], [0.44, -0.4], [0.3, -0.3], [0.05, -0.36], [-0.2, -0.22])
    shape(g, bone(g, -0.42, 0), 0.03, [0.42, -0.36], [0.84, -0.4], [1.08, -0.2], [1.02, -0.04], [0.76, -0.12], [0.44, -0.16])
    mark(g, SHADE, PALE, -0.08, -0.45, 0.075)
    disc(g, INK, 0.2, -0.17, 0.2, 0.16)
    shape(g, '#2a1a26', 0, [0.9, -0.2], [1.04, -0.2], [1.08, -0.08], [0.96, -0.06])
    curve(g, mixInk(SHADE, INK, 0.3), 0.022, [0.58, -0.3], [0.62, -0.22], [0.58, -0.16])
    for (const x of [0.5, 0.66]) disc(g, INK, x, 0.0, 0.018)
    fang(g, 0.62, 0.13, 0.13)
  } },
  /** An underbite: its lower fangs stand outside the lip. */
  jaw: { at: [-0.32, -0.1], zoom: 1.2, draw(g) {
    shape(g, hide(g, 0, 0.42), 0.04, [-0.22, 0.02], [0.1, 0.08], [0.6, 0.12], [1.0, 0.08], [1.1, 0.2], [0.94, 0.38], [0.4, 0.42], [-0.1, 0.36], [-0.28, 0.2])
    shape(g, bone(g, 0.1, 0.44), 0.028, [0.52, 0.24], [0.9, 0.16], [1.1, 0.2], [0.96, 0.4], [0.6, 0.42])
    fang(g, 0.9, 0.17, -0.22)
    fang(g, 0.74, 0.18, -0.13)
    groove(g, mixInk(HIDE, INK, 0.65), '#a87c7a', 0.025, [0, 0.16], [0.14, 0.26], [0.36, 0.28])
  } },
  /** Drawn lying back along x. */
  ear: { at: [-0.25, 0], zoom: 1.8, draw(g) {
    shape(g, bone(g, -0.2, 0.16), 0.03, [-0.08, -0.1], [0.2, -0.2], [0.44, -0.1], [0.64, 0.06], [0.4, 0.14], [0.1, 0.16], [-0.1, 0.08])
    shape(g, mixInk(HIDE, INK, 0.3), 0, [0.04, -0.02], [0.24, -0.06], [0.48, 0.05], [0.24, 0.08])
  } },
  tongue: { at: [-0.2, 0], zoom: 2, draw(g) { shape(g, slide(g, 0, -0.1, 0, 0.1, '#8a5a78', '#4a2a48'), 0.025, [-0.06, -0.08], [0.3, -0.11], [0.5, -0.06], [0.52, 0.09], [0.3, 0.1], [-0.06, 0.08]); curve(g, '#38203a', 0.02, [0.02, 0], [0.4, 0.01]) } },
  thigh: thigh(0), shank: shank(0), paw: paw(0),
  thighFar: thigh(0.6), shankFar: shank(0.6), pawFar: paw(0.6),
} satisfies Record<string, Part>

interface Pose {
  /** How far the middle of the trunk is off the floor, and its turn: nose up is negative. It rears on its hind legs. */
  rise: number
  lean: number
  /** Swell of the soft back. 0 means the plates are shut over it. */
  dome: number
  /** Which way the neck goes from the trunk, how far it is out, and the turn of the head. */
  neck: number
  reach: number
  nod: number
  gape: number
  /** Turn of the ears against the head: 0 lies back, positive stands up. */
  ear: number
  lid: number
  /** Turn of the tail: positive lifts it. */
  tail: number
  /** Which way the hind knees go: -1 is standing, 1 lying down. */
  hock: number
  /** Where the hind and the fore feet stand, how far the two of a pair are apart, and how high the fore feet are lifted. */
  hind: number
  fore: number
  apart: number
  paws: number
}
const pose = (p: Partial<Pose>): Pose => ({ rise: 0.66, lean: 0, dome: 0.35, neck: -0.45, reach: 0.26, nod: 0.1, gape: 0.06, ear: 0.3, lid: 0.2, tail: 0.3, hock: -1, hind: -0.78, fore: 0.76, apart: 0.2, paws: 0, ...p })
/** One outline per state, so the state reads even in black. */
const POSES: Record<Doorstop['mode'] | 'sleep', Pose> = {
  patrol: pose({}),
  windup: pose({ rise: 0.6, lean: -0.62, dome: 0.3, neck: -0.75, reach: 0.34, nod: 0.5, gape: 0.6, ear: 1.1, lid: 0.12, tail: 0.9, hind: -0.72, fore: 0.95, paws: 0.62 }),
  charge: pose({ rise: 0.6, lean: 0.08, dome: 0, neck: -0.1, reach: 0.24, nod: 0.2, gape: 0.12, ear: -0.15, lid: 0.3, tail: 0.05 }),
  lookup: pose({ rise: 0.56, lean: -0.12, dome: 0.3, neck: -1.15, reach: 0.42, nod: -1.05, gape: 0.35, ear: 0.9, lid: 0, tail: 0.8, apart: 0.36 }),
  snap: pose({ rise: 0.72, lean: -0.16, dome: 0.3, neck: -1.5, reach: 2.9, nod: -1.62, gape: 1.1, ear: -0.1, lid: 0.1, tail: -0.2, apart: 0.36 }),
  stun: pose({ rise: 0.4, lean: 0.04, dome: 1, neck: -0.42, reach: 0.38, nod: 0.06, gape: 0.3, ear: -0.5, lid: 0.5, tail: -0.35, hind: -1.12, fore: 1.12, apart: 0.34 }),
  sleep: pose({ rise: 0.37, dome: 0, neck: 0.2, reach: 0.36, nod: 0.03, gape: 0, ear: -0.6, lid: 1, tail: -0.35, hock: 1, hind: -0.3, fore: 1.42, apart: 0.14 }),
}
const KEYS = Object.keys(POSES.sleep) as (keyof Pose)[]
const [THIGH, SHANK] = [0.4, 0.34]
/** Hind near, hind far, fore near, fore far: when in a stride each foot comes down. */
const WALK = [0, 0.5, 0.25, 0.75]
const GALLOP = [0, 0.12, 0.5, 0.62]
/** Seconds after it lets go: it jumps off the hatch that opens under it, shakes itself, turns round once and lies down. */
const [LEAPS, SHAKEN, TURNED] = [0.12, 0.9, 2.4]
/** Asleep it faces away from the hatch. */
const HOME = -1

export const doorstop: KeeperSlot<Doorstop> = kit => {
  const { glow, dust, sparks, emit } = kit
  const puppet = createPuppet(kit, PARTS, { cell: 2, px: 92, max: 60, layer: 5.2 })
  const look = createEye(kit, 0.31, 5.4, '#9a706c')
  const now = { ...POSES.sleep }
  const jolt = createSpring(260, 13)
  const swing = createSpring(60, 4)
  let seen: Doorstop | undefined
  /** Where it is drawn, which way it faces (easing through a turn), how far through a stride, and seconds since it let go. */
  let [x, flip, stride, calm, leapt] = [0, 1, 0, 0, 0]

  return {
    draw(k, { lease, clock, dt, chance }) {
      if (seen !== k) {
        Object.assign(now, POSES.sleep)
        ;[seen, x, flip, calm] = [k, k.x, k.beaten ? HOME : k.dir, k.beaten ? 99 : 0]
      }
      if (!k.beaten) calm = 0
      // Beaten it finds its own way home. An ending wakes it again, and then moves it.
      const alone = k.beaten && !k.awake
      if (!alone) leapt = k.x
      const leap = alone && calm >= LEAPS && x !== k.x
      if (k.beaten && !leap) calm += dt
      const wasX = x
      if (!alone) x = k.x
      else if (leap) {
        x += Math.sign(k.x - x) * Math.min(Math.abs(k.x - x), 6 * dt)
        if (x === k.x) { jolt.hit(12); dust(x, k.y - 0.1, 10, 3) }
      }
      const turning = k.beaten && calm > SHAKEN && calm < TURNED
      const dir = !alone ? k.dir : turning && calm < (SHAKEN + TURNED) / 2 ? -HOME : calm < SHAKEN && k.x === leapt ? k.dir : HOME
      flip = damp(flip, dir, 13, dt)

      const mode = k.awake ? k.mode : calm < LEAPS && k.beaten ? 'stun' : k.beaten && calm < TURNED ? 'patrol' : 'sleep'
      const goal = POSES[mode]
      const rate = mode === 'snap' ? 48 : mode === 'charge' ? 20 : mode === 'sleep' ? 3.5 : k.t > 0 && mode === 'patrol' ? 7 : 11
      // The snap goes for the Bell itself, and its jaws shut on it.
      const out = mode === 'snap' ? Math.max(0.8, Math.min(goal.reach, k.y - 1.5 - lease.dive.y)) : goal.reach
      for (const key of KEYS) now[key] = damp(now[key], key === 'reach' ? out : (key === 'gape' && mode === 'snap' && k.t < 0.2) || (key === 'dome' && calm > LEAPS) ? 0 : goal[key], rate, dt)

      const speed = dt ? ((x - wasX) / dt) * dir + (turning ? 1.1 : 0) : 0
      const gallop = mode === 'charge'
      const [length, duty, gait] = gallop ? [1.15, 0.36, GALLOP] : [0.52, 0.62, WALK]
      stride += (speed * dt * duty) / length
      const lift = leap ? Math.sin(((x - leapt) / (k.x - leapt)) * Math.PI) * 0.7 : 0
      const going = Math.min(1, Math.abs(speed) / 1.2)
      const beat = stride * Math.PI * 2

      const tense = k.awake && (mode === 'windup' || mode === 'lookup')
      const shaking = k.beaten && !leap && calm > 0.2 && calm < SHAKEN ? Math.sin(calm * 44) : 0
      const breath = mode === 'sleep' ? Math.sin(clock * 1.5) : mode === 'stun' ? Math.sin(clock * 11) : Math.sin(clock * 3)
      const squash = jolt.step(dt)
      const sway = swing.step(dt) + (gallop ? 0.5 : 0) + Math.sin(beat) * 0.12 * going
      const rise = now.rise + (gallop ? Math.sin(beat * 1 + 0.6) * 0.09 : Math.abs(Math.sin(beat * 2)) * 0.035 * going) + breath * 0.012 - squash * 0.12
      const lean = now.lean + (gallop ? Math.sin(beat) * 0.13 : Math.sin(beat * 2) * 0.018 * going)

      // Never edge-on, or it would vanish; and set back a little, so that the head stays clear of the walls.
      const side = Math.sign(flip) * Math.max(0.35, Math.abs(flip))
      const root: Joint = { x: x - side * 0.3 + (tense ? Math.sin(clock * 62) * 0.022 : 0), y: k.y - lift, turn: 0, flip: side }
      // It rears on its hips, so they stay where they are.
      const hip = 0.72
      const trunk = joint(root, -hip + Math.cos(lean) * hip - squash * 0.12, -rise + Math.sin(lean) * hip, lean + shaking * 0.05)
      const flash = k.flash > 0 ? 0.28 : 0

      const leg = (i: number) => {
        const [fore, far] = [i > 1, i % 2 === 1]
        const name = far ? 'Far' : ''
        const u = (((stride + gait[i]!) % 1) + 1) % 1
        const swung = u < duty ? 0 : (u - duty) / (1 - duty)
        const along = (u < duty ? 0.5 - u / duty : swung - 0.5) * length * going
        const paddle = fore && mode === 'windup' ? Math.sin(clock * 13 + i * 2) * 0.1 : 0
        const foot: Spot = [(fore ? now.fore : now.hind) + (far ? -1 : 1) * now.apart * (fore ? 0.6 : -0.6) + along + paddle, -0.12 - Math.sin(swung * Math.PI) * (gallop ? 0.34 : 0.17) * going - (fore ? now.paws + (far ? 0.12 : 0) + paddle * 0.6 : 0)]
        const top = joint(trunk, fore ? 0.7 : -0.72, 0.08)
        const start: Spot = [(top.x - root.x) / side, top.y - root.y]
        const bend = knee(start, foot, THIGH, SHANK, fore ? 1 : now.hock)
        puppet.span(`thigh${name}`, root, start, bend, THIGH, { flash, tall: fore ? 0.9 : 1.15 })
        puppet.span(`shank${name}`, root, bend, foot, SHANK, { flash })
        puppet.put(`paw${name}`, joint(root, foot[0], foot[1], fore ? now.paws * 0.9 : 0), { flash })
        if (going > 0.5 && u < 0.08 && chance(gallop ? 50 : 14)) dust(root.x + foot[0] * side, k.y - 0.05, 1, gallop ? 2.4 : 0.8)
      }

      // A stubby tail that lags behind whatever the rest does. It wags when it is let go.
      const wag = k.beaten && calm > SHAKEN ? Math.sin(clock * (mode === 'sleep' ? 2 : 17)) * (mode === 'sleep' ? 0.06 : 0.4) : Math.sin(clock * 2.3) * 0.08
      let tail = joint(trunk, -1.12, -0.06, now.tail)
      for (let i = 0; i < 6; i++) {
        const size = 0.8 - i * 0.1
        puppet.put('ring', tail, { flash, wide: size, tall: size })
        tail = joint(tail, -0.24 * size - 0.06, 0, (now.tail * 0.35 + wag + sway * 0.12) * (0.6 + i * 0.2))
        // It lies on the floor rather than in it.
        if (tail.y > k.y - 0.14) tail = { ...tail, y: k.y - 0.14, turn: 0 }
      }

      leg(1)
      leg(3)
      puppet.put('trunk', trunk, { flash, tall: 1 + breath * 0.02 })
      const swell = Math.max(0.02, now.dome * (1 + breath * (mode === 'stun' ? 0.06 : 0.02)))
      const soft = (mode === 'stun' && k.awake ? 0.42 + Math.sin(clock * 9) * 0.12 : 0.35) + (k.flash > 0 ? 0.5 : 0)
      if (now.dome > 0.06) puppet.put('dome', joint(trunk, 0, -0.05), { flash, glow: soft, tall: 0.42 + swell * 0.55, wide: 0.96 })
      // Shut, the plates lie over each other like tiles; open, they stand off to either side. They crack as it is worn down.
      const open = Math.min(1, now.dome * 1.05)
      const worn = k.beaten ? 1 : 1 - k.hp / k.max
      const plates = [[-0.76, -0.62, -1.02, -1.35, 0.55], [0.76, 0.62, 1, 1.25, 0.25], [-0.28, -0.2, -0.8, -0.86, 0.75], [0.28, 0.2, 0.8, 0.8, 0.4]] as const
      for (const [shutX, shutTurn, openX, openTurn, breaks] of plates) {
        const part = worn > breaks + 0.2 ? 'broken' : worn > breaks - 0.15 ? 'cracked' : 'plate'
        puppet.put(part, joint(trunk, shutX + (openX - shutX) * open, 0.02 + open * 0.06, shutTurn + (openTurn - shutTurn) * open + squash * 0.15 * Math.sign(shutX) + breath * 0.015), { flash, tall: 0.9 - Math.abs(shutX) * 0.14, wide: 1.02 })
      }
      puppet.put('skirt', trunk, { flash })
      leg(0)
      leg(2)

      const neck = joint(trunk, 0.86, -0.14)
      const reach = now.reach + (gallop ? Math.sin(beat + 1) * 0.05 : 0)
      const nod = now.nod + shaking * 0.3 + (mode === 'stun' ? Math.sin(clock * 4.2) * 0.1 : Math.sin(beat * 2 + 1) * 0.05 * going) + sway * 0.05
      const head = joint(neck, Math.cos(now.neck) * reach + 0.1, Math.sin(now.neck) * reach - (mode === 'stun' ? Math.cos(clock * 4.2) * 0.04 : 0), nod - lean)
      // Rings along a bow from the shoulders to the head; more of them the further it is out.
      const rings = 3 + Math.round(reach * 4)
      const [bx, by] = [neck.x + side * 0.3 * Math.min(1, reach), neck.y - reach * 0.35]
      for (let i = 0; i < rings; i++) {
        const t = (i + 0.3) / rings
        const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t]
        const [dx, dy] = [(1 - t) * (bx - neck.x) + t * (head.x - bx), (1 - t) * (by - neck.y) + t * (head.y - by)]
        const size = 1 - t * 0.22
        const at = { x: a * neck.x + b * bx + c * head.x, y: a * neck.y + b * by + c * head.y, turn: Math.atan2(dy, dx * Math.sign(side)), flip: side }
        puppet.put('ring', at, { flash, tall: size, wide: size })
        if (i === 1) {
          puppet.put('collar', at, { flash })
          // It hangs from the collar, or lies on the floor when that is low.
          const hook = joint(at, 0.04, 0.4)
          const low = Math.max(0, hook.y + 0.36 - k.y)
          puppet.put('tag', { ...hook, y: hook.y - low, turn: sway * 0.9 + low * 3 }, { flash })
        }
      }

      puppet.put('ear', joint(head, -0.12, -0.42, Math.PI - now.ear * -1 - 0.2 + sway * 0.2), { flash, tall: -1 })
      if (mode === 'stun') puppet.put('tongue', joint(head, 0.6, 0.2, 1.1 + sway * 0.4 + breath * 0.1), { flash })
      puppet.put('skull', joint(head, 0, 0, -now.gape * 0.45), { flash })
      puppet.put('jaw', joint(head, 0, 0, now.gape * 0.55), { flash })
      puppet.put('ear', joint(head, -0.24, -0.36, Math.PI + now.ear + 0.1 + sway * 0.25 + (mode === 'sleep' && Math.sin(clock * 0.7) > 0.97 ? Math.sin(clock * 40) * 0.2 : 0)), { flash, tall: -1 })

      const eye = joint(joint(head, 0, 0, -now.gape * 0.45), 0.2, -0.18)
      const spin = clock * 7
      const at: Spot = mode === 'stun' ? [eye.x + Math.cos(spin), eye.y + Math.sin(spin)] : [eye.x + dir * 3, eye.y + (mode === 'lookup' ? -5 : 0.4)]
      look(eye.x, eye.y, ...at, tense || (k.awake && (gallop || mode === 'snap')), k.awake ? 1 : 0.4, { shut: now.lid, turn: (head.turn + 0.25) * Math.sign(side) })
      if (k.awake && mode === 'stun') glow(trunk.x, trunk.y - 0.7, 2.2, FLESH, soft * 0.6)

      if (gallop && chance(30)) emit({ kind: 'chip', x: x - dir * 1.1, y: k.y - 0.1, vx: -dir * 4 * Math.random(), vy: -2 - Math.random() * 3, size: 0.08, life: 0.6, gravity: 18, color: '#b06a48' })
      // It snores.
      const nose = joint(head, 1.05, 0.05)
      if (mode === 'sleep' && now.lid > 0.9 && Math.cos(clock * 1.5) < -0.7 && chance(9)) emit({ kind: 'dust', x: nose.x, y: nose.y, vx: dir * 0.9, vy: -0.12, size: 0.16, life: 1.1, color: '#e8c8b0' })
    },
    react(e) {
      if (e.cue === 'slam') { sparks(e.x, e.y, '#ffb45a', 24, 9, 3); jolt.hit(22); swing.hit(9) }
      if (e.cue === 'hit') { jolt.hit(18); swing.hit(7) }
      if (e.cue === 'attack' || e.cue === 'close') swing.hit(-5)
    },
  }
}
