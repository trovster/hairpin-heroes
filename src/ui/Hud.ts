import type { Path } from '../track/Path'
import type { Race } from '../game/Race'
import type { Input, Control } from '../game/Input'
import { icon } from './icons'
import type { Icon } from './icons'

export const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
export const button = <T extends HTMLElement = HTMLButtonElement>(selector: string, act: () => void) => { const b = $<T>(selector); b.onclick = act; return b }
/** 83.456 → 1:23.46 */
export function clock(seconds: number, places = 2) {
  const unit = 10 ** places, ticks = Math.round(seconds * unit), rest = ticks % (60 * unit)
  return `${Math.floor(ticks / (60 * unit))}:${(rest / unit).toFixed(places).padStart(3 + places, '0')}`
}
export const ordinal = (n: number) => n + (['', 'st', 'nd', 'rd'][n] ?? 'th')

const PADS: [Control, Icon, string][] = [['left', 'left', 'Steer left'], ['right', 'right', 'Steer right'], ['handbrake', 'slide', 'Slide'], ['brake', 'down', 'Brake'], ['throttle', 'up', 'Go']]

/** What you see while racing: place, lap, times, map, countdown and touch pads. */
export class Hud {
  private texts = new Map<string, string>()
  private map = $<HTMLCanvasElement>('#map').getContext('2d')!
  private road?: Path2D
  private place: (x: number, z: number) => [number, number] = () => [0, 0]
  private colours: string[] = []
  private tick = 0
  private timer = 0

  constructor(input: Input, camera: () => void, pause: () => void) {
    $('.hudButtons').innerHTML = `<button class="tile" aria-label="Change camera" title="Camera (C)">${icon('camera')}</button><button class="tile" aria-label="Pause" title="Pause (P)">${icon('pause')}</button>`
    const [a, b] = document.querySelectorAll<HTMLButtonElement>('.hudButtons button')
    a.onclick = camera; b.onclick = pause
    for (const [control, name, label] of PADS) {
      const pad = document.createElement('button')
      pad.className = 'pad ' + control; pad.setAttribute('aria-label', label)
      pad.innerHTML = icon(name) + (control === 'left' || control === 'right' ? '' : `<span>${label}</span>`)
      input.bind(pad, control); $('.pads').append(pad)
    }
  }

  start(race: Race, best: number, colours: string[]) {
    this.texts.clear(); this.colours = colours; this.tick = 0
    const solo = race.racers.length === 1
    $('.standing').hidden = solo; $('#of').textContent = '/' + race.racers.length
    this.write('#bestLap', best ? 'Best ' + clock(best) : 'No best lap yet')
    this.draw(race.path); this.call('')
    $('#hud').hidden = false
    this.frame(race)
  }
  hide() { $('#hud').hidden = true; clearTimeout(this.timer) }

  private write(selector: string, text: string) {
    if (this.texts.get(selector) === text) return
    this.texts.set(selector, text)
    $(selector).textContent = text
  }
  best(seconds: number) { this.write('#bestLap', 'Best ' + clock(seconds)) }
  frame(race: Race) {
    if (this.tick++ % 3) return
    const { position } = race, last = this.texts.get('#place')
    this.write('#place', ordinal(position))
    if (last && last !== ordinal(position)) { const sign = $('.standing'); sign.classList.remove('bump'); void sign.offsetWidth; sign.classList.add('bump') }
    this.write('#lapNo', Number.isFinite(race.laps) ? `${race.lap}/${race.laps}` : String(race.lap))
    this.write('#lapTime', clock(race.player.finish ? race.player.laps[race.player.laps.length - 1] : race.lapTime))
    this.cars(race)
  }

  /** Big words in the middle of the screen. */
  call(text: string, kind = '', ms = 0) {
    const el = $('#call')
    clearTimeout(this.timer)
    el.className = kind; el.textContent = text
    if (text) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '' }
    if (ms) this.timer = window.setTimeout(() => { el.textContent = '' }, ms)
  }

  private draw(path: Path) {
    const { canvas } = this.map, points = path.routes.map(route => Array.from({ length: Math.ceil(route.length / 2) + 1 }, (_, i) => route.at(Math.min(route.length - 1e-6, i * 2))))
    const all = points.flat(), xs = all.map(p => p.x), zs = all.map(p => p.z), left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...zs), bottom = Math.max(...zs)
    const scale = Math.min((canvas.width - 56) / (right - left), (canvas.height - 56) / (bottom - top))
    this.place = (x, z) => [canvas.width / 2 + (x - (left + right) / 2) * scale, canvas.height / 2 + (z - (top + bottom) / 2) * scale]
    this.road = new Path2D()
    for (const route of points) route.forEach((p, i) => { const at = this.place(p.x, p.z); if (i) this.road!.lineTo(...at); else this.road!.moveTo(...at) })
  }
  private cars(race: Race) {
    const { map } = this
    map.clearRect(0, 0, map.canvas.width, map.canvas.height)
    map.lineJoin = map.lineCap = 'round'
    for (const [width, colour] of [[21, '#091738'], [12, '#fff8e3']] as const) { map.lineWidth = width; map.strokeStyle = colour; map.stroke(this.road!) }
    const line = this.place(race.path.at(0, 13.6).x, race.path.at(0, 13.6).z)
    map.fillStyle = '#fc281f'; map.fillRect(line[0] - 10, line[1] - 3, 20, 6)
    for (let i = race.racers.length - 1; i >= 0; i--) {
      const { car } = race.racers[i], [x, y] = this.place(car.x, car.z)
      map.save(); map.translate(x, y); map.fillStyle = this.colours[i]; map.strokeStyle = '#091738'; map.lineWidth = i ? 4 : 5
      map.beginPath()
      if (i) map.arc(0, 0, 9, 0, 7)
      else { map.rotate(car.heading); map.moveTo(0, -18); map.lineTo(14, 13); map.lineTo(0, 7); map.lineTo(-14, 13); map.closePath() }
      map.stroke(); map.fill(); map.restore()
    }
  }
}
