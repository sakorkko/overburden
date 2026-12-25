import { settings } from '../settings.ts'
import { PLATES } from '../sim/script.ts'
import { rng } from '../sim/world.ts'
import { HAND, markAt } from './art.ts'
import type { Desk } from './desk.ts'
import { scratch } from './scratch.ts'
import { button } from './screens.ts'

const W = 760

/** A bent rectangle of hull with rivet holes, worn differently for every plate. */
function scrap(n: number, h: number, inside: string) {
  const rand = rng(n * 977 + 13)
  const nick = (most: number) => (rand() * most).toFixed(1)
  const edge = [
    ...Array.from({ length: 9 }, (_, i) => `${i * 94 + Number(nick(8))} ${nick(7)}`),
    ...Array.from({ length: 5 }, (_, i) => `${W - Number(nick(8))} ${(i + 0.6) * h / 5}`),
    ...Array.from({ length: 9 }, (_, i) => `${W - i * 94 - Number(nick(8))} ${h - Number(nick(9))}`),
    ...Array.from({ length: 5 }, (_, i) => `${nick(8)} ${h - (i + 0.6) * h / 5}`),
  ].join('L')
  const wear = Array.from({ length: 46 }, () => {
    const [x, y, long] = [rand() * W, rand() * h, 10 + rand() * 90]
    return `M${x.toFixed(0)} ${y.toFixed(0)}l${long.toFixed(0)} ${((rand() - 0.5) * long * 0.3).toFixed(0)}`
  }).join('')
  const holes = [[26, 26], [W - 26, 26], [26, h - 26], [W - 26, h - 26]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8"/>`).join('')
  return `<svg class="scrap" viewBox="0 0 ${W} ${h}" aria-hidden="true"><defs>
    <linearGradient id="hull" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="hull-a"/><stop offset=".45" class="hull-b"/><stop offset=".6" class="hull-a"/><stop offset="1" class="hull-c"/></linearGradient>
    <radialGradient id="bare"><stop offset=".55" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient><mask id="edges"><rect width="${W}" height="${h}" fill="url(#bare)"/></mask>
    <filter id="rust" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".011 .03" numOctaves="5" seed="${n + 3}" result="t"/><feColorMatrix in="t" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 4 2.400 0 0 -3.100" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>
    <filter id="wear" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".004 .16" numOctaves="4" seed="${n}"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.100 -.48"/></filter>
    <filter id="pits" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".5" numOctaves="2" seed="${n}"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.600 -.95"/></filter>
    <filter id="gouge"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="2"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter><clipPath id="edge"><path d="M${edge}Z"/></clipPath></defs>
    <g clip-path="url(#edge)"><rect width="${W}" height="${h}" fill="url(#hull)"/><rect width="${W}" height="${h}" filter="url(#wear)"/><g mask="url(#edges)"><rect width="${W}" height="${h}" class="rust" filter="url(#rust)"/></g><rect width="${W}" height="${h}" class="pits" filter="url(#pits)"/><path class="wear" d="${wear}"/>${inside}</g>
    <path class="rim" d="M${edge}Z"/><g class="holes">${holes}</g></svg>`
}

/** A plate in Pell's hand: the front first, then the mark on the back. `done` runs when it is put away. */
export function showPlate({ screens }: Desk, n: number, done: () => void) {
  const { day, text } = PLATES[n]!
  const heading = scratch(day, 220, 50, 40, 3.1)
  // Short plates are written larger.
  const size = text.length < 180 ? 2.9 : text.length < 300 ? 2.5 : 2.15
  const body = scratch(text, 660 / size, 50, 40 + heading.height + 8, size)
  const h = Math.max(270, Math.round(40 + heading.height + body.height + 44))
  const lines = [...heading.paths, ...body.paths]
  let turned = false
  const front = () => scrap(n, h, lines.map((d, i) => `<g class="cut" style="--i:${i}"><path class="deep" d="${d}"/><path class="bright" d="${d}"/></g>`).join(''))
  const back = () => scrap(n + 20, h, `<g class="big">${[[0, 0], [3.5, 1.5], [-2.5, 3]].map(([dx, dy]) => `<g class="cut">${markAt(n, W / 2 - 24 * (h / 78) + dx!, h / 2 - 31 * (h / 78) + dy!, h / 78)}</g>`).join('')}</g>`)
  const next = () => {
    if (turned) return done()
    turned = true
    screens.refresh()
  }
  screens.show({
    kind: 'plate', label: `Plate ${n + 1}. ${day}`, sudden: true,
    html: () => `<div class="side ${turned ? 'back' : 'front'}${settings.calm ? '' : ' fresh'}">${turned ? back() : front()}<p class="unseen">${turned ? 'A mark, copied from the rock.' : `${day} ${text}`}</p></div>
      ${button('next', turned ? `${HAND}${n + 1} of 10` : `${HAND}Turn over`, { cls: 'plain light' })}`,
    on: { next }, leave: done,
  })
}
