import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getCharacterDef } from './characters';
import { createHeroRig, HeroRig } from './threeHeroModels';
import { Afterimage, Candle, CharacterId, GamePhase, Player, SlashArc } from './types';

const WORLD_TO_3D = 0.02;
const VIEW_W_WORLD = 1280;
const VIEW_H_WORLD = 720;
const VIEW_H_3D = VIEW_H_WORLD * WORLD_TO_3D; // 14.4
const FOV_DEG = 22;
const CAM_DIST = (VIEW_H_3D * 0.5) / Math.tan(THREE.MathUtils.degToRad(FOV_DEG * 0.5));
const S_2D = 0.5;

const _colorTemp = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createSlashArcGeometry(): THREE.BufferGeometry {
  const segs = 22;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0..1 along arc
    const ang = THREE.MathUtils.lerp(-1.22, 1.22, t);
    const taper = Math.sin(t * Math.PI); // 0 at tips, 1 at center
    const outerR = 1.32;
    const innerR = outerR - (0.08 + taper * 0.44);
    const zWave = Math.sin((t - 0.5) * Math.PI) * 0.24;

    const ox = Math.cos(ang) * outerR;
    const oy = Math.sin(ang) * outerR;
    const ix = Math.cos(ang) * innerR;
    const iy = Math.sin(ang) * innerR;

    positions.push(ix, iy, zWave * 0.5, ox, oy, zWave);

    // Inner edge subtle, outer blade edge bright
    const edgeGlow = 0.35 + taper * 0.65;
    colors.push(0.4 * edgeGlow, 0.4 * edgeGlow, 0.4 * edgeGlow, edgeGlow, edgeGlow, edgeGlow);

    if (i < segs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface SlashMeshSlot {
  group: THREE.Group;
  outerMesh: THREE.Mesh;
  innerMesh: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
}

interface GhostSlot {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
}

export class ThreeHeroOverlay {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;

  private heroRig: HeroRig;
  private currentCharId: CharacterId;

  // Lighting rig
  private candleLight: THREE.PointLight;
  private skillLight: THREE.PointLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  // 3D VFX pools
  private slashGeo: THREE.BufferGeometry;
  private slashSlots: SlashMeshSlot[] = [];
  private parryRing: THREE.Mesh;
  private parryMat: THREE.MeshBasicMaterial;
  private ghostSlots: GhostSlot[] = [];
  private ghostGeos: THREE.BufferGeometry[] = [];

  // Smooth procedural joint state
  private yaw = -1.18;
  private leanX = 0;
  private bodyDropY = 0;
  private runPhase = 0;
  private runWeight = 0;
  private dashWeight = 0;
  private airWeight = 0;
  private riseFallBlend = 0;
  private torsoTwistY = 0;
  private armRRotX = -0.15;
  private armRRotZ = -0.12;
  private elbowRRotX = -0.35;
  private armLRotX = 0.12;
  private armLRotZ = 0.14;
  private elbowLRotX = -0.4;
  private hipLRotX = 0;
  private kneeLRotX = 0;
  private hipRRotX = 0;
  private kneeRRotX = 0;
  private capeLift = 0.18;

  private resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(container: HTMLElement, initialCharacter: CharacterId) {
    this.container = container;
    this.currentCharId = initialCharacter;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      premultipliedAlpha: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(Math.max(window.devicePixelRatio || 1, 2), 3));
    this.renderer.shadowMap.enabled = false;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.pointerEvents = 'none';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(FOV_DEG, VIEW_W_WORLD / VIEW_H_WORLD, 1, 120);
    this.camera.position.set(0, 0, CAM_DIST);

    // Gothic Cool/Warm 3-Point + Candlelight Rig
    const hemi = new THREE.HemisphereLight(0x6b8cc2, 0x0b0f18, 0.95);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xdbeafe, 0.85);
    this.keyLight.position.set(4, 7, 9);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.45);
    this.rimLight.position.set(-5, 6, -7);
    this.scene.add(this.rimLight);

    // Warm flickering orange candle PointLight following player
    this.candleLight = new THREE.PointLight(0xff8c36, 4.4, 12, 1.5);
    this.scene.add(this.candleLight);

    // Dynamic accent light for slashes, heals, parries
    this.skillLight = new THREE.PointLight(0xffffff, 0, 8, 1.8);
    this.scene.add(this.skillLight);

    // Build initial hero rig with max anisotropic texture sharpness
    this.heroRig = createHeroRig(initialCharacter, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(this.heroRig.root);

    // Build 3D Slash Trail Ribbon pool
    this.slashGeo = createSlashArcGeometry();
    for (let i = 0; i < 4; i++) {
      const group = new THREE.Group();
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xf87171,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const outerMesh = new THREE.Mesh(this.slashGeo, outerMat);
      const innerMesh = new THREE.Mesh(this.slashGeo, innerMat);
      innerMesh.scale.set(0.86, 0.86, 1);
      group.add(outerMesh);
      group.add(innerMesh);
      group.visible = false;
      this.scene.add(group);
      this.slashSlots.push({ group, outerMesh, innerMesh, outerMat, innerMat });
    }

    // Build 3D Parry Ward Arc
    const parryGeo = new THREE.RingGeometry(0.9, 1.15, 24, 1, -Math.PI * 0.42, Math.PI * 0.84);
    this.ghostGeos.push(parryGeo);
    this.parryMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.parryRing = new THREE.Mesh(parryGeo, this.parryMat);
    this.parryRing.visible = false;
    this.scene.add(this.parryRing);

    // Build 3D Dash Afterimage Clone pool
    const torsoGhostGeo = new THREE.CapsuleGeometry(0.18, 0.48, 4, 8);
    const headGhostGeo = new THREE.SphereGeometry(0.15, 10, 8);
    const legGhostGeo = new THREE.CapsuleGeometry(0.065, 0.46, 4, 6);
    const capeGhostGeo = new THREE.BoxGeometry(0.36, 0.78, 0.04);
    this.ghostGeos.push(torsoGhostGeo, headGhostGeo, legGhostGeo, capeGhostGeo);

    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: 0xdc2626,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const torso = new THREE.Mesh(torsoGhostGeo, mat);
      torso.position.y = 1.08;
      const head = new THREE.Mesh(headGhostGeo, mat);
      head.position.set(0, 1.54, 0.06);
      const legA = new THREE.Mesh(legGhostGeo, mat);
      legA.position.set(0.11, 0.46, 0.14);
      legA.rotation.x = -0.35;
      const legB = new THREE.Mesh(legGhostGeo, mat);
      legB.position.set(-0.11, 0.48, -0.22);
      legB.rotation.x = 0.45;
      const cape = new THREE.Mesh(capeGhostGeo, mat);
      cape.position.set(0, 1.0, -0.22);
      cape.rotation.x = 0.5;
      group.add(torso, head, legA, legB, cape);
      group.visible = false;
      this.scene.add(group);
      this.ghostSlots.push({ group, mat });
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.updateSize();
    this.resizeObserver = new ResizeObserver(() => this.updateSize());
    this.resizeObserver.observe(this.container);
  }

  private updateSize() {
    if (this.disposed) return;
    const w = Math.max(1, Math.floor(this.container.clientWidth));
    const h = Math.max(1, Math.floor(this.container.clientHeight));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private swapCharacter(id: CharacterId) {
    if (id === this.currentCharId) return;
    this.scene.remove(this.heroRig.root);
    this.heroRig.dispose();
    this.heroRig = createHeroRig(id, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(this.heroRig.root);
    this.currentCharId = id;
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

    if (player.characterId !== this.currentCharId) {
      this.swapCharacter(player.characterId);
    }

    // 1. Exact pixel-locked 2D <-> 3D camera synchronization
    const camPxX = Math.round((cameraX + shakeX) * S_2D);
    const camPxY = Math.round((cameraY + shakeY) * S_2D);
    const camWorldX = camPxX / S_2D;
    const camWorldY = camPxY / S_2D;

    const camCenterX = (camWorldX + VIEW_W_WORLD * 0.5) * WORLD_TO_3D;
    const camCenterY = -(camWorldY + VIEW_H_WORLD * 0.5) * WORLD_TO_3D;
    this.camera.position.set(camCenterX, camCenterY, CAM_DIST);
    this.camera.lookAt(camCenterX, camCenterY, 0);

    // 2. Hero root position anchored at exact 2D feet (x + w/2, y + h) at z = 0
    const heroX = (player.x + player.w * 0.5) * WORLD_TO_3D;
    const heroY = -(player.y + player.h) * WORLD_TO_3D;
    this.heroRig.root.position.set(heroX, heroY, 0);

    // Directional key/rim lights track hero in world X/Y so lighting angle remains consistent across the 3600px ruin
    this.keyLight.position.set(heroX + 3.8, heroY + 6.5, 9.0);
    this.rimLight.position.set(heroX - 4.5, heroY + 5.5, -6.5);

    // 3. Warm candle PointLight reacts to nearest ruin candle + subtle flame flicker
    let nearestBoost = 0;
    let candleBiasX = player.facing * 0.9;
    let minD2 = 160 * 160;
    const pxW = player.x + player.w * 0.5;
    const pyW = player.y + player.h;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const dx = c.x - pxW;
      const dy = c.y - pyW;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD2) {
        minD2 = d2;
        nearestBoost = 1 - Math.sqrt(d2) / 160 + c.flameBoost * 0.45;
        candleBiasX = THREE.MathUtils.clamp(dx * WORLD_TO_3D, -1.6, 1.6);
      }
    }
    const flicker = 1 + Math.sin(time * 11.3) * 0.08 + Math.sin(time * 24.7) * 0.04;
    this.candleLight.position.set(
      heroX + candleBiasX * 0.65 + Math.sin(time * 7) * 0.04,
      heroY + 1.25 + Math.cos(time * 9) * 0.03,
      1.65
    );
    this.candleLight.intensity = (3.8 + nearestBoost * 2.4) * flicker;

    // 4. Hit / Heal / Invuln visibility & emissive flash
    const invulnBlink = player.invulnTimer > 0 && player.dashTimer <= 0 && Math.floor(time * 24) % 2 === 0;
    this.heroRig.bodyGroup.visible = !invulnBlink;
    this.heroRig.shadowDisc.visible = player.grounded;

    const def = getCharacterDef(player.characterId);
    if (player.hitFlash > 0) {
      this.skillLight.color.setHex(0xffffff);
      this.skillLight.intensity = 5.5;
    } else if (player.healFlash > 0) {
      this.skillLight.color.setHex(0xf87171);
      this.skillLight.intensity = 4.5 * (player.healFlash / 0.35);
    } else if (player.attackTimer > 0) {
      this.skillLight.color.set(def.slashOuterColor);
      this.skillLight.intensity = 4.0 * (player.attackTimer / 0.14);
    } else {
      this.skillLight.intensity = THREE.MathUtils.damp(this.skillLight.intensity, 0, 18, dt);
    }
    this.skillLight.position.set(heroX + player.facing * 0.8, heroY + 1.1, 1.4);

    // 5. Procedural Articulated Joint Animation (skip motion advance only while paused)
    const animDt = phase === 'PAUSED' ? 0 : dt;
    this.updateHeroPose(animDt, time, player);

    // 6. 3D Slash Trail Ribbons
    this.updateSlashTrails(slashArcs);

    // 7. 3D Parry Ward
    if (player.parryTimer > 0) {
      this.parryRing.visible = true;
      this.parryRing.position.set(heroX + player.facing * 0.42, heroY + 1.0, 0.25);
      this.parryRing.scale.set(player.facing, 1, 1);
      this.parryMat.opacity = 0.55 + Math.sin(time * 28) * 0.25;
    } else {
      this.parryRing.visible = false;
    }

    // 8. 3D Dash / Jump Afterimages
    this.updateAfterimages(afterimages, def.accentColor);

    this.renderer.render(this.scene, this.camera);
  }

  private updateHeroPose(dt: number, time: number, p: Player) {
    const rig = this.heroRig;
    const isDashing = p.dashTimer > 0;
    const isAttacking = p.attackTimer > 0;
    const isAir = !p.grounded && !isDashing;
    const speedRatio = THREE.MathUtils.clamp(Math.abs(p.vx) / 285, 0, 1.15);
    const isRunning = p.grounded && speedRatio > 0.08 && !isDashing;

    // Subtle 3/4 rotation facing direction (pivots smoothly through camera-front when turning!)
    const targetYaw = p.facing === 1 ? 1.18 : -1.18;
    this.yaw = THREE.MathUtils.damp(this.yaw, targetYaw, 22, dt);
    rig.turnGroup.rotation.y = this.yaw;

    // State blend weights
    this.runWeight = THREE.MathUtils.damp(this.runWeight, isRunning ? speedRatio : 0, 18, dt);
    this.dashWeight = THREE.MathUtils.damp(this.dashWeight, isDashing ? 1 : 0, 28, dt);
    this.airWeight = THREE.MathUtils.damp(this.airWeight, isAir ? 1 : 0, 20, dt);
    const targetRiseFall = THREE.MathUtils.clamp(p.vy / 480, -1, 1);
    this.riseFallBlend = THREE.MathUtils.damp(this.riseFallBlend, targetRiseFall, 16, dt);

    // Advance stride phase proportionally to run speed
    if (isRunning) {
      this.runPhase += dt * (8.5 + speedRatio * 5.2);
    }

    // Squash & stretch preservation from physics
    const baseScale = rig.characterId === 'mushroom' ? 0.9 : 1;
    rig.bodyGroup.scale.set(baseScale * p.squashX, baseScale * p.squashY, baseScale * p.squashX);

    // --- IDLE BASE POSE ---
    const breath = Math.sin(time * 2.8);
    let targetBodyDropY = breath * 0.018;
    let targetLeanX = 0.04 + breath * 0.015;
    let targetTorsoTwistY = -0.14; // Open chest heroically slightly toward camera
    let targetHipLX = -0.12;
    let targetKneeLX = 0.22;
    let targetHipRX = 0.14;
    let targetKneeRX = 0.16;
    let targetArmRX = -0.22 + breath * 0.04;
    let targetArmRZ = -0.14;
    let targetElbowRX = -0.45;
    let targetArmLX = 0.12 - breath * 0.04;
    let targetArmLZ = 0.16;
    let targetElbowLX = -0.48;
    let targetCapeLift = 0.16 + Math.sin(time * 3.4) * 0.05;

    // --- RUN CYCLE OVERRIDE ---
    if (this.runWeight > 0.02) {
      const w = this.runWeight;
      const sL = Math.sin(this.runPhase);
      const sR = Math.sin(this.runPhase + Math.PI);
      const cL = Math.cos(this.runPhase);
      const cR = Math.cos(this.runPhase + Math.PI);

      // Stride bounce & forward lean
      const strideBob = Math.abs(Math.sin(this.runPhase)) * 0.065 - 0.045;
      targetBodyDropY = THREE.MathUtils.lerp(targetBodyDropY, strideBob, w);
      targetLeanX = THREE.MathUtils.lerp(targetLeanX, 0.28 * w, w);
      targetTorsoTwistY = THREE.MathUtils.lerp(targetTorsoTwistY, sL * 0.16, w);

      // Thighs swing forward/back; knees fold sharply when swinging forward/passing
      targetHipLX = THREE.MathUtils.lerp(targetHipLX, sL * 0.85 - 0.08, w);
      targetKneeLX = THREE.MathUtils.lerp(targetKneeLX, Math.max(0.12, -cL * 1.05 + 0.35), w);
      targetHipRX = THREE.MathUtils.lerp(targetHipRX, sR * 0.85 - 0.08, w);
      targetKneeRX = THREE.MathUtils.lerp(targetKneeRX, Math.max(0.12, -cR * 1.05 + 0.35), w);

      // Opposite arm swing (weapon arm stays angled back-ready with rhythmic pump)
      targetArmLX = THREE.MathUtils.lerp(targetArmLX, sR * 0.72 - 0.1, w);
      targetElbowLX = THREE.MathUtils.lerp(targetElbowLX, -0.85, w);
      targetArmRX = THREE.MathUtils.lerp(targetArmRX, sL * 0.42 + 0.25, w);
      targetElbowRX = THREE.MathUtils.lerp(targetElbowRX, -0.65, w);

      targetCapeLift = THREE.MathUtils.lerp(targetCapeLift, 0.72 + Math.sin(time * 12) * 0.12, w);
    }

    // --- JUMP & FALL POSE ---
    if (this.airWeight > 0.02) {
      const aw = this.airWeight;
      const isFalling = this.riseFallBlend > 0;
      const f = THREE.MathUtils.clamp(this.riseFallBlend, 0, 1);

      // Rising: tucked front knee, trailing rear leg; Falling: stretched legs, raised arms
      const airLean = THREE.MathUtils.lerp(0.16, -0.08, f);
      const airHipL = THREE.MathUtils.lerp(-0.92, -0.35, f);
      const airKneeL = THREE.MathUtils.lerp(1.25, 0.48, f);
      const airHipR = THREE.MathUtils.lerp(0.45, 0.22, f);
      const airKneeR = THREE.MathUtils.lerp(0.55, 0.24, f);
      const airArmL = THREE.MathUtils.lerp(-1.15, -1.75, f);
      const airArmLZ = THREE.MathUtils.lerp(0.4, 0.72, f);
      const airArmR = THREE.MathUtils.lerp(-0.65, -1.35, f);

      targetLeanX = THREE.MathUtils.lerp(targetLeanX, airLean, aw);
      targetHipLX = THREE.MathUtils.lerp(targetHipLX, airHipL, aw);
      targetKneeLX = THREE.MathUtils.lerp(targetKneeLX, airKneeL, aw);
      targetHipRX = THREE.MathUtils.lerp(targetHipRX, airHipR, aw);
      targetKneeRX = THREE.MathUtils.lerp(targetKneeRX, airKneeR, aw);
      targetArmLX = THREE.MathUtils.lerp(targetArmLX, airArmL, aw);
      targetArmLZ = THREE.MathUtils.lerp(targetArmLZ, airArmLZ, aw);
      targetArmRX = THREE.MathUtils.lerp(targetArmRX, airArmR, aw);
      targetCapeLift = THREE.MathUtils.lerp(targetCapeLift, isFalling ? 1.15 : 0.45, aw);
    }

    // --- ACROBATIC HORIZONTAL DASH DIVE ---
    if (this.dashWeight > 0.02) {
      const dw = this.dashWeight;
      targetBodyDropY = THREE.MathUtils.lerp(targetBodyDropY, -0.22, dw);
      targetLeanX = THREE.MathUtils.lerp(targetLeanX, 0.84, dw);
      targetTorsoTwistY = THREE.MathUtils.lerp(targetTorsoTwistY, -0.35, dw);
      targetHipLX = THREE.MathUtils.lerp(targetHipLX, -0.85, dw);
      targetKneeLX = THREE.MathUtils.lerp(targetKneeLX, 1.05, dw);
      targetHipRX = THREE.MathUtils.lerp(targetHipRX, 0.72, dw);
      targetKneeRX = THREE.MathUtils.lerp(targetKneeRX, 0.35, dw);
      // Weapon arm swept far back behind torso!
      targetArmRX = THREE.MathUtils.lerp(targetArmRX, 1.05, dw);
      targetArmRZ = THREE.MathUtils.lerp(targetArmRZ, -0.45, dw);
      targetElbowRX = THREE.MathUtils.lerp(targetElbowRX, -0.22, dw);
      targetArmLX = THREE.MathUtils.lerp(targetArmLX, -0.65, dw);
      targetCapeLift = THREE.MathUtils.lerp(targetCapeLift, 1.32, dw);
    }

    // --- SLASH / WEAPON SWING ---
    let weaponTiltX = Math.PI * 0.45;
    let weaponTiltZ = 0;
    if (isAttacking) {
      const prog = THREE.MathUtils.clamp(1 - p.attackTimer / 0.14, 0, 1);
      const swing = 1 - Math.pow(1 - prog, 2.2);

      if (p.attackDir === 'up') {
        targetLeanX -= 0.25;
        targetTorsoTwistY = THREE.MathUtils.lerp(0.35, -0.35, swing);
        targetArmRX = THREE.MathUtils.lerp(-0.4, -2.75, swing);
        targetArmRZ = -0.1;
        targetElbowRX = -0.2;
        weaponTiltX = Math.PI * 0.15;
      } else if (p.attackDir === 'down') {
        targetLeanX += 0.38;
        targetArmRX = THREE.MathUtils.lerp(-2.1, 0.45, swing);
        targetElbowRX = -0.15;
        weaponTiltX = Math.PI * 0.75;
      } else if (p.comboStep === 1) {
        // Reverse upward backhand slash
        targetLeanX += 0.18;
        targetTorsoTwistY = THREE.MathUtils.lerp(-0.95, 0.85, swing);
        targetArmRX = THREE.MathUtils.lerp(-0.6, -1.75, swing);
        targetArmRZ = THREE.MathUtils.lerp(0.55, -0.85, swing);
        targetElbowRX = -0.25;
        weaponTiltZ = -0.55;
      } else if (p.comboStep === 2) {
        // Heavy overhead finisher cleave
        targetLeanX += THREE.MathUtils.lerp(-0.22, 0.46, swing);
        targetTorsoTwistY = THREE.MathUtils.lerp(0.4, -0.55, swing);
        targetArmRX = THREE.MathUtils.lerp(-2.65, 0.35, swing);
        targetArmRZ = -0.15;
        targetElbowRX = -0.15;
      } else {
        // Crisp horizontal forehand cleave
        targetLeanX += 0.22;
        targetTorsoTwistY = THREE.MathUtils.lerp(0.85, -0.95, swing);
        targetArmRX = -1.35;
        targetArmRZ = THREE.MathUtils.lerp(-0.95, 0.75, swing);
        targetElbowRX = -0.22;
        weaponTiltZ = 0.45;
      }
      targetArmLX = 0.45;
      targetElbowLX = -0.9;
    }

    // Smoothly damp all joints!
    const jLambda = isAttacking ? 38 : 22;
    this.bodyDropY = THREE.MathUtils.damp(this.bodyDropY, targetBodyDropY, 20, dt);
    this.leanX = THREE.MathUtils.damp(this.leanX, targetLeanX, 20, dt);
    this.torsoTwistY = THREE.MathUtils.damp(this.torsoTwistY, targetTorsoTwistY, jLambda, dt);
    this.hipLRotX = THREE.MathUtils.damp(this.hipLRotX, targetHipLX, 24, dt);
    this.kneeLRotX = THREE.MathUtils.damp(this.kneeLRotX, targetKneeLX, 24, dt);
    this.hipRRotX = THREE.MathUtils.damp(this.hipRRotX, targetHipRX, 24, dt);
    this.kneeRRotX = THREE.MathUtils.damp(this.kneeRRotX, targetKneeRX, 24, dt);
    this.armRRotX = THREE.MathUtils.damp(this.armRRotX, targetArmRX, jLambda, dt);
    this.armRRotZ = THREE.MathUtils.damp(this.armRRotZ, targetArmRZ, jLambda, dt);
    this.elbowRRotX = THREE.MathUtils.damp(this.elbowRRotX, targetElbowRX, jLambda, dt);
    this.armLRotX = THREE.MathUtils.damp(this.armLRotX, targetArmLX, 20, dt);
    this.armLRotZ = THREE.MathUtils.damp(this.armLRotZ, targetArmLZ, 20, dt);
    this.elbowLRotX = THREE.MathUtils.damp(this.elbowLRotX, targetElbowLX, 20, dt);
    this.capeLift = THREE.MathUtils.damp(this.capeLift, targetCapeLift, 14, dt);

    // Apply transforms to rig hierarchy
    rig.pelvis.position.y = 0.9 + this.bodyDropY;
    rig.pelvis.rotation.x = this.leanX * 0.45;

    rig.torsoPivot.rotation.x = this.leanX * 0.65;
    rig.torsoPivot.rotation.y = this.torsoTwistY;

    // Counter-rotate head slightly so hero keeps eyes forward toward action
    rig.headPivot.rotation.x = -this.leanX * 0.55;
    rig.headPivot.rotation.y = -this.torsoTwistY * 0.45;

    rig.hipL.rotation.x = this.hipLRotX;
    rig.kneeL.rotation.x = this.kneeLRotX;
    rig.ankleL.rotation.x = -(this.hipLRotX + this.kneeLRotX) * 0.4;

    rig.hipR.rotation.x = this.hipRRotX;
    rig.kneeR.rotation.x = this.kneeRRotX;
    rig.ankleR.rotation.x = -(this.hipRRotX + this.kneeRRotX) * 0.4;

    rig.shoulderR.rotation.set(this.armRRotX, 0, this.armRRotZ);
    rig.elbowR.rotation.x = this.elbowRRotX;
    rig.weaponPivot.rotation.set(weaponTiltX, 0, weaponTiltZ);

    rig.shoulderL.rotation.set(this.armLRotX, 0, this.armLRotZ);
    rig.elbowL.rotation.x = this.elbowLRotX;

    // Flowing articulated multi-segment cape wave
    for (let i = 0; i < rig.capeSegs.length; i++) {
      const seg = rig.capeSegs[i];
      const wave = Math.sin(time * (4.5 + this.runWeight * 7 + this.dashWeight * 10) - i * 1.15);
      const liftPerSeg = i === 0 ? this.capeLift : this.capeLift * 0.25;
      seg.rotation.x = liftPerSeg + wave * (0.08 + this.runWeight * 0.14 + this.dashWeight * 0.18);
    }

    // Character-specific secondary motion
    if (rig.plumeGroup) {
      rig.plumeGroup.rotation.x = -this.runWeight * 0.22 - this.dashWeight * 0.45 + Math.sin(time * 9) * 0.06;
    }
    if (rig.sporeGroup) {
      rig.sporeGroup.rotation.y = time * 1.45;
      rig.sporeGroup.position.y = 0.2 + Math.sin(time * 2.8) * 0.06;
      const children = rig.sporeGroup.children;
      for (let i = 0; i < children.length; i++) {
        children[i].position.y = ((i % 3) - 1) * 0.24 + Math.sin(time * 3.6 + i * 1.3) * 0.09;
      }
    }
    if (rig.crowGroup && rig.crowWingL && rig.crowWingR) {
      const flapSpeed = isAir || isDashing ? 26 : isAttacking ? 18 : 4;
      const flapAmp = isAir || isDashing ? 0.85 : isAttacking ? 0.55 : 0.08;
      const flap = Math.sin(time * flapSpeed) * flapAmp;
      rig.crowWingL.rotation.z = flap + 0.25;
      rig.crowWingR.rotation.z = -flap - 0.25;
      rig.crowGroup.position.y = 0.54 + (isAir || isDashing ? Math.abs(Math.sin(time * 12)) * 0.08 : 0);
    }
  }

  private updateSlashTrails(slashArcs: SlashArc[]) {
    for (let i = 0; i < this.slashSlots.length; i++) {
      const slot = this.slashSlots[i];
      const arc = slashArcs[i];
      if (!arc) {
        slot.group.visible = false;
        continue;
      }
      const t = THREE.MathUtils.clamp(arc.life / arc.maxLife, 0, 1);
      slot.group.visible = true;
      slot.group.position.set(arc.x * WORLD_TO_3D, -arc.y * WORLD_TO_3D, 0.32);

      const scale = (arc.radius / 48) * (0.94 + (1 - t) * 0.18);
      slot.group.scale.set(arc.facing * scale, scale, 1);

      let rotZ = 0;
      let rotX = 0.28;
      if (arc.dir === 'up') {
        rotZ = Math.PI * 0.5;
        rotX = 0.15;
      } else if (arc.dir === 'down') {
        rotZ = -Math.PI * 0.5;
        rotX = -0.15;
      } else if (arc.comboStep === 1) {
        rotZ = 0.25;
        rotX = -0.35;
      }
      slot.group.rotation.set(rotX, 0, rotZ);

      _colorTemp.set(arc.outerColor);
      slot.outerMat.color.copy(_colorTemp);
      slot.outerMat.opacity = Math.min(1, t * 1.4) * 0.88;

      _colorTemp.set(arc.innerColor);
      slot.innerMat.color.copy(_colorTemp);
      slot.innerMat.opacity = Math.min(1, t * 1.6) * 0.95;
    }
  }

  private updateAfterimages(afterimages: Afterimage[], accentHex: string) {
    for (let i = 0; i < this.ghostSlots.length; i++) {
      const slot = this.ghostSlots[i];
      const aft = afterimages[i];
      if (!aft) {
        slot.group.visible = false;
        continue;
      }
      const t = THREE.MathUtils.clamp(aft.life / aft.maxLife, 0, 1);
      slot.group.visible = true;
      slot.group.position.set((aft.x + 14) * WORLD_TO_3D, -(aft.y + 56) * WORLD_TO_3D, -0.2 - i * 0.08);
      slot.group.rotation.y = aft.facing === 1 ? 1.18 : -1.18;
      slot.group.rotation.x = aft.pose === 'dash' ? 0.65 : 0.12;
      _colorTemp.set(accentHex);
      slot.mat.color.copy(_colorTemp);
      slot.mat.opacity = t * 0.42;
    }
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.heroRig.dispose();
    this.slashGeo.dispose();
    for (const s of this.slashSlots) {
      s.outerMat.dispose();
      s.innerMat.dispose();
    }
    this.parryMat.dispose();
    for (const g of this.ghostSlots) {
      g.mat.dispose();
    }
    for (const geo of this.ghostGeos) {
      geo.dispose();
    }
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
