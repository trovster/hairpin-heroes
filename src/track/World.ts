import {
  Box3, BufferGeometry, CanvasTexture, DirectionalLight, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Quaternion, SphereGeometry, SRGBColorSpace, Vector3,
} from 'three'
import { CAR } from '../game/Car'
import { LINE, gridSlot, seeded } from '../game/Race'
import type { KitName } from './Kit'
import { FORWARD } from './Layout'
import type { Placed } from './Layout'
import { BRAND, LOOKS, WATER } from './Look'
import type { Look } from './Look'
import { Mesher, ring } from './Mesher'
import type { Point } from './Mesher'
import type { Models } from './Models'
import { DECK } from './Path'
import type { Frame, Path } from './Path'
import { COLS, HALF, LEVEL, PIECES, RING, ROWS, TILE, turnOf } from './Pieces'
import { prop } from './Props'
import type { PropName } from './Props'
import type { Theme } from './Tracks'

const STEP = 0.7 // spacing of the road's cross-sections (m)
const KERB = 0.52 // width (m)
const EDGE = HALF + KERB + 0.12 // edge of a bridge deck (m)
const MARGIN = 10 // grass beyond the board's tiles (m)
export const BOARD = { width: COLS * TILE, depth: ROWS * TILE, margin: MARGIN }

export const painted = new MeshLambertMaterial({ vertexColors: true })
const across = (f: Frame, d: number, up = 0): Point => [f.x + Math.cos(f.heading) * d, f.y + up, f.z + Math.sin(f.heading) * d]

/** Everything you can see of a track: road, bridges, plinth, start gantry and scenery. */
export class World {
  readonly group = new Group()
  readonly theme: Theme
  readonly look: Look
  /** Tall things the follow camera must not pass through. */
  readonly blockers: Box3[] = []
  private path: Path
  private lamps: Mesh<SphereGeometry, MeshBasicMaterial>[] = []
  private clouds = new Group()
  private owned: BufferGeometry[] = []
  private places = new Map<PropName | KitName, Matrix4[]>()

  /** `open` draws an unfinished track from the builder: no gantry lights or scenery near the open end. */
  constructor(path: Path, theme: Theme, models: Models, { open = false } = {}) {
    this.path = path; this.theme = theme; this.look = LOOKS[theme]
    const m = new Mesher()
    this.plinth(m)
    path.routes.forEach((_, lane) => this.road(m, lane, open && !lane))
    this.pillars(m)
    this.start(m)
    const geometry = m.geometry(), mesh = new Mesh(geometry, painted)
    this.owned.push(geometry); mesh.castShadow = mesh.receiveShadow = true
    this.group.add(mesh)
    this.scenery(open)
    for (const [name, matrices] of this.places) {
      const model = models.get(name as KitName) ?? prop(name as PropName), many = new InstancedMesh(model, painted, matrices.length)
      matrices.forEach((matrix, i) => many.setMatrixAt(i, matrix))
      const cloud = name.startsWith('cloud')
      many.castShadow = !cloud; many.receiveShadow = true
      many.computeBoundingSphere();
      (cloud ? this.clouds : this.group).add(many)
    }
    this.group.add(this.clouds)
  }

