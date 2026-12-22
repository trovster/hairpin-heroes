import type { BufferGeometry } from 'three'
import { BRAND } from './Look'
import { Mesher, ring } from './Mesher'
import type { Point } from './Mesher'

/** The few pieces of scenery built in code. Fronts face +z and origins sit on the ground. The rest are models: see Kit.ts. */
type Build = (m: Mesher) => void

const AMBER = ['#ffee48', '#efb427', '#e38a13', '#db7220', '#b15832', '#d78030', '#ef9823', '#ffbe2a']

const blob = (r: number, h: number, shades: string[]): Build => m => {
  const low = ring(0, 0, 0, r * 0.85, 7), mid = ring(0, h * 0.5, 0, r, 7, 0.3), top = ring(0, h, 0, r * 0.45, 7, 0.1)
  m.band(low, mid, i => shades[(i + 3) % shades.length]); m.band(mid, top, i => shades[i % shades.length]); m.cap(top, shades[0])
}
/** The navy fork sign: a yellow arrow each way. */
const fork: Build = m => {
  for (const x of [-1.2, 1.2]) m.box(x, 0, 0, 0.2, 0.9, 0.2, '#3c475f')
  m.box(0, 0.7, 0, 3.6, 1.7, 0.2, BRAND.ivory); m.box(0, 0.82, 0.11, 3.36, 1.46, 0.02, BRAND.navy)
  for (const s of [1, -1]) {
    const z = 0.13, a: Point[] = [[s * 0.18, 1.35, z], [s * 0.85, 1.35, z], [s * 0.85, 1.75, z], [s * 0.18, 1.75, z]], b: Point[] = [[s * 0.85, 1.02, z], [s * 1.5, 1.55, z], [s * 0.85, 2.08, z]]
    if (s < 0) { a.reverse(); b.reverse() }
    m.cap(a, BRAND.yellow); m.cap(b, BRAND.yellow)
  }
}
const mesa: Build = m => {
  const rock = ['#e89a5b', '#d97f45', '#c96b3a', '#b85c36', '#a94f33', '#c4683b', '#df8d50']
  const rings = [[0, 3.3], [2.2, 2.7], [2.4, 2.9], [5, 2.3], [5.2, 2]].map(([y, r], i) => ring(0, y, 0, r, 7, i * 0.12))
  for (let i = 0; i < 4; i++) m.band(rings[i], rings[i + 1], j => rock[(j + i) % 7])
  m.cap(rings[4], '#f7bd5c')
}

const BUILDS = { bushAmber: blob(0.85, 0.9, AMBER), mesa, fork }
export type PropName = keyof typeof BUILDS
const made = new Map<PropName, BufferGeometry>()
export function prop(name: PropName) {
  let geometry = made.get(name)
  if (!geometry) { const m = new Mesher(); BUILDS[name](m); made.set(name, geometry = m.geometry()) }
  return geometry
}
