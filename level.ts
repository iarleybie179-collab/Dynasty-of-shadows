import { BiomeId, DEFAULT_BIOME_ID } from './biomes';
import { Breakable, Candle, Chest, Enemy, Platform } from './types';

export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 1040;
export const SANCTUARY_CENTER_X = 1670;
export const FLOOR_Y = 820;
export const CURRENT_BIOME_ID: BiomeId = DEFAULT_BIOME_ID;

export interface LevelBlueprint {
  biomeId: BiomeId;
  worldWidth: number;
  worldHeight: number;
  sanctuaryCenterX: number;
  floorY: number;
  platforms: Platform[];
  candles: Candle[];
  chests: Chest[];
  breakables: Breakable[];
  enemies: Enemy[];
}

export function createPlatforms(): Platform[] {
  return [
    // Main continuous bedrock floor across the ruins
    { id: 'floor-west', x: 0, y: FLOOR_Y, w: 1380, h: 240, style: 'masonry' },
    { id: 'floor-sanctuary-left-step', x: 1380, y: 798, w: 140, h: 260, style: 'step' },
    { id: 'floor-sanctuary-dais', x: 1520, y: 778, w: 300, h: 280, style: 'arch-floor' },
    { id: 'floor-sanctuary-right-step', x: 1820, y: 798, w: 160, h: 260, style: 'step' },
    { id: 'floor-east', x: 1980, y: FLOOR_Y, w: 1620, h: 240, style: 'masonry' },

    // Boundary stone walls
    { id: 'wall-left', x: -40, y: 0, w: 100, h: WORLD_HEIGHT, style: 'masonry' },
    { id: 'wall-right', x: WORLD_WIDTH - 60, y: 0, w: 100, h: WORLD_HEIGHT, style: 'masonry' },
    { id: 'ceiling-cap', x: 0, y: -40, w: WORLD_WIDTH, h: 90, style: 'masonry' },

    // Right-side Sanctuary stepped masonry (matching screenshot right foreground)
    { id: 'sanc-block-1', x: 1990, y: 748, w: 110, h: 72, style: 'masonry' },
    { id: 'sanc-block-2', x: 2070, y: 678, w: 120, h: 142, style: 'masonry' },
    { id: 'sanc-ledge-high', x: 1880, y: 585, w: 160, h: 24, oneWay: true, style: 'slab' },
    { id: 'sanc-ledge-left-high', x: 1300, y: 585, w: 160, h: 24, oneWay: true, style: 'slab' },

    // West Wing — Reliquary Crypt platforms
    { id: 'west-step-1', x: 1140, y: 735, w: 120, h: 22, oneWay: true, style: 'slab' },
    { id: 'west-bridge-1', x: 920, y: 650, w: 200, h: 24, oneWay: true, style: 'slab' },
    { id: 'west-pillar-ledge', x: 690, y: 710, w: 160, h: 24, oneWay: true, style: 'slab' },
    { id: 'west-upper-gallery', x: 480, y: 570, w: 260, h: 24, oneWay: true, style: 'slab' },
    { id: 'west-reliquary-dais', x: 140, y: 680, w: 260, h: 140, style: 'masonry' },
    { id: 'west-reliquary-step', x: 400, y: 750, w: 90, h: 70, style: 'step' },

    // East Wing — Belltower Ascent & Warden Choir Arena
    { id: 'east-arch-1', x: 2240, y: 620, w: 180, h: 24, oneWay: true, style: 'slab' },
    { id: 'east-pillar-mid', x: 2460, y: 705, w: 140, h: 24, oneWay: true, style: 'slab' },
    { id: 'east-high-balcony', x: 2480, y: 525, w: 180, h: 24, oneWay: true, style: 'slab' },
    { id: 'boss-plat-left', x: 2740, y: 685, w: 150, h: 22, oneWay: true, style: 'slab' },
    { id: 'boss-plat-right', x: 3180, y: 685, w: 150, h: 22, oneWay: true, style: 'slab' },
    { id: 'boss-altar-step', x: 3390, y: 760, w: 150, h: 60, style: 'step' },
  ];
}

