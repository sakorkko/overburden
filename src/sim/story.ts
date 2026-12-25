import { LIDS, PLACES } from './content.ts'
import type { GameEvent } from './events.ts'
import { atWheel } from './finale.ts'
import { fightIn, marks, type Lease } from './lease.ts'
import { say } from './radio.ts'
import { stat } from './rig.ts'
import { DEPTH_LINES, type LineId } from './script.ts'

/** Lines that play once whenever they happen, until Quill goes quiet in the Throat. */
const MOMENTS = ['firstTow', 'firstWreck', 'firstWorm', 'firstPing', 'firstRelic', 'firstCrab', 'firstJelly', 'firstShell', 'standingOrder', 'firstOrder'] as const satisfies readonly LineId[]
const DOCK_LINES: readonly (LineId | undefined)[] = [undefined, undefined, undefined, 'tenPastFive', 'champagne']
const LATER_DOCK_LINES: readonly (LineId | undefined)[] = [undefined, 'laterReefPump', 'laterKeelPump', 'laterBrinePump', 'laterThroatPump']

/** From the Brineworks down the depth lines are the story itself, so each waits for this many seconds of silence. */
const SILENCE = 90

/** Turns what just happened into radio lines. The first lease tells the story; later ones have a few lines of their own. */
export function stepStory(lease: Lease, out: readonly GameEvent[]) {
  if (lease.number === 1) first(lease, out)
  else later(lease, out)
  wheel(lease)
}

function first(lease: Lease, out: readonly GameEvent[]) {
  const { radio, deepest } = lease
  say(radio, 'start')
  for (const { at, line } of DEPTH_LINES) {
    if (deepest >= at && (at < PLACES[3].from || (!radio.queue.length && radio.t < -SILENCE))) say(radio, line)
  }
  const cork = lease.chambers[LIDS.length - 1]!
  const { x, y } = lease.dive
  if (!cork.open && y > cork.top - 12 && x > cork.left - 12 && x < cork.right + 12) {
    say(radio, 'champagne')
    say(radio, 'hello')
    say(radio, 'corkDoor')
  }
  if (radio.heard.has('champagne')) for (const moment of MOMENTS) radio.heard.add(moment)

  for (const e of out) {
    if (e.type === 'ore' && e.kept) say(radio, 'firstOre')
    if (e.type === 'docked') {
      if (e.sale) say(radio, 'firstSale')
      if (lease.order) say(radio, 'standingOrder')
      if (e.bonus) say(radio, 'firstOrder')
      const line = e.first ? DOCK_LINES[e.dock.index] : undefined
      if (line) say(radio, line)
    }
    if (e.type === 'lost' && e.count + e.fee > 0) say(radio, e.kind === 'towed' ? 'firstTow' : 'firstWreck')
    if (e.type === 'ping') say(radio, 'firstPing')
    if (e.type === 'relic' && e.cue === 'hooked') say(radio, 'firstRelic')
    if (e.type === 'creature' && e.kind === 'worm' && e.cue === 'wake') say(radio, 'firstWorm')
    if (e.type === 'creature' && e.kind === 'crab' && e.cue === 'steal') say(radio, 'firstCrab')
    if (e.type === 'creature' && e.kind === 'jelly' && e.cue === 'wake') say(radio, 'firstJelly')
    if (e.type === 'creature' && e.kind === 'snapshell' && e.cue === 'snap') say(radio, 'firstShell')
    if (e.type === 'keeper' && e.cue === 'letgo') {
      const tier = lease.chambers.findIndex(c => c.keeper.kind === e.keeper)
      if (tier === LIDS.length - 1) say(radio, 'corkLetsGo')
      // What was not said in time goes to the logbook unspoken.
      const until = PLACES[tier + 1]?.from ?? Infinity
      for (const { at, line } of DEPTH_LINES) if (at < until) radio.heard.add(line)
      radio.queue = radio.queue.filter(id => !DEPTH_LINES.some(l => l.line === id && l.at < until))
    }
  }
}

function later(lease: Lease, out: readonly GameEvent[]) {
  const { radio, dive: d } = lease
  say(radio, lease.after === 'ring' ? 'laterRing' : lease.after === 'shut' ? 'laterShut' : 'laterOpen')
  if (lease.plates.some(p => p.buried && !p.found && Math.hypot(p.x - d.x, p.y - d.y) < 7)) say(radio, 'laterPlates')
  for (const e of out) {
    // Funny once.
    const line = lease.number === 2 && e.type === 'docked' && e.first ? LATER_DOCK_LINES[e.dock.index] : undefined
    if (line) say(radio, line)
    if (e.type === 'keeper' && e.keeper === 'bell' && e.cue === 'wake') say(radio, lease.after === 'shut' ? 'oldBellHeld' : 'oldBellWired', true)
  }
}

function wheel(lease: Lease) {
  const { radio, finale } = lease
  if (finale.stage !== 'wheel') return
  const all = marks(lease) === 10
  if (lease.number === 1) {
    if (!finale.truce) say(radio, 'bellBeaten')
    if (!finale.truce && !all) say(radio, 'thirdWay')
    if (all && !finale.truce && atWheel(lease) && radio.heard.has('thirdWay')) {
      say(radio, 'backWithAll')
      finale.truce = true
    }
    if (atWheel(lease)) say(radio, 'wheel')
  } else if (atWheel(lease)) {
    if (all && lease.after === 'ring') say(radio, 'pellHasRadio')
    say(radio, all ? 'quillAtWheel' : 'laterWheel')
  }
}

/** Nobody reads during a fight, on a dying hull or under tow. Bell Nine is the exception: it backs off while it talks. */
export function hushed(lease: Lease) {
  const fight = fightIn(lease)
  const { rig } = lease.dive
  // It waits for its own lines, so holding them back on a dying hull would stall the joust.
  if (fight?.keeper.kind === 'bell') return !!lease.loss
  // Below the last keeper nothing can hurt any more, and these are the lines the game ends on.
  if (lease.finale.stage !== 'locked') return false
  // The Cork sleeps on until Pell has spoken at its door.
  if (!fight && lease.radio.queue.includes('corkDoor')) return !!lease.loss
  return !!fight || rig.hull < stat(rig, 'hull') / 4 || !!lease.loss
}
