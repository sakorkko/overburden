import type { Game } from '../app.ts'
import { onSettings } from '../settings.ts'
import { WORLD_W, storeKey } from '../sim/content.ts'
import type { GameEvent } from '../sim/events.ts'
import { atWheel } from '../sim/finale.ts'
import { onSale, type Lease, type Offer } from '../sim/lease.ts'
import { RELICS, offerNear } from '../sim/relics.ts'
import { createBook } from './book.ts'
import { showChart } from './chart.ts'
import type { Desk } from './desk.ts'
import { money } from './desk.ts'
import { billText, showDock, type Visit } from './dock.ts'
import { showCredits } from './ending.ts'
import { createHud, hintFor } from './hud.ts'
import { showLogbook } from './logbook.ts'
import { showPause } from './pause.ts'
import { showPlate } from './plate.ts'
import { showOffer } from './relics.ts'
import { createScreens } from './screens.ts'
import { showTitle } from './title.ts'
import { showWheel } from './wheel.ts'
import './style.css'

/** Seconds away from a dock that count as the same visit: the plate and the relics of a pump lie just beside its deck. */
const HOP_SECONDS = 30

const DENIED = {
  slab: 'Slab. Only a charge breaks it.', iron: 'Iron. Nothing marks it.', stone: 'Nothing marks this stone.', 'no sonar': 'No sonar fitted.',
  cooldown: 'Not yet.', 'none left': 'None left.', 'no room': 'Not here.', 'not needed': 'Not needed.',
} as const

/** Everything made of words: gauges, captions, the dock and every screen that holds the game still. */
export function createUi(mount: HTMLElement, game: Game, { skipTitle }: { skipTitle: boolean }) {
  const hud = createHud(mount)
  const book = createBook(game)
  const visit: Visit = { landing: undefined, counted: true }
  let of: Lease = game.lease
  let refused: Offer | undefined
  let wheelLeft = false
  let leftDockAt = 0

  /** Keys while nothing covers the game. Enter means whatever is in front of the Bell. */
  const idle = (code: string) => {
    const { lease } = game
    if (code === 'Escape' || code === 'KeyP') showPause(desk)
    else if (code === 'KeyM' || code === 'Tab') {
      book.learn('chart')
      showChart(desk, screens.close)
    } else if (code === 'KeyL') {
      book.learn('book')
      showLogbook(desk, screens.close)
    } else if (code === 'Enter' || code === 'NumpadEnter') {
      if (lease.loss || lease.ride) return true
      if (refused && refused === offerNear(lease)) offer(refused)
      else if (atWheel(lease)) wheel()
      else if (lease.docked) dock()
    } else return false
    return true
  }
  const screens = createScreens(mount, game.sound, idle)
  const desk: Desk = { game, screens, book }

  const dock = () => {
    book.learn('dock')
    hud.hush()
    showDock(desk, visit)
  }
  const offer = (o: Offer) => showOffer(desk, o, () => { refused = o })
  const wheel = () => {
    book.learn('wheel')
    showWheel(desk, () => { wheelLeft = true })
  }

  onSettings(({ large, calm }) => {
    document.documentElement.classList.toggle('large', large)
    document.documentElement.classList.toggle('calm', calm)
  })
  document.addEventListener('visibilitychange', () => { if (document.hidden && !screens.open) showPause(desk) })
  // Its keys go elsewhere from here on, and the Bell must not sink meanwhile.
  addEventListener('blur', () => { if (!screens.open) showPause(desk) })
  // In full screen the browser keeps Escape for itself, so leaving it is what pauses.
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && !screens.open) showPause(desk) })
  if (!skipTitle) showTitle(desk, game.stored === 'found')

  return {
    /** One line in passing. */
    notice: hud.notice,
    /** True while a screen covers the game and holds it still. */
    get holding() { return !!screens.open },

    react(e: GameEvent) {
      const { lease } = game
      book.react(e)
      if (e.type === 'plate') {
        book.learn('plate')
        showPlate(desk, e.n, e.n === 9 ? () => showLogbook(desk, screens.close) : screens.close)
      }
      if (e.type === 'docked') {
        const hop = !e.sale && !e.soundings && visit.landing?.dock === e.dock && lease.clock - leftDockAt < HOP_SECONDS
        if (!hop) Object.assign(visit, { landing: e, counted: !e.sale && !e.soundings })
        if (e.sale && lease.number === 1 && lease.stats.trips === 1) dock()
        else if (e.first) hud.notice(`${e.dock.name} is open`, 5)
        // The sale itself floats up from the Bell.
        else if (e.bonus || e.soundings) hud.notice([e.bonus && `Order filled, +${money(e.bonus)}`, e.soundings && `Depth paid, +${money(e.soundings)}`].filter(Boolean).join('. '), 3.5)
      }
      if (e.type === 'undocked') {
        leftDockAt = lease.clock
        hud.dropBill()
        book.learn('drive')
      }
      if (e.type === 'lost') {
        if (e.fee) hud.bill(billText(e, lease.dive.rig.owed))
        else hud.notice(lease.chambers.at(-1)!.keeper.beaten ? 'Pulled out' : 'Try again', 3)
      }
      const { x } = lease.dive
      if (e.type === 'denied' && e.reason === 'stone' && (x < 1 || x > WORLD_W - 1)) hud.notice('The lease ends here.', 2, true)
      else if (e.type === 'denied') hud.notice(DENIED[e.reason] + (e.reason === 'slab' && onSale(lease, 'charge') ? ` <kbd>${storeKey('charge')}</kbd>` : ''), 2, true)
      if (e.type === 'sounded') hud.notice(`${e.depth} fathoms${lease.number > 1 || lease.soundings.paid ? '' : ': paid at the dock'}`, 3)
      if (e.type === 'relic' && e.cue === 'worked') hud.notice(`${RELICS[e.relic].name}${e.text ? `: ${e.text}` : ''}`)
      if (e.type === 'found' && e.what === 'crate') hud.notice('Haul recovered')
      if (e.type === 'dug' && lease.dive.y > 1) book.learn('drill')
      if (e.type === 'ping') book.learn('sonar')
      if (e.type === 'store') book.learn(e.store)
    },

    /** Once per rendered frame. */
    render(dt: number) {
      const { lease } = game
      const { finale, dive: d } = lease
      if (lease !== of) {
        of = lease
        refused = undefined
        wheelLeft = false
        Object.assign(visit, { landing: undefined, counted: true })
      }
      const { learnt } = book.pages
      if (d.thrusting && d.y > 3) book.learn('fly')
      hud.render(lease, dt, hintFor(lease, learnt, hud.need), !!screens.open)
      screens.frame(dt)
      // Signing in that frame swaps the lease; what follows is about the old one.
      if (screens.open || lease !== game.lease) return
      const near = lease.ride || lease.loss ? undefined : offerNear(lease)
      if (near !== refused) refused = undefined
      if (near && near !== refused) offer(near)
      if (!atWheel(lease)) wheelLeft = false
      else if (!wheelLeft && !lease.radio.now && !lease.radio.queue.length) wheel()
      if (finale.stage === 'done' && finale.ending) showCredits(desk, finale.ending)
    },
  }
}
