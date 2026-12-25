import { CLIMB_SECONDS, backToWheel } from '../sim/finale.ts'
import type { Lease } from '../sim/lease.ts'
import { ENDINGS, type EndingId } from '../sim/script.ts'
import { HAND, sealArt } from './art.ts'
import { clockTime, leaseNo, money, plural, type Desk } from './desk.ts'
import { showForm } from './form.ts'
import { button } from './screens.ts'

/** Seconds into the climb at which the title gives way to the text, and at which Quill has the last word. */
const TEXT_FROM = 5
const QUILL_FROM = CLIMB_SECONDS - 6.5
const GAP = 0.8

/** What is on screen `t` seconds into the climb: one paragraph at a time, each from its own second or with the share of the time its length asks for. */
export function endingText({ finale: { ending, t }, number }: Lease): { kind: 'name' | 'text' | 'quill'; words: string } | undefined {
  if (!ending || t < 1) return undefined
  const { title, text, at, later, quill, laterQuill } = ENDINGS[ending]
  if (t < TEXT_FROM - GAP) return { kind: 'name', words: title }
  if (t >= QUILL_FROM) return { kind: 'quill', words: number > 1 ? laterQuill : quill }
  const paragraphs = number > 1 ? [later] : text
  const all = paragraphs.reduce((n, p) => n + p.length, 0)
  let from = TEXT_FROM
  for (const [i, words] of paragraphs.entries()) {
    const until = at && number === 1 ? at[i + 1] ?? QUILL_FROM : from + (words.length / all) * (QUILL_FROM - TEXT_FROM)
    if (t < until) return t >= from && t < until - GAP ? { kind: 'text', words } : undefined
    from = until
  }
}

/** After the climb: who made it, how the lease went, and the two ways on. */
export function showCredits(desk: Desk, ending: EndingId, at?: string) {
  const { screens, game, book } = desk
  const { lease } = game
  const { seconds, deepest, ore, earned, lost, marks } = book.summary(lease)
  const line = (what: string, value: string) => `<div><dt>${what}</dt><dd>${value}</dd></div>`
  screens.show({
    kind: 'credits', label: ENDINGS[ending].title, sudden: true,
    html: () => `<div class="names"><h1><span class="over">Over</span><span class="burden">burden</span></h1><p>Everything in it was dug, drawn, written and rung for this game.</p>
        <p>Made with three.js.<br>Sound effects made with ElevenLabs.<br>Set in Besley and Courier Prime, under the SIL Open Font License.</p><p>The Tidewater Trust does not exist. It would like that in writing.</p></div>
      <div class="sheet record"><header class="letterhead">${sealArt('end-seal')}<div><p>Lease ${leaseNo(lease)}, closed</p><h2>${ENDINGS[ending].title}</h2></div></header>
        <dl>${line('Time on the clock', clockTime(seconds))}${line('Deepest', `${deepest} fathoms`)}${line('Ore', plural(ore, 'piece'))}${line('Earned', money(earned))}${line('Towed or wrecked', plural(lost, 'time'))}${line('Marks', `${marks} of 10`)}</dl>
        <div class="menu">${button('new', `${HAND}<span>Sign a new lease</span>`, { cls: 'plain' })}${button('wheel', `${HAND}<span>Back to the wheel</span>`, { cls: 'plain' })}</div></div>`,
    on: {
      new: () => showForm(desk, () => showCredits(desk, ending, 'new')),
      wheel: () => {
        screens.close()
        game.act(l => backToWheel(l))
      },
    },
  }, at)
}
