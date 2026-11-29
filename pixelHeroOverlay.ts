import { getCharacterDef } from './characters';
import { BakedSpritePart, CharacterSpriteKit, createCharacterSpriteKit } from './pixelHeroSprites';
import { Afterimage, Candle, CharacterId, GamePhase, Player, SlashArc } from './types';

const HERO_CANVAS_W = 720;
const HERO_CANVAS_H = 405;
const S_HERO = 0.5625; // 1280 * 0.5625 = 720, 720 * 0.5625 = 405
const S_BG = 0.5;

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export class PixelHeroOverlay {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private kits = new Map<CharacterId, CharacterSpriteKit>();
  private disposed = false;

  // Smooth procedural joint state (mirrors exact 3D kinematics)
  private leanAngle = 0;
  private bodyDropY = 0;
  private runPhase = 0;
  private runWeight = 0;
  private dashWeight = 0;
  private airWeight = 0;
  private riseFallBlend = 0;
  private hipLAngle = -0.08;
  private kneeLAngle = 0.14;
  private hipRAngle = 0.1;
  private kneeRAngle = 0.12;
  private armRAngle = -0.18;
  private elbowRAngle = -0.45;
  private armLAngle = 0.12;
  private elbowLAngle = -0.42;
  private weaponExtraAngle = 0;
  private capeLift = 0.18;

  constructor(container: HTMLElement, initialCharacter: CharacterId) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.width = HERO_CANVAS_W;
    this.canvas.height = HERO_CANVAS_H;
    this.canvas.className = 'pixel-canvas block h-full w-full pointer-events-none';
    this.canvas.style.imageRendering = 'pixelated';

    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable for PixelHeroOverlay');
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;

    container.appendChild(this.canvas);
    this.getKit(initialCharacter);
  }

  private getKit(id: CharacterId): CharacterSpriteKit {
    let kit = this.kits.get(id);
    if (!kit) {
      kit = createCharacterSpriteKit(id);
      this.kits.set(id, kit);
    }
    return kit;
  }

  public syncAndRender(params: {
    dt: number;
    time: number;
    phase: GamePhase;
    cameraX: number;
    cameraY: number;
    shakeX: number;
    shakeY: number;
    player: Player;
    candles: Candle[];
    slashArcs: SlashArc[];
    afterimages: Afterimage[];
  }) {
    if (this.disposed) return;
    const { dt, time, phase, cameraX, cameraY, shakeX, shakeY, player, candles, slashArcs, afterimages } = params;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, HERO_CANVAS_W, HERO_CANVAS_H);

    // Exact pixel-locked camera transform matching 640x360 background
    const camBgX = Math.round((cameraX + shakeX) * S_BG);
    const camBgY = Math.round((cameraY + shakeY) * S_BG);
    const camHeroX = camBgX * (S_HERO / S_BG);
    const camHeroY = camBgY * (S_HERO / S_BG);

    // Advance articulated procedural pose
    const animDt = phase === 'PAUSED' ? 0 : dt;
    this.updatePose(animDt, time, player);

    // Compute dynamic warm candle rim-lighting from nearby candles (left vs right side)
    const pxW = player.x + player.w * 0.5;
    const pyW = player.y + player.h;
    let leftWarm = 0.08;
    let rightWarm = 0.08;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const dx = c.x - pxW;
      const dy = c.y - pyW;
      const dist = Math.hypot(dx, dy);
      if (dist < 220) {
        const flicker = 0.85 + Math.sin(time * 11 + c.phase) * 0.12 + c.flameBoost * 0.35;
        const w = (1 - dist / 220) * 0.85 * flicker;
        if (dx < -6) leftWarm = Math.max(leftWarm, w);
        else if (dx > 6) rightWarm = Math.max(rightWarm, w);
        else {
          leftWarm = Math.max(leftWarm, w * 0.8);
          rightWarm = Math.max(rightWarm, w * 0.8);
        }
      }
    }

    const kit = this.getKit(player.characterId);
    const def = getCharacterDef(player.characterId);

    // Render 3D-style translucent dash/jump afterimages behind hero
    for (let i = 0; i < afterimages.length; i++) {
      const aft = afterimages[i];
      const t = clamp(aft.life / aft.maxLife, 0, 1);
      const ax = Math.round((aft.x + 14) * S_HERO - camHeroX);
      const ay = Math.round((aft.y + 56) * S_HERO - camHeroY);
      ctx.save();
      ctx.globalAlpha = t * 0.42;
      ctx.translate(ax, ay);
      ctx.scale(aft.facing, 1);
      if (aft.pose === 'dash') ctx.rotate(0.55);
      ctx.fillStyle = def.accentColor;
      ctx.fillRect(-10, -68, 20, 42);
      ctx.fillRect(-8, -82, 16, 15);
      ctx.fillRect(-12, -26, 22, 24);
      ctx.restore();
    }

    // Invuln blink
    const invulnBlink = player.invulnTimer > 0 && player.dashTimer <= 0 && Math.floor(time * 24) % 2 === 0;
    if (!invulnBlink) {
      const footX = Math.round((player.x + player.w * 0.5) * S_HERO - camHeroX);
      const footY = Math.round((player.y + player.h) * S_HERO - camHeroY);
      this.drawArticulatedHero(ctx, kit, player, footX, footY, time, leftWarm, rightWarm);
    }

    // Render crisp high-detail dithered Slash Arcs
    for (let i = 0; i < slashArcs.length; i++) {
      this.drawSlashArc(ctx, slashArcs[i], camHeroX, camHeroY);
    }

    // Parry Ward Arc
    if (player.parryTimer > 0) {
      const px = Math.round((player.x + player.w * 0.5) * S_HERO - camHeroX);
      const py = Math.round((player.y + player.h * 0.5) * S_HERO - camHeroY) - 8;
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(player.facing, 1);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.65 + Math.sin(time * 26) * 0.2;
      for (let a = -0.9; a <= 0.9; a += 0.08) {
        const sx = Math.round(Math.cos(a) * 28);
        const sy = Math.round(Math.sin(a) * 34);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.restore();
    }

    // Floating cyan bioluminescent spore sparks around Mycel
    if (player.characterId === 'mushroom') {
      const hx = Math.round((player.x + player.w * 0.5) * S_HERO - camHeroX);
      const hy = Math.round((player.y + player.h) * S_HERO - camHeroY) - 36;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i++) {
        const ang = time * 1.6 + (i / 8) * Math.PI * 2;
        const sx = hx + Math.round(Math.cos(ang) * (24 + (i % 2) * 8));
        const sy = hy + Math.round(Math.sin(time * 3.1 + i * 1.4) * 18 - 10);
        const pulse = 0.55 + Math.sin(time * 5 + i) * 0.35;
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
        ctx.fillStyle = '#ecfeff';
        ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.restore();
    }
  }

  private updatePose(dt: number, time: number, p: Player) {
    const isDashing = p.dashTimer > 0;
    const isAttacking = p.attackTimer > 0;
    const isAir = !p.grounded && !isDashing;
    const speedRatio = clamp(Math.abs(p.vx) / 285, 0, 1.15);
    const isRunning = p.grounded && speedRatio > 0.08 && !isDashing;

    this.runWeight = damp(this.runWeight, isRunning ? speedRatio : 0, 18, dt);
    this.dashWeight = damp(this.dashWeight, isDashing ? 1 : 0, 28, dt);
    this.airWeight = damp(this.airWeight, isAir ? 1 : 0, 20, dt);
    this.riseFallBlend = damp(this.riseFallBlend, clamp(p.vy / 480, -1, 1), 16, dt);

    if (isRunning) {
      this.runPhase += dt * (8.5 + speedRatio * 5.2);
    }

    const breath = Math.sin(time * 2.8);
    let tDropY = breath * 0.8;
    let tLean = 0.05 + breath * 0.02;
    let tHipL = -0.1;
    let tKneeL = 0.16;
    let tHipR = 0.12;
    let tKneeR = 0.14;
    let tArmR = -0.22 + breath * 0.04;
    let tElbowR = -0.42;
    let tArmL = 0.15 - breath * 0.04;
    let tElbowL = -0.45;
    let tWeaponExtra = 0;
    let tCapeLift = 0.18 + Math.sin(time * 3.4) * 0.06;

    if (this.runWeight > 0.02) {
      const w = this.runWeight;
      const sL = Math.sin(this.runPhase);
      const sR = Math.sin(this.runPhase + Math.PI);
      const cL = Math.cos(this.runPhase);
      const cR = Math.cos(this.runPhase + Math.PI);

      tDropY = lerp(tDropY, Math.abs(Math.sin(this.runPhase)) * 3.2 - 1.5, w);
      tLean = lerp(tLean, 0.24 * w, w);
      tHipL = lerp(tHipL, sL * 0.82 - 0.08, w);
      tKneeL = lerp(tKneeL, Math.max(0.1, -cL * 0.95 + 0.3), w);
      tHipR = lerp(tHipR, sR * 0.82 - 0.08, w);
      tKneeR = lerp(tKneeR, Math.max(0.1, -cR * 0.95 + 0.3), w);
      tArmL = lerp(tArmL, sR * 0.7 - 0.1, w);
      tElbowL = lerp(tElbowL, -0.82, w);
      tArmR = lerp(tArmR, sL * 0.36 + 0.3, w);
      tElbowR = lerp(tElbowR, -0.58, w);
      tCapeLift = lerp(tCapeLift, 0.75 + Math.sin(time * 12) * 0.14, w);
    }

    if (this.airWeight > 0.02) {
      const aw = this.airWeight;
      const f = clamp(this.riseFallBlend, 0, 1);
      tLean = lerp(tLean, lerp(0.16, -0.06, f), aw);
      tHipL = lerp(tHipL, lerp(-0.88, -0.32, f), aw);
      tKneeL = lerp(tKneeL, lerp(1.18, 0.45, f), aw);
      tHipR = lerp(tHipR, lerp(0.42, 0.22, f), aw);
      tKneeR = lerp(tKneeR, lerp(0.52, 0.22, f), aw);
      tArmL = lerp(tArmL, lerp(-1.1, -1.65, f), aw);
      tArmR = lerp(tArmR, lerp(-0.55, -1.2, f), aw);
      tCapeLift = lerp(tCapeLift, f > 0.2 ? 1.1 : 0.45, aw);
    }

    if (this.dashWeight > 0.02) {
      const dw = this.dashWeight;
      tDropY = lerp(tDropY, 9, dw);
      tLean = lerp(tLean, 0.72, dw);
      tHipL = lerp(tHipL, -0.82, dw);
      tKneeL = lerp(tKneeL, 1.0, dw);
      tHipR = lerp(tHipR, 0.72, dw);
      tKneeR = lerp(tKneeR, 0.32, dw);
      tArmR = lerp(tArmR, 0.95, dw);
      tElbowR = lerp(tElbowR, -0.2, dw);
      tArmL = lerp(tArmL, -0.62, dw);
      tCapeLift = lerp(tCapeLift, 1.28, dw);
    }

    if (isAttacking) {
      const prog = clamp(1 - p.attackTimer / 0.14, 0, 1);
      const swing = 1 - Math.pow(1 - prog, 2.2);
      if (p.attackDir === 'up') {
        tLean -= 0.22;
        tArmR = lerp(-0.4, -2.55, swing);
        tElbowR = -0.2;
        tWeaponExtra = -0.35;
      } else if (p.attackDir === 'down') {
        tLean += 0.35;
        tArmR = lerp(-1.95, 0.48, swing);
        tElbowR = -0.15;
        tWeaponExtra = 0.55;
      } else if (p.comboStep === 1) {
        tLean += 0.16;
        tArmR = lerp(0.35, -2.05, swing);
        tElbowR = -0.22;
        tWeaponExtra = lerp(0.4, -0.8, swing);
      } else {
        tLean += 0.26;
        tArmR = lerp(-2.35, 0.38, swing);
        tElbowR = -0.18;
        tWeaponExtra = lerp(-0.75, 0.65, swing);
      }
      tArmL = 0.45;
      tElbowL = -0.85;
    }

    const jLambda = isAttacking ? 38 : 22;
    this.bodyDropY = damp(this.bodyDropY, tDropY, 20, dt);
    this.leanAngle = damp(this.leanAngle, tLean, 20, dt);
    this.hipLAngle = damp(this.hipLAngle, tHipL, 24, dt);
    this.kneeLAngle = damp(this.kneeLAngle, tKneeL, 24, dt);
    this.hipRAngle = damp(this.hipRAngle, tHipR, 24, dt);
    this.kneeRAngle = damp(this.kneeRAngle, tKneeR, 24, dt);
    this.armRAngle = damp(this.armRAngle, tArmR, jLambda, dt);
    this.elbowRAngle = damp(this.elbowRAngle, tElbowR, jLambda, dt);
    this.armLAngle = damp(this.armLAngle, tArmL, 20, dt);
    this.elbowLAngle = damp(this.elbowLAngle, tElbowL, 20, dt);
    this.weaponExtraAngle = damp(this.weaponExtraAngle, tWeaponExtra, jLambda, dt);
    this.capeLift = damp(this.capeLift, tCapeLift, 14, dt);
  }

  private drawPart(
    ctx: CanvasRenderingContext2D,
    part: BakedSpritePart,
    x: number,
    y: number,
    rot: number,
    facing: 1 | -1,
    leftWarm: number,
    rightWarm: number
  ) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (rot !== 0) ctx.rotate(rot);
    ctx.drawImage(part.base, -part.pivotX, -part.pivotY);

    // Local warm rim depends on facing flip
    const frontRim = facing === 1 ? rightWarm : leftWarm;
    const backRim = facing === 1 ? leftWarm : rightWarm;
    if (frontRim > 0.06) {
      ctx.globalAlpha = Math.min(0.85, frontRim);
      ctx.drawImage(part.warmRight, -part.pivotX, -part.pivotY);
    }
    if (backRim > 0.06) {
      ctx.globalAlpha = Math.min(0.85, backRim);
      ctx.drawImage(part.warmLeft, -part.pivotX, -part.pivotY);
    }
    ctx.restore();
  }

  private drawArticulatedHero(
    ctx: CanvasRenderingContext2D,
    kit: CharacterSpriteKit,
    p: Player,
    footX: number,
    footY: number,
    time: number,
    leftWarm: number,
    rightWarm: number
  ) {
    ctx.save();
    ctx.translate(footX, footY);

    // Contact shadow on stone ledge
    if (p.grounded) {
      ctx.fillStyle = 'rgba(2, 4, 8, 0.55)';
      ctx.fillRect(-15, -2, 30, 3);
      ctx.fillStyle = 'rgba(2, 4, 8, 0.35)';
      ctx.fillRect(-19, -1, 38, 2);
    }

    ctx.scale(p.facing * p.squashX * kit.scale, p.squashY * kit.scale);

    // Coordinate origin (0, 0) is foot sole; hip sits at y = -32
    const hipY = -32 + this.bodyDropY;
    const hipX = Math.sin(this.leanAngle) * 3;
    const torsoRot = this.leanAngle * 0.72;
    const shoulderX = hipX + Math.sin(torsoRot) * 18;
    const shoulderY = hipY - Math.cos(torsoRot) * 18;
    const neckX = hipX + Math.sin(torsoRot) * 21;
    const neckY = hipY - Math.cos(torsoRot) * 21;

    // 1. Flowing 3-segment Tattered Cape / Scarf trailing behind shoulder
    let cx = shoulderX - 5;
    let cy = shoulderY - 1;
    const segs = [kit.capeSeg0, kit.capeSeg1, kit.capeSeg2];
    for (let i = 0; i < segs.length; i++) {
      const wave = Math.sin(time * (4.5 + this.runWeight * 7 + this.dashWeight * 10) - i * 1.15);
      const ang = this.capeLift + wave * (0.09 + this.runWeight * 0.14 + this.dashWeight * 0.18) + i * 0.12;
      this.drawPart(ctx, segs[i], cx, cy, ang, p.facing, leftWarm, rightWarm);
      const len = segs[i].h - 5;
      cx -= Math.sin(ang) * len;
      cy += Math.cos(ang) * len;
    }

    // 2. Back Arm (plus Mycel's round cracked wooden shield!)
    const bArmX = shoulderX - 3;
    const bArmY = shoulderY + 2;
    const bArmAng = this.armLAngle;
    this.drawPart(ctx, kit.upperArm, bArmX, bArmY, bArmAng, p.facing, leftWarm, rightWarm);
    const bElbX = bArmX - Math.sin(bArmAng) * 10;
    const bElbY = bArmY + Math.cos(bArmAng) * 10;
    const bForeAng = bArmAng + this.elbowLAngle;
    this.drawPart(ctx, kit.forearmOffhand, bElbX, bElbY, bForeAng, p.facing, leftWarm, rightWarm);
    if (kit.shield) {
      const shX = bElbX - Math.sin(bForeAng) * 6 + 3;
      const shY = bElbY + Math.cos(bForeAng) * 6;
      this.drawPart(ctx, kit.shield, shX, shY, bForeAng * 0.35, p.facing, leftWarm, rightWarm);
    }

    // 3. Back Leg
    const bHipX = hipX - 2;
    const bThighAng = this.hipRAngle;
    this.drawPart(ctx, kit.thigh, bHipX, hipY, bThighAng, p.facing, leftWarm, rightWarm);
    const bKneeX = bHipX - Math.sin(bThighAng) * 13;
    const bKneeY = hipY + Math.cos(bThighAng) * 13;
    const bShinAng = bThighAng + this.kneeRAngle;
    this.drawPart(ctx, kit.shin, bKneeX, bKneeY, bShinAng, p.facing, leftWarm, rightWarm);

    // 4. Torso + Belt + Kilt/Tunic
    this.drawPart(ctx, kit.torso, hipX, hipY + 3, torsoRot, p.facing, leftWarm, rightWarm);

    // 5. Front Leg
    const fHipX = hipX + 2;
    const fThighAng = this.hipLAngle;
    this.drawPart(ctx, kit.thigh, fHipX, hipY, fThighAng, p.facing, leftWarm, rightWarm);
    const fKneeX = fHipX - Math.sin(fThighAng) * 13;
    const fKneeY = hipY + Math.cos(fThighAng) * 13;
    const fShinAng = fThighAng + this.kneeLAngle;
    this.drawPart(ctx, kit.shin, fKneeX, fKneeY, fShinAng, p.facing, leftWarm, rightWarm);

    // 6. Head / Helm / Hood / Mushroom Cap
    this.drawPart(ctx, kit.head, neckX, neckY + 2, torsoRot * 0.45, p.facing, leftWarm, rightWarm);

    // Corvus Perched Crow on Shoulder (moves with torso!)
    if (kit.crowBody && kit.crowWing) {
      const isAir = !p.grounded && p.dashTimer <= 0;
      const flap =
        isAir || p.dashTimer > 0
          ? Math.sin(time * 26) * 0.65
          : p.attackTimer > 0
          ? -0.45
          : Math.sin(time * 4) * 0.08;
      const crX = shoulderX - 7;
      const crY = shoulderY - 3 + (isAir ? Math.sin(time * 12) * 2 : 0);
      this.drawPart(ctx, kit.crowBody, crX, crY, torsoRot * 0.3, p.facing, leftWarm, rightWarm);
      this.drawPart(ctx, kit.crowWing, crX - 2, crY - 3, flap, p.facing, leftWarm, rightWarm);
    }

    // Mycel bark pauldron with thorns & cyan crystal on shoulder
    if (kit.pauldron) {
      this.drawPart(ctx, kit.pauldron, shoulderX + 3, shoulderY + 1, torsoRot, p.facing, leftWarm, rightWarm);
    }

    // 7. Front Weapon Arm + Weapon
    const fArmX = shoulderX + 3;
    const fArmY = shoulderY + 2;
    const fArmAng = this.armRAngle;
    this.drawPart(ctx, kit.upperArm, fArmX, fArmY, fArmAng, p.facing, leftWarm, rightWarm);
    const fElbX = fArmX - Math.sin(fArmAng) * 10;
    const fElbY = fArmY + Math.cos(fArmAng) * 10;
    const fForeAng = fArmAng + this.elbowRAngle;
    this.drawPart(ctx, kit.forearm, fElbX, fElbY, fForeAng, p.facing, leftWarm, rightWarm);

    const handX = fElbX - Math.sin(fForeAng) * 10;
    const handY = fElbY + Math.cos(fForeAng) * 10;
    const weaponMountOffset =
      p.attackTimer > 0 ? 1.55 : p.dashTimer > 0 ? -2.25 : kit.id === 'mushroom' ? 1.05 : -0.18;
    const wRot = fForeAng + weaponMountOffset + this.weaponExtraAngle;
    this.drawPart(ctx, kit.weapon, handX, handY, wRot, p.facing, leftWarm, rightWarm);

    // Hit / Heal tint overlay flash
    if (p.hitFlash > 0 || p.healFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.hitFlash > 0 ? 'rgba(255,255,255,0.45)' : 'rgba(248,113,113,0.35)';
      ctx.fillRect(-20, -76, 40, 76);
    }

    ctx.restore();
  }

  private drawSlashArc(ctx: CanvasRenderingContext2D, arc: SlashArc, camHeroX: number, camHeroY: number) {
    const t = clamp(arc.life / arc.maxLife, 0, 1);
    const ax = Math.round(arc.x * S_HERO - camHeroX);
    const ay = Math.round((arc.y - 12) * S_HERO - camHeroY);
    const rad = Math.round((arc.radius + 18) * S_HERO);

    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(arc.facing, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, t * 1.45);

    let a0 = -0.95;
    let a1 = 0.95;
    if (arc.dir === 'up') {
      a0 = -Math.PI * 0.92;
      a1 = -Math.PI * 0.08;
    } else if (arc.dir === 'down') {
      a0 = Math.PI * 0.08;
      a1 = Math.PI * 0.92;
    }

    const outerCol = arc.comboStep === 2 ? '#fca5a5' : arc.outerColor;
    for (let a = a0; a <= a1; a += 0.06) {
      const taper = Math.sin(((a - a0) / (a1 - a0)) * Math.PI);
      const sx = Math.round(Math.cos(a) * rad);
      const sy = Math.round(Math.sin(a) * rad);
      const thick = Math.max(2, Math.round(taper * 6));
      ctx.fillStyle = outerCol;
      ctx.fillRect(sx - thick, sy - 2, thick * 2, 4);
      ctx.fillStyle = arc.innerColor;
      ctx.fillRect(sx - 1, sy - 1, 3, 2);
    }
    ctx.restore();
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const k of this.kits.values()) k.dispose();
    this.kits.clear();
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}
