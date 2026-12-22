// Copy the Kenney models the game uses out of concepts/ (git-ignored) into public/, so that builds and CI have them.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { CITY, RACING } from '../src/track/Kit.ts'

const kits = [
  ['racing', 'concepts/kenney_racing-kit/Models/GLTF format', RACING],
  ['city', 'concepts/kenney_city-kit-roads/Models/GLB format', CITY],
]
for (const [name, from, models] of kits) {
  if (!existsSync(from)) throw new Error(`${from} is missing. Download the kit from kenney.nl and unpack it into concepts/.`)
  const to = `public/assets/models/${name}`
  mkdirSync(name === 'city' ? `${to}/Textures` : to, { recursive: true })
  for (const model of models) copyFileSync(`${from}/${model}.glb`, `${to}/${model}.glb`)
  if (name === 'city') copyFileSync(`${from}/Textures/colormap.png`, `${to}/Textures/colormap.png`)
  console.log(`${name}: ${models.length} models`)
}
