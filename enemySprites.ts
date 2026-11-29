import { Enemy } from './types';

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hash2(x: number, y: number, seed = 41): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export interface BakedEnemyPart {
  base: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  w: number;
  h: number;
  pivotX: number;
  pivotY: number;
}

class EnemyPixelBuffer {
  public readonly w: number;
  public readonly h: number;
  private data: Uint8ClampedArray;
  private glowMask: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
    this.glowMask = new Uint8Array(w * h);
  }

  public set(x: number, y: number, hex: string, glow = false) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 1 || ix >= this.w - 1 || iy < 1 || iy >= this.h - 1) return;
    const [r, g, b] = hexToRgb(hex);
    const idx = (iy * this.w + ix) * 4;
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = 255;
    this.glowMask[iy * this.w + ix] = glow ? 1 : 0;
  }

  public clearPx(x: number, y: number) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return;
    this.data[(iy * this.w + ix) * 4 + 3] = 0;
    this.glowMask[iy * this.w + ix] = 0;
  }

  public isOpaque(x: number, y: number): boolean {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return false;
    return this.data[(y * this.w + x) * 4 + 3] > 0;
  }

  public ditherShade(
    x: number,
    y: number,
    ramp: readonly string[],
    lightVal: number,
    noiseAmp = 0.08
  ) {
    const n = (hash2(x, y, 59) - 0.5) * noiseAmp;
    const v = Math.max(0, Math.min(0.999, lightVal + n));
    const scaled = v * (ramp.length - 1);
    const lo = Math.floor(scaled);
    const hi = Math.min(ramp.length - 1, lo + 1);
    const frac = scaled - lo;
    const threshold = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
    this.set(x, y, frac > threshold ? ramp[hi] : ramp[lo]);
  }

  public fillEllipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    ramp: readonly string[],
    lx = -0.35,
    ly = -0.65
  ) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 <= 1) {
          const nz = Math.sqrt(Math.max(0, 1 - d2));
          this.ditherShade(x, y, ramp, 0.28 + (nx * lx + ny * ly + nz * 0.68) * 0.65);
        }
      }
    }
  }

  public fillCapsule(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    ramp: readonly string[]
  ) {
    const minX = Math.floor(Math.min(x0, x1) - radius - 1);
    const maxX = Math.ceil(Math.max(x0, x1) + radius + 1);
    const minY = Math.floor(Math.min(y0, y1) - radius - 1);
    const maxY = Math.ceil(Math.max(y0, y1) + radius + 1);
    const vx = x1 - x0;
    const vy = y1 - y0;
    const len2 = vx * vx + vy * vy || 1;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / len2));
        const px = x0 + t * vx;
        const py = y0 + t * vy;
        const dx = x - px;
        const dy = y - py;
        const d = Math.hypot(dx, dy);
        if (d <= radius) {
          const nx = dx / radius;
          const ny = dy / radius;
          const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)));
          this.ditherShade(x, y, ramp, 0.25 + (-nx * 0.35 - ny * 0.55 + nz * 0.72) * 0.62);
        }
      }
    }
  }

  public bake(pivotX: number, pivotY: number, outlineHex = '#070a0f'): BakedEnemyPart {
    const base = document.createElement('canvas');
    base.width = this.w;
    base.height = this.h;
    const bCtx = base.getContext('2d')!;
    const outImg = bCtx.createImageData(this.w, this.h);
    const out = outImg.data;
    out.set(this.data);

    const flash = document.createElement('canvas');
    flash.width = this.w;
    flash.height = this.h;
    const fCtx = flash.getContext('2d')!;
    const fImg = fCtx.createImageData(this.w, this.h);
    const fData = fImg.data;

    const [or, og, ob] = hexToRgb(outlineHex);

    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const idx = (y * this.w + x) * 4;
        if (this.data[idx + 3] > 0) {
          fData[idx] = 255;
          fData[idx + 1] = 248;
          fData[idx + 2] = 242;
          fData[idx + 3] = 255;

          if (this.glowMask[y * this.w + x] === 0) {
            if (!this.isOpaque(x, y - 1)) {
              out[idx] = Math.min(255, out[idx] + 12);
              out[idx + 1] = Math.min(255, out[idx + 1] + 18);
              out[idx + 2] = Math.min(255, out[idx + 2] + 30);
            } else if (!this.isOpaque(x, y + 1)) {
              out[idx] = Math.max(0, Math.round(out[idx] * 0.78));
              out[idx + 1] = Math.max(0, Math.round(out[idx + 1] * 0.82));
              out[idx + 2] = Math.max(0, Math.round(out[idx + 2] * 0.9));
            }
          }
          continue;
        }
        if (
          this.isOpaque(x - 1, y) ||
          this.isOpaque(x + 1, y) ||
          this.isOpaque(x, y - 1) ||
          this.isOpaque(x, y + 1)
        ) {
          out[idx] = or;
          out[idx + 1] = og;
          out[idx + 2] = ob;
          out[idx + 3] = 255;

          fData[idx] = 255;
          fData[idx + 1] = 255;
          fData[idx + 2] = 255;
          fData[idx + 3] = 255;
        }
      }
    }

    bCtx.putImageData(outImg, 0, 0);
    fCtx.putImageData(fImg, 0, 0);

    return { base, flash, w: this.w, h: this.h, pivotX, pivotY };
  }
}

function buildLimbPart(
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  ramp: readonly string[],
  pivotX: number,
  pivotY: number,
  decorate?: (pb: EnemyPixelBuffer) => void
): BakedEnemyPart {
  const pb = new EnemyPixelBuffer(w, h);
  pb.fillCapsule(x0, y0, x1, y1, r, ramp);
  if (decorate) decorate(pb);
  return pb.bake(pivotX, pivotY);
}

function buildCapeSegment(
  w: number,
  h: number,
  outerRamp: readonly string[],
  innerRamp: readonly string[],
  tattered = true,
  seed = 19
): BakedEnemyPart {
  const pb = new EnemyPixelBuffer(w, h);
  const cx = Math.floor(w * 0.5);
  for (let y = 2; y < h - 2; y++) {
    const t = (y - 2) / (h - 4);
    const half = Math.max(3, Math.round((w * 0.34) * (0.68 + t * 0.34)));
    for (let x = cx - half; x <= cx + half; x++) {
      if (tattered && y > h - 8 && hash2(x, y, seed) > 0.56) continue;
      const edge = x <= cx - half + 1 || x >= cx + half - 1;
      const fold = Math.sin((x - cx) * 0.6 + t * 2.8) * 0.25;
      pb.ditherShade(
        x,
        y,
        edge ? outerRamp : innerRamp,
        0.48 + fold - t * 0.14
      );
    }
  }
  return pb.bake(cx, 3);
}

// Color ramps tuned to Gothic Stone Sanctuary
const LEAD_PLATE_RAMP = ['#0b0e15', '#19202d', '#2b3648', '#4a5a75', '#7b8fab'];
const RUST_IRON_RAMP = ['#121015', '#251c20', '#3d2a2b', '#593d3a', '#7a574d'];
const STEEL_EDGE_RAMP = ['#263040', '#485770', '#798da8', '#b0c2db', '#e8eef7'];
const AGED_GOLD_RAMP = ['#3b2811', '#69491d', '#9c7130', '#caa04b', '#edd082'];
const DARK_HOOD_RAMP = ['#090c12', '#131822', '#1f2736', '#313d52'];
const OXBLOOD_RAMP = ['#1d080e', '#380e1a', '#5c1828', '#872439', '#b0364c'];
const WISP_ROBE_RAMP = ['#0b0f17', '#151d2b', '#222e42', '#354661', '#546b8f'];
const BONE_RAMP = ['#272c34', '#464d59', '#6e7685', '#9da5b5', '#ced5e0'];

