import { choose } from '../sim/finale.ts'
import { marks, type Lease } from '../sim/lease.ts'
import { CHOICES, type EndingId } from '../sim/script.ts'
import { HAND, wheelArt } from './art.ts'
import { plural, type Desk } from './desk.ts'
import { button } from './screens.ts'

/** Whether mark `n` is on the wall of this Bell. */
export const hasMark = (lease: Lease, n: number) => !lease.plates.some(p => p.n === n && !p.found)

/** The choice. `leave` is told that the wheel was not touched. */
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
    html: () => `${wheelArt(n => hasMark(lease, n))}
      <div class="choices"><h2>The wheel</h2>${choice('open')}${choice('shut')}${choice('ring')}${button('not', `${HAND}Not yet <kbd>Esc</kbd>`, { cls: 'plain light' })}</div>`,
    on: { open: turn('open'), shut: turn('shut'), ring: turn('ring'), not: notYet },
    leave: notYet,
  }, 'not')
}
