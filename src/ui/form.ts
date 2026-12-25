import { settings } from '../settings.ts'
import { RELICS, type RelicId } from '../sim/relics.ts'
import { callsYou } from '../sim/lease.ts'
import { FINE_PRINT, FORMS, type FinePrintId } from '../sim/script.ts'
import { rng } from '../sim/world.ts'
import { HAND, SIGNATURE, guilloche, relicArt, sealArt } from './art.ts'
import type { Desk } from './desk.ts'
import { button } from './screens.ts'

/** Seconds of holding the key that make a signature, and seconds the stamp is looked at. */
const SIGN_SECONDS = 1.3
const STAMP_SECONDS = 0.9
/** How long the clauses take to print; the last delay is in the style sheet. */
const PRINT_SECONDS = 3.3

const TERMS = {
  standard: ['Standard', ''],
  gentle: ['Gentle', 'Half the damage, less fuel burnt.'],
} as const

/** The lease, clause by clause, and everything that is chosen before it is signed. `back` leaves it unsigned. */
export function showForm({ screens, game, book }: Desk, back: () => void) {
  book.update()
  const { last, pages } = book
  const after = last?.endings.at(-1)
  const number = last ? last.number + 1 : 1
  const { title, clauses } = FORMS[after ?? 'first']
  const before = last?.print ?? []
  // The same three however often the form is laid aside.
  const roll = rng(last?.seed ?? 0)
  const offered = (Object.keys(FINE_PRINT) as FinePrintId[]).filter(id => !before.includes(id))
    .map(id => ({ id, r: roll() })).sort((a, b) => a.r - b.r).slice(0, 3).map(({ id }) => id)
  let terms: keyof typeof TERMS = 'standard'
  let extra: FinePrintId | undefined = offered[0]
  let kept: RelicId | undefined = last?.hooks[0]
  let printed = settings.calm
  let printing = 0
  let ink = 0
  let stampedFor = 0

  const choose = (change: () => void) => () => {
    if (stampedFor) return
    printed = true
    change()
    screens.refresh()
  }
  const option = (name: string, on: boolean, inside: string, cls = '') =>
    button(name, `<span class="box${on ? ' ticked' : ''}"></span>${inside}`, { cls: `option ${cls}`, more: `role="radio" aria-checked="${on}"` })
  const fine = (id: FinePrintId) => `<b>${FINE_PRINT[id].name}.</b> ${FINE_PRINT[id].text}`

  screens.show({
    kind: 'form', label: 'The lease',
    html: () => `<div class="sheet folio${printed ? ' printed' : ''}${last ? ' renewed' : ''}">
      <div class="page">
        ${guilloche()}
        <header class="letterhead">${sealArt('form-seal')}<div><p>The Tidewater Trust</p><h2>${title.replace('{no}', String(number + 9))}</h2></div></header>
        <ol class="clauses">${clauses.map((text, i) => `<li style="--i:${i}">${text}</li>`).join('')}</ol>
        ${before.length ? `<div class="fine" style="--i:5"><h3>Fine print carried over</h3>${before.map(id => `<p>${fine(id)}</p>`).join('')}</div>` : ''}
      </div>
      <div class="page schedule" style="--i:5">
        <h3>Terms</h3>
        <div class="options terms" role="radiogroup" aria-label="Terms">${(['standard', 'gentle'] as const).map(id => option(id, id === terms, `<span><b>${TERMS[id][0]}</b><i>${TERMS[id][1]}</i></span>`)).join('')}</div>
        ${last && offered.length ? `<h3>Fine print <small>pick one, ore pays 15% more</small></h3>
        <div class="options print" role="radiogroup" aria-label="Fine print">${offered.map(id => option(id, id === extra, `<span><b>${FINE_PRINT[id].name}</b><i>${FINE_PRINT[id].text}</i></span>`)).join('')}</div>` : ''}
        ${last?.hooks.length ? `<h3>Keep one relic</h3>
        <div class="options relics" role="radiogroup" aria-label="Relic to keep">${last.hooks.map(id => option(`keep:${id}`, id === kept, `${relicArt(id)}<b>${RELICS[id].name}</b>`, 'keep')).join('')}</div>` : ''}
        ${button('sign', `${HAND}<svg class="pen" viewBox="0 0 250 92" aria-hidden="true"><path d="${SIGNATURE}" pathLength="1"/></svg><em>Hold <kbd>Enter</kbd> to sign</em><strong class="stamp">Let</strong>`, { cls: 'signature' })}
        <footer class="small">${game.lease.clock > 60 ? 'This ends your present lease. ' : ''}<kbd>Esc</kbd> back</footer>
      </div></div>`,
    on: {
      standard: choose(() => { terms = 'standard' }), gentle: choose(() => { terms = 'gentle' }), sign: () => {},
      ...Object.fromEntries(offered.map(id => [id, choose(() => { extra = id })])),
      ...Object.fromEntries((last?.hooks ?? []).map(id => [`keep:${id}`, choose(() => { kept = id })])),
    },
    leave: () => { if (!stampedFor) back() },
    /** The first key hurries the printer, and one that signs goes straight on to that; after the stamp there is nothing left to press. */
    key: code => {
      if (stampedFor) return true
      if (printed || code === 'Escape') return false
      printed = true
      screens.refresh()
      return !['Enter', 'NumpadEnter', 'Space'].includes(code)
    },
    frame(dt) {
      if (stampedFor) {
        stampedFor += dt
        if (stampedFor < STAMP_SECONDS) return
        book.tearUp()
        if (!last) book.startOver()
        screens.close()
        const print = extra && last ? [...before, extra] : before
        return game.sign({ seed: Math.floor(Math.random() * 1e9), number, terms, print, after, kept, known: last ? [...pages.plates] : [], calledBefore: last && callsYou(last) })
      }
      printing += dt
      if (printing > PRINT_SECONDS) printed = true
      const was = ink
      ink = Math.min(1, Math.max(0, ink + (screens.pressing === 'sign' ? dt / SIGN_SECONDS : -dt * 2)))
      if (ink !== was) screens.find('.pen path')?.style.setProperty('stroke-dashoffset', String(1 - ink))
      if (ink < 1) return
      stampedFor = 0.001
      game.sound.tap('sign')
      screens.find('.signature')?.classList.add('stamped')
    },
  }, 'sign')
}
