import { layout, parse, stringify } from '../track/Layout'
import { THEMES, TRACKS } from '../track/Tracks'
import type { Theme } from '../track/Tracks'
import { CARS, COLOURS } from '../game/CarModel'
import type { Event, Game } from '../game/Game'
import { MODES } from '../game/Race'
import type { Mode, Race } from '../game/Race'
import { Sound } from '../game/Sound'
import { MODE_KEYS } from '../game/Storage'
import type { Ghost, Profile } from '../game/Storage'
import type { Input } from '../game/Input'
import { CAR } from '../game/Car'
import { Builder } from './Builder'
import { $, Hud, button, clock, ordinal } from './Hud'
import { icon, medal } from './icons'

const all = <T extends HTMLElement = HTMLButtonElement>(selector: string) => [...document.querySelectorAll<T>(selector)]
const VIEWS: Record<string, string> = { RA: 'race', GA: 'garage', TB: 'builder' }
const TITLES: Record<string, string> = { race: 'Race', garage: 'Garage', builder: 'Track Builder' }
const RIVALS = ['Dash', 'Pip', 'Zippy', 'Rocco', 'Luna']
const pressed = (el: Element, on: boolean) => el.setAttribute('aria-pressed', String(on))

/** A race, and what to do with the result. */
interface Run { event: Event; title: string; track?: number; trial?: boolean }

/** The menus, and everything round a race that isn't the race itself. */
export class UI {
  private game: Game
  private profile: Profile
  private sound?: Sound
  private hud: Hud
  private builder: Builder
  private view = ''
  private track = 0
  private trial = false
  private colour: number
  /** The car on show in the garage. Only for looking at: each stage has its own. */
  private vehicle = 0
  private run?: Run
  private tape: number[] = []
  private ghost: Ghost | null = null
  private results = 0