export interface SentinelKit {
  scale: number;
  torso: BakedEnemyPart;
  head: BakedEnemyPart;
  headWindup: BakedEnemyPart;
  pauldron: BakedEnemyPart;
  thigh: BakedEnemyPart;
  shin: BakedEnemyPart;
  upperArm: BakedEnemyPart;
  forearm: BakedEnemyPart;
  weapon: BakedEnemyPart;
  weaponWindup: BakedEnemyPart;
  capeSeg0: BakedEnemyPart;
  capeSeg1: BakedEnemyPart;
  capeSeg2: BakedEnemyPart;
}

export interface WardenKit {
  scale: number;
  torso: BakedEnemyPart;
  head: BakedEnemyPart;
  headWindup: BakedEnemyPart;
  pauldron: BakedEnemyPart;
  thigh: BakedEnemyPart;
  shin: BakedEnemyPart;
  upperArm: BakedEnemyPart;
  forearm: BakedEnemyPart;
  weapon: BakedEnemyPart;
  weaponWindup: BakedEnemyPart;
  capeSeg0: BakedEnemyPart;
  capeSeg1: BakedEnemyPart;
  capeSeg2: BakedEnemyPart;
}

export interface WispKit {
  scale: number;
  body: BakedEnemyPart;
  bodyWindup: BakedEnemyPart;
  arm: BakedEnemyPart;
  censer: BakedEnemyPart;
  censerWindup: BakedEnemyPart;
  tail0: BakedEnemyPart;
  tail1: BakedEnemyPart;
  tail2: BakedEnemyPart;
}

export interface EnemySpriteKit {
  sentinel: SentinelKit;
  warden: WardenKit;
  wisp: WispKit;
}

// ============================================================
// 1. SENTINELA / CAVALEIRO SOMBRIO — Closed Gothic Sallet + Torn Cowl + Broad Pauldrons + Curved Halberd
// ============================================================
function createSentinelKit(): SentinelKit {
  const buildHead = (windup: boolean): BakedEnemyPart => {
    const pb = new EnemyPixelBuffer(34, 34);
    // Torn dark hood/cowl trailing cleanly down the back of the helm
    for (let y = 7; y <= 30; y++) {
      const t = (y - 7) / 23;
      const leftX = Math.round(7 - t * 3);
      const rightX = Math.round(18 - t * 2);
      for (let x = leftX; x <= rightX; x++) {
        if (y > 25 && hash2(x, y, 19) > 0.62) continue;
        pb.ditherShade(x, y, DARK_HOOD_RAMP, 0.55 - t * 0.25 + ((x - leftX) / 12) * 0.2);
      }
    }
    // Closed Gothic Sallet / Barbute iron skull & pointed rear neck guard (ZERO rabbit ears!)
    pb.fillEllipse(17, 15, 7.8, 8.2, LEAD_PLATE_RAMP, -0.35, -0.6);
    // Extended sloped sallet tail covering back of neck
    for (let y = 16; y <= 23; y++) {
      const t = (y - 16) / 7;
      for (let x = Math.round(8 - t * 2); x <= 14; x++) {
        pb.ditherShade(x, y, LEAD_PLATE_RAMP, 0.45 - t * 0.18);
      }
    }
    // Pointed iron brow & beveled center ridge
    pb.fillCapsule(14, 9, 25, 13, 2.2, STEEL_EDGE_RAMP);
    // Iron cheek/chin bevor covering lower face
    for (let y = 17; y <= 23; y++) {
      for (let x = 14; x <= 23; x++) {
        if (x - 14 + (y - 17) * 0.6 < 11) {
          pb.ditherShade(x, y, RUST_IRON_RAMP, 0.55 - (y - 17) * 0.05);
        }
      }
    }
    // Deep recessed dark visor slit + smoldering red/amber eye glow
    for (let x = 17; x <= 24; x++) {
      pb.set(x, 15, '#05070a');
      pb.set(x, 16, '#05070a');
    }
    const eyeOuter = windup ? '#f59e0b' : '#b91c1c';
    const eyeCore = windup ? '#fef08a' : '#fb7185';
    pb.set(20, 15, eyeOuter, true);
    pb.set(21, 15, eyeCore, true);
    pb.set(22, 15, eyeOuter, true);
    return pb.bake(16, 24);
  };

  // Broad-shouldered worn gothic cuirass + riveted iron belt + tattered dark tassets
  const torsoPb = new EnemyPixelBuffer(34, 38);
  for (let y = 3; y <= 23; y++) {
    const t = (y - 3) / 20;
    const hw = 9.8 - t * 2.8;
    for (let x = Math.floor(17 - hw); x <= Math.ceil(17 + hw); x++) {
      const rib = y >= 10 && y <= 17 && y % 3 === 0 ? -0.15 : 0;
      const isScar = x === 15 && y >= 7 && y <= 13;
      if (isScar) {
        torsoPb.set(x, y, '#0a0d13');
      } else {
        torsoPb.ditherShade(
          x,
          y,
          y > 16 ? RUST_IRON_RAMP : LEAD_PLATE_RAMP,
          0.56 - (x - 17) * 0.045 + rib
        );
      }
    }
  }
  // Weathered steel gorget & heavy iron waist belt
  torsoPb.fillCapsule(10, 4, 24, 4, 2.0, STEEL_EDGE_RAMP);
  for (let x = 9; x <= 25; x++) {
    torsoPb.ditherShade(x, 21, RUST_IRON_RAMP, 0.65);
    torsoPb.ditherShade(x, 22, LEAD_PLATE_RAMP, 0.42);
  }
  torsoPb.fillEllipse(18, 21, 2.6, 2.2, STEEL_EDGE_RAMP);
  // Tattered dark oxblood-ash surcoat/faulds below belt
  for (let y = 24; y <= 35; y++) {
    const t = (y - 24) / 11;
    const hw = 8 + t * 2.5;
    for (let x = Math.floor(17 - hw); x <= Math.ceil(17 + hw); x++) {
      if (y > 30 && hash2(x, y, 42) > 0.58) continue;
      const isPlate = Math.abs(x - 17) > 5 && y < 31;
      torsoPb.ditherShade(
        x,
        y,
        isPlate ? LEAD_PLATE_RAMP : OXBLOOD_RAMP,
        0.5 - t * 0.16 + Math.sin(x * 0.7) * 0.1
      );
    }
  }
  const torso = torsoPb.bake(17, 22);

  // Broad multi-layered dark iron shoulder pauldron
  const pPb = new EnemyPixelBuffer(22, 18);
  pPb.fillEllipse(11, 9, 8.2, 5.5, LEAD_PLATE_RAMP, -0.3, -0.7);
  pPb.fillCapsule(4, 10, 17, 11, 1.5, RUST_IRON_RAMP);
  pPb.fillCapsule(5, 6, 16, 7, 1.4, STEEL_EDGE_RAMP);
  const pauldron = pPb.bake(10, 8);

  // Long curved gothic halberd / bardiche (18x58)
  const buildHalberd = (windup: boolean): BakedEnemyPart => {
    const wPb = new EnemyPixelBuffer(22, 60);
    // Dark ironwood shaft
    for (let y = 10; y <= 57; y++) {
      wPb.ditherShade(8, y, RUST_IRON_RAMP, 0.48);
      wPb.ditherShade(9, y, RUST_IRON_RAMP, 0.34);
    }
    wPb.fillEllipse(8.5, 57, 2.0, 2.0, STEEL_EDGE_RAMP);
    // Top spear point
    for (let y = 2; y <= 13; y++) {
      const hw = y < 8 ? (y - 2) * 0.28 : 1.7;
      for (let x = Math.round(8.5 - hw); x <= Math.round(8.5 + hw); x++) {
        wPb.ditherShade(x, y, STEEL_EDGE_RAMP, windup ? 0.92 : 0.7);
      }
    }
    // Sweeping curved crescent axe-blade on front side + rear fluke spike
    for (let y = 11; y <= 31; y++) {
      const t = (y - 11) / 20;
      const curve = Math.sin(t * Math.PI);
      const maxX = Math.round(11 + curve * 8.5);
      for (let x = 10; x <= maxX; x++) {
        if ((y === 18 || y === 25) && x >= maxX - 1) continue; // battle nicks
        const isEdge = x >= maxX - 1;
        if (windup && isEdge) {
          wPb.set(x, y, '#fef08a', true);
        } else {
          wPb.ditherShade(x, y, STEEL_EDGE_RAMP, isEdge ? 0.94 : 0.42 + ((x - 10) / 9) * 0.32);
        }
      }
    }
    // Rear counterweight spike
    wPb.fillCapsule(8, 17, 3, 15, 1.4, LEAD_PLATE_RAMP);
    return wPb.bake(9, 41);
  };

  const thigh = buildLimbPart(14, 20, 7, 3, 7, 16, 3.6, LEAD_PLATE_RAMP, 7, 3);
  const shin = buildLimbPart(16, 23, 7.5, 3, 7.5, 18, 3.4, LEAD_PLATE_RAMP, 7.5, 3, (pb) => {
    pb.fillEllipse(8, 5, 3.8, 2.4, STEEL_EDGE_RAMP); // knee poleyn
    pb.fillEllipse(10, 20, 4.6, 2.0, RUST_IRON_RAMP); // sabaton boot
  });
  const upperArm = buildLimbPart(12, 17, 6, 3, 6, 13, 3.0, LEAD_PLATE_RAMP, 6, 3);
  const forearm = buildLimbPart(14, 17, 6.5, 3, 6.5, 13, 3.1, RUST_IRON_RAMP, 6.5, 3, (pb) => {
    pb.set(10, 8, '#7b8fab');
  });

  return {
    scale: 0.92,
    torso,
    head: buildHead(false),
    headWindup: buildHead(true),
    pauldron,
    thigh,
    shin,
    upperArm,
    forearm,
    weapon: buildHalberd(false),
    weaponWindup: buildHalberd(true),
    capeSeg0: buildCapeSegment(22, 22, DARK_HOOD_RAMP, ['#141821', '#222938', '#343e52'], true, 11),
    capeSeg1: buildCapeSegment(26, 22, DARK_HOOD_RAMP, ['#141821', '#222938', '#343e52'], true, 23),
    capeSeg2: buildCapeSegment(28, 22, DARK_HOOD_RAMP, OXBLOOD_RAMP, true, 37),
  };
}

