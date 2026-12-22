import { Box3, BufferAttribute, Color, Matrix4, Mesh } from 'three'
import type { BufferGeometry, MeshStandardMaterial, Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { BRAND_MODELS, CITY, PAINT, RACING } from './Kit'
import type { KitName } from './Kit'
import { Mesher } from './Mesher'
import { TILE } from './Pieces'

const loader = new GLTFLoader()
export const load = async (file: string): Promise<Object3D> => (await loader.loadAsync(`${import.meta.env.BASE_URL}assets/models/${file}.glb`)).scene

/** Every scenery model as one vertex-coloured geometry: metres, standing on y = 0, centred, facing +z. */
export type Models = Map<KitName, BufferGeometry>
export async function loadModels(): Promise<Models> {
  const models: Models = new Map()
  await Promise.all([
    ...RACING.map(async name => { models.set(name, bake(await load(`racing/${name}`), PAINT, true)) }),
    ...CITY.map(async name => { models.set(name, bake(await load(`city/${name}`), PAINT, true)) }),
    ...BRAND_MODELS.map(async name => { models.set(name, bake(await load(`brand/${name}`))) }),
  ])
  return models
}

const pictures = new Map<string, ImageData>()
/** The city kit colours its models from one small picture. Read the colour under each corner instead of carrying the texture. */
function sample(material: MeshStandardMaterial) {
  const image = material.map!.image as ImageBitmap, key = image.width + 'x' + image.height
  let pixels = pictures.get(key)
  if (!pixels) {
    const canvas = document.createElement('canvas')
    canvas.width = image.width; canvas.height = image.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(image, 0, 0); pictures.set(key, pixels = ctx.getImageData(0, 0, image.width, image.height))
  }
  return pixels
}

/** The same shape with its material's colour, or the picture's, in each corner. */
function tint(source: BufferGeometry, material: MeshStandardMaterial, paint: Record<string, string>) {
  const { count } = source.attributes.position, colour = new Color(paint[material.name] ?? material.color), colours = new Float32Array(count * 3)
  const uv = source.attributes.uv, picture = material.map && !paint[material.name] ? sample(material) : null
  for (let i = 0; i < count; i++) {
    if (picture) {
      const x = Math.min(picture.width - 1, Math.floor(uv.getX(i) * picture.width)), y = Math.min(picture.height - 1, Math.floor(uv.getY(i) * picture.height)), at = (y * picture.width + x) * 4
      colour.setRGB(picture.data[at] / 255, picture.data[at + 1] / 255, picture.data[at + 2] / 255, 'srgb')
    }
    colour.toArray(colours, i * 3)
  }
  return source.clone().setAttribute('color', new BufferAttribute(colours, 3))
}

/** Merge a model into one geometry. `paint` recolours materials by name; `fit` scales up a kit model and centres it. */
export function bake(scene: Object3D, paint: Record<string, string> = {}, fit = false) {
  const mesher = new Mesher(), place = new Matrix4()
  scene.updateMatrixWorld(true)
  if (fit) {
    const box = new Box3().setFromObject(scene)
    place.makeScale(TILE, TILE, TILE).multiply(new Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2))
  }
  scene.traverse(node => {
    if (!(node instanceof Mesh)) return
    const shape = node.geometry as BufferGeometry
    mesher.add(shape.attributes.color ? shape : tint(shape, node.material as MeshStandardMaterial, paint), place.clone().multiply(node.matrixWorld))
  })
  return mesher.geometry()
}
