import type { BufferGeometry } from 'three'
import { BRAND } from './Look'
import { Mesher, ring } from './Mesher'
import type { Point } from './Mesher'

/** Scenery built in code, after the models in the track-select artwork. Fronts face +z and origins sit on the ground. */
type Build = (m: Mesher) => void

const LIME = ['#d9ea41', '#b7db31', '#93be25', '#68a327', '#457e26', '#56ab32', '#b6cf44', '#e3f060']
const GREEN = ['#8ddd50', '#6dc644', '#4bab3e', '#2b843c', '#23695a', '#267050', '#4b9741', '#66c351']
const AMBER = ['#ffee48', '#efb427', '#e38a13', '#db7220', '#b15832', '#d78030', '#ef9823', '#ffbe2a']

const pine = (shades: string[]): Build => m => {
  const base = ring(0, 0, 0, 0.3, 6), top = ring(0, 1.3, 0, 0.26, 6)
  m.band(base, top, i => (i % 2 ? '#8d4630' : '#a45333'))
  for (let tier = 0; tier < 3; tier++) {
    const y = 1 + tier * 1.25, r = 1.65 - tier * 0.36, low = ring(0, y, 0, r, 8, 0.2), high = ring(0, y + (tier === 2 ? 1.9 : 1.5), 0, tier === 2 ? 0.05 : r * 0.42, 8, 0.2)
    m.band(low, high, i => shades[i]); m.cap([...low].reverse(), shades[4]); m.cap(high, shades[0])
  }
}
const round: Build = m => {
  m.box(0, 0, 0, 1.5, 0.5, 1.5, [BRAND.ivory, '#d9dbe6', '#eee8d8']); m.box(0, 0.5, 0, 0.32, 1.5, 0.32, '#a45333')
  const rings = [[1.8, 0.7], [2.5, 1.5], [3.5, 1.6], [4.3, 0.8]].map(([y, r]) => ring(0, y, 0, r, 8, 0.2))
  for (let i = 0; i < 3; i++) m.band(rings[i], rings[i + 1], j => GREEN[(j + (i === 2 ? 7 : i ? 0 : 3)) % 8])
  m.cap(rings[3], LIME[0]); m.cap([...rings[0]].reverse(), GREEN[4])
}
const blob = (r: number, h: number, shades: string[]): Build => m => {
  const low = ring(0, 0, 0, r * 0.85, 7), mid = ring(0, h * 0.5, 0, r, 7, 0.3), top = ring(0, h, 0, r * 0.45, 7, 0.1)
  m.band(low, mid, i => shades[(i + 3) % shades.length]); m.band(mid, top, i => shades[i % shades.length]); m.cap(top, shades[0])
}
const cloud: Build = m => {
  const puff = (x: number, y: number, z: number, r: number) => {
    const rings = [[-0.35, 0.75], [0.1, 1], [0.6, 0.72], [0.85, 0.25]].map(([u, w]) => ring(x, y + u * r, z, r * w, 7, x))
    m.cap([...rings[0]].reverse(), '#b9e4ee')
    rings.slice(1).forEach((up, i) => m.band(rings[i], up, j => ['#d3eef2', '#fff8e8', '#ffffff'][i] ?? (j ? '#fff' : '#fff')))
    m.cap(rings[3], '#ffffff')
  }
  puff(0, 0.6, 0, 3.2); puff(-3.6, 0, 0.4, 2.1); puff(3.4, 0, -0.3, 2.4); puff(1.2, 0, 1.7, 2)
}

