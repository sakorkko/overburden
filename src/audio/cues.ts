import { ORES, placeIndexAt, type OreId } from '../sim/content.ts'
import type { GameEvent, KeeperCue } from '../sim/events.ts'
import { fightIn, type Lease } from '../sim/lease.ts'
import { RELIC_IDS } from '../sim/relics.ts'
import { TUNE } from '../sim/script.ts'
import { T } from '../sim/world.ts'
import { heardFrom, EARSHOT } from './around.ts'
import { CREATURE_CUES, keeperCue } from './beasts.ts'
import { BELL, GLASS, IRON, RANK, SHELL, STONE, TIMBER, hz, type Body, type Cut, type Desk, type Strip } from './desk.ts'

/** A block of each place's rock giving way, recorded, and the written crumbs that fall with it or stand in for it. */
const CRUMBS = [
  { clip: 'break-stone', f: 480, body: STONE, ring: 170 }, { clip: 'break-shell', f: 900, body: SHELL, ring: 380 }, { clip: 'break-metal', f: 620, body: IRON, ring: 230 },
  { clip: 'break-crystal', f: 760, body: STONE, ring: 290 }, { clip: 'break-flesh', f: 260, body: TIMBER, ring: 100 },
] as const

/** Each ore's own chime: notes in semitones from D, seconds between them, and what they are struck on. Dearer means more of it, for longer. */
const CHIMES: Record<OreId, { notes: readonly number[]; gap: number; body: Body; len: number; level: number }> = {
  tinshell: { notes: [12], gap: 0, body: [[1, 1, 1], [2.9, 0.4, 0.4]], len: 0.28, level: 0.42 },
  verdigris: { notes: [5, 12], gap: 0.06, body: IRON, len: 0.5, level: 0.28 },
  amberwrack: { notes: [3, 7, 12], gap: 0.065, body: [[1, 1, 1], [2, 0.5, 0.8], [3, 0.15, 0.5]], len: 0.8, level: 0.27 },
  pearlstone: { notes: [10, 15, 19], gap: 0.075, body: [[1, 1, 1], [4, 0.12, 0.4]], len: 1.2, level: 0.3 },
  stormglass: { notes: [7, 12, 14, 19], gap: 0.055, body: GLASS, len: 1.6, level: 0.24 },
  abyssite: { notes: [-12, 0, 3, 10, 15], gap: 0.08, body: BELL, len: 2.2, level: 0.2 },
  heartsalt: { notes: [-9, 0, 3, 7, 10, 15, 19], gap: 0.085, body: [[1, 1, 1], [2, 0.35, 0.7], [3, 0.12, 0.5]], len: 2.8, level: 0.24 },
}
/** A streak climbs this ladder, which is the tune's own five notes. */
const LADDER = [0, 3, 5, 7, 10, 12, 15, 17, 19] as const

const thump = (s: Strip, f: number, level: number, len = 0.22, at = 0) => s.tone({ at, f, to: f * 0.42, len, level })
const plateNote = (n: number) => hz(TUNE[n]!)

