import { settings } from '../settings.ts'
import { ORES, PARTS, PART_IDS, PRESSURE_RATING, SIGHT, STORES, TRICKS, placeAt, type PartId, type StoreId } from '../sim/content.ts'
import { buyPart, buyStore, canBuy, rideTo, storePrice } from '../sim/docking.ts'
import { FEEL } from '../sim/dive.ts'
import type { GameEvent } from '../sim/events.ts'
import { isOpen, onSale, type Lease } from '../sim/lease.ts'
import { partCost } from '../sim/rig.ts'
import { HAND, bellArt, oreArt, storeArt } from './art.ts'
import { money, type Desk } from './desk.ts'
import { button } from './screens.ts'

type Landing = Extract<GameEvent, { type: 'docked' }>
type Loss = Extract<GameEvent, { type: 'lost' }>

/** What was sold on landing here, and whether it has been counted up once. */
export interface Visit { landing: Landing | undefined; counted: boolean }

const COUNT_SECONDS = 0.16

/** What a part does at a level: a number and what it counts, or nothing where a trick says it better. */
function does({ docked, dive: { mods } }: Lease, id: PartId, level: number): [amount: string, unit: string] | undefined {
  const value = PARTS[id].values[level]!
  if (id === 'tank') return [String(value), 'fuel']
  if (id === 'hold') return [String(value), 'slots']
  if (id === 'jets') return [`${Math.round(value * 100)}%`, 'thrust']
  if (id === 'drill') return [(value / FEEL.drillTime / placeAt((docked?.floor ?? 0) + 1).hardness).toFixed(1), 'blocks a second']
  if (id === 'hull') return [String(value), `hull, safe ${Number.isFinite(PRESSURE_RATING[level]) ? `to ${PRESSURE_RATING[level]! + mods.ratingShift} fathoms` : 'at any depth'}`]
  return Number.isFinite(SIGHT[level]!.lamp) ? [String(SIGHT[level]!.lamp), 'fathoms of light'] : undefined
}

