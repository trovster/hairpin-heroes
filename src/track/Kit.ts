/** The Kenney kit models used as scenery. `npm run models` copies these from concepts/. */
export const RACING = [
  'grandStandCovered', 'grandStandAwning', 'pitsGarage', 'pitsOffice', 'flagCheckers', 'flagRed', 'flagGreen',
  'bannerTowerRed', 'billboard', 'tent', 'tentLong', 'lightPostLarge', 'barrierRed', 'barrierWhite', 'pylon',
] as const
export const CITY = ['traffic-light', 'construction-cone', 'construction-barrier', 'road-sign-stop', 'road-sign-warning', 'dumpster', 'light-curved'] as const
export type KitName = (typeof RACING)[number] | (typeof CITY)[number]

/** The racing kit's plain materials, in the game's own colours. */
export const PAINT: Record<string, string> = {
  red: '#fc281f', white: '#fff8e3', grey: '#f3efe2', road: '#474f63', grass: '#58bf45', _defaultMat: '#c9d0dd', wall: '#dcdde4', bark: '#a4593a',
  glass: '#6fc8ee', tankco: '#2460cb', pylon: '#ff9512', net: '#dfe6ee', checkers: '#fff8e3', sand: '#f3cd86', carTire: '#2b2b33',
}
