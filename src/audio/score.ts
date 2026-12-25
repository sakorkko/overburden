import { CLIMB_SECONDS } from '../sim/finale.ts'
import type { KeeperId } from '../sim/keepers/kinds.ts'
import { TUNE, type EndingId } from '../sim/script.ts'

export type Player =
  | 'reed' | 'pluck' | 'felt' | 'bone' | 'flute' | 'bow' | 'glass' | 'pipe' | 'hum' | 'sub' | 'bell' | 'brass' | 'whistle'
  | 'drum' | 'iron' | 'wood' | 'stone'

/** `at` and `len` in beats from the start of the bar, `n` in semitones from D4, `bend` how far the note slides by its end. */
export interface Note { by: Player; at: number; n: number; len: number; vel: number; pan?: number; bend?: number }

/** What the music knows about the game, everything 0 to 1 unless it says otherwise. */
export interface Mood {
  /** How close the tank is to empty. */
  dry: number
  /** How close the nearest keeper that still sits on its door is. */
  near: number
  /** How much health the keeper being fought has lost. */
  hurt: number
  /** Which of the ten marks are known. */
  marks: readonly boolean[]
  /** Which dock this is, 0 at the surface to 5. */
  dock: number
  /** Notes rung so far, 0-10. */
  rung: number
}

/** A piece writes itself one bar at a time and never ends; bars with nothing in them are part of it. */
export interface Piece {
  bpm: number | ((m: Mood) => number)
  /** Beats in a bar. */
  beats: number
  bar(i: number, m: Mood, rand: () => number): Note[]
}

type Chord = readonly number[]
const PENTA = [0, 3, 5, 7, 10]

const hold = (by: Player, chord: Chord, len: number, vel: number, at = 0): Note[] =>
  chord.map((n, i) => ({ by, at, n, len, vel: vel * (1 - 0.08 * i), pan: chord.length > 1 ? (i / (chord.length - 1) - 0.5) * 0.7 : 0 }))

/** Lays part of a melody over time: `lens` are its notes' lengths, starting `at` beats in. Returns only what falls in bar `i` of `beats`. */
function sing(by: Player, notes: readonly number[], lens: readonly number[], { i, beats, up = 0, vel, at = 0, legato = 0.95, pan }: { i: number; beats: number; up?: number; vel: number; at?: number; legato?: number; pan?: number }): Note[] {
  let t = at - i * beats
  return notes.flatMap((n, k) => {
    const start = t
    t += lens[k]!
    return start >= 0 && start < beats ? [{ by, at: start, n: n + up, len: lens[k]! * legato, vel, ...(pan === undefined ? {} : { pan }) }] : []
  })
}

/** The tune in its two halves, and how it is counted in four, three and five. */
const A = TUNE.slice(0, 5)
const B = TUNE.slice(5)
const A4 = [2, 1, 1, 3, 1]
const B4 = [1, 1, 2, 1, 3]
const A3 = [2, 1, 1, 2, 3]
const B3 = [1, 1, 1, 3, 3]
const A5 = [2, 1, 2, 3, 2]
const B5 = [1, 1, 3, 2, 3]
const twice = (lens: readonly number[]) => lens.map(l => l * 2)

/** The harmony the tune was written for, one chord a note. It is only heard whole when the sea is rung up. */
export const HARMONY: readonly Chord[] = [
  [-24, -12, -5, 3], [-16, -9, 0], [-19, -12, -4], [-21, -9, -2], [-26, -14, -7, 2],
  [-16, -9, 0], [-19, -12, -4, 3], [-16, -9, -5], [-17, -10, -7, -2], [-24, -17, -8, -5, 4],
]

/** Near a keeper everything else thins out and its two notes come up from below. */
const omen = (m: Mood, i: number, beats: number): Note[] =>
  m.near > 0.15 && i % 2 === 0 ? [{ by: 'sub', at: 0, n: -24, len: beats * 1.1, vel: 0.5 * m.near }, { by: 'sub', at: beats * 0.6, n: -23, len: beats * 0.7, vel: 0.4 * m.near }] : []

