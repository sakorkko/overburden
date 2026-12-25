import { Group } from 'three/webgpu'
import { INK, ball, disc, figure, line, mixInk, sculpt, slide } from '../paint.ts'
import type { Kit } from '../kit.ts'

/** Ringed like a cut stone, with a tall pupil. */
const iris = (light: string, dark: string) => sculpt(0.7, 0.7, 130, g => {
  disc(g, INK, 0.35, 0.35, 0.33)
  disc(g, ball(g, 0.35, 0.35, 0.3, light, dark), 0.35, 0.35, 0.29)
  for (let a = 0; a < 6.28; a += 0.42) line(g, mixInk(dark, INK, 0.35), 0.014, [0.35 + Math.cos(a) * 0.14, 0.35 + Math.sin(a) * 0.14], [0.35 + Math.cos(a) * 0.27, 0.35 + Math.sin(a) * 0.27])
  disc(g, INK, 0.35, 0.35, 0.075, 0.2)
  disc(g, '#ffffff', 0.26, 0.23, 0.045)
}, g => disc(g, '#ffffff', 0.35, 0.35, 0.29))
const pale = iris('#ffffff', '#a8c8c8')
const amber = iris('#fff0b0', '#ff9a1a')
const white = sculpt(1, 1, 110, g => { disc(g, INK, 0.5, 0.5, 0.49); disc(g, ball(g, 0.5, 0.5, 0.44, '#fff8ea', '#a08a86'), 0.5, 0.5, 0.42) })
const lids = new Map<string, ReturnType<typeof sculpt>>()
/** Half a hood, hanging from its top edge. 1 x 1.04 */
const hood = (skin: string) => {
  const art = lids.get(skin) ?? sculpt(1.1, 1.1, 90, g => {
    disc(g, INK, 0.55, 0.55, 0.54)
    disc(g, slide(g, 0, 0.1, 0, 1, mixInk(skin, '#ffffff', 0.25), skin, mixInk(skin, INK, 0.45)), 0.55, 0.55, 0.5)
    disc(g, mixInk(skin, INK, 0.45), 0.55, 0.62, 0.5, 0.4)
    disc(g, slide(g, 0, 0.1, 0, 0.95, mixInk(skin, '#ffffff', 0.35), skin, mixInk(skin, INK, 0.25)), 0.55, 0.5, 0.49, 0.41)
    g.strokeStyle = INK
    g.lineWidth = 0.1
    g.beginPath()
    g.ellipse(0.55, 0.45, 0.42, 0.33, 0, 0.1, 3.04)
    g.stroke()
  })
  lids.set(skin, art)
  return art
}

/**
 * The one eye every keeper has: it follows something, and turns amber before an attack. `size` is its width in tiles.
 * With `skin` it has a lid of that colour as well.
 */
export function createEye({ group, glow }: Kit, size: number, layer: number, skin?: string) {
  const eye = new Group()
  const pupil = figure(pale, 0.7, 0.7, 0, 0, layer + 0.02, { gloss: 1.4 })
  const lid = skin && figure(hood(skin), 1.1, 1.1, 0, 0, layer + 0.04)
  eye.add(figure(white, 1, 1, 0, 0, layer, { gloss: 1.4 }).mesh, pupil.mesh)
  if (lid) eye.add(lid.mesh)
  eye.scale.setScalar(size)
  group.add(eye)
  let warned: boolean | undefined
  /**
   * Looks from (x, y) towards a point, all in tile space. `power` 0 is asleep. `shut` closes the lid, 0 to 1; `turn` tilts it;
   * `seen` false hides the whole eye.
   */
  return (x: number, y: number, lookX: number, lookY: number, warning: boolean, power = 1, { shut = 0, turn = 0, seen = true } = {}) => {
    eye.visible = seen
    if (!seen) return
    if (warning !== warned) pupil.swap(warning ? amber : pale)
    warned = warning
    const away = Math.max(1, Math.hypot(lookX - x, lookY - y))
    eye.position.set(x, -y, 0)
    pupil.mesh.position.set(((lookX - x) / away) * 0.14, ((y - lookY) / away) * 0.14, 0)
    pupil.glow.value = (warning ? 3 : 0.9) * power
    if (lid) {
      lid.mesh.visible = shut > 0.02
      // No wider than the eye is where the lid ends.
      lid.mesh.scale.set(shut < 0.5 ? Math.sqrt(1 - (1 - 2 * shut) ** 2) : 1, shut, 1)
      lid.mesh.position.set(Math.sin(turn) * 0.52 * (1 - shut), Math.cos(turn) * 0.52 * (1 - shut), 0)
      lid.mesh.rotation.z = -turn
    }
    const bare = power * (1 - shut)
    if (bare > 0) glow(x, y, size * 3 + (warning ? 0.8 : 0), warning ? '#ffa62b' : '#d8f0f0', (warning ? 1 : 0.25) * bare)
  }
}
