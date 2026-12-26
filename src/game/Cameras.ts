import { Box3, MathUtils, PerspectiveCamera, Ray, Vector3 } from 'three'
import type { Path } from '../track/Path'
import { LEVEL } from '../track/Pieces'
import { CAR } from './Car'
import type { Car } from './Car'
import type { CarModel } from './CarModel'

export type View = 'follow' | 'overview' | 'inside'
export const VIEWS: View[] = ['follow', 'overview', 'inside']
const { lerp, smoothstep, clamp } = MathUtils

export class Cameras {
  readonly camera = new PerspectiveCamera(55, 1, 0.1, 700)
  view: View = 'follow'
  private direction = new Vector3()
  private jolt = 0
  private snap = true

  resize(width: number, height: number) { this.camera.aspect = width / height; this.camera.updateProjectionMatrix() }
  cycle() { this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]; this.snap = true }
  cut() { this.snap = true }
  shake(amount: number) { this.jolt = Math.max(this.jolt, Math.min(1, amount)) }

  /** Fit a box from a fixed direction, with room round the edges (0.06 = 6%). */
  fit(box: Box3, angle: number, height: number, room = 0.04, fov = 26) {
    const c = this.camera, centre = box.getCenter(new Vector3()), back = new Vector3(Math.sin(angle) * Math.cos(height), Math.sin(height), Math.cos(angle) * Math.cos(height))
    c.fov = fov; c.near = 20; c.updateProjectionMatrix()
    const corners = Array.from({ length: 8 }, (_, i) => new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z))
    // Close in on the distance, re-centring on what is seen each time.
    let distance = 300
    const aim = centre.clone()
    for (let i = 0; i < 9; i++) {
      c.position.copy(aim).addScaledVector(back, distance); c.lookAt(aim); c.updateMatrixWorld()
      const seen = corners.map(p => p.clone().project(c)), xs = seen.map(p => p.x), ys = seen.map(p => p.y)
      const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      const half = distance * Math.tan(c.fov * Math.PI / 360)
      aim.addScaledVector(new Vector3().setFromMatrixColumn(c.matrixWorld, 0), (left + right) / 2 * half * c.aspect)
      aim.addScaledVector(new Vector3().setFromMatrixColumn(c.matrixWorld, 1), (low + high) / 2 * half)
      distance *= Math.max(right - left, high - low) / 2 / (1 - room)
    }
    c.position.copy(aim).addScaledVector(back, distance); c.lookAt(aim); c.updateMatrixWorld()
    this.snap = true
  }

  update(dt: number, car: Car, model: CarModel, path: Path, board: Box3, blockers: Box3[]) {
    if (this.view === 'overview') { this.fit(board, 0, 0.96, 0.02); return }
    const c = this.camera; c.near = 0.15
    const { position, rotation } = model.root, forward = new Vector3(-Math.sin(rotation.y), 0, -Math.cos(rotation.y)), pace = car.speed / 30
    if (this.view === 'inside') {
      // The driver's eyes, which are higher up in some cars.
      const up = new Vector3(0, 1, 0).applyEuler(rotation), nose = new Vector3(0, 0, -1).applyEuler(rotation)
      c.position.copy(position).addScaledVector(up, (model.helmet.position.y + 0.24) * CAR.size).addScaledVector(nose, -0.3 * CAR.size)
      this.rattle(dt, 0.35)
      c.lookAt(c.position.clone().addScaledVector(nose, 10).addScaledVector(up, -1.5))
      c.fov = 72 + pace * 8; c.updateProjectionMatrix(); this.snap = true
      return
    }
    const ease = (rate: number) => (this.snap ? 1 : 1 - Math.exp(-rate * dt)), narrow = 1 - smoothstep(c.aspect, 0.5, 1.2)
    if (this.snap) this.direction.copy(forward)
    // Look partly towards where the road goes, so hairpins open up early.
    const ahead = path.ahead(car.lane, car.s, 5 + car.speed * 0.25, () => car.d >= 0), into = new Vector3(ahead.x - car.x, 0, ahead.z - car.z).normalize()
    const want = forward.clone().multiplyScalar(0.7).addScaledVector(into, 0.3).normalize()
    this.direction.lerp(want, ease(6.5)).normalize()
    const back = 7.1 + pace * 1.1 + narrow * 2, target = position.clone().addScaledVector(this.direction, -back)
    // Stay level over a bump or a hop, so that you see the car jump.
    const road = path.at(car.lane, car.s), base = road.feature === 'bump' ? road.piece.level * LEVEL : car.airborne ? road.y : position.y
    // Going downhill the road behind is higher than the car, so rise with it.
    target.y = base + 3.5 + pace * 0.3 + narrow + Math.max(0, path.ahead(car.lane, car.s, -back).y - base) * 0.5
    // Shorten the boom rather than pass through a building.
    const head = position.clone().setY(position.y + 1.4), ray = new Ray(head, target.clone().sub(head).normalize()), hit = new Vector3(), reach = head.distanceTo(target)
    let room = reach
    for (const box of blockers) if (ray.intersectBox(box, hit)) room = Math.min(room, head.distanceTo(hit) - 0.5)
    if (room < reach) target.copy(head).addScaledVector(ray.direction, Math.max(2.2, room))
    // Duck for a bridge, easing down before it and up after it. Only decks over the car's own road count, not one it has just driven off.
    let low = Infinity
    for (let i = -18; i <= 7; i++) {
      const along = i - car.s % 1, f = path.ahead(car.lane, car.s, along, () => car.d >= 0), gap = Math.abs(along + back - 2) - 4 // metres from the camera
      low = Math.min(low, path.ceiling(f.x, f.y + 0.3, f.z) - 0.45 + Math.max(0, gap) * 0.2)
    }
    if (target.y > low) target.y = Math.max(position.y + 1, low)
    if (this.snap) c.position.copy(target)
    else {
      c.position.addScaledVector(new Vector3(car.velocity[0], 0, car.velocity[1]), dt)
      c.position.lerp(target, ease(9))
    }
    this.rattle(dt, 0.12)
    c.lookAt(position.clone().addScaledVector(this.direction, 4.5 + pace * 2).setY(base + 0.7))
    c.fov = lerp(c.fov, clamp(54 + pace * 8 + narrow * 12, 40, 80), ease(4)); c.updateProjectionMatrix()
    this.snap = false
  }
  private rattle(dt: number, size: number) {
    if (this.jolt > 0.01) this.camera.position.y += Math.sin(performance.now() * 0.06) * this.jolt * size
    this.jolt *= Math.exp(-9 * dt)
  }
}
