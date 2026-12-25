import type { Sound } from '../audio/sound.ts'

/** One screen over the game. Everything a player can do on it is an element with `data-do="name"`. */
export interface Screen {
  /** Its class, and what a screen reader calls it. */
  kind: string
  label: string
  html: () => string
  /** What each `data-do` does. */
  on: Record<string, () => void>
  /** What Escape does. Without it the screen has to be answered. */
  leave?: () => void
  /** Keys of its own, by `KeyboardEvent.code`. True means the key is used up. */
  key?: (code: string) => boolean
  /** Left and right on a control that carries `data-step`. */
  step?: (name: string, by: number) => void
  /** Called whenever the cursor comes to rest on something else. */
  at?: (name: string) => void
  frame?: (dt: number) => void
  /** Opened by the world and not by a key: whatever was being hammered underground decides nothing for a moment. */
  sudden?: boolean
}

const SUDDEN_MS = 500
/** What opening a screen sounds like, for those made of paper. */
const OPENING: Record<string, 'page' | 'chart'> = { chart: 'chart', logbook: 'page', form: 'page', plate: 'page' }
const DIRECTIONS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
}

/**
 * Shows at most one screen at a time and owns the keyboard: a key belongs to a screen or to the game, never to both.
 * `idle` gets the keys pressed while no screen is open and says whether it used one.
 */
