import type { StoreId } from './sim/content.ts'

/** What the player asks of the Bell. The keyboard fills this in. */
export interface Controls {
  left: boolean
  right: boolean
  up: boolean
  down: boolean
  /** True once per press, for one simulation step. */
  pressed(action: Action): boolean
}
export type Action = 'sonar' | StoreId