/** Buying a part is heard as that part being fitted; a store is a clink on the shelf. */
const FITTED: Record<Extract<GameEvent, { type: 'bought' }>['what'], (s: Strip) => void> = {
  drill: s => {
    for (let i = 0; i < 7; i++) s.struck(IRON, { at: i * 0.055, f: 420 + i * 22, len: 0.07, level: 0.4 })
    s.tone({ at: 0.45, f: 70, to: 210, type: 'sawtooth', dark: 700, len: 0.7, attack: 0.3, level: 0.5 })
    s.struck(IRON, { at: 1.05, f: 300, len: 0.6, level: 0.5 })
  },
  tank: s => {
    s.struck(IRON, { f: 118, len: 0.9, level: 0.6 })
    for (let i = 0; i < 9; i++) s.tone({ at: 0.18 + i * 0.09, f: 180 + i * 34, to: 260 + i * 46, len: 0.1, level: 0.36 })
    s.hiss({ at: 0.15, f: 420, to: 900, len: 0.9, attack: 0.1, level: 0.3 })
    s.struck(IRON, { at: 1.08, f: 340, len: 0.3, level: 0.45 })
  },
  hull: s => {
    s.struck(IRON, { f: 96, len: 1.1, level: 0.6 })
    for (const at of [0.2, 0.38, 0.56, 0.74]) {
      s.struck(IRON, { at, f: 540, len: 0.22, level: 0.45 })
      thump(s, 170, 0.5, 0.08, at)
    }
  },
  hold: s => {
    s.struck(TIMBER, { f: 130, len: 0.4, level: 0.8 })
    s.throat({ at: 0.18, f: 90, to: 190, rough: 24, formants: [480, 1050], q: 9, len: 0.5, attack: 0.1, level: 0.5 })
    s.struck(TIMBER, { at: 0.68, f: 105, len: 0.45, level: 0.9 })
    s.struck(IRON, { at: 0.74, f: 640, len: 0.2, level: 0.3 })
  },
  jets: s => {
    for (const at of [0, 0.13]) s.struck(IRON, { at, f: 380, len: 0.15, level: 0.4 })
    for (const [at, len] of [[0.3, 0.2], [0.55, 0.2], [0.8, 0.9]] as const) s.hiss({ at, f: 720, to: 420, len, attack: 0.03, level: 0.7 })
    s.tone({ at: 0.8, f: 60, to: 110, len: 0.8, level: 0.5 })
  },
  sight: s => {
    for (const [at, f] of [[0, 760], [0.12, 900], [0.24, 1080]] as const) s.struck(SHELL, { at, f, len: 0.07, level: 0.4 })
    s.struck(GLASS, { at: 0.42, f: hz(19), len: 1.6, level: 0.36 })
    s.tone({ at: 0.42, f: hz(7), len: 1.2, level: 0.2 })
  },
  flare: s => shelf(s, 0), charge: s => shelf(s, 3), prop: s => shelf(s, 5), patch: s => shelf(s, 7), flask: s => shelf(s, 10),
}
const shelf = (s: Strip, n: number) => {
  s.struck(TIMBER, { f: 210, len: 0.12, level: 0.5 })
  s.struck(GLASS, { at: 0.02, f: hz(n + 7), len: 0.55, level: 0.36 })
}

/** What the interface can ask for, for things only it knows about. */
const TAPS = {
  move: s => s.struck(TIMBER, { f: 620, len: 0.04, level: 0.3 }),
  pick: s => { s.struck(TIMBER, { f: 420, len: 0.07, level: 0.5 }); s.struck(IRON, { at: 0.03, f: 700, len: 0.12, level: 0.16 }) },
  back: s => s.struck(TIMBER, { f: 300, len: 0.08, level: 0.45 }),
  page: s => s.hiss({ f: 1000, to: 650, q: 1, len: 0.22, attack: 0.06, level: 0.34 }),
  // Unrolled, and flattened on the desk.
  chart: s => {
    s.hiss({ f: 700, to: 1500, q: 0.7, len: 0.42, attack: 0.18, level: 0.42 })
    for (const at of [0.3, 0.41]) thump(s, 150, 0.4, 0.1, at)
  },
  // A pen, then the stamp.
  sign: s => {
    for (const [at, len] of [[0, 0.16], [0.17, 0.1], [0.3, 0.26]] as const) s.hiss({ at, f: 1500, to: 1100, q: 2, len, attack: 0.04, level: 0.24 })
    stamp(s, 0.75)
  },
} satisfies Record<string, (s: Strip) => void>
export type Tap = keyof typeof TAPS

const stamp = (s: Strip, at: number) => {
  thump(s, 130, 0.8, 0.16, at)
  s.struck(TIMBER, { at, f: 240, len: 0.12, level: 0.6 })
  s.hiss({ at: at + 0.01, f: 600, len: 0.08, level: 0.4 })
}

/** An old adding machine: keys, faster and faster, the lever, the bell, and the Trust's stamp. */
const tally = (s: Strip, count: number) => {
  const keys = Math.min(16, 3 + count)
  let at = 0
  for (let i = 0; i < keys; i++) {
    s.struck(TIMBER, { at, f: 520 + 14 * i, len: 0.045, level: 0.42 })
    s.tone({ at, f: hz(LADDER[Math.min(8, Math.floor((i * 9) / keys))]! + 12), type: 'triangle', len: 0.07, level: 0.14 })
    at += 0.11 - 0.004 * i
  }
  if (!s.clip('coins', { at, level: 0.6 })) for (const d of [0.04, 0.09, 0.14]) s.struck(IRON, { at: at + d, f: 300 - d * 500, len: 0.09, level: 0.3 })
  s.struck(BELL, { at: at + 0.2, f: hz(12), len: 1.4, level: 0.3 })
  stamp(s, at + 0.42)
}

