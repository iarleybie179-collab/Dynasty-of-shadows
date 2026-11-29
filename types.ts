export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';

export type CharacterId = 'spartan' | 'crow' | 'mushroom' | 'knight';

export type AttackDir = 'horizontal' | 'up' | 'down';

export interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  oneWay?: boolean;
  style: 'masonry' | 'slab' | 'step' | 'arch-floor';
}

export interface Candle {
  x: number;
  y: number;
  height: number;
  scale: number;
  phase: number;
  cluster?: boolean;
  flameBoost: number;
}

export interface Chest {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  opened: boolean;
  openAnim: number;
  title: string;
  rewardEssence: number;
  rewardVials: number;
  unlockSkill?: 'crescent' | 'parry';
}

export interface Breakable {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  kind: 'urn' | 'crate' | 'reliquary';
  broken: boolean;
  hitFlash: number;
  essence: number;
}

export type EnemyKind = 'sentinel' | 'wisp' | 'warden';

export type BossAttackPattern = 'dash_slash' | 'leap_slam' | 'heavy_combo';

export interface Enemy {
  id: string;
  kind: EnemyKind;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  patrolMinX: number;
  patrolMaxX: number;
  state:
    | 'patrol'
    | 'guard'
    | 'retreat'
    | 'charge'
    | 'windup'
    | 'attack'
    | 'recover'
    | 'stagger'
    | 'dead';
  stateTimer: number;
  hitFlash: number;
  animTime: number;
  essenceReward: number;
  isBoss?: boolean;
  attackPhase?: number;
  attackPattern?: BossAttackPattern;
  comboIndex?: number;
  attackHitDone?: boolean;
  chargeAttack?: boolean;
  aiCooldown?: number;
  leapLanded?: boolean;
  homeY?: number;
  grounded: boolean;
}

export interface Projectile {
  id: number;
  owner: 'player' | 'enemy';
  kind: 'crescent' | 'wisp_orb' | 'shockwave';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  facing: 1 | -1;
  pierce: boolean;
  color?: string;
  hitIds: Set<string>;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  glow?: boolean;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  life: number;
  maxLife: number;
  pose: 'dash' | 'slash' | 'jump';
  characterId: CharacterId;
}

export interface SlashArc {
  x: number;
  y: number;
  facing: 1 | -1;
  dir: AttackDir;
  comboStep: number;
  life: number;
  maxLife: number;
  radius: number;
  outerColor: string;
  innerColor: string;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface CapeNode {
  x: number;
  y: number;
}

export interface Player {
  characterId: CharacterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpsRemaining: number;
  maxJumps: number;
  speedMult: number;
  damageMult: number;
  mpRegen: number;
  attackRangeBonus: number;
  dashTimer: number;
  dashCooldown: number;
  dashDir: 1 | -1;
  invulnTimer: number;
  hitFlash: number;
  attackTimer: number;
  attackCooldown: number;
  comboStep: number;
  comboResetTimer: number;
  attackDir: AttackDir;
  attackHitIds: Set<string>;
  parryTimer: number;
  parryCooldown: number;
  crescentCooldown: number;
  healFlash: number;
  squashX: number;
  squashY: number;
  animTime: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  mp: number;
  maxMp: number;
  vials: number;
  maxVials: number;
  essence: number;
  crescentUnlocked: boolean;
  parryUnlocked: boolean;
  cape: CapeNode[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
  attackPressed: boolean;
  crescentPressed: boolean;
  healPressed: boolean;
  parryPressed: boolean;
  interactPressed: boolean;
  pausePressed: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  characterId: CharacterId;
  hp: number;
  maxHp: number;
  trailHp: number;
  mp: number;
  maxMp: number;
  vials: number;
  maxVials: number;
  essence: number;
  crescentUnlocked: boolean;
  parryUnlocked: boolean;
  crescentReady: boolean;
  parryReady: boolean;
  dashReady: boolean;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bannerText: string | null;
  interactPrompt: string | null;
  enemiesSlain: number;
  totalEnemies: number;
  chestsOpened: number;
  totalChests: number;
  gamepadConnected: boolean;
  elapsedSeconds: number;
}
