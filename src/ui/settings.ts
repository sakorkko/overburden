import { changeSetting, settings } from '../settings.ts'
import type { Desk } from './desk.ts'
import { button } from './screens.ts'

const VOLUMES = [['music', 'Music'], ['effects', 'Effects'], ['voices', 'Voices']] as const
const SWITCHES = [
  ['shake', 'Screen shake'], ['large', 'Larger text'], ['calm', 'Reduced motion'],
] as const

/** Volumes and comforts. Every change counts at once. */
export function showSettings({ screens }: Desk, back: () => void) {
  const turn = (name: (typeof VOLUMES)[number][0], by: number) => {
    changeSetting(name, Math.min(1, Math.max(0, Math.round(settings[name] * 10 + by) / 10)))
    screens.refresh()
  }
  const flip = (name: (typeof SWITCHES)[number][0]) => {
    changeSetting(name, !settings[name])
    screens.refresh()
  }
  const fullscreen = () => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) }
  const tick = (name: string, label: string, on: boolean) =>
    button(name, `<b>${label}</b><span class="box${on ? ' ticked' : ''}"></span>`, { cls: 'row', more: `role="switch" aria-checked="${on}"` })
  document.addEventListener('fullscreenchange', screens.refresh)
  const leave = () => {
    document.removeEventListener('fullscreenchange', screens.refresh)
    back()
  }
  screens.show({
    kind: 'settings', label: 'Settings',
    html: () => `<div class="sheet slim"><header class="head"><h2>Settings</h2></header>
      ${VOLUMES.map(([name, label]) => {
        const level = Math.round(settings[name] * 10)
        const notches = Array.from({ length: 10 }, (_, i) => `<s class="${i < level ? 'on' : ''}"></s>`).join('')
        return button(name, `<b>${label}</b><span class="notches">${notches}</span>`, { cls: 'row', more: `role="slider" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${level}" aria-label="${label}" data-step="1"` })
      }).join('')}
      ${SWITCHES.map(([name, label]) => tick(name, label, settings[name])).join('')}
      ${document.fullscreenEnabled ? tick('full', 'Full screen', !!document.fullscreenElement) : ''}
      <footer>${button('back', 'Done', { cls: 'plain' })}</footer></div>`,
    on: {
      ...Object.fromEntries(VOLUMES.map(([name]) => [name, () => turn(name, settings[name] === 1 ? -10 : 1)])),
      ...Object.fromEntries(SWITCHES.map(([name]) => [name, () => flip(name)])),
      full: fullscreen, back: leave,
    },
    step: (name, by) => { for (const [volume] of VOLUMES) if (volume === name) turn(volume, by) },
    leave,
  })
}
