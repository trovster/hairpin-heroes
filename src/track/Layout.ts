import { COLS, PIECES, ROWS, TOP_LEVEL, turnOf } from './Pieces'
import type { PieceName } from './Pieces'

export interface Fork { left: PieceName[]; right: PieceName[] }
export type Item = PieceName | Fork
/** Where the next piece goes: the tile it starts on, its heading (0 north, 1 east, 2 south, 3 west) and its level. */
export interface Pose { x: number; z: number; h: number; level: number }
/** A piece on the grid. `lane` is 0 on the main loop; the second route of fork n is lane n (from 1). */
export interface Placed extends Pose { name: PieceName; lane: number; grid: boolean }
export interface Cell { x: number; z: number; lo: number; hi: number; piece: Placed }
export interface Problem { reason: string; tile: [number, number] }
/** A fork, by piece index: the main loop's pieces from..to-1 are its left route, and `lane` is its right route. */
export interface Branch { lane: number; from: number; to: number }

export interface Layout {
  /** pieces[0] is the main loop in driving order (through the left of each fork); pieces[n] is the right route of fork n. */
  pieces: Placed[][]
  branches: Branch[]
  crossings: [number, number][]
  cells: Cell[]
  end: Pose
  closed: boolean
  problems: Problem[]
  /** Add these to a tile to get its place on the board. */
  offset: [number, number]
}

export const FORWARD: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const START: Pose = { x: 0, z: 0, h: 0, level: 0 }
const MOST = 240 // pieces: far more than fit on the board, but a limit, because shared links are not to be trusted
const TOKEN = /^(\d{0,2})(S|[LR][123]|U|D|B|W|O[LR]?)$/

/** Read a track string, such as `2S R2 S U R1 3S R1 D S R2` or `S Y( 2S L1 | R1 S ) S`. Throws on a token it doesn't know. */
export function parse(text: string): Item[] {
  const items: Item[] = []
  let fork: Fork | null = null, side: PieceName[] | null = null
  for (const word of text.replace(/([()|])/g, ' $1 ').trim().split(/\s+/)) {
    if (!word) continue
    if (word === 'Y') { if (fork) throw new Error('A fork cannot contain another fork.'); fork = { left: [], right: [] }; continue }
    if (word === '(') { if (!fork || side) throw new Error('Unexpected “(”.'); side = fork.left; continue }
    if (word === '|') { if (!fork || side !== fork.left) throw new Error('Unexpected “|”.'); side = fork.right; continue }
    if (word === ')') {
      if (!fork || side !== fork.right || !fork.left.length || !fork.right.length) throw new Error('A fork needs two routes: Y( left | right ).')
      items.push(fork); fork = side = null; continue
    }
    const match = TOKEN.exec(word)
    if (!match || (fork && !side) || match[1] === '0') throw new Error(`Unknown track piece “${word}”.`)
    for (let i = Number(match[1] || 1); i > 0; i--) (side ?? items as PieceName[]).push(match[2] as PieceName)
    if (items.length + (side?.length ?? 0) > MOST) throw new Error('The track has too many pieces.')
  }
  if (fork) throw new Error('A fork is not closed.')
  return items
}

/** The shortest string for a list of pieces; `parse` reads it back. */
export function stringify(items: Item[]): string {
  const words: string[] = []
  for (let i = 0; i < items.length;) {
    const item = items[i]
    if (typeof item !== 'string') { words.push(`Y( ${stringify(item.left)} | ${stringify(item.right)} )`); i++; continue }
    let n = 1
    while (items[i + n] === item) n++
    words.push((n > 1 ? n : '') + item)
    i += n
  }
  return words.join(' ')
}

