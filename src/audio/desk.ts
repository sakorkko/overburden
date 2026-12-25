import { createClips, type ClipId } from './clips.ts'

/** A struck thing as its overtones: [times the base pitch, loudness, share of the full ring time]. */
export type Body = readonly (readonly [ratio: number, level: number, ring: number])[]

export const IRON: Body = [[1, 1, 1], [2.76, 0.5, 0.6], [5.4, 0.22, 0.35], [8.9, 0.08, 0.2]]
export const STONE: Body = [[1, 1, 0.5], [2.3, 0.6, 0.3], [4.1, 0.25, 0.15]]
export const SHELL: Body = [[1, 1, 0.6], [3.9, 0.35, 0.25], [9.2, 0.08, 0.1]]
export const TIMBER: Body = [[1, 1, 0.5], [2.42, 0.6, 0.35], [3.3, 0.3, 0.2]]
export const GLASS: Body = [[1, 1, 1], [2.32, 0.28, 0.6], [4.25, 0.1, 0.35]]
export const BELL: Body = [[0.5, 0.35, 1], [1, 1, 0.8], [1.19, 0.32, 0.6], [1.5, 0.3, 0.55], [2, 0.4, 0.45], [2.74, 0.14, 0.25]]

/** Somewhere sound can go in: straight, and through the echo. */
export interface Inlet { dry: AudioNode; wet: AudioNode }

/** Clutter gives way to effects, effects to warnings. Music has a crowd of its own. */
export const RANK = { clutter: 0, effect: 1, tell: 2, music: 3 } as const
const CROWD = { effects: 34, music: 44 } as const

interface Placing {
  level?: number
  /** -1 left to 1 right. */
  pan?: number
  /** Share sent to the echo. */
  wet?: number
  /** Everything above this many Hz is muffled. */
  dull?: number
  delay?: number
  rank?: number
}
interface Envelope {
  /** Seconds after the start of the strip. */
  at?: number
  level: number
  /** Whole length in seconds, fading by 60 dB from the end of `hold`. */
  len: number
  attack?: number
  hold?: number
}
interface Tone extends Envelope { f: number; to?: number; type?: OscillatorType; dark?: number; wobble?: readonly [hz: number, cents: number] }
interface Hiss extends Envelope { f: number; to?: number; type?: BiquadFilterType; q?: number }
interface Throat extends Envelope { f: number; to?: number; type?: OscillatorType; formants: readonly [number, number]; /** Flutter of the folds in Hz. */ rough?: number; q?: number }

interface Recorded { at?: number; level?: number; /** Speed, and with it pitch. */ rate?: number; /** Seconds to keep a loop going. */ len?: number }

/** One sound while it is being built. Its parts start at `t` or later and are taken down together. */
export interface Strip {
  readonly ctx: BaseAudioContext
  readonly t: number
  readonly out: AudioNode
  /** Starts a source and stops it again, both in context time. Everything that makes sound goes through here. */
  run(source: AudioScheduledSourceNode, from: number, until: number, offset?: number): void
  /** Noise that never clicks: a looped source with a random start. */
  noise(): AudioBufferSourceNode
  /** Shapes a gain that starts silent, and returns when it is silent again. */
  shape(gain: AudioParam, e: Envelope): number
  tone(o: Tone): void
  hiss(o: Hiss): void
  throat(o: Throat): void
  struck(body: Body, o: Envelope & { f: number }): void
  /** Plays a recorded sound, never twice running at the same pitch. False, and silent, if there is none yet: write one instead. */
  clip(id: ClipId, o?: Recorded): boolean
}
interface Playing { nodes: AudioNode[]; sources: AudioScheduledSourceNode[]; gain: GainNode; until: number; rank: number }
/** Fades a sound out early. */
export type Cut = () => void

const FADE = 0.03

/** Recorded loops carry a quarter of a second of themselves at each end, so that no decoder can put a gap in the join, and last some number of half seconds. */
const LAP = 0.25
const looped = (buffer: AudioBuffer) => {
  const length = Math.round((buffer.duration - 2 * LAP) * 2) / 2
  return { buffer, loop: true, loopStart: LAP / 2, loopEnd: LAP / 2 + length }
}
/** How far a recorded sound strays from its own pitch, up or down. */
const STRAY = 0.07

/** Evens out filtered noise: a narrow band of it would otherwise be far quieter than a wide one. */
const evened = (type: BiquadFilterType, f: number, q: number) => Math.min(5, Math.sqrt(3000 / (type === 'bandpass' ? f / q : f)))