/** When the tank runs low the tune stops and one note is left, like a drop into an empty bucket. */
const thirst = (m: Mood, beats: number): Note[] => m.dry < 0.5 ? [] : [0, beats / 2].map((at, k) => ({ by: 'felt', at, n: k ? -5 : 0, len: 1.6, vel: 0.16 + 0.12 * m.dry }))

export type PlaceName = 'flats' | 'reef' | 'wrecks' | 'brine' | 'throat'
/** By depth, shallowest first. */
export const PLACE_PIECES: readonly PlaceName[] = ['flats', 'reef', 'wrecks', 'brine', 'throat']

const places: Record<PlaceName, Piece> = {
  // Warm, simple, open: a pump organ in an empty room and a plucked thing with five strings.
  flats: {
    bpm: 58, beats: 4,
    bar(i, m, rand) {
      const b = i % 20
      if (b >= 12) return thirst(m, 4)
      const chord = ([[-24, -12, -5, 3], [-21, -9, -2, 7], [-26, -14, -7, 2], [-19, -12, -5, 5]] as const)[Math.floor(b / 2) % 4]!
      const calm = (1 - 0.6 * m.near) * (1 - 0.5 * m.dry)
      const out = [...(b % 2 ? [] : hold('reed', m.dry > 0.5 ? chord.slice(0, 2) : chord, 7.6, 0.17 * calm)), ...omen(m, i, 4)]
      if (m.dry > 0.5) return [...out, ...thirst(m, 4)]
      if (b >= 2 && b < 4) out.push(...sing('pluck', A, A4, { i: b - 2, beats: 4, vel: 0.62 * calm }))
      if (b >= 6 && b < 8) out.push(...sing('pluck', B, B4, { i: b - 6, beats: 4, vel: 0.58 * calm }))
      // The second time around it is only remembered in part, an octave up.
      if (b >= 9 && b < 11) out.push(...sing('pluck', i % 40 < 20 ? A : B, i % 40 < 20 ? A4 : B4, { i: b - 9, beats: 4, up: 12, vel: 0.42 * calm }).filter(() => rand() < 0.62))
      if (b % 4 === 1 && rand() < 0.6) out.push({ by: 'pluck', at: 2 + Math.floor(rand() * 3) * 0.5, n: chord[2]! + 12, len: 2, vel: 0.24 * calm, pan: 0.4 })
      return out
    },
  },
  // Pale and curling: bones in threes, going round, and a flute that has the tune in another key.
  reef: {
    bpm: 66, beats: 3,
    bar(i, m, rand) {
      const b = i % 27
      if (b >= 17) return thirst(m, 3)
      const chord = ([[-16, -9, -5, 0], [-17, -10, -7, -2], [-19, -12, -4, 2], [-24, -12, -5, 3]] as const)[Math.floor(b / 2) % 4]!
      const calm = (1 - 0.6 * m.near) * (1 - 0.5 * m.dry)
      const out = omen(m, i, 3)
      if (b % 2 === 0) out.push(...hold('flute', [chord[0]! + 12], 5.4, 0.13 * calm))
      const curl = b % 2 ? [3, 2, 1, 2, 1, 0] : [0, 1, 2, 3, 2, 3]
      for (const [k, c] of curl.entries()) if (rand() < (b < 2 ? 0.4 : 0.72)) out.push({ by: 'bone', at: k * 0.5, n: chord[c]! + 12, len: 0.9, vel: (0.2 + 0.1 * rand()) * calm * (k ? 1 : 1.3), pan: 0.5 - k * 0.2 })
      if (m.dry > 0.5) return [...out, ...thirst(m, 3)]
      if (b >= 3 && b < 6) out.push(...sing('flute', A, A3, { i: b - 3, beats: 3, up: 12, vel: 0.36 * calm }))
      if (b >= 8 && b < 11) out.push(...sing('flute', B, B3, { i: b - 8, beats: 3, up: 12, vel: 0.34 * calm }))
      if (b >= 13 && b < 16) out.push(...sing('bone', A, A3, { i: b - 13, beats: 3, up: 17, vel: 0.26 * calm }))
      return out
    },
  },
  // Dark ribs: something bowed, a hull that answers now and then, a bell that still marks a watch nobody stands.
  wrecks: {
    bpm: 46, beats: 4,
    bar(i, m, rand) {
      const b = i % 15
      const calm = (1 - 0.5 * m.near) * (1 - 0.4 * m.dry)
      const out: Note[] = rand() < 0.3 ? [{ by: 'iron', at: Math.floor(rand() * 7) * 0.5, n: rand() < 0.5 ? -24 : -19, len: 3, vel: 0.13 + 0.1 * rand(), pan: rand() * 1.4 - 0.7 }] : []
      if (b === 10) for (const at of [0, 0.5, 2, 2.5]) out.push({ by: 'bell', at, n: 7, len: 5, vel: 0.12 * calm, pan: 0.5 })
      if (b >= 10) return [...out, ...thirst(m, 4)]
      const chord = ([[-24, -17, -12], [-23, -16, -12], [-26, -14, -9], [-19, -12, -4]] as const)[Math.floor(b / 2) % 4]!
      if (b % 2 === 0) out.push(...hold('bow', chord, 7.8, 0.15 * calm))
      out.push(...omen(m, i, 4))
      if (m.dry > 0.5) return [...out, ...thirst(m, 4)]
      if (b >= 2 && b < 4) out.push(...sing('bow', A, A4, { i: b - 2, beats: 4, up: -12, vel: 0.42 * calm, pan: -0.15 }))
      if (b >= 6 && b < 8) out.push(...sing('bow', B, B4, { i: b - 6, beats: 4, up: -12, vel: 0.4 * calm, pan: -0.15 }))
      if (b === 8) out.push({ by: 'flute', at: 1, n: 12, len: 2.6, vel: 0.12 * calm, bend: -2, pan: 0.6 })
      return out
    },
  },
  // Cold machinery in five: a pump that never stopped, glass, and fifths with nothing between them.
  brine: {
    bpm: 60, beats: 5,
    bar(i, m, rand) {
      const b = i % 15
      const pump: Note[] = [{ by: 'drum', at: 0, n: -29, len: 1.2, vel: 0.2 }, { by: 'drum', at: 3, n: -31, len: 1.2, vel: 0.13 }]
      if (b >= 10) return [...(b < 13 ? pump : []), ...thirst(m, 5)]
      const chord = ([[-24, -17, -12, 2], [-26, -19, -7, 0], [-19, -12, -5, 5], [-17, -10, -3, 7]] as const)[Math.floor(b / 2) % 4]!
      const calm = (1 - 0.6 * m.near) * (1 - 0.5 * m.dry)
      const out = [...pump, ...omen(m, i, 5)]
      if (b % 2 === 0) out.push(...hold('hum', chord.slice(0, 3), 9.4, 0.09 * calm))
      for (const at of [0.5, 1.5, 2.5, 4]) if (rand() < 0.34) out.push({ by: 'glass', at, n: chord[1 + Math.floor(rand() * 3)]! + 12, len: 3, vel: 0.17 * calm, pan: rand() * 1.4 - 0.7 })
      if (m.dry > 0.5) return [...out, ...thirst(m, 5)]
      if (b >= 2 && b < 4) out.push(...sing('glass', A, A5, { i: b - 2, beats: 5, up: 12, vel: 0.36 * calm, legato: 1.6 }))
      if (b >= 6 && b < 8) out.push(...sing('glass', B, B5, { i: b - 6, beats: 5, up: 12, vel: 0.34 * calm, legato: 1.6 }))
      return out
    },
  },
  // Almost nothing: a chest with the tune in it, one note to a breath.
  throat: {
    bpm: 40, beats: 4,
    bar(i, m, rand) {
      const b = i % 18
      const calm = (1 - 0.5 * m.near) * (1 - 0.3 * m.dry)
      if (b >= 12) return thirst(m, 4)
      const out: Note[] = b % 3 === 0 ? hold('sub', [-24, -17], 11.5, 0.17 * calm) : []
      if (b % 3 === 1) out.push({ by: 'hum', at: 1, n: -11, len: 5, vel: 0.12 * calm, bend: -1, pan: 0.4 })
      if (m.dry > 0.5) return [...out, ...thirst(m, 4)]
      if (b >= 1 && b < 11) out.push({ by: 'hum', at: 0, n: TUNE[b - 1]! - 12, len: 3.4, vel: 0.34 * calm })
      if (b % 4 === 2 && rand() < 0.7) out.push({ by: 'glass', at: 2.5, n: 12 + PENTA[Math.floor(rand() * 5)]!, len: 5, vel: 0.1 * calm, pan: rand() - 0.5 })
      return out
    },
  },
}