export function step(at: Pose, name: PieceName): Pose {
  const { tiles, rise } = PIECES[name], turn = name === 'OL' ? -1 : name === 'OR' ? 1 : turnOf(name)
  const ahead = Math.max(...tiles.map(t => t[1])), [fx, fz] = FORWARD[at.h], [rx, rz] = FORWARD[(at.h + 1) % 4]
  const h = (at.h + turn + 4) % 4, [nx, nz] = FORWARD[h]
  // Leave from the far end of the footprint: ahead for straights, sideways for corners, from the middle of a roundabout.
  const round = name[0] === 'O', forward = round ? 1 : ahead, side = round ? 0 : turn * ahead, out = round ? 2 : 1
  return { x: at.x + fx * forward + rx * side + nx * out, z: at.z + fz * forward + rz * side + nz * out, h, level: at.level + rise }
}

export const samePose = (a: Pose, b: Pose) => a.x === b.x && a.z === b.z && a.h === b.h && a.level === b.level

/** Place every piece, and report anything that breaks the rules. An open track is valid but not `closed`. */
export function layout(items: Item[], centre = true): Layout {
  const pieces: Placed[][] = [[]], branches: Branch[] = [], problems: Problem[] = []
  const place = (names: PieceName[], from: Pose, lane: number, grid = false) => {
    let at = from
    for (const name of names) {
      pieces[lane].push({ ...at, name, lane, grid })
      at = step(at, name)
      if (at.level < 0 || at.level > TOP_LEVEL) problems.push({ tile: [at.x, at.z], reason: at.level < 0 ? 'The ramp goes below the ground.' : 'The track is too high.' })
    }
    return at
  }
  let at = place(['S', 'S'], START, 0, true)
  for (const item of items) {
    if (typeof item === 'string') { at = place([item], at, 0); continue }
    const lane = pieces.length, from = pieces[0].length, { left, right } = item
    pieces.push([])
    if (turnOf(left[0]) >= turnOf(right[0])) problems.push({ tile: [at.x, at.z], reason: 'The two routes of a fork must leave in different directions.' })
    const a = place(left, at, 0), b = place(right, at, lane)
    if (!samePose(a, b)) problems.push({ tile: [b.x, b.z], reason: 'The two routes of the fork do not meet.' })
    branches.push({ lane, from, to: pieces[0].length })
    at = a
  }
  const cells = pieces.flat().flatMap(cellsOf), crossings: [number, number][] = []
  const byTile = new Map<string, Cell[]>()
  for (const cell of cells) {
    const key = cell.x + ',' + cell.z, others = byTile.get(key) ?? []
    for (const other of others) {
      if (cell.piece === other.piece || Math.max(cell.lo - other.hi, other.lo - cell.hi) >= 1 || forked(cell.piece, other.piece)) continue
      const { piece: a } = cell, { piece: b } = other
      if (a.name === 'S' && b.name === 'S' && a.level === b.level && (a.h + b.h) % 2 && !a.grid && !b.grid) crossings.push([cell.x, cell.z])
      else problems.push({ tile: [cell.x, cell.z], reason: a.grid || b.grid ? 'The track runs into the start grid.' : 'Two pieces share a tile without room for a bridge.' })
    }
    others.push(cell); byTile.set(key, others)
  }
  /** Near a split or a join, the two routes of one fork may share tiles. */
  function forked(a: Placed, b: Placed) {
    if (a.lane === b.lane) return false
    const branch = branches.find(({ lane }) => lane === Math.max(a.lane, b.lane))
    if (!branch || Math.min(a.lane, b.lane)) return false
    const main = pieces[0].indexOf(a.lane ? b : a), side = pieces[branch.lane], other = side.indexOf(a.lane ? a : b)
    if (main < branch.from || main >= branch.to) return false
    const near = (i: number, j: number) => Math.min(i, j) === 0 && Math.max(i, j) < 3
    return near(main - branch.from, other) || near(branch.to - 1 - main, side.length - 1 - other)
  }
  const xs = cells.map(c => c.x), zs = cells.map(c => c.z), left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...zs), bottom = Math.max(...zs)
  if (right - left >= COLS || bottom - top >= ROWS) {
    const over = cells.find(c => c.x - left >= COLS || c.z - top >= ROWS || right - c.x >= COLS || bottom - c.z >= ROWS)!
    problems.push({ tile: [over.x, over.z], reason: `The track must fit on a board of ${COLS} by ${ROWS} tiles.` })
  }
  // Built-in tracks sit in the middle. In the builder the grid stays put until the track needs the room.
  const fit = (lo: number, hi: number, size: number, home: number) =>
    centre ? Math.floor((size - (hi - lo + 1)) / 2) - lo : Math.max(-lo, Math.min(size - 1 - hi, home))
  return {
    pieces, branches, crossings, cells, end: at, closed: samePose(at, START) && pieces[0].length > 2, problems,
    offset: [fit(left, right, COLS, 3), fit(top, bottom, ROWS, 5)],
  }
}