  constructor(game: Game, input: Input, profile: Profile) {
    this.game = game; this.profile = profile; this.colour = profile.colour
    // Carry on from the first track still to be won.
    while (this.track < TRACKS.length - 1 && profile.won(this.track, profile.mode)) this.track++
    this.hud = new Hud(input, () => game.cameras.cycle(), () => this.pause())
    this.builder = new Builder(profile, {
      draw: (text, theme) => { if (this.view === 'builder' && !this.run) { game.draft(text, theme); this.backdrop(theme) } },
      drive: (text, theme, race) => this.start({ title: race ? 'My track' : 'Test drive', trial: !race, event: { layout: text, theme, mode: race ? profile.mode : 'expert', pace: 0.95, ...(race ? {} : { rivals: 0, laps: Infinity }) } }),
      toast: text => this.toast(text),
    })
    for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { this.sound ??= new Sound(profile.muted) }, { once: true, capture: true })
    addEventListener('click', e => { if ((e.target as Element).closest('button, a')) this.sound?.click() }, { capture: true })
    this.menus(); this.dialogs()
    document.addEventListener('keydown', e => this.keys(e))
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause() })
    const touch = () => document.body.classList.add('touch')
    if (matchMedia('(pointer: coarse)').matches) touch()
    addEventListener('touchstart', touch, { once: true, passive: true })
    addEventListener('hashchange', () => this.show())
    this.show()
  }

  // ---- Menus -------------------------------------------------------------

  private menus() {
    const { profile } = this, choices = all('.choice'), mark = (b: Element) => choices.forEach(c => c.toggleAttribute('data-selected', c === b))
    for (const choice of choices) {
      choice.onfocus = choice.onpointerenter = () => mark(choice)
      choice.onclick = () => { location.hash = VIEWS[choice.dataset.id!] }
    }
    $('.back').onclick = () => this.home()
    for (const owner of ['race', 'builder']) for (const [i, theme] of THEMES.entries()) {
      const b = document.createElement('button')
      b.innerHTML = `<b>${theme}</b>`
      b.onclick = () => { if (owner === 'race') this.stage(i); else { this.builder.theme = theme; this.builder.refresh() } }
      $(`#${owner} .themes`).append(b)
    }
    for (const b of all('#race .mode button')) b.onclick = () => {
      const now = this.trial ? 3 : MODE_KEYS.indexOf(profile.mode), next = (now + Number(b.dataset.dir) + 4) % 4
      this.trial = next === 3
      if (!this.trial) { profile.mode = MODE_KEYS[next]; profile.save() }
      this.list(Math.floor(this.track / 4)); this.details() // each mode has its own locks
    }
    button('#start', () => this.enter(this.track))
    COLOURS.forEach(([name, hex], i) => {
      const b = document.createElement('button')
      b.className = 'swatch'; b.setAttribute('aria-label', name); b.style.setProperty('--colour', hex); b.innerHTML = icon('tick')
      b.onclick = () => this.paint(i)
      $('#paints').append(b)
    })
    for (const b of all('#garage .mode button')) b.onclick = () => this.browse(this.vehicle + Number(b.dataset.dir))
    button('#apply', () => { profile.colour = this.colour; profile.save(); this.home() })
  }
  private home() { location.hash = 'menu' }
  /** The picture behind the board. */
  private backdrop(theme: Theme) { $('#pages').dataset.theme = theme }

  /** Show the screen named in the address. */
  private show() {
    const from = this.view, hash = location.hash.slice(1), shared = /^track=(\w+):(.+)$/.exec(hash)
    if (shared) {
      let text = ''
      try { text = decodeURIComponent(shared[2]).replaceAll('_', ' ') } catch { /* a mangled link */ }
      const problem = text ? this.builder.open(text, shared[1]) : 'The link is not complete.'
      if (problem) this.toast('That track link doesn’t work. ' + problem)
      history.replaceState(null, '', '#builder')
    }
    if (this.run) this.leave(false)
    this.view = shared ? 'builder' : Object.hasOwn(TITLES, hash) ? hash : ''
    const { view } = this
    $('.scene').hidden = !!view; $('#pages').hidden = !view; $('#pages').dataset.view = view
    document.title = (TITLES[view] ?? 'Main menu') + ' • Hairpin Heroes: Pocket Racing'
    for (const key of Object.keys(TITLES)) { $('#' + key).hidden = view !== key; $(`#${key}Heading`).hidden = view !== key }
    if (view === 'race') this.stage(Math.floor(this.track / 4), this.track)
    else if (view === 'garage') { this.colour = this.profile.colour; this.browse(Math.floor(this.track / 4)) }
    else if (view === 'builder') this.builder.refresh()
    else { this.game.idle(); all('.choice').find(b => VIEWS[b.dataset.id!] === from)?.focus({ preventScroll: true }) }
    if (view) (document.activeElement as HTMLElement | null)?.blur()
    this.game.resize()
  }
  private paint(i: number) {
    this.colour = i
    all('.swatch').forEach((b, j) => pressed(b, i === j))
    $('#colour').textContent = COLOURS[i][0]
    this.game.showGarage(i, THEMES[this.vehicle])
  }
  private browse(i: number) {
    this.vehicle = (i + THEMES.length) % THEMES.length
    const theme = THEMES[this.vehicle]
    $('#vehicle').innerHTML = `${CARS[theme]} <small>${theme} stage</small>`
    this.paint(this.colour)
  }

  /** The mode whose wins count. A time trial needs a win in any mode, which is what beginner takes. */
  private get level(): Mode { return this.trial ? 'beginner' : this.profile.mode }
  /** What opens a locked track. */
  private need(track: number) { return `Win track ${track}${this.trial ? '' : ` in ${this.level} mode`}` }
  private list(i: number) {
    const { profile, level } = this, first = i * 4
    all('#race .themes button').forEach((b, j) => { pressed(b, i === j); b.innerHTML = `<b>${THEMES[j]}</b>${profile.open(j * 4, level) ? '' : icon('lock')}`; b.title = profile.open(j * 4, level) ? '' : this.need(j * 4) + ' to open' })
    $('#tracks').replaceChildren(...TRACKS.slice(first, first + 4).map(({ name }, j) => {
      const b = document.createElement('button'), track = first + j, open = profile.open(track, level)
      b.className = 'tile' + (open ? '' : ' locked')
      b.innerHTML = `<span class="number">${String(track + 1).padStart(2, '0')}</span><b>${name}</b><span class="awards">${open ? MODE_KEYS.map(m => medal(profile.best(track, m)?.place)).join('') : icon('lock')}</span>`
      b.setAttribute('aria-label', name + (open ? MODE_KEYS.map(m => { const best = profile.best(track, m); return best ? `. ${MODES[m].label}: ${ordinal(best.place)}, best lap ${clock(best.lap)}` : '' }).join('') : '. Locked'))
      b.onclick = () => this.select(track)
      return b
    }))
  }
  private stage(i: number, chosen?: number) {
    const { profile, level } = this, first = i * 4
    this.list(i)
    // Land on the first track of the stage still to be won.
    const open = [0, 1, 2, 3].map(j => first + j).filter(t => profile.open(t, level))
    this.select(chosen ?? open.find(t => !profile.won(t, level)) ?? open[0] ?? first)
  }
  private select(track: number) {
    this.track = track
    const { layout, theme, pace, name } = TRACKS[track]
    $('#course').setAttribute('aria-label', name)
    this.game.preview({ layout, theme, pace, mode: 'expert' }, this.profile.colour); this.backdrop(theme)
    this.details()
  }
  private details() {
    const { profile, track, trial } = this, { mode } = profile, open = profile.open(track, this.level), best = profile.best(track, mode), ghost = trial ? profile.ghost('' + track) : null
    all('#tracks button').forEach((b, i) => pressed(b, i === track % 4))
    $('#level').innerHTML = trial ? 'Time Trial' : (profile.complete(mode) ? `<span role="img" aria-label="Completed:">${icon('trophy')}</span>` : '') + MODES[mode].label
    $('#laps').textContent = open ? (trial ? 'Any laps' : MODES[mode].laps + ' laps') : 'Locked'
    $('#field').textContent = open ? (trial ? 'You + ghost' : '6 racers') : this.need(track)
    const record = trial ? ghost && `Ghost ${clock(ghost.lap)}` : best && `${medal(best.place) + ordinal(best.place)} &nbsp;Best lap ${clock(best.lap)}`
    $('#record').innerHTML = open && record ? record : ''
    $('#record').previousElementSibling!.toggleAttribute('hidden', !(open && record))
    $<HTMLButtonElement>('#start').disabled = !open
    $('#start').title = open ? '' : this.need(track) + ' to open this track'
  }

  // ---- Racing ------------------------------------------------------------

  /** Race one of the twelve tracks in the chosen mode. */
  private enter(track: number) {
    const { layout, theme, pace, name } = TRACKS[track], { trial } = this
    this.track = track
    this.start({ title: name, track, trial, event: { layout, theme, pace, mode: trial ? 'pro' : this.profile.mode, ...(trial ? { rivals: 0, laps: Infinity } : {}) } })
  }
  start(run: Run) {
    const { game, profile } = this
    this.run = run; clearInterval(this.results)
    $('#pages').hidden = false; $('.scene').hidden = true
    document.body.classList.add('racing')
    $<HTMLDialogElement>('#results').close(); $<HTMLDialogElement>('#paused').close()
    this.ghost = run.trial ? profile.ghost(this.ghostKey(run)) : null; this.tape = []
    game.start(run.event, profile.colour, this.ghost?.path); game.resize(); this.backdrop(run.event.theme)
    const race = game.race!, best = run.trial ? this.ghost?.lap : run.track === undefined ? 0 : profile.best(run.track, run.event.mode)?.lap
    this.hud.start(race, best ?? 0, race.racers.map((_, i) => game.colourOf(i, profile.colour)))
    game.input.clear(); game.input.enabled = true
    this.sound?.setActive(true)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
  private ghostKey({ track, event }: Run) { return track === undefined ? event.layout : '' + track }

  /** Back to the menu that the race was started from. */
  private leave(show = true) {
    if (!this.run) return
    this.run = undefined; clearInterval(this.results)
    document.body.classList.remove('racing')
    this.hud.hide(); this.game.input.enabled = false; this.sound?.setActive(false)
    $<HTMLDialogElement>('#results').close(); $<HTMLDialogElement>('#paused').close()
    if (show) this.show()
  }
  pause(on = true) {
    const dialog = $<HTMLDialogElement>('#paused')
    if (!this.run || on === dialog.open || (on && $<HTMLDialogElement>('#results').open)) return
    this.game.paused = on; this.game.input.clear(); this.game.input.enabled = !on
    this.sound?.setActive(!on)
    if (on) { $('#pausedTitle').textContent = this.run.title; $('#quit b')!.textContent = this.run.track === undefined ? 'Edit track' : 'Menu'; dialog.showModal() } else dialog.close()
  }

  lights(stage: number) {
    if (stage < 4) this.hud.call(String(4 - stage), 'number'); else this.hud.call('Go!', 'go', 900)
    this.sound?.beep(stage === 4)
  }
  frame(race: Race, dt: number) {
    const { car } = race.player, { run, sound } = this
    if (this.game.input.consume('pause')) this.pause()
    if (this.game.input.consume('mute')) this.mute()
    $('#map').hidden = this.game.cameras.view === 'overview' // the whole track is already on screen
    this.hud.frame(race)
    sound?.update({ speed: car.speed, top: CAR.top, slide: car.slide, airborne: car.airborne, dirt: race.theme === 'rally' }, this.game.input.throttle)
    if (car.hit > 1.2) sound?.hit(Math.min(1, car.hit / 12))
    if (car.splashed > 3) sound?.splash(Math.min(1, car.splashed / 20))
    if (car.landed > 1.5) sound?.land(Math.min(1, car.landed / 8))
    if (!run?.trial || race.countdown > 0 || !dt) return
    // Ten times a second, for the ghost.
    while (this.tape.length / 4 <= race.lapTime * 10) this.tape.push(+car.x.toFixed(2), +car.y.toFixed(2), +car.z.toFixed(2), +car.heading.toFixed(3))
  }
  lap(race: Race) {
    const { laps } = race.player, time = laps[laps.length - 1], { run } = this
    this.sound?.lap()
    if (!run?.trial) { this.hud.best(race.best); this.hud.call(race.lap === race.laps ? 'Final lap!' : clock(time), '', 1500); return }
    if (!this.ghost || time < this.ghost.lap) {
      this.hud.call(this.ghost ? `New best! ${clock(time)}` : clock(time), 'go', 1700)
      this.ghost = { lap: time, path: this.tape }
      this.profile.saveGhost(this.ghostKey(run), this.ghost); this.game.setGhost(this.tape); this.hud.best(time)
    } else this.hud.call(`${clock(time)}  +${(time - this.ghost.lap).toFixed(2)}`, '', 1700)
    this.tape = []
  }

  finish(race: Race) {
    const { run, profile } = this, place = race.position
    if (!run) return
    const old = run.track === undefined ? undefined : profile.best(run.track, race.mode)
    const opened = run.track !== undefined && profile.finish(run.track, race.mode, place, race.best), next = run.track === undefined ? -1 : run.track + 1
    this.sound?.finish(place); this.hud.call(place === 1 ? 'You win!' : 'Finish!', 'go')
    const news = [opened && `${TRACKS[next].name} is open in ${race.mode} mode${next % 4 ? '' : `. Welcome to the ${THEMES[next / 4]} stage`}!`, place === 1 && run.track === 11 && 'That’s the Hairpin Prix. You’re a Hairpin Hero!', old && race.best < old.lap && 'New best lap!'].filter(Boolean)
    $('#resultsTitle').innerHTML = `${medal(place)}${ordinal(place)} place`
    $('#news').textContent = news.join(' ') || (place === 1 ? 'A clean sweep.' : run.track === undefined ? 'So close.' : `Win to open the next track.`)
    const forward = next >= 0 && profile.open(next, race.mode)
    $('#next').hidden = !forward; $('#again').classList.toggle('go', !forward); $('#leave b')!.textContent = run.track === undefined ? 'Edit track' : 'Menu'
    this.table(race)
    const mine = this.run
    window.setTimeout(() => {
      if (this.run !== mine) return
      this.pause(false); this.hud.call(''); this.game.input.enabled = false
      const dialog = $<HTMLDialogElement>('#results')
      dialog.showModal(); (forward ? $('#next') : $('#again')).focus()
      this.results = window.setInterval(() => { this.table(race); if (race.racers.every(r => r.finish)) clearInterval(this.results) }, 400)
    }, 1900)
  }
  private table(race: Race) {
    const best = Math.min(...race.racers.flatMap(r => r.laps))
    $('#table').replaceChildren(...race.order.map(racer => {
      const i = race.racers.indexOf(racer), row = document.createElement('li'), fastest = racer.laps.length ? Math.min(...racer.laps) : 0
      row.className = i ? '' : 'you'
      row.innerHTML = `<i style="background:${this.game.colourOf(i, this.profile.colour)}"></i><b>${i ? RIVALS[i - 1] : 'You'}</b><span class="${fastest === best ? 'quick' : ''}">${fastest ? clock(fastest) : ''}</span><span>${racer.finish ? clock(racer.finish) : '…'}</span>`
      return row
    }))
  }

  // ---- Dialogs and keys ----------------------------------------------------

  private dialogs() {
    const { game } = this, again = () => { if (this.run) this.start(this.run) }
    button('#resume', () => this.pause(false)); button('#restart', again); button('#again', again)
    button('#quit', () => this.leave()); button('#leave', () => this.leave())
    button('#next', () => { const next = this.run!.track! + 1; this.enter(next) })
    $('#paused').addEventListener('cancel', e => { e.preventDefault(); this.pause(false) })
    $('#results').addEventListener('cancel', e => e.preventDefault())
    const toggle = (html: string, run: (b: HTMLButtonElement) => void) => { const b = document.createElement('button'); b.className = 'tile'; b.innerHTML = html; b.onclick = () => run(b); $('.toggles').append(b); return b }
    toggle('', () => this.mute()).id = 'soundToggle'
    const tilt = toggle(`${icon('tilt')}<b>Tilt off</b>`, async b => {
      b.disabled = true
      const on = await game.input.setTilt(!game.input.tilt)
      b.disabled = false
      if (on === null) return
      b.querySelector('b')!.textContent = on ? 'Tilt on' : 'Tilt off'; pressed(b, on)
      document.body.classList.toggle('tilt', on)
      if (!on && b.dataset.asked !== 'off') this.toast('No motion sensor found')
      b.dataset.asked = on ? 'off' : ''
    })
    tilt.id = 'tiltToggle'
    toggle(`${icon('reset')}<b>Put me back</b>`, () => { this.pause(false); game.input.press('reset', 'menu'); game.input.release('reset', 'menu') })
    this.mute(this.profile.muted)
  }
  private mute(on = !this.profile.muted) {
    this.profile.muted = on; this.profile.save(); this.sound?.setMuted(on)
    $('#soundToggle').innerHTML = `${icon(on ? 'muted' : 'sound')}<b>Sound ${on ? 'off' : 'on'}</b>`; pressed($('#soundToggle'), !on)
  }
  private bread = 0
  toast(text: string) {
    $('#toast').textContent = text; clearTimeout(this.bread)
    this.bread = window.setTimeout(() => { $('#toast').textContent = '' }, 3500)
  }

  /** Every menu works from the keyboard: arrows move, Enter chooses, Escape goes back. */
  private keys(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')
    if (this.run && !dialog) return
    if (dialog?.id === 'paused' && e.code === 'KeyP') { e.stopPropagation(); this.pause(false); return } // or the same press would pause it again
    if (e.key === 'Escape') { if (!dialog && this.view) this.home(); return }
    if (this.view === 'builder' && !dialog) {
      const quick = $<HTMLButtonElement>(({ z: '#undo', y: '#redo' } as Record<string, string>)[e.key.toLowerCase()] ?? '#none')
      if (quick) { if (!quick.disabled) quick.click(); return }
    }
    const inPage = dialog || this.view, now = (inPage ? document.activeElement : $('[data-selected]')) as HTMLButtonElement
    if (!inPage && ['Enter', ' '].includes(e.key)) { e.preventDefault(); if (!e.repeat) now.click(); return }
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const way = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1, list = inPage ? all(dialog ? 'dialog[open] button' : '#pages button').filter(b => !b.disabled && b.offsetWidth) : all('.choice')
    let i = list.indexOf(now)
    if (i < 0) i = way > 0 ? (inPage ? list.length - 1 : -1) : 0
    list[(i + way + list.length) % list.length].focus({ preventScroll: true })
  }

  /** `?track=3S R1 …` goes straight into a race on any track string. `theme`, `mode` and `view` are optional. */
  develop(query: URLSearchParams) {
    const text = query.get('track')
    if (!text) return
    const theme = THEMES.find(t => t === query.get('theme')) ?? 'circuit' as Theme, mode = MODE_KEYS.find(m => m === query.get('mode')) ?? 'expert'
    try {
      const plan = layout(parse(text))
      if (plan.problems.length || !plan.closed) throw new Error(plan.problems[0]?.reason ?? 'The track does not come back to the start grid.')
      const view = query.get('view')
      if (view === 'overview' || view === 'inside') this.game.cameras.view = view
      this.start({ title: 'Test track', event: { layout: stringify(parse(text)), theme, mode, pace: 1 } })
    } catch (error) { this.toast((error as Error).message) }
  }
}
