import type { Mode } from './Race'
import { TRACKS } from '../track/Tracks'
import type { Theme } from '../track/Tracks'

const NS = 'hh'
export interface Best { place: number; lap: number }
export interface SavedTrack { name: string; theme: Theme; layout: string }
/** The fastest time trial lap: where the car was, ten times a second, as [x, y, z, heading]. */
export interface Ghost { lap: number; path: number[] }
export const SLOTS = 6
/** Easiest first. */
export const MODE_KEYS: Mode[] = ['beginner', 'expert', 'pro']

function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(`${NS}:${key}`) ?? 'null') } catch { return null }
}
/** False when the browser has nowhere to save (private mode, or full). */
function write(key: string, value: unknown) {
  try { localStorage.setItem(`${NS}:${key}`, JSON.stringify(value)); return true } catch { return false }
}
const object = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
const number = (v: unknown, low: number, high: number) => (typeof v === 'number' && v >= low && v <= high ? v : null)

/** Everything the game remembers. Anything unreadable is dropped, so bad data starts a fresh profile. */
export class Profile {
  colour = 0
  muted = false
  tilt = false
  mode: Mode = 'beginner'
  tracks: SavedTrack[] = []
  /** Every track is open (`?unlock`). Never saved. */
  unlocked = false
  private bests = new Map<string, Best>()

  constructor() {
    const saved = object(read('profile'))
    this.colour = Math.floor(number(saved.colour, 0, 7) ?? 0)
    this.muted = saved.muted === true; this.tilt = saved.tilt === true
    if (saved.mode === 'expert' || saved.mode === 'pro') this.mode = saved.mode
    for (const [key, value] of Object.entries(object(saved.bests))) {
      const { place, lap } = object(value), p = number(place, 1, 6), l = number(lap, 0, 3600)
      if (/^\d+:(beginner|expert|pro)$/.test(key) && p && l !== null) this.bests.set(key, { place: p, lap: l })
    }
    for (const value of Array.isArray(saved.tracks) ? saved.tracks : []) {
      const { name, theme, layout } = object(value)
      if (typeof name === 'string' && typeof layout === 'string' && (theme === 'street' || theme === 'rally' || theme === 'circuit')) this.tracks.push({ name: name.slice(0, 24), theme, layout })
    }
    this.tracks.length = Math.min(SLOTS, this.tracks.length)
  }
  save() {
    const { colour, muted, tilt, mode, tracks } = this
    return write('profile', { colour, muted, tilt, mode, tracks, bests: Object.fromEntries(this.bests) })
  }

  best(track: number, mode: Mode) { return this.bests.get(`${track}:${mode}`) }
  /** Won in this mode or a harder one. */
  won(track: number, mode: Mode) { return MODE_KEYS.slice(MODE_KEYS.indexOf(mode)).some(m => this.best(track, m)?.place === 1) }
  /** Every track won in this mode or a harder one. */
  complete(mode: Mode) { return TRACKS.every((_, track) => this.won(track, mode)) }
  /** The first track is always open. A win opens the next one in the same mode and any easier one: so winning track 4 opens Rally. */
  open(track: number, mode: Mode) { return track === 0 || (track < TRACKS.length && (this.unlocked || this.won(track - 1, mode))) }
  /** Record a finished race. Says whether it opened the next track in that mode. */
  finish(track: number, mode: Mode, place: number, lap: number) {
    const next = track + 1, was = this.open(next, mode), old = this.best(track, mode)
    this.bests.set(`${track}:${mode}`, { place: Math.min(old?.place ?? 6, place), lap: Math.min(old?.lap ?? Infinity, lap) })
    this.save()
    return !was && this.open(next, mode)
  }

  ghost(key: string): Ghost | null {
    const { lap, path } = object(read('ghost:' + key))
    return typeof lap === 'number' && Array.isArray(path) && path.length > 7 && path.length % 4 === 0 && path.every(Number.isFinite) ? { lap, path } : null
  }
  saveGhost(key: string, ghost: Ghost) { write('ghost:' + key, ghost) }
}
