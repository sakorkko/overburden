import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3, type Node } from 'three/webgpu'
import { abs, atan, fract, max, mod, float, smoothstep, step, uniform, vec3 } from 'three/tsl'
import { here, pixel } from './light.ts'

const TAU = Math.PI * 2
/** A tick every ten degrees, a long one every thirty. */
const BEARINGS = 36

/** The sonar sweep as an instrument draws it: a hairline, bearing ticks, and range marks it leaves behind. `at` holds x, y and radius in tiles; the light it throws is in `light`. */
export function createSonar() {
  const ring = uniform(new Vector3())
  const strength = uniform(0)
  const to = here.sub(ring.xy)
  const far = to.length()
  const gap = ring.z.sub(far)
  const hair = (d: Node<'float'>, width: number) => smoothstep(pixel.mul(width + 0.8), pixel.mul(width - 0.8), d)
  const bearing = atan(to.y, to.x).div(TAU).add(1).mul(BEARINGS)
  const off = abs(fract(bearing.add(0.5)).sub(0.5)).mul(TAU / BEARINGS).mul(far)
  const long = step(mod(bearing.add(0.5).floor(), 3), 0.5)
  const ticks = hair(off, 1.2).mul(step(0, gap)).mul(step(gap, long.mul(0.3).add(0.16)))
  // Every fourth tile it has passed stays marked for a moment, as dashes.
  const range = hair(abs(fract(far.div(4).add(0.5)).sub(0.5)).mul(4), 0.9).mul(step(0.5, far)).mul(smoothstep(3.5, 0.3, gap)).mul(step(0.3, gap)).mul(step(0.5, fract(bearing.mul(2))))
  const material = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
  material.colorNode = vec3(0.62, 1.05, 0.95)
  material.opacityNode = max(hair(abs(gap), 1.5), max(ticks.mul(0.85), range.mul(float(0.35)))).mul(strength)
  const mesh = new Mesh(new PlaneGeometry(32, 32), material)
  mesh.renderOrder = 8
  return { mesh, at: ring.value, strength }
}
