import type { ThemeId } from '../types/game';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  cityTag: string;
  timeOfDay: string;
  skyStops: Array<{ offset: number; color: string }>;
  sunColor: string;
  sunGlow: string;
  sunY: number; // fraction of height
  sunX: number; // fraction of width
  isNight: boolean;
  hasFireworks: boolean;
  hasStars: boolean;
  cloudColor: string;
  cloudHighlight: string;
  farLayer: string;
  midLayer: string;
  nearLayer: string;
  roofAccent: string;
  windowGlow: string;
  flagColors: string[];
  buntingColors: string[];
  calloutPrimary: string;
  calloutSecondary: string;
  hudAccent: string;
  hazeColor: string;
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  ahmedabad: {
    id: 'ahmedabad',
    name: 'Ahmedabad Pols',
    cityTag: 'Gujarat · Daylight',
    timeOfDay: 'Bright Uttarayan Noon',
    skyStops: [
      { offset: 0, color: '#0369a1' },
      { offset: 0.42, color: '#38bdf8' },
      { offset: 0.78, color: '#bae6fd' },
      { offset: 1, color: '#fef3c7' },
    ],
    sunColor: '#fef9c3',
    sunGlow: 'rgba(254, 240, 138, 0.45)',
    sunX: 0.8,
    sunY: 0.2,
    isNight: false,
    hasFireworks: false,
    hasStars: false,
    cloudColor: 'rgba(255, 255, 255, 0.82)',
    cloudHighlight: 'rgba(255, 251, 235, 0.96)',
    farLayer: '#7ea2be',
    midLayer: '#c27b56',
    nearLayer: '#8c4327',
    roofAccent: '#e2a76f',
    windowGlow: 'rgba(254, 240, 138, 0.5)',
    flagColors: ['#f97316', '#e11d48', '#fbbf24', '#0d9488', '#7c3aed'],
    buntingColors: ['#f97316', '#fde047', '#e11d48', '#14b8a6', '#f43f5e'],
    calloutPrimary: 'KAI PO CHE!',
    calloutSecondary: 'AEY LAPET!',
    hudAccent: '#f97316',
    hazeColor: 'rgba(254, 243, 199, 0.28)',
  },
  delhi: {
    id: 'delhi',
    name: 'Old Delhi',
    cityTag: 'Chandni Chowk · Sunset',
    timeOfDay: 'Golden Dusk Horizon',
    skyStops: [
      { offset: 0, color: '#312e81' },
      { offset: 0.3, color: '#7c2d6e' },
      { offset: 0.58, color: '#c2410c' },
      { offset: 0.82, color: '#f59e0b' },
      { offset: 1, color: '#fde68a' },
    ],
    sunColor: '#fffbeb',
    sunGlow: 'rgba(251, 146, 60, 0.55)',
    sunX: 0.22,
    sunY: 0.62,
    isNight: false,
    hasFireworks: false,
    hasStars: false,
    cloudColor: 'rgba(251, 146, 60, 0.42)',
    cloudHighlight: 'rgba(254, 243, 199, 0.65)',
    farLayer: '#6e2e4d',
    midLayer: '#4a1f36',
    nearLayer: '#2a1222',
    roofAccent: '#833339',
    windowGlow: 'rgba(253, 224, 71, 0.88)',
    flagColors: ['#fbbf24', '#f43f5e', '#fb923c', '#2dd4bf', '#fde047'],
    buntingColors: ['#fde047', '#fb923c', '#f43f5e', '#c084fc'],
    calloutPrimary: 'BO KATA!',
    calloutSecondary: 'KHICH LE!',
    hudAccent: '#f59e0b',
    hazeColor: 'rgba(251, 146, 60, 0.26)',
  },
  jaipur: {
    id: 'jaipur',
    name: 'Jaipur Uttarayan',
    cityTag: 'Pink City · Night Mode',
    timeOfDay: 'Lantern & Firework Night',
    skyStops: [
      { offset: 0, color: '#090920' },
      { offset: 0.4, color: '#171547' },
      { offset: 0.74, color: '#3b1d5e' },
      { offset: 1, color: '#863a5f' },
    ],
    sunColor: '#fef3c7',
    sunGlow: 'rgba(254, 243, 199, 0.28)',
    sunX: 0.78,
    sunY: 0.18,
    isNight: true,
    hasFireworks: true,
    hasStars: true,
    cloudColor: 'rgba(88, 60, 130, 0.25)',
    cloudHighlight: 'rgba(196, 181, 253, 0.16)',
    farLayer: '#241744',
    midLayer: '#301638',
    nearLayer: '#1a0c26',
    roofAccent: '#b4536f',
    windowGlow: 'rgba(251, 191, 36, 0.92)',
    flagColors: ['#fbbf24', '#fb7185', '#38bdf8', '#c084fc', '#34d399'],
    buntingColors: ['#fde047', '#fb7185', '#f97316', '#38bdf8'],
    calloutPrimary: 'KAI PO CHE!',
    calloutSecondary: 'BO KATA!',
    hudAccent: '#fbbf24',
    hazeColor: 'rgba(244, 114, 182, 0.18)',
  },
};

export const THEME_ORDER: ThemeId[] = ['ahmedabad', 'delhi', 'jaipur'];
