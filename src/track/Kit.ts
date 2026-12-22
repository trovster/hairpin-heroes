/** The Kenney kit models used as scenery. `npm run models` copies these from concepts/. */
export const RACING = ['pitsGarage', 'pitsOffice', 'flagCheckers', 'flagRed', 'flagGreen'] as const
export const CITY = ['construction-barrier', 'dumpster'] as const
/** Our own models, made by scripts/blender/. In metres, with their colours in the corners. */
export const BRAND_MODELS = [
  'pine', 'pine-autumn', 'tree-round', 'bush', 'rock', 'cloud-a', 'cloud-b', 'street-lamp', 'hay-bales', 'tyre-stack', 'shop-red', 'shop-blue', 'shop-yellow',
  'flats-red', 'flats-blue', 'tower-teal', 'arrow-left', 'arrow-right', 'grandstand', 'marquee', 'billboard', 'gantry',
] as const
export type KitName = (typeof RACING)[number] | (typeof CITY)[number] | (typeof BRAND_MODELS)[number]

/** The racing kit's plain materials, in the game's own colours. */
export const PAINT: Record<string, string> = {
  red: '#fc281f', white: '#fff8e3', grey: '#f3efe2', road: '#474f63', grass: '#58bf45', _defaultMat: '#c9d0dd', wall: '#dcdde4', bark: '#a4593a',
  glass: '#6fc8ee', tankco: '#2460cb', pylon: '#ff9512', net: '#dfe6ee', checkers: '#fff8e3', sand: '#f3cd86', carTire: '#2b2b33',
}
