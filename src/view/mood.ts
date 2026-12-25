import { Color, Vector2, type Node } from 'three/webgpu'
import { mix, renderGroup, smoothstep, uniform } from 'three/tsl'
import { placeIndexAt } from '../sim/content.ts'

/** Camera position in tile space, for everything that slides slower than the rock. */
export const eye = uniform(new Vector2()).setGroup(renderGroup)

/** How a stratum feels: its light, its air and how its rock breaks. Colours are for multiplying light, not for looking at. */
export interface Mood {
  /** Light with no source: how a place looks away from the lamp. */
  ambient: Color
  /** Tint of rock and tunnel that has been seen but is not lit now. */
  recall: Color
  /** The back wall of a tunnel, and how bright its stone is. */
  wall: Color
  back: number
  haze: Color
  /** How bright rock stays once it has been seen: less and less of it with depth. */
  kept: number
  /** How much of its colour it keeps then. */
  vivid: number
  /** How far what lies away from the Bell sinks back into the dark, 0 to 1: more and more with depth. */
  gloom: number
  /** How much of its own colour the stone gives up in the lamp's light. */
  yields: number
  /** How strongly ore stains the rock round it. */
  stain: number
  /** How dark the line is where two patches of rock meet. */
  fault: number
  /** How strongly the joints between tiles show. */
  joints: number
  /** Rock nobody has looked at. */
  dark: Color
  /** Thin light along a cut edge, and the colour of far-off sparks. */
  edge: Color
  /** How far the rock's relief pushes its edge about, in tiles. */
  ragged: number
  /** How brightly the edges that look up catch what light there is. */
  rim: number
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
  mood({ ambient: '#33253e', recall: '#4c3a50', wall: '#6e4c50', back: 11, haze: '#5a2f34', dark: '#200f18', edge: '#e08a5a', kept: 1.7, vivid: 1, gloom: 0.25, yields: 0, stain: 0.5, fault: 0.6, joints: 0.6, ragged: 0.3, rim: 1, wet: 0.12, dust: 0.8, pores: 0, shadow: '#1c1430', light: '#ffe2bd' }),
  // A drowned garden: sea-green shade under bone.
  mood({ ambient: '#1f4246', recall: '#4f7a78', wall: '#5f8078', back: 3.5, haze: '#2f6a62', dark: '#0e2a2c', edge: '#a8e0c8', kept: 1.5, vivid: 1, gloom: 0.35, yields: 0, stain: 0.45, fault: 0.25, joints: 0.2, ragged: 0.26, rim: 0.6, wet: 0.35, dust: 0.6, pores: 0, shadow: '#06282e', light: '#fff0d8' }),
  // Cold iron and one warm lamp.
  mood({ ambient: '#26323f', recall: '#5a6876', wall: '#626c72', back: 14, haze: '#33505a', dark: '#141a22', edge: '#8fb4b8', kept: 1.25, vivid: 1, gloom: 0.5, yields: 0, stain: 0.45, fault: 0.75, joints: 0, ragged: 0.24, rim: 0.7, wet: 0.9, dust: 0.55, pores: 0, shadow: '#0a1826', light: '#ffe6c8' }),
  // Deep water with light inside it.
  mood({ ambient: '#173560', recall: '#4678a0', wall: '#2c5878', back: 14, haze: '#164a7a', dark: '#08183a', edge: '#7fe8f0', kept: 1.0, vivid: 1, gloom: 0.7, yields: 0.3, stain: 0.3, fault: 0.6, joints: 0.2, ragged: 0.2, rim: 0.45, wet: 0.9, dust: 0.5, pores: 0, shadow: '#04103a', light: '#eafcff' }),
  // Something alive, and it knows.
  mood({ ambient: '#33204e', recall: '#6a4a86', wall: '#553058', back: 28, haze: '#561c54', dark: '#1c0a2a', edge: '#ff7ac0', kept: 0.8, vivid: 0.6, gloom: 0.9, yields: 0.35, stain: 0.3, fault: 0.3, joints: 0, ragged: 0.36, rim: 0.6, wet: 0.5, dust: 0.7, pores: 1.1, shadow: '#16062c', light: '#ffe0ea' }),
]
/** How much of its brightness this place leaves to what has been seen, next to the first one. */
export const kept = uniform(1).setGroup(renderGroup)
export const gloom = uniform(0).setGroup(renderGroup)
/** What is left of the light on something seen before, this many tiles from the Bell. */
export const recede = (far: Node<'float'>) => mix(1, 0.35, smoothstep(4, 11, far).mul(gloom))
export const moodOf = (place: number) => MOODS[place]!

/** What the rock of each place is made of, top to bottom. */
export const ROCK_COLORS = ['#a8583a', '#c79a7c', '#6e4c48', '#3d6f7d', '#3a3150'] as const
export const rockColor = (depth: number) => ROCK_COLORS[placeIndexAt(depth)]!
/** What it breaks into: colours of its beds. */
const SHARDS = [['#a8583a', '#c98a62', '#6e3230'], ['#a39a84', '#c9b496', '#5f6c62'], ['#6e4c48', '#8f5a3a', '#46525a'], ['#3d6f7d', '#6aa6b8', '#234a68'], ['#5a3a70', '#8a5494', '#35254e']] as const
export const shardColor = (depth: number) => SHARDS[placeIndexAt(depth)]![Math.floor(Math.random() * 3)]!
