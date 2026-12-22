import type { Path } from '../track/Path'
import { HALF } from '../track/Pieces'
import type { Theme } from '../track/Tracks'
import { CAR, Car } from './Car'
import type { Assist, Controls } from './Car'
import { Driver, RacingLine } from './Driver'

export type Mode = 'beginner' | 'expert' | 'pro'
export const MODES: Record<Mode, { label: string; laps: number; pace: number; wits: number; assist: Assist }> = {
  beginner: { label: 'Beginner', laps: 2, pace: 0.8, wits: 0.4, assist: { steer: 0.45, brake: true, grip: 1 } },
  expert: { label: 'Expert', laps: 3, pace: 0.92, wits: 0.7, assist: { steer: 0.25, brake: false, grip: 1 } },
  pro: { label: 'Pro Driver', laps: 3, pace: 1, wits: 0.95, assist: { steer: 0, brake: false, grip: 0.9 } },
}
export const RACERS = 6
/**
 * What a rival's 100% means, as a share of the fastest that the car can be driven.
 * ponytail: set with a simulated key-tapping player, not a person. Raise it if Pro Driver is too easy, lower it if it can't be won.
 */
const FULL = 0.68
export const LINE = 13.6 // the start line, from the back of the grid (m)
const COUNTDOWN = 3.6
const idle: Controls = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }

export interface Options {
  mode: Mode
  /** The track's own rival pace, 0.90 to 1.00. */
  pace?: number
  laps?: number
  /** 0 for a test drive alone. */
  rivals?: number
  /** Let the computer drive the player's car as well: the menu preview and the tests. */
  auto?: boolean
  seed?: number
}

export class Racer {
  readonly car: Car
  readonly driver: Driver
  /** Distance raced since the start line; negative on the grid (m). */
  distance = 0
  /** Lap times so far (s). */
  laps: number[] = []
  /** Race time at the finish, or 0. */
  finish = 0
  stalled = 0
  best = -Infinity
  constructor(car: Car, driver: Driver) { this.car = car; this.driver = driver }
}

