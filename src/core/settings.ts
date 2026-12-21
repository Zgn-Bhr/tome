// Settings defaults (spec §11).

import type { Settings } from './models';
import { DEFAULT_BACK_GRIP_KEYS } from './input/keyboard';
import { GAME } from './gamification/config';

export const DEFAULT_SETTINGS: Settings = {
  appearance: { theme: 'default', variant: 'green', jpLabels: true, effects: 'full', burnIn: true },
  folders: ['~/Documents', '~/Downloads'],
  includeSdCards: true,
  gameManuals: true,
  rescanOnLaunch: true,
  defaultFit: 'auto',
  gutters: 'wide',
  autoCrop: true,
  resetZoomOnTurn: false,
  pageTheme: 'paper',
  pageTransition: 'slide',
  zen: false,
  tateHand: 'left',
  portraitTipSeen: false,
  gameIntensity: 'full',
  dailyGoal: GAME.dailyGoalDefault,
  xpModel: 'pages',
  backGripKeys: { ...DEFAULT_BACK_GRIP_KEYS },
  haptics: true,
  reduceMotion: false,
  checkUpdates: true,
  debugOverlay: false,
};

export const GUTTER_PX: Record<Settings['gutters'], number> = { wide: 110, narrow: 40, none: 0 };

/** Portrait is 800 px wide, so its gutters are narrower (0 = to the edge). */
export const PORTRAIT_GUTTER_PX: Record<Settings['gutters'], number> = { wide: 40, narrow: 20, none: 0 };

export function withDefaults(partial: Partial<Settings> | undefined): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    backGripKeys: { ...DEFAULT_SETTINGS.backGripKeys, ...partial?.backGripKeys },
    appearance: { ...DEFAULT_SETTINGS.appearance, ...partial?.appearance },
  };
}
