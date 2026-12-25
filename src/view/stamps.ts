import { BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Node } from 'three/webgpu'
import { attribute, cos, float, floor, luminance, normalize, positionGeometry, pow, sin, texture, varying, vec2, vec3 } from 'three/tsl'
import { ambient, lit } from './light.ts'
import { inAir, type Relief } from './paint.ts'

interface Sheet {
  /** How the art is divided: equal cells, counted from the top left, row by row. */
  columns: number
  rows?: number
  /** Most stamps in one frame; more are left out. */
  max: number
  layer: number
  /** Lamp light arriving on it, if it does not stand in the open air. */
  lamp?: Node<'float'>
}

export interface Pose {
  cell?: number
  /** Radians, clockwise: `Math.atan2(vy, vx)` points a cell drawn facing right the way it flies. */
  turn?: number
  /** Scales the cell's own light, whitens it, and makes it see-through. */
  glow?: number
  flash?: number
  fade?: number
}

/**
 * Many small lit pictures from one sheet, in one draw call: rivets, drops, rings of a worm, limbs of a crab.
 * `put` them anew every frame, back to front; they are forgotten after it.
 */
export function createStamps(art: Relief, { columns, rows = 1, max, layer, lamp = inAir() }: Sheet) {
  const buffer = (size: number) => new InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(DynamicDrawUsage)
  const [place, pose, tone] = [buffer(4), buffer(2), buffer(3)]
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('place', place)
  geometry.setAttribute('pose', pose)
  geometry.setAttribute('tone', tone)

  const p = attribute<'vec4'>('place', 'vec4')
  const { x: turn, y: cell } = attribute<'vec2'>('pose', 'vec2')
  const { x: glow, y: flash, z: fade } = varying(attribute<'vec3'>('tone', 'vec3'))
  const q = positionGeometry.xy
  const [c, s] = [cos(turn), sin(turn).negate()]
  const wide = q.mul(p.zw)
  // In one pass: with two, mirrored stamps would all go behind the others.
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, forceSinglePass: true })
  material.positionNode = vec3(p.x.add(wide.x.mul(c).sub(wide.y.mul(s))), p.y.negate().add(wide.x.mul(s).add(wide.y.mul(c))), 0)
  const row = floor(cell.add(0.5).div(columns))
  const spot = varying(vec2(q.x.add(0.5).add(cell.sub(row.mul(columns))).div(columns), float(rows).sub(row).sub(0.5).add(q.y).div(rows)))
  const skin = texture(art.map, spot)
  const relief = texture(art.relief, spot)
  // Turned and mirrored stamps are still lit from where the light is.
  const bump = relief.rg.sub(0.5).mul(2).mul(varying(vec2(p.z.sign(), p.w.sign())))
  const [vc, vs] = [varying(c), varying(s)]
  const normal = normalize(vec3(bump.x.mul(vc).add(bump.y.mul(vs)), bump.y.mul(vc).sub(bump.x.mul(vs)), 0.6))
  const own = skin.rgb.mul(relief.a).mul(glow).add(ambient.mul(pow(normal.z.oneMinus(), 2)).mul(2)).add(skin.rgb.mul(ambient).mul(0.5)).add(vec3(1, 0.75, 0.6).mul(flash).mul(luminance(skin.rgb).mul(1.6).add(0.05)))
  material.colorNode = lit({ color: skin.rgb, normal, gloss: relief.b.mul(1.1), lamp, glow: own })
  material.opacityNode = skin.a.mul(fade)
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = layer

  let used = 0
  return {
    mesh,
    /** Centred on (x, y) in tile space, `w` by `h` tiles; a negative one mirrors it. */
    put(x: number, y: number, w: number, h: number, { cell = 0, turn = 0, glow = 1, flash = 0, fade = 1 }: Pose = {}) {
      if (used === max) return
      place.setXYZW(used, x, y, w, h)
      pose.setXY(used, turn, cell)
      tone.setXYZ(used++, glow, flash, fade)
    },
    /** Hands this frame's stamps to the renderer. The view calls it once everything has been drawn. */
    flush() {
      mesh.visible = used > 0
      geometry.instanceCount = used
      if (used) place.needsUpdate = pose.needsUpdate = tone.needsUpdate = true
      used = 0
    },
  }
}
export type Stamps = ReturnType<typeof createStamps>