/** Repeatable random numbers (mulberry32), so that a race can be replayed exactly. */
export function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class Race {
  readonly path: Path
  readonly theme: Theme
  readonly laps: number
  readonly mode: Mode
  readonly racers: Racer[]
  readonly auto: boolean
  private pace: number
  countdown = COUNTDOWN
  time = 0

  constructor(path: Path, theme: Theme, { mode, pace = 1, laps, rivals = RACERS - 1, auto = false, seed = 1 }: Options) {
    this.path = path; this.theme = theme; this.mode = mode; this.auto = auto
    this.laps = laps ?? MODES[mode].laps
    this.pace = pace * MODES[mode].pace * FULL
    const line = new RacingLine(path), random = seeded(seed), count = rivals + 1
    this.racers = Array.from({ length: count }, (_, i) => {
      const car = new Car(path, theme), racer = new Racer(car, new Driver(car, line, random)), slot = i ? i - 1 : count - 1
      if (i || auto) {
        // The front of the grid is a touch quicker than the back, which spreads the field.
        const skill = i ? 1.015 - 0.016 * (i - 1) : 1
        racer.driver.pace = this.pace * skill
        racer.driver.wits = MODES[mode].wits
        car.power = 0.5 + 0.5 * this.pace * skill
      } else car.assist = MODES[mode].assist
      const at = gridSlot(slot)
      car.reset(0, at.s, at.d)
      racer.distance = at.s - LINE
      return racer
    })
  }

  get player() { return this.racers[0] }
  /** The lap the player is on, from 1. */
  get lap() { return Math.min(this.laps, this.player.laps.length + 1) }
  get best() { return this.player.laps.length ? Math.min(...this.player.laps) : 0 }
  get lapTime() { return this.time - this.player.laps.reduce((a, b) => a + b, 0) }
  /** Everyone in race order: finishers by time, then by distance. */
  get order() {
    return [...this.racers].sort((a, b) => (a.finish || Infinity) - (b.finish || Infinity) || b.distance - a.distance)
  }
  get position() { return this.order.indexOf(this.player) + 1 }

  /** Put a car back in the middle of the piece it is on. */
  recover(racer = this.player) {
    const { car } = racer, { piece } = this.path.at(car.lane, car.s)
    const run = this.path.routes[car.lane].runs.find(r => r.piece === piece)!
    const lap = car.lane ? 0 : Math.floor(car.s / this.path.length) * this.path.length
    const s = Math.min(car.s, lap + run.pieceS + 1.5), spot = [0, -1.6, 1.6].find(d => this.racers.every(o => o === racer || !this.touching(o.car, car.lane, s, d))) ?? 0
    car.reset(car.lane, s, spot)
    racer.stalled = 0
    racer.best = -Infinity
  }
  private touching(other: Car, lane: number, s: number, d: number) {
    const f = this.path.at(lane, s), x = f.x + Math.cos(f.heading) * d, z = f.z + Math.sin(f.heading) * d
    return Math.hypot(other.x - x, other.z - z) < 1.5 * CAR.halfLength && Math.abs(other.y - f.y) < 1
  }

  step(dt: number, input: Controls = idle) {
    if (this.countdown > 0) { this.countdown = Math.max(0, this.countdown - dt); return }
    this.time += dt
    const cars = this.racers.map(r => r.car), leader = this.player.distance
    for (const [i, racer] of this.racers.entries()) {
      const { car, driver } = racer
      // Rivals well ahead of a beginner ease off, so there is always someone to catch.
      if (i && this.mode === 'beginner' && !this.auto) {
        const ahead = Math.max(0, Math.min(1, (racer.distance - leader - 10) / 50))
        driver.pace = this.pace * (1.015 - 0.016 * (i - 1)) * (1 - 0.28 * ahead)
      }
      // After the flag the car drives itself round to the end.
      const auto = i > 0 || this.auto || racer.finish > 0
      const controls = auto ? driver.drive(dt, cars) : input
      if (racer.finish) controls.throttle *= 0.55
      car.step(dt, controls)
      this.track(racer)
      racer.stalled = auto && racer.distance < racer.best + 0.4 ? racer.stalled + dt : 0
      if (racer.distance > racer.best + 0.4) racer.best = racer.distance
      if (racer.stalled > 2.5) this.recover(racer)
    }
    this.collide()
  }

  /** Race distance from the track position, so it is right on either side of a fork. */
  private track(racer: Racer) {
    const { car } = racer, loop = this.path.length
    const s = this.path.mainS(car) - LINE
    // The car's s keeps counting up lap after lap on the main loop, but the second routes measure from the fork.
    const laps = Math.round((racer.distance - s) / loop)
    racer.distance = s + laps * loop
    if (!car.lane && car.s >= loop) car.s -= loop
    while (!racer.finish && racer.distance >= (racer.laps.length + 1) * loop) {
      racer.laps.push(this.time - racer.laps.reduce((a, b) => a + b, 0))
      if (racer.laps.length >= this.laps) racer.finish = this.time
    }
  }

  /** Cars are two circles each, nose and tail. Only cars at about the same height can touch. */
  private collide() {
    for (let i = 0; i < this.racers.length; i++) for (let j = 0; j < i; j++) {
      const a = this.racers[i].car, b = this.racers[j].car
      if (Math.abs(a.y - b.y) > 1 || Math.hypot(a.x - b.x, a.z - b.z) > 2 * CAR.halfLength + 0.5) continue
      let best = 0, nx = 0, nz = 0
      const end = CAR.halfLength - CAR.halfWidth
      for (const p of [-end, end]) for (const q of [-end, end]) {
        const dx = a.x + Math.sin(a.heading) * p - b.x - Math.sin(b.heading) * q, dz = a.z - Math.cos(a.heading) * p - b.z + Math.cos(b.heading) * q
        const gap = Math.hypot(dx, dz), overlap = 2 * CAR.halfWidth - gap
        if (overlap > best) { best = overlap; nx = dx / (gap || 1); nz = dz / (gap || 1) }
      }
      if (!best) continue
      a.shove(nx * best / 2, nz * best / 2); b.shove(-nx * best / 2, -nz * best / 2)
      // Share the closing speed between them, along the line of the knock only, so rubbing side by side costs next to nothing.
      const closing = b.velocity[0] * nx + b.velocity[1] * nz - a.velocity[0] * nx - a.velocity[1] * nz
      if (closing <= 0) continue
      a.knock(nx * closing * 0.6, nz * closing * 0.6); b.knock(-nx * closing * 0.6, -nz * closing * 0.6)
    }
  }
}

/** Three rows of two, staggered, behind the line. Slot 0 is pole. */
const ROW = 2 * CAR.halfLength + 0.8
export function gridSlot(slot: number) {
  return { s: LINE - CAR.halfLength - 0.6 - Math.floor(slot / 2) * ROW - (slot % 2) * ROW * 0.3, d: (slot % 2 ? 1 : -1) * HALF * 0.46 }
}
