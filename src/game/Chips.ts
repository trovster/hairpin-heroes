import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, TetrahedronGeometry, Vector3 } from 'three'
import type { Object3D } from 'three'

const COUNT = 90
interface Chip { p: Vector3; v: Vector3; spin: number; life: number; size: number }

/** Little faceted chips thrown up by sliding tyres, as in the key art. */
export class Chips {
  private mesh: InstancedMesh
  private chips: Chip[] = Array.from({ length: COUNT }, () => ({ p: new Vector3(), v: new Vector3(), spin: 0, life: 0, size: 0 }))
  private next = 0
  private matrix = new Matrix4()
  private turn = new Quaternion()

  constructor(scene: Object3D, colours: string[]) {
    this.mesh = new InstancedMesh(new TetrahedronGeometry(1), new MeshLambertMaterial(), COUNT)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.frustumCulled = false
    const none = new Matrix4().makeScale(0, 0, 0)
    for (let i = 0; i < COUNT; i++) { this.mesh.setColorAt(i, new Color(colours[i % colours.length])); this.mesh.setMatrixAt(i, none) }
    scene.add(this.mesh)
  }
  throw(x: number, y: number, z: number, vx: number, vz: number, size = 0.1) {
    const chip = this.chips[this.next]
    this.next = (this.next + 1) % COUNT
    chip.p.set(x, y + 0.08, z); chip.v.set(vx * 0.3 + (Math.random() - 0.5) * 3, 1.6 + Math.random() * 2.4, vz * 0.3 + (Math.random() - 0.5) * 3)
    chip.life = 0.35 + Math.random() * 0.3; chip.size = size * (0.6 + Math.random() * 0.8); chip.spin = Math.random() * 6
  }
  update(dt: number) {
    const axis = new Vector3(0.6, 0.7, 0.4).normalize()
    this.chips.forEach((chip, i) => {
      chip.life -= dt; chip.v.y -= 11 * dt; chip.p.addScaledVector(chip.v, dt); chip.spin += dt * 14
      const size = chip.life > 0 ? chip.size * Math.min(1, chip.life * 6) : 0
      this.mesh.setMatrixAt(i, this.matrix.compose(chip.p, this.turn.setFromAxisAngle(axis, chip.spin), new Vector3(size, size, size)))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as MeshLambertMaterial).dispose(); this.mesh.dispose() }
}
