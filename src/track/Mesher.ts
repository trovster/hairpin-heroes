import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three'

export type Point = [number, number, number]
const cache = new Map<string, Color>()
const linear = (hex: string) => { let c = cache.get(hex); if (!c) cache.set(hex, c = new Color(hex)); return c }

/** Collects flat-shaded, vertex-coloured faces into one geometry, so a whole track is a single draw call. */
export class Mesher {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []

  tri(a: Point, b: Point, c: Point, hex: string) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z)
    if (l < 1e-7) return
    const { r, g, b: blue } = linear(hex)
    this.positions.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) { this.normals.push(x / l, y / l, z / l); this.colors.push(r, g, blue) }
  }
  /** Corners anticlockwise as seen from the front. */
  quad(a: Point, b: Point, c: Point, d: Point, hex: string) { this.tri(a, b, c, hex); this.tri(a, c, d, hex) }

  /** A box standing on y, turned clockwise from north. Colours: one, or [top, sides, front and back]. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, colour: string | [string, string, string], heading = 0) {
    const [top, side, front] = typeof colour === 'string' ? [colour, colour, colour] : colour
    const c = Math.cos(heading), s = Math.sin(heading), at = (r: number, u: number, b: number): Point => [x + (r * c - b * s) * 1, y + u, z + r * s + b * c]
    const W = w / 2, D = d / 2
    const [a, b, e, f] = [at(-W, 0, D), at(W, 0, D), at(W, 0, -D), at(-W, 0, -D)], [A, B, E, F] = [at(-W, h, D), at(W, h, D), at(W, h, -D), at(-W, h, -D)]
    this.quad(A, B, E, F, top); this.quad(f, e, b, a, side)
    this.quad(a, b, B, A, front); this.quad(e, f, F, E, front)
    this.quad(b, e, E, B, side); this.quad(f, a, A, F, side)
  }

  /** A band between two rings of points (a prism, a cone or a tyre). Rings run anticlockwise seen from above. */
  band(lower: Point[], upper: Point[], colour: (i: number) => string) {
    lower.forEach((p, i) => { const j = (i + 1) % lower.length; this.quad(p, lower[j], upper[j], upper[i], colour(i)) })
  }
  cap(ring: Point[], hex: string) { for (let i = 1; i + 1 < ring.length; i++) this.tri(ring[0], ring[i], ring[i + 1], hex) }

  /** Bake another geometry in, keeping its colours. */
  add(source: BufferGeometry, matrix: Matrix4) {
    const g = source.index ? source.toNonIndexed() : source, p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, v = new Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix); this.positions.push(v.x, v.y, v.z)
      v.fromBufferAttribute(n, i).transformDirection(matrix); this.normals.push(v.x, v.y, v.z)
      this.colors.push(c.getX(i), c.getY(i), c.getZ(i))
    }
  }
  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3))
    return g
  }
}

/** A ring of points round (x, z), anticlockwise from above. */
export const ring = (x: number, y: number, z: number, radius: number, sides: number, turn = 0): Point[] =>
  Array.from({ length: sides }, (_, i) => { const a = (i / sides) * 2 * Math.PI + turn; return [x + Math.cos(a) * radius, y, z - Math.sin(a) * radius] })
