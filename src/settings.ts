import { shelf } from './shelf.ts'

const KEY = 'overburden.settings.v1'

const DEFAULTS = {
  /** Volumes, 0 to 1. */
  music: 0.7,
  effects: 0.8,
  voices: 0.8,
  /** Whether the camera may shake. */
  shake: true,
  /** Larger letters everywhere. */
  large: false,
  /** Reduced motion: nothing flashes, slides or trembles. */
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
}
export type Settings = typeof DEFAULTS

function load(): Settings {
  const kept = { ...DEFAULTS }
  try {
    const stored: unknown = JSON.parse(shelf.read(KEY) ?? '{}')
    if (typeof stored !== 'object' || stored === null) return kept
    const from = new Map(Object.entries(stored))
    for (const key of ['music', 'effects', 'voices'] as const) {
      const level: unknown = from.get(key)
      if (typeof level === 'number' && level >= 0 && level <= 1) kept[key] = level
    }
    for (const key of ['shake', 'large', 'calm'] as const) {
      const on: unknown = from.get(key)
      if (typeof on === 'boolean') kept[key] = on
    }
  } catch {
    // Damaged settings are worth less than a question about them.
  }
  return kept
}

const now = load()
const listeners: ((settings: Readonly<Settings>) => void)[] = []

/** What the player has chosen. Read it whenever it matters, or listen with `onSettings`. */
export const settings: Readonly<Settings> = now

/** Calls back now and after every change. */
export function onSettings(listener: (settings: Readonly<Settings>) => void) {
  listeners.push(listener)
  listener(settings)
}

export function changeSetting<Key extends keyof Settings>(key: Key, value: Settings[Key]) {
  now[key] = value
  shelf.keep(KEY, now)
  for (const listener of listeners) listener(settings)
}
