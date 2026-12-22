/** The set of slot-car pieces. Lengths are in tiles and heights in levels; `Path` turns them into metres. */
export const TILE = 8 // metres
export const LEVEL = 4 // metres between levels
export const HALF = 3.3 // from the centre line to the barrier (m)
export const COLS = 14
export const ROWS = 10
export const TOP_LEVEL = 2

export type PieceName = 'S' | 'L1' | 'L2' | 'L3' | 'R1' | 'R2' | 'R3' | 'U' | 'D' | 'B' | 'W' | 'O' | 'OL' | 'OR'

export interface Piece {
  label: string
  /** Tiles covered, as [right, forward] steps from the tile where the piece starts. */
  tiles: [number, number][]
  /** Centre line as [length, curvature] runs. Positive curvature turns right. */
  line: [number, number][]
  /** Levels climbed. */
  rise: number
  /** Height above the entry, in levels, at t = 0..1 along the piece. */
  height(t: number): number
}

const flat = () => 0
/** Two parabolas, the same profile as the kits' curved ramps. */
const climb = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2)

function corner(size: number, side: 1 | -1): Piece {
  const radius = size - 0.5, tiles: [number, number][] = []
  for (let r = 0; r < size; r++) for (let f = 0; f < size; f++) {
    if (size === 3 && r === 2 && f === 0) continue // the tile inside a wide corner stays free
    tiles.push([r * side, f])
  }
  return {
    label: `${['Tight', 'Medium', 'Wide'][size - 1]} ${side > 0 ? 'right' : 'left'}`,
    tiles, line: [[(radius * Math.PI) / 2, side / radius]], rise: 0, height: flat,
  }
}

export const RING = 0.78 // roundabout: centre line radius round the island (tiles)
const FLARE = 0.6 // roundabout: radius of the bends in and out

/** Left in, clockwise round the island (we drive on the left here), left out. `quarters` = 1 left, 2 straight on, 3 right. */
function roundabout(quarters: number, label: string): Piece {
  const lead = Math.sqrt(RING ** 2 + 2 * RING * FLARE), swing = Math.atan2(lead, FLARE)
  const tiles: [number, number][] = []
  for (let r = -1; r <= 1; r++) for (let f = 0; f < 3; f++) tiles.push([r, f])
  const run: [number, number] = [1.5 - lead, 0], flare: [number, number] = [swing * FLARE, -1 / FLARE]
  return {
    label, tiles, rise: 0, height: flat,
    line: [run, flare, [(quarters * Math.PI / 2 - Math.PI + 2 * swing) * RING, 1 / RING], flare, run],
  }
}

const ramp = (up: boolean): Piece => ({
  label: up ? 'Ramp up' : 'Ramp down', tiles: [[0, 0], [0, 1]], line: [[2, 0]], rise: up ? 1 : -1,
  height: up ? climb : t => -climb(t),
})

export const PIECES: Record<PieceName, Piece> = {
  S: { label: 'Straight', tiles: [[0, 0]], line: [[1, 0]], rise: 0, height: flat },
  L1: corner(1, -1), L2: corner(2, -1), L3: corner(3, -1),
  R1: corner(1, 1), R2: corner(2, 1), R3: corner(3, 1),
  U: ramp(true), D: ramp(false),
  B: {
    label: 'Bump', tiles: [[0, 0], [0, 1]], line: [[2, 0]], rise: 0,
    height: t => (t < 0.25 || t > 0.75 ? 0 : 0.07 * (1 - Math.cos((t - 0.25) * 4 * Math.PI))),
  },
  W: { label: 'Water', tiles: [[0, 0], [0, 1]], line: [[2, 0]], rise: 0, height: flat },
  O: roundabout(2, 'Roundabout, straight on'), OL: roundabout(1, 'Roundabout, left'), OR: roundabout(3, 'Roundabout, right'),
}

/** What the middle half of a piece does to a car: a bump throws it up and water slows it down. */
export type Feature = 'bump' | 'water'
export const featureAt = (name: PieceName, t: number): Feature | undefined => (t < 0.25 || t > 0.75 ? undefined : name === 'B' ? 'bump' : name === 'W' ? 'water' : undefined)

/** -1 left, 0 straight on, 1 right: the way a piece leaves its first tile. */
export const turnOf = (name: PieceName) => (/^L/.test(name) ? -1 : /^R/.test(name) ? 1 : 0)
export const lengthOf = (name: PieceName) => PIECES[name].line.reduce((sum, [l]) => sum + l, 0)
