import type { Offer } from '../sim/lease.ts'
import { HOOKS, RELICS, goodHaul, settleOffer, type RelicId } from '../sim/relics.ts'
import { HAND, relicArt } from './art.ts'
import { money, type Desk } from './desk.ts'
import { button } from './screens.ts'

/** What stands in front of the Bell: take one, hand it in, or leave it. `leave` is told that nothing was decided. */
export function showOffer(desk: Desk, offer: Offer, leave: () => void, at?: string) {
  const { screens, game, book } = desk
  const { lease } = game
  const price = money(goodHaul(lease))
  const settle = (relic?: RelicId, instead?: RelicId) => {
    screens.close()
    game.act((l, out) => settleOffer(l, offer, relic, instead, out))
  }
  const notNow = () => {
    screens.close()
    leave()
  }
  const tag = (id: RelicId, name: string, foot: string) => button(name, `<span class="string"></span>${relicArt(id)}<b>${RELICS[id].name}</b><span class="does">${RELICS[id].text}</span><em>${foot}</em>`, { cls: 'find' })
  book.see(offer.relics)

  const swap = (relic: RelicId) => screens.show({
    kind: 'relics', label: 'Swap one',
    html: () => `<div class="cloth"><h2>Swap one for the ${RELICS[relic].name}</h2>
      <div class="finds four">${lease.hooks.map(id => tag(id, `off:${id}`, `Sell, ${price}`)).join('')}</div>
      <div class="ways">${button('back', `${HAND}Back <kbd>Esc</kbd>`, { cls: 'plain' })}</div></div>`,
    on: {
      ...Object.fromEntries(lease.hooks.map(id => [`off:${id}`, () => settle(relic, id)])),
      back: () => showOffer(desk, offer, leave, `take:${relic}`),
    },
    leave: () => showOffer(desk, offer, leave, `take:${relic}`),
  }, 'back')

  screens.show({
    kind: 'relics', label: 'Something old', sudden: true,
    html: () => `<div class="cloth"><h2>${offer.relics.length > 1 ? 'Take one' : 'Something old'}</h2>
      <div class="finds">${offer.relics.map(id => tag(id, `take:${id}`, lease.hooks.length < HOOKS ? 'Take' : 'Swap')).join('')}</div>
      <div class="ways">${button('hand', `${HAND}Sell${offer.relics.length > 1 ? ' both' : ''}, ${price}`, { cls: 'plain' })}${button('not', `${HAND}Not now <kbd>Esc</kbd>`, { cls: 'plain' })}</div></div>`,
    on: {
      ...Object.fromEntries(offer.relics.map(id => [`take:${id}`, () => lease.hooks.length < HOOKS ? settle(id) : swap(id)])),
      hand: () => settle(), not: notNow,
    },
    leave: notNow,
  }, at)
}
