import { inBreath, CYCLE } from '../sim/breath.ts'
import { BOTTOM, WORLD_H, placeIndexAt } from '../sim/content.ts'
import type { Creature } from '../sim/creatures/kinds.ts'
import { CLIMB_SECONDS, climbTime } from '../sim/finale.ts'
import type { KeeperId } from '../sim/keepers/kinds.ts'
import { fightIn, type Lease } from '../sim/lease.ts'
import { RANK, SHELL, TIMBER, hz, type Desk, type Strip } from './desk.ts'

/** Tiles beyond which nothing is heard. */
export const EARSHOT = 22

/** Where a sound at (x, y) sits for somebody in the Bell: side, loudness, and how much rock is in the way. */
export function heardFrom({ dive: d }: Lease, x: number, y: number) {
  const far = Math.hypot(x - d.x, y - d.y)
  return {
    far,
    pan: Math.max(-0.85, Math.min(0.85, (x - d.x) / 11)),
    level: Math.max(0, 1 - far / EARSHOT) / (1 + (far / 9) ** 2),
    dull: far > 3 ? Math.max(700, 14_000 / (1 + far * 0.55)) : undefined,
    wet: Math.min(0.6, 0.12 + far * 0.025),
  }
}

/** A sleeping keeper: seconds per breath, the pitch and narrowness of the air, and the note its body hums under it. */
const SNORES: Partial<Record<KeeperId, { period: number; f: number; q: number; hum: number; level: number }>> = {
  doorstop: { period: 4.4, f: 330, q: 2.6, hum: 58, level: 0.5 },
  hinge: { period: 5.6, f: 620, q: 3.4, hum: 92, level: 0.36 },
  stowaway: { period: 3.6, f: 860, q: 4, hum: 74, level: 0.32 },
  siphon: { period: 6.4, f: 410, q: 7, hum: 110, level: 0.36 },
  cork: { period: 10, f: 150, q: 1.2, hum: 37, level: 0.95 },
}
const SNORE_REACH = 12

/** The recorded ambience of each place, and last the hall's. */
const AMBIENCE = ['amb-flats', 'amb-reef', 'amb-wrecks', 'amb-brine', 'amb-throat', 'amb-hall'] as const

/** What the rock does when nothing happens: how often, and what it sounds like. */
const QUIET: readonly { every: number; build: (s: Strip) => void }[] = [
  { every: 9, build: s => s.hiss({ f: 1500, to: 700, len: 0.9, attack: 0.2, level: 0.12 }) },
  { every: 8, build: s => { for (const at of [0, 0.07, 0.19]) s.struck(SHELL, { at, f: 900 + 500 * Math.random(), len: 0.12, level: 0.09 }) } },
  { every: 11, build: s => { const f = 90 + 60 * Math.random(); s.throat({ f, to: f * 0.8, rough: 17, formants: [320, 700], q: 10, len: 1.6, attack: 0.4, level: 0.3 }) } },
  { every: 3.2, build: s => { const f = 700 + 700 * Math.random(); s.tone({ f, to: f * 1.7, len: 0.09, level: 0.2 }); s.tone({ at: 0.13, f: f * 1.2, to: f * 2, len: 0.07, level: 0.08 }) } },
  { every: 12, build: s => { const f = 70 + 30 * Math.random(); s.throat({ f, to: f * 0.6, rough: 9, formants: [150, 360], len: 1.8, attack: 0.5, level: 0.4 }) } },
]

const CREATURE_REACH = 9
/** What an awake creature nearby keeps doing: seconds between, and the sound. Undefined while it has nothing to say. */
function stirring(c: Creature): { every: number; build: (s: Strip) => void } | undefined {
  if (c.kind === 'worm' && c.mode !== 'asleep') return { every: 0.34, build: s => s.hiss({ f: 520, to: 1150, q: 2.6, len: 0.26, attack: 0.09, level: 0.34 }) }
  if (c.kind === 'snapshell' && c.mode === 'shut') return { every: 1.7, build: s => {
    for (const at of [0, 0.11, 0.2, 0.33]) { const f = 380 + 420 * Math.random(); s.tone({ at, f, to: f * 1.8, len: 0.08, level: 0.24 }) }
  } }
  if (c.kind === 'crab' && c.mode !== 'asleep') return { every: 0.3, build: s => {
    for (const at of [0, 0.045, 0.1, 0.16]) s.struck(TIMBER, { at, f: 980 + 420 * Math.random(), len: 0.04, level: 0.24 })
  } }
  if (c.kind === 'jelly' && c.mode !== 'asleep') return { every: 1.4, build: s => {
    const f = hz([12, 15, 19][c.id % 3]!)
    s.tone({ f, len: 1.9, attack: 0.6, level: 0.17, wobble: [5.5, 22] })
    s.tone({ f: f * 1.5, len: 1.7, attack: 0.7, level: 0.06, wobble: [4.3, 30] })
  } }
}
const SCAN = 0.1