function cellsOf(piece: Placed): Cell[] {
  const { tiles, rise } = PIECES[piece.name], [fx, fz] = FORWARD[piece.h], [rx, rz] = FORWARD[(piece.h + 1) % 4]
  return tiles.map(([r, f]) => {
    const a = piece.level + rise * f / 2, b = piece.level + rise * (f + 1) / 2
    return { x: piece.x + rx * r + fx * f, z: piece.z + rz * r + fz * f, lo: Math.min(a, b), hi: Math.max(a, b), piece }
  })
}

/** Parse and check a finished track. Throws with the tile and the reason if it can't be raced. */
export function load(text: string): Layout {
  const result = layout(parse(text))
  const [problem] = result.problems
  if (problem) throw new Error(`${problem.reason} (tile ${problem.tile[0] + result.offset[0]}, ${problem.tile[1] + result.offset[1]})`)
  if (!result.closed) throw new Error('The track does not come back to the start grid.')
  return result
}

const RETURN: PieceName[] = ['S', 'L1', 'R1', 'L2', 'R2', 'D', 'U']
/** The shortest run of pieces that brings an open track back to the start grid, or null if there isn't one. */
export function findReturn(items: Item[]): PieceName[] | null {
  const track = layout(items)
  if (track.closed || track.problems.length) return null
  const taken = new Map<string, Cell[]>()
  for (const c of track.cells) taken.set(c.x + ',' + c.z, [...taken.get(c.x + ',' + c.z) ?? [], c])
  const xs = track.cells.map(c => c.x), zs = track.cells.map(c => c.z)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const free = (c: Cell) => Math.max(right, c.x) - Math.min(left, c.x) < COLS && Math.max(bottom, c.z) - Math.min(top, c.z) < ROWS
    && (taken.get(c.x + ',' + c.z) ?? []).every(o => Math.max(c.lo - o.hi, o.lo - c.hi) >= 1
      || (c.piece.name === 'S' && o.piece.name === 'S' && c.lo === o.lo && (c.piece.h + o.piece.h) % 2 === 1 && !o.piece.grid))
  const seen = new Set<string>()
  // Buckets by length in tiles: a breadth-first search in which long pieces cost more.
  const buckets: { at: Pose; names: PieceName[] }[][] = [[{ at: track.end, names: [] }]]
  for (let cost = 0; cost < buckets.length; cost++) for (const { at, names } of buckets[cost] ?? []) {
    if (names.length && samePose(at, START)) {
      const whole = layout([...items, ...names])
      if (whole.closed && !whole.problems.length) return names
      continue
    }
    const key = [at.x, at.z, at.h, at.level].join()
    if (seen.has(key) || cost > 60) continue
    seen.add(key)
    for (const name of RETURN) {
      const next = step(at, name)
      if (next.level < 0 || next.level > TOP_LEVEL || !cellsOf({ ...at, name, lane: 0, grid: false }).every(free)) continue
      const to = cost + PIECES[name].tiles.length
      ;(buckets[to] ??= []).push({ at: next, names: [...names, name] })
    }
  }
  return null
}
