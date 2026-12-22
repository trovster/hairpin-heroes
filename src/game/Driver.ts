import type { ForkInfo, Path } from '../track/Path'
import { HALF } from '../track/Pieces'
import { CAR, cornerSpeed } from './Car'
import type { Car, Controls } from './Car'

const WIDE = 2 * CAR.halfWidth, LONG = 2 * CAR.halfLength // a whole car (m)
const STEP = 2 // spacing of the speed profile (m)
const SLOWING = 19 // braking the rivals plan for (m/s²)
/** How the rivals drive, found by a parameter search over all the tracks (fastest laps with few knocks). */
const STYLE = { reach: 3.6, look: 0.13, gain: 4, lag: 0.57, bend: 0.96, window: 6, lean: 6.6, edge: 1, wide: 0.13 }
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/** The line and the speed limit along every route, worked out once per track and shared by all the rivals. */
const edge = () => HALF - CAR.halfWidth - STYLE.edge // furthest from the centre a rival aims for (m)

export class RacingLine {
  readonly path: Path
  private lines: Float32Array[]
  private limits: Float32Array[]
  /** Seconds each fork's left and right routes take at racing speed. */
  readonly forkTimes: { left: number; right: number }[]

  constructor(path: Path) {
    this.path = path
    const counts = path.routes.map(r => Math.ceil(r.length / STEP))
    // Stay on the inside of the bends around each point; averaging over a window swings the car wide first.
    this.lines = counts.map((n, lane) => Float32Array.from({ length: n }, (_, i) => {
      let sum = 0, weight = 0
      for (let a = -STYLE.window; a <= STYLE.window; a += 2) { const w = STYLE.window + 2 - Math.abs(a); sum += w * this.bend(lane, i * STEP + a); weight += w }
      return clamp(sum / weight * STYLE.lean, -1, 1) * edge()
    }))
    this.limits = counts.map((n, lane) => Float32Array.from({ length: n }, (_, i) => {
      // Cutting the corner opens up the bend: average the curvature over about a car and a half.
      let k = 0
      for (let a = -3; a <= 3; a += 1) k += this.bend(lane, i * STEP + a) / 7
      return cornerSpeed(k * STYLE.bend)
    }))
    // Work backwards so that there is always room to brake for the next bend (twice round the loop).
    for (let pass = 0; pass < 2; pass++) for (let lane = path.routes.length - 1; lane >= 0; lane--) {
      const limit = this.limits[lane], n = limit.length
      for (let i = n - 1; i >= 0; i--) {
        const next = i + 1 < n ? limit[i + 1] : lane ? this.at(this.limits, 0, path.forks[lane - 1].to) : limit[0]
        limit[i] = Math.min(limit[i], Math.sqrt(next ** 2 + 2 * SLOWING * STEP))
      }
    }
    this.forkTimes = path.forks.map(f => ({ left: this.time(0, f.from, f.to), right: this.time(f.lane, 0, path.routes[f.lane].length) }))
  }
  private bend(lane: number, s: number) {
    const at = this.path.move(lane, s, 0)
    return this.path.at(at.lane, at.s).curvature
  }
  private at(table: Float32Array[], lane: number, s: number) {
    const row = table[lane], i = Math.floor(s / STEP)
    return lane ? row[clamp(i, 0, row.length - 1)] : row[((i % row.length) + row.length) % row.length]
  }
  private time(lane: number, from: number, to: number) {
    let t = 0, v = 18
    for (let s = from; s < to; s += STEP) { v = Math.min(this.at(this.limits, lane, s), Math.sqrt(v * v + 2 * CAR.accel * STEP)); t += STEP / v }
    return t
  }
  line(lane: number, s: number) { return this.at(this.lines, lane, s) }
  limit(lane: number, s: number) { return this.at(this.limits, lane, s) }
}

/** Drives one car: follow the line, brake for bends, pull out to pass, and pick a route at each fork. */
export class Driver {
  readonly car: Car
  private racing: RacingLine
  /** Share of the speed limit this driver uses, and how often it takes the quicker way at a fork. */
  pace = 1
  wits = 0.6
  private random: () => number
  private choices = new Map<ForkInfo, boolean>()
  private aside = 0