/** Everything around the Bell that goes on by itself: wind, rock, the Throat's breath, sleepers and whatever is awake. */
export function createAround(desk: Desk) {
  const { ctx, effects, engine } = desk
  const wind = desk.bed(engine.dry, 'bandpass', 420, 1.1)
  const room = desk.bed(engine.dry, 'lowpass', 130, 0.4)
  const air = { wind: desk.dial(wind.amp.gain, 0.6), f: desk.dial(wind.filter.frequency, 0.8), room: desk.dial(room.amp.gain, 0.8), roomF: desk.dial(room.filter.frequency, 0.8) }

  // Seconds to settle in, so that a border between two places is never a cut.
  const ambience = desk.reel(desk.gain(1, engine.dry, desk.gain(0.15, engine.wet)), 3.5)

  const tide = desk.gain(1, effects.dry, desk.gain(0.35, effects.wet))
  const rush = desk.bed(tide, 'lowpass', 400, 0.7)
  const chest = desk.drone(tide, 'sine', 41)
  const breath = { rush: desk.dial(rush.amp.gain, 0.12), f: desk.dial(rush.filter.frequency, 0.12), chest: desk.dial(chest.amp.gain, 0.15), note: desk.dial(chest.osc.frequency, 0.2) }

  const side = new StereoPannerNode(ctx)
  side.connect(effects.dry)
  side.connect(desk.gain(0.4, effects.wet))
  const nose = desk.bed(side, 'bandpass', 400, 3)
  const hum = desk.drone(side, 'triangle', 60)
  const oldEngine = desk.reel(side, 0.6)
  const sleeper = { air: desk.dial(nose.amp.gain, 0.12), f: desk.dial(nose.filter.frequency, 0.12), q: desk.dial(nose.filter.Q), hum: desk.dial(hum.amp.gain, 0.15), note: desk.dial(hum.osc.frequency), pan: desk.dial(side.pan) }

  let clock = 0
  let place = -1
  let quietIn = 4
  let scanIn = 0
  /** When each kind may be heard again. */
  const next = { worm: 0, snapshell: 0, crab: 0, jelly: 0 }

  const listen = (lease: Lease) => {
    const nearest: Partial<Record<Creature['kind'], { c: Creature; far: number }>> = {}
    for (const c of lease.creatures) {
      if (clock < next[c.kind] || Math.abs(c.y - lease.dive.y) > CREATURE_REACH) continue
      const far = Math.hypot(c.x - lease.dive.x, c.y - lease.dive.y)
      if (far < Math.min(CREATURE_REACH, nearest[c.kind]?.far ?? Infinity) && stirring(c)) nearest[c.kind] = { c, far }
    }
    for (const { c, far } of Object.values(nearest)) {
      const { every, build } = stirring(c)!
      next[c.kind] = clock + every
      const { pan, dull, wet } = heardFrom(lease, c.x, c.y)
      desk.play(effects, { level: (1 - far / CREATURE_REACH) ** 1.3, pan, dull, wet, rank: RANK.clutter }, build)
    }
  }

  const sleepers = (lease: Lease, running: boolean) => {
    const { dive: d } = lease
    // The other Bell runs on a worn engine: it labours in a rush, and dies when it is beaten.
    const other = running ? fightIn(lease)?.keeper : undefined
    const engineRuns = other?.kind === 'bell' && other.mode !== 'sleep'
    if (engineRuns) {
      const { pan, level } = heardFrom(lease, other.x, other.y)
      sleeper.pan(pan)
      oldEngine('oldbell', other.lamp === 'dark' ? 0 : 0.7 * level, other.mode === 'rush' ? 1.5 : other.mode === 'stuck' ? 0.75 : 1)
    } else oldEngine(undefined)
    const c = running ? lease.chambers.find(({ keeper: k }) => !k.awake && Math.hypot(k.x - d.x, k.y - 1 - d.y) < SNORE_REACH) : undefined
    const snore = c && SNORES[c.keeper.kind]
    if (!c || !snore) {
      sleeper.air(0)
      sleeper.hum(0)
      return
    }
    const { keeper: k } = c
    const near = 1 - Math.hypot(k.x - d.x, k.y - 1 - d.y) / SNORE_REACH
    const phase = (clock / snore.period) % 1
    // In for two fifths, out for two fifths, then nothing.
    const swell = phase < 0.4 ? Math.sin((phase / 0.4) * Math.PI) * 0.7 : phase < 0.8 ? Math.sin(((phase - 0.4) / 0.4) * Math.PI) : 0
    const loud = snore.level * near ** 0.45 * (k.beaten ? 0.45 : 1)
    sleeper.air(swell * loud * 0.62)
    sleeper.f(snore.f * (phase < 0.4 ? 1.25 + phase : 1.1 - 0.3 * phase))
    sleeper.q(snore.q)
    sleeper.hum(phase < 0.4 ? 0 : swell * loud * 0.7)
    sleeper.note(snore.hum * (1.1 - 0.15 * phase))
    sleeper.pan(heardFrom(lease, k.x, k.y).pan)
  }

  /** Thrown open, the sea chases the camera up the shaft, bursts over the plain and runs out. Rung up, it only laps. */
  const sea = ({ finale }: Lease) => {
    const rise = climbTime(finale) / (CLIMB_SECONDS * 0.8)
    const open = finale.ending === 'open'
    const flood = rise < 1 ? 0.04 + 0.4 * rise ** 2 : 0.44 * Math.exp((1 - rise) * 12)
    breath.rush(open ? flood : 0.035 + 0.02 * Math.sin(clock * 0.9))
    breath.f(open ? 220 + 620 * Math.min(1, rise) : 260)
    breath.chest(open && rise < 1 ? 0.3 * rise : 0)
    breath.note(38 + 12 * Math.min(1, rise))
  }

  const breathe = (lease: Lease, running: boolean) => {
    const { phase, t } = lease.breath
    const { y } = lease.dive
    // Felt in full in the Throat, as something behind the wall inside its chambers and just above the last gate.
    const near = !running ? 0 : inBreath(lease) ? 1 : y > 170 && y < 236 ? 0.22 : 0
    const p = 1 - Math.max(0, t) / CYCLE[phase]
    const swell = Math.sin(Math.min(1, p) * Math.PI)
    const now = {
      calm: { rush: 0, f: 200, chest: 0, note: 41 },
      dim: { rush: 0.1 + 0.32 * p, f: 180 + 420 * p, chest: 0.12 + 0.5 * p, note: 41 + 17 * p },
      in: { rush: 0.34 + 0.2 * swell, f: 760 - 480 * p, chest: 0.42 * (1 - p), note: 58 - 22 * p },
      hold: { rush: 0.06 + 0.12 * p, f: 220 + 200 * p, chest: 0.2 + 0.28 * p, note: 36 + 26 * p },
      out: { rush: 0.12 + 0.46 * swell, f: 380 + 520 * swell, chest: 0.4 * swell, note: 65 - 14 * p },
    }[phase]
    breath.rush(now.rush * near * 0.6)
    breath.f(now.f)
    breath.chest(now.chest * near * 0.6)
    breath.note(now.note)
  }

  return {
    frame(lease: Lease, dt: number, running: boolean) {
      const { dive: d } = lease
      clock += dt
      const { stage, ending } = lease.finale
      const climbing = stage === 'climb'
      // The climb ends on the plain, whatever the Bell is doing at the bottom.
      const outside = stage === 'done' ? 1 : climbing ? Math.max(0, climbTime(lease.finale) / CLIMB_SECONDS - 0.85) / 0.15 : Math.max(0, Math.min(1, (3 - d.y) / 5))
      const gust = 0.55 + 0.3 * Math.sin(clock * 0.31) + 0.15 * Math.sin(clock * 0.83 + 1)
      const reached = d.y > BOTTOM ? AMBIENCE.length - 1 : placeIndexAt(d.y)
      if (reached !== place) desk.clips.approach(place = reached)
      // Behind a fight, a dock's radio and whoever is talking it is only just there.
      const aside = (fightIn(lease) ? 0.4 : 1) * (lease.docked ? 0.6 : 1) * (lease.radio.now ? 0.5 : 1)
      const heard = outside > 0.5 ? 'amb-surface' : running ? AMBIENCE[place] : undefined
      // The slow drift keeps ten seconds from being recognised when they come round again.
      const recorded = ambience(heard, 0.4 * aside * (running ? 1 : 0.6), 1 + 0.04 * Math.sin(clock * 0.07))
      air.wind(recorded ? 0 : 0.085 * outside * gust * (running ? 1 : 0.6))
      air.f(330 + 260 * gust)
      air.room(!recorded && running && !outside ? 0.05 + 0.05 * (d.y / WORLD_H) : 0)
      air.roomF(170 - 90 * (Math.max(0, d.y) / WORLD_H))
      if ((climbing || stage === 'done') && ending !== 'shut') sea(lease)
      else breathe(lease, running)
      sleepers(lease, running)
      if (!running) return
      scanIn -= dt
      if (scanIn <= 0) {
        scanIn = SCAN
        listen(lease)
      }
      quietIn -= dt
      if (d.y > 4 && quietIn <= 0) {
        const { every, build } = QUIET[placeIndexAt(d.y)]!
        quietIn = every * (0.5 + Math.random())
        desk.play(effects, { level: 0.35 + 0.3 * Math.random(), pan: Math.random() * 1.6 - 0.8, dull: 2600, wet: 0.7, rank: RANK.clutter }, build)
      }
    },
  }
}