export function createScreens(mount: HTMLElement, sound: Sound, idle: (code: string) => boolean) {
  let screen: Screen | undefined
  let root: HTMLElement | undefined
  let at = ''
  let openedAt = 0
  let pressing: string | undefined
  const down = new Set<string>()
  /** Keys that were already down when a screen opened or closed. They mean nothing until they are let go. */
  const stale = new Set<string>()

  const controls = () => [...root!.querySelectorAll<HTMLElement>('[data-do]')]
  const named = (name: string) => controls().find(el => el.dataset.do === name)
  const settling = () => !!screen?.sudden && performance.now() - openedAt < SUDDEN_MS

  const rest = (el: HTMLElement | undefined, moved = false) => {
    if (!el) return
    if (moved && el.dataset.do !== at) sound.tap('move')
    at = el.dataset.do!
    el.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    screen?.at?.(at)
  }
  const pick = (name: string) => {
    const el = named(name)
    if (!el || settling()) return
    if (el.getAttribute('aria-disabled') !== 'true') {
      sound.tap('pick')
      return screen?.on[name]?.()
    }
    el.classList.remove('no')
    void el.offsetWidth
    el.classList.add('no')
  }

  /** To the nearest control that way, counting a step aside three times; past the last one, round to the far side. */
  const move = ([dx, dy]: readonly [number, number]) => {
    const all = controls()
    const from = named(at) ?? all[0]
    if (!from) return
    const a = from.getBoundingClientRect()
    const nearest = (offset: number) => {
      let best: HTMLElement | undefined
      let least = Infinity
      for (const el of all) {
        if (el === from) continue
        const b = el.getBoundingClientRect()
        const along = dx * (b.left + b.width / 2 - a.left - a.width / 2) + dy * (b.top + b.height / 2 - a.top - a.height / 2) + offset
        const aside = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right)
        const off = dx ? Math.abs(b.top + b.height / 2 - a.top - a.height / 2) : Math.abs(b.left + b.width / 2 - a.left - a.width / 2)
        if (along < 4) continue
        const score = along + aside * 3 + off * 0.2
        if (score < least) [best, least] = [el, score]
      }
      return best
    }
    rest(nearest(0) ?? (dy ? nearest(1e5) : undefined), true)
  }

  const draw = () => {
    if (!screen || !root) return
    root.innerHTML = screen.html()
    rest(named(at) ?? controls()[0])
  }
  const swap = (next: Screen | undefined, name = '') => {
    root?.remove()
    root = undefined
    screen = next
    pressing = undefined
    for (const code of down) stale.add(code)
    if (!next) return
    at = name
    openedAt = performance.now()
    root = document.createElement('section')
    root.className = `screen ${next.kind}`
    root.setAttribute('role', 'dialog')
    root.setAttribute('aria-modal', 'true')
    root.setAttribute('aria-label', next.label)
    // Keeps the cursor on the control it is on when somebody clicks beside it.
    root.addEventListener('mousedown', e => e.preventDefault())
    mount.append(root)
    draw()
    const opening = OPENING[next.kind]
    if (opening) sound.tap(opening)
  }

  const under = (e: Event) => e.target instanceof Element ? e.target.closest<HTMLElement>('.screen [data-do]') ?? undefined : undefined
  mount.addEventListener('pointermove', e => {
    const el = under(e)
    if (el) rest(el, true)
  })
  mount.addEventListener('pointerdown', e => { if (e.button === 0) pressing = under(e)?.dataset.do })
  mount.addEventListener('click', e => {
    const el = under(e)
    if (!el) return
    rest(el)
    pick(at)
  })
  addEventListener('pointerup', () => { pressing = undefined })
  addEventListener('blur', () => {
    pressing = undefined
    down.clear()
    stale.clear()
  })

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const use = () => {
      e.stopImmediatePropagation()
      e.preventDefault()
    }
    if (stale.has(e.code) && e.repeat) return use()
    stale.delete(e.code)
    down.add(e.code)
    if (!screen) {
      if (!e.repeat && idle(e.code)) use()
      return
    }
    // The browser keeps its own keys (F5, F11), the game behind the screen gets nothing.
    e.stopImmediatePropagation()
    if (!e.repeat && screen.key?.(e.code)) return use()
    const direction = DIRECTIONS[e.code]
    if (direction) {
      use()
      const el = named(at)
      if (direction[0] && el?.dataset.step) {
        sound.tap('move')
        screen.step?.(at, direction[0])
      }
      else move(direction)
    } else if (e.code === 'Tab') {
      use()
      const all = controls()
      const i = all.findIndex(el => el.dataset.do === at)
      rest(all.at((i + (e.shiftKey ? -1 : 1)) % all.length), true)
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      use()
      if (e.repeat) return
      pressing = settling() ? undefined : at
      pick(at)
    } else if (e.code === 'Escape' && !e.repeat) {
      use()
      if (!screen.leave) return
      sound.tap('back')
      screen.leave()
    }
  }, { capture: true })
  addEventListener('keyup', e => {
    // A Mac never says that a key was let go while Command was held.
    if (e.key === 'Meta') { down.clear(); stale.clear() }
    down.delete(e.code)
    stale.delete(e.code)
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') pressing = undefined
    // Some browsers make a click out of letting go of Space, which `keydown` has already dealt with.
    if (screen && e.code === 'Space') e.preventDefault()
  }, { capture: true })

  return {
    get open() { return screen?.kind },
    /** The control being held down right now, by key or by mouse. */
    get pressing() { return pressing },
    /** Whether a key is down that belongs to the present screen. */
    held: (code: string) => down.has(code) && !stale.has(code),
    /** Replaces whatever is shown. `name` puts the cursor somewhere else than on the first control. */
    show: (next: Screen, name?: string) => swap(next, name),
    close: () => swap(undefined),
    /** Draws the present screen again after something in it changed; the cursor stays. */
    refresh() {
      root?.classList.add('laid')
      draw()
    },
    /** An element of the present screen, for changing it in place. */
    find: (selector: string) => root?.querySelector<HTMLElement>(selector),
    frame(dt: number) { screen?.frame?.(dt) },
  }
}
export type Screens = ReturnType<typeof createScreens>

/** A control. `more` goes on the element, `off` greys it out but lets the cursor rest on it, so it can be read. */
export const button = (name: string, inside: string, { cls = '', off = false, more = '' } = {}) =>
  `<button type="button" data-do="${name}" class="${cls}" ${off ? 'aria-disabled="true"' : ''} ${more}>${inside}</button>`
