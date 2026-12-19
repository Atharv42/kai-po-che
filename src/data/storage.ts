import type { CustomKiteDesign, KitePatternStyle, KiteTailStyle, PlayerProgress } from '../types/game';
import {
  CAREER_STAGES,
  FIRKI_CATALOG,
  KITE_CATALOG,
  MANJHA_CATALOG,
} from './catalog';

const STORAGE_KEY = 'kai-po-che-progress-v1';
const CLIENT_ID_KEY = 'kai-po-che-client-id-v1';
const NICKNAME_KEY = 'kai-po-che-nickname-v1';
const CUSTOM_DESIGN_KEY = 'kai-po-che-custom-design-v1';

export const FESTIVAL_PALETTE = [
  { name: 'Saffron', hex: '#f97316' },
  { name: 'Magenta', hex: '#db2777' },
  { name: 'Turquoise', hex: '#0d9488' },
  { name: 'Gold', hex: '#eab308' },
  { name: 'Emerald', hex: '#16a34a' },
  { name: 'Indigo', hex: '#4f46e5' },
  { name: 'Vermilion', hex: '#e11d48' },
  { name: 'Ivory', hex: '#fef3c7' },
] as const;

const VALID_PATTERNS: Set<KitePatternStyle> = new Set([
  'diamond',
  'stripes',
  'sunburst',
  'polka',
  'tricolor',
]);
const VALID_TAILS: Set<KiteTailStyle> = new Set(['ribbon', 'tassels', 'lantern']);

export function createDefaultCustomDesign(): CustomKiteDesign {
  return {
    primaryColor: '#f97316',
    secondaryColor: '#fde047',
    pattern: 'diamond',
    tailStyle: 'ribbon',
    slogan: '',
  };
}

export function sanitizeCustomDesign(raw?: Partial<CustomKiteDesign> | null): CustomKiteDesign {
  const def = createDefaultCustomDesign();
  if (!raw || typeof raw !== 'object') return def;
  const hexOk = (c: unknown): c is string =>
    typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
  const slogan =
    typeof raw.slogan === 'string'
      ? raw.slogan.replace(/[^\w\s!?.-]/g, '').trim().slice(0, 12)
      : '';
  return {
    primaryColor: hexOk(raw.primaryColor) ? raw.primaryColor : def.primaryColor,
    secondaryColor: hexOk(raw.secondaryColor) ? raw.secondaryColor : def.secondaryColor,
    pattern: raw.pattern && VALID_PATTERNS.has(raw.pattern) ? raw.pattern : def.pattern,
    tailStyle: raw.tailStyle && VALID_TAILS.has(raw.tailStyle) ? raw.tailStyle : def.tailStyle,
    slogan,
  };
}

export function loadCustomDesign(): CustomKiteDesign {
  try {
    const raw = window.localStorage.getItem(CUSTOM_DESIGN_KEY);
    if (!raw) return createDefaultCustomDesign();
    return sanitizeCustomDesign(JSON.parse(raw) as Partial<CustomKiteDesign>);
  } catch {
    return createDefaultCustomDesign();
  }
}

export function saveCustomDesign(design: CustomKiteDesign): CustomKiteDesign {
  const clean = sanitizeCustomDesign(design);
  try {
    window.localStorage.setItem(CUSTOM_DESIGN_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota/privacy failures
  }
  return clean;
}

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
