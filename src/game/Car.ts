import type { Theme } from '../track/Tracks'
import type { Path } from '../track/Path'
import { HALF } from '../track/Pieces'

export interface Controls { steer: number; throttle: number; brake: number; handbrake: number }
export interface Assist { /** slow down for bends */ brake: boolean; /** tyre grip, 1 = normal */ grip: number }

/** Size of a race car against its model, which is 2.2 x 4.2 m. The road is 6.6 m wide. Everything that depends on the car's size follows this. */
const SIZE = 0.55
export const CAR = {
  size: SIZE,
  top: 30, // m/s
  accel: 13, // m/s²
  brake: 30,
  reverse: 6,
  steer: 3.2, // fastest turn (rad/s)
  halfWidth: 1.05 * SIZE, // m
  halfLength: 2.05 * SIZE,
  gravity: 24, // heavier than real, so that toy-sized hops are short
  hop: 3.6, // fastest upward speed leaving a crest (m/s)
  jump: 4.6, // the same, off a bump
}
/** How fast the direction of travel catches up with the nose (per second), and the share of top speed. */
export const SURFACE: Record<Theme, { grip: number; pace: number }> = {
  street: { grip: 9, pace: 0.95 }, rally: { grip: 5.4, pace: 0.93 }, circuit: { grip: 10.5, pace: 1 },
}
const WATER_DRAG = 0.8 // share of speed lost per second in water
const TURN_DRAG = 0.32 // share of speed lost per radian turned
const SCRAPE = 200 // speed lost while pushing along a barrier (m/s²), so that it can't be used to get round a bend
const SLIDE = 0.25 // angle between nose and travel that starts leaving marks (rad): a tight corner on the limit does, a wide one does not

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/** The turn rate available at a speed: nothing at a standstill, and less at full speed. */
export const turnRate = (v: number) => CAR.steer * clamp(Math.abs(v) / 5, 0, 1) * (1 - 0.38 * clamp(v / CAR.top, 0, 1))

/** The fastest speed that holds a bend of this curvature, solving v·k = turnRate(v). */
export function cornerSpeed(curvature: number) {
  const k = Math.abs(curvature)
  return k < 0.001 ? CAR.top : Math.min(CAR.top, CAR.steer / (k + (0.38 * CAR.steer) / CAR.top))
}

/**
 * Arcade car in track coordinates: s = distance along its route, d = offset from the centre line (+ right),
 * phi = where the nose points and psi = where the car is going, both relative to the road (+ right).
 * Height comes from the route it is on, so a car under a bridge can never snap up onto the deck.
 */
export class Car {
  lane = 0
  s = 0
  d = 0
  phi = 0
  psi = 0
  v = 0
  steer = 0
  /** World position and heading (clockwise from north), updated by `place`. */
  x = 0
  y = 0
  z = 0
  heading = 0
  slope = 0
  airborne = false
  /** 0..1: how hard the tyres are sliding. */
  slide = 0
  braking = false
  /** Hardest knock and landing since the game last read them (m/s). */
  hit = 0
  landed = 0
  /** In water now, and the speed it was last entered at since the game last read it (m/s). */
  wet = false
  splashed = 0
  private vy = 0
  readonly path: Path
  readonly theme: Theme
  assist: Assist = { brake: false, grip: 1 }
  /** Rivals run a little under or over the standard top speed. */
  power = 1

  constructor(path: Path, theme: Theme) { this.path = path; this.theme = theme }

  get speed() { return Math.abs(this.v) }

  reset(lane: number, s: number, d = 0) {
    Object.assign(this, { lane, s, d, phi: 0, psi: 0, v: 0, steer: 0, airborne: false, slide: 0, vy: 0, hit: 0, landed: 0, wet: false, splashed: 0 })
    this.place()
  }

