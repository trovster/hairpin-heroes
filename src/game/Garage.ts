import { Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Scene } from 'three'
import { Mesher, ring } from '../track/Mesher'
import type { Point } from '../track/Mesher'
import { CarModel } from './CarModel'

/** The workshop from the brand's garage picture, with the car on a slowly turning platform. */
export class Garage {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(32, 1, 0.1, 120)
  private car: CarModel
  private table = new Group()
  /** Where the car sits in the frame: 0 = centre, positive = to the right (share of the width). */
  private shift: [number, number] = [0.13, 0]

  constructor(hex: string) {
    this.scene.background = new Color('#19c8ee')
    const m = new Mesher(), glow = new Mesher()
    const wall = '#1d86d8', post = '#1258b4', trim = '#e8f4ff'
    m.quad([-30, -0.5, 16], [30, -0.5, 16], [30, -0.5, -14], [-30, -0.5, -14], '#1478cf')
    for (let x = -28; x < 30; x += 4) m.quad([x, -0.49, 16], [x + 0.06, -0.49, 16], [x + 0.06, -0.49, -14], [x, -0.49, -14], '#0f69bd')
    // Back wall, with the big door open to the sky.
    m.box(-15, -0.5, -9, 22, 12, 0.5, wall); m.box(17, -0.5, -9, 10, 12, 0.5, wall); m.box(4, 6.4, -9, 17, 5, 0.6, '#1766c2')
    for (let i = 0; i < 5; i++) m.box(4, 6.4 + i * 0.42, -8.5 + i * 0.1, 16.4, 0.34, 0.4, i % 2 ? '#3f9fe8' : '#2f8bdc')
    for (const x of [-12.5, -4.4, 12.4]) { m.box(x, -0.5, -8.3, 1.3, 12, 1.1, post); m.box(x, 2.6, -8.28, 1.34, 0.8, 1.14, trim); m.box(x, 1.8, -8.28, 1.34, 0.8, 1.14, '#2f8bdc') }
    // Lockers and tool chests.
    const chest = (x: number, w: number, h: number, z = -6.8) => {
      m.box(x, -0.5, z, w, h, 1.5, ['#3f8df0', '#1448a8', '#1c5fd0'])
      const rows = Math.round(h / 0.62)
      for (let i = 0; i < rows; i++) { m.box(x, -0.42 + i * (h / rows), z + 0.77, w - 0.18, h / rows - 0.1, 0.04, '#2a72e4'); m.box(x, -0.2 + i * (h / rows), z + 0.82, w * 0.6, 0.08, 0.06, trim) }
    }
    chest(-7.4, 2.3, 2.5); chest(-9.6, 2, 3.7); chest(14.2, 2.6, 2.8, -6); chest(-14.6, 2.4, 2.5)
    for (const [x, z, n] of [[-11.6, -5.8, 4], [-17, -5, 3]]) for (let i = 0; i < n; i++) {
      const low = ring(x, -0.5 + i * 0.55, z, 0.95, 12), high = ring(x, -0.02 + i * 0.55, z, 0.95, 12)
      m.band(low, high, j => (j % 2 ? '#23304f' : '#1b2643')); m.cap(high, '#2c3a5e'); m.cap(ring(x, 0 + i * 0.55, z, 0.5, 10), '#131b33')
    }
    // Rafters and strip lights.
    for (const z of [-6, -1]) { m.box(0, 9.3, z, 60, 0.45, 0.45, post); m.box(0, 7.9, z, 60, 0.35, 0.35, post); for (let x = -26; x < 28; x += 4) { m.box(x, 8, z, 0.28, 1.5, 0.28, post) } }
    for (const [x, z] of [[-5, -4], [4, -5], [11, -3], [-13, -4]]) { m.box(x, 7.62, z, 4.4, 0.2, 0.7, '#cfe6fb'); glow.box(x, 7.5, z, 4.1, 0.12, 0.5, '#ffffff') }
    const cloud = (x: number, y: number, s: number) => {
      const at = (r: number, h: number, sides = 7): Point[] => ring(x, y + h * s, -26, r * s, sides)
      glow.band(at(2.2, 0), at(1.7, 0.6), i => (i % 2 ? '#e4f6fb' : '#f6fcfd')); glow.band(at(1.7, 0.6), at(0.6, 1.2), i => (i % 2 ? '#ffffff' : '#f4fbfd')); glow.cap(at(0.6, 1.2), '#fff')
    }
    cloud(-1, 5.4, 0.9); cloud(10.5, 7, 1.35)
    const room = new Mesh(m.geometry(), new MeshLambertMaterial({ vertexColors: true }))
    const shine = new Mesh(glow.geometry(), new MeshBasicMaterial({ vertexColors: true }))
    room.receiveShadow = true
    for (const mesh of [room, shine]) { mesh.scale.set(0.8, 0.62, 0.8); mesh.position.y = -0.19 }
    this.scene.add(room, shine)

    // The turntable: grey top, glowing ring, navy base.
    const t = new Mesher(), light = new Mesher()
    t.cap(ring(0, 0, 0, 2.7, 56), '#dfe6ee'); t.band(ring(0, -0.1, 0, 2.8, 56), ring(0, 0, 0, 2.7, 56), () => '#f7fbff')
    light.band(ring(0, -0.24, 0, 2.78, 56), ring(0, -0.1, 0, 2.78, 56), () => '#27f3ff')
    t.band(ring(0, -0.5, 0, 2.9, 56), ring(0, -0.24, 0, 2.84, 56), i => (Math.floor(i / 7) % 2 ? '#123a86' : '#0d2b68'))
    const top = new Mesh(t.geometry(), new MeshLambertMaterial({ vertexColors: true }))
    top.receiveShadow = true
    this.car = new CarModel(hex)
    this.table.add(top, new Mesh(light.geometry(), new MeshBasicMaterial({ vertexColors: true })), this.car.root)
    this.table.rotation.y = 2.55
    const sun = new DirectionalLight('#fff4e0', 2.9)
    sun.position.set(-5, 9, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.02
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 })
    const rim = new DirectionalLight('#7fe6ff', 1.6)
    rim.position.set(6, 4, -8)
    this.scene.add(this.table, sun, rim, new HemisphereLight('#d9f4ff', '#2a7fd0', 1.6))
  }
  colour(hex: string) { this.car.colour(hex) }
  resize(width: number, height: number) {
    const c = this.camera, aspect = width / height
    c.aspect = aspect
    // Beside the paint box on wide screens, above it on tall ones.
    this.shift = aspect > 1 ? [0.15, 0.02] : [0, 0.17]
    const reach = aspect > 1 ? 9.6 : 6.4 / Math.max(0.42, aspect) + 1.6
    c.position.set(0.3, 2.3, reach); c.lookAt(0, 0.95, 0)
    c.setViewOffset(width, height, -this.shift[0] * width, this.shift[1] * height, width, height)
    c.updateProjectionMatrix()
  }
  update(dt: number) { this.table.rotation.y += dt * 0.32 }
}
