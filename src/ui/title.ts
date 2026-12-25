import { HAND } from './art.ts'
import type { Desk } from './desk.ts'
import { showForm } from './form.ts'
import { showLogbook } from './logbook.ts'
import { button } from './screens.ts'
import { showSettings } from './settings.ts'

/** The name of the game over the resting world. `running` says there is a lease to go back to. */
export function showTitle(desk: Desk, running: boolean, at?: string) {
  const { screens, game } = desk
  const back = (name: string) => () => showTitle(desk, running, name)
  const item = (name: string, label: string) => `<li>${button(name, `${HAND}<span>${label}</span>`)}</li>`
  screens.show({
    kind: 'title', label: 'Overburden',
    html: () => `<h1><span class="over">Over</span><span class="burden">burden</span></h1>
      <ul>${running ? item('on', 'Go on') : ''}${item('new', running ? 'New lease' : 'Start')}${item('book', 'Logbook')}${item('settings', 'Settings')}</ul>
      ${game.stored === 'unreadable' && !running ? '<p class="damp">Your last game could not be read.</p>' : ''}`,
    on: {
      on: screens.close,
      new: () => showForm(desk, back('new')),
      book: () => showLogbook(desk, back('book')),
      settings: () => showSettings(desk, back('settings')),
    },
  }, at)
}
