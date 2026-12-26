const line = (d: string, extra = '') => `<svg aria-hidden="true" class="ico" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5.3" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/>${extra}</svg>`
const solid = (d: string) => `<svg aria-hidden="true" class="ico" viewBox="0 0 48 48" fill="currentColor" fill-rule="evenodd"><path d="${d}"/></svg>`
export const icons = {
  tick: line('M7 25L19 37L41 12'),
  lock: solid('M13 21V15A11 11 0 0 1 35 15V21H37A4 4 0 0 1 41 25V40A4 4 0 0 1 37 44H11A4 4 0 0 1 7 40V25A4 4 0 0 1 11 21ZM19 21H29V15A5 5 0 0 0 19 15ZM24 27A4 4 0 0 0 22 34.4V39H26V34.4A4 4 0 0 0 24 27Z'),
  trophy: solid('M13 5H35V9H43V14Q43 25 32.500 26.500Q30 30 26.500 31V37H33Q35 37 35 39V43H13V39Q13 37 15 37H21.500V31Q18 30 15.500 26.500Q5 25 5 14V9H13ZM13 13H9V14Q9 20 13.500 22Q13 20 13 17ZM35 13V17Q35 20 34.500 22Q39 20 39 14V13Z'),
  camera: solid('M8 12H27A5 5 0 0 1 32 17V31A5 5 0 0 1 27 36H8A5 5 0 0 1 3 31V17A5 5 0 0 1 8 12ZM35 21L43 14.500Q46 12.500 46 16V32Q46 35.500 43 33.500L35 27Z'),
  pause: solid('M11 7H20V41H11ZM28 7H37V41H28Z'),
  sound: line('M32 17Q37 24 32 31M38 11Q47 24 38 37', '<path d="M5 18H13L25 8V40L13 30H5Z" fill="currentColor" stroke-width="2"/>'),
  muted: line('M33 18L44 30M44 18L33 30', '<path d="M5 18H13L25 8V40L13 30H5Z" fill="currentColor" stroke-width="2"/>'),
  tilt: line('M6 31L36 9L43 18L13 40ZM5 16Q8 8 16 7M43 33Q40 41 32 42'),
  reset: line('M10 24A15 15 0 1 0 16 12M17 3V13H7'),
  left: line('M31 8L14 24L31 40'),
  right: line('M17 8L34 24L17 40'),
  up: line('M8 30L24 14L40 30'),
  down: line('M8 18L24 34L40 18'),
  slide: line('M15 42Q12 30 20 24T26 6M29 42Q26 32 33 26T40 10'),
  // The builder's pieces: the road as seen from above, travelling up the picture.
  S: line('M24 43V7M12 18L24 6L36 18'),
  R1: line('M14 43V27Q14 21 20 21H37M28 11L38 21L28 31'),
  R2: line('M10 43V34Q10 17 27 17H40M31 7L41 17L31 27'),
  R3: line('M7 43Q7 14 36 14H41M32 4L42 14L32 24'),
  U: line('M5 40H15L33 17H43M36 8L44 17L36 26'),
  D: line('M5 13H15L33 34H43M36 25L44 34L36 43'),
  B: line('M4 34H9Q14 34 17 25Q20 16 24 16T31 25Q34 34 39 34H44'),
  O: line('M24 45V37', '<circle cx="24" cy="21" r="14"/><circle cx="24" cy="21" r="3" fill="currentColor"/>'),
  Y: line('M24 45V38M24 38Q10 34 10 22T24 8M24 38Q38 34 38 22T24 8M24 8V3'),
}
export type Icon = keyof typeof icons
export const icon = (name: Icon) => icons[name]
/** A gold, silver or bronze badge, or an empty ring. */
export const medal = (place?: number) => `<i class="medal${place && place < 4 ? ' m' + place : ''}">${place && place < 4 ? place : ''}</i>`
