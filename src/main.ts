import { Game } from './game/Game'
import { Input } from './game/Input'
import { Profile } from './game/Storage'
import { UI } from './ui/UI'

const input = new Input(), splash = document.getElementById('splash')!
input.enabled = false
let ui: UI | undefined
try {
  const game = new Game(document.getElementById('course') as HTMLCanvasElement, input, {
    frame: (race, dt) => ui?.frame(race, dt), lights: stage => ui?.lights(stage), lap: race => ui?.lap(race), finish: race => ui?.finish(race),
  })
  await game.load()
  ui = new UI(game, input, new Profile())
  ui.develop(new URLSearchParams(location.search))
  if (import.meta.env.DEV) Object.assign(window, { game, ui, ready: true })
  splash.classList.add('done')
} catch (error) {
  console.error(error)
  splash.insertAdjacentHTML('beforeend', '<p style="position:absolute;bottom:12%;width:100%;text-align:center;font-weight:700">Hairpin Heroes couldn’t start. It needs WebGL and a connection the first time it runs.</p>')
}
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('sw.js')
