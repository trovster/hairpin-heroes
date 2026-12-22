import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial } from 'three'
import type { Object3D } from 'three'

export const SKID = {
  quads: 3000, // ring buffer size: the oldest marks are overwritten
  halfWidth: 0.12, // half the width of a tyre mark (m)
  step: 0.3, // minimum distance between samples (m)
  lift: 0.03, // height above the ground along its normal (m)
}
interface Trail { x: number; y: number; z: number; ax: number; ay: number; az: number; bx: number; by: number; bz: number }

/** One ring-buffer mesh of tyre marks that lie on the deck the car is on. Never touches the simulation. */
export class SkidMarks {
  private mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  private positions = new Float32Array(SKID.quads * 12)
  private colors = new Float32Array(SKID.quads * 16)
  private next = 0
  private dirty = false
  private trails = new Map<number, Trail>()

  private color: readonly number[]

  /** `color` is the theme's rgba: near-black rubber on tarmac, a darker rut on dirt. */
  constructor(scene: Object3D, color: readonly number[]) {
    this.color = color
    const indices: number[] = []
    for (let q = 0; q < SKID.quads; q++) indices.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3)
    const geometry = new BufferGeometry()
    geometry.setIndex(indices)
    geometry.setAttribute('position',new BufferAttribute(this.positions,3))
    geometry.setAttribute('color',new BufferAttribute(this.colors,4))
    this.mesh = new Mesh(geometry, new MeshBasicMaterial({side:DoubleSide,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }

  /** Call every frame per wheel with its ground contact; `on` while it is sliding on the ground. */
  mark(key: number, point: { x: number; y: number; z: number }, normal: { x: number; y: number; z: number }, on: boolean, strength = 1) {
    const prev = this.trails.get(key)
    if (!on) { this.trails.delete(key); return }
    const x = point.x + normal.x * SKID.lift, y = point.y + normal.y * SKID.lift, z = point.z + normal.z * SKID.lift
    if (!prev) { this.trails.set(key, { x, y, z, ax: x, ay: y, az: z, bx: x, by: y, bz: z }); return }
    const dx = x - prev.x, dy = y - prev.y, dz = z - prev.z, d2 = dx * dx + dy * dy + dz * dz
    if (d2 < SKID.step ** 2) return
    if (d2 > 36) { this.trails.delete(key); return } // teleport or reset: start a new line
    // The mark's width runs across the direction of travel, in the ground plane: normal x direction.
    let sx = normal.y * dz - normal.z * dy, sy = normal.z * dx - normal.x * dz, sz = normal.x * dy - normal.y * dx
    const k = SKID.halfWidth / Math.hypot(sx, sy, sz)
    sx *= k; sy *= k; sz *= k
    const ax = x - sx, ay = y - sy, az = z - sz, bx = x + sx, by = y + sy, bz = z + sz
    if (prev.ax === prev.x) { prev.ax = prev.x - sx; prev.ay = prev.y - sy; prev.az = prev.z - sz; prev.bx = prev.x + sx; prev.by = prev.y + sy; prev.bz = prev.z + sz }
    this.positions.set([prev.ax, prev.ay, prev.az, prev.bx, prev.by, prev.bz, bx, by, bz, ax, ay, az], this.next * 12)
    const [r, g, b, a] = this.color
    for (let i = 0; i < 4; i++) this.colors.set([r, g, b, a * strength], this.next * 16 + i * 4)
    this.next = (this.next + 1) % SKID.quads
    this.dirty = true
    prev.x = x; prev.y = y; prev.z = z; prev.ax = ax; prev.ay = ay; prev.az = az; prev.bx = bx; prev.by = by; prev.bz = bz
  }

  /** Upload new marks once per frame. */
  flush() {
    if (!this.dirty) return
    this.mesh.geometry.attributes.position.needsUpdate = true
    this.mesh.geometry.attributes.color.needsUpdate = true
    this.dirty = false
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose(); this.mesh.geometry.dispose() }
}
