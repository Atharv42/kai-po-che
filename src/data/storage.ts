import type { PlayerProgress } from '../types/game';
import {
  CAREER_STAGES,
  FIRKI_CATALOG,
  KITE_CATALOG,
  MANJHA_CATALOG,
} from './catalog';

const STORAGE_KEY = 'kai-po-che-progress-v1';
const CLIENT_ID_KEY = 'kai-po-che-client-id-v1';
const NICKNAME_KEY = 'kai-po-che-nickname-v1';

export function getOrCreateClientId(): string {
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_KEY);
    if (existing && existing.length >= 6) return existing;
    const generated =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    window.localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }
}

export function loadNickname(): string {
  try {
    return (window.localStorage.getItem(NICKNAME_KEY) ?? '').trim().slice(0, 16);
  } catch {
    return '';
  }
}

export function saveNickname(name: string): void {
  try {
    window.localStorage.setItem(NICKNAME_KEY, name.trim().slice(0, 16));
  } catch {
    // Ignore storage failures
  }
}

export function createDefaultProgress(): PlayerProgress {
  return {
    version: 1,
    coins: 150,
    unlockedKites: ['patang'],
    unlockedManjha: ['saddi'],
    unlockedFirki: ['bamboo'],
    equippedKite: 'patang',
    equippedManjha: 'saddi',
    equippedFirki: 'bamboo',
    completedStages: {},
    highScore: 0,
    totalCuts: 0,
    totalLoots: 0,
    battleRoyaleWins: 0,
    muted: false,
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const defaults = createDefaultProgress();
    return {
      ...defaults,
      ...parsed,
      unlockedKites:
        Array.isArray(parsed.unlockedKites) && parsed.unlockedKites.length > 0
          ? parsed.unlockedKites.filter((id) => id in KITE_CATALOG)
          : defaults.unlockedKites,
      unlockedManjha:
        Array.isArray(parsed.unlockedManjha) && parsed.unlockedManjha.length > 0
          ? parsed.unlockedManjha.filter((id) => id in MANJHA_CATALOG)
          : defaults.unlockedManjha,
      unlockedFirki:
        Array.isArray(parsed.unlockedFirki) && parsed.unlockedFirki.length > 0
          ? parsed.unlockedFirki.filter((id) => id in FIRKI_CATALOG)
          : defaults.unlockedFirki,
      equippedKite:
        parsed.equippedKite && parsed.equippedKite in KITE_CATALOG
          ? parsed.equippedKite
          : defaults.equippedKite,
      equippedManjha:
        parsed.equippedManjha && parsed.equippedManjha in MANJHA_CATALOG
          ? parsed.equippedManjha
          : defaults.equippedManjha,
      equippedFirki:
        parsed.equippedFirki && parsed.equippedFirki in FIRKI_CATALOG
          ? parsed.equippedFirki
          : defaults.equippedFirki,
      completedStages:
        parsed.completedStages && typeof parsed.completedStages === 'object'
          ? parsed.completedStages
          : {},
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota/privacy failures gracefully
  }
}

export function isStageUnlocked(progress: PlayerProgress, stageIndex: number): boolean {
  if (stageIndex === 0) return true;
  const prev = CAREER_STAGES[stageIndex - 1];
  return prev ? Boolean(progress.completedStages[prev.id]) : false;
}
