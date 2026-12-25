import type { Card } from '../sim/radio.ts'
import { LINES } from '../sim/script.ts'
import { RANK, TIMBER, hz, type Cut, type Desk, type Strip } from './desk.ts'

/** Seconds per syllable, the pitch it is spoken at, how far that wanders, where the two vowel bands move, and what it is heard through. */
const SPEAKERS = {
  Quill: { pace: 0.128, pitch: 205, lively: 0.17, low: [430, 760], high: [1150, 1900], through: [430, 2300], level: 0.62 },
  Pell: { pace: 0.2, pitch: 104, lively: 0.09, low: [290, 540], high: [760, 1180], through: [110, 1300], level: 0.6 },
} as const

/** The card the whistle is heard behind. */
const OFF_KEY = LINES.pell[0]!.text
/** The five notes of the tune as Pell used to whistle them, in semitones from D: a little flat, and not all by as much. */
const WHISTLED = [[0, 0.62], [3, 0.34], [5, 0.34], [7, 0.95], [5, 0.7]] as const
const FLAT = [-0.3, -0.42, -0.36, -0.55, -0.4] as const

const syllables = (word: string) => Math.max(1, word.toLowerCase().replace(/e$/, '').match(/[aeiouy]+/g)?.length ?? 1)

/** Somebody else's whistle: a thin tone, breath around it, and each note found by sliding into it. */
export function whistle(s: Strip, n: number, at: number, len: number, level: number) {
  const f = hz(n + 24)
  s.tone({ at, f: f * 0.955, to: f, len: 0.12, attack: 0.03, hold: 0.05, level: level * 0.5 })
  s.tone({ at: at + 0.05, f, len: len + 0.12, attack: 0.05, hold: len * 0.7, level, wobble: [5.2, 16] })
  s.hiss({ at, f, q: 9, len: len + 0.1, attack: 0.05, hold: len * 0.6, level: level * 0.08 })
}

/** The murmur under a caption: the rhythm and the tune of the sentence, and none of its words. */
function murmur(s: Strip, { from, text }: Card) {
  const { ctx, t } = s
  const who = SPEAKERS[from]
  const quill = from === 'Quill'
  const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: who.pitch })
  const breath = s.noise()
  const breathing = new GainNode(ctx, { gain: 0 })
  const mouth = new GainNode(ctx, { gain: 0 })
  const cone = new BiquadFilterNode(ctx, { type: 'highpass', frequency: who.through[0] })
  const top = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: who.through[1], Q: 0.5 })
  const bands = [who.low, who.high].map((range, i) => {
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: range[0], Q: quill ? 4 : 3 })
    osc.connect(band)
    breath.connect(breathing).connect(band)
    band.connect(new GainNode(ctx, { gain: i ? 0.8 : 1.7 })).connect(mouth)
    return { range, f: band.frequency }
  })
  if (!quill) {
    // The hull around the voice: a chest-high hum of metal.
    osc.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 176, Q: 5 })).connect(new GainNode(ctx, { gain: 0.3 })).connect(mouth)
  }
  mouth.connect(cone).connect(top).connect(s.out)

  let at = t + (quill ? 0.16 : 0.1)
  const sentences = text.match(/[^.!?…]*[.!?…]*/g)!.filter(part => /\w/.test(part) || part.includes('…'))
  for (const sentence of sentences) {
    const words = sentence.match(/[\p{L}\d’'-]+/gu) ?? []
    const total = words.reduce((n, w) => n + syllables(w), 0)
    const asks = sentence.includes('?')
    const calls = sentence.includes('!')
    const trails = sentence.includes('…')
    if (trails) at += 0.35
    let spoken = 0
    for (const word of words) {
      const count = syllables(word)
      for (let i = 0; i < count; i++) {
        const p = total > 1 ? spoken / (total - 1) : 1
        const last = ++spoken === total
        const stress = i === 0 && word.length > 3 ? 1 : 0
        const len = who.pace * (0.85 + 0.35 * Math.random()) * (last ? 1.6 : stress ? 1.2 : 0.9) * (trails ? 1.35 : 1)
        const lean = (calls ? 0.2 : 0.08) - 0.22 * p + stress * who.lively * (0.4 + 0.6 * Math.random()) + (last ? (asks ? 0.42 : calls ? 0.1 : -0.12) : 0)
        const loud = who.level * (0.62 + 0.38 * stress) * (calls ? 1.2 : 1) * (trails ? 0.7 : 1)
        osc.frequency.setTargetAtTime(who.pitch * (1 + lean), at, 0.035)
        for (const { range, f } of bands) f.setTargetAtTime(range[0] + (range[1] - range[0]) * Math.random(), at, 0.03)
        // A consonant now and then, between the vowels.
        breathing.gain.setTargetAtTime(Math.random() < 0.4 ? 0.9 : 0.12, at - 0.02, 0.008)
        breathing.gain.setTargetAtTime(0.08, at + 0.03, 0.015)
        mouth.gain.setTargetAtTime(loud, at, 0.018)
        mouth.gain.setTargetAtTime(loud * 0.12, at + len * 0.62, 0.028)
        at += len
      }
      if (sentence.includes(`${word},`)) at += 0.14
    }
    mouth.gain.setTargetAtTime(0, at, 0.05)
    at += trails ? 0.5 : 0.26
  }
  const end = at + 0.15
  s.run(osc, t, end)
  s.run(breath, t, end)
  if (!quill) return s.struck(TIMBER, { f: 96, len: 0.16, level: 0.16 })
  // The set opens and closes with a scrape of static, and lies under the voice while it is open.
  s.hiss({ f: 1500, q: 0.8, len: 0.13, attack: 0.01, level: 0.3 })
  s.hiss({ f: 1200, q: 0.5, len: end - t, attack: 0.1, hold: end - t - 0.25, level: 0.028 })
  s.hiss({ at: end - t - 0.12, f: 1700, to: 1100, q: 0.8, len: 0.17, attack: 0.02, level: 0.26 })
}

/** Quill and Pell, heard but not understood. */
export function createVoices(desk: Desk) {
  let stop: Cut | undefined
  return {
    say(card: Card) {
      stop?.()
      const quill = card.from === 'Quill'
      desk.duck(desk.score, 0.55, 1 + card.text.length * 0.045)
      stop = desk.play(desk.voices, { level: 0.5, wet: quill ? 0.03 : 0.3, rank: RANK.tell }, s => murmur(s, card))
      if (card.text !== OFF_KEY) return
      desk.duck(desk.score, 0.12, 6)
      desk.play(desk.voices, { level: 0.1, wet: 0.35, delay: 1.5, rank: RANK.tell }, s => {
        let at = 0
        for (const [i, [n, len]] of WHISTLED.entries()) {
          whistle(s, n + FLAT[i]!, at, len, 0.7)
          at += len + 0.05
        }
      })
    },
  }
}
