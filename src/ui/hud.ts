import { BOTTOM, DOCK_X, LIDS, ORES, PLACES, PRESSURE_RATING, STORES, WORLD_H, oreById, placeIndexAt, storeKey } from '../sim/content.ts'
import { atWheel } from '../sim/finale.ts'
import { KEEPER_INFO } from '../sim/keepers/kinds.ts'
import { fightIn, hasMark, onSale, type Lease } from '../sim/lease.ts'
import { HOOKS, RELICS } from '../sim/relics.ts'
import { holdCount, sightOf, stat } from '../sim/rig.ts'
import { fuelHome } from '../sim/route.ts'
import { markArt, oreArt, relicArt, storeArt } from './art.ts'
import { keeperName, money } from './desk.ts'
import { endingText } from './ending.ts'

/** Degrees the needles swing to either side of straight up. */
const SWING = 125
/** Height of one fathom on the sounding line, in rem. */
const FATHOM = 0.5
/** Seconds between two looks for the way home: it walks every tunnel. */
const ROUTE_SECONDS = 0.3
const BRIEF_SECONDS = 6

const turn = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return `${(60 + Math.cos(a) * r).toFixed(2)} ${(60 + Math.sin(a) * r).toFixed(2)}`
}
const arc = (r: number) => `M${turn(-SWING, r)}A${r} ${r} 0 1 1 ${turn(SWING, r)}`

/** A round brass gauge. `inside` lies on the dial, under the needle. */
const gauge = (name: string, label: string, marks: number, inside: string) => {
  const ticks = Array.from({ length: marks * 4 + 1 }, (_, i) => {
    const deg = -SWING + (i * SWING * 2) / (marks * 4)
    return `<path d="M${turn(deg, 47)}L${turn(deg, i % 4 ? 43 : 39)}" class="${i % 4 ? 'tick' : 'tick long'}"/>`
  }).join('')
  return `<div class="gauge ${name}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51" class="dial"/>${inside}${ticks}
    <text x="60" y="103" class="name">${label}</text><text x="60" y="91" class="count" data-r="${name}-count"></text>
    <g class="needle" data-r="${name}-needle"><path d="M57.600 68 59.200 17h1.600L62.400 68Z"/></g><circle cx="60" cy="60" r="5.500" class="pin"/>
    <path d="M27 40A39 39 0 0 1 72 22 46 46 0 0 0 27 40Z" class="shine"/><path d="M50 9 57 33 46 45 61 58 55 78M57 33 74 44 90 40M61 58 80 70" class="crack"/></svg></div>`
}

/** The sounding line that runs past the pointer: a mark at every fathom, a tag at every ten, iron where a lid lies. */
const soundingLine = () => {
  const px = FATHOM * 16
  const marks = Array.from({ length: WORLD_H + 1 }, (_, y) => y % 10 ? `<path d="M${y % 5 ? 34 : 28} ${y * px}H40"/>` : `<path d="M20 ${y * px}H40" class="ten"/><text x="17" y="${y * px + (LIDS.includes(y) ? -3 : 4)}">${y}</text>`).join('')
  const lids = LIDS.map(y => `<path d="M0 ${y * px + 4}H44" class="lid"/>`).join('')
  return `<svg class="soundline" viewBox="0 0 44 ${WORLD_H * px}" style="height:${WORLD_H * FATHOM}rem" aria-hidden="true" data-r="line"><rect x="0" width="44" height="3000" class="unsafe" data-r="unsafe"/><path d="M40 0V${WORLD_H * px}" class="cord"/>${lids}${marks}</svg>`
}

/** A `brief` one is only a suggestion and goes away by itself. A `vital` one is shown whatever else is being said. */
export interface Hint { id: string; keys: readonly string[]; text: string; brief?: boolean; vital?: boolean }

