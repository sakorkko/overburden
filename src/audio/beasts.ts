import type { KeeperCue } from '../sim/events.ts'
import type { KeeperId } from '../sim/keepers/kinds.ts'
import type { ClipId } from './clips.ts'
import { BELL, GLASS, IRON, SHELL, STONE, TIMBER, hz, type Body, type Strip } from './desk.ts'

type Build = (s: Strip) => void

/** Every cue of every creature, by `kind cue`. A cue nobody has scored is silent. */
export const CREATURE_CUES: Partial<Record<string, Build>> = {
  'worm wake': s => {
    if (s.clip('worm-wake')) return
    s.hiss({ f: 420, to: 1500, q: 2.4, len: 0.75, attack: 0.4, level: 0.7 })
    s.throat({ f: 95, to: 210, rough: 31, formants: [520, 1250], len: 0.7, attack: 0.3, level: 0.75 })
  },
  'worm bite': s => {
    s.hiss({ f: 1300, to: 420, q: 1.2, len: 0.16, level: 0.9 })
    s.throat({ f: 230, to: 90, rough: 40, formants: [600, 1300], len: 0.3, level: 0.9 })
    s.tone({ f: 130, to: 48, len: 0.18, level: 0.6 })
  },
  'worm die': s => {
    if (s.clip('worm-die', { level: 0.7 })) return
    s.throat({ f: 320, to: 55, rough: 27, formants: [480, 1100], len: 0.55, level: 0.8 })
    s.hiss({ f: 900, to: 200, len: 0.5, q: 0.7, level: 0.6 })
    for (const at of [0.08, 0.17, 0.3]) s.tone({ at, f: 260, to: 480, len: 0.07, level: 0.2 })
  },
  'worm stunned': s => {
    s.tone({ f: hz(12), len: 1.4, level: 0.26, wobble: [7, 60] })
    s.throat({ f: 150, to: 110, rough: 12, formants: [420, 900], len: 0.8, level: 0.4 })
  },

  // The creak rises for as long as there is time to leave; the snap is all edge.
  'snapshell creak': s => {
    s.clip('snap-creak', { level: 0.6, rate: 0.6 })
    s.throat({ f: 62, to: 175, type: 'square', rough: 19, formants: [540, 1280], q: 8, len: 0.75, attack: 0.05, hold: 0.45, level: 0.95 })
    for (const at of [0, 0.16, 0.28, 0.37, 0.44]) s.struck(SHELL, { at, f: 700 + at * 900, len: 0.06, level: 0.34 })
  },
  'snapshell snap': s => {
    if (s.clip('snap-shut', { level: 1.4 })) return s.tone({ f: 170, to: 52, len: 0.2, level: 0.8 })
    s.struck(SHELL, { f: 440, len: 0.4, level: 0.9 })
    s.struck(STONE, { f: 210, len: 0.35, level: 0.8 })
    s.hiss({ f: 1500, q: 0.8, len: 0.09, level: 0.8 })
    s.tone({ f: 170, to: 52, len: 0.2, level: 0.8 })
  },
  'snapshell open': s => {
    for (const [i, n] of [0, 7, 12].entries()) s.struck(GLASS, { at: i * 0.07, f: hz(n + 12), len: 1.1, level: 0.24 })
    s.hiss({ f: 500, to: 1200, len: 0.4, attack: 0.15, level: 0.35 })
  },
  'snapshell die': s => {
    if (s.clip('break-shell', { level: 2 })) return
    for (const at of [0, 0.04, 0.09, 0.17]) s.struck(SHELL, { at, f: 420 + 700 * Math.random(), len: 0.25, level: 0.5 })
  },

  'crab wake': s => { if (!s.clip('crab')) for (let i = 0; i < 6; i++) s.struck(TIMBER, { at: i * 0.055, f: 620 + i * 130, len: 0.06, level: 0.55 }) },
  'crab steal': s => {
    if (!s.clip('crab-grab', { level: 0.8 })) {
      s.struck(TIMBER, { f: 900, len: 0.08, level: 0.7 })
      s.struck(IRON, { at: 0.05, f: 520, len: 0.25, level: 0.4 })
    }
    for (let i = 0; i < 6; i++) s.struck(TIMBER, { at: 0.4 + i * 0.05, f: 1050 - i * 60, len: 0.04, level: 0.4 - i * 0.05 })
    // The sound of ore, falling away from you.
    for (const [i, n] of [22, 17, 15, 10].entries()) s.tone({ at: 0.12 + i * 0.08, f: hz(n), to: hz(n - 1), type: 'triangle', len: 0.22, level: 0.36 - i * 0.05 })
  },
  'crab die': s => {
    s.struck(TIMBER, { f: 330, len: 0.24, level: 0.9 })
    s.hiss({ f: 1100, to: 380, len: 0.3, level: 0.6 })
    for (const at of [0.1, 0.19, 0.33]) s.struck(TIMBER, { at, f: 860 - at * 900, len: 0.06, level: 0.4 })
  },
  'crab stunned': s => { for (let i = 0; i < 5; i++) s.struck(TIMBER, { at: i * 0.12, f: 500 - i * 40, len: 0.08, level: 0.4 }) },

  'jelly wake': s => {
    for (const [i, n] of [7, 12, 15].entries()) s.tone({ at: i * 0.12, f: hz(n) * 0.97, to: hz(n), len: 1.6, attack: 0.3, level: 0.26, wobble: [5.5, 25] })
  },
  'jelly drain': s => {
    s.tone({ f: 880, to: 196, len: 0.7, level: 0.5, wobble: [23, 160] })
    s.throat({ f: 220, to: 70, rough: 29, formants: [440, 980], len: 0.6, level: 0.6 })
    for (const at of [0.1, 0.24, 0.42]) s.hiss({ at, f: 1500, q: 4, len: 0.05, level: 0.5 })
  },
  'jelly die': s => {
    if (s.clip('jelly-pop', { level: 0.75 })) return
    s.tone({ f: 240, to: 1100, len: 0.09, level: 0.7 })
    s.hiss({ f: 700, to: 260, len: 0.35, level: 0.7 })
    for (const at of [0.08, 0.15, 0.26]) s.tone({ at, f: 520, to: 940, len: 0.06, level: 0.26 })
  },
  'jelly stunned': s => s.tone({ f: hz(15), to: hz(14), len: 1.3, level: 0.3, wobble: [9, 90] }),
}

