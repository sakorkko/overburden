import { Color, HalfFloatType, NodeMaterial, QuadMesh, RenderTarget, type Camera, type Node, type Object3D, type Scene, type Texture, type WebGPURenderer } from 'three/webgpu'
import { clamp, dot, float, fract, luminance, max, mix, renderOutput, sin, smoothstep, screenCoordinate, screenUV, texture, textureSize, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { clock } from './light.ts'
import { compileAll } from './renderer.ts'

/** Shadows and highlights lean towards these; the view slides them with depth. */
export const shadowTint = uniform(new Color())
export const lightTint = uniform(new Color())

/** How finely the scene is drawn, from full to the least a slow card is asked for. The last picture is always drawn at the size of the screen. */
const QUALITY = [{ scale: 1, bloom: true }, { scale: 0.75, bloom: true }, { scale: 0.6, bloom: false }, { scale: 0.45, bloom: false }] as const

const buffer = () => new RenderTarget(16, 16, { type: HalfFloatType, depthBuffer: false })
/** Soft samples on a circle around a point, `r` texels out. Four do for making a picture smaller; making it larger takes eight, or lamps get square halos. */
const around = (map: Texture, r: number, taps = 4) => {
  const size = vec2(1).div(vec2(textureSize(texture(map), 0)))
  const ring = Array.from({ length: taps }, (_, i) => {
    const a = ((i + 0.5) / taps) * Math.PI * 2
    return texture(map, screenUV.add(size.mul(vec2(Math.cos(a), Math.sin(a)).mul(r)))).rgb
  })
  return ring.reduce((sum, tap) => sum.add(tap)).div(taps)
}

/** Renders the scene in open-ended light, lets the bright parts bleed, then develops it like a photograph. */
export function createGrade(renderer: WebGPURenderer) {
  const target = buffer()
  // The bright parts, each buffer smaller and so wider than the one before: a quarter of the screen, a tenth, a thirtieth.
  const pass = (from: RenderTarget, share: number, develop: (light: Node<'vec3'>) => Node<'vec3'>) => {
    const to = buffer()
    const material = new NodeMaterial()
    material.fragmentNode = vec4(develop(around(from.texture, 1.4)), 1)
    return { to, share, quad: new QuadMesh(material) }
  }
  const near = pass(target, 1 / 4, light => light.min(12).mul(smoothstep(0.72, 1.32, luminance(light))))
  const mid = pass(near.to, 1 / 10, light => light)
  const wide = pass(mid.to, 1 / 30, light => light)
  const passes = [near, mid, wide]
  const bleeding = uniform(1)
  const halo = around(near.to.texture, 1).mul(0.12).add(around(mid.to.texture, 1.3, 8).mul(0.2)).add(around(wide.to.texture, 1.1, 8).add(around(wide.to.texture, 2.1, 8)).mul(0.17)).mul(bleeding)

  // Drawn small, the picture is sharpened a little as it is made larger.
  const drawn = texture(target.texture, screenUV).rgb
  const crisp = uniform(0)
  const raw = drawn.add(drawn.sub(around(target.texture, 1)).mul(crisp)).max(0).add(halo)
  const from = screenUV.sub(0.5).mul(vec2(1.05, 1))
  const vignette = smoothstep(0.95, 0.28, from.length())
  const exposed = raw.mul(mix(0.5, 1.12, vignette))
  // Filmic shoulder per channel, so bright lamp light goes to cream instead of clipping to orange.
  const white = 3.4
  const curved = exposed.mul(exposed.div(white * white).add(1)).div(exposed.add(1)).mul(1.42)
  const light = luminance(curved)
  const toned = curved.add(shadowTint.mul(smoothstep(0.32, 0, light)).mul(0.2)).mul(mix(vec3(1), lightTint, smoothstep(0.15, 0.8, light)))
  const vivid = max(mix(vec3(luminance(toned)), toned, 1.1), 0)
  const speck = fract(sin(dot(screenCoordinate.xy.floor().add(fract(clock.mul(7.3)).mul(61)), vec2(12.9898, 78.233))).mul(43758.5)).sub(0.5)
  const grain = speck.mul(0.028).mul(float(1).sub(clamp(light, 0, 1).mul(0.6)))
  const last = new NodeMaterial()
  last.fragmentNode = renderOutput(vec4(vivid.add(grain.mul(vivid.add(0.06)).mul(3)), 1))
  const picture = new QuadMesh(last)

  let level = 0
  let [width, height] = [16, 16]
  const fit = () => {
    const { scale, bloom } = QUALITY[level]!
    const ratio = renderer.getPixelRatio() * scale
    target.setSize(Math.round(width * ratio), Math.round(height * ratio))
    for (const { to, share } of passes) to.setSize(Math.ceil(width * ratio * share), Math.ceil(height * ratio * share))
    bleeding.value = bloom ? 1 : 0
    crisp.value = scale < 1 ? 0.4 : 0
  }
  return {
    resize(w: number, h: number) {
      [width, height] = [w, h]
      fit()
    },
    /** Height of the drawn scene in pixels. */
    rows: () => target.height,
    /** Asks for less work per frame, or a step more. Returns false when there is no such step. */
    ease(by: 1 | -1) {
      if (!QUALITY[level + by]) return false
      level += by
      fit()
      return true
    },
    /** Gets `what`, something in the scene or all of it, ready to be drawn, in small slices between frames. */
    async prepare(what: Object3D, camera: Camera, scene: Scene) {
      renderer.setRenderTarget(target)
      const done = compileAll(renderer, what, camera, scene)
      renderer.setRenderTarget(null)
      await done
    },
    render(scene: Scene, camera: Camera) {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      if (QUALITY[level]!.bloom) {
        for (const { to, quad } of passes) {
          renderer.setRenderTarget(to)
          quad.render(renderer)
        }
      }
      renderer.setRenderTarget(null)
      picture.render(renderer)
    },
  }
}
