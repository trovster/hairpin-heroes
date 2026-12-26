import { Box3, ConeGeometry, Mesh, MeshBasicMaterial, PCFShadowMap, Scene, Vector3, WebGLRenderer } from 'three'
import type { DirectionalLight, Group, Texture } from 'three'
import { layout as arrange, load as loadLayout, parse } from '../track/Layout'
import { LOOKS, WATER } from '../track/Look'
import { loadModels } from '../track/Models'
import type { Models } from '../track/Models'
import { Path } from '../track/Path'
import type { Theme } from '../track/Tracks'
import { BOARD, World } from '../track/World'
import { CAR } from './Car'
import { Cameras } from './Cameras'
import { CarModel, COLOURS, loadCars } from './CarModel'
import { Chips } from './Chips'
import { Garage } from './Garage'
import type { Input } from './Input'
import { Race } from './Race'
import type { Mode } from './Race'
import { SkidMarks } from './SkidMarks'

const DT = 1 / 120
const BOX = new Box3(new Vector3(-BOARD.margin, -4, -BOARD.margin), new Vector3(BOARD.width + BOARD.margin, 7, BOARD.depth + BOARD.margin))
export interface Event { layout: string; theme: Theme; pace?: number; mode: Mode; laps?: number; rivals?: number }
export type Kind = 'idle' | 'preview' | 'draft' | 'garage' | 'race'

/** What the screens need to hear about. */
export interface Listener {
  frame(race: Race, dt: number): void
  /** 1 to 3 while counting down, then 4 for go. */
  lights(stage: number): void
  lap(race: Race): void
  finish(race: Race): void
}

export class Game {
  kind: Kind = 'idle'
  paused = false
  race?: Race
  readonly cameras = new Cameras()
  readonly input: Input
  private listener: Listener
  private renderer: WebGLRenderer
  private scene = new Scene()
  private models!: Models
  private world?: World
  private lights?: Group
  private sky?: Texture
  private cars: CarModel[] = []
  private skids?: SkidMarks
  private chips?: Chips
  private spray?: Chips
  private garage?: Garage
  private marker = new Mesh(new ConeGeometry(1.5, 2.8, 4), new MeshBasicMaterial({ color: '#ffda15', depthTest: false, transparent: true }))
  private ghost?: CarModel
  private haunt?: number[]
  private colour = 0
  private spare = 0
  private stage = 0
  private clock = 0
  private last = 0
  private laps = 0
  private size = [1, 1]

