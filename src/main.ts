import { startApp } from './app.ts'
import { createSound } from './audio/sound.ts'
import { createInput } from './input.ts'
import { createRenderer } from './view/renderer.ts'

const mount = document.querySelector<HTMLElement>('#ui')!
// The signs and the chart are written on canvases, which do not fetch a face by themselves.
const faces = Promise.allSettled(['italic 700 16px Besley', '700 16px Besley', '16px "Courier Prime"', '700 16px "Courier Prime"'].map(face => document.fonts.load(face)))
const goDark = () => {
  mount.innerHTML = '<p class="dark">No light down here. Overburden needs WebGPU or WebGL 2, and this browser gave it neither. Switching on hardware acceleration in the browser’s settings usually helps.</p>'
}
// ?webgl forces WebGL 2, ?seed=123 fixes the plot of a fresh lease, ?dev skips the title and puts the game on `window`.
const { renderer, backend } = await createRenderer(document.querySelector<HTMLElement>('#stage')!).catch((error: unknown) => {
  goDark()
  throw error
})
// Everything drawn lives on the graphics card, so once the card lets go only a fresh start brings it back. The lease is saved on
// the way out. A card that lets go right after the start would do so again.
renderer.onDeviceLost = () => performance.now() < 20_000 ? goDark() : location.reload()
// Before the screens, which keep the keys they use to themselves.
if (matchMedia('(hover: none) and (pointer: coarse)').matches) {
  mount.insertAdjacentHTML('beforeend', '<p class="touch">The Bell is worked with keys. You need a keyboard to play.</p>')
  addEventListener('keydown', () => mount.querySelector('.touch')?.remove(), { once: true, capture: true })
}
await faces
startApp({ renderer, backend, mount, input: createInput(), sound: createSound(), query: new URLSearchParams(location.search) })
