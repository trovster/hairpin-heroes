import { findReturn, layout, parse, stringify } from '../track/Layout'
import type { Item } from '../track/Layout'
import type { PieceName } from '../track/Pieces'
import { THEMES } from '../track/Tracks'
import type { Theme } from '../track/Tracks'
import { SLOTS } from '../game/Storage'
import type { Profile } from '../game/Storage'
import { $, button } from './Hud'
import { icon } from './icons'
import type { Icon } from './icons'

// ponytail: one ready-made fork that always rejoins. Building each route by hand needs a second open end; add it if players ask.
const FORK = 'Y( L1 R1 S B R1 L1 | R1 L1 3S L1 R1 )'
const PIECES: [label: string, icon: Icon, add: string, mirror?: boolean][] = [
  ['Tight left', 'R1', 'L1', true], ['Straight', 'S', 'S'], ['Tight right', 'R1', 'R1'],
  ['Medium left', 'R2', 'L2', true], ['Ramp up', 'U', 'U'], ['Medium right', 'R2', 'R2'],
  ['Wide left', 'R3', 'L3', true], ['Ramp down', 'D', 'D'], ['Wide right', 'R3', 'R3'],
  ['Bump', 'B', 'B'], ['Roundabout', 'O', 'O'], ['Fork', 'Y', FORK],
]
const START = '3S R2 3S'

interface Hooks {
  draw(text: string, theme: Theme): void
  drive(text: string, theme: Theme, race: boolean): void
  toast(text: string): void
}

/** Tap pieces on to the open end of the track, like a slot-car set. */
export class Builder {
  theme: Theme = 'street'
  private items: Item[] = parse(START)
  private future: Item[] = []
  private back: PieceName[] | null = null
  private closed = false
  private profile: Profile
  private hooks: Hooks
  private buttons: HTMLButtonElement[]
  private sure = -1

  constructor(profile: Profile, hooks: Hooks) {
    this.profile = profile; this.hooks = hooks
    this.buttons = PIECES.map(([label, name, add, mirror]) => {
      const b = document.createElement('button')
      b.className = 'tile'; b.title = label; b.setAttribute('aria-label', label)
      b.innerHTML = `<span class="${mirror ? 'mirror' : ''}">${icon(name)}</span><b>${label.replace(/ (left|right)|Ramp /, '')}</b>`
      b.onclick = () => { this.items.push(...parse(add)); this.future = []; this.refresh() }
      $('.pieces').append(b)
      return b
    })
    button('#undo', () => { this.future.push(this.items.pop()!); this.refresh() })
    button('#redo', () => { this.items.push(this.future.pop()!); this.refresh() })
    button('#reset', () => { this.future = [...this.items].reverse(); this.items = []; this.refresh() })
    button('#test', () => {
      if (this.closed) { this.hooks.drive(this.text, this.theme, false); return }
      this.items.push(...this.back!); this.future = []; this.refresh()
    })
    button('#race6', () => this.hooks.drive(this.text, this.theme, true))
    button('#mine', () => { this.shelf(); $<HTMLDialogElement>('#shelf').showModal() })
    button('#shut', () => $<HTMLDialogElement>('#shelf').close())
    button('#share', () => void this.share())
  }
  get text() { return stringify(this.items) }

  /** Load a track from a link or a slot. Returns why it can't be, if it can't. */
  open(text: string, theme: string): string {
    try {
      const items = parse(text), [problem] = layout(items, false).problems
      if (problem) return problem.reason
      this.items = items; this.future = []; this.theme = THEMES.find(t => t === theme) ?? 'street'
      return ''
    } catch (error) { return (error as Error).message }
  }

  refresh() {
    const { items } = this, plan = layout(items, false), count = plan.pieces.flat().length
    this.closed = plan.closed
    this.back = plan.closed ? null : findReturn(items)
    const stuck = !plan.closed && !this.back
    PIECES.forEach(([, , add], i) => { this.buttons[i].disabled = plan.closed || layout([...items, ...parse(add)], false).problems.length > 0 })
    $<HTMLButtonElement>('#undo').disabled = $<HTMLButtonElement>('#reset').disabled = !items.length
    $<HTMLButtonElement>('#redo').disabled = !this.future.length
    $('#count').textContent = `${count} pieces`
    $('#status').textContent = plan.closed ? 'Complete' : stuck ? 'Undo a piece' : 'Open track'
    const test = $<HTMLButtonElement>('#test')
    test.disabled = stuck; test.classList.toggle('open', !plan.closed)
    test.setAttribute('aria-label', plan.closed ? 'Test drive' : 'Close track')
    test.title = plan.closed ? 'Drive it alone' : stuck ? 'Undo a piece to make room' : 'Add the shortest way back to the start'
    $<HTMLButtonElement>('#race6').disabled = $<HTMLButtonElement>('#share').disabled = !plan.closed
    document.querySelectorAll('#builder .themes button').forEach((b, i) => b.setAttribute('aria-pressed', String(THEMES[i] === this.theme)))
    this.hooks.draw(this.text, this.theme)
  }

  private async share() {
    const url = `${location.origin}${location.pathname}#track=${this.theme}:${encodeURIComponent(this.text.replaceAll(' ', '_'))}`
    // The share sheet on a tablet; elsewhere, copy the link.
    if (matchMedia('(pointer: coarse)').matches && navigator.share) { await navigator.share({ title: 'My Hairpin Heroes track', url }).catch(() => {}); return }
    try { await navigator.clipboard.writeText(url); this.hooks.toast('Link copied') } catch { prompt('Copy this link to your track:', url) }
  }

  /** The six saved tracks. */
  private shelf() {
    const { tracks } = this.profile, slots = $('#slots')
    slots.replaceChildren(...Array.from({ length: SLOTS }, (_, i) => {
      const saved = tracks[i], row = document.createElement('div'), act = (label: string, run: () => void, off = false) => {
        const b = document.createElement('button')
        b.className = 'tile'; b.innerHTML = '<b></b>'; b.firstElementChild!.textContent = label; b.disabled = off; b.onclick = run
        row.append(b)
      }
      row.className = 'slot'
      if (!saved) {
        if (i !== tracks.length) { row.innerHTML = '<span class="empty">Empty</span>'; return row }
        const name = this.field('My track ' + (i + 1)); row.append(name)
        act(this.closed ? 'Save here' : 'Close the track to save', () => { tracks.push({ name: name.value.trim() || 'My track', theme: this.theme, layout: this.text }); this.keep() }, !this.closed)
        return row
      }
      const name = this.field(saved.name); row.append(name)
      name.onchange = () => { saved.name = name.value.trim() || 'My track'; this.keep(false) }
      act('Open', () => {
        const problem = this.open(saved.layout, saved.theme)
        if (problem) this.hooks.toast(problem); else { this.refresh(); $<HTMLDialogElement>('#shelf').close() }
      })
      act(this.sure === i ? 'Sure?' : 'Delete', () => { if (this.sure !== i) { this.sure = i; this.shelf(); return } this.sure = -1; tracks.splice(i, 1); this.keep() })
      return row
    }))
  }
  private field(value: string) {
    const input = document.createElement('input')
    input.value = value; input.maxLength = 18; input.setAttribute('aria-label', 'Track name')
    return input
  }
  private keep(redraw = true) {
    if (!this.profile.save()) this.hooks.toast('This browser would not save the track')
    if (redraw) this.shelf()
  }
}
