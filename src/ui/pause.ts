import { RELICS } from '../sim/relics.ts'
import { FINE_PRINT } from '../sim/script.ts'
import { HAND, relicArt } from './art.ts'
import { showChart } from './chart.ts'
import { leaseNo, type Desk } from './desk.ts'
import { showForm } from './form.ts'
import { showLogbook } from './logbook.ts'
import { button } from './screens.ts'
import { showSettings } from './settings.ts'
import { showTitle } from './title.ts'

const KEYS = [
  [['←', '→'], 'drive'], [['↑'], 'fly'], [['↓'], 'drill'], [['Space'], 'sonar'], [['1', '5'], 'stores'],
  [['Enter'], 'shop, use'], [['M'], 'chart'], [['L'], 'logbook'], [['Esc'], 'pause'],
] as const

/** The game, stopped, with everything one might want to look up while it is. */
export function showPause(desk: Desk, at?: string) {
  const { screens, game } = desk
  const { lease } = game
  const back = (name: string) => () => showPause(desk, name)
  const item = (name: string, label: string) => button(name, `${HAND}<span>${label}</span>`, { cls: 'plain' })
  screens.show({
    kind: 'pause', label: 'Paused',
    html: () => `<div class="sheet break"><div class="menu"><h2>Paused</h2>
        ${item('on', 'Go on')}${item('chart', 'Chart')}${item('book', 'Logbook')}${item('settings', 'Settings')}${item('new', 'New lease')}${item('title', 'Quit')}</div>
      <div class="lookup"><h3>Lease ${leaseNo(lease)}${lease.terms === 'gentle' ? ', gentle' : ''}</h3>
        ${lease.print.map(id => `<p class="fineprint"><b>${FINE_PRINT[id].name}.</b> ${FINE_PRINT[id].text}</p>`).join('')}
        ${lease.hooks.length ? `<ul class="aboard">${lease.hooks.map(id => `<li>${relicArt(id)}<p><b>${RELICS[id].name}</b> ${RELICS[id].text}</p></li>`).join('')}</ul>` : ''}
        <dl class="keys">${KEYS.map(([keys, does]) => `<div><dt>${keys.map(k => `<kbd>${k}</kbd>`).join(keys[0] === '1' ? ' to ' : '')}</dt><dd>${does}</dd></div>`).join('')}</dl></div></div>`,
    on: {
      on: screens.close,
      chart: () => showChart(desk, back('chart')),
      book: () => showLogbook(desk, back('book')),
      settings: () => showSettings(desk, back('settings')),
      new: () => showForm(desk, back('new')),
      title: () => showTitle(desk, true),
    },
    leave: screens.close,
    key: code => {
      if (code === 'KeyP') screens.close()
      return code === 'KeyP'
    },
  }, at)
}