/**
 * What a keeper is made of. `f` is the pitch its body rings at and `voice` the one it growls at, `size` stretches
 * everything it does in time, `extra` is the small stuff that falls off or runs out of it.
 */
interface Flesh { body: Body; f: number; ring: number; voice: number; type: OscillatorType; formants: readonly [number, number]; rough: number; size: number; extra: (s: Strip, at: number, level: number) => void }

const scatter = (body: Body, n: number, f: number, gap: number) => (s: Strip, at: number, level: number) => {
  for (let i = 0; i < n; i++) s.struck(body, { at: at + i * gap * (0.7 + 0.6 * Math.random()), f: f * (0.8 + 0.5 * Math.random()), len: 0.13, level: level * (0.5 - (0.3 * i) / n) })
}
const bubbles = (s: Strip, at: number, level: number) => {
  for (let i = 0; i < 5; i++) {
    const f = 260 + 420 * Math.random()
    s.tone({ at: at + i * 0.07, f, to: f * 1.9, len: 0.08, level: level * 0.4 })
  }
}

const FLESH: Record<KeeperId, Flesh> = {
  doorstop: { body: IRON, f: 148, ring: 0.7, voice: 66, type: 'sawtooth', formants: [330, 760], rough: 27, size: 1, extra: scatter(SHELL, 4, 700, 0.06) },
  hinge: { body: STONE, f: 236, ring: 0.6, voice: 49, type: 'square', formants: [560, 1180], rough: 14, size: 1.15, extra: scatter(GLASS, 4, 1180, 0.08) },
  stowaway: { body: TIMBER, f: 176, ring: 0.5, voice: 104, type: 'sawtooth', formants: [680, 1420], rough: 46, size: 0.75, extra: scatter(IRON, 5, 1240, 0.05) },
  siphon: { body: [[1, 1, 1], [3, 0.4, 0.7], [5, 0.15, 0.4]], f: 110, ring: 1, voice: 110, type: 'triangle', formants: [330, 990], rough: 8, size: 1.2, extra: bubbles },
  cork: { body: [[1, 1, 1], [1.6, 0.5, 0.6], [2.2, 0.25, 0.4]], f: 52, ring: 0.9, voice: 37, type: 'sawtooth', formants: [150, 390], rough: 11, size: 1.8, extra: scatter(STONE, 5, 190, 0.13) },
  bell: { body: BELL, f: 146.8, ring: 1.6, voice: 58, type: 'sawtooth', formants: [240, 620], rough: 21, size: 0.85, extra: scatter(IRON, 3, 620, 0.09) },
}