// ============================================================
// 2. VESPERA, CHOIR WARDEN — Towering Gothic Boss
//    Connected Spined Crown & Cowl, Lead/Crimson/Aged-Gold Plate, Ceremonial Greatblade
// ============================================================
function createWardenKit(): WardenKit {
  const buildHead = (windup: boolean): BakedEnemyPart => {
    const pb = new EnemyPixelBuffer(38, 40);
    // Draped liturgical hood/veil framing the helm cleanly down onto shoulders
    for (let y = 10; y <= 36; y++) {
      const t = (y - 10) / 26;
      const leftX = Math.round(9 - t * 3.5);
      const rightX = Math.round(23 - t * 1.5);
      for (let x = leftX; x <= rightX; x++) {
        if (y > 31 && hash2(x, y, 77) > 0.6) continue;
        pb.ditherShade(x, y, OXBLOOD_RAMP, 0.42 - t * 0.16 + ((x - leftX) / 14) * 0.22);
      }
    }

    // Iron death-mask helm fused cleanly inside the cowl
    pb.fillEllipse(19, 21, 7.5, 8.5, LEAD_PLATE_RAMP, -0.35, -0.55);

    // Integrated Spined Gothic Penitent Crown forged directly onto the brow (NO floating halo!)
    pb.fillCapsule(11, 15, 26, 15, 1.8, AGED_GOLD_RAMP); // crown circlet fused to helm
    // Curved iron-and-gold thorns rising directly from the circlet
    pb.fillCapsule(13, 14, 10, 6, 1.5, LEAD_PLATE_RAMP);
    pb.fillCapsule(16, 14, 15, 4, 1.6, AGED_GOLD_RAMP);
    pb.fillCapsule(19, 13, 20, 2, 1.7, STEEL_EDGE_RAMP); // tall central spire
    pb.fillCapsule(23, 14, 24, 5, 1.5, AGED_GOLD_RAMP);
    pb.fillCapsule(25, 15, 28, 8, 1.3, LEAD_PLATE_RAMP);
    // Subtle gold thorn tips
    pb.set(20, 2, '#edd082', windup);
    pb.set(15, 4, '#edd082', windup);

    // Shadowed vertical visor mask + glowing crimson/amber eyes
    for (let y = 19; y <= 24; y++) {
      for (let x = 18; x <= 25; x++) {
        if (y <= 21 || x === 21 || x === 22) pb.set(x, y, '#05070a');
      }
    }
    const eyeOut = windup ? '#fbbf24' : '#e11d48';
    const eyeIn = windup ? '#ffffff' : '#fecdd3';
    pb.set(20, 20, eyeOut, true);
    pb.set(21, 20, eyeIn, true);
    pb.set(23, 20, eyeOut, true);

    return pb.bake(19, 30);
  };

  // Ornate lead-gray, dark-crimson & aged-gold gothic cuirass (NO simple chest cross!)
  const torsoPb = new EnemyPixelBuffer(38, 42);
  // Sculpted thoracic armor with V-fluted iron ribs & aged gold trim
  for (let y = 3; y <= 24; y++) {
    const t = (y - 3) / 21;
    const hw = 10.6 - t * 3.4;
    for (let x = Math.floor(19 - hw); x <= Math.ceil(19 + hw); x++) {
      const dx = x - 19;
      const vFlute = Math.abs(Math.abs(dx) - Math.max(1, (1 - t) * 5.5)) < 1.2 ? 0.25 : 0;
      const isCrimsonInlay = Math.abs(dx) <= 2 && y > 6 && y < 18;
      torsoPb.ditherShade(
        x,
        y,
        isCrimsonInlay ? OXBLOOD_RAMP : LEAD_PLATE_RAMP,
        0.52 - dx * 0.04 + vFlute
      );
    }
  }
  // Gold filigree collar & V-trim breastplate edge (gothic elegance)
  torsoPb.fillCapsule(10, 4, 28, 4, 1.8, AGED_GOLD_RAMP);
  torsoPb.fillCapsule(12, 7, 19, 18, 1.2, AGED_GOLD_RAMP);
  torsoPb.fillCapsule(26, 7, 19, 18, 1.2, AGED_GOLD_RAMP);
  // Ornate gothic girdle belt
  for (let x = 11; x <= 27; x++) {
    torsoPb.ditherShade(x, 22, AGED_GOLD_RAMP, 0.7);
    torsoPb.ditherShade(x, 23, AGED_GOLD_RAMP, 0.4);
  }
  torsoPb.fillEllipse(20, 22, 2.8, 2.6, OXBLOOD_RAMP);

  // Layered pointed gothic faulds + long tattered crimson liturgical skirt
  for (let y = 24; y <= 39; y++) {
    const t = (y - 24) / 15;
    const hw = 8.5 + t * 5.2;
    for (let x = Math.floor(19 - hw); x <= Math.ceil(19 + hw); x++) {
      if (y > 33 && hash2(x, y, 81) > 0.56) continue;
      const isSideTasset = y < 32 && Math.abs(x - 19) > 4.5;
      const isGoldHem = y === 31 && Math.abs(x - 19) > 4.5;
      if (isGoldHem) {
        torsoPb.ditherShade(x, y, AGED_GOLD_RAMP, 0.65);
      } else {
        torsoPb.ditherShade(
          x,
          y,
          isSideTasset ? LEAD_PLATE_RAMP : OXBLOOD_RAMP,
          0.54 - t * 0.18 + Math.sin(x * 0.65) * 0.14
        );
      }
    }
  }
  const torso = torsoPb.bake(19, 23);

  // Towering multi-tiered spined gothic shoulder pauldron with aged gold trim
  const pPb = new EnemyPixelBuffer(26, 22);
  pPb.fillEllipse(13, 12, 9.5, 6.2, LEAD_PLATE_RAMP, -0.35, -0.7);
  pPb.fillCapsule(4, 13, 21, 14, 1.6, AGED_GOLD_RAMP);
  pPb.fillCapsule(6, 9, 19, 10, 1.6, STEEL_EDGE_RAMP);
  // Upward-swept gothic wing flange on pauldron
  pPb.fillCapsule(10, 8, 5, 3, 1.8, LEAD_PLATE_RAMP);
  pPb.fillCapsule(14, 8, 12, 2, 1.5, AGED_GOLD_RAMP);
  const pauldron = pPb.bake(13, 11);

  // Massive Curved Ceremonial Cathedral Greatblade / Flamberge (24x74)
  const buildGreatblade = (windup: boolean): BakedEnemyPart => {
    const wPb = new EnemyPixelBuffer(24, 74);
    // Long two-handed wrapped grip & weighted pommel
    for (let y = 57; y < 70; y++) {
      wPb.ditherShade(12, y, OXBLOOD_RAMP, y % 2 === 0 ? 0.65 : 0.35);
      wPb.ditherShade(11, y, OXBLOOD_RAMP, 0.4);
    }
    wPb.fillEllipse(12, 70, 2.8, 2.4, AGED_GOLD_RAMP);
    // Winged gothic crossguard
    wPb.fillCapsule(4, 56, 20, 56, 1.8, AGED_GOLD_RAMP);
    wPb.fillCapsule(4, 56, 2, 52, 1.2, LEAD_PLATE_RAMP);
    wPb.fillCapsule(20, 56, 22, 52, 1.2, LEAD_PLATE_RAMP);

    // Broad swept gothic greatsword blade with serrated spine & ember rune fuller
    for (let y = 4; y <= 54; y++) {
      const t = (54 - y) / 50;
      const curveShift = Math.round(Math.pow(t, 1.7) * 3.5);
      const backX = Math.round(9 + curveShift);
      const frontX = Math.round((t > 0.85 ? 16 - (t - 0.85) * 36 : 16) + curveShift);
      for (let x = backX; x <= frontX; x++) {
        // Wicked serrated notches along back spine
        if (x === backX && y > 16 && y < 48 && y % 6 === 0) continue;
        const isEdge = x >= frontX - 1;
        const isRune = x === Math.round((backX + frontX) * 0.5) && y > 14 && y < 50;
        if (isRune) {
          wPb.set(x, y, windup ? '#fef08a' : '#be123c', true);
        } else if (windup && isEdge) {
          wPb.set(x, y, '#fde047', true);
        } else {
          wPb.ditherShade(
            x,
            y,
            STEEL_EDGE_RAMP,
            isEdge ? 0.94 : 0.38 + ((x - backX) / Math.max(1, frontX - backX)) * 0.35
          );
        }
      }
    }
    return wPb.bake(12, 61);
  };

  const thigh = buildLimbPart(14, 21, 7, 3, 7, 17, 3.7, LEAD_PLATE_RAMP, 7, 3);
  const shin = buildLimbPart(16, 24, 7.5, 3, 7.5, 19, 3.5, LEAD_PLATE_RAMP, 7.5, 3, (pb) => {
    pb.fillEllipse(8, 5, 4.0, 2.6, AGED_GOLD_RAMP);
    pb.fillEllipse(10, 21, 4.8, 2.0, LEAD_PLATE_RAMP);
  });
  const upperArm = buildLimbPart(12, 18, 6, 3, 6, 14, 3.1, LEAD_PLATE_RAMP, 6, 3);
  const forearm = buildLimbPart(14, 18, 6.5, 3, 6.5, 14, 3.1, LEAD_PLATE_RAMP, 6.5, 3, (pb) => {
    pb.fillCapsule(4, 11, 9, 11, 1.4, AGED_GOLD_RAMP);
  });

  return {
    scale: 1.24,
    torso,
    head: buildHead(false),
    headWindup: buildHead(true),
    pauldron,
    thigh,
    shin,
    upperArm,
    forearm,
    weapon: buildGreatblade(false),
    weaponWindup: buildGreatblade(true),
    capeSeg0: buildCapeSegment(26, 24, ['#110a10', '#241019'], OXBLOOD_RAMP, true, 51),
    capeSeg1: buildCapeSegment(30, 24, ['#110a10', '#241019'], OXBLOOD_RAMP, true, 63),
    capeSeg2: buildCapeSegment(34, 24, ['#110a10', '#241019'], OXBLOOD_RAMP, true, 79),
  };
}

