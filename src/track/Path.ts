import { FORWARD } from './Layout'
import type { Cell, Layout, Placed } from './Layout'
import { HALF, LEVEL, PIECES, TILE, featureAt } from './Pieces'
import type { Feature } from './Pieces'

/** The road at one point. Heading is clockwise from north (-z); right of travel is (cos, sin) in (x, z). */
export interface Frame { x: number; y: number; z: number; heading: number; curvature: number; slope: number; piece: Placed; feature?: Feature }
interface Run { s: number; length: number; k: number; x: number; z: number; heading: number; piece: Placed; pieceS: number; pieceLength: number }

export const DECK = 0.9 // thickness of a bridge deck (m)
const SPLIT = 2 * TILE + 1 // the two roads of a fork are clear of each other by here, even with the widest bend (m)

/** One route's centre line, in metres: exact lines and arcs, so nothing jitters. */
export class Route {
  readonly runs: Run[] = []
  readonly length: number
  constructor(pieces: Placed[], [ox, oz]: [number, number]) {
    let s = 0
    for (const piece of pieces) {
      const [fx, fz] = FORWARD[piece.h], { line } = PIECES[piece.name], pieceS = s
      const pieceLength = line.reduce((sum, [l]) => sum + l, 0) * TILE
      let x = (piece.x + ox + 0.5 - fx / 2) * TILE, z = (piece.z + oz + 0.5 - fz / 2) * TILE, heading = piece.h * Math.PI / 2
      for (const [l, curve] of line) {
        const run = { s, length: l * TILE, k: curve / TILE, x, z, heading, piece, pieceS, pieceLength }
        this.runs.push(run)
        ;({ x, z, heading } = along(run, run.length))
        s += run.length
      }
    }
    this.length = s
  }
  at(s: number): Frame {
    let lo = 0, hi = this.runs.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (this.runs[mid].s <= s) lo = mid
      else hi = mid - 1
    }
    const run = this.runs[lo], { piece, pieceS, pieceLength } = run, { height } = PIECES[piece.name]
    const t = Math.max(0, Math.min(1, (s - pieceS) / pieceLength)), e = 0.002
    const slope = (height(Math.min(1, t + e)) - height(Math.max(0, t - e))) * LEVEL / ((Math.min(1, t + e) - Math.max(0, t - e)) * pieceLength)
    return { ...along(run, s - run.s), y: (piece.level + height(t)) * LEVEL, curvature: run.k, slope, piece, feature: featureAt(piece.name, t) }
  }
}

function along({ x, z, heading, k }: Run, s: number) {
  const end = heading + k * s
  if (!k) return { x: x + Math.sin(heading) * s, z: z - Math.cos(heading) * s, heading }
  return { x: x + (Math.cos(heading) - Math.cos(end)) / k, z: z - (Math.sin(end) - Math.sin(heading)) / k, heading: end }
}

/** A point measured from one line or arc: how far along it, and how far to the right. */
function project({ x, z, heading, k }: Run, px: number, pz: number) {
  const dx = px - x, dz = pz - z
  if (!k) return { s: dx * Math.sin(heading) - dz * Math.cos(heading), d: dx * Math.cos(heading) + dz * Math.sin(heading) }
  const r = 1 / k, way = Math.sign(k), cx = x + Math.cos(heading) * r, cz = z + Math.sin(heading) * r
  // Angle swept from the start of the arc, in the direction of travel.
  const a = (Math.atan2(pz - cz, px - cx) - Math.atan2(z - cz, x - cx)) * way
  return { s: ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) * Math.abs(r), d: r - way * Math.hypot(px - cx, pz - cz) }
}

/** Something that drives on the track: its route, the distance along it and its offset (+ right). */
export interface OnTrack { lane: number; s: number; d: number }
export interface ForkInfo { lane: number; from: number; to: number }

/** The centre lines as a graph: route 0 is the closed main loop, and route n is the right-hand way through fork n. */
export class Path {
  readonly layout: Layout
  readonly routes: Route[]
  readonly forks: ForkInfo[]
  private tiles = new Map<string, Cell[]>()

  constructor(layout: Layout) {
    this.layout = layout
    this.routes = layout.pieces.map(p => new Route(p, layout.offset))
    const start = (index: number) => index >= layout.pieces[0].length ? this.length : this.routes[0].runs.find(r => r.piece === layout.pieces[0][index])!.s
    this.forks = layout.branches.map(b => ({ lane: b.lane, from: start(b.from), to: start(b.to) }))
    for (const cell of layout.cells) {
      const key = (cell.x + layout.offset[0]) + ',' + (cell.z + layout.offset[1])
      this.tiles.set(key, [...this.tiles.get(key) ?? [], cell])
    }
  }
  /** One lap of the main loop (m). */
  get length() { return this.routes[0].length }

