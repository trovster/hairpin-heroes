import { Group, Mesh, MeshPhongMaterial, Vector3 } from 'three'
import type { BufferGeometry, Object3D } from 'three'
import { bake, load } from '../track/Models'
import { THEMES } from '../track/Tracks'
import type { Theme } from '../track/Tracks'
import { CAR } from './Car'
import type { Car } from './Car'

export const COLOURS: [name: string, hex: string][] = [
  ['Racing Red', '#fc281f'], ['Tangerine', '#ff8210'], ['Turbo Yellow', '#ffda15'], ['Lime Green', '#83e728'],
  ['Aqua', '#00d3dc'], ['Cobalt Blue', '#286aff'], ['Violet', '#9a63ff'], ['Hot Pink', '#ff4d94'],
]
/** Each stage has its own car. They all drive the same. */
export const CARS: Record<Theme, string> = { street: 'Road racer', rally: 'Off road', circuit: 'F1' }
const painted = new MeshPhongMaterial({ vertexColors: true, specular: '#4a4a4a', shininess: 42 })
const mist = new MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false })

/** The cars (scripts/blender/car.py). They point along -z, and each wheel's origin is its hub. */
interface Design { model: Object3D; seat: Vector3; wheels: { hub: Vector3; shape: BufferGeometry }[]; shells: Map<string, { body: BufferGeometry; helmet: BufferGeometry }> }
const designs = new Map<Theme, Design>()
const part = (model: Object3D, name: string, paint = {}) => { const node = model.getObjectByName(name)!.clone(); node.position.set(0, 0, 0); return bake(node, paint) }
export const loadCars = () => Promise.all(THEMES.map(async theme => {
  const model = await load(`brand/car-${theme}`), at = (name: string) => model.getObjectByName(name)!.position
  designs.set(theme, { model, seat: at('helmet'), shells: new Map(), wheels: ['wheelFL', 'wheelFR', 'wheelBL', 'wheelBR'].map(name => ({ hub: at(name), shape: part(model, name) })) })
}))
/** The bodywork and helmet in one colour, kept for the next car that wants it. */
function shell({ model, shells }: Design, hex: string) {
  let made = shells.get(hex)
  if (!made) shells.set(hex, made = { body: part(model, 'body', { paint: hex }), helmet: part(model, 'helmet', { paint: hex }) })
  return made
}

/** One race car with its driver. */
export class CarModel {
  readonly root = new Group()
  readonly body = new Group()
  readonly helmet: Mesh
  private wheels: { pivot: Group; spin: Mesh; radius: number; front: boolean }[] = []
  private roll = 0
  private pitch = 0
  private last = { x: 0, y: 0, z: 0, heading: 0 }

  constructor(hex: string, theme: Theme) {
    const design = designs.get(theme)!, made = shell(design, hex), bodywork = new Mesh(made.body, painted)
    this.helmet = new Mesh(made.helmet, painted); this.root.scale.setScalar(CAR.size)
    this.helmet.position.copy(design.seat); this.body.add(bodywork, this.helmet); this.root.add(this.body)
    for (const { hub, shape } of design.wheels) {
      const pivot = new Group(), spin = new Mesh(shape, painted)
      pivot.position.copy(hub); pivot.add(spin); this.root.add(pivot)
      this.wheels.push({ pivot, spin, radius: hub.y, front: hub.z < 0 })
    }
    this.root.traverse(node => { node.castShadow = true; node.receiveShadow = node === bodywork })
  }

  /** Turn this car into a ghost. */
  fade() { this.root.traverse(node => { if (node instanceof Mesh) { node.material = mist; node.castShadow = false } }) }

  /** Remember where the car was before a step, so drawing can blend between the two. */
  remember(car: Car) { const { x, y, z, heading } = car; this.last = { x, y, z, heading } }

  /** Draw the car part-way (alpha) between its last step and this one. */
  follow(car: Car, alpha: number, dt: number) {
    const { last, root, body } = this, mix = (a: number, b: number) => a + (b - a) * alpha
    const jump = Math.hypot(car.x - last.x, car.z - last.z) > 3
    if (jump) this.remember(car)
    const turn = Math.atan2(Math.sin(car.heading - last.heading), Math.cos(car.heading - last.heading))
    root.position.set(mix(last.x, car.x), mix(last.y, car.y), mix(last.z, car.z))
    // Tilt with the slope along the way the car faces.
    const ease = 1 - Math.exp(-10 * dt), slope = car.airborne ? 0.04 : Math.atan(car.slope * Math.cos(car.phi))
    this.pitch += (slope - this.pitch) * ease
    this.roll += (Math.max(-0.09, Math.min(0.09, car.steer * car.speed * 0.0036)) - this.roll) * ease
    root.rotation.set(this.pitch, -(last.heading + turn * alpha), 0, 'YXZ')
    body.rotation.set(car.braking && car.speed > 3 ? -0.025 : 0, 0, this.roll)
    for (const { pivot, spin, radius, front } of this.wheels) {
      spin.rotation.x -= (car.v / (radius * CAR.size)) * dt
      if (front) pivot.rotation.y = -car.steer * 0.42
    }
  }
  dispose() { this.root.removeFromParent() }
}
