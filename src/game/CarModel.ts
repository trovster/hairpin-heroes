import { Color, Group, Mesh, MeshPhongMaterial } from 'three'
import { Mesher, ring } from '../track/Mesher'
import type { Point } from '../track/Mesher'
import type { Car } from './Car'

export const COLOURS: [name: string, hex: string][] = [
  ['Racing Red', '#fc281f'], ['Tangerine', '#ff8210'], ['Turbo Yellow', '#ffda15'], ['Lime Green', '#83e728'],
  ['Aqua', '#00d3dc'], ['Cobalt Blue', '#286aff'], ['Violet', '#9a63ff'], ['Hot Pink', '#ff4d94'],
]
const WHEEL = 0.48 // radius (m)
const CREAM = '#fff0cf', DARK = '#2b2d36'
const painted = new MeshPhongMaterial({ vertexColors: true, specular: '#3a3a3a', shininess: 38 })
const mist = new MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false })
const shades = (hex: string) => [1, 0.86, 0.72].map(k => '#' + new Color(hex).multiplyScalar(k).getHexString())

/** A faceted helmet with a cream stripe and a dark visor, in the car's colour. */
function helmet(hex: string) {
  const m = new Mesher(), sides = 14, [, shade, deep] = shades(hex)
  const rings = [[-0.3, 0.3], [-0.16, 0.41], [0.04, 0.45], [0.22, 0.4], [0.36, 0.26], [0.42, 0.1]].map(([y, r]) => ring(0, y, 0, r, sides, -Math.PI / sides).map(([a, b, c]): Point => [a * 0.92, b, c]))
  rings.slice(1).forEach((upper, row) => m.band(rings[row], upper, i => {
    const across = Math.cos(i / sides * 2 * Math.PI), front = Math.sin(i / sides * 2 * Math.PI) > 0.3 // the faces round -z, the way the car points
    if (front && (row === 1 || row === 2)) return i % 2 ? '#0d1630' : '#16234a'
    return Math.abs(across) < 0.3 && (row > 1 || !front) ? CREAM : row ? (i % 2 ? hex : shade) : deep
  }))
  m.cap(rings[5], CREAM)
  return m.geometry()
}

/** The race car from the key art: wide wings with end plates, a striped wedge of a nose, side pods. Points along -z. */
function bodywork(hex: string) {
  const m = new Mesher(), [paint, side, low] = shades(hex), trio: [string, string, string] = [paint, side, side]
  // Cross-sections from nose to tail: z, half-widths at the bottom and top, bottom and top.
  type Section = [z: number, b: number, t: number, y0: number, y1: number]
  const loft = (sections: Section[], stripe: number) => {
    sections.slice(1).forEach((back, i) => {
      const front = sections[i], at = ([z, b, t, y0, y1]: Section, x: number, up: boolean): Point => [x * (up ? t : b), up ? y1 : y0, z]
      m.quad(at(back, -1, false), at(front, -1, false), at(front, -1, true), at(back, -1, true), side); m.quad(at(front, 1, false), at(back, 1, false), at(back, 1, true), at(front, 1, true), side)
      const top = (from: number, to: number, colour: string) => { const x = (s: Section, k: number): Point => [Math.abs(k) === 1 ? k * s[2] : k, s[4], s[0]]; m.quad(x(back, from), x(back, to), x(front, to), x(front, from), colour) }
      if (stripe) { top(-1, -stripe, paint); top(-stripe, stripe, CREAM); top(stripe, 1, paint) } else top(-1, 1, paint)
    })
    const end = ([z, b, t, y0, y1]: Section, colour: string, flip: boolean) => { const p: Point[] = [[-b, y0, z], [b, y0, z], [t, y1, z], [-t, y1, z]]; m.cap(flip ? p.reverse() : p, colour) }
    end(sections[0], low, true); end(sections[sections.length - 1], low, false)
  }
  loft([[-2.06, 0.27, 0.23, 0.15, 0.36], [-1.95, 0.29, 0.25, 0.13, 0.4], [-0.5, 0.44, 0.4, 0.13, 0.74], [-0.3, 0.46, 0.42, 0.13, 0.74]], 0.13)
  loft([[-0.3, 0.46, 0.42, 0.13, 0.7], [0.75, 0.46, 0.42, 0.13, 0.7]], 0)
  loft([[0.62, 0.36, 0.26, 0.4, 1.2], [0.95, 0.4, 0.24, 0.2, 1.1], [1.75, 0.26, 0.16, 0.24, 0.62], [1.95, 0.2, 0.14, 0.3, 0.56]], 0.1)
  m.cap(ring(0, 0.71, 0.22, 0.4, 12), DARK)
  for (const x of [-1, 1]) {
    // Side pods with dark intakes, mirrors, suspension.
    m.band([[x * 0.68 - 0.24, 0.13, 0.72], [x * 0.68 + 0.24, 0.13, 0.72], [x * 0.68 + 0.24, 0.13, -0.42], [x * 0.68 - 0.24, 0.13, -0.42]], [[x * 0.62 - 0.2, 0.6, 0.62], [x * 0.62 + 0.2, 0.6, 0.62], [x * 0.62 + 0.2, 0.62, -0.34], [x * 0.62 - 0.2, 0.62, -0.34]], i => (i === 2 ? DARK : side))
    m.cap([[x * 0.62 - 0.2, 0.6, 0.62], [x * 0.62 + 0.2, 0.6, 0.62], [x * 0.62 + 0.2, 0.62, -0.34], [x * 0.62 - 0.2, 0.62, -0.34]], paint)
    m.box(x * 0.6, 0.8, -0.42, 0.26, 0.15, 0.16, trio); m.box(x * 0.46, 0.7, -0.42, 0.05, 0.12, 0.07, DARK)
    for (const [z, y] of [[-1.3, 0.42], [-1.02, 0.5], [1.05, 0.46], [1.32, 0.46]]) m.box(x * 0.46, y, z, 0.42, 0.07, 0.09, DARK)
    // Front wing plates, and the rear wing's.
    m.box(x * 0.62, 0.12, -1.86, 0.74, 0.09, 0.42, trio); m.box(x * 0.62, 0.2, -1.72, 0.74, 0.08, 0.2, trio)
    m.box(x * 1, 0.1, -1.84, 0.09, 0.34, 0.6, trio); m.box(x * 0.86, 0.86, 1.86, 0.09, 0.5, 0.56, trio)
    m.box(x * 0.2, 0.5, 1.78, 0.07, 0.62, 0.2, DARK)
  }
  m.box(0, 1.1, 1.8, 1.66, 0.08, 0.34, trio); m.box(0, 1.2, 2, 1.66, 0.09, 0.16, trio)
  m.box(0, 0.1, 0.4, 0.8, 0.05, 2.5, DARK)
  return m.geometry()
}

