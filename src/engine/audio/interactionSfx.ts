/* ─── Contextual interaction SFX ───
 * Route every interaction cue through AudioEngine so it obeys the user's
 * SFX volume/mute settings, scene reverb, shared-context readiness and cleanup.
 */
import { audioEngine } from './AudioEngine';

export type InteractionSfxType =
  | 'examine'
  | 'pickup'
  | 'door'
  | 'ui_click'
  | 'notification';

const PRESET_BY_TYPE: Record<InteractionSfxType, string> = {
  examine: 'interaction_examine',
  pickup: 'interaction_pickup',
  door: 'interaction_door',
  ui_click: 'interaction_ui',
  notification: 'interaction_notification',
};

/** Play a contextual cue through the shared, user-configurable SFX bus. */
export function playSfx(type: InteractionSfxType): void {
  audioEngine.playSfx(PRESET_BY_TYPE[type]);
}
