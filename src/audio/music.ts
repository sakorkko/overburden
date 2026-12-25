import type { KeeperId } from '../sim/keepers/kinds.ts'
import { TUNE } from '../sim/script.ts'
import { BELL, GLASS, IRON, RANK, SHELL, STONE, TIMBER, hz, type Desk, type Inlet, type Strip } from './desk.ts'
import { whistle } from './radio.ts'
import { HARMONY, PIECES, type Mood, type Note, type PieceId, type Player } from './score.ts'

/** Swells in, stays for the whole note, and lets go into the next one. */
const sustain = (len: number, attack: number, release: number) => {
  const swell = Math.min(attack, len * 0.28)
  return { attack: swell, hold: len - swell, len: len + release }
}

/** Each instrument: how much goes to the echo, and how one note of it is made. `len` is in seconds. */
const PLAYERS: Record<Player, { wet: number; make: (s: Strip, f: number, len: number, vel: number, to: number) => void }> = {
  // A pump organ: two tongues a hair apart, and air.
  reed: { wet: 0.25, make(s, f, len, vel, to) {
    const e = sustain(len, 1.2, 1.1)
    s.tone({ ...e, f: f * 0.998, to: to * 0.998, type: 'triangle', level: vel * 0.42 })
    s.tone({ ...e, f: f * 1.003, to: to * 1.003, type: 'sawtooth', dark: Math.min(1100, 260 + f * 1.4), level: vel * 0.24 })
  } },
  pluck: { wet: 0.3, make(s, f, len, vel) {
    s.tone({ f, type: 'triangle', len: Math.max(0.9, len * 1.6), level: vel * 0.62 })
    s.tone({ f: f * 2.004, len: 0.5, level: vel * 0.2 })
    s.tone({ f: f * 5.42, len: 0.06, level: vel * 0.08 })
  } },
  // Hammers in felt.
  felt: { wet: 0.4, make(s, f, len, vel) {
    const ring = Math.max(2.2, len * 1.8)
    s.tone({ f, len: ring, attack: 0.012, level: vel * 0.6 })
    s.tone({ f: f * 2.001, len: ring * 0.6, attack: 0.01, level: vel * 0.2 })
    s.tone({ f: f * 3.003, len: ring * 0.35, attack: 0.008, level: vel * 0.07 })
    s.hiss({ f: 300, len: 0.05, level: vel * 0.12 })
  } },
  bone: { wet: 0.4, make(s, f, len, vel) { s.struck(SHELL, { f, len: Math.max(0.6, len), level: vel * 0.75 }) } },
  flute: { wet: 0.5, make(s, f, len, vel, to) {
    const e = sustain(len, 0.2, 0.6)
    s.tone({ ...e, f, to, level: vel * 0.52, wobble: [4.6, 11] })
    s.tone({ ...e, f: f * 2, to: to * 2, level: vel * 0.08 })
    s.hiss({ ...e, f, to, q: 7, level: vel * 0.09 })
  } },
  bow: { wet: 0.35, make(s, f, len, vel, to) {
    const e = { ...sustain(len, 1, 1.2), dark: Math.min(900, 240 + f * 2), type: 'sawtooth' as const }
    s.tone({ ...e, f: f * 0.996, to: to * 0.996, level: vel * 0.4, wobble: [4.2, 9] })
    s.tone({ ...e, f: f * 1.004, to: to * 1.004, level: vel * 0.36 })
  } },
  glass: { wet: 0.75, make(s, f, len, vel) { s.struck(GLASS, { f, len: Math.max(2.4, len * 1.4), attack: 0.008, level: vel * 0.7 }) } },
  // Odd overtones only, and the chiff of the lip.
  pipe: { wet: 0.35, make(s, f, len, vel) {
    const e = sustain(len, 0.03, 0.3)
    s.tone({ ...e, f, level: vel * 0.5 })
    s.tone({ ...e, f: f * 3, level: vel * 0.12 })
    s.tone({ ...e, f: f * 2, level: vel * 0.12 })
    s.hiss({ f: Math.min(1500, f * 3), q: 2, len: 0.08, level: vel * 0.12 })
  } },
  // Somebody large, with the mouth shut.
  hum: { wet: 0.45, make(s, f, len, vel, to) {
    const e = sustain(len, 0.6, 1.2)
    s.throat({ ...e, f, to, formants: [Math.max(250, f), 620], q: 2, level: vel * 0.44 })
    s.tone({ ...e, f, to, level: vel * 0.34, wobble: [4.4, 14] })
  } },
  sub: { wet: 0.1, make(s, f, len, vel, to) {
    s.tone({ ...sustain(len, 1.6, 1.8), f, to, level: vel * 0.6 })
    s.tone({ ...sustain(len, 1.8, 1.8), f: f * 2, to: to * 2, type: 'triangle', level: vel * 0.2 })
  } },
  bell: { wet: 0.65, make(s, f, len, vel) { s.struck(BELL, { f, len: Math.max(3, len * 1.3), attack: 0.006, level: vel * 0.62 }) } },
  brass: { wet: 0.35, make(s, f, len, vel, to) {
    const e = { ...sustain(len, 0.09, 0.4), type: 'sawtooth' as const, dark: Math.min(1500, 500 + f * 1.8) }
    s.tone({ ...e, f: f * 0.997, to: to * 0.997, level: vel * 0.34 })
    s.tone({ ...e, f: f * 1.004, to: to * 1.004, level: vel * 0.3 })
  } },
  // Pell never quite gets there.
  whistle: { wet: 0.5, make(s, f, len, vel) { whistle(s, 12 * Math.log2(f / hz(0)) - 12.35 - 0.2 * Math.random(), 0, len * 0.9, vel) } },
  drum: { wet: 0.15, make(s, f, len, vel) {
    s.tone({ f: f * 1.9, to: f, len: Math.max(0.3, len * 0.8), level: vel })
    s.hiss({ f: 240, type: 'lowpass', len: 0.07, level: vel * 0.3 })
  } },
  iron: { wet: 0.5, make(s, f, len, vel) { s.struck(IRON, { f, len: Math.max(0.12, len), level: vel * 0.7 }) } },
  wood: { wet: 0.2, make(s, f, len, vel) { s.struck(TIMBER, { f, len: Math.max(0.2, len), level: vel }) } },
  stone: { wet: 0.25, make(s, f, len, vel) { s.struck(STONE, { f, len: Math.max(0.2, len), level: vel }) } },
}