  constructor(car: Car, racing: RacingLine, random: () => number) { this.car = car; this.racing = racing; this.random = random }

  /** True = the right-hand route. Decided once per visit, then forgotten after the fork. */
  private choose = (fork: ForkInfo) => {
    let right = this.choices.get(fork)
    if (right === undefined) {
      const times = this.racing.forkTimes[fork.lane - 1], quicker = times.right < times.left
      this.choices.set(fork, right = this.random() < this.wits ? quicker : !quicker)
    }
    return right
  }

  drive(dt: number, others: Car[]): Controls {
    const { car, racing } = this, { path } = racing
    // Forget a fork once it is behind, so that the next lap is a fresh choice.
    for (const fork of this.choices.keys()) if (car.lane === fork.lane || (!car.lane && ((car.s - fork.from) % path.length + path.length) % path.length < 6)) this.choices.delete(fork)

    const reach = STYLE.reach + car.speed * STYLE.look, aim = path.move(car.lane, car.s, reach, this.choose)
    let line = racing.line(aim.lane, aim.s) * (0.55 + 0.45 * this.wits), limit = Math.min(CAR.top, racing.limit(car.lane, car.s) * this.pace)
    // Get to the right side of the road before a split.
    if (!car.lane) for (const fork of path.forks) {
      const gap = ((fork.from - car.s) % path.length + path.length) % path.length
      if (gap < 14 + car.speed * 0.5) line = this.choose(fork) ? Math.max(1.1, line) : Math.min(-1.1, line)
    }

    // Pull out to pass a slower car just ahead; tuck in behind it if there is no room.
    let want = 0
    for (const other of others) {
      if (other === car || other.lane !== car.lane) continue
      const gap = car.lane ? other.s - car.s : ((other.s - car.s) % path.length + path.length) % path.length
      if (gap <= 0 || gap > 13 || other.v > car.v + 1.5) continue
      const side = other.d > 0.3 ? -1 : other.d < -0.3 ? 1 : car.d >= other.d ? 1 : -1
      if (Math.abs(other.d - (line + want)) < WIDE + 0.2) want = clamp(other.d + side * (WIDE + 0.4), -edge(), edge()) - line
      if (gap < LONG + 1.1 && Math.abs(other.d - car.d) < WIDE - 0.2) limit = Math.min(limit, Math.max(5, other.v * 0.96))
    }
    this.aside += clamp(want - this.aside, -7 * dt, 7 * dt)
    let target = clamp(line + this.aside, -edge(), edge())
    // Leave room for a car alongside.
    for (const other of others) {
      if (other === car || other.lane !== car.lane || Math.abs(other.s - car.s) > LONG + 0.7) continue
      target = other.d > car.d ? Math.min(target, other.d - WIDE - 0.25) : Math.max(target, other.d + WIDE + 0.25)
    }
    target = clamp(target, CAR.halfWidth - HALF, HALF - CAR.halfWidth)

    // Steer for a point ahead, in world space so that bends come for free.
    const f = path.at(aim.lane, aim.s), tx = f.x + Math.cos(f.heading) * target, tz = f.z + Math.sin(f.heading) * target
    const angle = Math.atan2(tx - car.x, car.z - tz) - (car.heading + (car.psi - car.phi) * STYLE.lag), turn = Math.atan2(Math.sin(angle), Math.cos(angle))
    // Running wide: lift until the car points down the road again.
    if (Math.abs(car.d + car.v * Math.sin(car.psi) * STYLE.wide) > HALF - CAR.halfWidth && car.d * car.psi > 0) limit = Math.min(limit, 7)
    const over = car.v - limit
    return { steer: clamp(turn * STYLE.gain, -1, 1), throttle: over < 0 ? clamp(-over * 0.6 + 0.25, 0, 1) : 0, brake: over > 1 ? clamp(over * 0.3, 0.2, 1) : 0, handbrake: 0 }
  }
}