const ROOFS: [string, string, string][] = [['#ff6852', '#d8322c', '#ed392d'], ['#5fb0ff', '#2a61c4', '#3283e9'], ['#ffdc40', '#ee8a1c', '#ffae1f'], ['#38dcd6', '#0f93a5', '#17b9c0']]
const WALL: [string, string, string] = ['#fffbdb', '#e3dfd6', '#f6efdf'], GLASS: [string, string, string] = ['#91ddfb', '#4aa6d6', '#3f97cb']
const building = (tone: number, floors: number, awning: boolean): Build => m => {
  const w = 5.9, h = floors * 2.5 + 0.4, trim = ROOFS[tone]
  m.box(0, 0, 0, w + 1.1, 0.16, w + 1.1, ['#dcdce0', '#a9aeba', '#b9bdc8'])
  m.box(0, 0.16, 0, w, h, w, WALL)
  for (let floor = 0; floor < floors; floor++) for (const side of [0, 1, 2, 3]) for (let i = -1; i <= 1; i++) {
    const a = side * Math.PI / 2, shop = awning && !floor && !side, y = 0.75 + floor * 2.5, out = w / 2 + 0.03
    if (shop && i) { if (i > 0) m.box(-0.95, 0.5, out, 3.3, 1.7, 0.1, GLASS); else m.box(1.9, 0.16, out, 1.15, 2.1, 0.1, trim[1]); continue }
    if (shop) continue
    m.box(Math.sin(a) * out * -1 + Math.cos(a) * i * 1.8, y, Math.cos(a) * out + Math.sin(a) * i * 1.8, 1.25, 1.35, 0.1, GLASS, a)
  }
  if (awning) for (let i = 0; i < 7; i++) {
    const x = -2.45 + i * 0.82, hex = i % 2 ? '#fff8e3' : trim[2]
    m.quad([x - 0.41, 2.5, w / 2 + 1.2], [x + 0.41, 2.5, w / 2 + 1.2], [x + 0.41, 2.95, w / 2], [x - 0.41, 2.95, w / 2], hex)
    m.quad([x - 0.41, 2.2, w / 2 + 1.2], [x + 0.41, 2.2, w / 2 + 1.2], [x + 0.41, 2.5, w / 2 + 1.2], [x - 0.41, 2.5, w / 2 + 1.2], hex)
  }
  m.box(0, h + 0.16, 0, w + 0.5, 0.6, w + 0.5, trim); m.box(0, h + 0.76, 0, w - 0.5, 0.04, w - 0.5, WALL)
  m.box(0.8, h + 0.8, -0.9, 1.9, 0.8, 1.7, ['#ecf1ee', '#9fb2c0', '#bdd0dc'])
}
const lamp: Build = m => {
  const grey: [string, string, string] = ['#7c8da6', '#384864', '#52627c']
  m.box(0, 0, 0, 0.55, 0.5, 0.55, grey); m.box(0, 0.5, 0, 0.2, 5, 0.2, grey); m.box(0, 5.4, 0.7, 0.2, 0.18, 1.6, grey); m.box(0, 5.2, 1.3, 0.55, 0.22, 0.9, ['#52627c', '#ffd661', '#ffe9a0'])
}
const hay: Build = m => {
  const straw: [string, string, string] = ['#ffd75e', '#d99a2b', '#efb23c']
  for (const [x, y] of [[-0.85, 0], [0.85, 0], [0, 0.95]]) { m.box(x, y, 0, 1.6, 0.92, 1.1, straw); m.box(x - 0.4, y, 0, 0.1, 0.94, 1.13, '#b3542f'); m.box(x + 0.4, y, 0, 0.1, 0.94, 1.13, '#b3542f') }
}
const tyres: Build = m => {
  for (const [x, z, n] of [[-0.8, 0, 3], [0, 0, 3], [0.8, 0, 3], [-0.4, 0.68, 2], [0.4, 0.68, 2]]) for (let i = 0; i < n; i++) {
    const hex = (i + Math.round(x * 2)) % 3 === 0 ? BRAND.red : i % 2 ? '#fff4d8' : '#2b2f3d', low = ring(x, i * 0.34, z, 0.4, 8), high = ring(x, i * 0.34 + 0.3, z, 0.4, 8)
    m.band(low, high, () => hex); m.cap(high, i === n - 1 ? '#3b4052' : hex)
  }
}
/** Two chevrons on a red board: which way the corner goes, as seen from +z. */
const chevrons = (way: 1 | -1): Build => m => {
  for (const x of [-0.9, 0.9]) m.box(x, 0, 0, 0.16, 0.8, 0.16, '#3c475f')
  m.box(0, 0.55, 0, 2.7, 1.25, 0.14, [BRAND.red, BRAND.navy, BRAND.navy])
  m.box(0, 0.63, 0.08, 2.5, 1.09, 0.02, BRAND.red)
  for (const c of [-0.55, 0.55]) for (const up of [1, -1]) {
    const y = 1.175, z = 0.1, tip = c + way * 0.36, tail = c - way * 0.24, p = (x: number, dy: number): Point => [x, y + dy * up, z]
    const points: Point[] = [p(tail, 0.44), p(tail + way * 0.34, 0.44), p(tip + way * 0.12, 0), p(tip - way * 0.24, 0)]
    if (up * way > 0) points.reverse()
    m.cap(points, '#fff8e3')
  }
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

const BUILDS = {
  pine: pine(GREEN), pineLime: pine(LIME), pineAmber: pine(AMBER), round, bush: blob(0.85, 0.95, GREEN), bushAmber: blob(0.85, 0.9, AMBER),
  rock: blob(1.2, 1.3, ['#eab07a', '#d18e58', '#c17a49', '#a9653f', '#b87345', '#dda068', '#f2c08c']), mesa, cloud, lamp, hay, tyres,
  shopRed: building(0, 2, true), shopBlue: building(1, 2, true), shopYellow: building(2, 2, true),
  flatsRed: building(0, 4, false), flatsBlue: building(1, 4, true), flatsYellow: building(2, 3, false), tower: building(3, 5, true),
  left: chevrons(-1), right: chevrons(1), fork,
}
export type PropName = keyof typeof BUILDS
const made = new Map<PropName, BufferGeometry>()
export function prop(name: PropName) {
  let geometry = made.get(name)
  if (!geometry) { const m = new Mesher(); BUILDS[name](m); made.set(name, geometry = m.geometry()) }
  return geometry
}