/** Each keeper's own few bars. They tighten, thin out or slow down with what it has left. */
const keepers: Record<KeeperId, Piece> = {
  // A heavy dog of a march: three feet down and one that drags.
  doorstop: {
    bpm: m => 90 + 12 * m.hurt, beats: 4,
    bar(i, m) {
      const b = i % 8
      const angry = m.hurt >= 0.5
      const out: Note[] = [0, 1.5, 2.5].map(at => ({ by: 'drum', at, n: -26, len: 0.8, vel: at ? 0.44 : 0.6 }))
      out.push({ by: 'iron', at: 3, n: -12, len: 0.7, vel: 0.3, pan: 0.3 })
      if (angry) out.push({ by: 'iron', at: 1, n: -7, len: 0.5, vel: 0.22, pan: -0.3 }, { by: 'drum', at: 3.5, n: -21, len: 0.5, vel: 0.36 })
      if (b === 7) return out
      const riff = b % 2 ? [[0, -24], [1.5, -19], [2, -17], [3, -19]] : [[0, -24], [1.5, -21], [2, -24], [3, -26]]
      for (const [at, n] of riff as [number, number][]) out.push({ by: 'bow', at, n: n + (b >= 4 && b < 6 ? 5 : 0), len: at === 0 ? 1.4 : 0.8, vel: 0.42 })
      if (b >= 2 && b < 4) out.push(...sing('brass', A, [1, 0.5, 0.5, 1.5, 0.5], { i: 0, beats: 4, up: b === 3 ? -7 : -12, vel: 0.3 }))
      if (angry && b >= 4) out.push(...hold('brass', [-12, -5, 1], 0.5, 0.26, 2.5))
      return out
    },
  },
  // A slow waltz on one door: open, shut, a semitone apart.
  hinge: {
    bpm: m => 80 + 10 * m.hurt, beats: 3,
    bar(i, m) {
      const b = i % 16
      const low = [-24, -24, -28, -28, -19, -19, -17, -17][b % 8]!
      const out: Note[] = [{ by: 'sub', at: 0, n: low, len: 2.6, vel: 0.3 }, { by: 'stone', at: 0, n: -12, len: 0.4, vel: 0.36 }]
      for (const at of [1, 2]) out.push(...hold('bone', b % 2 ? [-4, 3] : [-5, 3], 0.6, 0.3, at))
      if (b % 4 === 3) out.push({ by: 'bow', at: 0, n: -5, len: 1.4, vel: 0.26, bend: 1 }, { by: 'bow', at: 1.5, n: -4, len: 1.4, vel: 0.24, bend: -1 })
      if (b >= 4 && b < 7) out.push(...sing('flute', A, A3, { i: b - 4, beats: 3, up: 12, vel: 0.34 }))
      if (b >= 8 && b < 11) out.push(...sing('flute', B, B3, { i: b - 8, beats: 3, up: 12, vel: 0.34 }))
      if (m.hurt > 0.45) for (const at of [0.5, 1.5, 2.5]) out.push({ by: 'glass', at, n: [12, 15, 19, 15][(b + at * 2) % 4 | 0]!, len: 0.8, vel: 0.2, pan: at / 2 - 0.8 })
      return out
    },
  },
  // A shanty with holes in it. In the holes you hear where it is.
  stowaway: {
    bpm: m => (m.hurt >= 0.5 ? 226 : 186), beats: 6,
    bar(i, m, rand) {
      const b = i % 8
      const bare = m.hurt >= 0.5
      const ticks: Note[] = [0, 1, 2, 3, 4, 5].filter(() => rand() < (bare ? 0.75 : 0.5)).map(at => ({ by: 'iron', at, n: 24, len: 0.2, vel: 0.1 + 0.05 * rand(), pan: rand() * 1.6 - 0.8 }))
      if (!bare && b % 4 === 3) return ticks
      const bass = [-24, -24, -26, -26, -28, -28, -17, -17][b]!
      const out: Note[] = [...ticks, { by: 'wood', at: 0, n: -14, len: 0.5, vel: 0.44 }, { by: 'wood', at: 3, n: -9, len: 0.4, vel: 0.3 }]
      out.push({ by: 'pluck', at: 0, n: bass, len: 1.6, vel: 0.5 }, { by: 'pluck', at: 3, n: bass + 7, len: 1.4, vel: 0.36 })
      const line = [[0, 0, 3, 5], [5, 7, 5, 3], [3, 5, 0, -2], [-2, 0, 0, 0], [0, 3, 5, 7], [10, 7, 5, 3], [3, 5, 2, 0], [0, 0, 0, 0]][b]!
      for (const [k, at] of [0, 2, 3, 5].entries()) out.push({ by: 'pluck', at, n: line[k]!, len: 1, vel: 0.4 - 0.05 * k, pan: 0.2 })
      if (bare) for (const at of [1, 4]) out.push(...hold('reed', [bass + 12, bass + 19], 0.6, 0.3, at))
      return out
    },
  },
  // The pipes play where the tide stands: low, middle, high, middle. Every trunk it loses takes a rank of them away.
  siphon: {
    bpm: 72, beats: 4,
    bar(i, m) {
      const tide = i % 4
      const lost = m.hurt >= 0.64 ? 2 : m.hurt >= 0.31 ? 1 : 0
      const chord = ([[0, 3, 7], [-4, 0, 3], [5, 8, 12], [-5, -1, 5]] as const)[Math.floor(i / 2) % 4]!
      const out: Note[] = [{ by: 'pipe', at: 0, n: chord[0]! - 24 + (chord[0]! < -3 ? 12 : 0), len: 3.7, vel: 0.4 }, { by: 'drum', at: 0, n: -28, len: 1, vel: 0.42 }, { by: 'drum', at: 2, n: -31, len: 1, vel: 0.26 }]
      const up = tide === 0 ? -12 : tide === 2 ? 12 : 0
      const silenced = (tide === 2 && lost > 0) || (tide !== 0 && lost > 1)
      if (!silenced) for (let k = 0; k < 8; k++) if (k !== 3 && k !== 6) out.push({ by: 'pipe', at: k / 2, n: chord[[0, 1, 2, 0, 1, 2, 1, 0][k]!]! + up, len: 0.42, vel: 0.24, pan: tide / 2 - 0.5 })
      if (i % 8 >= 6) out.push(...sing('hum', i % 16 < 8 ? A : B, i % 16 < 8 ? A4 : B4, { i: (i % 8) - 6, beats: 4, vel: 0.3 }))
      if (lost) out.push({ by: 'glass', at: 1.5, n: chord[2]! + 12, len: 3, vel: 0.2, pan: 0.6 })
      return out
    },
  },
  // A lullaby in the wrong direction: the one who sings it is the one falling asleep, and has less breath for every line.
  cork: {
    bpm: m => 60 - 22 * Math.max(0, m.hurt - 0.4), beats: 3,
    bar(i, m) {
      const breath = m.hurt >= 0.88 ? 1 : Math.ceil(5 * (1 - 0.72 * m.hurt))
      const rest = Math.round(5 * m.hurt)
      const b = i % (8 + rest)
      const last = m.hurt >= 0.88
      if (last) return i % 3 === 0 ? [{ by: 'hum', at: 0, n: -9, len: 5, vel: 0.34, bend: -2 }] : []
      if (b >= 8) return []
      const rock = ([[-21, -14, -5], [-26, -14, -7], [-16, -9, -2], [-21, -14, -5]] as const)[Math.floor(b / 2)]!
      const out: Note[] = [{ by: 'sub', at: 0, n: rock[0], len: 2.4, vel: 0.44 }]
      if (m.hurt < 0.7) out.push({ by: 'reed', at: 1, n: rock[1], len: 0.9, vel: 0.24 }, { by: 'reed', at: 2, n: rock[2], len: 0.9, vel: 0.2 })
      const second = b >= 4
      const line = second ? [...B.slice(0, 4), 3] : A
      out.push(...sing('hum', line.slice(0, breath), second ? B3 : A3, { i: b % 4, beats: 3, up: -12, vel: 0.46 }))
      return out
    },
  },
  // Your tune, played back at you upside down and one step behind, then half a step.
  bell: {
    bpm: m => 104 + 14 * m.hurt, beats: 4,
    bar(i, m) {
      const b = i % 8
      const first = b % 2 === 0
      const line = first ? A : B
      const lens = first ? [1, 0.5, 0.5, 1.5, 0.5] : [0.5, 0.5, 1, 0.5, 1.5]
      const low = [-24, -24, -28, -26, -19, -19, -17, -17][b]!
      const out: Note[] = [0, 0.75, 2, 2.75].map(at => ({ by: 'drum', at, n: -28, len: 0.5, vel: at % 2 ? 0.26 : 0.46 }))
      if (i % 16 === 15) return out
      for (const at of [0, 1.5, 3]) out.push({ by: 'bow', at, n: low, len: 1, vel: 0.36 })
      if (b < 6) out.push(...sing('felt', line, lens, { i: 0, beats: 4, vel: 0.4, pan: -0.45 }))
      const behind = m.hurt >= 0.5 ? 0.5 : 1
      // Turned over around F, so what climbs for you sinks for Pell.
      out.push(...sing('glass', line.map(n => 3 - n), lens, { i: 0, beats: 4, at: behind, up: 0, vel: 0.26, pan: 0.45 }))
      if (m.hurt >= 0.5) out.push({ by: 'iron', at: 1, n: -5, len: 0.4, vel: 0.2 }, { by: 'iron', at: 3, n: -5, len: 0.4, vel: 0.24 })
      return out
    },
  },
}

