import { BOTTOM, PRESSURE_RATING, WORLD_H, placeIndexAt } from '../sim/content.ts'
import { FEEL, drillSeconds } from '../sim/dive.ts'
import type { Lease } from '../sim/lease.ts'
import { stat } from '../sim/rig.ts'
import { T, tileAt } from '../sim/world.ts'
import { IRON, RANK, TIMBER, type Desk } from './desk.ts'

/** The jets by level: the pitch of the steam, how much rumble is under it, and how fast and deep it sputters. */
const JETS = [
  { steam: 960, q: 1.8, hiss: 0.5, rumble: 0.12, sputter: 11, depth: 0.5 },
  { steam: 820, q: 1.1, hiss: 0.5, rumble: 0.22, sputter: 15, depth: 0.32 },
  { steam: 700, q: 0.8, hiss: 0.46, rumble: 0.34, sputter: 22, depth: 0.24 },
  { steam: 620, q: 0.7, hiss: 0.42, rumble: 0.48, sputter: 29, depth: 0.16 },
  { steam: 430, q: 0.6, hiss: 0.4, rumble: 0.62, sputter: 5, depth: 0.22 },
] as const

/** What each place's rock sounds like under a drill: the recorded loop, and the filtered noise that stands in for it. */
const ROCK = [
  { clip: 'drill-stone', f: 420, q: 0.7, level: 0.62 },
  { clip: 'drill-shell', f: 860, q: 1.2, level: 0.5 },
  { clip: 'drill-metal', f: 540, q: 3.2, level: 0.8 },
  { clip: 'drill-crystal', f: 700, q: 1.8, level: 0.6 },
  { clip: 'drill-flesh', f: 240, q: 1, level: 0.85 },
] as const

/** The bits by level: their own note, and how many teeth pass in a second. The last one hums the low D of the tune. */
const BITS = [
  { type: 'square', f: 82, teeth: 12, level: 0.05, dark: 620 },
  { type: 'sawtooth', f: 98, teeth: 17, level: 0.07, dark: 560 },
  { type: 'triangle', f: 110, teeth: 24, level: 0.13, dark: 700 },
  { type: 'triangle', f: 220, teeth: 34, level: 0.09, dark: 900 },
  { type: 'sine', f: 146.8, teeth: 7, level: 0.15, dark: 1200 },
] as const

/** How far above its rating the hull starts to complain. */
const CREAK_FROM = 9
const LOW_FUEL = 0.22