  /** One light that casts shadows, fitted to the board. */
  static lights(theme: Theme) {
    const lights = new Group(), look = LOOKS[theme], sun = new DirectionalLight(look.sun, 2.5)
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.intensity = 0.62
    World.aim(sun)
    lights.add(sun, sun.target, new HemisphereLight('#e4fbff', theme === 'rally' ? '#d8a878' : '#b4c6dc', 1.75))
    return lights
  }
  /** Spread the shadows over the whole board, or gather them round one place for a crisper edge. */
  static aim(sun: DirectionalLight, at?: Vector3) {
    const size = at ? 42 : 78, camera = sun.shadow.camera, texel = 2 * size / 2048 * 8
    // Move in whole steps, or the edges crawl.
    const x = at ? Math.round(at.x / texel) * texel : BOARD.width / 2, z = at ? Math.round(at.z / texel) * texel : BOARD.depth / 2
    sun.target.position.set(x, 0, z); sun.position.set(x - 46, 88, z + 40)
    if (camera.right !== size) { Object.assign(camera, { left: -size, right: size, top: size * (at ? 1 : 0.86), bottom: -size * (at ? 1 : 0.86), near: 10, far: 220 }); camera.updateProjectionMatrix() }
  }
  static sky(theme: Theme) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, [top, low] = LOOKS[theme].sky
    canvas.width = 4; canvas.height = 256
    const wash = ctx.createLinearGradient(0, 0, 0, 256)
    wash.addColorStop(0, top); wash.addColorStop(0.75, low); wash.addColorStop(1, low)
    ctx.fillStyle = wash; ctx.fillRect(0, 0, 4, 256)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    return texture
  }

  /** The moulded toy base, with the two-tone lip from the track-select artwork. */
  private plinth(m: Mesher) {
    const { grass, lip } = this.look, outline = (y: number, inset = 0): Point[] => {
      const points: Point[] = [], r = 9, x0 = -MARGIN + inset, z0 = -MARGIN + inset, x1 = BOARD.width + MARGIN - inset, z1 = BOARD.depth + MARGIN - inset
      for (const [cx, cz, from] of [[x1 - r, z0 + r, 0], [x0 + r, z0 + r, 1], [x0 + r, z1 - r, 2], [x1 - r, z1 - r, 3]])
        for (let i = 0; i <= 6; i++) { const a = (from + i / 6) * Math.PI / 2; points.push([cx + Math.cos(a) * r, y, cz - Math.sin(a) * r]) }
      return points
    }
    const layers: [number, number, string][] = [[-0.07, 0, lip], [-1.1, 0, '#fff7d3'], [-1.5, 0.15, '#092857'], [-2.8, 0.15, '#2271bb'], [-3.2, 0.15, '#17356a'], [-4.2, 0.5, '']]
    layers.slice(0, -1).forEach(([y, inset, hex], i) => m.band(outline(layers[i + 1][0], layers[i + 1][1]), outline(y, inset), () => hex))
    m.cap(outline(-0.07), grass[0]); m.cap(outline(-4.2, 0.5).reverse(), '#091b45')
    for (let x = -1; x <= COLS; x++) for (let z = -1; z <= ROWS; z++) {
      if ((x + z) % 2 || ((x < 0 || x === COLS) && (z < 0 || z === ROWS))) continue
      const a = x * TILE, b = z * TILE, y = -0.055
      m.quad([a, y, b + TILE], [a + TILE, y, b + TILE], [a + TILE, y, b], [a, y, b], grass[1])
    }
  }

  /** Is this point on some other stretch of road at the same height? */
  private shared(lane: number, s: number, [x, y, z]: Point, margin: number) {
    const { path } = this, route = path.routes[lane], loop = route.length
    return path.onRoad(x, y, z, lane, margin) || path.near(route, x, y, z, margin, run => {
      const gap = Math.max(run.s - s, s - run.s - run.length)
      return gap < 9 || (!lane && Math.max(run.s - s + loop, s - loop - run.s - run.length) < 9 && s > loop / 2) || (!lane && Math.max(run.s - loop - s, s - run.s - run.length + loop) < 9 && s < loop / 2)
    })
  }

  private road(m: Mesher, lane: number, open: boolean) {
    const { look, path } = this, route = path.routes[lane], count = Math.max(4, Math.round(route.length / STEP / 4) * 4), step = route.length / count
    const frames = Array.from({ length: count + 1 }, (_, i) => route.at(Math.min(route.length - 1e-6, i * step)))
    if (!lane && !open) frames[count] = { ...frames[0] }
    const margin = lane ? 0.6 : -0.02
    // Kerbs open where another road joins or crosses.
    const closed = [-1, 1].map(side => frames.slice(0, -1).map((f, i) => {
      const g = frames[i + 1], a = across(f, side * (HALF + 0.25)), b = across(g, side * (HALF + 0.25))
      return !this.shared(lane, (i + 0.5) * step, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], margin)
    }))
    for (let i = 0; i < count; i++) {
      const f = frames[i], g = frames[i + 1], s = (i + 0.5) * step, strip = (from: number, to: number, hex: string, up = 0) =>
        m.quad(across(f, from, up), across(f, to, up), across(g, to, up), across(g, from, up), hex)
      const wet = f.feature === 'water', shore = wet && (frames[i - 1]?.feature !== 'water' || g.feature !== 'water')
      const special = f.feature === 'bump' ? look.bump : shore ? WATER.foam : wet ? WATER.deep : undefined
      strip(-HALF + 0.34, HALF - 0.34, special ?? look.road)
      if (wet && !shore) for (const d of [[-2.7, 0.9], [-1.2, 2.1], [-2.1, 0.2]][i % 3]) {
        const end = { ...f, x: f.x + (g.x - f.x) * 0.25, z: f.z + (g.z - f.z) * 0.25 }
        m.quad(across(f, d, 0.012), across(f, d + 1.1, 0.012), across(end, d + 1.1, 0.012), across(end, d, 0.012), WATER.ripple)
      }
      for (const side of [-1, 1]) {
        const hex = special ?? (this.shared(lane, s, across(f, side * (HALF - 0.17)), -0.2) ? look.road : look.shoulder)
        if (side < 0) strip(-HALF - 0.02, -HALF + 0.34, hex); else strip(HALF - 0.34, HALF + 0.02, hex)
      }
      if (look.dash && !special && Math.floor(i / 3) % 2 === 0 && !this.shared(lane, s, across(f, 0), 0.4)) strip(-0.07, 0.07, look.dash, 0.012)
      const raised = f.y > 0.02 || g.y > 0.02
      const under = (y: number) => (Math.min(f.piece.level, f.piece.level + PIECES[f.piece.name].rise) > 0 ? y - DECK : -0.06)
      ;[-1, 1].forEach((side, j) => {
        if (!closed[j][i]) return
        const hex = look.kerb[Math.floor(i / 2) % 2], h = raised ? 0.34 : 0.2, D = (d: number) => side * d
        const face = (a: Point, b: Point, c: Point, d: Point, colour: string) => (side > 0 ? m.quad(a, b, c, d, colour) : m.quad(d, c, b, a, colour))
        const [a, b, c, d] = [[HALF, 0], [HALF + 0.07, h], [HALF + KERB - 0.05, h], [HALF + KERB, -0.06]]
        for (const [p, q] of [[a, b], [b, c], [c, d]]) face(across(f, D(p[0]), p[1]), across(f, D(q[0]), q[1]), across(g, D(q[0]), q[1]), across(g, D(p[0]), p[1]), hex)
        for (const [at, next, flip] of [[f, closed[j][i - 1] ?? (!lane && !open), 1], [g, closed[j][i + 1] ?? (!lane && !open), -1]] as const) if (!next) {
          const points = [a, b, c, d].map(([o, u]) => across(at, D(o), u))
          m.cap(flip * side > 0 ? points.reverse() : points, hex)
        }
        if (!raised) return
        const [top, wall] = look.deck
        face(across(f, D(HALF + KERB - 0.02), 0.02), across(f, D(EDGE), 0.02), across(g, D(EDGE), 0.02), across(g, D(HALF + KERB - 0.02), 0.02), top)
        const lo = under(f.y), hi = under(g.y), low = (at: Frame, y: number): Point => { const p = across(at, D(EDGE)); return [p[0], y, p[2]] }
        face(across(f, D(EDGE), 0.02), low(f, lo), low(g, hi), across(g, D(EDGE), 0.02), wall)
      })
      if (!raised) continue
      const wall = look.deck[1], lo = under(f.y), hi = under(g.y), at = (frame: Frame, d: number, y: number): Point => { const p = across(frame, d); return [p[0], y, p[2]] }
      if (lo > 0) m.quad(at(f, EDGE, lo), at(f, -EDGE, lo), at(g, -EDGE, hi), at(g, EDGE, hi), wall)
      // The end of an embankment, where a ramp from the ground meets a deck.
      const next = frames[i + 1].piece !== f.piece || i + 1 === count ? g : null, before = i && frames[i - 1].piece !== f.piece ? f : null
      for (const end of [next, before]) if (end && lo < 0 && end.y > 1) {
        const A = at(end, -EDGE, -0.06), B = at(end, EDGE, -0.06), C = at(end, EDGE, end.y - 0.02), E = at(end, -EDGE, end.y - 0.02)
        m.quad(A, B, C, E, wall); m.quad(E, C, B, A, wall)
      }
    }
    if (open) for (const end of [frames[count]]) this.capEnd(m, end)
    for (const piece of this.path.layout.pieces[lane]) if (piece.name[0] === 'O') this.roundabout(m, piece)
  }
  /** The glowing arrow on the open end of a track in the builder. */
  private capEnd(m: Mesher, f: Frame) {
    const at = (d: number, s: number, up: number): Point => { const p = across(f, d, up); return [p[0] + Math.sin(f.heading) * s, p[1], p[2] - Math.cos(f.heading) * s] }
    m.cap(ring(...at(0, 3.4, 0.1), 3.1, 20), BRAND.navy); m.cap(ring(...at(0, 3.4, 0.14), 2.7, 20), BRAND.yellow)
    m.cap([at(-1.5, 2.2, 0.2), at(0, 2.9, 0.2), at(0, 5.3, 0.2)], BRAND.navy); m.cap([at(0, 2.9, 0.2), at(1.5, 2.2, 0.2), at(0, 5.3, 0.2)], BRAND.navy)
  }

  /** The rest of the ring road, and the island. */
  private roundabout(m: Mesher, piece: Placed) {
    const { look, path } = this, [fx, fz] = FORWARD[piece.h], [ox, oz] = path.layout.offset, x = (piece.x + fx + ox + 0.5) * TILE, z = (piece.z + fz + oz + 0.5) * TILE
    const y = piece.level * LEVEL, n = 72, inner = RING * TILE - HALF, outer = RING * TILE + HALF
    const [a, b, c, d] = [inner, inner + 0.34, outer - 0.34, outer].map(r => ring(x, y - 0.012, z, r, n))
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      m.quad(b[i], c[i], c[j], b[j], look.road); m.quad(a[i], b[i], b[j], a[j], look.shoulder); m.quad(c[i], d[i], d[j], c[j], look.shoulder)
      const angle = (i + 0.5) / n * 2 * Math.PI, hex = look.kerb[Math.floor(i / 2) % 2]
      for (const [r, way] of [[inner - 0.26, -1], [outer + 0.26, 1]]) {
        const px = x + Math.cos(angle) * r, pz = z - Math.sin(angle) * r
        if (path.near(path.routes[piece.lane], px, y, pz, 0.7)) continue
        m.box(px, y - 0.06, pz, 2 * Math.PI * r / n + 0.06, 0.26, KERB, hex, -angle + (way > 0 ? Math.PI / 2 : -Math.PI / 2))
      }
    }
    m.band(ring(x, y - 0.06, z, inner - 0.5, 24), ring(x, y + 0.3, z, inner - 0.7, 24), () => look.lip); m.cap(ring(x, y + 0.3, z, inner - 0.7, 24), look.grass[0])
    this.put('tree-round', x, z, 0, 0.85, y + 0.3)
  }

  /** Columns under the decks: one wide one where the ground is clear, or a slim pair beside a road below. */
  private pillars(m: Mesher) {
    const { path } = this, [top, side] = this.look.deck, face: [string, string, string] = [top, side, top], done = new Set<string>()
    path.routes.forEach((route, lane) => {
      for (let s = TILE / 2; s < route.length; s += TILE) {
        const f = route.at(s), low = Math.min(f.piece.level, f.piece.level + PIECES[f.piece.name].rise), key = `${Math.floor(f.x / TILE)},${Math.floor(f.z / TILE)},${low}`
        if (!low || done.has(key)) continue
        done.add(key)
        const under = f.y - DECK - 0.05, ground = -0.06
        const clear = (x: number, z: number, margin: number) => [0, 1].every(level => level * LEVEL >= f.y - 1 || !path.routes.some(r => path.near(r, x, level * LEVEL + 0.1, z, margin)))
        if (clear(f.x, f.z, 1.6)) {
          m.box(f.x, ground, f.z, 1.7, under - 1, 1.7, face, f.heading); m.box(f.x, ground, f.z, 2.3, 0.5, 2.3, face, f.heading)
          const cap = (w: number, d: number, y: number): Point[] => [[w, d], [-w, d], [-w, -d], [w, -d]].map(([a, b]) => { const c = Math.cos(f.heading), k = Math.sin(f.heading); return [f.x + a * c + b * k, y, f.z + a * k - b * c] })
          m.band(cap(0.85, 0.85, under - 1.1), cap(2.6, 1.1, under - 0.35), i => (i % 2 ? side : top)); m.band(cap(2.6, 1.1, under - 0.35), cap(2.6, 1.1, under + 0.05), i => (i % 2 ? side : top))
        } else for (const d of [-EDGE + 0.05, EDGE - 0.05]) {
          const [x, , z] = across(f, d)
          if (clear(x, z, KERB + 0.28)) m.box(x, ground, z, 0.55, under - ground + 0.1, 0.55, face, f.heading)
        }
      }
      void lane
    })
  }

  /** The chequered line, grid boxes and gantry. */
  private start(m: Mesher) {
    const { path } = this, f = path.at(0, LINE), at = (d: number, s: number, up = 0.02): Point => [f.x + d, f.y + up, f.z - s] // the grid always heads north
    const n = 10, size = (2 * HALF) / n
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const d = -HALF + i * size, s = (j - 1.5) * size; m.quad(at(d, s), at(d + size, s), at(d + size, s + size), at(d, s + size), (i + j) % 2 ? '#fefbf0' : '#111e34') }
    for (let i = 0; i < 6; i++) {
      const slot = gridSlot(i), s = slot.s - LINE + CAR.halfLength + 0.25, wide = CAR.halfWidth + 0.18, mark = (d: number, w: number, from: number, to: number) => m.quad(at(slot.d + d - w / 2, from), at(slot.d + d + w / 2, from), at(slot.d + d + w / 2, to), at(slot.d + d - w / 2, to), '#fff8e3')
      mark(0, 2 * wide + 0.12, s, s + 0.12); mark(-wide, 0.12, s - 0.8, s); mark(wide, 0.12, s - 0.8, s)
    }
    const z = f.z - 1.6
    this.put('gantry', f.x, z)
    for (let i = -2; i <= 2; i++) for (const side of [-1, 1]) {
      const lamp = new Mesh(new SphereGeometry(0.29, 12, 8), new MeshBasicMaterial({ color: '#39121a' }))
      lamp.position.set(f.x + i, 5.19, z + side * 0.5); lamp.scale.z = 0.4 // in the gantry's sockets
      this.lamps.push(lamp); this.group.add(lamp); this.owned.push(lamp.geometry)
    }
  }
  /** Red lights come on in turn, then all go green. 0 = off, 1 to 3 = counting, 4 = go. */
  signal(stage: number) {
    this.lamps.forEach((lamp, i) => {
      const column = Math.floor(i / 2), on = stage === 4 || (stage === 1 && column === 2) || (stage === 2 && column >= 1 && column <= 3) || stage === 3
      lamp.material.color.set(!on ? '#39121a' : stage === 4 ? '#49ff6a' : '#ff2a1c')
    })
  }

  private put(name: PropName | KitName, x: number, z: number, turn = 0, scale = 1, y = -0.06) {
    const list = this.places.get(name) ?? []
    this.places.set(name, list)
    list.push(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn), new Vector3(scale, scale, scale)))
  }

  private scenery(open: boolean) {
    const { path, theme } = this, random = seeded(path.layout.cells.length * 977 + path.layout.pieces[0].length * 31 + theme.length), pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]
    const used = new Set<string>(), free = (x: number, z: number) => !used.has(x + ',' + z) && !path.cellsAt(x, z).length && this.boardCorner(x, z)
    /** Turn a prop's front (+z) towards the road next to it. */
    const facing = (x: number, z: number) => {
      const sides = FORWARD.filter(([dx, dz]) => path.cellsAt(x + dx, z + dz).some(c => c.lo === 0)), [dx, dz] = sides.length ? pick(sides) : [0, 1]
      return { road: sides.length > 0, turn: Math.atan2(dx, dz) }
    }
    const block = (x: number, z: number, height: number, half = 3.4) => this.blockers.push(new Box3(new Vector3(x - half, 0, z - half), new Vector3(x + half, height, z + half)))
    this.signs(used)
    const start = path.at(0, 8), gx = Math.floor(start.x / TILE), gz = Math.floor(start.z / TILE)
    if (theme === 'circuit') for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = gx + side, z = gz - 1 + i
      if (!free(x, z)) continue
      used.add(x + ',' + z)
      const px = (x + 0.5) * TILE, pz = (z + 0.5) * TILE, turn = side < 0 ? Math.PI / 2 : -Math.PI / 2
      this.put(side < 0 ? 'grandstand' : i === 1 ? 'pitsOffice' : 'pitsGarage', px + side * 0.3, pz, turn, 0.92)
      block(px, pz, side < 0 ? 6 : 5, 3.8)
    }
    for (let x = -1; x <= COLS; x++) for (let z = -1; z <= ROWS; z++) {
      if (!free(x, z)) continue
      const edge = x < 0 || z < 0 || x === COLS || z === ROWS, cx = (x + 0.5) * TILE, cz = (z + 0.5) * TILE, { road, turn } = facing(x, z), roll = random()
      const scatter = (names: readonly (PropName | KitName)[], count: number, spread = 2.6, low = 0.75, high = 1.15) => {
        for (let i = 0; i < count; i++) { const a = random() * 7 + i * 2.4, r = (count > 1 ? 0.45 + 0.55 * random() : random()) * spread; this.put(pick(names), cx + Math.cos(a) * r, cz + Math.sin(a) * r, random() * 6.28, low + random() * (high - low)) }
      }
      if (open) { if (edge) scatter(theme === 'rally' ? ['pine-autumn', 'pine'] : ['pine'], random() < 0.6 ? 1 : 2, 2.2, 0.8, 1.1); continue }
      if (edge) { if (roll < 0.62) scatter(theme === 'street' ? ['pine', 'tree-round', 'bush'] : theme === 'rally' ? ['pine-autumn', 'pine', 'rock', 'bushAmber'] : ['pine', 'pine', 'bush'], 1 + Math.floor(random() * 2), 2.2, 0.7, 1); continue }
      if (theme === 'street') {
        // Keep the road in sight from above: nothing tall just south of it.
        const behind = [1, 2].find(n => path.cellsAt(x, z - n).length)
        if (roll < 0.46 && behind !== 1) {
          const tall = !behind && (!road || random() < 0.45), name = tall ? pick(['flats-red', 'flats-blue', 'tower-teal'] as const) : pick(['shop-red', 'shop-blue', 'shop-yellow'] as const)
          this.put(name, cx, cz, turn); block(cx, cz, tall ? 14 : 6)
        } else { scatter(['tree-round', 'pine', 'bush'], 2 + Math.floor(random() * 3)); if (road && random() < 0.5) this.put('street-lamp', cx + Math.sin(turn) * 3, cz + Math.cos(turn) * 3, turn) }
        if (road && random() < 0.16) this.put(pick(['dumpster', 'construction-barrier']), cx - Math.sin(turn) * 3.3 + Math.cos(turn) * 3, cz - Math.cos(turn) * 3.3 - Math.sin(turn) * 3, turn, 0.8)
      } else if (theme === 'rally') {
        if (roll < 0.09) { this.put('mesa', cx, cz, random() * 6, 0.85 + random() * 0.4); block(cx, cz, 5.5, 2.6) }
        else if (roll < 0.17 && road) { this.put('marquee', cx, cz, turn, 0.95); block(cx, cz, 5, 3) }
        else if (roll < 0.27 && road) { this.put('hay-bales', cx + Math.sin(turn) * 1.8, cz + Math.cos(turn) * 1.8, turn); scatter(['bushAmber', 'rock'], 2) }
        else scatter(['pine-autumn', 'pine-autumn', 'pine', 'rock', 'bushAmber'], 3 + Math.floor(random() * 3))
      } else {
        if (roll < 0.1 && road) { this.put('grandstand', cx, cz, turn, 0.95); block(cx, cz, 6, 3.7) }
        else if (roll < 0.18 && road) { this.put('billboard', cx, cz, turn, 0.8); scatter(['bush', 'pine'], 2) }
        else if (roll < 0.205) { this.put('marquee', cx, cz, turn, 0.95); block(cx, cz, 5, 3) }
        else if (roll < 0.29 && road) for (let i = -1; i <= 1; i++) this.put(pick(['flagCheckers', 'flagRed', 'flagGreen']), cx + Math.sin(turn) * 2 + Math.cos(turn) * i * 2.2, cz + Math.cos(turn) * 2 - Math.sin(turn) * i * 2.2, turn, 0.75)
        else scatter(['pine', 'pine', 'pine', 'bush'], 2 + Math.floor(random() * 3))
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * (i / 11) + (i % 3) * 0.06, r = 96 + random() * 50
      this.put(i % 2 ? 'cloud-a' : 'cloud-b', BOARD.width / 2 + Math.cos(a) * r * 1.15, BOARD.depth / 2 - Math.sin(a) * r, random() * 6, 1.1 + random() * 1.5, -16 + random() * 44)
    }
  }
  private boardCorner(x: number, z: number) { return !((x < 0 || x === COLS) && (z < 0 || z === ROWS)) }

  /** Arrow boards facing the driver at ground-level corners, and a sign where the road splits. */
  private signs(used: Set<string>) {
    const { path } = this, clear = (x: number, z: number) => !path.onRoad(x, 0, z, -1, 1.1) && x > -MARGIN + 2 && z > -MARGIN + 2 && x < BOARD.width + MARGIN - 2 && z < BOARD.depth + MARGIN - 2
    path.routes.forEach(route => {
      let last: Placed | undefined
      for (const run of route.runs) {
        const { piece } = run, way = turnOf(piece.name)
        if (!way || piece === last || piece.level) continue
        last = piece
        const reach = 1 / Math.abs(run.k) + HALF + 1.5, x = run.x + Math.sin(run.heading) * reach, z = run.z - Math.cos(run.heading) * reach
        if (!clear(x, z)) continue
        this.put(way < 0 ? 'arrow-left' : 'arrow-right', x, z, -run.heading, 1.15)
        const tile = Math.floor(x / TILE) + ',' + Math.floor(z / TILE)
        if (piece.name[1] === '1') { used.add(tile); this.put(this.theme === 'rally' ? 'hay-bales' : 'tyre-stack', x + Math.cos(run.heading) * way * -3.3, z + Math.sin(run.heading) * way * -3.3, -run.heading) }
      }
    })
    for (const fork of path.forks) for (let s = 4; s < 40; s += 0.5) {
      const a = path.at(0, fork.from + s), b = path.at(fork.lane, Math.min(s, path.routes[fork.lane].length)), gap = Math.hypot(a.x - b.x, a.z - b.z)
      if (gap < 2 * HALF + 3.4) continue
      const from = path.at(0, fork.from), y = Math.max(a.y, b.y)
      this.put('fork', (a.x + b.x) / 2, (a.z + b.z) / 2, -from.heading, 1, y - 0.06)
      break
    }
  }

  /** No clouds: the menus have a sky of their own. */
  clear() { this.clouds.visible = false }
  update(time: number) { this.clouds.position.x = Math.sin(time * 0.02) * 8 }

  dispose() {
    this.group.removeFromParent()
    for (const geometry of this.owned) geometry.dispose()
    this.group.traverse(node => { if (node instanceof InstancedMesh) node.dispose() })
  }
}
