import { soundEngine } from './audio';
import { getCharacterDef } from './characters';
import {
  FLOOR_Y,
  SANCTUARY_CENTER_X,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  createBreakables,
  createCandles,
  createChests,
  createEnemies,
  createPlatforms,
} from './level';
import { GameRenderer, RenderState } from './renderer';
import {
  Afterimage,
  AttackDir,
  Breakable,
  Candle,
  CharacterId,
  Chest,
  Enemy,
  FloatingText,
  GamePhase,
  HudSnapshot,
  InputState,
  Particle,
  Platform,
  Player,
  Projectile,
  SlashArc,
} from './types';

const GRAVITY = 1950;
const FALL_GRAVITY_MULT = 1.45;
const MAX_FALL_SPEED = 980;
const RUN_SPEED = 285;
const GROUND_ACCEL = 4800;
const GROUND_DECEL = 13500;
const AIR_ACCEL = 2800;
const AIR_DECEL = 3600;
const JUMP_VEL = -700;
const DOUBLE_JUMP_VEL = -630;
const DASH_SPEED = 660;
const DASH_DURATION = 0.145;
const DASH_COOLDOWN = 0.28;
const COYOTE_TIME = 0.11;
const JUMP_BUFFER_TIME = 0.13;

export class GameEngine {
  private phase: GamePhase = 'TITLE';
  private time = 0;
  private elapsedSeconds = 0;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private lastShakeX = 0;
  private lastShakeY = 0;
  private lastStepDt = 0.016;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private nextProjId = 1;

  private platforms: Platform[] = [];
  private candles: Candle[] = [];
  private chests: Chest[] = [];
  private breakables: Breakable[] = [];
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private afterimages: Afterimage[] = [];
  private slashArcs: SlashArc[] = [];
  private floatingTexts: FloatingText[] = [];
  private ambientMotes: Array<{ x: number; y: number; r: number; speed: number; drift: number; phase: number }> = [];

  private selectedCharacter: CharacterId = 'spartan';
  private player!: Player;
  private cameraX = 1100;
  private cameraY = 260;
  private renderer = new GameRenderer();