/** The gauges in the corners and the words that come and go. Writes to the page only what is new. */
export function createHud(mount: HTMLElement) {
  mount.insertAdjacentHTML('beforeend', `
    <svg width="0" height="0" aria-hidden="true"><radialGradient id="lamplit" cy="1" r="1"><stop offset="0" stop-color="#7a4a1c"/><stop offset=".45" stop-color="#2b1a10"/><stop offset="1" stop-color="#120c0a"/></radialGradient></svg>
    <div class="edge fuel"></div><div class="edge deep"></div>
    <div class="hud" data-r="hud">
      <div class="sounding"><div class="tape">${soundingLine()}<span class="pointer"></span></div>
        <p class="depth"><b data-r="depth"></b> fm</p><p class="place" data-r="place"></p><p class="door" data-r="door"></p></div>
      <div class="account"><p class="cash" data-r="cash"></p><p class="owed" data-r="owed"></p><div class="wanted" data-r="order"></div></div>
      <div class="cluster">
        ${gauge('fuel', 'Fuel', 4, `<path d="${arc(33)}" class="gone" pathLength="100" data-r="gone"/><g class="home" data-r="home"><path d="M60 5 54.500 -5h11ZM58.800 5h2.400v22h-2.400Z"/></g>`)}
        ${gauge('hull', 'Hull', 4, '')}
        <p class="rating" data-r="rating"></p>
        <p class="alarm" data-r="alarm" role="status"></p>
      </div>
      <div class="belt" data-r="belt"><div class="rack"><p data-r="hold-count"></p><div class="slots" data-r="slots" role="img"></div></div><div class="hooks" data-r="hooks"></div><ul class="stores">${STORES.map((s, i) => `<li data-r="store-${s.id}"><kbd>${i + 1}</kbd>${storeArt(s.id)}<span data-r="pips-${s.id}"></span></li>`).join('')}</ul></div>
      <div class="keeper" data-r="keeper"><p data-r="keeper-name"></p><div class="health"><i class="was" data-r="lost"></i><i data-r="health"></i><span data-r="shares"></span></div><p class="advice" data-r="advice"></p></div>
    </div>
    <div class="arrival" data-r="arrival" aria-hidden="true"></div>
    <div class="billslip" data-r="bill" role="status"></div>
    <div class="ringing" data-r="ringing"><div class="tune" data-r="notes"></div><p><kbd>Space</kbd> ring</p></div>
    <div class="words" data-r="words"><p class="hint" data-r="hint"></p><p class="notice" data-r="notice" role="status"></p><div class="radio" data-r="radio" role="log" aria-live="polite"><b data-r="from"></b><span class="voice"><s></s><s></s><s></s><s></s><s></s></span><p data-r="card"></p></div></div>
    <div class="ending" data-r="ending" aria-live="polite"></div>`)
  const parts = new Map([...mount.querySelectorAll<HTMLElement>('[data-r]')].map(el => [el.dataset.r!, el]))
  const el = (name: string) => parts.get(name)!

  const last = new Map<string, string | number | boolean>()
  /** True when `value` differs from what was last written under this name. */
  const fresh = (name: string, value: string | number | boolean) => last.get(name) !== value && !!last.set(name, value)
  const text = (name: string, value: string) => { if (fresh(name, value)) el(name).textContent = value }
  const html = (name: string, value: string) => { if (fresh(name, value)) el(name).innerHTML = value }
  const flag = (name: string, cls: string, on: boolean) => { if (fresh(`${name}.${cls}`, on)) el(name).classList.toggle(cls, on) }
  const move = (name: string, value: string) => { if (fresh(`${name}.move`, value)) el(name).style.transform = value }
  const needle = (name: string, share: number) => move(name, `rotate(${(Math.min(1, Math.max(0, share)) * 2 * SWING - SWING).toFixed(1)}deg)`)

  let need = 0
  let lookIn = 0
  let cash = NaN
  let noticeLeft = 0
  /** The last notice that had to wait. */
  let waiting: { words: string; seconds: number } | undefined
  let arrivalLeft = 0
  let billLeft = 0
  let hinted = ''
  let hintedFor = 0
  let place = -1
  let stowed: readonly number[] = []
  let of: Lease | undefined

  const post = (words: string, seconds: number) => {
    el('notice').innerHTML = words
    noticeLeft = seconds
  }
  const show = (name: string, words: string) => {
    if (words) el(name).innerHTML = words
    flag(name, 'on', !!words)
  }

  return {
    /** Fuel the way home costs from here, as last worked out. */
    get need() { return need },
    /** One line in passing. It waits until nobody speaks, and a newer one takes its place; what is `urgent`, like the answer to a key, comes at once. */
    notice(words: string, seconds = 2.6, urgent = false) {
      if (urgent) post(words, seconds)
      else waiting = { words, seconds }
    },
    hush() {
      noticeLeft = 0
      waiting = undefined
    },
    /** The slip with the bill, beside the game, until it has been read or the Bell drives off. */
    bill(words: string) {
      el('bill').innerHTML = words
      billLeft = 14
    },
    dropBill() { billLeft = Math.min(billLeft, 0.01) },

    render(lease: Lease, dt: number, hint: Hint | undefined, covered: boolean) {
      const { dive: d, finale, radio } = lease
      const { rig } = d
      if (lease !== of) {
        of = lease
        cash = rig.cash
        place = placeIndexAt(d.y)
        lookIn = noticeLeft = arrivalLeft = billLeft = 0
        waiting = undefined
      }
      const over = finale.stage === 'climb' || finale.stage === 'done'
      flag('hud', 'off', covered || over || finale.stage === 'ringing')
      flag('words', 'off', covered)

      // Where.
      const depth = Math.max(0, d.y)
      text('depth', String(Math.round(depth)))
      move('line', `translateY(${(-depth * FATHOM).toFixed(2)}rem)`)
      const here = placeIndexAt(d.y)
      text('place', d.y < 0.5 ? 'Low Water' : d.y > LIDS[4]! ? 'Below' : PLACES[here]!.name)
      if (here > place && d.y < LIDS[4]!) {
        el('arrival').innerHTML = `<b>${PLACES[here]!.name}</b>`
        arrivalLeft = 4
      }
      place = Math.max(place, here)
      const door = lease.chambers.find((c, i) => i < LIDS.length && !c.open)
      const at = door && (d.x < door.left ? '→' : d.x > door.right ? '←' : '↓')
      text('door', door?.told && !fightIn(lease) ? `${at} door` : '')
      const rating = PRESSURE_RATING[rig.levels.hull]! + d.mods.ratingShift
      if (fresh('unsafe', rating)) el('unsafe').setAttribute('y', String(Math.min(9999, rating) * FATHOM * 16))

      // What is owed and owned. Money runs up to its new figure.
      if (Math.abs(rig.cash - cash) < 1 || !Number.isFinite(cash)) cash = rig.cash
      else cash += (rig.cash - cash) * Math.min(1, dt * 9)
      text('cash', money(cash))
      text('owed', rig.owed ? `${money(rig.owed)} owed` : '')
      const { order } = lease
      const have = order ? Math.min(order.n, rig.hold[order.ore]) : 0
      html('order', order ? `${oreArt(order.ore)}<span><b>${have} of ${order.n}</b> ${oreById(order.ore).name}</span><i>+${money(order.bonus)}</i>` : '')
      flag('order', 'filled', !!order && have === order.n)
      flag('order', 'on', !!order && !fightIn(lease))

      // The gauges.
      const out = !!lease.docked || !!lease.loss || !!lease.ride || over
      // Below the last lid running dry costs nothing.
      const away = !out && d.y < BOTTOM
      if ((lookIn -= dt) <= 0) {
        lookIn = ROUTE_SECONDS
        need = away ? fuelHome(lease) : 0
      }
      const tank = stat(rig, 'tank')
      const plating = stat(rig, 'hull')
      const way = Math.min(1, need / tank)
      needle('fuel-needle', rig.fuel / tank)
      text('fuel-count', String(Math.ceil(rig.fuel)))
      needle('home', way)
      if (fresh('gone', Math.round(way * 100))) el('gone').style.strokeDasharray = `${Math.round(way * 100)} 200`
      needle('hull-needle', rig.hull / plating)
      text('hull-count', String(Math.max(0, Math.ceil(rig.hull))))
      text('rating', d.y > rating - 10 ? `good to ${rating} fm` : '')
      const tight = away && rig.fuel < need * 1.3 + tank * 0.03
      const short = away && rig.fuel < need
      const dry = !out && rig.fuel <= 0
      const deep = !out && d.y > rating
      const weak = !out && rig.hull < plating / 4
      flag('hud', 'down', d.y > 3)
      flag('hud', 'tight', tight)
      flag('hud', 'short', short)
      flag('hud', 'deep', deep)
      flag('hud', 'weak', weak)
      if (fresh('edges', `${short}${deep || weak}`)) {
        mount.querySelector('.edge.fuel')!.classList.toggle('on', short)
        mount.querySelector('.edge.deep')!.classList.toggle('on', deep || weak)
      }
      text('alarm', dry ? 'Empty' : deep ? 'Too deep for this hull' : weak ? 'Hull failing' : short ? (Number.isFinite(need) ? 'Not enough to get home' : 'No way home in sight') : tight ? 'Turn back' : '')

      // The hold, one slot at a time.
      const slots = stat(rig, 'hold')
      const count = holdCount(rig.hold)
      text('hold-count', count === slots ? 'Full' : '')
      flag('slots', 'full', count === slots)
      const cargo = ORES.map(o => rig.hold[o.id])
      if (fresh('cargo', `${cargo} ${slots} ${order?.ore}`)) {
        // The slot of whatever has just come in jumps as the ore gets there.
        const came = cargo.findIndex((n, i) => n > (stowed[i] ?? 0))
        stowed = cargo
        const stones = ORES.flatMap((o, k) => Array.from({ length: rig.hold[o.id] }, (_, i) => `<s class="${o.id === order?.ore ? 'wanted' : ''} ${k === came && i === rig.hold[o.id] - 1 ? 'new' : ''}">${oreArt(o.id)}</s>`))
        el('slots').innerHTML = stones.join('') + '<s></s>'.repeat(Math.max(0, slots - count))
        el('slots').style.setProperty('--across', String(slots > 32 ? 11 : slots > 14 ? Math.ceil(slots / 3) : slots > 8 ? 7 : 8))
        el('slots').setAttribute('aria-label', `Hold, ${count} of ${slots}: ${ORES.filter(o => rig.hold[o.id]).map(o => `${rig.hold[o.id]} ${o.name}`).join(', ') || 'empty'}`)
      }

      // The belt.
      for (const { id, carry } of STORES) {
        const n = rig.stores[id]
        if (fresh(`pips-${id}`, n)) el(`pips-${id}`).innerHTML = Array.from({ length: carry }, (_, i) => `<s class="${i < n ? 'on' : ''}"></s>`).join('')
        flag(`store-${id}`, 'none', !n)
        flag(`store-${id}`, 'unknown', !n && !onSale(lease, id))
      }
      flag('store-flask', 'now', dry && rig.stores.flask > 0)
      flag('store-patch', 'busy', lease.mending > 0)
      flag('hooks', 'on', lease.hooks.length > 0)
      html('hooks', Array.from({ length: HOOKS }, (_, i) => {
        const id = lease.hooks[i]
        return `<span class="hook ${id === 'latch' && !lease.latch ? 'spent' : ''}" ${id ? `role="img" aria-label="${RELICS[id].name}"` : ''}>${id ? relicArt(id) : ''}</span>`
      }).join(''))

      // Who is on the door.
      const fight = fightIn(lease)
      flag('keeper', 'on', !!fight)
      flag('belt', 'fight', !!fight)
      if (fight) {
        const { kind, hp, max } = fight.keeper
        const { hint: advice, shares } = KEEPER_INFO[kind]
        text('keeper-name', keeperName(lease, kind))
        text('advice', advice)
        for (const bar of ['health', 'lost']) move(bar, `scaleX(${Math.max(0, hp / max).toFixed(3)})`)
        html('shares', '<s></s>'.repeat(shares))
      }

      // Words that come and go.
      const talking = !!radio.now
      if (!covered) {
        noticeLeft -= dt
        arrivalLeft -= dt
        billLeft -= dt
      }
      if (waiting && !(noticeLeft > 0 || talking || covered)) {
        post(waiting.words, waiting.seconds)
        waiting = undefined
      }
      flag('notice', 'on', noticeLeft > 0 && !over)
      flag('arrival', 'on', arrivalLeft > 0 && !covered && !over && !fight)
      flag('bill', 'on', billLeft > 0 && !covered && !over)
      flag('radio', 'on', talking)
      if (radio.now) {
        text('from', radio.now.from)
        text('card', radio.now.text)
        flag('radio', 'pell', radio.now.from === 'Pell')
      }
      const taken = talking || noticeLeft > 0 || arrivalLeft > 0
      const busy = !hint?.vital && taken
      if (hint?.id !== hinted) [hinted, hintedFor] = [hint?.id ?? '', 0]
      else if (!covered && !taken) hintedFor += dt
      const shown = covered || busy || (hint?.brief && hintedFor > BRIEF_SECONDS) ? undefined : hint
      if (fresh('hint', shown?.id ?? '')) show('hint', shown ? `${shown.keys.map(k => `<kbd>${k}</kbd>`).join('')} ${shown.text}` : '')

      flag('ringing', 'on', finale.stage === 'ringing')
      if (finale.stage === 'ringing') html('notes', Array.from({ length: 10 }, (_, n) => `<span class="${n < finale.notes ? 'lit' : n === finale.notes ? 'next' : ''}">${hasMark(lease, n) ? markArt(n) : ''}</span>`).join(''))
      const said = over && finale.stage === 'climb' ? endingText(lease) : undefined
      if (fresh('ending', said?.words ?? '')) show('ending', said ? `<p class="${said.kind}">${said.words}</p>` : '')
    },
  }
}