  step(dt: number, c: Controls) {
    const road = this.path.at(this.lane, this.s), surface = SURFACE[this.theme], top = CAR.top * surface.pace * this.power
    const hand = c.handbrake > 0 && !this.airborne
    let { throttle, brake } = c
    if (this.assist.brake && this.v > 8 && this.v > this.safeSpeed() * 1.12) { brake = Math.max(brake, 0.8); throttle = 0 }
    this.steer = c.steer

    // Engine, brakes, reverse and rolling drag.
    if (!this.airborne) {
      if (brake) {
        if (this.v > 0.5) this.v -= CAR.brake * brake * dt
        else this.v = Math.max(this.v - CAR.accel * 0.5 * dt, -CAR.reverse)
      } else if (throttle) this.v += (this.v < 0 ? CAR.brake : CAR.accel * throttle * Math.max(0, 1 - (this.v / top) ** 2) * 1.35) * dt
      else this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 3 * dt)
      this.v -= road.slope * 5 * dt // a little slower uphill and faster downhill
      if (hand) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 9 * dt)
    }
    if (this.v > top) this.v = Math.max(top, this.v - 10 * dt)
    const wet = road.feature === 'water' && !this.airborne
    if (wet && !this.wet) this.splashed = this.speed
    this.wet = wet
    if (wet) this.v -= this.v * WATER_DRAG * dt

    // Steering, weaker off the ground. The handbrake swings the tail out: more turn, much less grip.
    // Nothing else turns the car: it goes where it is pointed, whatever the road does.
    const yaw = c.steer * turnRate(this.v) * (this.airborne ? 0.25 : hand ? 1.45 : 1) * (this.v < 0 ? -1 : 1)
    this.phi = wrap(this.phi + yaw * dt)
    this.v -= this.v * Math.min(1, Math.abs(yaw) * TURN_DRAG * dt)
    const grip = surface.grip * this.assist.grip * (hand ? 0.42 : 1) * (this.airborne ? 0.15 : 1)
    this.psi = wrap(this.psi + wrap(this.phi - this.psi) * (1 - Math.exp(-grip * dt)))

    // Move along the road, then hand over to the next route at forks and joins.
    const before = this.s, ds = (this.v * Math.cos(this.psi) * dt) / Math.max(0.3, 1 - road.curvature * this.d)
    this.d += this.v * Math.sin(this.psi) * dt
    this.phi = wrap(this.phi - road.curvature * ds)
    this.psi = wrap(this.psi - road.curvature * ds)
    this.s += ds
    this.path.settle(this, before)

    this.wall(dt)
    const angle = Math.abs(wrap(this.phi - this.psi)), locked = brake > 0.5 && this.v > 14 ? 0.55 : 0
    this.slide = this.airborne || this.speed < 4 ? 0 : clamp(Math.max((angle - SLIDE) * 2.2 + (angle > SLIDE ? 0.25 : 0), locked, hand ? 0.6 : 0), 0, 1)
    this.braking = brake > 0 || hand
    this.fly(dt, ds)
    this.place()
  }

  /** The fastest sensible speed for the bends within braking distance. */
  safeSpeed() {
    let safe: number = CAR.top
    for (let ahead = 0; ahead <= 16; ahead += 2) {
      const k = this.path.ahead(this.lane, this.s, ahead, () => this.d >= 0).curvature
      safe = Math.min(safe, Math.sqrt(cornerSpeed(k * 0.75) ** 2 + 2 * 22 * Math.max(0, ahead - 2)))
    }
    return safe
  }

  /** How far from the middle the car can go before some part of it is off the road. */
  private get edge() { return Math.max(0.4, HALF - Math.abs(Math.sin(this.phi)) * CAR.halfLength - Math.abs(Math.cos(this.phi)) * CAR.halfWidth) }

  /** Off the edge of one road at a fork and onto the other: change route, so that the steering picks the way. The car itself doesn't move. */
  private cross() {
    const to = this.path.across(this)
    if (!to) return
    const turn = this.path.at(this.lane, this.s).heading - this.path.at(to.lane, to.s).heading
    Object.assign(this, to)
    this.phi = wrap(this.phi + turn)
    this.psi = wrap(this.psi + turn)
  }

  /** Keep the body, not just its centre, inside the barriers: bounce off and lose the speed that went into the wall. */
  private wall(dt: number) {
    if (Math.abs(this.d) > this.edge) this.cross()
    const { edge } = this, side = Math.sign(this.d)
    if (Math.abs(this.d) <= edge) return
    this.d = side * edge
    const into = this.v * Math.sin(this.psi) * side
    if (into <= 0) return
    this.hit = Math.max(this.hit, into)
    this.v *= 1 - Math.min(0.7, Math.sin(this.psi) ** 2 + into * 0.005) // a graze costs little; a head-on hit costs most of it
    this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), SCRAPE * dt)
    // Leave at a shallow angle back towards the road, and swing the nose towards parallel.
    const along = Math.cos(this.psi) < 0 ? Math.PI : 0
    this.psi = wrap(along - side * Math.min(0.13, into * 0.02) * (along ? -1 : 1))
    this.phi = wrap(along + wrap(this.phi - along) * 0.35)
  }

  /** Crests and bumps throw the car up a little. This changes its height, never its line. */
  private fly(dt: number, ds: number) {
    const ground = this.path.at(this.lane, this.s), climb = dt ? (ground.slope * ds) / dt : 0, bump = ground.feature === 'bump'
    if (!this.airborne) {
      this.vy = Math.min(this.vy, bump ? CAR.jump : CAR.hop) - CAR.gravity * dt
      const free = this.y + this.vy * dt
      // A bump always throws the car; elsewhere it takes a sharp crest, so cars stay down over the top of a ramp.
      if (free > ground.y + (bump ? 0 : 0.004) && this.speed > 9) { this.airborne = true; this.y = free; return }
      this.y = ground.y; this.vy = climb
      return
    }
    this.vy -= CAR.gravity * dt
    this.y += this.vy * dt
    if (this.y > ground.y) return
    this.landed = Math.max(this.landed, climb - this.vy)
    this.y = ground.y; this.vy = climb; this.airborne = false
  }

  /** Work out the world position from the track position. */
  place() {
    const f = this.path.at(this.lane, this.s)
    this.x = f.x + Math.cos(f.heading) * this.d
    this.z = f.z + Math.sin(f.heading) * this.d
    if (!this.airborne) this.y = f.y
    this.heading = f.heading + this.phi
    this.slope = f.slope
  }

  /** Velocity over the ground (x, z). */
  get velocity(): [number, number] {
    const way = this.heading - this.phi + this.psi
    return [Math.sin(way) * this.v, -Math.cos(way) * this.v]
  }
  /** Change the velocity by (dx, dz), as when another car hits this one. */
  knock(dx: number, dz: number) {
    const [vx, vz] = this.velocity, x = vx + dx, z = vz + dz, reverse = this.v < 0 ? -1 : 1
    this.hit = Math.max(this.hit, Math.hypot(dx, dz))
    this.v = Math.max(-CAR.reverse, Math.hypot(x, z) * reverse)
    if (this.speed > 1) this.psi = clamp(wrap(Math.atan2(x * reverse, -z * reverse) - (this.heading - this.phi)), -0.6, 0.6)
  }

  /** Push sideways and forwards in world space (after a bump with another car). */
  shove(dx: number, dz: number) {
    const f = this.path.at(this.lane, this.s), before = this.s
    this.s += dx * Math.sin(f.heading) - dz * Math.cos(f.heading)
    this.d = clamp(this.d + dx * Math.cos(f.heading) + dz * Math.sin(f.heading), CAR.halfWidth - HALF, HALF - CAR.halfWidth)
    this.path.settle(this, before)
    this.place()
  }
}
