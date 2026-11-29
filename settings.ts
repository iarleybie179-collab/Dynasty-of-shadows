import { CharacterId } from './types';

export interface GameSettings {
  selectedSkin: CharacterId;
  muted: boolean;
  masterVolume: number;
  sfxVolume: number;
  showTouch: boolean;
  touchScale: number;
  touchOpacity: number;
  showHints: boolean;
}

const STORAGE_KEY = 'dynasty_of_shadows_settings_v1';

const VALID_SKINS: CharacterId[] = ['spartan', 'crow', 'mushroom', 'knight'];

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

export function getDefaultSettings(): GameSettings {
  return {
    selectedSkin: 'spartan',
    muted: false,
    masterVolume: 0.85,
    sfxVolume: 0.9,
    showTouch: detectTouchDevice(),
    touchScale: 1,
    touchOpacity: 0.85,
    showHints: true,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function loadSettings(): GameSettings {
  const defaults = getDefaultSettings();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      selectedSkin:
        parsed.selectedSkin && VALID_SKINS.includes(parsed.selectedSkin)
          ? parsed.selectedSkin
          : defaults.selectedSkin,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      masterVolume:
        typeof parsed.masterVolume === 'number'
          ? clamp(parsed.masterVolume, 0, 1)
          : defaults.masterVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? clamp(parsed.sfxVolume, 0, 1)
          : defaults.sfxVolume,
      showTouch:
        typeof parsed.showTouch === 'boolean' ? parsed.showTouch : defaults.showTouch,
      touchScale:
        typeof parsed.touchScale === 'number'
          ? clamp(parsed.touchScale, 0.8, 1.3)
          : defaults.touchScale,
      touchOpacity:
        typeof parsed.touchOpacity === 'number'
          ? clamp(parsed.touchOpacity, 0.4, 1)
          : defaults.touchOpacity,
      showHints:
        typeof parsed.showHints === 'boolean' ? parsed.showHints : defaults.showHints,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