  // Keyboard & virtual touch state
  private heldKeys = new Set<string>();
  private queuedPresses = new Set<string>();
  private touchHeld = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
  };
  private touchPressQueue = new Set<string>();
  private prevGamepadButtons: boolean[] = [];
  private gamepadConnected = false;

  private lastHudEmit = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  constructor(onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.onHudUpdate = onHudUpdate;
    this.initAmbientMotes();
    this.resetWorld();
  }

  private initAmbientMotes() {
    this.ambientMotes = [];
    for (let i = 0; i < 110; i++) {
      this.ambientMotes.push({
        x: Math.random() * WORLD_WIDTH,
        y: 100 + Math.random() * (FLOOR_Y - 120),
        r: 1 + Math.random() * 2,
        speed: 8 + Math.random() * 14,
        drift: (Math.random() - 0.5) * 14,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public resetWorld() {
    this.platforms = createPlatforms();
    this.candles = createCandles();
    this.chests = createChests();
    this.breakables = createBreakables();
    this.enemies = createEnemies();
    this.projectiles = [];
    this.particles = [];
    this.afterimages = [];
    this.slashArcs = [];
    this.floatingTexts = [];
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.elapsedSeconds = 0;
    this.bannerText = null;
    this.bannerTimer = 0;

    const def = getCharacterDef(this.selectedCharacter);

    // Spawn hero on the right side of the Central Sanctuary (like reference image)
    const startX = 1915;
    const startY = 798 - 56;
    const capeNodes = Array.from({ length: 6 }, (_, i) => ({
      x: startX + 14 + i * 5,
      y: startY + 14 + i * 5,
    }));

    this.player = {
      characterId: def.id,
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      w: 28,
      h: 56,
      facing: -1,
      grounded: true,
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      jumpsRemaining: def.maxJumps,
      maxJumps: def.maxJumps,
      speedMult: def.speedMult,
      damageMult: def.damageMult,
      mpRegen: def.mpRegen,
      attackRangeBonus: def.attackRangeBonus,
      dashTimer: 0,
      dashCooldown: 0,
      dashDir: -1,
      invulnTimer: 0,
      hitFlash: 0,
      attackTimer: 0,
      attackCooldown: 0,
      comboStep: 0,
      comboResetTimer: 0,
      attackDir: 'horizontal',
      attackHitIds: new Set(),
      parryTimer: 0,
      parryCooldown: 0,
      crescentCooldown: 0,
      healFlash: 0,
      squashX: 1,
      squashY: 1,
      animTime: 0,
      hp: def.maxHp,
      maxHp: def.maxHp,
      trailHp: def.maxHp,
      mp: def.maxMp,
      maxMp: def.maxMp,
      vials: 5,
      maxVials: 13,
      essence: 0,
      crescentUnlocked: false,
      parryUnlocked: false,
      cape: capeNodes,
    };

    this.cameraX = SANCTUARY_CENTER_X - 640;
    this.cameraY = 260;
    this.emitHud(true);
  }

  public setCharacter(id: CharacterId) {
    this.selectedCharacter = id;
    const def = getCharacterDef(id);
    if (this.phase === 'TITLE') {
      this.player.characterId = def.id;
      this.player.maxHp = def.maxHp;
      this.player.hp = def.maxHp;
      this.player.trailHp = def.maxHp;
      this.player.maxMp = def.maxMp;
      this.player.mp = def.maxMp;
      this.player.maxJumps = def.maxJumps;
      this.player.jumpsRemaining = def.maxJumps;
      this.player.speedMult = def.speedMult;
      this.player.damageMult = def.damageMult;
      this.player.mpRegen = def.mpRegen;
      this.player.attackRangeBonus = def.attackRangeBonus;
      this.emitHud(true);
    } else {
      this.resetWorld();
    }
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public startGame() {
    soundEngine.unlock();
    if (this.phase === 'VICTORY' || this.phase === 'GAME_OVER') {
      this.resetWorld();
    }
    this.phase = 'PLAYING';
    this.showBanner('Sanctum of Ash', 2.4);
    this.emitHud(true);
  }

  public restartGame() {
    soundEngine.unlock();
    this.resetWorld();
    this.phase = 'PLAYING';
    this.showBanner('Sanctum of Ash', 2.2);
    this.emitHud(true);
  }

  public returnToTitle() {
    this.resetWorld();
    this.phase = 'TITLE';
    this.clearInputs();
    this.emitHud(true);
  }

  public togglePause() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.clearInputs();
      this.emitHud(true);
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.emitHud(true);
    }
  }

  public resumeContinueAfterVictory() {
    if (this.phase === 'VICTORY') {
      this.phase = 'PLAYING';
      this.emitHud(true);
    }
  }

  public clearInputs() {
    this.heldKeys.clear();
    this.queuedPresses.clear();
    this.touchHeld = { left: false, right: false, up: false, down: false, jump: false };
    this.touchPressQueue.clear();
  }

  public handleKeyDown(code: string) {
    if (!this.heldKeys.has(code)) {
      this.queuedPresses.add(code);
    }
    this.heldKeys.add(code);
  }

  public handleKeyUp(code: string) {
    this.heldKeys.delete(code);
  }

  public handleCanvasClick(button: number) {
    soundEngine.unlock();
    if (this.phase !== 'PLAYING') return;
    if (button === 0) {
      this.queuedPresses.add('MouseLeft');
    } else if (button === 2) {
      this.queuedPresses.add('MouseRight');
    }
  }

  public setTouchButton(control: 'left' | 'right' | 'up' | 'down' | 'jump' | 'dash' | 'attack' | 'crescent' | 'heal' | 'interact', active: boolean) {
    soundEngine.unlock();
    if (control === 'left' || control === 'right' || control === 'up' || control === 'down') {
      this.touchHeld[control] = active;
      return;
    }
    if (control === 'jump') {
      if (active && !this.touchHeld.jump) {
        this.touchPressQueue.add('jump');
      }
      this.touchHeld.jump = active;
      return;
    }
    if (active) {
      this.touchPressQueue.add(control);
    }
  }

  private pollInput(): InputState {
    // Poll Gamepad API
    let gpLeft = false;
    let gpRight = false;
    let gpUp = false;
    let gpDown = false;
    let gpJumpHeld = false;
    let gpJumpPressed = false;
    let gpDashPressed = false;
    let gpAttackPressed = false;
    let gpCrescentPressed = false;
    let gpHealPressed = false;
    let gpParryPressed = false;
    let gpInteractPressed = false;
    let gpPausePressed = false;

    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = gamepads.find((g) => g && g.connected) || null;
    this.gamepadConnected = Boolean(gp);

    if (gp) {
      const axisX = gp.axes[0] ?? 0;
      const axisY = gp.axes[1] ?? 0;
      gpLeft = axisX < -0.28 || Boolean(gp.buttons[14]?.pressed);
      gpRight = axisX > 0.28 || Boolean(gp.buttons[15]?.pressed);
      gpUp = axisY < -0.45 || Boolean(gp.buttons[12]?.pressed);
      gpDown = axisY > 0.45 || Boolean(gp.buttons[13]?.pressed);

      const curButtons = gp.buttons.map((b) => Boolean(b.pressed));
      const justBtn = (idx: number) => Boolean(curButtons[idx] && !this.prevGamepadButtons[idx]);

      gpJumpHeld = Boolean(curButtons[0]);
      gpJumpPressed = justBtn(0); // A / Cross
      gpDashPressed = justBtn(1) || justBtn(7); // B / Circle or RT
      gpAttackPressed = justBtn(2); // X / Square
      gpCrescentPressed = justBtn(3); // Y / Triangle
      gpHealPressed = justBtn(4); // LB
      gpParryPressed = justBtn(5); // RB
      gpInteractPressed = justBtn(3) || justBtn(12); // Y or D-pad Up
      gpPausePressed = justBtn(9); // Start

      this.prevGamepadButtons = curButtons;
    } else {
      this.prevGamepadButtons = [];
    }

    const q = this.queuedPresses;
    const tq = this.touchPressQueue;
    const h = this.heldKeys;

    const input: InputState = {
      left: h.has('KeyA') || h.has('ArrowLeft') || this.touchHeld.left || gpLeft,
      right: h.has('KeyD') || h.has('ArrowRight') || this.touchHeld.right || gpRight,
      up: h.has('KeyW') || h.has('ArrowUp') || this.touchHeld.up || gpUp,
      down: h.has('KeyS') || h.has('ArrowDown') || this.touchHeld.down || gpDown,
      jumpHeld: h.has('Space') || h.has('KeyW') || h.has('ArrowUp') || this.touchHeld.jump || gpJumpHeld,
      jumpPressed: q.has('Space') || q.has('KeyW') || q.has('ArrowUp') || tq.has('jump') || gpJumpPressed,
      dashPressed: q.has('ShiftLeft') || q.has('ShiftRight') || q.has('KeyK') || tq.has('dash') || gpDashPressed,
      attackPressed: q.has('KeyJ') || q.has('MouseLeft') || tq.has('attack') || gpAttackPressed,
      crescentPressed: q.has('KeyL') || q.has('MouseRight') || tq.has('crescent') || gpCrescentPressed,
      healPressed: q.has('KeyQ') || q.has('KeyH') || tq.has('heal') || gpHealPressed,
      parryPressed: q.has('KeyU') || q.has('KeyC') || gpParryPressed,
      interactPressed: q.has('KeyE') || q.has('KeyF') || tq.has('interact') || gpInteractPressed,
      pausePressed: q.has('Escape') || q.has('KeyP') || gpPausePressed,
    };

    q.clear();
    tq.clear();
    return input;
  }

  public step(rawDt: number, canvasW: number, canvasH: number, ctx: CanvasRenderingContext2D) {
    const dt = Math.max(0.0001, Math.min(rawDt, 0.05));
    this.lastStepDt = dt;
    this.time += dt;

    const input = this.pollInput();

    if (this.phase === 'TITLE') {
      if (input.pausePressed || input.jumpPressed || input.attackPressed) {
        // Space or Enter handled in React shell as well; keep Title serene
      }
      this.player.animTime += dt;
      this.updateAmbient(dt);
      // Slow atmospheric camera sweep across the Sanctuary monument
      const targetCamX = SANCTUARY_CENTER_X - canvasW * 0.5 + Math.sin(this.time * 0.28) * 140;
      const targetCamY = FLOOR_Y - canvasH * 0.72;
      this.cameraX += (targetCamX - this.cameraX) * Math.min(1, dt * 3);
      this.cameraY += (targetCamY - this.cameraY) * Math.min(1, dt * 3);
      this.updateCape(dt);
      this.renderScene(ctx, canvasW, canvasH, null);
      return;
    }

    if (input.pausePressed && (this.phase === 'PLAYING' || this.phase === 'PAUSED')) {
      this.togglePause();
    }

    if (this.phase === 'PLAYING') {
      this.elapsedSeconds += dt;
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) {
          this.bannerText = null;
        }
      }

      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
        this.updateShake(dt);
        this.updateParticles(dt * 0.25);
      } else {
        this.updatePlayer(dt, input);
        this.updateEnemies(dt);
        this.updateProjectiles(dt);
        this.updateChestsAndBreakables(dt, input);
        this.updateParticles(dt);
        this.updateAfterimages(dt);
        this.updateSlashArcs(dt);
        this.updateFloatingTexts(dt);
        this.updateShake(dt);
      }

      this.updateAmbient(dt);
      this.updateCamera(dt, canvasW, canvasH);
    }

    const nearbyChest = this.findNearbyClosedChest();
    this.renderScene(ctx, canvasW, canvasH, nearbyChest ? nearbyChest.id : null);

    if (this.time - this.lastHudEmit > 0.05) {
      this.emitHud(false);
    }
  }

  private updateAmbient(dt: number) {
    for (const m of this.ambientMotes) {
      m.y -= m.speed * dt;
      m.x += Math.sin(this.time * 1.1 + m.phase) * m.drift * dt;
      if (m.y < 80) {
        m.y = FLOOR_Y - 10;
        m.x = Math.random() * WORLD_WIDTH;
      }
    }
    for (const c of this.candles) {
      if (c.flameBoost > 0) {
        c.flameBoost = Math.max(0, c.flameBoost - dt * 2.5);
      }
      // Subtle flare when player moves fast nearby
      const dx = Math.abs((this.player.x + this.player.w / 2) - c.x);
      const dy = Math.abs((this.player.y + this.player.h) - c.y);
      if (dx < 58 && dy < 70 && (Math.abs(this.player.vx) > 280 || this.player.dashTimer > 0)) {
        c.flameBoost = Math.min(1, c.flameBoost + dt * 5);
      }
    }
  }

  private updatePlayer(dt: number, input: InputState) {
    const p = this.player;
    p.animTime += dt;

    // Smooth recovery timers
    if (p.coyoteTimer > 0) p.coyoteTimer -= dt;
    if (p.jumpBufferTimer > 0) p.jumpBufferTimer -= dt;
    if (p.dashCooldown > 0) p.dashCooldown -= dt;
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.hitFlash > 0) p.hitFlash -= dt;
    if (p.healFlash > 0) p.healFlash -= dt;
    if (p.attackTimer > 0) p.attackTimer -= dt;
    if (p.attackCooldown > 0) p.attackCooldown -= dt;
    if (p.comboResetTimer > 0) p.comboResetTimer -= dt;
    if (p.parryTimer > 0) p.parryTimer -= dt;
    if (p.parryCooldown > 0) p.parryCooldown -= dt;
    if (p.crescentCooldown > 0) p.crescentCooldown -= dt;

    // Passive slight MP regeneration + delayed trail HP drain
    p.mp = Math.min(p.maxMp, p.mp + dt * p.mpRegen);
    if (p.trailHp > p.hp) {
      p.trailHp = Math.max(p.hp, p.trailHp - dt * 38);
    } else {
      p.trailHp = p.hp;
    }

    // Spring squash & stretch back to 1,1
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 16);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 16);

    // Jump buffering
    if (input.jumpPressed) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
    }

    // Facing & Horizontal input
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0 && p.dashTimer <= 0 && p.attackTimer <= 0) {
      p.facing = moveDir as 1 | -1;
    }

    // Dash trigger (short, horizontal, controlled ~0.15s burst with 3 shadow afterimages)
    if (input.dashPressed && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      p.dashTimer = DASH_DURATION;
      p.dashCooldown = DASH_COOLDOWN;
      p.dashDir = (moveDir !== 0 ? moveDir : p.facing) as 1 | -1;
      p.facing = p.dashDir;
      p.invulnTimer = Math.max(p.invulnTimer, DASH_DURATION + 0.04);
      p.vx = p.dashDir * DASH_SPEED;
      p.vy = 0;
      p.squashX = 1.26;
      p.squashY = 0.8;
      const def = getCharacterDef(p.characterId);
      soundEngine.playDash();
      this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, def.accentColor, 8, 190, true);
      // Spawn 3 evenly spaced shadow ghosts behind short dash path
      for (let g = 0; g < 3; g++) {
        this.afterimages.push({
          x: p.x - p.dashDir * (g * 15 + 6),
          y: p.y,
          facing: p.facing,
          life: 0.18 - g * 0.03,
          maxLife: 0.18,
          pose: 'dash',
          characterId: p.characterId,
        });
      }
    }

    // Healing Vial trigger
    if (input.healPressed && p.vials > 0 && p.hp < p.maxHp && p.dashTimer <= 0) {
      p.vials -= 1;
      const healAmt = Math.min(45, p.maxHp - p.hp);
      p.hp += healAmt;
      p.healFlash = 0.35;
      soundEngine.playHeal();
      this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, '#f87171', 16, 160, true);
      this.addFloatingText(p.x + p.w / 2, p.y - 10, `+${healAmt} HP`, '#fca5a5');
    }

    // Umbral Parry trigger
    if (input.parryPressed && p.parryUnlocked && p.parryCooldown <= 0 && p.mp >= 15) {
      p.mp -= 15;
      p.parryTimer = 0.28;
      p.parryCooldown = 0.75;
      soundEngine.playSlash(2);
      this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, '#93c5fd', 12, 150, true);
    }

    // Crescent Projectile Skill
    if (input.crescentPressed && p.crescentUnlocked && p.crescentCooldown <= 0 && p.mp >= 22) {
      const def = getCharacterDef(p.characterId);
      p.mp -= 22;
      p.crescentCooldown = 0.45;
      p.attackTimer = 0.14;
      p.attackDir = 'horizontal';
      soundEngine.playCrescent();
      this.projectiles.push({
        id: this.nextProjId++,
        owner: 'player',
        kind: 'crescent',
        x: p.x + p.w / 2 + p.facing * 24,
        y: p.y + p.h * 0.48,
        vx: p.facing * 640,
        vy: 0,
        radius: 26,
        damage: Math.round(34 * p.damageMult),
        life: 0.75,
        maxLife: 0.75,
        facing: p.facing,
        pierce: true,
        color: def.accentColor,
        hitIds: new Set(),
      });
      this.triggerShake(3.5, 0.12);
    } else if (input.crescentPressed && !p.crescentUnlocked) {
      this.addFloatingText(p.x + p.w / 2, p.y - 12, 'Open Sanctuary Chest', '#e2c484');
    }

    // Melee Weapon Slash (halved recovery for frantic combos)
    if (input.attackPressed && p.attackCooldown <= 0 && p.dashTimer <= 0) {
      const def = getCharacterDef(p.characterId);
      let dir: AttackDir = 'horizontal';
      if (input.up) dir = 'up';
      else if (input.down && !p.grounded) dir = 'down';

      if (p.comboResetTimer <= 0) p.comboStep = 0;
      else p.comboStep = (p.comboStep + 1) % 3;

      p.attackDir = dir;
      p.attackTimer = 0.14;
      p.attackCooldown = 0.13;
      p.comboResetTimer = 0.42;
      p.attackHitIds.clear();

      if (p.grounded && dir === 'horizontal') {
        p.vx += p.facing * 42;
      }

      soundEngine.playSlash(p.comboStep);
      this.slashArcs.push({
        x: p.x + p.w / 2 + (dir === 'horizontal' ? p.facing * 16 : 0),
        y: p.y + p.h * 0.48 + (dir === 'up' ? -16 : dir === 'down' ? 16 : 0),
        facing: p.facing,
        dir,
        comboStep: p.comboStep,
        life: 0.13,
        maxLife: 0.13,
        radius: (p.comboStep === 2 ? 56 : 48) + p.attackRangeBonus,
        outerColor: def.slashOuterColor,
        innerColor: def.slashInnerColor,
      });
    }

    // Movement integration
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDir * DASH_SPEED;
      p.vy = 0;
      if (p.dashTimer <= 0) {
        p.dashTimer = 0;
        p.vx = moveDir * Math.min(RUN_SPEED * p.speedMult, Math.abs(p.vx));
      }
    } else {
      const accel = p.grounded ? GROUND_ACCEL : AIR_ACCEL;
      const decel = p.grounded ? GROUND_DECEL : AIR_DECEL;
      const topRun = RUN_SPEED * p.speedMult;
      const targetVx = moveDir * topRun;

      if (moveDir !== 0) {
        if (Math.abs(p.vx) > topRun && Math.sign(p.vx) === moveDir) {
          p.vx += (targetVx - p.vx) * Math.min(1, dt * 8);
        } else {
          const delta = targetVx - p.vx;
          const step = accel * dt;
          p.vx += Math.abs(delta) <= step ? delta : Math.sign(delta) * step;
        }
      } else {
        const step = decel * dt;
        p.vx = Math.abs(p.vx) <= step ? 0 : p.vx - Math.sign(p.vx) * step;
      }

      if (p.grounded && Math.abs(p.vx) > 60) {
        soundEngine.playStep(dt);
      }

      // Jump Execution (Coyote + Double Jump + Jump Buffer)
      if (p.jumpBufferTimer > 0) {
        if (p.coyoteTimer > 0) {
          p.vy = JUMP_VEL;
          p.grounded = false;
          p.coyoteTimer = 0;
          p.jumpBufferTimer = 0;
          p.jumpsRemaining = p.maxJumps - 1;
          p.squashX = 0.8;
          p.squashY = 1.24;
          soundEngine.playJump(false);
          this.spawnBurst(p.x + p.w / 2, p.y + p.h, '#94a3b8', 6, 90, false);
        } else if (p.jumpsRemaining > 0) {
          p.vy = DOUBLE_JUMP_VEL;
          p.jumpsRemaining -= 1;
          p.jumpBufferTimer = 0;
          p.squashX = 0.82;
          p.squashY = 1.2;
          soundEngine.playJump(true);
          const def = getCharacterDef(p.characterId);
          this.spawnBurst(p.x + p.w / 2, p.y + p.h, def.slashOuterColor, 10, 120, true);
          this.afterimages.push({
            x: p.x,
            y: p.y,
            facing: p.facing,
            life: 0.16,
            maxLife: 0.16,
            pose: 'jump',
            characterId: p.characterId,
          });
        }
      }

      // Frame-rate independent variable jump height cut
      if (!input.jumpHeld && p.vy < -120) {
        p.vy *= Math.exp(-15 * dt);
      }

      // Gravity with firmer fall multiplier
      const grav = p.vy > 0 ? GRAVITY * FALL_GRAVITY_MULT : GRAVITY;
      p.vy = Math.min(MAX_FALL_SPEED, p.vy + grav * dt);
    }

    // Active melee hitbox evaluation
    if (p.attackTimer > 0) {
      this.resolvePlayerMeleeHitbox();
    }

    // Drop through one-way platforms if holding Down + Jump
    const dropThrough = input.down && input.jumpPressed;
    this.moveAndCollidePlayer(dt, dropThrough);
    this.updateCape(dt);
  }

  private moveAndCollidePlayer(dt: number, dropThrough: boolean) {
    const p = this.player;
    const prevBottom = p.y + p.h;
    const wasGrounded = p.grounded;

    // Horizontal
    p.x += p.vx * dt;
    for (const plat of this.platforms) {
      if (plat.oneWay) continue;
      if (this.aabb(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vx > 0) p.x = plat.x - p.w;
        else if (p.vx < 0) p.x = plat.x + plat.w;
        p.vx = 0;
      }
    }

    // Vertical
    p.y += p.vy * dt;
    p.grounded = false;

    for (const plat of this.platforms) {
      if (plat.oneWay) {
        if (dropThrough) continue;
        if (
          p.vy >= 0 &&
          prevBottom <= plat.y + 8 &&
          p.x + p.w > plat.x + 2 &&
          p.x < plat.x + plat.w - 2 &&
          p.y + p.h >= plat.y
        ) {
          p.y = plat.y - p.h;
          if (!wasGrounded && p.vy > 360) {
            p.squashX = 1.22;
            p.squashY = 0.82;
          }
          p.vy = 0;
          p.grounded = true;
        }
      } else if (this.aabb(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vy >= 0) {
          p.y = plat.y - p.h;
          if (!wasGrounded && p.vy > 360) {
            p.squashX = 1.22;
            p.squashY = 0.82;
          }
          p.vy = 0;
          p.grounded = true;
        } else if (p.vy < 0) {
          p.y = plat.y + plat.h;
          p.vy = 0;
        }
      }
    }

    if (p.grounded) {
      p.coyoteTimer = COYOTE_TIME;
      p.jumpsRemaining = p.maxJumps;
    }
  }

  private updateCape(dt: number) {
    const p = this.player;
    const anchorX = p.x + p.w / 2 - p.facing * 4;
    const anchorY = p.y + 16;
    p.cape[0].x = anchorX;
    p.cape[0].y = anchorY;

    const windX = -p.facing * 45 - p.vx * 0.25 + Math.sin(this.time * 4.5) * 18;
    const segLen = 7;
    for (let i = 1; i < p.cape.length; i++) {
      const prev = p.cape[i - 1];
      const cur = p.cape[i];
      cur.x += windX * dt;
      cur.y += (65 + Math.sin(this.time * 6 + i) * 12) * dt;

      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist > segLen) {
        cur.x = prev.x + (dx / dist) * segLen;
        cur.y = prev.y + (dy / dist) * segLen;
      }
    }
  }

  private resolvePlayerMeleeHitbox() {
    const p = this.player;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h * 0.5;
    let hx = cx;
    let hy = cy - 34;
    let hw = 64 + p.attackRangeBonus;
    let hh = 62;

    if (p.attackDir === 'horizontal') {
      hx = p.facing === 1 ? cx + 4 : cx - hw - 4;
    } else if (p.attackDir === 'up') {
      hx = cx - 30;
      hy = p.y - 54 - p.attackRangeBonus * 0.5;
      hw = 60;
      hh = 58 + p.attackRangeBonus * 0.5;
    } else {
      hx = cx - 30;
      hy = p.y + p.h - 4;
      hw = 60;
      hh = 58 + p.attackRangeBonus * 0.5;
    }

    const baseDamage = Math.round((p.comboStep === 2 ? 32 : 22) * p.damageMult);

    // Hit enemies
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead' || p.attackHitIds.has(enemy.id)) continue;
      if (this.aabb(hx, hy, hw, hh, enemy.x, enemy.y, enemy.w, enemy.h)) {
        p.attackHitIds.add(enemy.id);
        this.damageEnemy(enemy, baseDamage, p.facing);
        p.mp = Math.min(p.maxMp, p.mp + 7);
        if (p.attackDir === 'down') {
          p.vy = -530;
          p.jumpsRemaining = Math.max(1, p.jumpsRemaining);
        }
      }
    }

    // Hit breakables
    for (const br of this.breakables) {
      if (br.broken || p.attackHitIds.has(br.id)) continue;
      if (this.aabb(hx, hy, hw, hh, br.x, br.y, br.w, br.h)) {
        p.attackHitIds.add(br.id);
        this.damageBreakable(br);
        if (p.attackDir === 'down') {
          p.vy = -480;
        }
      }
    }

    // Slash enemy projectiles (deflect!)
    for (const proj of this.projectiles) {
      if (proj.owner !== 'enemy' || proj.kind === 'shockwave') continue;
      if (this.aabb(hx, hy, hw, hh, proj.x - proj.radius, proj.y - proj.radius, proj.radius * 2, proj.radius * 2)) {
        proj.owner = 'player';
        proj.vx = p.facing * 460;
        proj.vy = 0;
        proj.damage = 28;
        proj.life = 0.9;
        soundEngine.playParry();
        this.spawnBurst(proj.x, proj.y, '#e879f9', 10, 180, true);
      }
    }
  }

  private damageEnemy(enemy: Enemy, dmg: number, hitDir: 1 | -1) {
    enemy.hp -= dmg;
    enemy.hitFlash = 0.13;
    const isHeavy = dmg >= 30 || enemy.hp <= 0;
    soundEngine.playHit(isHeavy);
    this.hitstopTimer = isHeavy ? 0.055 : 0.032;
    this.triggerShake(isHeavy ? 6 : 3, 0.14);

    if (!enemy.isBoss) {
      enemy.vx = hitDir * (isHeavy ? 250 : 195);
      // Heavy hits interrupt even windups; light hits stagger neutral/recovery/retreat states
      if (enemy.state !== 'windup' || isHeavy) {
        enemy.state = 'stagger';
        enemy.stateTimer = isHeavy ? 0.28 : 0.2;
      }
    } else if (
      enemy.grounded &&
      enemy.state !== 'attack' &&
      enemy.state !== 'windup' &&
      enemy.state !== 'charge'
    ) {
      enemy.vx += hitDir * 60;
    }

    const ex = enemy.x + enemy.w / 2;
    const ey = enemy.y + enemy.h * 0.45;
    this.spawnBurst(ex, ey, '#fbbf24', 10, 240, true);
    this.spawnBurst(ex, ey, '#ef4444', 6, 160, false);
    this.addFloatingText(ex, enemy.y - 6, `${dmg}`, '#fde68a');

    if (enemy.hp <= 0) {
      enemy.state = 'dead';
      this.player.essence += enemy.essenceReward;
      this.spawnBurst(ex, ey, '#94a3b8', 22, 260, true);
      this.addFloatingText(ex, enemy.y - 22, `+${enemy.essenceReward} Essence`, '#cbd5e1');

      if (enemy.isBoss) {
        soundEngine.playChest();
        this.phase = 'VICTORY';
        this.emitHud(true);
      }
    }
  }

  private damageBreakable(br: Breakable) {
    br.hp -= 1;
    br.hitFlash = 0.1;
    soundEngine.playHit(false);
    const bx = br.x + br.w / 2;
    const by = br.y + br.h / 2;
    this.spawnBurst(bx, by, '#64748b', 8, 170, false);
    if (br.hp <= 0) {
      br.broken = true;
      this.player.essence += br.essence;
      this.spawnBurst(bx, by, '#cbd5e1', 14, 210, true);
      this.addFloatingText(bx, br.y - 8, `+${br.essence}`, '#e2e8f0');
    }
  }

  private approachVel(cur: number, target: number, maxDelta: number): number {
    if (cur < target) return Math.min(target, cur + maxDelta);
    if (cur > target) return Math.max(target, cur - maxDelta);
    return target;
  }

  private hasGroundSupport(e: Enemy, nextX: number, dirOverride?: 1 | -1, chaseMargin = 18): boolean {
    if (nextX < e.patrolMinX - chaseMargin || nextX > e.patrolMaxX + chaseMargin) return false;
    const dir = dirOverride ?? (e.vx !== 0 ? (e.vx > 0 ? 1 : -1) : e.facing);
    const probeX = dir >= 0 ? nextX + e.w - 4 : nextX + 4;
    const footY = e.y + e.h;
    for (const plat of this.platforms) {
      if (
        probeX >= plat.x &&
        probeX <= plat.x + plat.w &&
        footY >= plat.y - 6 &&
        footY <= plat.y + 12
      ) {
        return true;
      }
    }
    return false;
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;

    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      e.animTime += dt;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if ((e.aiCooldown ?? 0) > 0) e.aiCooldown = Math.max(0, (e.aiCooldown ?? 0) - dt);

      const ex = e.x + e.w / 2;
      const ey = e.y + e.h / 2;
      const distX = px - ex;
      const distY = py - ey;
      const dist = Math.hypot(distX, distY);

      if (e.kind === 'wisp') {
        this.updateWispEnemy(e, dt, ex, ey, distX, distY, dist);
      } else if (e.kind === 'warden') {
        this.updateWardenBoss(e, dt, ex, ey, distX, distY, dist);
      } else {
        this.updateSentinelEnemy(e, dt, ex, distX, distY, dist);
      }
    }
  }

  private updateWispEnemy(
    e: Enemy,
    dt: number,
    ex: number,
    ey: number,
    distX: number,
    distY: number,
    dist: number
  ) {
    if (e.homeY === undefined) e.homeY = e.y;
    const targetY = e.homeY + Math.sin(e.animTime * 2.3) * 18;
    e.vy += (targetY - e.y) * 9 * dt;
    e.vy *= Math.exp(-4.5 * dt);

    if (e.state === 'stagger') {
      e.stateTimer -= dt;
      e.vx = this.approachVel(e.vx, 0, 520 * dt);
      if (e.stateTimer <= 0) e.state = 'guard';
    } else if (e.state === 'patrol') {
      const targetVx = e.facing * 56;
      e.vx = this.approachVel(e.vx, targetVx, 240 * dt);
      if (e.x <= e.patrolMinX) e.facing = 1;
      if (e.x >= e.patrolMaxX) e.facing = -1;
      if (dist < 390) {
        e.facing = distX >= 0 ? 1 : -1;
        e.state = 'guard';
        e.stateTimer = 0.25;
      }
    } else if (e.state === 'guard') {
      e.facing = distX >= 0 ? 1 : -1;
      e.stateTimer -= dt;
      // Keep tactical mid-range distance instead of hugging player
      const desiredVx = dist < 125 ? -e.facing * 95 : dist > 320 ? e.facing * 75 : 0;
      e.vx = this.approachVel(e.vx, desiredVx, 340 * dt);
      if (dist > 440) {
        e.state = 'patrol';
      } else if (e.stateTimer <= 0 && (e.aiCooldown ?? 0) <= 0) {
        e.state = 'windup';
        e.stateTimer = 0.44;
      }
    } else if (e.state === 'retreat') {
      e.stateTimer -= dt;
      e.vx = this.approachVel(e.vx, -e.facing * 120, 450 * dt);
      if (e.stateTimer <= 0) e.state = 'guard';
    } else if (e.state === 'windup') {
      e.facing = distX >= 0 ? 1 : -1;
      e.vx = this.approachVel(e.vx, -e.facing * 35, 320 * dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        const angle = Math.atan2(distY, distX);
        this.projectiles.push({
          id: this.nextProjId++,
          owner: 'enemy',
          kind: 'wisp_orb',
          x: ex + e.facing * 12,
          y: ey - 4,
          vx: Math.cos(angle) * 265,
          vy: Math.sin(angle) * 265,
          radius: 9,
          damage: 14,
          life: 2.5,
          maxLife: 2.5,
          facing: e.facing,
          pierce: false,
          hitIds: new Set(),
        });
        this.spawnBurst(ex + e.facing * 14, ey - 4, '#fb7185', 6, 120, true);
        e.vx = -e.facing * 95; // recoil kick on cast
        e.state = 'recover';
        e.stateTimer = 0.85;
        e.aiCooldown = 0.5;
      }
    } else if (e.state === 'recover') {
      e.vx = this.approachVel(e.vx, 0, 280 * dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = dist < 130 ? 'retreat' : 'guard';
        e.stateTimer = 0.28;
      }
    }

    e.x = Math.max(e.patrolMinX - 24, Math.min(e.patrolMaxX + 24, e.x + e.vx * dt));
    e.y += e.vy * dt;
  }

  private updateSentinelEnemy(
    e: Enemy,
    dt: number,
    ex: number,
    distX: number,
    distY: number,
    dist: number
  ) {
    const absDx = Math.abs(distX);

    if (e.state === 'stagger') {
      e.stateTimer -= dt;
      e.vx = this.approachVel(e.vx, 0, 960 * dt);
      if (e.stateTimer <= 0) {
        e.state = dist < 360 ? 'guard' : 'patrol';
        e.stateTimer = 0.16;
      }
    } else if (e.state === 'patrol') {
      if (e.stateTimer > 0) {
        // Brief pause at platform edges before turning around
        e.stateTimer -= dt;
        e.vx = this.approachVel(e.vx, 0, 1050 * dt);
        if (e.stateTimer <= 0) e.facing = (e.facing * -1) as 1 | -1;
      } else {
        // Cadenced heavy armor patrol stride
        const cadence = 0.88 + 0.16 * Math.sin(e.animTime * 4.2);
        const targetVx = e.facing * 78 * cadence;
        e.vx = this.approachVel(e.vx, targetVx, 650 * dt);
        const nextX = e.x + e.vx * dt;
        if (nextX <= e.patrolMinX || nextX >= e.patrolMaxX || !this.hasGroundSupport(e, nextX)) {
          e.vx = 0;
          e.stateTimer = 0.35;
        }
      }
      if (dist < 430 && Math.abs(distY) < 170) {
        e.facing = distX >= 0 ? 1 : -1;
        if (absDx > 88 && this.hasGroundSupport(e, e.x + e.facing * 14, e.facing, 130)) {
          e.state = 'charge';
          e.stateTimer = 1.45;
          e.chargeAttack = true;
          e.attackHitDone = false;
        } else {
          e.state = 'guard';
          e.stateTimer = 0.14;
        }
      }
    } else if (e.state === 'guard') {
      e.facing = distX >= 0 ? 1 : -1;
      e.stateTimer -= dt;
      e.vx = this.approachVel(e.vx, 0, 1400 * dt);

      if (dist > 490 || Math.abs(distY) > 200) {
        e.state = 'patrol';
        e.stateTimer = 0;
      } else if (absDx < 52 && (e.aiCooldown ?? 0) > 0) {
        // Tactical backstep if player crowds inside halberd reach
        e.state = 'retreat';
        e.stateTimer = 0.22;
      } else if (e.stateTimer <= 0 && (e.aiCooldown ?? 0) <= 0) {
        if (absDx > 88 && this.hasGroundSupport(e, e.x + e.facing * 14, e.facing, 130)) {
          // Dead Cells style sprint charge with weapon drawn back!
          e.state = 'charge';
          e.stateTimer = 1.45;
          e.chargeAttack = true;
          e.attackHitDone = false;
        } else {
          // Within melee reach: short tension coil then cleave
          e.state = 'windup';
          e.stateTimer = 0.34;
          e.chargeAttack = false;
          e.attackHitDone = false;
        }
      }
    } else if (e.state === 'charge') {
      e.stateTimer -= dt;
      const targetVx = e.facing * 265;
      const nextStepX = e.x + targetVx * dt;

      if (!this.hasGroundSupport(e, nextStepX, e.facing, 130)) {
        // Clean edge brake instead of sliding off ledges
        e.vx = 0;
        e.state = 'recover';
        e.stateTimer = 0.34;
        e.aiCooldown = 0.24;
      } else if (absDx <= 86 && Math.abs(distY) < 92) {
        // Reached strike distance: brief high-tension pause with weapon still pulled back!
        e.facing = distX >= 0 ? 1 : -1;
        e.state = 'windup';
        e.stateTimer = 0.23;
        e.chargeAttack = true;
        e.attackHitDone = false;
      } else if (e.stateTimer <= 0 || Math.abs(distY) > 180 || dist > 500) {
        // End charge cleanly with a brief recovery beat
        e.state = 'recover';
        e.stateTimer = 0.38;
        e.aiCooldown = 0.25;
      } else {
        e.vx = this.approachVel(e.vx, targetVx, 2100 * dt);
      }
    } else if (e.state === 'retreat') {
      e.stateTimer -= dt;
      const targetVx = -e.facing * 165;
      const nextX = e.x + targetVx * dt;
      if (this.hasGroundSupport(e, nextX, (-e.facing) as 1 | -1, 130)) {
        e.vx = this.approachVel(e.vx, targetVx, 1200 * dt);
      } else {
        e.vx = this.approachVel(e.vx, 0, 1300 * dt);
      }
      if (e.stateTimer <= 0) {
        e.state = 'guard';
        e.stateTimer = 0.14;
      }
    } else if (e.state === 'windup') {
      e.vx = this.approachVel(e.vx, 0, 2100 * dt);
      if (e.stateTimer > 0.16) {
        e.facing = distX >= 0 ? 1 : -1;
      }
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'attack';
        e.stateTimer = 0.19;
        e.vx = e.facing * 320;
        e.attackHitDone = false;
        soundEngine.playSlash(1);
        this.spawnBurst(ex + e.facing * 20, e.y + e.h * 0.44, '#fca5a5', 6, 155, true);
        this.spawnBurst(ex + e.facing * 24, e.y + e.h * 0.44, '#fde047', 4, 185, true);
      }
    } else if (e.state === 'attack') {
      e.stateTimer -= dt;
      e.vx = this.approachVel(e.vx, 0, 1250 * dt);
      if (!e.attackHitDone) {
        const strikeX = e.facing === 1 ? ex : ex - 68;
        if (this.aabb(strikeX, e.y, 68, e.h, this.player.x, this.player.y, this.player.w, this.player.h)) {
          e.attackHitDone = true;
          this.damagePlayer(15, e.facing, e);
        }
      }
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.6;
        e.aiCooldown = 0.35;
      }
    } else if (e.state === 'recover') {
      e.vx = this.approachVel(e.vx, 0, 1450 * dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        if (absDx < 58) {
          e.state = 'retreat';
          e.stateTimer = 0.22;
        } else {
          e.state = 'guard';
          e.stateTimer = 0.14;
        }
      }
    }

    const nextX = e.x + e.vx * dt;
    if (this.hasGroundSupport(e, nextX, undefined, 130)) {
      e.x = nextX;
    } else {
      e.vx = 0;
    }
  }

  private updateWardenBoss(
    e: Enemy,
    dt: number,
    ex: number,
    ey: number,
    distX: number,
    distY: number,
    dist: number
  ) {
    const absDx = Math.abs(distX);
    const p = this.player;

    // Gravity & solid floor landing for airborne Leap Slam
    if (!e.grounded) {
      e.vy += 1850 * dt;
      e.y += e.vy * dt;
      if (e.y >= FLOOR_Y - e.h) {
        e.y = FLOOR_Y - e.h;
        e.vy = 0;
        e.grounded = true;
        if (e.state === 'attack' && e.attackPattern === 'leap_slam' && !e.leapLanded) {
          e.leapLanded = true;
          this.triggerShake(7, 0.24);
          soundEngine.playHit(true);
          this.spawnBurst(ex, FLOOR_Y - 6, '#f43f5e', 18, 280, true);
          this.spawnBurst(ex, FLOOR_Y - 6, '#94a3b8', 14, 210, false);
          // Close slam impact check
          if (this.aabb(ex - 68, e.y + 20, 136, e.h - 14, p.x, p.y, p.w, p.h)) {
            this.damagePlayer(24, e.facing, e);
          }
          // Dual creeping ground shockwaves left and right
          [-1, 1].forEach((dir) => {
            this.projectiles.push({
              id: this.nextProjId++,
              owner: 'enemy',
              kind: 'shockwave',
              x: ex + dir * 28,
              y: FLOOR_Y - 2,
              vx: dir * 340,
              vy: 0,
              radius: 16,
              damage: 18,
              life: 1.15,
              maxLife: 1.15,
              facing: dir as 1 | -1,
              pierce: false,
              hitIds: new Set(),
            });
          });
          e.vx = 0;
          e.state = 'recover';
          e.stateTimer = 0.7;
          e.aiCooldown = 0.55;
        }
      }
    }

    if (e.state === 'patrol') {
      if (dist < 620) {
        e.facing = distX >= 0 ? 1 : -1;
        if (absDx > 125 && distY >= -150) {
          e.attackPattern = 'heavy_combo';
          e.comboIndex = 0;
          e.state = 'charge';
          e.stateTimer = 1.35;
          e.chargeAttack = true;
          e.attackHitDone = false;
        } else {
          e.state = 'guard';
          e.stateTimer = 0.18;
        }
      } else {
        const targetVx = e.facing * 95;
        e.vx = this.approachVel(e.vx, targetVx, 600 * dt);
        if (e.x <= e.patrolMinX) e.facing = 1;
        if (e.x >= e.patrolMaxX) e.facing = -1;
      }
    } else if (e.state === 'guard') {
      e.facing = distX >= 0 ? 1 : -1;
      e.stateTimer -= dt;
      e.vx = this.approachVel(e.vx, 0, 1450 * dt);

      if (absDx < 70 && (e.aiCooldown ?? 0) > 0) {
        e.state = 'retreat';
        e.stateTimer = 0.24;
      } else if (e.stateTimer <= 0 && (e.aiCooldown ?? 0) <= 0) {
        e.attackPhase = (e.attackPhase ?? 0) + 1;
        if ((distY < -145 && e.attackPhase % 3 === 0) || (absDx > 490 && e.attackPhase % 4 === 0)) {
          e.attackPattern = 'leap_slam';
          e.state = 'windup';
          e.stateTimer = 0.42;
          e.leapLanded = false;
          e.chargeAttack = false;
        } else if (absDx > 124) {
          if (e.attackPhase % 4 === 0) {
            e.attackPattern = 'dash_slash';
            e.state = 'windup';
            e.stateTimer = 0.48;
            e.chargeAttack = false;
          } else {
            // Aggressive Dead Cells boss sprint with greatblade drawn back!
            e.attackPattern = 'heavy_combo';
            e.comboIndex = 0;
            e.state = 'charge';
            e.stateTimer = 1.35;
            e.chargeAttack = true;
          }
        } else {
          e.attackPattern = 'heavy_combo';
          e.comboIndex = 0;
          e.state = 'windup';
          e.stateTimer = 0.34;
          e.chargeAttack = false;
        }
        e.attackHitDone = false;
      }
    } else if (e.state === 'charge') {
      e.stateTimer -= dt;
      const targetVx = e.facing * 320;
      const nextStepX = e.x + targetVx * dt;

      if (nextStepX <= e.patrolMinX - 24 || nextStepX >= e.patrolMaxX + 24) {
        e.vx = 0;
        e.state = 'recover';
        e.stateTimer = 0.42;
        e.aiCooldown = 0.28;
      } else if (absDx <= 110 && Math.abs(distY) < 115) {
        // Reached strike range: crisp short tension pause with greatblade still coiled back!
        e.facing = distX >= 0 ? 1 : -1;
        e.attackPattern = 'heavy_combo';
        e.comboIndex = 0;
        e.state = 'windup';
        e.stateTimer = 0.25;
        e.chargeAttack = true;
        e.attackHitDone = false;
      } else if (e.stateTimer <= 0 || distY < -190) {
        e.state = 'recover';
        e.stateTimer = 0.42;
        e.aiCooldown = 0.28;
      } else {
        e.vx = this.approachVel(e.vx, targetVx, 2200 * dt);
      }
    } else if (e.state === 'retreat') {
      e.stateTimer -= dt;
      e.vx = this.approachVel(e.vx, -e.facing * 235, 1300 * dt);
      if (e.stateTimer <= 0) {
        e.state = 'guard';
        e.stateTimer = 0.14;
      }
    } else if (e.state === 'windup') {
      e.vx = this.approachVel(e.vx, 0, 2100 * dt);
      if (e.stateTimer > 0.18) {
        e.facing = distX >= 0 ? 1 : -1;
      }
      e.stateTimer -= dt;
      if (Math.random() < 0.45) {
        this.spawnBurst(ex - e.facing * 16, ey - 8, '#f43f5e', 1, 95, true);
      }

      if (e.stateTimer <= 0) {
        e.state = 'attack';
        e.attackHitDone = false;
        soundEngine.playSlash(1);

        if (e.attackPattern === 'dash_slash') {
          e.stateTimer = 0.3;
          e.vx = e.facing * 560;
          this.spawnBurst(ex, ey, '#be123c', 12, 220, true);
        } else if (e.attackPattern === 'leap_slam') {
          e.stateTimer = 1.4;
          e.grounded = false;
          e.leapLanded = false;
          e.vy = -760;
          e.vx = Math.max(-440, Math.min(440, distX / 0.82));
          this.spawnBurst(ex, FLOOR_Y - 8, '#cbd5e1', 10, 190, false);
        } else {
          // heavy_combo Hit 1 or Hit 2
          const isSecond = e.comboIndex === 1;
          e.stateTimer = isSecond ? 0.22 : 0.18;
          e.vx = e.facing * (isSecond ? 345 : 300);
          this.spawnBurst(ex + e.facing * 28, ey - 6, '#fde047', 8, 190, true);
          this.spawnBurst(ex + e.facing * 24, ey - 4, '#f43f5e', 6, 160, true);
        }
      }
    } else if (e.state === 'attack') {
      e.stateTimer -= dt;

      if (e.attackPattern === 'dash_slash') {
        e.vx = this.approachVel(e.vx, 0, 720 * dt);
        if (!e.attackHitDone) {
          const strikeX = e.facing === 1 ? ex - 10 : ex - 100;
          if (this.aabb(strikeX, e.y + 8, 110, e.h - 8, p.x, p.y, p.w, p.h)) {
            e.attackHitDone = true;
            this.damagePlayer(24, e.facing, e);
          }
        }
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.6;
          e.aiCooldown = 0.48;
        }
      } else if (e.attackPattern === 'leap_slam') {
        // Damage check if player intercepts airborne downward dive
        if (!e.attackHitDone && e.vy > 80) {
          if (this.aabb(e.x - 14, e.y + 20, e.w + 28, e.h - 14, p.x, p.y, p.w, p.h)) {
            e.attackHitDone = true;
            this.damagePlayer(22, e.facing, e);
          }
        }
        if (e.stateTimer <= 0 && e.grounded) {
          e.state = 'recover';
          e.stateTimer = 0.68;
          e.aiCooldown = 0.5;
        }
      } else {
        // heavy_combo (2-hit sequence)
        e.vx = this.approachVel(e.vx, 0, 1080 * dt);
        if (!e.attackHitDone) {
          const strikeX = e.facing === 1 ? ex - 6 : ex - 96;
          if (this.aabb(strikeX, e.y + 4, 102, e.h - 4, p.x, p.y, p.w, p.h)) {
            e.attackHitDone = true;
            this.damagePlayer(e.comboIndex === 1 ? 24 : 18, e.facing, e);
          }
        }
        if (e.stateTimer <= 0) {
          if (e.comboIndex === 0) {
            e.comboIndex = 1;
            e.facing = distX >= 0 ? 1 : -1;
            e.state = 'windup';
            e.stateTimer = 0.24;
          } else {
            e.state = 'recover';
            e.stateTimer = 0.72;
            e.aiCooldown = 0.55;
          }
        }
      }
    } else if (e.state === 'recover') {
      e.vx = this.approachVel(e.vx, 0, 1350 * dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = absDx < 75 ? 'retreat' : 'guard';
        e.stateTimer = absDx < 75 ? 0.24 : 0.16;
      }
    }

    e.x = Math.max(e.patrolMinX - 30, Math.min(e.patrolMaxX + 30, e.x + e.vx * dt));
  }

  private damagePlayer(amount: number, knockDir: 1 | -1, attacker?: Enemy) {
    const p = this.player;
    if (p.parryTimer > 0) {
      // Successful Umbral Parry!
      p.parryTimer = 0;
      p.invulnTimer = 0.45;
      p.mp = Math.min(p.maxMp, p.mp + 25);
      soundEngine.playParry();
      this.hitstopTimer = 0.07;
      this.triggerShake(6, 0.16);
      this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, '#93c5fd', 18, 250, true);
      this.addFloatingText(p.x + p.w / 2, p.y - 16, 'PARRY!', '#bae6fd');
      if (attacker && !attacker.isBoss) {
        attacker.state = 'stagger';
        attacker.stateTimer = 0.85;
        attacker.vx = knockDir * -240;
      }
      return;
    }

    if (p.invulnTimer > 0) return;

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 0.85;
    p.hitFlash = 0.18;
    p.vx = knockDir * 280;
    p.vy = -260;
    soundEngine.playHurt();
    this.hitstopTimer = 0.05;
    this.triggerShake(7, 0.22);
    this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, '#ef4444', 12, 200, true);
    this.addFloatingText(p.x + p.w / 2, p.y - 12, `-${amount}`, '#fca5a5');

    if (p.hp <= 0) {
      this.phase = 'GAME_OVER';
      this.emitHud(true);
    }
  }

  private updateProjectiles(dt: number) {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life -= dt;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      if (proj.kind === 'crescent' && Math.random() < 0.7) {
        this.particles.push({
          x: proj.x,
          y: proj.y + (Math.random() - 0.5) * 28,
          vx: -proj.vx * 0.15,
          vy: (Math.random() - 0.5) * 40,
          size: 3,
          color: '#f87171',
          alpha: 0.9,
          life: 0.22,
          maxLife: 0.22,
          gravity: 0,
          glow: true,
        });
      }

      let remove = proj.life <= 0;

      if (proj.owner === 'player') {
        for (const e of this.enemies) {
          if (e.state === 'dead' || proj.hitIds.has(e.id)) continue;
          if (this.aabb(proj.x - proj.radius, proj.y - proj.radius, proj.radius * 2, proj.radius * 2, e.x, e.y, e.w, e.h)) {
            proj.hitIds.add(e.id);
            this.damageEnemy(e, proj.damage, proj.facing);
            if (!proj.pierce) remove = true;
          }
        }
        for (const br of this.breakables) {
          if (br.broken || proj.hitIds.has(br.id)) continue;
          if (this.aabb(proj.x - proj.radius, proj.y - proj.radius, proj.radius * 2, proj.radius * 2, br.x, br.y, br.w, br.h)) {
            proj.hitIds.add(br.id);
            this.damageBreakable(br);
          }
        }
      } else {
        if (this.aabb(proj.x - proj.radius, proj.y - proj.radius, proj.radius * 2, proj.radius * 2, p.x, p.y, p.w, p.h)) {
          this.damagePlayer(proj.damage, proj.vx >= 0 ? 1 : -1);
          remove = true;
        }
      }

      if (remove) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private findNearbyClosedChest(): Chest | null {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    for (const chest of this.chests) {
      if (chest.opened) continue;
      const cx = chest.x + chest.w / 2;
      const cy = chest.y + chest.h / 2;
      if (Math.abs(px - cx) < 76 && Math.abs(py - cy) < 64) {
        return chest;
      }
    }
    return null;
  }

  private updateChestsAndBreakables(dt: number, input: InputState) {
    for (const br of this.breakables) {
      if (br.hitFlash > 0) br.hitFlash -= dt;
    }

    const nearby = this.findNearbyClosedChest();
    if (nearby && input.interactPressed) {
      nearby.opened = true;
      soundEngine.playChest();
      this.player.essence += nearby.rewardEssence;
      this.player.vials = Math.min(this.player.maxVials, this.player.vials + nearby.rewardVials);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
      this.player.mp = this.player.maxMp;

      if (nearby.unlockSkill === 'crescent') {
        this.player.crescentUnlocked = true;
        this.showBanner('Acquired: Crimson Crescent [L / Right-Click]', 3.4);
      } else if (nearby.unlockSkill === 'parry') {
        this.player.parryUnlocked = true;
        this.showBanner('Acquired: Umbral Parry [U / C]', 3.4);
      }

      const cx = nearby.x + nearby.w / 2;
      const cy = nearby.y;
      this.spawnBurst(cx, cy, '#fbbf24', 24, 240, true);
      this.spawnBurst(cx, cy, '#f87171', 12, 180, true);
      this.addFloatingText(cx, cy - 16, `+${nearby.rewardEssence} Essence`, '#fde68a');
      this.emitHud(true);
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private updateAfterimages(dt: number) {
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }
  }

  private updateSlashArcs(dt: number) {
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= dt;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }
  }

  private updateFloatingTexts(dt: number) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private updateCamera(dt: number, canvasW: number, canvasH: number) {
    const p = this.player;
    const lookAhead = p.facing * 75;
    const targetX = p.x + p.w / 2 + lookAhead - canvasW * 0.5;
    const targetY = p.y + p.h * 0.5 - canvasH * 0.56;

    const clampedX = Math.max(40, Math.min(WORLD_WIDTH - canvasW - 40, targetX));
    const clampedY = Math.max(20, Math.min(WORLD_HEIGHT - canvasH, targetY));

    this.cameraX += (clampedX - this.cameraX) * Math.min(1, dt * 8.5);
    this.cameraY += (clampedY - this.cameraY) * Math.min(1, dt * 6.5);
  }

  private updateShake(dt: number) {
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
    } else {
      this.shakeIntensity = 0;
    }
  }

  private triggerShake(intensity: number, duration: number) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number, glow: boolean) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      const life = 0.25 + Math.random() * 0.3;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 2 + Math.random() * 3.5,
        color,
        alpha: 1,
        life,
        maxLife: life,
        gravity: glow ? 120 : 480,
        glow,
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string) {
    this.floatingTexts.push({
      x,
      y,
      vy: -42,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  private showBanner(text: string, duration: number) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  private aabb(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  private renderScene(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number, interactTargetId: string | null) {
    const shakeX = this.shakeTimer > 0 ? (Math.random() * 2 - 1) * this.shakeIntensity : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() * 2 - 1) * this.shakeIntensity : 0;
    this.lastShakeX = shakeX;
    this.lastShakeY = shakeY;

    const state: RenderState = {
      time: this.time,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      shakeX,
      shakeY,
      platforms: this.platforms,
      candles: this.candles,
      chests: this.chests,
      breakables: this.breakables,
      enemies: this.enemies,
      player: this.player,
      projectiles: this.projectiles,
      particles: this.particles,
      afterimages: this.afterimages,
      slashArcs: this.slashArcs,
      floatingTexts: this.floatingTexts,
      ambientMotes: this.ambientMotes,
      interactTargetId,
    };

    this.renderer.render(ctx, canvasW, canvasH, state);
  }

  public getThreeSyncState() {
    return {
      dt: this.lastStepDt,
      time: this.time,
      phase: this.phase,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      shakeX: this.lastShakeX,
      shakeY: this.lastShakeY,
      player: this.player,
      candles: this.candles,
      slashArcs: this.slashArcs,
      afterimages: this.afterimages,
    };
  }

  private emitHud(force: boolean) {
    if (!force && this.time - this.lastHudEmit < 0.05) return;
    this.lastHudEmit = this.time;

    const boss = this.enemies.find((e) => e.isBoss && e.state !== 'dead' && Math.abs(this.player.x - e.x) < 760);
    const nearbyChest = this.findNearbyClosedChest();

    this.onHudUpdate({
      phase: this.phase,
      characterId: this.player.characterId,
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      trailHp: this.player.trailHp,
      mp: Math.floor(this.player.mp),
      maxMp: this.player.maxMp,
      vials: this.player.vials,
      maxVials: this.player.maxVials,
      essence: this.player.essence,
      crescentUnlocked: this.player.crescentUnlocked,
      parryUnlocked: this.player.parryUnlocked,
      crescentReady: this.player.crescentUnlocked && this.player.crescentCooldown <= 0 && this.player.mp >= 22,
      parryReady: this.player.parryUnlocked && this.player.parryCooldown <= 0 && this.player.mp >= 15,
      dashReady: this.player.dashCooldown <= 0,
      bossName: boss ? boss.name : null,
      bossHp: boss ? Math.max(0, Math.ceil(boss.hp)) : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      bannerText: this.bannerText,
      interactPrompt: nearbyChest ? `Open ${nearbyChest.title}` : null,
      enemiesSlain: this.enemies.filter((e) => e.state === 'dead').length,
      totalEnemies: this.enemies.length,
      chestsOpened: this.chests.filter((c) => c.opened).length,
      totalChests: this.chests.length,
      gamepadConnected: this.gamepadConnected,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
    });
  }
}