/** The Bell's own noises: everything that goes on for as long as something is running. */
export function createBellSound(desk: Desk) {
  const { ctx, engine, effects } = desk
  const out = desk.gain(0.45, engine.dry, desk.gain(0.05, engine.wet))

  const motorTone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 180, Q: 0.8 })
  motorTone.connect(out)
  const low = desk.drone(motorTone, 'sawtooth', 44)
  const high = desk.drone(motorTone, 'square', 66)
  const labour = desk.drone(low.osc.detune, 'triangle', 6.5)
  labour.amp.connect(high.osc.detune)
  const motor = {
    low: desk.dial(low.amp.gain, 0.12), high: desk.dial(high.amp.gain, 0.12), f: desk.dial(low.osc.frequency, 0.14), f2: desk.dial(high.osc.frequency, 0.16),
    tone: desk.dial(motorTone.frequency, 0.1), labour: desk.dial(labour.amp.gain, 0.2),
  }

  const nozzle = desk.gain(0, out)
  const steam = desk.bed(nozzle, 'bandpass', 1200, 1)
  const recordedSteam = desk.reel(nozzle, 0.1)
  const rumble = desk.bed(out, 'lowpass', 150, 0.6)
  const sputter = desk.drone(nozzle.gain, 'triangle', 12)
  const jet = {
    open: desk.dial(nozzle.gain, 0.05), steam: desk.dial(steam.amp.gain), f: desk.dial(steam.filter.frequency, 0.08), rumble: desk.dial(rumble.amp.gain, 0.07),
    sputter: desk.dial(sputter.amp.gain, 0.05), rate: desk.dial(sputter.osc.frequency),
  }

  const recordedTreads = desk.reel(out, 0.2)

  const chew = desk.gain(0, out)
  const recordedRock = desk.reel(chew, 0.1)
  const grit = desk.bed(chew, 'bandpass', 400, 1)
  const dust = desk.bed(chew, 'lowpass', 240, 0.5)
  const bitTone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 600, Q: 0.5 })
  bitTone.connect(chew)
  const bit = desk.drone(bitTone, 'square', 80)
  const teeth = desk.drone(chew.gain, 'triangle', 12)
  const drill = {
    level: desk.dial(chew.gain, 0.03), teeth: desk.dial(teeth.amp.gain, 0.03), rate: desk.dial(teeth.osc.frequency),
    grit: desk.dial(grit.amp.gain), f: desk.dial(grit.filter.frequency), q: desk.dial(grit.filter.Q), dust: desk.dial(dust.amp.gain),
    bit: desk.dial(bit.amp.gain), note: desk.dial(bit.osc.frequency), dark: desk.dial(bitTone.frequency),
  }
  let fitted = -1

  let creakIn = 0
  let tickIn = 0
  let tarIn = 0

  const creak = (strain: number) => desk.play(effects, { level: 0.2 + 0.42 * strain, pan: Math.random() * 0.8 - 0.4, wet: 0.3, rank: RANK.tell }, s => {
    const f = 70 + Math.random() * 50 + 30 * strain
    if (s.clip('creak', { level: 0.8, rate: 1.1 - 0.3 * strain })) return
    s.throat({ f, to: f * (1.2 + Math.random() * 0.5), rough: 23 + 20 * Math.random(), formants: [380, 910], q: 9, len: 0.5 + 0.6 * Math.random(), attack: 0.09, level: 1.5 })
    if (Math.random() < strain) s.struck(IRON, { at: 0.35, f: 190 + 160 * Math.random(), level: 0.4, len: 0.5 })
  })

  return {
    /** `running` is false while something holds the game or the Bell is out of the player's hands. */
    frame(lease: Lease, dt: number, running: boolean) {
      const { dive: d } = lease
      const { rig } = d
      const alive = running && rig.fuel > 0
      const thrust = alive && d.thrusting
      const boring = alive && !!d.drill
      const depth = Math.max(0, d.y) / WORLD_H
      const drag = lease.load * (d.mods.loadDrag / FEEL.loadDrag)

      // Load and depth pull the motor's note down while it works; that is the strain.
      const work = boring ? 0.75 : thrust ? 1 : d.grounded ? Math.min(1, Math.abs(d.vx) / FEEL.maxRun) * 0.6 : 0.15
      const strain = thrust ? 0.6 * drag + 0.5 * depth : 0
      const pitch = 40 + 24 * work + (thrust ? Math.max(0, -d.vy) * 1.6 : 0) - 15 * strain
      motor.low(alive ? 0.1 + 0.13 * work + 0.1 * strain : 0)
      motor.high(alive ? 0.03 + 0.07 * work : 0)
      motor.f(alive ? pitch : 14)
      motor.f2(alive ? pitch * 1.503 : 20)
      motor.tone(170 + 240 * work + 90 * strain)
      motor.labour(90 * strain)

      const jets = JETS[rig.levels.jets]!
      const pressure = jets.steam * (1 - 0.25 * depth) * (1 + 0.03 * Math.min(0, -d.vy))
      jet.open(thrust ? jets.hiss : 0)
      jet.steam(recordedSteam('jets', 2.6, pressure / 850) ? 0 : 1)
      jet.sputter(thrust ? jets.hiss * (jets.depth + 0.25 * strain) : 0)
      jet.rate(jets.sputter * (1 - 0.35 * strain))
      jet.f(pressure)
      jet.rumble(thrust ? jets.rumble * (1 + 0.4 * strain) : 0)

      const roll = alive && d.grounded && !boring ? Math.min(1, Math.abs(d.vx) / FEEL.maxRun) : 0
      recordedTreads('treads', 0.8 * roll, 0.7 + 0.45 * roll)

      const bits = BITS[rig.levels.drill]!
      if (fitted !== rig.levels.drill) {
        fitted = rig.levels.drill
        bit.osc.type = bits.type
        drill.dark(bits.dark)
      }
      drill.level(boring ? 0.62 : 0)
      drill.teeth(boring ? 0.38 : 0)
      if (d.drill) {
        const rock = ROCK[placeIndexAt(d.drill.ty)]!
        const wood = tileAt(d.world, d.drill.tx, d.drill.ty) === T.PROP
        // The bit slows down where it can hardly cope.
        const ease = Math.min(1.25, 0.55 / Math.sqrt(drillSeconds(d, d.drill.ty)))
        drill.rate(bits.teeth * ease)
        drill.note(bits.f * (0.75 + 0.25 * ease + 0.12 * d.drill.t))
        drill.bit(bits.level)
        const recorded = recordedRock(wood ? undefined : rock.clip, 2.6, 0.7 + 0.3 * ease + 0.1 * d.drill.t)
        drill.grit(recorded ? 0 : wood ? 0.3 : rock.level)
        drill.f(rock.f * (0.9 + 0.25 * d.drill.t))
        drill.q(rock.q)
        drill.dust(0.35)
      }

      if (!running) return
      const rating = PRESSURE_RATING[rig.levels.hull]! + d.mods.ratingShift
      const press = Math.min(1, (d.y - rating + CREAK_FROM) / (CREAK_FROM + 6))
      creakIn -= dt
      if (press > 0 && creakIn <= 0 && !lease.docked) {
        creakIn = (3.6 - 3 * press) * (0.7 + 0.6 * Math.random())
        creak(press)
      }

      const left = rig.fuel / stat(rig, 'tank')
      tickIn -= dt
      // Below the last lid running dry costs nothing.
      if (!lease.docked && d.y < BOTTOM && left > 0 && left < LOW_FUEL && tickIn <= 0) {
        tickIn = 0.45 + 5 * left
        desk.play(effects, { level: 0.5, wet: 0.05, rank: RANK.tell }, s => {
          for (const [at, f] of [[0, 1180], [0.09, 880]] as const) {
            s.tone({ at, f, len: 0.09, level: 0.34, type: 'triangle' })
            s.struck(TIMBER, { at, f: f / 2, len: 0.05, level: 0.3 })
          }
        })
      }

      tarIn -= dt
      if (lease.mending > 0 && d.grounded && tarIn <= 0) {
        tarIn = 0.42
        desk.play(effects, { level: 0.5 }, s => s.hiss({ f: 330, to: 620, q: 1.6, len: 0.36, attack: 0.13, level: 0.9 }))
      }
    },

    /** The tank has run dry: one last turn of the motor, and a cough. */
    die() {
      desk.play(effects, { level: 0.7, wet: 0.25, rank: RANK.tell }, s => {
        s.tone({ f: 74, to: 13, type: 'sawtooth', dark: 420, len: 2.6, hold: 0.7, level: 0.7, wobble: [5, 60] })
        s.hiss({ f: 900, to: 160, len: 2, q: 0.6, level: 0.5 })
        for (const at of [1.2, 1.55, 2.1]) s.hiss({ at, f: 380, q: 1.2, len: 0.16, level: 0.6 })
        s.struck(IRON, { at: 2.45, f: 130, len: 0.7, level: 0.35 })
      })
    },
  }
}
