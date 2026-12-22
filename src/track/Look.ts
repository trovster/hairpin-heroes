import type { Theme } from './Tracks'

export const BRAND = { navy: '#091738', sky: '#00d3dc', ivory: '#fff8e3', yellow: '#ffda15', red: '#fc281f', blue: '#2460cb' }

/** Colours for each stage, from the track-select artwork. */
export interface Look {
  road: string; shoulder: string; dash: string | null
  /** The road over a bump: dark, so that you see it coming. */
  bump: string
  kerb: [string, string]
  grass: [string, string]
  lip: string
  deck: [string, string]
  sky: [string, string]
  sun: string
  /** Tyre marks, as rgba. */
  skid: [number, number, number, number]
}
export const WATER = { deep: '#1f9fdc', ripple: '#7fd6f5', foam: '#e6faff' }
export const LOOKS: Record<Theme, Look> = {
  street: {
    road: '#565f73', shoulder: '#4a5266', dash: '#fff6da', bump: '#2f3548', kerb: [BRAND.red, '#fff4d8'], grass: ['#a5dc3c', '#9ad636'], lip: '#5c9f2f',
    deck: ['#cfd5e2', '#a9b2c8'], sky: ['#00c4dc', '#a4f4f2'], sun: '#fff3dc', skid: [0.03, 0.035, 0.06, 0.6],
  },
  rally: {
    road: '#cb7644', shoulder: '#b7663a', dash: null, bump: '#73391d', kerb: ['#fb4130', '#fff0cf'], grass: ['#f7bd5c', '#f3b451'], lip: '#b9683c',
    deck: ['#d9b48c', '#b98a63'], sky: ['#1fc3cf', '#ffe9bd'], sun: '#ffe2b4', skid: [0.2, 0.085, 0.035, 0.6],
  },
  circuit: {
    road: '#4f576b', shoulder: '#444b5f', dash: '#f4f1e4', bump: '#2a3042', kerb: [BRAND.red, '#fff8e3'], grass: ['#7ed957', '#74d150'], lip: '#3f9a4c',
    deck: ['#c8ccd6', '#9aa1b1'], sky: ['#00c9e2', '#b6f7f4'], sun: '#fff6e4', skid: [0.03, 0.03, 0.045, 0.62],
  },
}