/** What only one keeper does its own way. The rest follows from its flesh in `keeperCue`. */
const OWN: Partial<Record<KeeperId, Partial<Record<KeeperCue, Build>>>> = {
  hinge: {
    // It breathes in for three seconds: long enough to get away from it, and to hear that you have to.
    inhale: s => {
      s.hiss({ f: 260, to: 1250, q: 1.4, len: 3.3, attack: 0.5, hold: 2.2, level: 0.8 })
      s.tone({ f: 73, to: 156, len: 3.2, attack: 0.5, hold: 2.2, level: 0.42, wobble: [6, 40] })
    },
    // A lump of coral lets go of the roof.
    trick: s => {
      s.struck(STONE, { f: 520, len: 0.14, level: 0.8 })
      for (const at of [0.1, 0.19, 0.27, 0.34, 0.4]) s.struck(SHELL, { at, f: 760 - at * 500, len: 0.08, level: 0.5 })
    },
    // Two fans of pebbles.
    attack: s => {
      s.hiss({ f: 500, to: 1100, len: 0.25, level: 0.7 })
      for (let i = 0; i < 7; i++) s.struck(STONE, { at: 0.03 + i * 0.03, f: 640 + 500 * Math.random(), len: 0.1, level: 0.42 })
    },
  },
  stowaway: {
    // Scratching behind the plates, closer and closer together.
    tell: s => {
      for (let i = 0; i < 9; i++) s.struck(TIMBER, { at: 0.62 * (1 - (1 - i / 9) ** 1.6), f: 300 + i * 46, len: 0.09, level: 0.5 + i * 0.05 })
      s.hiss({ f: 500, to: 1300, q: 2, len: 0.72, attack: 0.5, level: 0.6 })
    },
    // Rivets, thrown.
    spit: s => { for (let i = 0; i < 5; i++) { s.tone({ at: i * 0.07, f: 900, to: 420, type: 'triangle', len: 0.1, level: 0.4 }); s.struck(IRON, { at: i * 0.07 + 0.02, f: 900 + 90 * i, len: 0.14, level: 0.4 }) } },
    // The bow comes off.
    stage: s => {
      s.struck(TIMBER, { f: 88, len: 1.1, level: 1 })
      for (const at of [0.08, 0.2, 0.3, 0.52]) s.struck(TIMBER, { at, f: 130 + 240 * Math.random(), len: 0.3, level: 0.7 })
      s.struck(IRON, { at: 0.6, f: 165, len: 1.6, level: 0.6 })
      s.throat({ at: 0.5, f: 130, to: 330, rough: 46, formants: [680, 1420], len: 1, attack: 0.15, level: 0.9 })
    },
  },
  siphon: {
    attack: s => {
      s.throat({ f: 82, to: 165, type: 'square', formants: [330, 990], len: 0.6, attack: 0.05, level: 0.8 })
      s.hiss({ f: 1200, to: 420, len: 0.5, attack: 0.06, level: 0.8 })
    },
    // One trunk torn off, and the pipe it leaves behind blowing open.
    stage: s => {
      s.hiss({ f: 260, to: 900, q: 0.7, len: 1.5, attack: 0.03, level: 0.9 })
      for (const [i, n] of [-12, -13, -17].entries()) s.tone({ at: 0.1 + i * 0.25, f: hz(n), to: hz(n - 5), type: 'triangle', len: 1.4, level: 0.5 })
      bubbles(s, 0.5, 1)
    },
  },
  cork: {
    inhale: s => {
      s.hiss({ f: 620, to: 150, type: 'lowpass', len: 4, attack: 1.2, hold: 1.8, level: 0.85 })
      s.tone({ f: 58, to: 33, len: 4, attack: 1, hold: 2, level: 0.55, wobble: [2.3, 60] })
    },
    exhale: s => {
      s.hiss({ f: 190, to: 680, type: 'lowpass', len: 4, attack: 0.7, hold: 1.8, level: 0.85 })
      s.throat({ f: 43, to: 62, rough: 9, formants: [180, 420], len: 4, attack: 0.65, hold: 1.6, level: 0.8 })
    },
  },
  bell: {
    // The lamp turns amber. This one is a machine, and warns like one.
    tell: s => {
      for (const at of [0, 0.17]) s.struck(BELL, { at, f: hz(at ? 13 : 7), len: 0.7, level: 0.62 })
      s.tone({ f: 58, to: 128, type: 'sawtooth', dark: 420, len: 0.75, attack: 0.5, level: 0.5 })
    },
    // Dark, and its own sonar looking for you.
    trick: s => {
      s.tone({ f: 128, to: 34, type: 'sawtooth', dark: 320, len: 0.5, level: 0.5 })
      for (const [at, level] of [[0.45, 0.6], [0.75, 0.26], [1.05, 0.12]] as const) s.tone({ at, f: hz(19) * 0.985, len: 0.8, level, wobble: [3, 12] })
    },
    letgo: s => {
      s.tone({ f: 76, to: 15, type: 'sawtooth', dark: 400, len: 2, hold: 0.6, level: 0.6 })
      // The hatch to the wheel drops open two seconds in, and the bells wait for that.
      for (const [i, n] of [0, 3, 5, 0].entries()) s.struck(BELL, { at: 2.7 + i * 0.75, f: hz(n - 12), len: 4, level: 0.42 })
    },
  },
}