export function createCandles(): Candle[] {
  const spots: Array<[number, number, number, boolean?]> = [
    // Central Sanctuary dense candle clusters (inspired directly by reference)
    [1315, FLOOR_Y, 1.0, true],
    [1342, FLOOR_Y, 0.85, false],
    [1405, 798, 1.1, true],
    [1448, 798, 0.9, false],
    [1495, 798, 1.15, true],
    [1548, 778, 1.05, true],
    [1578, 778, 0.8, false],
    [1762, 778, 1.0, true],
    [1792, 778, 1.2, false],
    [1846, 798, 1.05, true],
    [1892, 798, 0.85, false],
    [1948, 798, 1.1, true],
    [2005, 748, 0.95, true],
    [2095, 678, 1.05, true],
    [1910, 585, 0.9, false],
    [1350, 585, 0.9, false],

    // West Wing candles
    [1175, 735, 0.9, false],
    [985, 650, 1.0, true],
    [760, 710, 0.95, false],
    [605, 570, 1.05, true],
    [420, 750, 0.9, false],
    [290, 680, 1.15, true],
    [195, 680, 1.0, true],
    [820, FLOOR_Y, 1.0, true],
    [610, FLOOR_Y, 0.85, false],

    // East Wing & Boss Arena candles
    [2290, 620, 1.0, true],
    [2520, 705, 0.95, false],
    [2555, 525, 1.1, true],
    [2700, FLOOR_Y, 1.0, true],
    [2800, 685, 0.95, false],
    [2960, FLOOR_Y, 1.15, true],
    [3140, FLOOR_Y, 1.1, true],
    [3245, 685, 0.95, false],
    [3445, 760, 1.2, true],
  ];

  return spots.map(([x, y, scale, cluster], idx) => ({
    x,
    y,
    height: 12 + (idx % 4) * 4,
    scale,
    phase: idx * 1.37,
    cluster,
    flameBoost: 0,
  }));
}

export function createChests(): Chest[] {
  return [
    {
      id: 'chest-sanctuary',
      x: 1634,
      y: 778 - 44,
      w: 72,
      h: 44,
      opened: false,
      openAnim: 0,
      title: 'Relic of Crimson Crescent',
      rewardEssence: 450,
      rewardVials: 2,
      unlockSkill: 'crescent',
    },
    {
      id: 'chest-west-reliquary',
      x: 190,
      y: 680 - 44,
      w: 68,
      h: 44,
      opened: false,
      openAnim: 0,
      title: 'Sigil of Umbral Parry',
      rewardEssence: 600,
      rewardVials: 2,
      unlockSkill: 'parry',
    },
  ];
}

export function createBreakables(): Breakable[] {
  return [
    { id: 'urn-sanc-l', x: 1270, y: FLOOR_Y - 34, w: 26, h: 34, hp: 1, kind: 'urn', broken: false, hitFlash: 0, essence: 65 },
    { id: 'urn-sanc-r', x: 2020, y: 748 - 34, w: 26, h: 34, hp: 1, kind: 'urn', broken: false, hitFlash: 0, essence: 75 },
    { id: 'crate-w-1', x: 1035, y: 650 - 38, w: 34, h: 38, hp: 2, kind: 'crate', broken: false, hitFlash: 0, essence: 110 },
    { id: 'urn-w-2', x: 750, y: FLOOR_Y - 34, w: 26, h: 34, hp: 1, kind: 'urn', broken: false, hitFlash: 0, essence: 80 },
    { id: 'rel-w-3', x: 540, y: 570 - 40, w: 32, h: 40, hp: 2, kind: 'reliquary', broken: false, hitFlash: 0, essence: 150 },
    { id: 'urn-e-1', x: 2335, y: 620 - 34, w: 26, h: 34, hp: 1, kind: 'urn', broken: false, hitFlash: 0, essence: 90 },
    { id: 'crate-e-2', x: 2545, y: 525 - 38, w: 34, h: 38, hp: 2, kind: 'crate', broken: false, hitFlash: 0, essence: 140 },
    { id: 'urn-e-3', x: 2650, y: FLOOR_Y - 34, w: 26, h: 34, hp: 1, kind: 'urn', broken: false, hitFlash: 0, essence: 85 },
  ];
}

