import { DirectionalLight, Group, HemisphereLight, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial } from 'three'
import { load } from '../track/Models'
import { CarModel } from './CarModel'

/** The car on a slowly turning platform. The workshop behind it is a picture on the page (`.workshop`). */
export class Garage {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(32, 1, 0.1, 120)
  private car: CarModel
  private table = new Group()

  constructor(hex: string) {
    this.car = new CarModel(hex); this.car.root.scale.setScalar(1)
    this.table.add(this.car.root); this.table.rotation.y = 2.55
    void load('brand/podium').then(podium => {
      podium.scale.set(0.74, 1, 0.74)
      podium.traverse(node => { node.receiveShadow = node.castShadow = true })
      this.table.add(podium)
    })
    const floor = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ color: '#04275e', opacity: 0.38 }))
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.5; floor.receiveShadow = true
    const sun = new DirectionalLight('#fff4e0', 2.9)
    sun.position.set(-5, 9, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 })
    const rim = new DirectionalLight('#7fe6ff', 1.6)
    rim.position.set(6, 4, -8)
    this.scene.add(this.table, floor, sun, rim, new HemisphereLight('#d9f4ff', '#2a7fd0', 1.6))
  }
  colour(hex: string) { this.car.colour(hex) }
  resize(width: number, height: number) {
    const c = this.camera, aspect = width / height
    c.aspect = aspect
    // Beside the paint box on wide screens, above it on tall ones.
    const [across, up] = aspect > 1 ? [0.15, 0.02] : [0, 0.17], reach = aspect > 1 ? 9.6 : 6.4 / Math.max(0.42, aspect) + 1.6
    c.position.set(0.3, 2.3, reach); c.lookAt(0, 0.95, 0)
    c.setViewOffset(width, height, -across * width, up * height, width, height)
    c.updateProjectionMatrix()
  }
  update(dt: number) { this.table.rotation.y += dt * 0.32 }
}
