import { PLACES } from '../sim/content.ts'
import { KEEPER_IDS, KEEPER_INFO } from '../sim/keepers/kinds.ts'
import { RELICS, RELIC_IDS } from '../sim/relics.ts'
import { CHOICES, DOCK_NAMES, ENDINGS, LINES, PLATES, type LineId } from '../sim/script.ts'
import { HAND, markArt, relicArt } from './art.ts'
import { clockTime, keeperName, leaseNo, money, plural, type Desk } from './desk.ts'
import { showPlate } from './plate.ts'
import { button } from './screens.ts'

const TABS = [['plates', 'Plates'], ['radio', 'Radio'], ['relics', 'Relics'], ['keepers', 'Keepers'], ['leases', 'Leases']] as const
type Tab = (typeof TABS)[number][0]

/** Where a plate is or was, counted from 0: even ones are buried in a place, odd ones hang on a pump. */
const whereIs = (n: number) => n % 2 ? DOCK_NAMES[(n + 1) / 2]! : PLACES[n / 2]!.name

/** The player's own book, kept from lease to lease. `tab` may name a tab or something on its page. */
export function showLogbook(desk: Desk, back: () => void, tab: Tab = 'plates', at: string = `tab:${tab}`) {
  const { screens, game, book } = desk
  const { lease } = game
  book.update()
  const { pages } = book
  const has = (n: number) => pages.plates.includes(n)
  const count = pages.plates.length
  /** From plate 10 on it says where to look. */
  const named = has(9)
  let open: Tab = tab
  const row = (name: string, inside: string) => `<div class="entry" data-do="${name}" tabindex="-1">${inside}</div>`
  const empty = (text: string) => `<p class="none">${text}</p>`
  const words = (id: LineId) => LINES[id].map((card, i, all) => `${card.from !== all[i - 1]?.from ? `<b>${card.from}</b> ` : ''}${card.text.replaceAll('{n}', lease.called).replaceAll('{last}', lease.calledBefore)}`).join(' ')

  const leaf: Record<Tab, () => string> = {
    plates: () => {
      const missing = [...PLATES.keys()].filter(n => !has(n))
      return `<h2>Plates <b>${count}</b> of 10</h2>
        ${missing.length && named ? '<p>The chart shows the missing ones.</p>' : ''}
        <div class="marks">${PLATES.map((plate, n) => has(n)
          ? button(`plate:${n}`, `${markArt(n)}<b>${n + 1}</b><span>${plate.day.replace('PELL, LEASE 9. ', '')}</span>`, { cls: 'mark-slot' })
          : button(`plate:${n}`, `<span class="gap"></span><b>${n + 1}</b><span>${named ? whereIs(n) : ''}</span>`, { cls: 'mark-slot missing', off: true })).join('')}</div>`
    },
    radio: () => `<h2>Radio</h2>${pages.radio.length + pages.unsent.length ? '' : empty('Nothing yet')}
      ${pages.radio.map(id => row(`line:${id}`, `<p>${words(id)}</p>`)).join('')}
      ${pages.unsent.length ? `<h3>Never sent</h3>${pages.unsent.map(id => row(`line:${id}`, `<p>${words(id)}</p>`)).join('')}` : ''}`,
    relics: () => `<h2>Relics <b>${pages.relics.length}</b> of ${RELIC_IDS.length}</h2>${pages.relics.length ? '' : empty('Nothing yet')}
      ${pages.relics.map(id => row(`relic:${id}`, `${relicArt(id)}<p><b>${RELICS[id].name}</b> ${RELICS[id].text}</p>${lease.hooks.includes(id) ? '<mark>on the Bell</mark>' : ''}`)).join('')}`,
    keepers: () => `<h2>Keepers <b>${pages.keepers.length}</b> of ${KEEPER_IDS.length}</h2>${pages.keepers.length ? '' : empty('Nothing yet')}
      ${pages.keepers.map(id => {
        const chamber = lease.chambers.find(c => c.keeper.kind === id)
        return row(`keeper:${id}`, `<p><b>${keeperName(lease, id)}</b> ${KEEPER_INFO[id].hint}</p>${chamber?.keeper.beaten ? '<mark>asleep</mark>' : ''}`)
      }).join('')}`,
    leases: () => {
      const past = (l: ReturnType<typeof book.summary>, state: string) => `<p><b>${leaseNo(l)}</b> ${state}</p><dl><div><dt>Time</dt><dd>${clockTime(l.seconds)}</dd></div><div><dt>Deepest</dt><dd>${l.deepest} fm</dd></div><div><dt>Ore</dt><dd>${l.ore}</dd></div><div><dt>Earned</dt><dd>${money(l.earned)}</dd></div><div><dt>Lost</dt><dd>${plural(l.lost, 'time')}</dd></div><div><dt>Marks</dt><dd>${l.marks} of 10</dd></div></dl>`
      const ended = pages.leases.some(l => l.seed === lease.seed && l.number === lease.number)
      return `<h2>Leases</h2>${ended ? '' : row('lease:now', past(book.summary(lease), 'Running.'))}
        ${pages.leases.toReversed().map((l, i) => row(`lease:${i}`, past(l, l.endings.length ? l.endings.map(id => `<mark>${ENDINGS[id].title}</mark>`).join(' ') : 'Torn up.'))).join('')}
        <p class="small">Endings ${Object.keys(CHOICES).filter(id => pages.leases.some(l => l.endings.some(e => e === id))).length} of 3</p>`
    },
  }

  const turnTo = (next: Tab) => {
    open = next
    game.sound.tap('page')
    const page = screens.find('.leaf')
    if (!page) return
    page.innerHTML = leaf[open]()
    page.scrollTop = 0
    for (const [id] of TABS) screens.find(`[data-do="tab:${id}"]`)?.setAttribute('aria-selected', String(id === open))
  }
  screens.show({
    kind: 'logbook', label: 'Logbook',
    html: () => `<div class="bound"><nav role="tablist" aria-label="Pages">${TABS.map(([id, label]) => button(`tab:${id}`, label, { cls: 'tab', more: `role="tab" aria-selected="${id === open}"` })).join('')}
      ${button('back', `${HAND}Close <kbd>L</kbd>`, { cls: 'plain' })}</nav><div class="leaf">${leaf[open]()}</div></div>`,
    on: {
      back,
      ...Object.fromEntries(TABS.map(([id]) => [`tab:${id}`, () => turnTo(id)])),
      ...Object.fromEntries(pages.plates.map(n => [`plate:${n}`, () => showPlate(desk, n, () => showLogbook(desk, back, 'plates', `plate:${n}`))])),
    },
    leave: back,
    key: code => {
      if (code === 'KeyL') back()
      return code === 'KeyL'
    },
    at: name => {
      const next = TABS.find(([id]) => name === `tab:${id}`)?.[0]
      if (next && next !== open) turnTo(next)
    },
  }, at)
}
