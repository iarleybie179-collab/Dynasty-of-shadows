import { CharacterId } from './types';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  weapon: string;
  portraitUrl: string | null;
  maxHp: number;
  maxMp: number;
  maxJumps: number;
  speedMult: number;
  damageMult: number;
  mpRegen: number;
  attackRangeBonus: number;
  slashOuterColor: string;
  slashInnerColor: string;
  accentColor: string;
  summary: string;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'spartan',
    name: 'Kaelen',
    title: 'Iron Crest',
    weapon: 'War Cleaver',
    portraitUrl: '/assets/aistudio/IMG-20261129-WA0000_a2cfdf03.jpg',
    maxHp: 120,
    maxMp: 75,
    maxJumps: 2,
    speedMult: 1.02,
    damageMult: 1.18,
    mpRegen: 3.5,
    attackRangeBonus: 8,
    slashOuterColor: '#f87171',
    slashInnerColor: '#fef08a',
    accentColor: '#dc2626',
    summary: '120 HP · +18% DMG',
  },
  {
    id: 'crow',
    name: 'Corvus',
    title: 'Gravebreaker',
    weapon: 'Iron Maul',
    portraitUrl: '/assets/aistudio/IMG-20261129-WA0001_226fe736.jpg',
    maxHp: 115,
    maxMp: 85,
    maxJumps: 2,
    speedMult: 0.96,
    damageMult: 1.35,
    mpRegen: 4.0,
    attackRangeBonus: 14,
    slashOuterColor: '#a3e635',
    slashInnerColor: '#ecfccb',
    accentColor: '#84cc16',
    summary: '115 HP · +35% DMG',
  },
  {
    id: 'mushroom',
    name: 'Mycel',
    title: 'Spore Knight',
    weapon: 'Spore Mace',
    portraitUrl: '/assets/aistudio/IMG-20261129-WA0002_de12f3a7.jpg',
    maxHp: 95,
    maxMp: 115,
    maxJumps: 3,
    speedMult: 1.12,
    damageMult: 0.96,
    mpRegen: 7.0,
    attackRangeBonus: 4,
    slashOuterColor: '#22d3ee',
    slashInnerColor: '#cffafe',
    accentColor: '#06b6d4',
    summary: 'Triple Jump · +12% SPD',
  },
  {
    id: 'knight',
    name: 'Vesper',
    title: 'Ashen Blade',
    weapon: 'Greatsword',
    portraitUrl: null,
    maxHp: 100,
    maxMp: 85,
    maxJumps: 2,
    speedMult: 1.04,
    damageMult: 1.05,
    mpRegen: 4.0,
    attackRangeBonus: 6,
    slashOuterColor: '#cbd5e1',
    slashInnerColor: '#ffffff',
    accentColor: '#b91c1c',
    summary: '100 HP · Balanced',
  },
];

export function getCharacterDef(id: CharacterId): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}
