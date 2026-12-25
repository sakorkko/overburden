import { choose } from '../sim/finale.ts'
import { marks } from '../sim/lease.ts'
import { CHOICES, type EndingId } from '../sim/script.ts'
import { HAND } from './art.ts'
import { plural, type Desk } from './desk.ts'
import { button } from './screens.ts'

/** The choice, beside the wheel itself, which the camera is on. `leave` is told that the wheel was not touched. */
export function showWheel({ screens, game }: Desk, leave: () => void) {
  const { lease } = game
  const missing = 10 - marks(lease)
  const notYet = () => {
    screens.close()
    leave()
  }
  const turn = (id: EndingId) => () => {
    screens.close()
    game.act((l, out) => choose(l, id, out))
  }
  const says = (id: EndingId) => id !== 'ring' ? CHOICES[id].text
    : missing ? `${plural(missing, 'mark')} missing.` : lease.number > 1 ? 'With Quill.' : CHOICES.ring.text
  const choice = (id: EndingId) => button(id, `<b>${CHOICES[id].name}</b><span>${says(id)}</span>`, { cls: 'choice', off: id === 'ring' && missing > 0 })
  screens.show({
    kind: 'wheel', label: 'The wheel', sudden: true,
    html: () => `<div class="choices"><h2>The wheel</h2>${choice('open')}${choice('shut')}${choice('ring')}${button('not', `${HAND}Not yet <kbd>Esc</kbd>`, { cls: 'plain light' })}</div>`,
    on: { open: turn('open'), shut: turn('shut'), ring: turn('ring'), not: notYet },
    leave: notYet,
  }, 'not')
}
