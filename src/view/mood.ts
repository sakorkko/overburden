import { Color, Vector2 } from 'three/webgpu'
import { renderGroup, uniform } from 'three/tsl'
import { placeIndexAt } from '../sim/content.ts'

/** Camera position in tile space, for everything that slides slower than the rock. */
export const eye = uniform(new Vector2()).setGroup(renderGroup)

/** How a stratum feels: its light, its air and how its rock breaks. Colours are for multiplying light, not for looking at. */
export interface Mood {
  /** Light with no source: how a place looks away from the lamp. */
  ambient: Color
  /** Tint of rock and tunnel that has been seen but is not lit now. */
  recall: Color
  /** The back wall of a tunnel. */
  wall: Color
  haze: Color
  /** Rock nobody has looked at. */
  dark: Color
  /** Thin light along a cut edge, and the colour of far-off sparks. */
  edge: Color
  /** How far the rock's relief pushes its edge about, in tiles. */
  ragged: number
  wet: number
  dust: number
  /** Strength of whatever glows in the rock itself. */
  pores: number
  /** Grade: shadows and highlights lean towards these. */
  shadow: Color
  light: Color
}

const mood = (m: Omit<Mood, 'ambient' | 'recall' | 'wall' | 'haze' | 'dark' | 'edge' | 'shadow' | 'light'> & Record<'ambient' | 'recall' | 'wall' | 'haze' | 'dark' | 'edge' | 'shadow' | 'light', string>): Mood => ({
  ...m,
  ambient: new Color(m.ambient), recall: new Color(m.recall), wall: new Color(m.wall), haze: new Color(m.haze), dark: new Color(m.dark), edge: new Color(m.edge), shadow: new Color(m.shadow), light: new Color(m.light),
})

const MOODS: readonly Mood[] = [
  // Dry and close: plum shadows, ember dust.
  mood({ ambient: '#33253e', recall: '#4c3a50', wall: '#5a3f4e', haze: '#5a2f34', dark: '#200f18', edge: '#e08a5a', ragged: 0.3, wet: 0.12, dust: 0.8, pores: 0, shadow: '#1c1430', light: '#ffe2bd' }),
  // A drowned garden: sea-green shade under bone.
  mood({ ambient: '#1f4246', recall: '#4f7a78', wall: '#5f8078', haze: '#2f6a62', dark: '#0e2a2c', edge: '#a8e0c8', ragged: 0.26, wet: 0.35, dust: 0.6, pores: 0, shadow: '#06282e', light: '#fff0d8' }),
  // Cold iron and one warm lamp.
  mood({ ambient: '#26323f', recall: '#5a6876', wall: '#5d6468', haze: '#33505a', dark: '#141a22', edge: '#8fb4b8', ragged: 0.24, wet: 0.9, dust: 0.55, pores: 0, shadow: '#0a1826', light: '#ffe6c8' }),
  // Deep water with light inside it.
  mood({ ambient: '#173560', recall: '#4678a0', wall: '#16304a', haze: '#164a7a', dark: '#08183a', edge: '#7fe8f0', ragged: 0.2, wet: 0.9, dust: 0.5, pores: 0, shadow: '#04103a', light: '#eafcff' }),
  // Something alive, and it knows.
  mood({ ambient: '#33204e', recall: '#6a4a86', wall: '#553058', haze: '#431641', dark: '#1c0a2a', edge: '#ff7ac0', ragged: 0.36, wet: 1.5, dust: 0.7, pores: 2.2, shadow: '#16062c', light: '#ffe0ea' }),
]
export const moodOf = (place: number) => MOODS[place]!

/** What the rock of each place is made of, top to bottom. */
export const ROCK_COLORS = ['#a8583a', '#c79a7c', '#6e4c48', '#3d6f7d', '#3a3150'] as const
export const rockColor = (depth: number) => ROCK_COLORS[placeIndexAt(depth)]!