/** The mixing desk: faders, echo, limiter, and the only place where short sounds are made and taken down. */
export function createDesk(ctx: BaseAudioContext) {
  const gain = (value: number, ...to: AudioNode[]) => {
    const node = new GainNode(ctx, { gain: value })
    for (const next of to) node.connect(next)
    return node
  }

  // Limiter, then a shaper that cannot be driven past 0.95 whatever slips through while the limiter reacts.
  const shaper = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1
    const over = Math.abs(x) - 0.75
    return over <= 0 ? x : Math.sign(x) * (0.75 + 0.2 * Math.tanh(over / 0.2))
  }) })
  shaper.connect(ctx.destination)
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 4, ratio: 16, attack: 0.002, release: 0.2 })
  // The node adds make-up gain of its own; this takes it off again, and keeps the peaks under -6 dB.
  limiter.connect(gain(0.52, shaper))
  const master = gain(1, limiter)

  const white = new AudioBuffer({ length: ctx.sampleRate * 3, sampleRate: ctx.sampleRate })
  const samples = white.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  // The echo is a flooded cave: dark, and darker the longer it lasts.
  const cave = new AudioBuffer({ length: ctx.sampleRate * 3.2, numberOfChannels: 2, sampleRate: ctx.sampleRate })
  for (const channel of [0, 1]) {
    const data = cave.getChannelData(channel)
    let low = 0
    for (let i = 0; i < data.length; i++) {
      const s = i / ctx.sampleRate
      low += (Math.random() * 2 - 1 - low) * (0.05 + 0.4 * Math.exp(-s * 2.2))
      data[i] = low * Math.exp(-s * 2.1) * Math.min(1, s / 0.012)
    }
  }
  const echo = new ConvolverNode(ctx, { buffer: cave })
  echo.connect(gain(1.7, master))

  /** Two gains in front of an inlet, moved together. */
  const fader = (into: Inlet) => {
    const dry = gain(1, into.dry)
    const wet = gain(1, into.wet)
    return {
      dry, wet,
      /** Until when it is held down. */
      ducked: 0,
      set(level: number, seconds: number, from = ctx.currentTime) {
        for (const g of [dry.gain, wet.gain]) g.setTargetAtTime(level, from, seconds)
      },
    }
  }
  const root: Inlet = { dry: master, wet: echo }
  // Trimmed so that a busy moment stays under the limiter and only the great blows touch it.
  const effects = fader({ dry: gain(0.5, master), wet: gain(0.5, echo) })
  const voices = fader(root)
  const music = fader({ dry: gain(0.32, master), wet: gain(0.32, echo) })
  /** The Bell's own noise and the hum of the place: under every other effect, and out of the way of a warning. */
  const engine = fader(effects)
  const score = fader(music)

  const clips = createClips(ctx)
  /** Where in its stray each clip was last, 0 to 1. */
  const strayed = new Map<ClipId, number>()

  const playing: Playing[] = []

  const stop = (p: Playing) => {
    const end = ctx.currentTime + FADE * 5
    if (p.until <= end) return
    p.until = end
    p.gain.gain.setTargetAtTime(0, ctx.currentTime, FADE)
    for (const s of p.sources) s.stop(end)
  }

  function createStrip(p: Playing, t: number): Strip {
    const add = <N extends AudioNode>(node: N): N => {
      p.nodes.push(node)
      return node
    }
    const strip: Strip = {
      ctx, t, out: p.gain,
      run(source, from, until, offset = Math.random() * 2.5) {
        if (source instanceof AudioBufferSourceNode) source.start(from, offset)
        else source.start(from)
        source.stop(until)
        p.sources.push(source)
        p.nodes.push(source)
        p.until = Math.max(p.until, until)
      },
      noise: () => new AudioBufferSourceNode(ctx, { buffer: white, loop: true }),
      shape(param, { at = 0, level, len, attack = 0.004, hold = 0 }) {
        const from = t + at
        const end = from + Math.max(len, attack + hold + 0.03)
        param.setValueAtTime(0, from)
        param.linearRampToValueAtTime(level, from + attack)
        param.setValueAtTime(level, from + attack + hold)
        param.exponentialRampToValueAtTime(level * 0.001, end)
        param.linearRampToValueAtTime(0, end + 0.01)
        return end + 0.02
      },
      tone({ f, to = f, type = 'sine', dark, wobble, ...e }) {
        const from = t + (e.at ?? 0)
        const osc = new OscillatorNode(ctx, { type, frequency: f })
        if (to !== f) {
          osc.frequency.setValueAtTime(f, from)
          osc.frequency.exponentialRampToValueAtTime(to, from + e.len)
        }
        const amp = add(new GainNode(ctx, { gain: 0 }))
        const end = strip.shape(amp.gain, e)
        if (dark) osc.connect(add(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: dark, Q: 0.4 }))).connect(amp)
        else osc.connect(amp)
        amp.connect(p.gain)
        if (wobble) {
          const lfo = new OscillatorNode(ctx, { frequency: wobble[0] })
          lfo.connect(add(new GainNode(ctx, { gain: wobble[1] }))).connect(osc.detune)
          strip.run(lfo, from, end)
        }
        strip.run(osc, from, end)
      },
      hiss({ f, to = f, type = 'bandpass', q = 0.8, ...e }) {
        const from = t + (e.at ?? 0)
        const src = strip.noise()
        const filter = add(new BiquadFilterNode(ctx, { type, frequency: f, Q: q }))
        if (to !== f) {
          filter.frequency.setValueAtTime(f, from)
          filter.frequency.exponentialRampToValueAtTime(to, from + e.len)
        }
        const amp = add(new GainNode(ctx, { gain: 0 }))
        const end = strip.shape(amp.gain, { ...e, level: e.level * evened(type, Math.sqrt(f * to), q) })
        src.connect(filter).connect(amp).connect(p.gain)
        strip.run(src, from, end)
      },
      throat({ f, to = f, type = 'sawtooth', formants, rough, q = 5, ...e }) {
        const from = t + (e.at ?? 0)
        const osc = new OscillatorNode(ctx, { type, frequency: f })
        osc.frequency.setValueAtTime(f, from)
        osc.frequency.exponentialRampToValueAtTime(to, from + e.len)
        const amp = add(new GainNode(ctx, { gain: 0 }))
        const end = strip.shape(amp.gain, { ...e, level: e.level * 2 })
        const folds = add(new GainNode(ctx, { gain: rough ? 0.55 : 1 }))
        osc.connect(folds)
        for (const formant of formants) folds.connect(add(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: formant, Q: q }))).connect(amp)
        amp.connect(p.gain)
        if (rough) {
          const lfo = new OscillatorNode(ctx, { type: 'triangle', frequency: rough })
          lfo.connect(add(new GainNode(ctx, { gain: 0.45 }))).connect(folds.gain)
          strip.run(lfo, from, end)
        }
        strip.run(osc, from, end)
      },
      struck(body, { f, level, len, ...e }) {
        for (const [ratio, loud, ring] of body) strip.tone({ ...e, f: f * ratio, level: level * loud, len: len * ring })
      },
      clip(id, { at = 0, level = 1, rate = 1, len } = {}) {
        const buffer = clips.get(id)
        if (!buffer) return false
        const stray = ((strayed.get(id) ?? Math.random()) + (1 + Math.random()) / 3) % 1
        strayed.set(id, stray)
        const speed = rate * (1 + STRAY * (2 * stray - 1))
        const src = new AudioBufferSourceNode(ctx, { ...(len ? looped(buffer) : { buffer }), playbackRate: speed })
        const amp = add(new GainNode(ctx, { gain: level }))
        src.connect(amp).connect(p.gain)
        if (len) {
          const end = strip.shape(amp.gain, { at, level, len, attack: 0.15, hold: len - 0.4 })
          strip.run(src, t + at, end, LAP)
        } else strip.run(src, t + at, t + at + buffer.duration / speed, Math.random() * 0.004)
        return true
      },
    }
    return strip
  }

  return {
    ctx, gain, fader,
    effects, voices, engine, score, music, clips,

    /** Builds one short sound. In a crowd the oldest of the lowest rank gives way; if that is this one, nothing is built. */
    play(into: Inlet, { level = 1, pan = 0, wet = 0.15, dull, delay = 0, rank = RANK.effect }: Placing, build: (s: Strip) => void): Cut {
      const lasting = ctx.currentTime + FADE * 5.5
      const crowd = playing.filter(p => p.until > lasting && (p.rank === RANK.music) === (rank === RANK.music))
      if (crowd.length >= (rank === RANK.music ? CROWD.music : CROWD.effects)) {
        const least = crowd.reduce((a, b) => (b.rank < a.rank ? b : a))
        if (least.rank > rank) return () => {}
        stop(least)
      }
      const panner = new StereoPannerNode(ctx, { pan })
      panner.connect(into.dry)
      const nodes: AudioNode[] = [panner]
      if (wet > 0) {
        const send = gain(wet, into.wet)
        panner.connect(send)
        nodes.push(send)
      }
      let entry: AudioNode = panner
      if (dull) {
        entry = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: dull, Q: 0.3 })
        entry.connect(panner)
        nodes.push(entry)
      }
      const amp = gain(level, entry)
      nodes.push(amp)
      const p: Playing = { nodes, sources: [], gain: amp, until: 0, rank }
      build(createStrip(p, ctx.currentTime + 0.006 + delay))
      playing.push(p)
      return () => stop(p)
    },

    /** Takes down whatever has ended. Call once per frame. */
    sweep() {
      for (let i = playing.length - 1; i >= 0; i--) {
        const p = playing[i]!
        if (p.until > ctx.currentTime) continue
        for (const node of p.nodes) node.disconnect()
        playing.splice(i, 1)
      }
    },

    /** Fades out every short sound. */
    hush() { for (const p of playing) stop(p) },

    /** Presses a fader down for a while so something else can be heard. A short press never cuts a longer one off. */
    duck(bus: ReturnType<typeof fader>, level: number, seconds: number) {
      const now = ctx.currentTime
      bus.ducked = Math.max(bus.ducked, now + seconds)
      for (const g of [bus.dry.gain, bus.wet.gain]) {
        g.cancelScheduledValues(now)
        g.setTargetAtTime(level, now, 0.04)
        g.setTargetAtTime(1, bus.ducked, 0.35)
      }
    },

    /** Steers a parameter every frame without filling its timeline: small moves are skipped. */
    dial(param: AudioParam, seconds = 0.05) {
      let last = param.value
      return (value: number) => {
        if (Math.abs(value - last) <= Math.max(1e-4, Math.abs(last) * 0.015) && (value !== 0 || last === 0)) return
        last = value
        param.setTargetAtTime(value, ctx.currentTime, seconds)
      }
    },

    /** Endless noise through a filter, silent until its gain is dialled up. */
    bed(into: AudioNode, type: BiquadFilterType, frequency: number, Q: number) {
      const src = new AudioBufferSourceNode(ctx, { buffer: white, loop: true })
      const filter = new BiquadFilterNode(ctx, { type, frequency, Q })
      const amp = gain(0, into)
      src.connect(filter).connect(gain(evened(type, frequency, Q), amp))
      src.start(0, Math.random() * 2.5)
      return { filter, amp }
    },

    /**
     * Endless recorded loops that take over from one another within `fade` seconds. Say every frame which one is wanted,
     * how loud and how fast; the answer is whether it is there, or something written has to stand in.
     */
    reel(into: AudioNode, fade: number) {
      let on: { id: ClipId; level: (value: number) => void; rate: (value: number) => void; end: () => void } | undefined
      return (id: ClipId | undefined, level = 1, rate = 1) => {
        const buffer = id && clips.get(id)
        if (on && (on.id !== id || !buffer)) {
          on.end()
          on = undefined
        }
        if (!id || !buffer) return false
        if (!on) {
          const src = new AudioBufferSourceNode(ctx, { ...looped(buffer), playbackRate: rate })
          const amp = gain(0, into)
          src.connect(amp)
          src.start(0, LAP + Math.random() * (buffer.duration - 3 * LAP))
          src.onended = () => amp.disconnect()
          on = {
            id, level: this.dial(amp.gain, fade / 3), rate: this.dial(src.playbackRate),
            end() {
              amp.gain.setTargetAtTime(0, ctx.currentTime, fade / 3)
              src.stop(ctx.currentTime + fade * 2)
            },
          }
        }
        on.level(level)
        on.rate(rate)
        return true
      }
    },

    /** An endless oscillator, silent until its gain is dialled up. */
    drone(into: AudioNode | AudioParam, type: OscillatorType, frequency: number) {
      const osc = new OscillatorNode(ctx, { type, frequency })
      const amp = new GainNode(ctx, { gain: 0 })
      osc.connect(amp)
      // The two overloads of `connect` have to be told apart by hand.
      if (into instanceof AudioParam) amp.connect(into)
      else amp.connect(into)
      osc.start()
      return { osc, amp }
    },
  }
}
export type Desk = ReturnType<typeof createDesk>

/** D above middle C, which everything in the game is tuned to, and `n` semitones from it. */
export const hz = (n: number) => 293.665 * 2 ** (n / 12)