/** Their bodies, recorded. What has a note in it stays written, on top: the warning, and the pink opening. */
const TAKES: Partial<Record<KeeperId, Partial<Record<KeeperCue, ClipId>>>> = {
  doorstop: { wake: 'hound-growl', tell: 'hound-growl', attack: 'hound-charge', slam: 'hound-crash', settle: 'hound-growl' },
  hinge: { wake: 'clam-open', inhale: 'clam-inhale', open: 'clam-choke', close: 'clam-shut', settle: 'clam-shut' },
  stowaway: { wake: 'crabship-dig', tell: 'crabship-dig', attack: 'crabship-burst', hit: 'crabship-shriek', stage: 'crabship-burst' },
  siphon: { wake: 'trunks-groan', tell: 'trunks-groan', open: 'trunks-slurp', stage: 'trunks-tear', settle: 'trunks-groan', letgo: 'trunks-groan' },
  cork: { wake: 'cork-moan', inhale: 'cork-in', exhale: 'cork-out', slam: 'cork-land', stage: 'cork-moan', settle: 'cork-moan', letgo: 'cork-moan' },
  bell: { attack: 'oldbell-rush', slam: 'oldbell-ram' },
}

const LOUD: Partial<Record<KeeperCue, number>> = { wake: 1.3, attack: 0.8, slam: 1.2, open: 0.55, close: 0.7, stage: 1.7, letgo: 1.3, inhale: 1.3, exhale: 1.5 }

/**
 * The sound of a keeper's cue. All six share one grammar, as they share one look: a tell always climbs and ends on the same
 * two amber notes, pink opens on a warm third, bone answers with a dry clack.
 */