/** Evens the pieces out against each other: the places furthest back, the keepers in front of them, the endings alone on the stage. */
const LEVELS: Partial<Record<PieceId, number>> = { title: 1.6, throat: 0.7, dock: 0.9, hall: 0.9, open: 1.4, shut: 1.05, ring: 1.4, ringing: 1.5, doorstop: 1.15, hinge: 0.9, stowaway: 1.3, siphon: 0.75, cork: 0.68, bell: 0.68 }
const KEEPERS: readonly (PieceId & KeeperId)[] = ['doorstop', 'hinge', 'stowaway', 'siphon', 'cork', 'bell']
const ENDINGS: readonly PieceId[] = ['open', 'shut', 'ring']

const AHEAD = 0.25
interface Stage { id: PieceId; inlet: Inlet; fader: ReturnType<Desk['fader']>; nodes: AudioNode[]; bar: number; next: number; queue: { t: number; seconds: number; note: Note }[]; until: number }

/** Plays whichever piece it is told to, writing it as it goes, and lets the old one ring out when that changes. */
export function createMusic(desk: Desk) {
  const { ctx } = desk
  // Depth takes the warmth off and puts water in: a falling lowpass, and a slow bend of the pitch.
  const colour = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 9000, Q: 0.3 })
  const water = new DelayNode(ctx, { maxDelayTime: 0.1, delayTime: 0.028 })
  const drift = desk.drone(water.delayTime, 'sine', 0.23)
  const through = desk.gain(0, desk.score.dry)
  colour.connect(desk.score.dry)
  colour.connect(water).connect(through)
  const wet = desk.gain(1, desk.score.wet)
  const dial = { colour: desk.dial(colour.frequency, 0.5), water: desk.dial(through.gain, 1), drift: desk.dial(drift.amp.gain, 1), wet: desk.dial(wet.gain, 0.8) }
  const calm = desk.fader({ dry: colour, wet })
  let calmed = 1

  let stage: Stage | undefined
  let leaving: Stage[] = []
  /** Where each piece had got to, so a place does not start over every time its dock is left. */
  const reached = new Map<PieceId, number>()

  const leave = (seconds: number) => {
    if (!stage) return
    if (!KEEPERS.some(k => k === stage!.id) && !ENDINGS.includes(stage.id)) reached.set(stage.id, stage.bar)
    stage.fader.set(0, seconds / 4)
    stage.until = Math.max(stage.until, ctx.currentTime + seconds) + 0.3
    leaving.push(stage)
    stage = undefined
  }

  const enter = (id: PieceId, after: number) => {
    const fader = desk.fader(calm)
    let inlet: Inlet = fader
    const nodes: AudioNode[] = [fader.dry, fader.wet]
    if (id === 'dock') {
      // The set itself: no bottom, no top, and a cone that has seen better days.
      const low = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 260, Q: 0.6 })
      const top = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2100, Q: 0.9 })
      const horn = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 900, Q: 1, gain: 4 })
      low.connect(horn).connect(top).connect(fader.dry)
      inlet = { dry: low, wet: fader.wet }
      nodes.push(low, top, horn)
    }
    fader.set(LEVELS[id] ?? 1, 0.01)
    stage = { id, inlet, fader, nodes, bar: reached.get(id) ?? 0, next: ctx.currentTime + after, queue: [], until: 0 }
  }

  const perform = ({ id, inlet }: Stage, { t, seconds, note }: Stage['queue'][number]): number => {
    const { wet: send, make } = PLAYERS[note.by]
    const delay = Math.max(0, t - ctx.currentTime)
    const wow = id === 'dock' ? 0.12 * Math.sin(t * 2.1) + 0.05 * Math.sin(t * 7) : 0
    desk.play(inlet, { pan: id === 'dock' ? 0 : note.pan ?? 0, wet: id === 'dock' ? send * 0.25 : send, delay, rank: RANK.music }, s => make(s, hz(note.n + wow), seconds, note.vel, hz(note.n + wow + (note.bend ?? 0))))
    return t + seconds * 2 + 6
  }

  return {
    /** The great bells under the sea. Each rings longer than the last, and more of the harmony has arrived under it. */
    ring(n: number) {
      desk.play(desk.score, { level: 1.5, wet: 0.5, rank: RANK.tell }, s => {
        const len = 5 + n * 0.8
        const f = hz(TUNE[n]!)
        s.struck(BELL, { f, len, attack: 0.01, level: 0.42 })
        s.tone({ f: f / 4, len: len * 0.8, attack: 0.06, level: 0.4 })
        for (const [i, c] of HARMONY[n]!.slice(0, Math.floor((n + 1) / 2)).entries()) s.tone({ at: 0.12 + i * 0.09, f: hz(c), type: 'triangle', len: len * 0.8, attack: 0.5, level: 0.17 })
      })
    },

    /** Lets go of everything, for a new lease. */
    reset() {
      leave(1)
      reached.clear()
    },

    /**
     * Once per frame. `depth` is 0 at the surface to 1 at the wheel. `held` covers the music with a cloth.
     */
    frame(id: PieceId | undefined, mood: Mood, { depth, dt, held }: { depth: number; dt: number; held: boolean }) {
      const now = ctx.currentTime
      dial.colour(held ? 750 : 9000 * (1 - depth) ** 1.6 + 1500)
      dial.water(0.55 * depth)
      dial.drift(0.0035 * depth)
      dial.wet(0.7 + 0.8 * depth)
      const cloth = held ? 0.55 : 1
      if (cloth !== calmed) calm.set(calmed = cloth, 0.25)

      if (id !== stage?.id) {
        const fight = KEEPERS.some(k => k === id)
        const timed = ENDINGS.some(e => e === id)
        const first = !stage
        leave(fight ? 1 : timed ? 0.6 : 3)
        if (id) enter(id, fight || timed ? 0.05 : first ? 0.8 : id === 'dock' ? 1.6 : 3.5)
      }
      for (const old of leaving) if (old.until < now) for (const node of old.nodes) node.disconnect()
      leaving = leaving.filter(old => old.until >= now)
      if (!stage) return

      // An ending runs beside the camera: when the game is held, so is its next note.
      if (held && ENDINGS.includes(stage.id) && stage.bar < 16) {
        stage.next += dt
        for (const q of stage.queue) q.t += dt
        return
      }
      const piece = PIECES[stage.id]
      // After a stall or a hidden tab, go on from here instead of catching up.
      if (stage.next < now - 0.5) stage.next = now + 0.1
      if (stage.next < now + AHEAD) {
        const beat = 60 / (typeof piece.bpm === 'number' ? piece.bpm : piece.bpm(mood))
        const from = stage.next
        stage.queue.push(...piece.bar(stage.bar++, mood, Math.random).map(note => ({ t: from + note.at * beat, seconds: note.len * beat, note })))
        stage.queue.sort((a, b) => a.t - b.t)
        stage.next += piece.beats * beat
      }
      // A few at a time: a full chord costs less than a frame has to spare, a whole bar might not.
      for (let n = 0; n < 4 && stage.queue[0] && stage.queue[0].t < now + AHEAD; n++) stage.until = Math.max(stage.until, perform(stage, stage.queue.shift()!))
    },
  }
}
