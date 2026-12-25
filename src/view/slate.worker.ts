import { SLATE_PX, carve, hollow } from './slate.ts'

/** Carves slates off the main thread, one per message, so the game is on screen while the deep rock is still being made. */
addEventListener('message', ({ data: { index, color, size } }: MessageEvent<{ index: number; color: string; size: number }>) => {
  const { paint, relief } = carve(index, color, size)
  // The caves behind the caves take as long as a coarse slate again, and nobody is that deep in the first second.
  const cave = size === SLATE_PX ? hollow(index) : new Uint8Array()
  postMessage({ size, paint, relief, cave }, { transfer: [paint.buffer, relief.buffer, cave.buffer] })
})