/** The Trust's counter: what was sold, the parts, the stores, the lift. `visit` is updated as it is looked at. */
export function showDock(desk: Desk, visit: Visit) {
  const { screens, game } = desk
  const { lease } = game
  const { rig } = lease.dive
  const here = lease.docked
  if (!here) return
  const { landing } = visit

  // One entry per kind of ore, then what the office adds and takes.
  const sold: { text: string; amount: number }[] = !landing ? [] : [
    ...ORES.filter(o => landing.sold[o.id]).map(o => ({ text: `${oreArt(o.id)}${landing.sold[o.id]}`, amount: landing.sold[o.id] * o.value * lease.pay })),
    ...(landing.bonus ? [{ text: 'order', amount: landing.bonus }] : []),
    ...(landing.soundings ? [{ text: 'depth', amount: landing.soundings }] : []),
    ...(landing.withheld ? [{ text: `−${money(landing.withheld)} debt`, amount: -landing.withheld }] : []),
  ]
  const total = (upTo: number) => `+${money(sold.slice(0, upTo).reduce((sum, { amount }) => sum + amount, 0))}`
  if (!sold.length || settings.calm) visit.counted = true
  let counting = 0
  let counted = 0
  const count = (upTo: number) => {
    if (upTo === counted) return
    counted = upTo
    screens.find('.receipt')?.querySelectorAll('span').forEach((entry, i) => entry.classList.toggle('on', i < counted))
    const sum = screens.find('.receipt b')
    if (sum) sum.textContent = total(counted)
    if (counted >= sold.length) visit.counted = true
  }

  const pips = (n: number, of: number, what: string) => `<span class="pips" role="img" aria-label="${what}">${Array.from({ length: of }, (_, i) => `<s class="${i < n ? 'on' : ''}"></s>`).join('')}</span>`
  const partTag = (id: PartId) => {
    const cost = partCost(rig, id)
    const level = rig.levels[id] + 1
    return button(`part:${id}`, `<b>${PARTS[id].label}</b><span class="price">${cost === undefined ? 'max' : money(cost)}</span>${pips(level, 5, `Level ${level} of 5`)}`, { cls: 'tag', off: !canBuy(rig, id) })
  }
  const buyable = (id: StoreId) => onSale(lease, id) && storePrice(lease, id) <= rig.cash && rig.stores[id] < STORES.find(s => s.id === id)!.carry
  const shelf = STORES.map((s, i) => !onSale(lease, s.id) ? '' : button(`store:${s.id}`, `<kbd>${i + 1}</kbd>${storeArt(s.id)}${pips(rig.stores[s.id], s.carry, `${s.name}, ${rig.stores[s.id]} of ${s.carry}`)}<span class="price">${rig.stores[s.id] >= s.carry ? 'full' : money(storePrice(lease, s.id))}</span>`, { cls: 'item', off: !buyable(s.id) })).join('')
  const open = lease.docks.filter(isOpen)

  const buy = (name: string, done: (l: Lease, out: GameEvent[]) => boolean) => () => {
    let bought = false
    game.act((l, out) => { bought = done(l, out) })
    if (!bought) return
    screens.refresh()
    screens.find(`[data-do="${name}"]`)?.classList.add('bought')
  }

  /** The one line of words: what the thing under the cursor does. */
  const explain = (name: string): string => {
    const [kind, id] = name.split(':')
    const part = PART_IDS.find(p => kind === 'part' && p === id)
    if (part) {
      const level = rig.levels[part]
      const [now, next] = [does(lease, part, level), partCost(rig, part) === undefined ? undefined : does(lease, part, level + 1)]
      const trick = Object.values(TRICKS).find(t => t.part === part && t.level === level + 1)
      const gain = next && next[0] !== now?.[0] ? `${now?.[0]} → <b>${next[0]}</b> ${next[1]}` : trick || !now ? '' : now.join(' ')
      return `${gain}${gain && trick ? '. ' : ''}${trick ? `<b>${trick.text}</b>` : ''}`
    }
    const store = STORES.find(s => kind === 'store' && s.id === id)
    if (store) return `<b>${store.name}.</b> ${store.text}`
    const stop = lease.docks.find(k => kind === 'lift' && String(k.index) === id)
    return stop ? `Lift to <b>${stop.name}</b>` : ''
  }
  const focus = (name: string) => {
    const detail = screens.find('.detail')
    if (detail) detail.innerHTML = explain(name)
    const drawing = screens.find('.drawing')
    if (drawing) drawing.innerHTML = bellArt(rig.levels, PART_IDS.find(id => name === `part:${id}`))
  }

  const cheapest = PART_IDS.find(id => canBuy(rig, id))
  screens.show({
    kind: 'dock', label: here.name,
    html: () => `<div class="sheet counter">
      <header><h2>${here.name}</h2>
        ${sold.length ? `<p class="receipt">${sold.map(({ text }) => `<span class="${visit.counted ? 'on' : ''}">${text}</span>`).join('')}<b>${total(visit.counted ? sold.length : 0)}</b></p>` : ''}
        <p class="cash">${money(rig.cash)}${rig.owed ? `<small>${money(rig.owed)} owed</small>` : ''}</p></header>
      <div class="workshop">
        <div class="tags">${(['tank', 'hull', 'hold'] as const).map(partTag).join('')}</div>
        <div class="drawing">${bellArt(rig.levels)}</div>
        <div class="tags">${(['sight', 'drill', 'jets'] as const).map(partTag).join('')}</div>
      </div>
      <p class="detail" aria-live="polite"></p>
      <div class="yard">${shelf}${open.length > 1 ? `<div class="lift"><b>Lift</b>${open.map(k => button(`lift:${k.index}`, String(k.index ? k.floor : 0), { cls: 'stop', off: k === here })).join('')}</div>` : ''}
        ${button('leave', `${HAND}Dig <kbd>Esc</kbd>`, { cls: 'plain' })}</div></div>`,
    on: {
      ...Object.fromEntries(PART_IDS.map(id => [`part:${id}`, buy(`part:${id}`, (l, out) => buyPart(l, id, out))])),
      ...Object.fromEntries(STORES.map(({ id }) => [`store:${id}`, buy(`store:${id}`, (l, out) => buyStore(l, id, out))])),
      ...Object.fromEntries(lease.docks.map(k => [`lift:${k.index}`, () => {
        screens.close()
        game.act((l, out) => rideTo(l, k, out))
      }])),
      leave: screens.close,
    },
    leave: screens.close,
    at: focus,
    /** The first press only hurries the counting. After that 1 to 5 buy what 1 to 5 use. */
    key: code => {
      if (!visit.counted && code !== 'Escape') {
        count(sold.length)
        // The browser keeps its own.
        return !/^F\d/.test(code)
      }
      const store = /^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1]
      const id = store && STORES[Number(store) - 1]?.id
      if (id && buyable(id)) buy(`store:${id}`, (l, out) => buyStore(l, id, out))()
      return !!store
    },
    frame(dt) {
      if (visit.counted) return
      counting += dt
      count(Math.min(sold.length, Math.floor(counting / COUNT_SECONDS)))
    },
  }, cheapest ? `part:${cheapest}` : 'leave')
}

/** What a loss costs: the text of the slip that slides in while the tow is under way. */
export const billText = (loss: Loss, owed: number) => `<h3>${loss.kind === 'towed' ? 'Towed home' : 'Wrecked'}</h3>
  <p class="line"><span>Bill</span><b>${money(loss.fee)}</b></p>
  ${owed ? `<p class="line"><span>Owed</span><b>${money(owed)}</b></p>` : ''}
  ${loss.count ? '<p>Your haul waits where you left it.</p>' : ''}`
