export type BiomeId = 'gothic_sanctuary' | 'frozen_catacomb' | 'sunken_nave';

export interface BiomePalette {
  voidTop: string;
  voidMid: string;
  voidBottom: string;
  outline: string;
  stoneRamp: [string, string, string, string, string]; // darkest -> brightest
  farWallRamp: [string, string, string];
  archTrim: string;
  archHighlight: string;
  mossRamp: [string, string, string];
  rootBarkRamp: [string, string, string];
  sporeBud: string;
  bannerDark: string;
  bannerMid: string;
  bannerLight: string;
  bannerGold: string;
  moonlightTint: string;
  mistColor: string;
  ashMoteColor: string;
  candleFlameCore: string;
  candleFlameOuter: string;
  candleWax: [string, string, string];
  vignetteEdge: string;
}

export interface BiomePropStyle {
  ceilingRootsDensity: number;
  floorMossDensity: number;
  hasMoonlightShafts: boolean;
  hasFloatingAsh: boolean;
  hasGroundMist: boolean;
  hangingAccentType: 'spores' | 'icicles' | 'barnacles';
}

export interface BiomeTheme {
  id: BiomeId;
  displayName: string;
  palette: BiomePalette;
  props: BiomePropStyle;
}

export const DEFAULT_BIOME_ID: BiomeId = 'gothic_sanctuary';

export const BIOME_THEMES: Record<BiomeId, BiomeTheme> = {
  gothic_sanctuary: {
    id: 'gothic_sanctuary',
    displayName: 'Sanctum of Ash',
    palette: {
      voidTop: '#04060a',
      voidMid: '#0a1019',
      voidBottom: '#06080d',
      outline: '#070a0f',
      stoneRamp: ['#0d121b', '#192230', '#2b384c', '#475973', '#7388a6'],
      farWallRamp: ['#090d14', '#101622', '#172030'],
      archTrim: '#1c2636',
      archHighlight: '#364761',
      mossRamp: ['#1b2c27', '#2b473d', '#43695b'],
      rootBarkRamp: ['#090c12', '#151d29', '#283649'],
      sporeBud: '#809cb8',
      bannerDark: '#261019',
      bannerMid: '#481b2d',
      bannerLight: '#6b2740',
      bannerGold: '#b88f44',
      moonlightTint: 'rgba(104, 136, 178, 0.10)',
      mistColor: 'rgba(34, 48, 68, 0.25)',
      ashMoteColor: 'rgba(198, 214, 234, 0.85)',
      candleFlameCore: '#fff9df',
      candleFlameOuter: '#cde6b0',
      candleWax: ['#7d7868', '#a8a28e', '#dcd6c2'],
      vignetteEdge: 'rgba(4, 6, 10, 0.72)',
    },
    props: {
      ceilingRootsDensity: 1.0,
      floorMossDensity: 1.0,
      hasMoonlightShafts: true,
      hasFloatingAsh: true,
      hasGroundMist: true,
      hangingAccentType: 'spores',
    },
  },
  // Ready-to-extend placeholders for upcoming biomes (Ice & Water)
  frozen_catacomb: {
    id: 'frozen_catacomb',
    displayName: 'Rimebound Catacombs',
    palette: {
      voidTop: '#04080f',
      voidMid: '#0c1826',
      voidBottom: '#070f18',
      outline: '#060a10',
      stoneRamp: ['#101b28', '#1e3045', '#344e6b', '#5b7d9e', '#9ec2de'],
      farWallRamp: ['#0a121c', '#122030', '#1b2e42'],
      archTrim: '#23384f',
      archHighlight: '#5f87ab',
      mossRamp: ['#244354', '#40708a', '#7ec2db'],
      rootBarkRamp: ['#0c1724', '#1a3047', '#355c7d'],
      sporeBud: '#bae6fd',
      bannerDark: '#172536',
      bannerMid: '#243e59',
      bannerLight: '#385d82',
      bannerGold: '#cbd5e1',
      moonlightTint: 'rgba(148, 206, 245, 0.13)',
      mistColor: 'rgba(105, 162, 204, 0.22)',
      ashMoteColor: 'rgba(219, 240, 255, 0.9)',
      candleFlameCore: '#f0f9ff',
      candleFlameOuter: '#7dd3fc',
      candleWax: ['#64748b', '#94a3b8', '#e2e8f0'],
      vignetteEdge: 'rgba(4, 9, 16, 0.68)',
    },
    props: {
      ceilingRootsDensity: 0.75,
      floorMossDensity: 0.85,
      hasMoonlightShafts: true,
      hasFloatingAsh: true,
      hasGroundMist: true,
      hangingAccentType: 'icicles',
    },
  },
  sunken_nave: {
    id: 'sunken_nave',
    displayName: 'Sunken Nave',
    palette: {
      voidTop: '#03080a',
      voidMid: '#08181d',
      voidBottom: '#040d11',
      outline: '#050a0c',
      stoneRamp: ['#0c181d', '#172b33', '#27444d', '#3e636d', '#67949e'],
      farWallRamp: ['#081216', '#102026', '#183038'],
      archTrim: '#1c353d',
      archHighlight: '#3f6e7a',
      mossRamp: ['#13302b', '#1f4f46', '#398070'],
      rootBarkRamp: ['#081417', '#132a2e', '#22494d'],
      sporeBud: '#5eead4',
      bannerDark: '#112429',
      bannerMid: '#1d3c44',
      bannerLight: '#2c5a63',
      bannerGold: '#99b898',
      moonlightTint: 'rgba(94, 204, 198, 0.11)',
      mistColor: 'rgba(32, 92, 98, 0.24)',
      ashMoteColor: 'rgba(176, 238, 232, 0.82)',
      candleFlameCore: '#ecfeff',
      candleFlameOuter: '#5eead4',
      candleWax: ['#5b6e6c', '#829995', '#bdd1cc'],
      vignetteEdge: 'rgba(3, 8, 11, 0.74)',
    },
    props: {
      ceilingRootsDensity: 0.9,
      floorMossDensity: 1.1,
      hasMoonlightShafts: true,
      hasFloatingAsh: true,
      hasGroundMist: true,
      hangingAccentType: 'barnacles',
    },
  },
};

export function getBiomeTheme(id?: BiomeId): BiomeTheme {
  return BIOME_THEMES[id ?? DEFAULT_BIOME_ID] ?? BIOME_THEMES.gothic_sanctuary;
}