/** The climb after the wheel is sixteen bars of four, whatever it lasts. */
const CLIMB_BPM = (16 * 4 * 60) / CLIMB_SECONDS
const endings: Record<EndingId, Piece> = {
  // It arrives, it is glorious, and at the very top it starts to go flat.
  open: {
    bpm: CLIMB_BPM, beats: 4,
    bar(i) {
      const out: Note[] = []
      if (i < 13) {
        const vel = 0.24 + 0.024 * i
        const chord = ([[-24, -12, -5, 4], [-19, -12, -3, 5], [-17, -5, -1, 4], [-15, -3, 0, 4], [-19, -7, -3, 2], [-17, -10, -1, 5]] as const)[i < 1 ? 0 : i === 12 ? 0 : (i - 1) % 6]!
        out.push(...hold('brass', chord, 3.8, vel * 0.8), ...hold('hum', [chord[1], chord[2]], 3.9, vel * 0.6))
        for (const at of i < 4 ? [0, 2] : [0, 1, 2, 3]) out.push({ by: 'drum', at, n: -29, len: 0.9, vel: vel * (at ? 0.7 : 1.1) })
      }
      const bright = (notes: readonly number[]) => notes.map(n => (n === 3 ? 4 : n))
      if (i >= 2 && i < 4) out.push(...sing('brass', bright(A), A4, { i: i - 2, beats: 4, vel: 0.44 }))
      if (i >= 4 && i < 6) out.push(...sing('brass', bright(B), B4, { i: i - 4, beats: 4, vel: 0.46 }))
      if (i >= 8 && i < 10) out.push(...sing('brass', bright(A), A4, { i: i - 8, beats: 4, up: 12, vel: 0.5 }), ...sing('bell', bright(A), A4, { i: i - 8, beats: 4, up: 12, vel: 0.24 }))
      if (i >= 10 && i < 12) out.push(...sing('brass', bright(B), B4, { i: i - 10, beats: 4, up: 12, vel: 0.52 }), ...sing('bell', bright(B), B4, { i: i - 10, beats: 4, up: 12, vel: 0.24 }))
      if (i === 12) out.push(...hold('bell', [0, 4, 7, 12], 6, 0.26))
      if (i === 13) out.push(...[-24, -5, 0, 4].map((n, k): Note => ({ by: 'brass', at: 0, n, len: 6.5, vel: 0.36 - 0.04 * k, bend: [-1, -2, -1, -3][k]!, pan: k / 2 - 0.75 })))
      if (i === 15) out.push(...sing('felt', [0, -2, 0], [1, 1.5, 5], { i: 0, beats: 4, vel: 0.3 }))
      return out
    },
  },
  // Two voices, low, never quite together, and four old bodies sitting down one after another on the way up.
  shut: {
    bpm: CLIMB_BPM, beats: 4,
    bar(i) {
      const out: Note[] = i < 15 && i % 2 === 0 ? [{ by: 'sub', at: 0, n: [-24, -28, -19, -21, -26, -28, -19, -24][i / 2]!, len: 7.6, vel: 0.36 }] : []
      if (i === 2 || i === 5 || i === 8 || i === 11) out.push({ by: 'drum', at: 2, n: -31, len: 2, vel: 0.5 }, { by: 'iron', at: 2.05, n: -24, len: 2, vel: 0.12 })
      if (i >= 1 && i < 5) out.push(...sing('hum', A, twice(A4), { i: i - 1, beats: 4, up: -12, vel: 0.44, pan: -0.3 }))
      if (i >= 6 && i < 10) {
        out.push(...sing('hum', B, twice(B4), { i: i - 6, beats: 4, up: -12, vel: 0.44, pan: -0.3 }))
        out.push(...sing('hum', [-9, -12, -16, -14, -9], twice(B4), { i: i - 6, beats: 4, at: 0.25, vel: 0.36, pan: 0.35 }))
      }
      if (i >= 11 && i < 13) {
        out.push(...sing('hum', A, A4, { i: i - 11, beats: 4, up: -12, vel: 0.36, pan: -0.3 }))
        out.push(...sing('hum', [-16, -14, -9, -9, -14], A4, { i: i - 11, beats: 4, at: 0.25, vel: 0.32, pan: 0.35 }))
      }
      if (i === 14) out.push(...hold('hum', [-12, -5], 7, 0.34))
      if (i > 11) out.push({ by: 'glass', at: [1, 2.5, 0.5, 3][i - 12] ?? 1, n: [19, 12, 24, 15][i - 12] ?? 12, len: 5, vel: 0.13, pan: [0.6, -0.5, 0.2, -0.7][i - 12] ?? 0 })
      return i > 15 ? [] : out
    },
  },
  // The whole tune at last, slowly, then once more with everybody in it, one of them off key.
  ring: {
    bpm: CLIMB_BPM, beats: 4,
    bar(i) {
      if (i > 15) return []
      const second = i >= 8
      const b = i % 8
      const half = b < 4 ? A : B
      const lens = twice(b < 4 ? A4 : B4)
      const at = { i: b % 4, beats: 4 }
      const out = sing('bell', half, lens, { ...at, vel: second ? 0.32 : 0.36, legato: 1.8 })
      // The harmony changes under every note, as it was meant to.
      let t = -(b % 4) * 4
      for (const [k, len] of lens.entries()) {
        const chord = HARMONY[(b < 4 ? 0 : 5) + k]!
        if (t >= 0 && t < 4) out.push(...hold(second ? 'reed' : 'hum', chord, len * 1.05, second ? 0.27 : 0.2, t), { by: 'sub', at: t, n: chord[0]!, len, vel: 0.26 })
        t += len
      }
      if (second) out.push(...sing('flute', half, lens, { ...at, up: 12, vel: 0.26, pan: 0.3 }))
      if (i >= 4) out.push(...sing('whistle', half, lens, { ...at, at: 0.12, vel: second ? 0.24 : 0.18, pan: -0.4 }))
      if (i === 15) out.push(...hold('glass', [12, 16, 19, 24], 9, 0.17, 2))
      return out
    },
  },
}