/** A fat faceted tyre with a grey rim, on an axle along x. */
const wheel = (() => {
  const m = new Mesher(), sides = 14, w = 0.25, at = (y: number, r: number) => ring(0, y, 0, r, sides)
  const tread = (i: number) => (i % 2 ? '#33343d' : '#3b3c46'), bands: [number, number][] = [[-w, 0.41], [-w + 0.08, WHEEL], [w - 0.08, WHEEL], [w, 0.41]]
  bands.slice(1).forEach(([y, r], i) => m.band(at(...bands[i]), at(y, r), tread))
  for (const end of [1, -1]) {
    const face = (outer: Point[], inner: Point[], hex: (i: number) => string) => (end > 0 ? m.band(outer, inner, hex) : m.band(inner, outer, hex))
    face(at(end * w, 0.41), at(end * w, 0.29), () => '#26272f'); face(at(end * w, 0.29), at(end * (w - 0.09), 0.25), () => '#8b90a0')
    const disc = at(end * (w - 0.09), 0.25), hub = at(end * w, 0.08)
    face(disc, at(end * (w - 0.09), 0.1), i => (i % 3 ? '#3a3d49' : '#7d8293')); face(at(end * (w - 0.09), 0.1), hub, () => '#a9aebb'); m.cap(end > 0 ? hub : hub.reverse(), '#c3c8d3')
  }
  return m.geometry().rotateZ(Math.PI / 2)
})()

/** One race car with its driver. */
export class CarModel {
  readonly root = new Group()
  readonly body = new Group()
  readonly helmet = new Mesh(undefined, painted)
  private shell = new Mesh(undefined, painted)
  private wheels: { pivot: Group; spin: Mesh; front: boolean }[] = []
  private roll = 0
  private pitch = 0
  private last = { x: 0, y: 0, z: 0, heading: 0 }

  constructor(hex: string) {
    this.colour(hex)
    this.helmet.position.set(0, 1.06, 0.22); this.body.add(this.shell, this.helmet); this.root.add(this.body)
    for (const [x, z] of [[-0.8, -1.13], [0.8, -1.13], [-0.8, 1.16], [0.8, 1.16]]) {
      const pivot = new Group(), spin = new Mesh(wheel, painted)
      pivot.position.set(x, WHEEL, z); pivot.add(spin); this.root.add(pivot)
      this.wheels.push({ pivot, spin, front: z < 0 })
    }
    this.root.traverse(node => { node.castShadow = true; node.receiveShadow = node === this.shell })
  }
  colour(hex: string) {
    this.shell.geometry.dispose(); this.shell.geometry = bodywork(hex)
    this.helmet.geometry.dispose(); this.helmet.geometry = helmet(hex)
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
    for (const { pivot, spin, front } of this.wheels) {
      spin.rotation.x -= (car.v / WHEEL) * dt
      if (front) pivot.rotation.y = -car.steer * 0.42
    }
  }
  dispose() { this.root.removeFromParent(); this.shell.geometry.dispose(); this.helmet.geometry.dispose() }
}