// ============================================================
// 3. ESPECTRO DO TURÍBULO (WISP) — Hooded Shrouded Revenant + Connected Tattered Shroud Tails + Swinging Censer
// ============================================================
function createWispKit(): WispKit {
  const buildBody = (windup: boolean): BakedEnemyPart => {
    const pb = new EnemyPixelBuffer(34, 36);
    // Draped upper liturgical mantle
    for (let y = 14; y <= 31; y++) {
      const t = (y - 14) / 17;
      const hw = 8.5 + t * 2.5;
      for (let x = Math.floor(17 - hw); x <= Math.ceil(17 + hw); x++) {
        if (y > 27 && hash2(x, y, 91) > 0.55) continue;
        pb.ditherShade(x, y, WISP_ROBE_RAMP, 0.52 - ((x - 17) / 12) * 0.25 + Math.sin(x * 0.7) * 0.12);
      }
    }
    // Pointed swept gothic hood
    pb.fillEllipse(17, 12, 8.0, 7.8, WISP_ROBE_RAMP, -0.35, -0.6);
    pb.fillCapsule(14, 7, 7, 4, 2.8, WISP_ROBE_RAMP);
    // Deep hollow inside hood + twin glowing eyes
    for (let y = 8; y <= 17; y++) {
      for (let x = 15; x <= 23; x++) {
        if (Math.hypot((x - 19) / 4.2, (y - 12.5) / 4.5) <= 1) pb.set(x, y, '#05070b');
      }
    }
    const eyeOut = windup ? '#fb7185' : '#22d3ee';
    const eyeIn = windup ? '#fff1f2' : '#ecfeff';
    pb.set(18, 12, eyeOut, true);
    pb.set(19, 12, eyeIn, true);
    pb.set(21, 12, eyeOut, true);
    return pb.bake(17, 19);
  };

  const arm = buildLimbPart(14, 15, 4, 4, 10, 10, 2.2, BONE_RAMP, 4, 4);

  const buildCenser = (windup: boolean): BakedEnemyPart => {
    const pb = new EnemyPixelBuffer(16, 22);
    // Iron chain links connected straight to bony hand
    for (let y = 2; y <= 10; y += 2) pb.ditherShade(8, y, LEAD_PLATE_RAMP, 0.65);
    pb.fillEllipse(8, 14, 4.4, 4.6, AGED_GOLD_RAMP);
    pb.set(8, 14, windup ? '#fff1f2' : '#ecfeff', true);
    pb.set(7, 14, windup ? '#fb7185' : '#38bdf8', true);
    pb.set(9, 14, windup ? '#fb7185' : '#38bdf8', true);
    return pb.bake(8, 2);
  };

  return {
    scale: 1.0,
    body: buildBody(false),
    bodyWindup: buildBody(true),
    arm,
    censer: buildCenser(false),
    censerWindup: buildCenser(true),
    tail0: buildCapeSegment(22, 16, DARK_HOOD_RAMP, WISP_ROBE_RAMP, true, 12),
    tail1: buildCapeSegment(18, 15, DARK_HOOD_RAMP, WISP_ROBE_RAMP, true, 24),
    tail2: buildCapeSegment(14, 14, DARK_HOOD_RAMP, WISP_ROBE_RAMP, true, 36),
  };
}

export function createEnemySpriteKit(): EnemySpriteKit {
  return {
    sentinel: createSentinelKit(),
    warden: createWardenKit(),
    wisp: createWispKit(),
  };
}

// ============================================================
// FLUID PER-ENEMY ARTICULATION + SHADOW TRAIL STATE
// ============================================================
interface ShadowAfterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  lean: number;
  life: number;
  maxLife: number;
}

