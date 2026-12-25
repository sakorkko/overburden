import { WebGPURenderer, type Camera, type Object3D, type Scene } from 'three/webgpu'

/** WebGPU where the browser grants an adapter, WebGL 2 otherwise; `backend` says which one it got. */
export async function createRenderer(mount: HTMLElement) {
  const forceWebGL = new URLSearchParams(location.search).has('webgl')
  // Only one flat picture ever goes to the screen itself, so there is nothing there to smooth.
  const renderer = new WebGPURenderer({ antialias: false, forceWebGL })
  await renderer.init()
  // Zooming the page or moving the window to another screen changes the ratio. This runs before anything else that hears a resize.
  onResize(() => renderer.setPixelRatio(Math.min(devicePixelRatio, 2)))
  mount.append(renderer.domElement)
  const backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
  return { renderer, backend }
}

/**
 * Compiles `what`, something in the scene or all of it, for the render target set right now, also where it is hidden or out of sight. Works in slices
 * of a few milliseconds and lets frames through in between; what has been compiled before costs next to nothing.
 */
export function compileAll(renderer: WebGPURenderer, what: Object3D, camera: Camera, scene: Scene) {
  const were: [Object3D, boolean, boolean][] = []
  what.traverse(o => {
    were.push([o, o.visible, o.frustumCulled])
    o.visible = true
    o.frustumCulled = false
  })
  // The list of what to compile is made before this returns, so everything can be hidden again at once.
  const done = renderer.compileAsync(what, camera, scene)
  for (const [o, visible, culled] of were) Object.assign(o, { visible, frustumCulled: culled })
  return done
}

/** Calls back now and on every window resize, until the returned function is called. A window squeezed to nothing has no shape to fit to. */
export function onResize(fit: (width: number, height: number) => void) {
  const run = () => { if (innerWidth && innerHeight) fit(innerWidth, innerHeight) }
  addEventListener('resize', run)
  run()
  return () => removeEventListener('resize', run)
}
