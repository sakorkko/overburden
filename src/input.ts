import type { Action, Controls } from './controls.ts'
import { STORES } from './sim/content.ts'

/** A press nobody reads within this time is dropped, so a key hit underground never acts at the next dock. */
const PRESS_MS = 200

const ACTIONS: Record<string, Action> = {
  Space: 'sonar', KeyE: 'sonar',
  ...Object.fromEntries(STORES.flatMap(({ id }, i) => [[`Digit${i + 1}`, id], [`Numpad${i + 1}`, id]])),
}

/** The keyboard as `Controls`. `flush` forgets every key, for when a screen opens or closes. */
export function createInput(): Controls & { flush(): void } {
  const down = new Set<string>()
  const fresh = new Map<Action, number>()
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    down.add(e.code)
    const action = ACTIONS[e.code]
    if (action && !e.repeat) fresh.set(action, performance.now())
  })
  addEventListener('keyup', e => {
    // A Mac never reports a key let go while Command is down.
    if (e.key === 'Meta') down.clear()
    else down.delete(e.code)
  })
  addEventListener('blur', () => down.clear())
  return {
    get left() { return down.has('ArrowLeft') || down.has('KeyA') },
    get right() { return down.has('ArrowRight') || down.has('KeyD') },
    get up() { return down.has('ArrowUp') || down.has('KeyW') },
    get down() { return down.has('ArrowDown') || down.has('KeyS') },
    pressed: action => {
      const at = fresh.get(action)
      fresh.delete(action)
      return at !== undefined && performance.now() - at < PRESS_MS
    },
    flush: () => {
      down.clear()
      fresh.clear()
    },
  }
}