/** Which key to show next, if any. Every hint goes for good once its key has done its work. */
export function hintFor(lease: Lease, learnt: readonly string[], need: number): Hint | undefined {
  const { dive: d, docked, finale } = lease
  const { rig } = d
  if (lease.loss || lease.ride || finale.stage === 'ringing' || finale.stage === 'climb') return undefined
  const all: readonly (Hint & { when: boolean })[] = [
    { id: 'flask', keys: [String(storeKey('flask'))], text: 'spare flask', when: rig.fuel <= 0 && rig.stores.flask > 0, vital: true },
    { id: 'wheel', keys: ['Enter'], text: 'the wheel', when: atWheel(lease) },
    { id: 'dock', keys: ['Enter'], text: 'shop', when: !!docked && lease.stats.trips > 0 },
    { id: 'drive', keys: ['←', '→'], text: 'drive', when: d.y < 1 && Math.abs(d.x - DOCK_X) < 2.2, vital: true },
    { id: 'drill', keys: ['↓'], text: 'drill down', when: d.y < 1 && Math.abs(d.x - DOCK_X) >= 2, vital: true },
    { id: 'fly', keys: ['↑'], text: 'fly', when: !docked && d.y > 3 && (holdCount(rig.hold) >= stat(rig, 'hold') || rig.fuel < need * 1.5 + 8) },
    { id: 'sonar', keys: ['Space'], text: 'sonar', when: !docked && d.y > 4 && sightOf(rig).ping > 0 },
    { id: 'patch', keys: [String(storeKey('patch'))], text: 'tar patch', when: !docked && rig.stores.patch > 0 && rig.hull < stat(rig, 'hull') / 2 },
    { id: 'chart', keys: ['M'], text: 'chart', when: lease.chambers.some((c, i) => i < LIDS.length && c.told && !c.open) && !fightIn(lease), brief: true },
    { id: 'book', keys: ['L'], text: 'logbook', when: learnt.includes('plate'), brief: true },
  ]
  return all.find(hint => hint.when && !learnt.includes(hint.id))
}