export type PieceId = 'title' | 'dock' | 'hall' | 'ringing' | PlaceName | KeeperId | EndingId

export const PIECES: Record<PieceId, Piece> = {
  ...places, ...keepers, ...endings,
  // The tune alone in the dusk, then with something under it, then only the dusk.
  title: {
    bpm: 52, beats: 4,
    bar(i) {
      const b = i % 22
      if (b >= 16) return []
      const chords = [[-24, -12, -5], [-24, -12, -5, 3], [-24, -12, -5, 3], [-21, -9, -2], [-16, -9, 0], [-26, -14, -7, 2], [-24, -12, -5], [-24, -12], [-19, -12, -4, 3], [-21, -9, -2, 7], [-16, -9, -5, 0], [-17, -10, -7, -2], [-24, -12, -5, 2], [-24, -12, -5, 3]] as const
      const chord = chords[b]
      const out: Note[] = chord ? hold('reed', chord, 4.1, b < 8 ? 0.12 : 0.17) : []
      if (b >= 2 && b < 4) out.push(...sing('felt', A, A4, { i: b - 2, beats: 4, vel: 0.52, legato: 1.5 }))
      if (b >= 4 && b < 6) out.push(...sing('felt', B, B4, { i: b - 4, beats: 4, vel: 0.5, legato: 1.5 }))
      if (b >= 8 && b < 10) out.push(...sing('felt', A, A4, { i: b - 8, beats: 4, vel: 0.5, legato: 1.5 }), ...sing('bell', A, A4, { i: b - 8, beats: 4, up: 12, vel: 0.12, legato: 2 }))
      if (b >= 10 && b < 12) out.push(...sing('felt', B, B4, { i: b - 10, beats: 4, vel: 0.5, legato: 1.5 }), ...sing('bell', B, B4, { i: b - 10, beats: 4, up: 12, vel: 0.12, legato: 2 }))
      if (b === 14) out.push(...sing('whistle', [0, 3, 5], [1, 1, 3], { i: 0, beats: 4, at: 1, vel: 0.1, pan: 0.6 }))
      return out
    },
  },
  // A small waltz on a set that has stood on the same shelf for nineteen years. Deeper docks get less of it.
  dock: {
    bpm: m => 96 - 5 * m.dock, beats: 3,
    bar(i, m) {
      const b = i % 40
      if (b >= 32) return []
      const again = b >= 16
      const k = b % 16
      const chord = ([[-12, -5, 3], [-9, -2, 7], [-14, -7, 2], [-14, -7, -2], [-16, -4, 3], [-14, -9, -2], [-12, -5, 3], [-14, -7, -4], [-16, -4, 3], [-9, -2, 3], [-17, -5, -2], [-19, -4, 0], [-19, -4, 0], [-14, -7, 2], [-9, -2, 3], [-9, -2, 3]] as const)[k]!
      const out: Note[] = [{ by: 'pluck', at: 0, n: chord[0], len: 1.4, vel: 0.44 }]
      if (m.dock < 4) for (const at of [1, 2]) out.push(...hold('reed', [chord[1], chord[2]], 0.55, 0.2, at))
      const line = [0, 3, 5, 7, 5, -2, 3, 5, 0, -2, 0, 0, 3, 5, 7, 10, 7, 5, 3, 5, 3, 0, -2, 0, 3]
      const lens = [2, 1, 1, 2, 5, 1, 1, 1, 1, 3, 6, 2, 1, 1, 2, 3, 1, 1, 1, 1, 1, 1, 2, 1, 5]
      out.push(...sing(m.dock < 5 ? 'reed' : 'hum', line, lens, { i: k, beats: 3, up: again ? 12 : 0, vel: again ? 0.3 : 0.42 }))
      if (again && m.dock < 3) out.push(...sing('felt', line, lens, { i: k, beats: 3, vel: 0.3 }))
      return out
    },
  },
  // The hall of the wheel: the tune with a hole for every mark that is still missing.
  hall: {
    bpm: 44, beats: 4,
    bar(i, m) {
      const b = i % 12
      const out: Note[] = b % 4 === 0 && b < 8 ? hold('sub', [-24, -17], 15, 0.13) : []
      const known = (from: number) => (_: Note, k: number) => m.marks[from + k]
      const whole = (notes: readonly number[], lens: readonly number[], from: number, bar: number) => {
        const starts = lens.map((_, k) => lens.slice(0, k).reduce((a, l) => a + l, 0))
        return notes.map((n, k): Note => ({ by: 'bell', at: starts[k]! - bar * 4, n, len: 5, vel: 0.3 })).filter(known(from)).filter(n => n.at >= 0 && n.at < 4)
      }
      if (b >= 1 && b < 3) out.push(...whole(A, A4, 0, b - 1))
      if (b >= 4 && b < 6) out.push(...whole(B, B4, 5, b - 4))
      return out
    },
  },
  // Under the ringing there is only the floor of the sea; the bells are the player's.
  ringing: {
    bpm: 60, beats: 4,
    bar: (i, m) => (i % 2 ? [] : hold('sub', m.rung > 4 ? [-24, -17] : [-24], 8.4, 0.16 + 0.02 * m.rung)),
  },
}