export function createEnemies(): Enemy[] {
  return [
    {
      id: 'sentinel-w1',
      kind: 'sentinel',
      name: 'Ashbound Sentinel',
      x: 920,
      y: FLOOR_Y - 66,
      vx: 0,
      vy: 0,
      w: 38,
      h: 66,
      facing: 1,
      hp: 85,
      maxHp: 85,
      patrolMinX: 740,
      patrolMaxX: 1180,
      state: 'patrol',
      stateTimer: 0,
      hitFlash: 0,
      animTime: 0,
      essenceReward: 180,
      grounded: true,
    },
    {
      id: 'wisp-w1',
      kind: 'wisp',
      name: 'Censer Wraith',
      x: 640,
      y: 590,
      vx: 0,
      vy: 0,
      w: 32,
      h: 44,
      facing: 1,
      hp: 55,
      maxHp: 55,
      patrolMinX: 460,
      patrolMaxX: 820,
      state: 'patrol',
      stateTimer: 0,
      hitFlash: 0,
      animTime: 1.2,
      essenceReward: 160,
      grounded: false,
    },
    {
      id: 'sentinel-w2',
      kind: 'sentinel',
      name: 'Ashbound Sentinel',
      x: 490,
      y: FLOOR_Y - 66,
      vx: 0,
      vy: 0,
      w: 38,
      h: 66,
      facing: -1,
      hp: 95,
      maxHp: 95,
      patrolMinX: 420,
      patrolMaxX: 690,
      state: 'patrol',
      stateTimer: 0,
      hitFlash: 0,
      animTime: 0.4,
      essenceReward: 210,
      grounded: true,
    },
    {
      id: 'sentinel-e1',
      kind: 'sentinel',
      name: 'Choir Halberdier',
      x: 2350,
      y: FLOOR_Y - 66,
      vx: 0,
      vy: 0,
      w: 38,
      h: 66,
      facing: -1,
      hp: 100,
      maxHp: 100,
      patrolMinX: 2210,
      patrolMaxX: 2640,
      state: 'patrol',
      stateTimer: 0,
      hitFlash: 0,
      animTime: 0.8,
      essenceReward: 220,
      grounded: true,
    },
    {
      id: 'wisp-e1',
      kind: 'wisp',
      name: 'Censer Wraith',
      x: 2490,
      y: 560,
      vx: 0,
      vy: 0,
      w: 32,
      h: 44,
      facing: -1,
      hp: 60,
      maxHp: 60,
      patrolMinX: 2230,
      patrolMaxX: 2630,
      state: 'patrol',
      stateTimer: 0,
      hitFlash: 0,
      animTime: 2.0,
      essenceReward: 180,
      grounded: false,
    },
    {
      id: 'boss-warden',
      kind: 'warden',
      name: 'Vespera, Choir Warden',
      x: 3180,
      y: FLOOR_Y - 104,
      vx: 0,
      vy: 0,
      w: 56,
      h: 104,
      facing: -1,
      hp: 420,
      maxHp: 420,
      patrolMinX: 2710,
      patrolMaxX: 3350,
      state: 'patrol',
      stateTimer: 0,
      hitFlash: 0,
      animTime: 0,
      essenceReward: 1200,
      isBoss: true,
      attackPhase: 0,
      grounded: true,
    },
  ];
}

export function createLevelBlueprint(biomeId: BiomeId = CURRENT_BIOME_ID): LevelBlueprint {
  return {
    biomeId,
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    sanctuaryCenterX: SANCTUARY_CENTER_X,
    floorY: FLOOR_Y,
    platforms: createPlatforms(),
    candles: createCandles(),
    chests: createChests(),
    breakables: createBreakables(),
    enemies: createEnemies(),
  };
}