  constructor(canvas: HTMLCanvasElement, input: Input, listener: Listener) {
    this.input = input; this.listener = listener
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = PCFShadowMap
    this.renderer.setClearAlpha(0)
    this.marker.rotation.x = Math.PI; this.marker.renderOrder = 10; this.marker.visible = false
    this.scene.add(this.marker)
    new ResizeObserver(() => this.resize()).observe(canvas)
    document.addEventListener('visibilitychange', () => { this.last = 0 })
  }
  async load() {
    [this.models] = await Promise.all([loadModels(), loadCars()])
    this.renderer.setAnimationLoop(time => this.frame(time))
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement
    if (!w || !h) return
    this.size = [w, h]
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio)); this.renderer.setSize(w, h, false)
    this.cameras.resize(w, h); this.garage?.resize(w, h)
    this.frameBoard()
  }

  /** Clear the stage: menus stop drawing altogether when nothing 3D is showing. */
  idle() { this.clear(); this.kind = 'idle' }

  /** The track-select screen: the whole board, with six cars racing round it. */
  preview(event: Event, colour: number) {
    this.build(event, colour, true)
    this.kind = 'preview'; this.race!.countdown = 0
    // Start with the field already strung out along the track.
    for (let i = 0; i < 480; i++) this.race!.step(DT)
    for (const [i, car] of this.cars.entries()) car.remember(this.race!.racers[i].car)
    this.world!.signal(4); this.world!.clear(); this.frameBoard()
  }
  /** The builder: an unfinished track, seen from above. */
  draft(text: string, theme: Theme) {
    this.clear(); this.kind = 'draft'
    const plan = arrange(parse(text), false)
    this.world = new World(new Path(plan), theme, this.models, { open: !plan.closed })
    this.lights = World.lights(theme)
    this.world.clear()
    this.scene.add(this.world.group, this.lights); this.scene.background = null
    this.frameBoard()
  }
  showGarage(colour: number, theme: Theme) {
    this.clear(); this.kind = 'garage'
    this.garage ??= new Garage()
    this.garage.show(theme, COLOURS[colour][1]); this.garage.resize(this.size[0], this.size[1])
  }
  start(event: Event, colour: number, ghost?: number[]) {
    this.build(event, colour, false); this.colour = colour; this.setGhost(ghost)
    this.kind = 'race'; this.sky = World.sky(event.theme)
    this.cameras.cut()
  }
  /** A see-through car that repeats your best lap. */
  setGhost(path?: number[]) {
    this.ghost?.dispose(); this.ghost = undefined; this.haunt = path
    if (!path) return
    this.ghost = new CarModel(COLOURS[this.colour][1], this.race!.theme); this.ghost.fade(); this.scene.add(this.ghost.root)
  }
  private follow(time: number) {
    const { ghost, haunt } = this
    if (!ghost || !haunt) return
    const at = Math.max(0, time * 10), i = Math.floor(at) * 4, t = at % 1, a = haunt.slice(i, i + 4), b = haunt.slice(i + 4, i + 8)
    ghost.root.visible = b.length === 4
    if (b.length < 4) return
    const mix = (k: number) => a[k] + (b[k] - a[k]) * t, turn = Math.atan2(Math.sin(b[3] - a[3]), Math.cos(b[3] - a[3]))
    ghost.root.position.set(mix(0), mix(1), mix(2)); ghost.root.rotation.y = -(a[3] + turn * t)
  }

  /** Point the camera at the whole board. */
  private frameBoard() {
    if (this.kind === 'preview') this.cameras.fit(BOX, -0.34, 0.8, 0.02)
    if (this.kind === 'draft') this.cameras.fit(BOX, -0.2, 0.94, 0.02)
  }

  private clear() {
    this.world?.dispose(); this.skids?.dispose(); this.chips?.dispose(); this.spray?.dispose()
    for (const car of this.cars) car.dispose()
    this.setGhost()
    this.lights?.removeFromParent(); (this.lights?.children[0] as DirectionalLight | undefined)?.dispose() // frees its shadow map
    this.sky?.dispose()
    this.cars = []; this.world = this.skids = this.chips = this.spray = this.lights = this.race = undefined
    this.marker.visible = false; this.paused = false; this.spare = 0; this.stage = 0; this.laps = 0
  }
  private build(event: Event, colour: number, auto: boolean) {
    this.clear()
    const path = new Path(loadLayout(event.layout))
    this.world = new World(path, event.theme, this.models)
    this.lights = World.lights(event.theme)
    this.race = new Race(path, event.theme, { ...event, auto, seed: auto ? 7 : Math.floor(Math.random() * 1e9) })
    const others = COLOURS.filter((_, i) => i !== colour)
    this.cars = this.race.racers.map((racer, i) => {
      const model = new CarModel(i ? others[(i * 3 + colour) % others.length][1] : COLOURS[colour][1], event.theme)
      model.remember(racer.car); this.scene.add(model.root)
      return model
    })
    const look = LOOKS[event.theme]
    this.skids = new SkidMarks(this.scene, look.skid)
    this.chips = new Chips(this.scene, event.theme === 'rally' ? ['#e8a05c', '#c97a45', '#f7cf8a'] : ['#ffda15', '#ffe98a', '#f2b632'])
    this.spray = new Chips(this.scene, [WATER.foam, WATER.ripple])
    this.scene.add(this.world.group, this.lights); this.scene.background = null
  }
  /** The colour of each racer, for the map and the results. */
  colourOf(index: number, player: number) {
    const others = COLOURS.filter((_, i) => i !== player)
    return index ? others[(index * 3 + player) % others.length][1] : COLOURS[player][1]
  }

  private frame(time: number) {
    const dt = this.last ? Math.min(0.1, (time - this.last) / 1000) : 1 / 60
    this.last = time
    if (this.kind === 'idle') return
    this.clock += dt
    if (this.kind === 'garage') { this.garage!.update(dt); this.renderer.render(this.garage!.scene, this.garage!.camera); return }
    if (this.race && !this.paused) this.play(dt)
    this.world?.update(this.clock)
    this.renderer.render(this.scene, this.cameras.camera)
  }

  private play(dt: number) {
    const race = this.race!, live = this.kind === 'race'
    this.input.update(dt)
    if (live && this.input.consume('camera')) this.cameras.cycle()
    if (live && this.input.consume('reset') && race.countdown <= 0 && !race.player.finish) { race.recover(); this.cars[0].remember(race.player.car); this.cameras.cut() }
    this.spare += dt
    while (this.spare >= DT) {
      this.spare -= DT
      race.racers.forEach((r, i) => this.cars[i].remember(r.car))
      race.step(DT, this.input.controls)
    }
    const alpha = this.spare / DT
    race.racers.forEach(({ car }, i) => { this.cars[i].follow(car, alpha, dt); this.tyres(i, dt) })
    this.skids!.flush(); this.chips!.update(dt); this.spray!.update(dt)
    if (!live) return

    const stage = race.countdown > 3 ? 0 : race.countdown > 0 ? 4 - Math.ceil(race.countdown) : 4
    if (stage !== this.stage) { this.stage = stage; this.world!.signal(stage); this.listener.lights(stage) }
    this.follow(race.lapTime)
    const { car } = race.player
    if (car.hit > 2.5) this.cameras.shake(car.hit / 14)
    this.cars[0].helmet.visible = this.cameras.view !== 'inside'
    this.cameras.update(dt, car, this.cars[0], race.path, BOX, this.world!.blockers)
    const above = this.cameras.view === 'overview'
    World.aim(this.lights!.children[0] as DirectionalLight, above ? undefined : this.cars[0].root.position)
    this.scene.background = above ? null : this.sky! // the page's own sky shows behind the whole board
    this.marker.visible = above
    this.marker.position.copy(this.cars[0].root.position).y += 5 + Math.sin(this.clock * 6) * 0.5
    this.marker.rotation.y = this.clock * 2
    if (race.player.laps.length > this.laps) {
      this.laps = race.player.laps.length
      if (race.player.finish) this.listener.finish(race); else this.listener.lap(race)
    }
    this.listener.frame(race, dt)
    car.hit = car.landed = car.splashed = 0 // the hardest knock, landing and splash since the last frame
  }

  /** Marks, chips and spray from the back wheels. */
  private tyres(index: number, dt: number) {
    const { car } = this.race!.racers[index], { position, rotation } = this.cars[index].root, on = car.slide > 0.05 && !car.airborne && !car.wet
    const sin = -Math.sin(rotation.y), cos = Math.cos(rotation.y), normal = { x: -Math.sin(rotation.x) * sin, y: Math.cos(rotation.x), z: Math.sin(rotation.x) * cos }
    for (const side of [-1, 1]) {
      const back = CAR.halfLength * 0.55, out = 0.85 * CAR.size, x = position.x - sin * back + cos * side * out, z = position.z + cos * back + sin * side * out, y = position.y - Math.tan(rotation.x) * back
      this.skids!.mark(index * 2 + (side + 1) / 2, { x, y, z }, normal, on, 0.45 + 0.55 * car.slide)
      if (on && Math.random() < dt * 34 * car.slide) this.chips!.throw(x, y, z, car.velocity[0], car.velocity[1])
      if (car.wet) for (let n = car.speed * dt * 2.5; n > Math.random(); n--) this.spray!.throw(x, y, z, car.velocity[0], car.velocity[1], 0.17)
    }
  }
}
