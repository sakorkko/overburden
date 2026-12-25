import { CanvasTexture, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, PlaneGeometry, RGBAFormat, SRGBColorSpace, Color, type Node, type Texture } from 'three/webgpu'
import { clamp, float, luminance, mix, modelWorldMatrix, normalize, pow, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { ambient, beam, here, lightAt, lit } from './light.ts'
import type { Painting } from './relief.worker.ts'

export const INK = '#120c14'
export const BONE = '#efe5d0'
export const LAMP = '#ffb347'
export const TEAL = '#1f5c63'
export const BRASS = '#c8923a'

export type Pen = CanvasRenderingContext2D
export type Spot = readonly [number, number]

/** Mixes two #rrggbb colours. */
export function mixInk(a: string, b: string, t: number) {
  const [p, q] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)]
  const channel = (shift: number) => Math.round(((p >> shift) & 255) * (1 - t) + ((q >> shift) & 255) * t)
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`
}

function sheet(w: number, h: number, px: number, draw: (g: Pen) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w * px)
  canvas.height = Math.ceil(h * px)
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  g.scale(px, px)
  g.lineCap = g.lineJoin = 'round'
  draw(g)
  return { canvas, g }
}

/** A texture drawn in tile units: (0,0) is the top left and `px` is pixels per tile. */
export function paint(w: number, h: number, px: number, draw: (g: Pen) => void) {
  const map = new CanvasTexture(sheet(w, h, px, draw).canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

export interface Relief { map: CanvasTexture<HTMLCanvasElement>; relief: Texture }

const sculptor = new Worker(new URL('./relief.worker.ts', import.meta.url), { type: 'module' })
/** Reliefs the worker still has to deliver, in the order it was asked. */
const waiting: DataTexture[] = []
let settled = Promise.withResolvers<void>()
sculptor.onmessage = ({ data }: MessageEvent<Uint8Array<ArrayBuffer>>) => {
  const relief = waiting.shift()!
  relief.image.data = data
  relief.needsUpdate = true
  if (waiting.length) return
  settled.resolve()
  settled = Promise.withResolvers()
}
/** Resolves once every figure sculpted so far has its relief. */
export const sculpted = () => waiting.length ? settled.promise : Promise.resolve()

/**
 * Paints a figure and has its relief worked out from the painting: every patch of colour swells up, dark seams
 * sink in. `shine` paints, in white, the parts that give off light of their own. The relief follows a few frames later.
 */
export function sculpt(w: number, h: number, px: number, draw: (g: Pen) => void, shine?: (g: Pen) => void): Relief {
  const { canvas, g } = sheet(w, h, px, draw)
  const { width, height } = canvas
  const painting: Painting = { paint: g.getImageData(0, 0, width, height), shine: shine && sheet(w, h, px, shine).g.getImageData(0, 0, width, height), px }
  sculptor.postMessage(painting, [painting.paint, painting.shine].flatMap(image => image ? [image.data.buffer] : []))
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const relief = new DataTexture(null, width, height, RGBAFormat)
  relief.flipY = true
  relief.magFilter = LinearFilter
  relief.minFilter = LinearMipmapLinearFilter
  relief.generateMipmaps = true
  waiting.push(relief)
  return { map, relief }
}

/** Flat, unlit picture centred on (x, y) in tile space. `layer` alone decides what covers what. */
export function card(map: Texture, w: number, h: number, x: number, y: number, layer: number) {
  const mesh = new Mesh(new PlaneGeometry(w, h), new MeshBasicNodeMaterial({ map, transparent: true, depthTest: false, depthWrite: false }))
  mesh.position.set(x, -y, 0)
  mesh.renderOrder = layer
  return mesh
}

/** Lamp light on something standing in the open air. */
export const inAir = () => lightAt().a.mul(beam(here))

/**
 * A sculpted figure lit by the world, centred on (x, y) in tile space. `glow` scales its own light, `flash` whitens it.
 * `fill` is light it always has, for what must never be lost in the dark; `steady` is for the Bell, which any light may
 * brighten or shade but hardly tint. `frames` splits the art into equal columns, picked with `frame`. `mask` hides it where it is 0, `dim` darkens it.
 */
export function figure(art: Relief, w: number, h: number, x: number, y: number, layer: number, { gloss = 0.4, lamp = inAir(), frames = 1, fill = 0, steady = false, from, mask = float(1), dim = float(1) }: { gloss?: number; lamp?: Node<'float'>; frames?: number; fill?: number; steady?: boolean; from?: Node<'vec3'>; mask?: Node<'float'>; dim?: Node<'float'> } = {}) {
  const glow = uniform(1)
  const flash = uniform(0)
  const fade = uniform(1)
  const frame = uniform(0)
  const spot = vec2(uv().x.add(frame).div(frames), uv().y)
  const skin = texture(art.map, spot)
  const relief = texture(art.relief, spot)
  const bump = relief.rg.sub(0.5).mul(2)
  // The figure may be turned or mirrored, and its relief turns with it.
  const turned = modelWorldMatrix.mul(vec4(bump.x, bump.y.negate(), 0, 0)).xy
  const normal = normalize(vec3(turned.x, turned.y.negate(), 0.62))
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, forceSinglePass: true })
  // A thin rim of the air's own colour keeps every figure clear of the wall behind it.
  const rim = pow(normal.z.oneMinus(), 2.2).mul(1.6)
  const own = skin.rgb.mul(relief.a.mul(glow).add(fill)).add(ambient.mul(rim)).add(vec3(1, 0.75, 0.6).mul(flash).mul(luminance(skin.rgb).mul(1.6).add(0.05)))
  if (steady) {
    // Lit as grey, so what is left is how much light there is; only a trace of its colour goes on.
    const light = lit({ color: vec3(0.6), normal, gloss: relief.b.mul(gloss), lamp, ...(from && { from }) }).div(0.6)
    material.colorNode = skin.rgb.mul(clamp(mix(vec3(luminance(light)), light, 0.15), 0.55, 1.3)).add(own)
  } else material.colorNode = lit({ color: skin.rgb, normal, gloss: relief.b.mul(gloss), lamp, glow: own, ...(from && { from }) }).mul(dim)
  material.opacityNode = skin.a.mul(fade).mul(mask)
  const mesh = new Mesh(new PlaneGeometry(w, h), material)
  mesh.position.set(x, -y, 0)
  mesh.renderOrder = layer
  const swap = (next: Relief) => { skin.value = next.map; relief.value = next.relief }
  return {
    mesh, glow, flash, fade, frame,
    /** Swaps to art that is shared and lives on. */
    swap,
    /** Swaps the art for good, and frees the old. */
    wear(next: Relief) {
      skin.value.dispose()
      relief.value.dispose()
      swap(next)
    },
  }
}
export type Figure = ReturnType<typeof figure>

export const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`
export const tintOf = (color: string) => { const { r, g, b } = new Color(color); return vec3(r, g, b) }