const ENDS: ReadonlySet<KeeperCue> = new Set(['slam', 'close', 'spit', 'settle', 'letgo'])

/** One short sound for everything the game reports. */
export function createCues(desk: Desk) {
  const { ctx, effects, engine } = desk
  /** When each kind of clutter was last heard: blasts and threaded veins report a dozen at once. */
  const heard = new Map<string, number>()
  const often = (name: string, gap: number) => {
    const last = heard.get(name) ?? -1
    if (ctx.currentTime - last < gap) return true
    heard.set(name, ctx.currentTime)
    return false
  }
  /** A keeper's rush or breath still sounding: it stops where the keeper does. */
  let going: Cut | undefined
  /** At the Bell. */
  const here = (level: number, build: (s: Strip) => void, more: { wet?: number; delay?: number; rank?: number } = {}) => desk.play(effects, { level, ...more }, build)

  return {
    tap: (what: Tap) => { here(0.5, TAPS[what], { wet: 0.05 }) },

    react(e: GameEvent, lease: Lease) {
      /** At its own place in the rock. */
      const there = (x: number, y: number, level: number, build: (s: Strip) => void, rank: number = RANK.effect) => {
        const { level: near, far, pan, dull, wet } = heardFrom(lease, x, y)
        if (far < EARSHOT) return desk.play(effects, { level: level * near, pan, dull, wet, rank }, build)
      }
      /** A warning: loud enough wherever it is in the room, with everything else stepping back. */
      const warn = (x: number, y: number, level: number, seconds: number, build: (s: Strip) => void) => {
        const { level: near, far, pan, wet } = heardFrom(lease, x, y)
        if (far > EARSHOT) return
        desk.duck(engine, 0.3, seconds)
        desk.duck(desk.score, 0.3, seconds)
        return desk.play(effects, { level: level * Math.max(0.6, near), pan, wet, rank: RANK.tell }, build)
      }

      switch (e.type) {
        case 'dug': {
          if (often('dug', 0.035)) return
          const { clip, f, body, ring } = CRUMBS[placeIndexAt(e.y)]!
          const what = e.tile === T.SLAB ? 'break-stone' : e.tile === T.DUST ? 'dust-burst' : clip
          return void there(e.x + 0.5, e.y + 0.5, 0.75, s => {
            const recorded = e.tile !== T.PROP && s.clip(what, { level: 0.9 })
            s.hiss({ f: f * (0.85 + 0.3 * Math.random()), to: f * 0.6, q: 0.7, len: 0.16, level: recorded ? 0.2 : 0.55 })
            s.struck(e.tile === T.SLAB ? STONE : body, { f: ring * (0.9 + 0.2 * Math.random()), len: 0.12, level: recorded ? 0.25 : 0.4 })
            if (e.tile === T.BRINE) s.hiss({ at: 0.03, f: 1500, to: 700, len: 0.8, level: s.clip('brine', { at: 0.03 }) ? 0.35 : 0.6 })
          }, RANK.clutter)
        }
        case 'ore': {
          // A whole threaded vein arrives in one step: spread it out like a hand over keys.
          const now = ctx.currentTime
          const from = Math.max(now, (heard.get('ore') ?? -1) + 0.07)
          if (from > now + 0.6) return
          heard.set('ore', from)
          if (!e.kept) return void here(0.5, s => { s.struck(STONE, { f: 260, len: 0.14, level: 0.6 }); s.struck(STONE, { at: 0.1, f: 210, len: 0.12, level: 0.4 }) }, { delay: from - now })
          const { notes, gap, body, len, level } = CHIMES[e.ore]
          const up = lease.streak.ore === e.ore ? LADDER[Math.min(LADDER.length, lease.streak.n) - 1]! : 0
          const rich = ORES.findIndex(o => o.id === e.ore)
          return void here(0.95, s => {
            s.struck(STONE, { f: 190, len: 0.1, level: 0.35 })
            for (const [i, n] of notes.entries()) s.struck(body, { at: 0.02 + i * gap, f: hz(n + up), len, level: level * (1 - 0.05 * i) })
            if (e.ore === 'heartsalt') for (const at of [0, 0.19]) thump(s, 84, 0.7, 0.3, at)
            if (e.pushedOut) s.struck(STONE, { at: 0.22, f: 230, len: 0.12, level: 0.4 })
          }, { delay: from - now, wet: 0.1 + 0.07 * rich })
        }
        case 'landed': {
          if (e.speed < 2 || often('landed', 0.08)) return
          const hard = Math.min(1, e.speed / 15)
          return void here(0.2 + 0.7 * hard, s => {
            thump(s, 118 - 45 * lease.load, 0.9, 0.16 + 0.16 * hard + 0.1 * lease.load)
            if (s.clip('land', { level: 0.2 + 0.6 * hard, rate: 1.05 - 0.2 * lease.load })) return
            s.hiss({ f: 260, to: 120, type: 'lowpass', len: 0.14 + 0.1 * hard, level: 0.4 })
            if (hard > 0.5) s.struck(IRON, { f: 210 - 60 * lease.load, len: 0.5 * hard, level: 0.4 * hard })
            if (lease.load > 0.3) for (const at of [0.05, 0.1]) s.struck(STONE, { at, f: 330 + 200 * Math.random(), len: 0.08, level: 0.24 * lease.load })
          })
        }
        case 'hurt': {
          // Pressure reports every step; the creaking hull in `bell.ts` speaks for it.
          if (e.cause === 'pressure') return
          // Standing in the tide does too: that one goes on hissing.
          if (e.cause === 'brine' && e.amount < 1) return often('tide', 0.5) ? undefined : void here(0.5, s => s.hiss({ f: 1400, to: 900, q: 0.6, len: 0.7, attack: 0.15, level: 0.5 }))
          if (often('hurt', 0.12)) return
          return void here(1, s => {
            thump(s, 150, 0.7, 0.3)
            s.struck(IRON, { f: 172, len: 0.7, level: 0.55 })
            if (e.cause === 'brine') s.hiss({ f: 1400, to: 600, q: 0.6, len: 1.1, attack: 0.02, level: 0.6 })
            if (e.cause === 'dust') s.hiss({ f: 500, to: 200, len: 0.6, level: 0.6 })
            if (e.cause === 'fall') s.struck(IRON, { at: 0.06, f: 96, len: 0.9, level: 0.5 })
          }, { rank: RANK.tell })
        }
        case 'ping': return void here(0.42, s => {
          s.tone({ f: hz(24), to: hz(24) * 0.985, len: 1.7, level: 0.5 })
          s.tone({ f: hz(12), len: 0.9, level: 0.3 })
          s.tone({ at: 0.32, f: hz(24) * 0.985, len: 1, level: 0.1 })
        }, { wet: 0.7 })
        case 'denied':
          if (e.reason === 'slab' || e.reason === 'iron' || e.reason === 'stone') return void here(0.6, s => {
            for (const at of [0, 0.09]) s.struck(e.reason === 'iron' ? IRON : STONE, { at, f: e.reason === 'iron' ? 260 : 340, len: e.reason === 'iron' ? 0.9 : 0.2, level: 0.55 })
            s.hiss({ f: 1500, len: 0.05, level: 0.4 })
          })
          return void here(0.42, s => { for (const at of [0, 0.11]) s.tone({ at, f: 146, to: 130, type: 'square', dark: 520, len: 0.1, level: 0.5 }) })
        case 'store': return void there(e.x, e.y, 0.8, s => {
          if (e.store === 'flare') {
            s.hiss({ f: 1250, to: 600, q: 0.9, len: 1.7, attack: 0.02, level: 0.5 })
            s.tone({ f: 190, to: 520, len: 0.3, level: 0.4 })
          }
          if (e.store === 'charge') {
            s.struck(IRON, { f: 300, len: 0.2, level: 0.5 })
            s.hiss({ at: 0.05, f: 1050, to: 1350, q: 2, len: 1.1, hold: 0.9, level: 0.3 })
            for (let i = 0; i < 8; i++) s.tone({ at: 1.06 * (1 - (1 - i / 8) ** 1.5), f: hz(12 + i), type: 'triangle', len: 0.06, level: 0.42 })
          }
          if (e.store === 'prop') for (const at of [0, 0.12, 0.24]) s.struck(TIMBER, { at, f: 165 + at * 160, len: 0.18, level: 0.8 })
          if (e.store === 'patch') s.hiss({ f: 260, to: 600, q: 1.5, len: 0.5, attack: 0.15, level: 0.8 })
          if (e.store === 'flask') {
            for (let i = 0; i < 6; i++) s.tone({ at: i * 0.1, f: 170 + i * 45, to: 260 + i * 60, len: 0.11, level: 0.5 })
            s.struck(BELL, { at: 0.62, f: hz(7), len: 0.8, level: 0.3 })
          }
        })
        case 'blast':
          desk.duck(engine, 0.3, 0.7)
          desk.duck(desk.score, 0.35, 1)
          return void there(e.x, e.y, 1.1, s => {
            // Only a gas pocket goes off this small.
            if (e.radius < 2 && s.clip('gas')) return s.hiss({ f: 900, to: 220, q: 0.6, len: 0.5, level: 0.6 })
            s.tone({ f: 105, to: 24, len: 1.2, level: 1 })
            if (s.clip('blast')) return
            s.hiss({ f: 1800, to: 90, type: 'lowpass', q: 0.4, len: 1.1, level: 1 })
            s.hiss({ at: 0.1, f: 300, to: 110, len: 1.8, attack: 0.1, level: 0.5 })
            for (let i = 0; i < 6; i++) s.struck(STONE, { at: 0.35 + i * 0.13 * Math.random() + i * 0.06, f: 200 + 380 * Math.random(), len: 0.12, level: 0.2 })
          }, RANK.tell)

        case 'found': return void there(e.x, e.y, 0.8, s => {
          if (e.what === 'crate') {
            s.struck(TIMBER, { f: 150, len: 0.3, level: 0.9 })
            for (let i = 0; i < 7; i++) s.struck(STONE, { at: 0.1 + i * 0.05, f: 420 + 500 * Math.random(), len: 0.1, level: 0.36 })
            return
          }
          // What a keeper leaves: two of them, up out of the floor.
          if (e.what === 'offer') {
            s.hiss({ f: 500, to: 1400, len: 0.5, attack: 0.2, level: 0.25 })
            for (const [at, n] of [[0.1, 7], [0.24, 12], [0.55, 10], [0.69, 15]] as const) s.struck(GLASS, { at, f: hz(n + 12), len: 0.9, level: 0.3 })
            return
          }
          s.throat({ f: 80, to: 150, rough: 15, formants: [420, 900], q: 9, len: 0.9, attack: 0.2, level: 0.6 })
          s.struck(TIMBER, { at: 0.75, f: 120, len: 0.4, level: 0.6 })
          for (const [i, n] of [-5, 0, 7, 14].entries()) s.struck(GLASS, { at: 0.8 + i * 0.11, f: hz(n), len: 2.6, level: 0.22 })
        })
        case 'plate': return void here(0.8, s => {
          s.hiss({ f: 1100, to: 500, q: 1.6, len: 0.32, attack: 0.08, level: 0.4 })
          s.struck(IRON, { at: 0.1, f: 330, len: 0.3, level: 0.24 })
          s.struck(BELL, { at: 0.35, f: plateNote(e.n), len: 5.5, level: 0.5 })
          s.tone({ at: 0.35, f: plateNote(e.n) / 2, len: 4.5, attack: 0.05, level: 0.24 })
        }, { wet: 0.6, rank: RANK.tell })
        case 'relic':
          if (e.cue === 'hooked') return void here(0.7, s => {
            s.struck(IRON, { f: 420, len: 0.35, level: 0.45 })
            s.struck(IRON, { at: 0.16, f: 360, len: 0.3, level: 0.3 })
            // Every relic hangs with a note of its own over the same open fifth.
            const own = LADDER[RELIC_IDS.indexOf(e.relic) % LADDER.length]!
            for (const [i, n] of [-12, -5, own, own + 12].entries()) s.struck(BELL, { at: 0.24 + i * 0.07, f: hz(n), len: 3.2, level: 0.2 })
          }, { wet: 0.45 })
          if (e.cue === 'handed in') return void here(0.7, s => { stamp(s, 0); for (let i = 0; i < 8; i++) s.struck(IRON, { at: 0.2 + i * 0.045, f: 900 + 260 * Math.random(), len: 0.16, level: 0.2 }) })
          if (often('relic', 0.25)) return
          return void here(0.55, s => { for (const [at, n] of [[0, 0], [0.08, 7], [0.16, 12]] as const) s.struck(BELL, { at, f: hz(n), len: 0.9, level: 0.26 }) })
        case 'money': return void here(0.5, s => { if (!s.clip('coins', { level: 0.9 })) for (let i = 0; i < 5; i++) s.struck(IRON, { at: i * 0.05, f: 760 + 150 * i, len: 0.18, level: 0.3 }) })
        case 'bought': return void here(0.7, FITTED[e.what])
        case 'docked':
          return void here(0.85, s => {
            s.struck(IRON, { f: 142, len: 0.6, level: 0.5 })
            s.hiss({ f: 500, to: 260, len: 0.35, level: 0.35 })
            if (e.sale) tally(s, e.count)
            // Its fuel, poured in.
            else for (let i = 0; i < 3; i++) s.tone({ at: 0.15 + i * 0.1, f: 190 + i * 40, to: 280 + i * 50, len: 0.1, level: 0.24 })
            // A pump nobody has started for a very long time.
            if (e.first) {
              // It coughs four times on the recording. Written, it goes on from there and settles.
              if (s.clip('pump-start', { at: 0.4 })) for (let i = 0; i < 4; i++) thump(s, 88, 0.5 - 0.1 * i, 0.24, 2.2 + i * 0.45)
              else for (let i = 0; i < 5; i++) thump(s, 88, 0.6, 0.24, 0.5 + 1.7 * (1 - (1 - i / 5) ** 1.4))
              for (const [i, n] of [-21, -9, -2, 3, 7].entries()) s.tone({ at: 1.5 + i * 0.12, f: hz(n), type: 'triangle', len: 3.2, attack: 0.3, level: 0.17 })
            }
          }, { wet: 0.2 })
        case 'order': return void here(0.6, s => {
          for (const [i, n] of [3, 7, 10, 15].entries()) s.struck(BELL, { at: i * 0.12, f: hz(n), len: 1.8, level: 0.3 })
        }, { delay: 1.6, wet: 0.3 })
        // A lead weight touching bottom, and the line going taut.
        case 'sounded': return void here(0.5, s => {
          s.struck(TIMBER, { f: 190, len: 0.12, level: 0.5 })
          for (const [at, n] of [[0.06, 12], [0.2, 19]] as const) s.struck(BELL, { at, f: hz(n), len: 1.1, level: 0.26 })
        }, { wet: 0.35 })
        case 'undocked':
          if (often('undocked', 1)) return
          return void here(0.4, s => { s.struck(IRON, { f: 190, len: 0.25, level: 0.5 }); s.hiss({ f: 700, to: 400, len: 0.3, level: 0.5 }) })
        case 'lift': {
          const seconds = lease.ride?.seconds ?? 1
          return void here(0.62, s => {
            s.struck(IRON, { f: 160, len: 0.5, level: 0.6 })
            s.struck(IRON, { at: seconds - 0.05, f: 120, len: 0.7, level: 0.6 })
            if (s.clip('lift', { level: 2.5, at: 0.1, len: seconds })) return
            s.tone({ at: 0.1, f: 62, to: 92, type: 'sawtooth', dark: 330, len: seconds, attack: 0.35, hold: seconds - 0.5, level: 0.42, wobble: [4, 12] })
            s.hiss({ at: 0.1, f: 300, to: 420, len: seconds, attack: 0.4, hold: seconds - 0.6, level: 0.2 })
            for (let at = 0.4; at < seconds - 0.2; at += 0.21) s.struck(IRON, { at, f: 520, len: 0.06, level: 0.12 })
          })
        }
        case 'lost':
          going?.()
          going = undefined
          desk.duck(desk.score, 0.15, 2)
          return void here(0.8, s => {
            if (e.kind === 'towed') {
              for (const at of [0, 0.18]) s.struck(IRON, { at, f: 250, len: 0.4, level: 0.5 })
              for (let i = 0; i < 11; i++) s.struck(IRON, { at: 0.55 + i * 0.13, f: 430 - 8 * i, len: 0.07, level: 0.3 })
              for (const [i, n] of [-5, -7, -9, -12].entries()) s.tone({ at: 0.4 + i * 0.36, f: hz(n), type: 'triangle', len: 0.9, attack: 0.04, level: 0.32 })
              return
            }
            s.tone({ f: 120, to: 26, len: 1.4, level: 1 })
            s.hiss({ f: 1500, to: 120, type: 'lowpass', len: 1.3, level: 0.8 })
            for (const [at, f] of [[0, 130], [0.13, 210], [0.3, 170], [0.52, 96]] as const) s.struck(IRON, { at, f, len: 1.4, level: 0.5 })
            for (let i = 0; i < 5; i++) s.struck(GLASS, { at: 0.2 + i * 0.09, f: 900 + 500 * Math.random(), len: 0.3, level: 0.16 })
            for (const [i, n] of [-12, -13, -17].entries()) s.tone({ at: 0.9 + i * 0.4, f: hz(n), type: 'triangle', len: 1.2, attack: 0.1, level: 0.3 })
          }, { wet: 0.4, rank: RANK.tell })
        case 'dust':
          // It trickles for the half second it still hangs there: the only warning it gives.
          if (e.cue === 'loosened') return often('loosened', 0.04) ? undefined : void there(e.x, e.y, 0.85, s => {
            s.clip('dust-slip', { level: 0.5 })
            s.hiss({ f: 850, to: 1350, q: 1.8, len: 0.5, attack: 0.05, hold: 0.36, level: 0.55 })
            for (const at of [0.05, 0.17, 0.27, 0.36, 0.43]) s.struck(STONE, { at, f: 480 + 400 * at, len: 0.06, level: 0.4 })
          }, RANK.tell)
          return e.cue === 'fell' || often('shattered', 0.04) ? undefined : void there(e.x, e.y, 0.8, s => {
            thump(s, 105, 0.8, 0.22)
            if (!s.clip('dust-burst')) s.hiss({ f: 700, to: 220, q: 0.6, len: 0.4, level: 0.7 })
          })
        // Iron that has not moved for longer than anybody can remember: it strains, quicker and quicker, and drops.
        case 'hatch': return void warn(e.x, e.y, 0.9, e.cue === 'opens' ? 0.6 : 1.9, s => {
          if (e.cue === 'opens') {
            thump(s, 96, 1, 0.5)
            for (const [at, f] of [[0, 118], [0.09, 164]] as const) s.struck(IRON, { at, f, len: 1.1, level: 0.6 })
            if (!s.clip('break-metal', { rate: 0.6 })) s.hiss({ f: 900, to: 200, type: 'lowpass', len: 0.9, level: 0.6 })
            return
          }
          // The hull's own creak, slowed down until it is something far bigger.
          if (!s.clip('creak', { rate: 0.72, level: 1.3 })) s.tone({ f: 52, to: 84, type: 'sawtooth', dark: 360, len: 1.9, attack: 0.3, hold: 1.4, level: 0.5, wobble: [7, 9] })
          for (const at of [0, 0.6, 1.05, 1.4, 1.65, 1.82]) s.struck(IRON, { at, f: 230 + 60 * at, len: 0.22, level: 0.4 })
        })
        case 'creature': {
          const build = CREATURE_CUES[`${e.kind} ${e.cue}`]
          const loud = e.cue === 'wake' || (e.cue as string) === 'creak'
          return build && void there(e.x, e.y, loud ? 1.25 : 1, build, RANK.tell)
        }
        case 'keeper': {
          // The Doorstop attacks in two ways, and only one of them is a gallop.
          const fight = fightIn(lease)?.keeper
          const snaps = e.cue === 'attack' && fight?.kind === 'doorstop' && fight.mode === 'snap'
          const build = (s: Strip) => keeperCue(e.keeper, snaps ? 'bite' : e.cue, s)
          if (ENDS.has(e.cue)) {
            going?.()
            going = undefined
          }
          if (e.cue === 'tell') return void warn(e.x, e.y, 1.5, 0.8, build)
          if (e.cue === 'inhale') return void (going = warn(e.x, e.y, 1.5, 1.6, build))
          if (e.cue === 'letgo') return void warn(e.x, e.y, 0.95, 2.4, build)
          if (e.cue === 'stage' || e.cue === 'wake') desk.duck(desk.score, 0.3, 1.4)
          const cut = there(e.x, e.y, 0.85, build, RANK.tell)
          if (e.cue === 'attack' || e.cue === 'exhale') going = cut
        }
      }
    },
  }
}