interface EnemyKinematics {
  lastTime: number;
  stridePhase: number;
  walkWeight: number;
  chargeWeight: number;
  windupWeight: number;
  attackWeight: number;
  hipLAngle: number;
  kneeLAngle: number;
  hipRAngle: number;
  kneeRAngle: number;
  armRAngle: number;
  elbowRAngle: number;
  armLAngle: number;
  elbowLAngle: number;
  weaponExtraAngle: number;
  leanAngle: number;
  dropY: number;
  capeLift: number;
  trailTimer: number;
  trails: ShadowAfterimage[];
  wasGrounded: boolean;
  landSquash: number;
  prevFacing: 1 | -1;
  prevSpeed: number;
  brakeAdjust: number;
}

const enemyKinematicsMap = new Map<string, EnemyKinematics>();

function getKinematics(e: Enemy, time: number): EnemyKinematics {
  let k = enemyKinematicsMap.get(e.id);
  if (!k) {
    k = {
      lastTime: time,
      stridePhase: (e.animTime || 0) * 4,
      walkWeight: 0,
      chargeWeight: 0,
      windupWeight: 0,
      attackWeight: 0,
      hipLAngle: -0.1,
      kneeLAngle: 0.16,
      hipRAngle: 0.12,
      kneeRAngle: 0.14,
      armRAngle: -0.2,
      elbowRAngle: -0.45,
      armLAngle: 0.15,
      elbowLAngle: -0.4,
      weaponExtraAngle: 0,
      leanAngle: 0.06,
      dropY: 0,
      capeLift: 0.2,
      trailTimer: 0,
      trails: [],
      wasGrounded: e.grounded,
      landSquash: 0,
      prevFacing: e.facing,
      prevSpeed: Math.abs(e.vx),
      brakeAdjust: 0,
    };
    enemyKinematicsMap.set(e.id, k);
  }
  return k;
}

function drawPart(
  ctx: CanvasRenderingContext2D,
  part: BakedEnemyPart,
  x: number,
  y: number,
  rot: number,
  flash: boolean
) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (rot !== 0) ctx.rotate(rot);
  ctx.drawImage(flash ? part.flash : part.base, -part.pivotX, -part.pivotY);
  ctx.restore();
}