/** A patch of colour with an ink line round it. */
export const outline = (g: Pen, fill: string | CanvasGradient, width: number, ...points: Spot[]) => {
  line(g, INK, width * 2, ...points, points[0]!)
  poly(g, fill, ...points)
}

export function poly(g: Pen, fill: string | CanvasGradient, ...points: Spot[]) {
  g.fillStyle = fill
  g.beginPath()
  for (const [x, y] of points) g.lineTo(x, y)
  g.closePath()
  g.fill()
}

export function disc(g: Pen, fill: string | CanvasGradient, x: number, y: number, r: number, ry = r) {
  g.fillStyle = fill
  g.beginPath()
  g.ellipse(x, y, r, ry, 0, 0, Math.PI * 2)
  g.fill()
}

export function box(g: Pen, fill: string | CanvasGradient, x: number, y: number, w: number, h: number, r = 0) {
  g.fillStyle = fill
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}

export function line(g: Pen, stroke: string | CanvasGradient, width: number, ...points: Spot[]) {
  g.strokeStyle = stroke
  g.lineWidth = width
  g.beginPath()
  for (const [x, y] of points) g.lineTo(x, y)
  g.stroke()
}

/** Soft round shading: `lit` at the upper left, sliding to `dark` at the rim. */
export function ball(g: Pen, x: number, y: number, r: number, lit: string, dark: string) {
  const fade = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
  fade.addColorStop(0, lit)
  fade.addColorStop(1, dark)
  return fade
}

export function slide(g: Pen, x0: number, y0: number, x1: number, y1: number, ...stops: string[]) {
  const fade = g.createLinearGradient(x0, y0, x1, y1)
  stops.forEach((c, i) => fade.addColorStop(i / (stops.length - 1), c))
  return fade
}

const LETTERS = 'Besley, serif'
const ruler = document.createElement('canvas').getContext('2d')!
/** One line of printed text, `size` tiles tall. Its texture is its own, so dispose of that too. */
export function label(text: string, color: string, size: number, x: number, y: number, layer: number) {
  ruler.font = `800 100px ${LETTERS}`
  const w = ruler.measureText(text).width / 100 + 0.4
  const map = paint(w, 1.2, 48, g => {
    g.font = `800 1px ${LETTERS}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.strokeStyle = INK
    g.lineWidth = 0.3
    g.strokeText(text, w / 2, 0.62)
    g.fillStyle = color
    g.fillText(text, w / 2, 0.62)
  })
  return card(map, w * size, 1.2 * size, x, y, layer)
}