  at(lane: number, s: number): Frame { return this.routes[lane].at(lane ? s : ((s % this.length) + this.length) % this.length) }

  /** Road frame at a distance ahead (or behind), following `choose` at each fork (true = the right-hand route). */
  ahead(lane: number, s: number, distance: number, choose?: (fork: ForkInfo) => boolean): Frame {
    const at = this.move(lane, s, distance, choose)
    return this.at(at.lane, at.s)
  }
  move(lane: number, s: number, distance: number, choose?: (fork: ForkInfo) => boolean): { lane: number; s: number } {
    const to = s + distance
    if (lane) {
      const fork = this.forks[lane - 1]
      if (to < 0) return this.move(0, fork.from, to)
      return to > this.routes[lane].length ? this.move(0, fork.to, to - this.routes[lane].length, choose) : { lane, s: to }
    }
    if (choose && distance > 0) for (const fork of this.forks) {
      const lap = Math.floor(s / this.length) * this.length
      for (const from of [fork.from + lap, fork.from + lap + this.length])
        if (s <= from && to > from && choose(fork)) return this.move(fork.lane, 0, to - from, choose)
    }
    return { lane: 0, s: to }
  }

  /** The same spot on the other way through a fork, if the two roads still overlap there and that one is nearer. */
  across({ lane, s, d }: OnTrack): OnTrack | undefined {
    const fork = this.forks.find(f => (lane ? f.lane === lane : s >= f.from && s < f.to))
    if (!fork) return
    const f = this.at(lane, s), x = f.x + Math.cos(f.heading) * d, z = f.z + Math.sin(f.heading) * d
    const span = (l: number) => (l ? [0, this.routes[l].length] : [fork.from, fork.to]), to = lane ? 0 : fork.lane, [from, end] = span(lane), [start, stop] = span(to)
    let best: OnTrack | undefined
    for (const run of this.routes[to].runs) {
      const p = project(run, x, z), at = run.s + p.s
      if (p.s < 0 || p.s > run.length || at < start || at > stop || Math.abs(p.d) >= Math.abs(best?.d ?? d)) continue
      if (Math.min(Math.max(s - from, at - start), Math.max(end - s, stop - at)) > SPLIT || Math.abs(this.at(to, at).y - f.y) > 1) continue
      best = { lane: to, s: at, d: p.d }
    }
    return best
  }

  /** Move onto the right route after `s` has changed. The side of the road is the first guess at a fork; `across` puts it right. */
  settle(car: OnTrack, before: number) {
    if (car.lane) {
      const fork = this.forks[car.lane - 1], { length } = this.routes[car.lane]
      if (car.s >= length) { car.s = fork.to + car.s - length; car.lane = 0 }
      else if (car.s < 0) { car.s += fork.from; car.lane = 0 }
    } else {
      for (const fork of this.forks) if (before < fork.from && car.s >= fork.from && car.d >= 0) { car.lane = fork.lane; car.s -= fork.from; return }
      // Reversing back through a join keeps to the main route.
    }
  }

  /** Distance round the main loop. On the second route of a fork it is the same fraction of the main route's section. */
  mainS({ lane, s }: { lane: number; s: number }) {
    if (!lane) return s
    const fork = this.forks[lane - 1]
    return fork.from + Math.max(0, Math.min(1, s / this.routes[lane].length)) * (fork.to - fork.from)
  }

  /** Underside of the lowest deck above a point, or Infinity in the open. */
  ceiling(x: number, y: number, z: number) {
    let lowest = Infinity
    for (const cell of this.tiles.get(Math.floor(x / TILE) + ',' + Math.floor(z / TILE)) ?? []) {
      const under = cell.lo * LEVEL - DECK
      if (under > y && under < lowest) lowest = under
    }
    return lowest
  }
  cellsAt(x: number, z: number) { return this.tiles.get(x + ',' + z) ?? [] }

  /** Is this point on a road at about this height? Used to open barriers at forks and crossroads. */
  onRoad(x: number, y: number, z: number, except: number, margin = 0) {
    for (let lane = 0; lane < this.routes.length; lane++) {
      if (lane === except) continue
      if (this.near(this.routes[lane], x, y, z, margin)) return true
    }
    return false
  }
  /** Exact distance test against each line and arc. `skip` leaves out the runs around one place on the route. */
  near(route: Route, x: number, y: number, z: number, margin = 0, skip?: (run: Run) => boolean) {
    for (const run of route.runs) {
      if (skip?.(run)) continue
      const { s, d } = project(run, x, z)
      if (Math.abs(d) > HALF + margin || s < -0.01 || s > run.length + 0.01) continue
      if (Math.abs(route.at(run.s + Math.max(0, Math.min(run.length, s))).y - y) < LEVEL / 2) return true
    }
    return false
  }
}