export function drawEnemyWithSprite(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number,
  kit: EnemySpriteKit,
  pixelScale = 0.5
) {
  const k = getKinematics(e, time);
  const dt = clamp(time - k.lastTime, 0, 0.05);
  k.lastTime = time;

  const cx = Math.round((e.x + e.w / 2) * pixelScale);
  const footY = Math.round((e.y + e.h) * pixelScale);
  const flash = e.hitFlash > 0;

  if (e.kind === 'wisp') {
    const hoverY = Math.round((e.y + e.h / 2) * pixelScale + Math.sin(time * 3.8 + e.animTime) * 3.5);
    const isWindup = e.state === 'windup';
    const isStagger = e.state === 'stagger';
    k.windupWeight = damp(k.windupWeight, isWindup ? 1 : 0, 14, dt);

    ctx.save();
    ctx.translate(cx, hoverY);
    ctx.scale(e.facing * kit.wisp.scale, kit.wisp.scale);
    ctx.rotate(isStagger ? -0.25 : isWindup ? -0.14 : 0.08);

    // Connected 3-segment tattered spectral shroud flowing beneath mantle
    const tails = [kit.wisp.tail0, kit.wisp.tail1, kit.wisp.tail2];
    let tx = -2;
    let ty = 11;
    for (let i = 0; i < tails.length; i++) {
      const wave = Math.sin(time * 5.2 + e.animTime - i * 1.1) * (0.14 + i * 0.05);
      const ang = 0.25 + k.windupWeight * 0.2 + wave;
      drawPart(ctx, tails[i], tx, ty, ang, flash);
      const step = tails[i].h - 5;
      tx -= Math.sin(ang) * step;
      ty += Math.cos(ang) * step;
    }

    // Hooded mantle torso & skull hood
    drawPart(ctx, isWindup ? kit.wisp.bodyWindup : kit.wisp.body, 0, 0, 0, flash);

    // Articulated bony arm reaching forward + chained swinging censer locked to bony hand
    const armAng = lerp(-0.15, -0.78, k.windupWeight) + Math.sin(time * 4) * 0.08;
    drawPart(ctx, kit.wisp.arm, 4, 2, armAng, flash);
    const cosA = Math.cos(armAng);
    const sinA = Math.sin(armAng);
    const handX = 4 + (6 * cosA - 6 * sinA);
    const handY = 2 + (6 * sinA + 6 * cosA);
    const censerSwing = Math.sin(time * 6 + e.animTime) * 0.16;
    drawPart(
      ctx,
      isWindup ? kit.wisp.censerWindup : kit.wisp.censer,
      handX,
      handY,
      censerSwing,
      flash
    );
    ctx.restore();

    if (e.hp < e.maxHp) {
      drawEnemyHpBar(ctx, cx, hoverY - 24, e);
    }
    return;
  }

  // Grounded Sentinel & Boss Vespera, Choir Warden
  const isBoss = e.kind === 'warden';
  const charKit = isBoss ? kit.warden : kit.sentinel;
  const speed = Math.abs(e.vx);
  const isCharging = e.state === 'charge';
  const isMovingState =
    (e.state === 'patrol' ||
      e.state === 'guard' ||
      e.state === 'retreat' ||
      e.state === 'charge') &&
    speed > 6 &&
    e.grounded;
  const isRetreating = e.state === 'retreat' || (isMovingState && e.vx * e.facing < -8);
  const isGuard = e.state === 'guard' && speed <= 6;
  const isWindup = e.state === 'windup';
  const isAttack = e.state === 'attack';
  const isRecover = e.state === 'recover';
  const isStagger = e.state === 'stagger';
  const pattern = e.attackPattern ?? 'heavy_combo';

  // Detect touchdown impact & sharp braking/direction-flip weight transfers
  if (!k.wasGrounded && e.grounded) {
    k.landSquash = 1;
  }
  if (e.facing !== k.prevFacing) {
    k.brakeAdjust = 1;
    k.stridePhase += Math.PI;
  } else if (k.prevSpeed > 45 && speed <= 14 && e.grounded) {
    k.brakeAdjust = 1;
  }
  k.wasGrounded = e.grounded;
  k.prevFacing = e.facing;
  k.prevSpeed = speed;
  k.landSquash = damp(k.landSquash, 0, 10.5, dt);
  k.brakeAdjust = damp(k.brakeAdjust, 0, 9.0, dt);

  // Smooth blend weights: walkWeight drops cleanly to 0 when stopped or preparing attacks
  k.walkWeight = damp(k.walkWeight, isMovingState ? clamp(speed / (isBoss ? 90 : 72), 0, 1) : 0, 16, dt);
  k.chargeWeight = damp(k.chargeWeight, isCharging && e.grounded ? 1 : 0, 20, dt);
  k.windupWeight = damp(k.windupWeight, isWindup ? 1 : 0, 24, dt);
  k.attackWeight = damp(k.attackWeight, isAttack ? 1 : 0, 36, dt);

  // Advance leg cycle purely from real horizontal displacement (zero skating)
  if (isMovingState) {
    const strideSpan = isBoss ? 37 : 31;
    k.stridePhase += e.vx * e.facing * pixelScale * dt * (Math.PI / strideSpan);
  }

  // Update Vespera shadowy movement & attack afterimage trails
  for (let i = k.trails.length - 1; i >= 0; i--) {
    k.trails[i].life -= dt;
    if (k.trails[i].life <= 0) k.trails.splice(i, 1);
  }
  if (isBoss && (isAttack || isCharging || (isMovingState && speed > 135))) {
    k.trailTimer -= dt;
    if (k.trailTimer <= 0) {
      k.trailTimer =
        isAttack && pattern === 'dash_slash'
          ? 0.022
          : isAttack
            ? 0.036
            : isCharging
              ? 0.048
              : 0.075;
      k.trails.push({
        x: cx,
        y: footY,
        facing: e.facing,
        lean: k.leanAngle,
        life: isAttack ? 0.26 : isCharging ? 0.2 : 0.16,
        maxLife: isAttack ? 0.26 : isCharging ? 0.2 : 0.16,
      });
    }
  }

  const breath = Math.sin(time * 2.8 + e.animTime);

  // Guard / Patrol baseline (wide grounded stance with weapon held guarded forward/up)
  let tDropY = 0.4 + breath * 0.4 + (isGuard ? 0.35 : 0);
  let tLean = (isBoss ? 0.08 : 0.1) + breath * 0.02;
  let tHipL = -0.28;
  let tKneeL = 0.28;
  let tHipR = 0.24;
  let tKneeR = 0.06;
  let tArmR = isBoss ? -0.36 : -0.3;
  let tElbowR = isBoss ? -0.62 : -0.56;
  let tArmL = 0.24;
  let tElbowL = -0.62;
  let tWeaponExtra = isBoss ? 1.18 : 1.04;
  let tCapeLift = 0.2 + Math.sin(time * 3.1 + e.animTime) * 0.06;

  // Velocity-synchronized stride cycle (heavy walk, tactical backstep, or Dead Cells charge sprint)
  if (k.walkWeight > 0.02) {
    const w = k.walkWeight;
    const cw = k.chargeWeight;
    const hipAmp = lerp(0.48, 0.68, cw);
    const kneeSwingAmp = lerp(0.76, 1.06, cw);
    const bobAmp = lerp(1.9, 2.6, cw);

    const calcHeavyLeg = (ph: number) => {
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      // Swing phase (c > 0): unloaded knee bends high to clear floor decisively
      const swing = Math.max(0, c);
      // Stance phase (c <= 0): firm front heel-strike brace into powerful rear push-off
      const frontAccept = Math.max(0, -c) * Math.max(0, s);
      const hip = -s * hipAmp + 0.02;
      const knee = 0.14 + Math.pow(swing, 0.78) * kneeSwingAmp + frontAccept * 0.18;
      return { hip, knee, s, c };
    };

    const legL = calcHeavyLeg(k.stridePhase);
    const legR = calcHeavyLeg(k.stridePhase + Math.PI);
    const strideBob = Math.pow(Math.abs(legL.s), 1.4) * bobAmp - 0.55;

    tDropY = lerp(tDropY, strideBob, w);
    tLean = lerp(
      tLean,
      (isRetreating ? -0.1 : 0.16 + Math.min(0.08, speed / 1800)) + Math.abs(legL.c) * 0.025,
      w
    );
    tHipL = lerp(tHipL, legL.hip, w);
    tKneeL = lerp(tKneeL, legL.knee, w);
    tHipR = lerp(tHipR, legR.hip, w);
    tKneeR = lerp(tKneeR, legR.knee, w);
    tArmL = lerp(tArmL, legR.s * 0.34 + 0.14, w);
    tArmR = lerp(tArmR, (isBoss ? -0.34 : -0.28) + legL.s * 0.18, w);
    tCapeLift = lerp(
      tCapeLift,
      isRetreating ? -0.06 : 0.56 + Math.sin(k.stridePhase * 2) * 0.08,
      w
    );
  }

  // Dead Cells Style Charge Pose: torso pitched forward, weapon arm & blade cocked cleanly back above cloak!
  if (k.chargeWeight > 0.02) {
    const cw = k.chargeWeight;
    const lockMicro = Math.sin(k.stridePhase * 2) * 0.02;
    tLean = lerp(tLean, (isBoss ? 0.38 : 0.44) + Math.abs(Math.cos(k.stridePhase)) * 0.03, cw);
    tArmR = lerp(tArmR, (isBoss ? 1.18 : 1.16) + lockMicro, cw);
    tElbowR = lerp(tElbowR, -0.36, cw);
    tWeaponExtra = lerp(tWeaponExtra, (isBoss ? -1.98 : -1.96) - lockMicro * 0.5, cw);
    tArmL = lerp(tArmL, -0.68, cw);
    tElbowL = lerp(tElbowL, -0.96, cw);
    tCapeLift = lerp(tCapeLift, (isBoss ? 1.08 : 0.98) + Math.sin(time * 14) * 0.08, cw);
  }

  // Telegraph / Tension Pause Phase
  if (k.windupWeight > 0.02) {
    const ww = k.windupWeight;
    if (isBoss && pattern === 'dash_slash') {
      // Low crouched dash-ready coil with wide planted base
      tDropY = lerp(tDropY, 3.2, ww);
      tLean = lerp(tLean, 0.28, ww);
      tHipL = lerp(tHipL, -0.56, ww);
      tKneeL = lerp(tKneeL, 0.72, ww);
      tHipR = lerp(tHipR, 0.56, ww);
      tKneeR = lerp(tKneeR, 0.24, ww);
      tArmR = lerp(tArmR, 0.92, ww);
      tElbowR = lerp(tElbowR, -0.18, ww);
      tWeaponExtra = lerp(tWeaponExtra, -2.25, ww);
      tArmL = lerp(tArmL, -0.65, ww);
      tCapeLift = lerp(tCapeLift, 0.95, ww);
    } else if (isBoss && pattern === 'leap_slam') {
      // Deep jump coil anticipation, blade poised high
      tDropY = lerp(tDropY, 4.8, ww);
      tLean = lerp(tLean, 0.18, ww);
      tHipL = lerp(tHipL, -0.66, ww);
      tKneeL = lerp(tKneeL, 0.98, ww);
      tHipR = lerp(tHipR, 0.52, ww);
      tKneeR = lerp(tKneeR, 0.82, ww);
      tArmR = lerp(tArmR, -2.05, ww);
      tElbowR = lerp(tElbowR, -0.45, ww);
      tWeaponExtra = lerp(tWeaponExtra, 1.75, ww);
      tCapeLift = lerp(tCapeLift, 0.55, ww);
    } else if (isBoss && pattern === 'heavy_combo' && e.comboIndex === 1) {
      // Combo Hit 2 windup: grounded wide brace with swept low-back coil
      tDropY = lerp(tDropY, 1.8, ww);
      tLean = lerp(tLean, -0.24, ww);
      tHipL = lerp(tHipL, -0.42, ww);
      tKneeL = lerp(tKneeL, 0.5, ww);
      tHipR = lerp(tHipR, 0.44, ww);
      tKneeR = lerp(tKneeR, 0.18, ww);
      tArmR = lerp(tArmR, 0.65, ww);
      tElbowR = lerp(tElbowR, -0.35, ww);
      tWeaponExtra = lerp(tWeaponExtra, 2.35, ww);
      tCapeLift = lerp(tCapeLift, 0.78, ww);
    } else {
      // Dead Cells Crisp Tension Pause: boots planted hard, weapon pulled deep back in coil!
      tDropY = lerp(tDropY, isBoss ? 3.4 : 3.0, ww);
      tLean = lerp(tLean, isBoss ? 0.28 : 0.32, ww);
      tHipL = lerp(tHipL, -0.5, ww);
      tKneeL = lerp(tKneeL, 0.64, ww);
      tHipR = lerp(tHipR, 0.48, ww);
      tKneeR = lerp(tKneeR, 0.22, ww);
      tArmR = lerp(tArmR, 1.24, ww);
      tElbowR = lerp(tElbowR, -0.32, ww);
      tWeaponExtra = lerp(tWeaponExtra, -2.1, ww);
      tArmL = lerp(tArmL, -0.78, ww);
      tElbowL = lerp(tElbowL, -0.95, ww);
      tCapeLift = lerp(tCapeLift, 0.88, ww);
    }
  }

  // Attack Execution Phase
  if (k.attackWeight > 0.02) {
    const aw = k.attackWeight;
    if (isBoss && pattern === 'dash_slash') {
      const prog = clamp(1 - e.stateTimer / 0.3, 0, 1);
      const slashBurst = clamp((prog - 0.15) * 1.45, 0, 1);
      // Deep forward lunge: front leg braced solidly forward, rear leg extended straight behind
      tDropY = lerp(tDropY, 4.0, aw);
      tLean = lerp(tLean, 0.5, aw);
      tHipL = lerp(tHipL, -0.82, aw);
      tKneeL = lerp(tKneeL, 0.72, aw);
      tHipR = lerp(tHipR, 0.88, aw);
      tKneeR = lerp(tKneeR, 0.12, aw);
      tArmR = lerp(tArmR, lerp(0.85, -0.15, slashBurst), aw);
      tElbowR = lerp(tElbowR, -0.15, aw);
      tWeaponExtra = lerp(tWeaponExtra, lerp(-2.15, 1.65, slashBurst), aw);
      tArmL = lerp(tArmL, -0.75, aw);
      tCapeLift = lerp(tCapeLift, 1.35, aw);
    } else if (isBoss && pattern === 'leap_slam') {
      const diving = e.vy >= 40;
      tDropY = lerp(tDropY, diving ? 0.5 : -1.5, aw);
      tLean = lerp(tLean, diving ? 0.42 : -0.1, aw);
      // Rising: tucked airborne knees; Falling: braced landing-prep bend
      tHipL = lerp(tHipL, diving ? -0.52 : -0.92, aw);
      tKneeL = lerp(tKneeL, diving ? 0.58 : 1.38, aw);
      tHipR = lerp(tHipR, diving ? 0.42 : -0.35, aw);
      tKneeR = lerp(tKneeR, diving ? 0.36 : 1.15, aw);
      tArmR = lerp(tArmR, diving ? 0.12 : -2.2, aw);
      tElbowR = lerp(tElbowR, -0.15, aw);
      tWeaponExtra = lerp(tWeaponExtra, diving ? 2.95 : 1.7, aw);
      tCapeLift = lerp(tCapeLift, diving ? 1.55 : 0.45, aw);
    } else if (isBoss && pattern === 'heavy_combo' && e.comboIndex === 1) {
      const prog = clamp(1 - e.stateTimer / 0.22, 0, 1);
      const swing = 1 - Math.pow(1 - prog, 2.2);
      tDropY = lerp(tDropY, 3.2, aw);
      tLean = lerp(tLean, 0.38, aw);
      tHipL = lerp(tHipL, -0.62, aw);
      tKneeL = lerp(tKneeL, 0.72, aw);
      tHipR = lerp(tHipR, 0.62, aw);
      tKneeR = lerp(tKneeR, 0.16, aw);
      tArmR = lerp(tArmR, lerp(0.55, -2.05, swing), aw);
      tElbowR = lerp(tElbowR, -0.16, aw);
      tWeaponExtra = lerp(tWeaponExtra, lerp(2.2, 0.45, swing), aw);
      tCapeLift = lerp(tCapeLift, 1.15, aw);
    } else {
      // Explosive Dead Cells Forward Cleave whipped from pulled-back stance!
      const totalDur = isBoss ? 0.18 : 0.19;
      const prog = clamp(1 - e.stateTimer / totalDur, 0, 1);
      const swing = 1 - Math.pow(1 - prog, 2.6);

      tDropY = lerp(tDropY, isBoss ? 3.6 : 3.4, aw);
      tLean = lerp(tLean, isBoss ? 0.46 : 0.44, aw);
      tHipL = lerp(tHipL, -0.68, aw);
      tKneeL = lerp(tKneeL, 0.72, aw);
      tHipR = lerp(tHipR, 0.68, aw);
      tKneeR = lerp(tKneeR, 0.14, aw);
      tArmR = lerp(tArmR, lerp(1.2, -0.35, swing), aw);
      tElbowR = lerp(tElbowR, lerp(-0.32, -0.18, swing), aw);
      tWeaponExtra = lerp(tWeaponExtra, lerp(-2.08, 1.96, swing), aw);
      tArmL = lerp(tArmL, 0.62, aw);
      tCapeLift = lerp(tCapeLift, 1.22, aw);
    }
  } else if (isRecover) {
    const recBreath = Math.sin(time * 6.5 + e.animTime);
    if (isBoss && pattern === 'leap_slam') {
      // Heavy grounded kneel with greatblade planted into stone!
      tDropY = 4.6 + recBreath * 0.45;
      tLean = 0.34 + recBreath * 0.02;
      tHipL = -0.76;
      tKneeL = 1.04;
      tHipR = 0.62;
      tKneeR = 0.52;
      tArmR = 0.18;
      tElbowR = -0.18;
      tWeaponExtra = 2.85;
      tCapeLift = 0.35;
    } else {
      // Weighted post-slash follow-through & catch-breath posture
      tLean = (isBoss ? 0.2 : 0.22) + recBreath * 0.025;
      tDropY = (isBoss ? 2.1 : 2.3) + recBreath * 0.7;
      tHipL = -0.44;
      tKneeL = 0.48;
      tHipR = 0.38;
      tKneeR = 0.16;
      tArmR = 0.16;
      tElbowR = -0.26;
      tWeaponExtra = 1.66;
      tCapeLift = 0.34 + recBreath * 0.05;
    }
  } else if (isStagger) {
    tLean = -0.34;
    tDropY = 2.2;
    tHipL = -0.34;
    tKneeL = 0.42;
    tHipR = 0.28;
    tKneeR = 0.22;
    tArmR = 0.38;
    tElbowR = -0.25;
    tWeaponExtra = 1.05;
    tCapeLift = -0.05;
  }

  // Heavy weight-transfer plant on sharp braking or direction turn
  if (k.brakeAdjust > 0.01 && !isAttack && !isWindup && !isCharging) {
    tDropY += k.brakeAdjust * 1.6;
    tHipL -= k.brakeAdjust * 0.08;
    tKneeL += k.brakeAdjust * 0.2;
    tKneeR += k.brakeAdjust * 0.14;
  }
  // Shock-absorbing knee flex & hip dip on touchdown
  if (k.landSquash > 0.01) {
    tDropY += k.landSquash * 3.2;
    tHipL -= k.landSquash * 0.14;
    tKneeL += k.landSquash * 0.38;
    tHipR += k.landSquash * 0.1;
    tKneeR += k.landSquash * 0.3;
  }

  const jLambda = isAttack ? 42 : isCharging ? 26 : 21;
  const legLambda = isAttack ? 34 : isCharging ? 24 : 18;
  k.dropY = damp(k.dropY, tDropY, 18, dt);
  k.leanAngle = damp(k.leanAngle, tLean, 21, dt);
  k.hipLAngle = damp(k.hipLAngle, tHipL, legLambda, dt);
  k.kneeLAngle = damp(k.kneeLAngle, tKneeL, legLambda, dt);
  k.hipRAngle = damp(k.hipRAngle, tHipR, legLambda, dt);
  k.kneeRAngle = damp(k.kneeRAngle, tKneeR, legLambda, dt);
  k.armRAngle = damp(k.armRAngle, tArmR, jLambda, dt);
  k.elbowRAngle = damp(k.elbowRAngle, tElbowR, jLambda, dt);
  k.armLAngle = damp(k.armLAngle, tArmL, 21, dt);
  k.elbowLAngle = damp(k.elbowLAngle, tElbowL, 21, dt);
  k.weaponExtraAngle = damp(k.weaponExtraAngle, tWeaponExtra, jLambda, dt);
  k.capeLift = damp(k.capeLift, tCapeLift, 16, dt);

  // Render Vespera's dark crimson/obsidian shadow afterimage trails behind her
  if (isBoss && k.trails.length > 0) {
    for (let i = 0; i < k.trails.length; i++) {
      const tr = k.trails[i];
      const alpha = (tr.life / tr.maxLife) * 0.38;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(tr.x, tr.y);
      ctx.scale(tr.facing * charKit.scale, charKit.scale);
      ctx.rotate(tr.lean * 0.6);
      ctx.fillStyle = '#380e1a';
      ctx.fillRect(-14, -68, 28, 44);
      ctx.fillStyle = '#0b0e15';
      ctx.fillRect(-9, -82, 18, 16);
      ctx.fillRect(-16, -24, 30, 24);
      ctx.restore();
    }
  }

  ctx.save();
  ctx.translate(cx, footY);

  // Ground contact shadow (shrinks subtly while leaping)
  if (e.grounded) {
    const shadowW = isBoss ? 36 : 24;
    ctx.fillStyle = 'rgba(2, 4, 8, 0.52)';
    ctx.fillRect(-Math.floor(shadowW / 2), -2, shadowW, 3);
  }

  ctx.scale(e.facing * charKit.scale, charKit.scale);

  // Connected skeleton coordinates (origin 0,0 at feet; hip at -32)
  const hipY = -32 + k.dropY;
  const hipX = Math.sin(k.leanAngle) * 3;
  const torsoRot = k.leanAngle * 0.72;
  const shoulderX = hipX + Math.sin(torsoRot) * 19;
  const shoulderY = hipY - Math.cos(torsoRot) * 19;
  const neckX = hipX + Math.sin(torsoRot) * 23;
  const neckY = hipY - Math.cos(torsoRot) * 23;

  // 1. Connected 3-segment tattered dark cloak / mantle flowing from shoulder
  let capeX = shoulderX - 6;
  let capeY = shoulderY - 1;
  const segs = [charKit.capeSeg0, charKit.capeSeg1, charKit.capeSeg2];
  for (let i = 0; i < segs.length; i++) {
    const wave = Math.sin(time * (4.2 + k.walkWeight * 6 + k.attackWeight * 9) - i * 1.15);
    const ang = k.capeLift + wave * (0.08 + k.walkWeight * 0.14 + k.attackWeight * 0.16) + i * 0.12;
    drawPart(ctx, segs[i], capeX, capeY, ang, flash);
    const step = segs[i].h - 5;
    capeX -= Math.sin(ang) * step;
    capeY += Math.cos(ang) * step;
  }

  // 2. Back Arm
  const bArmX = shoulderX - 4;
  const bArmY = shoulderY + 2;
  drawPart(ctx, charKit.upperArm, bArmX, bArmY, k.armLAngle, flash);
  const bElbX = bArmX - Math.sin(k.armLAngle) * 10;
  const bElbY = bArmY + Math.cos(k.armLAngle) * 10;
  drawPart(ctx, charKit.forearm, bElbX, bElbY, k.armLAngle + k.elbowLAngle, flash);

  // 3. Back Leg (hip -> knee -> shin/boot)
  const bHipX = hipX - 3;
  drawPart(ctx, charKit.thigh, bHipX, hipY, k.hipRAngle, flash);
  const bKneeX = bHipX - Math.sin(k.hipRAngle) * 13;
  const bKneeY = hipY + Math.cos(k.hipRAngle) * 13;
  drawPart(ctx, charKit.shin, bKneeX, bKneeY, k.hipRAngle + k.kneeRAngle, flash);

  // 4. Armored Torso + Tassets
  drawPart(ctx, charKit.torso, hipX, hipY + 3, torsoRot, flash);

  // 5. Front Leg
  const fHipX = hipX + 3;
  drawPart(ctx, charKit.thigh, fHipX, hipY, k.hipLAngle, flash);
  const fKneeX = fHipX - Math.sin(k.hipLAngle) * 13;
  const fKneeY = hipY + Math.cos(k.hipLAngle) * 13;
  drawPart(ctx, charKit.shin, fKneeX, fKneeY, k.hipLAngle + k.kneeLAngle, flash);

  // 6. Connected Gothic Helm / Hooded Crown
  drawPart(
    ctx,
    isWindup ? charKit.headWindup : charKit.head,
    neckX,
    neckY + 2,
    torsoRot * 0.45,
    flash
  );

  // 7. Broad Gothic Shoulder Pauldron connected over upper arm
  drawPart(ctx, charKit.pauldron, shoulderX + 2, shoulderY + 1, torsoRot * 0.7, flash);

  // 8. Front Weapon Arm + Ceremonial Weapon / Halberd
  const fArmX = shoulderX + 4;
  const fArmY = shoulderY + 2;
  drawPart(ctx, charKit.upperArm, fArmX, fArmY, k.armRAngle, flash);
  const fElbX = fArmX - Math.sin(k.armRAngle) * 10;
  const fElbY = fArmY + Math.cos(k.armRAngle) * 10;
  const fForeAng = k.armRAngle + k.elbowRAngle;
  drawPart(ctx, charKit.forearm, fElbX, fElbY, fForeAng, flash);

  const handX = fElbX - Math.sin(fForeAng) * 10;
  const handY = fElbY + Math.cos(fForeAng) * 10;
  const wRot = fForeAng + k.weaponExtraAngle;
  drawPart(
    ctx,
    isWindup || isAttack ? charKit.weaponWindup : charKit.weapon,
    handX,
    handY,
    wRot,
    flash
  );

  // Tapered Dead Cells-style crescent slash ribbon + spark streak during strikes
  if (isAttack && (!isBoss || pattern !== 'leap_slam')) {
    const totalDur = isBoss ? (pattern === 'dash_slash' ? 0.3 : 0.22) : 0.19;
    const t = clamp(e.stateTimer / totalDur, 0, 1);
    const prog = 1 - t;
    ctx.save();
    ctx.translate(shoulderX + 8, shoulderY + 6);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = t * 0.92;
    const arcR = isBoss ? (pattern === 'dash_slash' ? 46 : 40) : 29;
    const sweepEnd = lerp(-0.5, 1.05, Math.min(1, prog * 1.45));
    const sweepStart = sweepEnd - 1.75;
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = lerp(sweepStart, sweepEnd, f);
      const thickness = Math.sin(f * Math.PI) * (isBoss ? 5.2 : 3.8);
      const sx = Math.round(Math.cos(a) * arcR);
      const sy = Math.round(Math.sin(a) * arcR);
      ctx.fillStyle = isBoss ? '#be123c' : '#dc2626';
      ctx.fillRect(
        Math.round(sx - thickness * 0.6),
        Math.round(sy - thickness * 0.6),
        Math.max(2, Math.round(thickness * 1.25)),
        Math.max(2, Math.round(thickness * 1.25))
      );
      if (f > 0.3) {
        ctx.fillStyle = isBoss ? '#fde047' : '#fca5a5';
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
      if (f > 0.72) {
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
    ctx.restore();
  }

  // Intense blade-edge glint during pulled-back charge or tension windup
  if (isWindup || isCharging) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = isWindup
      ? 0.6 + Math.sin(time * 28) * 0.32
      : 0.35 + Math.sin(time * 16) * 0.16;
    const bladeDist = isBoss ? 36 : 24;
    const glowX = handX + Math.sin(wRot) * bladeDist;
    const glowY = handY - Math.cos(wRot) * bladeDist;
    ctx.fillStyle = isBoss ? '#f43f5e' : '#f59e0b';
    ctx.fillRect(Math.round(glowX) - 3, Math.round(glowY) - 3, 6, 6);
    if (isWindup) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(Math.round(glowX) - 1, Math.round(glowY) - 1, 3, 3);
      ctx.fillRect(Math.round(glowX) - 6, Math.round(glowY), 12, 1);
      ctx.fillRect(Math.round(glowX), Math.round(glowY) - 6, 1, 12);
    }
    ctx.restore();
  }

  ctx.restore();

  if (!e.isBoss && e.hp < e.maxHp) {
    drawEnemyHpBar(ctx, cx, footY - 68, e);
  }
}

function drawEnemyHpBar(ctx: CanvasRenderingContext2D, cx: number, by: number, e: Enemy) {
  const bw = 22;
  const bx = cx - 11;
  ctx.fillStyle = '#070a0f';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
  ctx.fillStyle = '#3f1219';
  ctx.fillRect(bx, by, bw, 2);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(bx, by, Math.max(1, Math.round(bw * Math.max(0, e.hp / e.maxHp))), 2);
}