export function keeperCue(keeper: KeeperId, cue: KeeperCue, s: Strip) {
  const { body, f, ring, voice, type, formants, rough, size, extra } = FLESH[keeper]
  const growl = (from: number, to: number, len: number, level: number, at = 0, attack = 0.04) =>
    s.throat({ at, f: voice * from, to: voice * to, type, rough, formants, len: len * size, attack: attack * size, level })
  const amber = (at: number) => { for (const [i, n] of [12, 18].entries()) {
    s.tone({ at: at + i * 0.11, f: hz(n), type: 'triangle', len: 0.45, hold: 0.1, level: 0.7 })
    s.tone({ at: at + i * 0.11, f: hz(n + 12), len: 0.3, level: 0.22 })
  } }
  const pink = () => { for (const [i, n] of [3, 7, 10].entries()) s.tone({ at: i * 0.06, f: hz(n), type: 'triangle', len: 0.9, attack: 0.03, level: 0.27 }) }
  /** It gives up its door. Over in two and a half seconds, when its relics rise. */
  const rest = () => { for (const [i, n] of [-9, -5, 0, 3].entries()) s.tone({ at: 0.6 + i * 0.16, f: hz(n), type: 'triangle', len: 1.7, attack: 0.15, level: 0.24 }) }
  const take = TAKES[keeper]?.[cue]
  if (take && s.clip(take, { level: LOUD[cue] ?? 0.9 })) {
    if (cue === 'tell') amber(0.3)
    if (cue === 'open') pink()
    if (cue === 'wake') growl(0.7, 1.7, 1.7, 0.75, 0, 0.6)
    if (cue === 'letgo') rest()
    // A breath has to be heard for as long as it pulls.
    if (cue === 'inhale') s.tone({ f: voice * 1.5, to: voice * 3, len: 3.1, attack: 0.3, hold: 2.4, level: 0.4 })
    if (cue === 'exhale') s.tone({ f: voice * 3, to: voice * 1.5, len: 2.7, attack: 0.3, hold: 1.6, level: 0.4 })
    // Recorded blows are all rubble and no weight.
    if (cue === 'slam') s.tone({ f: 96, to: 30, len: 0.55 * size, level: 0.95 })
    if (cue === 'slam' || cue === 'stage') s.struck(body, { f: f * (cue === 'stage' ? 0.75 : 1), len: ring * 1.5, level: 0.6 })
    return
  }
  const own = OWN[keeper]?.[cue]
  if (own) {
    own(s)
    if (cue === 'tell') amber(keeper === 'bell' ? 0.34 : 0.4)
    return
  }
  switch (cue) {
    case 'wake':
      growl(0.7, 1.7, 1.7, 1, 0, 0.6)
      s.struck(body, { at: 0.1, f, len: ring * 1.4, level: 0.4 })
      extra(s, 0.5, 0.8)
      s.tone({ f: 48, to: 36, len: 1.6 * size, attack: 0.3, level: 0.5 })
      break
    case 'settle':
      growl(1.1, 0.55, 1.5, 0.6, 0, 0.3)
      s.struck(body, { at: 0.9, f: f * 0.8, len: ring, level: 0.5 })
      break
    case 'tell':
      growl(0.9, 2, 0.6, 0.9, 0, 0.35)
      for (const at of [0, 0.13, 0.24]) s.struck(body, { at, f: f * (2 + at * 3), len: 0.12, level: 0.4 })
      amber(0.22)
      break
    case 'attack':
      growl(1.9, 1, 0.5, 0.9)
      s.hiss({ f: 260, to: 900, len: 0.45 * size, attack: 0.12, level: 0.7 })
      break
    case 'slam':
      s.tone({ f: 96, to: 30, len: 0.55 * size, level: 0.95 })
      s.struck(body, { f, len: ring * 1.3, level: 0.75 })
      s.hiss({ f: 420, to: 130, type: 'lowpass', len: 0.4 * size, level: 0.7 })
      extra(s, 0.08, 1)
      break
    case 'open':
      s.hiss({ f: 260, to: 640, len: 0.4, attack: 0.1, level: 0.5 })
      pink()
      break
    case 'close':
      s.struck(body, { f: f * 1.5, len: 0.2, level: 0.6 })
      s.struck(SHELL, { at: 0.05, f: 420, len: 0.14, level: 0.5 })
      break
    case 'hit':
      s.tone({ f: 210, to: 66, len: 0.2, level: 0.8 })
      s.hiss({ f: 620, to: 260, q: 0.7, len: 0.15, level: 0.7 })
      growl(2.6, 1.5, 0.28, 0.75, 0.02, 0.01)
      break
    case 'clash':
      s.struck(IRON, { f: 610, len: 0.32, level: 0.5 })
      s.struck(body, { f: f * 2.2, len: 0.2, level: 0.5 })
      s.hiss({ f: 1700, len: 0.05, level: 0.5 })
      break
    case 'bite':
      s.struck(body, { f: f * 1.2, len: 0.3, level: 0.9 })
      s.hiss({ f: 1000, to: 300, len: 0.2, level: 0.9 })
      s.tone({ f: 120, to: 36, len: 0.35, level: 0.9 })
      growl(1.6, 0.9, 0.4, 0.8)
      break
    case 'inhale':
      s.hiss({ f: 300, to: 900, q: 1.1, len: 2.4, attack: 0.5, hold: 1.2, level: 0.7 })
      break
    case 'exhale':
      s.hiss({ f: 800, to: 260, q: 0.9, len: 2.4, attack: 0.3, hold: 1, level: 0.7 })
      break
    case 'spit':
      s.tone({ f: 130, to: 420, len: 0.12, level: 0.9 })
      s.hiss({ f: 500, to: 1200, len: 0.3, level: 0.8 })
      extra(s, 0.08, 1)
      break
    case 'stage':
      growl(1, 2.4, 1.4, 1, 0, 0.25)
      s.struck(body, { f: f * 0.75, len: ring * 2, level: 0.9 })
      extra(s, 0.1, 1)
      extra(s, 0.4, 0.8)
      break
    case 'letgo':
      growl(1.2, 0.5, 2.1 / size, 0.8, 0, 0.3)
      s.hiss({ f: 520, to: 160, type: 'lowpass', len: 2.2, attack: 0.4, level: 0.6 })
      s.struck(body, { at: 0.5, f: f * 0.6, len: ring * 2, level: 0.6 })
      rest()
  }
}
