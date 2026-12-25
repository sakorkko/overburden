import { ORES, PLACES, WORLD_H, WORLD_W, type OreId } from '../sim/content.ts'
import { isOpen } from '../sim/lease.ts'
import { T, at as tileIndex, eternal, oreOf } from '../sim/world.ts'
import { HAND, ORE_PATHS, oreColor, roseArt } from './art.ts'
import { contoursOf } from './contours.ts'
import type { Desk } from './desk.ts'
import { button } from './screens.ts'

/** Fathoms rolled per second while a key is held, and rows of sky shown above the ground. */
const ROLL = 46
const SKY = 4
/** Pixels per fathom on the narrow strip that shows the whole plot. */
const STRIP = 2

const shapes = new Map(ORES.map(o => [o.id, new Path2D(ORE_PATHS[o.id])]))

/** The plot as far as it has been seen, on a roll of survey paper. */
export function showChart(desk: Desk, back: () => void) {
  const { screens, game } = desk
  const { lease } = game
  const { dive: d, crate } = lease
  const { tiles, seen } = d.world
  const styles = getComputedStyle(document.documentElement)
  const color = (name: string) => styles.getPropertyValue(`--${name}`)
  const [ink, paper, rock, red, iron, sea, water] = [color('ink'), color('paper'), color('chart-rock'), color('pencil'), color('chart-iron'), color('chart-sea'), color('chart-water')]
  const tints = PLACES.map((_, i) => color(`chart-${i + 1}`))
  const contours = contoursOf(lease.seed)
  const missing = lease.plates.some(p => p.n === 9 && !p.found) ? [] : lease.plates.filter(p => !p.found)
  const found = new Map<OreId, number>()
  for (let i = 0; i < tiles.length; i++) {
    const ore = seen[i] ? oreOf(tiles[i]!) : undefined
    if (ore) found.set(ore.id, (found.get(ore.id) ?? 0) + 1)
  }
  const buried = tiles.some((tile, i) => seen[i] && (tile === T.CASKET || tile === T.PLATE))
  const doors = lease.chambers.filter((c, i) => i < PLACES.length && c.told && !c.open)
  let top = d.y
  let drawn = ''

  const stroke = (g: CanvasRenderingContext2D, style: string, width: number, points: readonly (readonly [number, number])[]) => {
    g.strokeStyle = style
    g.lineWidth = width
    g.beginPath()
    for (const [x, y] of points) g.lineTo(x, y)
    g.stroke()
  }
  const stroked = (g: CanvasRenderingContext2D, path: Path2D, style: string, width: number) => {
    g.strokeStyle = style
    g.lineWidth = width
    g.stroke(path)
  }
  /** Something circled by hand, with a word beside it. */
  const circled = (g: CanvasRenderingContext2D, x: number, y: number, word: string) => {
    g.strokeStyle = red
    g.lineWidth = 0.22
    g.beginPath()
    g.ellipse(x, y, 1.5, 1.25, 0.3, 0.4, 6.9)
    g.stroke()
    const left = x > WORLD_W - 9
    g.textAlign = left ? 'right' : 'left'
    g.font = 'italic 700 1.25px Besley, serif'
    g.lineWidth = 0.45
    g.strokeStyle = paper
    g.strokeText(word, x + (left ? -2 : 2), y + 0.45)
    g.fillStyle = red
    g.fillText(word, x + (left ? -2 : 2), y + 0.45)
  }

  /** A place name the way charts set one: wide apart, on a slight swell. */
  const spaced = (g: CanvasRenderingContext2D, name: string, y: number) => {
    g.font = 'italic 700 2.7px Besley, serif'
    const letters = [...name.toUpperCase()]
    const wide = (WORLD_W - 12) / (letters.length - 1)
    for (const [i, letter] of letters.entries()) {
      const x = 6 + i * wide
      g.save()
      g.translate(x, y + Math.sin(x * 0.13) * 0.9)
      g.rotate(Math.cos(x * 0.13) * 0.11)
      g.fillText(letter, 0, 0)
      g.restore()
    }
  }

  const draw = () => {
    const canvas = screens.find('.roll')
    if (!(canvas instanceof HTMLCanvasElement) || !canvas.clientWidth) return
    const dpr = Math.min(2, devicePixelRatio)
    const [w, h] = [canvas.clientWidth, canvas.clientHeight]
    const px = w / (WORLD_W + 4)
    const rows = h / px
    top = Math.max(-SKY, Math.min(WORLD_H + 1 - rows, top))
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) Object.assign(canvas, { width: Math.round(w * dpr), height: Math.round(h * dpr) })
    const g = canvas.getContext('2d')!
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.setTransform(px * dpr, 0, 0, px * dpr, 4 * px * dpr, -top * px * dpr)
    g.lineJoin = g.lineCap = 'round'
    const first = Math.max(0, Math.floor(top))
    const last = Math.min(WORLD_H - 1, Math.ceil(top + rows))

    // The old survey: a line for every other fathom, broken for its sounding, over a wash for every place.
    const near = contours.filter(c => c.depth > first - 8 && c.depth < last + 8)
    g.textAlign = 'center'
    g.globalAlpha = 0.36
    g.fillStyle = sea
    for (const place of PLACES) if (lease.deepest >= place.from) spaced(g, place.name, place.from + 12)
    for (const { depth, line } of near) {
      g.globalAlpha = depth % 10 ? 0.45 : 0.85
      stroked(g, line, sea, depth % 10 ? 0.06 : 0.11)
    }
    g.globalAlpha = 1
    g.font = 'italic 600 1.05px Besley, serif'
    g.lineWidth = 0.7
    for (const { depth, soundings } of near) {
      for (const { x, y, slope } of soundings) {
        g.save()
        g.translate(x, y)
        g.rotate(slope)
        g.globalCompositeOperation = 'destination-out'
        g.strokeText(String(depth), 0, 0.37)
        g.globalCompositeOperation = 'source-over'
        g.fillText(String(depth), 0, 0.37)
        g.restore()
      }
    }
    g.globalCompositeOperation = 'destination-over'
    g.globalAlpha = 0.45
    for (const [i, place] of PLACES.entries()) {
      g.fillStyle = tints[i]!
      g.fillRect(0, place.from, WORLD_W, (PLACES[i + 1]?.from ?? WORLD_H) - place.from)
    }
    g.globalCompositeOperation = 'source-over'

    // What has been seen since, over it: rock wiped clean, then the tunnels with their corners taken off.
    const seabed = new Path2D()
    const tunnels = new Path2D()
    for (let y = first; y <= last; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        const i = tileIndex(x, y)
        if (!seen[i]) continue
        seabed.rect(x, y, 1, 1)
        if (tiles[i] === T.EMPTY || tiles[i] === T.PROP) tunnels.rect(x + 0.14, y + 0.14, 0.72, 0.72)
      }
    }
    g.globalAlpha = 0.6
    g.fillStyle = rock
    g.fill(seabed)
    g.globalAlpha = 1
    stroked(g, tunnels, sea, 0.62)
    stroked(g, tunnels, water, 0.42)
    g.fillStyle = water
    g.fill(tunnels)

    for (let y = first; y <= last; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        const i = tileIndex(x, y)
        if (!seen[i]) continue
        const tile = tiles[i]!
        if (eternal(tile)) {
          g.fillStyle = iron
          g.fillRect(x, y, 1.03, 1.03)
        }
        const ore = oreOf(tile)
        if (ore) {
          g.save()
          g.translate(x + 0.06, y + 0.06)
          g.scale(0.88 / 24, 0.88 / 24)
          g.fillStyle = oreColor(ore.id)
          g.strokeStyle = ink
          g.lineWidth = 3
          const shape = shapes.get(ore.id)!
          g.stroke(shape)
          g.fill(shape)
          g.restore()
        }
        if (tile === T.SLAB) stroke(g, ink, 0.1, [[x + 0.2, y + 0.2], [x + 0.8, y + 0.2], [x + 0.8, y + 0.8], [x + 0.2, y + 0.8], [x + 0.2, y + 0.2], [x + 0.8, y + 0.8]])
        if (tile === T.BRINE) stroke(g, ink, 0.12, [[x + 0.1, y + 0.6], [x + 0.3, y + 0.35], [x + 0.5, y + 0.6], [x + 0.7, y + 0.35], [x + 0.9, y + 0.6]])
        if (tile === T.GAS) for (const [ox, oy] of [[0.3, 0.6], [0.65, 0.35], [0.7, 0.75]] as const) stroke(g, ink, 0.24, [[x + ox, y + oy], [x + ox, y + oy]])
        if (tile === T.PROP) stroke(g, paper, 0.18, [[x, y + 0.15], [x + 1, y + 0.15]])
        if (tile === T.CASKET || tile === T.PLATE) stroke(g, red, 0.16, [[x + 0.5, y + 0.12], [x + 0.88, y + 0.5], [x + 0.5, y + 0.88], [x + 0.12, y + 0.5], [x + 0.5, y + 0.12]])
      }
    }
    if (top < 0) stroke(g, ink, 0.2, [[0, 0], [WORLD_W, 0]])

    // The border, ruled in fathoms, five black and five white.
    g.textAlign = 'right'
    g.font = '600 1.3px Besley, serif'
    for (let y = Math.max(0, Math.floor(first / 5) * 5); y <= last; y += 5) {
      const h = Math.min(5, WORLD_H - y)
      g.fillStyle = y % 10 ? paper : ink
      for (const x of [-0.6, WORLD_W + 0.1]) g.fillRect(x, y, 0.5, h)
      g.fillStyle = ink
      if (!(y % 10)) g.fillText(String(y), -1.1, y + 0.45)
    }
    g.strokeStyle = ink
    g.lineWidth = 0.08
    g.strokeRect(-0.6, 0, WORLD_W + 1.2, WORLD_H)

    for (const c of doors) {
      const x = (c.left + c.right) / 2
      const y = c.floor - 0.5
      // Written on the side with room for it.
      const side = x < 16 ? 1 : -1
      stroke(g, red, 0.26, [[x + side * 9, y - 3], [x + side * 1.5, y - 0.6]])
      stroke(g, red, 0.26, [[x + side * 3.2, y - 0.3], [x + side * 1.5, y - 0.6], [x + side * 2.4, y - 2]])
      g.fillStyle = red
      g.textAlign = side < 0 ? 'right' : 'left'
      g.font = 'italic 700 1.25px Besley, serif'
      g.fillText('the door', x + side * 9.4, y - 2.7)
    }
    for (const dock of lease.docks.filter(isOpen)) {
      stroke(g, red, 0.3, [[dock.x - 2, dock.floor], [dock.x + 2, dock.floor]])
      stroke(g, red, 0.2, [[dock.x, dock.floor], [dock.x, dock.floor - 2.6], [dock.x + 1.8, dock.floor - 2], [dock.x, dock.floor - 1.4]])
      g.textAlign = 'left'
      g.font = '700 1.25px Besley, serif'
      g.lineWidth = 0.5
      g.strokeStyle = paper
      g.strokeText(dock.name, dock.x + 2.2, dock.floor - 1.7)
      g.fillStyle = red
      g.fillText(dock.name, dock.x + 2.2, dock.floor - 1.7)
    }
    if (crate) circled(g, crate.x, crate.y, 'crate')
    for (const o of lease.offers) circled(g, o.x, o.y, 'left here')
    for (const p of missing) circled(g, p.x + 0.5, p.y + 0.5, 'scrap?')
    circled(g, d.x, d.y, 'you')

    const strip = screens.find('.strip')
    strip?.style.setProperty('--from', String((top + SKY) / (WORLD_H + SKY)))
    strip?.style.setProperty('--part', String(rows / (WORLD_H + SKY)))
    drawn = `${top} ${w} ${h}`
  }

  /** The whole plot at once, one tile to a dot. */
  const drawStrip = () => {
    const canvas = screens.find('.strip canvas')
    if (!(canvas instanceof HTMLCanvasElement)) return
    Object.assign(canvas, { width: WORLD_W * STRIP, height: (WORLD_H + SKY) * STRIP })
    const g = canvas.getContext('2d')!
    const dot = (x: number, y: number, fill: string, w = 1, h = 1) => {
      g.fillStyle = fill
      g.fillRect(x * STRIP, (y + SKY) * STRIP, w * STRIP, h * STRIP)
    }
    g.globalAlpha = 0.5
    for (const [i, place] of PLACES.entries()) dot(0, place.from, tints[i]!, WORLD_W, (PLACES[i + 1]?.from ?? WORLD_H) - place.from)
    g.globalAlpha = 1
    for (let i = 0; i < tiles.length; i++) {
      if (!seen[i]) continue
      const tile = tiles[i]!
      const ore = oreOf(tile)
      dot(i % WORLD_W, Math.floor(i / WORLD_W), ore ? oreColor(ore.id) : tile === T.EMPTY || tile === T.PROP ? water : eternal(tile) ? iron : rock)
    }
    for (const dock of lease.docks.filter(isOpen)) dot(dock.x - 2, dock.floor - 1, red, 4, 2)
    if (crate) dot(crate.x - 1.5, crate.y - 1.5, red, 3, 3)
    dot(d.x - 2, d.y - 0.5, red, 4, 1)
    dot(d.x - 0.5, d.y - 2, red, 1, 4)
  }

  const deep = (y: number) => `${Math.max(0, Math.round(y))} fm`
  screens.show({
    kind: 'chart', label: 'Chart',
    html: () => `<div class="sheet survey"><div class="strip"><canvas></canvas><span class="window"></span></div><canvas class="roll"></canvas>
      <aside><header><h2>Chart</h2>${roseArt}</header>
        <dl>${lease.docks.filter(isOpen).map(k => `<div><dt>${k.name}</dt><dd>${deep(k.floor)}</dd></div>`).join('')}
        ${doors.map(c => `<div class="pencil"><dt>A door</dt><dd>${deep(c.floor)}</dd></div>`).join('')}
        ${crate ? `<div class="pencil"><dt>Your haul</dt><dd>${deep(crate.y)}</dd></div>` : ''}
        </dl>
        ${missing.length ? `<p class="pencil"><b>Plates</b> at ${missing.map(p => Math.round(p.y)).sort((a, b) => a - b).join(', ')} fm</p>` : ''}
        ${found.size ? `<ul>${ORES.filter(o => found.has(o.id)).map(o => `<li><svg class="art ore" viewBox="0 0 24 24" style="--fill:${oreColor(o.id)}" aria-hidden="true"><path d="${ORE_PATHS[o.id]}"/></svg><b>${found.get(o.id)}</b></li>`).join('')}</ul>` : ''}
        ${buried ? '<p class="small"><span class="diamond"></span> buried</p>' : ''}
        <p class="small"><kbd>↑</kbd><kbd>↓</kbd> scroll</p>${button('close', `${HAND}Close <kbd>M</kbd>`, { cls: 'plain' })}</aside></div>`,
    on: { close: back },
    leave: back,
    key: code => {
      if (code === 'KeyM' || code === 'Tab') back()
      return ['KeyM', 'Tab', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(code)
    },
    frame(dt) {
      const by = Number(screens.held('ArrowDown') || screens.held('KeyS')) - Number(screens.held('ArrowUp') || screens.held('KeyW'))
      top += by * ROLL * dt
      const roll = screens.find('.roll')!
      if (`${top} ${roll.clientWidth} ${roll.clientHeight}` !== drawn) draw()
    },
  })
  const roll = screens.find('.roll')!
  top = d.y - roll.clientHeight / (roll.clientWidth / (WORLD_W + 4)) / 2
  roll.addEventListener('wheel', e => { top += e.deltaY * 0.03 }, { passive: true })
  const strip = screens.find('.strip')!
  strip.addEventListener('pointerdown', e => {
    const box = strip.getBoundingClientRect()
    top = ((e.clientY - box.top) / box.height) * (WORLD_H + SKY) - SKY - 20
  })
  draw()
  drawStrip()
}
