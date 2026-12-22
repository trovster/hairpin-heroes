export type Theme = 'street' | 'rally' | 'circuit'
export const THEMES: Theme[] = ['street', 'rally', 'circuit']
export interface TrackInfo { name: string; theme: Theme; pace: number; layout: string }

/** Twelve tracks, four to a stage. See `Layout.parse` for the notation. */
const LIST: [name: string, layout: string][] = [
  ['Corner Shop', '3S R1 9S R1 6S R1 9S R1 S'],
  ['Roundabout', '3S R2 2S OR L2 2S L1 2S R1 R2 3S R2 4S L1 R1 4S R1'],
  ['Flyover', 'S R2 U 2S D 3S 2L2 4S L2 6S R2 2S R2'],
  ['Rush Hour', 'S Y( 3S R2 U 4S D R2 4S | R1 S L1 2R1 S L1 7S R1 ) R2 2S R1 7S L1 7S L2 6S L2 L1'],
  ['Dusty Hollow', 'S 2L3 2R3 2S R3 S B S B 2S R3 5S 2R2'],
  ['Switchback Ridge', '3S R2 S U S 2R1 U 2L1 2S 2R1 6S 2D L2 2S L2 3S L2'],
  ['Forest Fork', '3S R2 Y( S B U D S | R2 L2 2S L2 R2 ) 2L1 4S B 5S L2 2S L1 R1 2S L2 L1'],
  ['Rally Knot', '5S R2 2S Y( 3S R3 S | R2 L2 2S R1 ) R2 S U 5S D 2R2 5S R2 2S B R2 2S R1'],
  ['Pit Straight', 'R3 Y( L2 R2 2S R2 L2 | R1 L1 6S L1 R1 ) R3 S R3 9S R2'],
  ['Hairpin Alley', '5S 2R1 5S 2L1 5S 2R1 5S L2 2S L2 R1 L1 S L2 S U 5S D 2L2 R2 S 2L1'],
  ['The Corkscrew', 'S R2 2S U R2 2S R2 S R2 U R2 S R2 2S L2 S L2 2D S L2 3S L1 R1 6S L2 4S L2 L1'],
  ['Grand Hairpin Prix', '5S R1 2S Y( 4S R2 S | R2 L1 3S R1 ) R2 2U 3S 2D R1 2S R1 6S R1 3S L2 Y( 3S 2R2 2S | R1 L1 R1 S R1 ) 3S R2'],
]
/** Rivals lose less on some tracks than a player does, so they are held back there. */
const EASE: Record<string, number> = { 'Forest Fork': 0.9 }
export const TRACKS: TrackInfo[] = LIST.map(([name, layout], i) => ({ name, layout, theme: THEMES[Math.floor(i / 4)], pace: (0.9 + 0.1 * i / 11) * (EASE[name] ?? 1) }))
