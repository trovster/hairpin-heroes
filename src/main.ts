import { Game } from './game/Game'
import { Input } from './game/Input'
import { Profile } from './game/Storage'
import { UI } from './ui/UI'

// iOS home-screen apps under the translucent status bar can lay out one status bar short of the screen, leaving a strip at the
// bottom, and report it inconsistently. A full-screen app is the size of the screen, so when the window is full width, size the
// game from the screen (--app-h) instead of the viewport, as page content: iOS doesn't paint position: fixed in that strip.
if ((navigator as Navigator & { standalone?: boolean }).standalone) {
  const root = document.documentElement
  root.classList.add('standalone')
  const fit = () => {
    const short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height), w = root.clientWidth
    root.style.setProperty('--app-h', w === short ? `${long}px` : w === long ? `${short}px` : '100svh')
  }
  new ResizeObserver(fit).observe(root)
  addEventListener('load', fit)
}

const input = new Input(), splash = document.getElementById('splash')!
input.enabled = false
let ui: UI | undefined
try {
  const game = new Game(document.getElementById('course') as HTMLCanvasElement, input, {
    frame: (race, dt) => ui?.frame(race, dt), lights: stage => ui?.lights(stage), lap: race => ui?.lap(race), finish: race => ui?.finish(race),
  })
  await game.load()
  const query = new URLSearchParams(location.search), profile = new Profile()
  profile.unlocked = query.has('unlock')
  ui = new UI(game, input, profile)
  ui.develop(query)
  if (import.meta.env.DEV) Object.assign(window, { game, ui, ready: true })
  splash.classList.add('done')
} catch (error) {
  console.error(error)
  splash.insertAdjacentHTML('beforeend', '<p style="position:absolute;bottom:12%;width:100%;text-align:center;font-weight:700">Hairpin Heroes couldn’t start. It needs WebGL and a connection the first time it runs.</p>')
}
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('sw.js')
