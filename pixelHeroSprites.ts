import { CharacterId } from './types';

export interface BakedSpritePart {
  base: HTMLCanvasElement;
  warmLeft: HTMLCanvasElement;
  warmRight: HTMLCanvasElement;
  w: number;
  h: number;
  pivotX: number;
  pivotY: number;
}

export interface CharacterSpriteKit {
  id: CharacterId;
  scale: number;
  torso: BakedSpritePart;
  head: BakedSpritePart;
  thigh: BakedSpritePart;
  shin: BakedSpritePart;
  upperArm: BakedSpritePart;
  forearm: BakedSpritePart;
  forearmOffhand: BakedSpritePart;
  weapon: BakedSpritePart;
  capeSeg0: BakedSpritePart;
  capeSeg1: BakedSpritePart;
  capeSeg2: BakedSpritePart;
  shield?: BakedSpritePart;
  crowBody?: BakedSpritePart;
  crowWing?: BakedSpritePart;
  pauldron?: BakedSpritePart;
  dispose: () => void;
}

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

function hash2(x: number, y: number, seed = 17): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

class PixelBuffer {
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
    const idx = (iy * this.w + ix) * 4;
    this.data[idx + 3] = 0;
    this.glowMask[iy * this.w + ix] = 0;
  }

  public isOpaque(x: number, y: number): boolean {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return false;
    return this.data[(y * this.w + x) * 4 + 3] > 0;
  }

  public ditherShade(
    x: number,
    y: number,
    ramp: string[],
    lightVal: number,
    noiseAmp = 0.08
  ) {
    const n = (hash2(x, y, 31) - 0.5) * noiseAmp;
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
    ramp: string[],
    lightDirX = -0.35,
    lightDirY = -0.65
  ) {
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 <= 1) {
          const nz = Math.sqrt(Math.max(0, 1 - d2));
          const ndotl = nx * lightDirX + ny * lightDirY + nz * 0.68;
          this.ditherShade(x, y, ramp, 0.28 + ndotl * 0.65);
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
    ramp: string[]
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
          const light = 0.25 + (-nx * 0.35 - ny * 0.55 + nz * 0.72) * 0.62;
          this.ditherShade(x, y, ramp, light);
        }
      }
    }
  }

  public bake(pivotX: number, pivotY: number, outlineHex = '#070a0f'): BakedSpritePart {
    const base = document.createElement('canvas');
    base.width = this.w;
    base.height = this.h;
    const bCtx = base.getContext('2d')!;
    const outImg = bCtx.createImageData(this.w, this.h);
    const out = outImg.data;
    out.set(this.data);

    const [or, og, ob] = hexToRgb(outlineHex);

    // Subtle cool gothic ambient tint + 1px dark outline around non-transparent silhouette
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const idx = (y * this.w + x) * 4;
        if (this.data[idx + 3] > 0) {
          if (this.glowMask[y * this.w + x] === 0) {
            // Subtle cool gothic shadow/highlight integration
            const isTop = !this.isOpaque(x, y - 1);
            const isBottom = !this.isOpaque(x, y + 1);
            if (isTop) {
              out[idx] = Math.min(255, out[idx] + 12);
              out[idx + 1] = Math.min(255, out[idx + 1] + 20);
              out[idx + 2] = Math.min(255, out[idx + 2] + 34);
            } else if (isBottom) {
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
        }
      }
    }
    bCtx.putImageData(outImg, 0, 0);

    // Precompute Warm Candle Rim-Light Masks (left-facing & right-facing edges!)
    const makeRim = (dir: -1 | 1) => {
      const c = document.createElement('canvas');
      c.width = this.w;
      c.height = this.h;
      const rCtx = c.getContext('2d')!;
      const rimImg = rCtx.createImageData(this.w, this.h);
      const rData = rimImg.data;
      for (let y = 1; y < this.h - 1; y++) {
        for (let x = 1; x < this.w - 1; x++) {
          if (!this.isOpaque(x, y)) continue;
          const idx = (y * this.w + x) * 4;
          const edge1 = !this.isOpaque(x + dir, y);
          const edge2 = !this.isOpaque(x + dir * 2, y);
          if (edge1) {
            rData[idx] = 255;
            rData[idx + 1] = 205;
            rData[idx + 2] = 105;
            rData[idx + 3] = 225;
          } else if (edge2 && (BAYER_4X4[y & 3][x & 3] & 1) === 0) {
            rData[idx] = 249;
            rData[idx + 1] = 128;
            rData[idx + 2] = 36;
            rData[idx + 3] = 140;
          }
        }
      }
      rCtx.putImageData(rimImg, 0, 0);
      return c;
    };

    return {
      base,
      warmLeft: makeRim(-1),
      warmRight: makeRim(1),
      w: this.w,
      h: this.h,
      pivotX,
      pivotY,
    };
  }
}

function buildLimbPart(
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  ramp: string[],
  pivotX: number,
  pivotY: number,
  decorate?: (pb: PixelBuffer) => void
): BakedSpritePart {
  const pb = new PixelBuffer(w, h);
  pb.fillCapsule(x0, y0, x1, y1, radius, ramp);
  if (decorate) decorate(pb);
  return pb.bake(pivotX, pivotY);
}

function buildCapeSegment(w: number, h: number, outerRamp: string[], innerRamp: string[], tattered = true): BakedSpritePart {
  const pb = new PixelBuffer(w, h);
  for (let y = 2; y < h - 2; y++) {
    const t = y / (h - 2);
    const halfW = (w * 0.24) + t * (w * 0.2);
    const cx = w * 0.5;
    for (let x = Math.floor(cx - halfW); x <= Math.ceil(cx + halfW); x++) {
      // Jagged frayed hem & authentic gothic moth-holes!
      if (tattered && y > h - 7 && hash2(x, 0, 91) > 1 - (y - (h - 7)) * 0.22) continue;
      if (tattered && y > 6 && y < h - 5 && hash2(Math.floor(x / 2), Math.floor(y / 2), 44) > 0.945) continue;
      const fold = Math.sin(x * 0.7 + y * 0.25) * 0.22;
      const edge = Math.abs(x - cx) / halfW;
      const useInner = edge < 0.55;
      pb.ditherShade(x, y, useInner ? innerRamp : outerRamp, 0.45 + fold - t * 0.22);
    }
  }
  return pb.bake(w * 0.5, 2);
}

// ============================================================
// 1. MYCEL — High-Density Mossy Spore Knight
// ============================================================
function createMycelSprites(): CharacterSpriteKit {
  const mossRamp = ['#1a2e05', '#2e4d0a', '#4d7c0f', '#72ab1a', '#9be22d'];
  const stemRamp = ['#3b4757', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0'];
  const woodRamp = ['#211309', '#422813', '#6b4322', '#8f5e34', '#b07b4c'];
  const tunicRamp = ['#1f2d14', '#334d1d', '#4d702a', '#689138'];

  // Head + Huge Rugged Mossy Mushroom Cap (54x44)
  const headPb = new PixelBuffer(54, 44);
  // Shadowed pale stem face underneath
  headPb.fillEllipse(27, 32, 9, 9, ['#18202c', '#3b4759', '#6b7b91', '#9fb0c4'], -0.2, -0.4);
  // Deep shadow cast by cap onto forehead
  for (let y = 23; y <= 29; y++) {
    for (let x = 19; x <= 35; x++) {
      if (headPb.isOpaque(x, y)) headPb.set(x, y, y < 27 ? '#11161f' : '#263140');
    }
  }
  // Vertical bark/gill cheek striations
  headPb.set(21, 34, '#252f3d');
  headPb.set(21, 35, '#252f3d');
  headPb.set(33, 34, '#252f3d');
  headPb.set(33, 35, '#252f3d');
  // Large glowing oval cyan eyes!
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -1; dx <= 2; dx++) {
      if (Math.abs(dy) === 2 && Math.abs(dx) === 2) continue;
      headPb.set(26 + dx, 31 + dy, dx === 0 && Math.abs(dy) <= 1 ? '#ecfeff' : '#22d3ee', true);
      headPb.set(32 + dx, 31 + dy, dx === 0 && Math.abs(dy) <= 1 ? '#ecfeff' : '#22d3ee', true);
    }
  }

  // Organic conical rugged mushroom cap (y = 3..28)
  for (let y = 3; y <= 27; y++) {
    const t = (y - 3) / 24;
    const halfW = 3 + Math.pow(t, 0.78) * 22;
    const wave = Math.sin(t * 7) * 1.1;
    for (let x = Math.floor(27 - halfW); x <= Math.ceil(27 + halfW); x++) {
      const dx = (x - 27) / halfW;
      // Wavy organic skirt overhang along bottom edge
      if (y > 23 && hash2(x, y, 12) + Math.sin(x * 0.6) * 0.25 > 0.88 - (y - 23) * 0.15) continue;
      const ridge = Math.sin(x * 0.55 + y * 0.35) * 0.14;
      const light = 0.52 - dx * 0.28 - t * 0.25 + ridge + wave * 0.04;
      headPb.ditherShade(x, y, mossRamp, light, 0.14);
    }
  }
  // Underside pale ribbed gills
  for (let x = 10; x <= 44; x++) {
    const dist = Math.abs(x - 27) / 18;
    if (dist < 1) {
      const gillY = 26 + Math.round((1 - dist) * 2);
      headPb.set(x, gillY, x % 2 === 0 ? '#748f5c' : '#3d522b');
      headPb.set(x, gillY + 1, '#263619');
    }
  }
  // Raised organic mossy warts + glowing bioluminescent cyan spots/crystals
  const cyanSpots: Array<[number, number, number]> = [
    [27, 8, 2],
    [18, 15, 2],
    [35, 13, 2],
    [12, 22, 2],
    [40, 21, 2],
    [24, 19, 1],
  ];
  for (const [sx, sy, sr] of cyanSpots) {
    for (let dy = -sr; dy <= sr; dy++) {
      for (let dx = -sr; dx <= sr; dx++) {
        if (dx * dx + dy * dy <= sr * sr + 0.5) {
          const core = dx === 0 && dy === 0;
          headPb.set(sx + dx, sy + dy, core ? '#ffffff' : Math.abs(dx) + Math.abs(dy) <= 1 ? '#67e8f9' : '#06b6d4', true);
        }
      }
    }
  }
  const head = headPb.bake(27, 38);

  // Torso: Olive tattered tunic + mossy neck scarf + crossed leather straps + cyan chest crystal (32x34)
  const torsoPb = new PixelBuffer(32, 34);
  for (let y = 7; y <= 31; y++) {
    const t = (y - 7) / 24;
    const hw = 7 + (t > 0.65 ? (t - 0.65) * 14 : 0);
    for (let x = Math.floor(16 - hw); x <= Math.ceil(16 + hw); x++) {
      if (y > 27 && hash2(x, 0, 55) > 0.72) continue; // frayed tunic hem
      const fold = Math.sin(x * 0.8 + y * 0.2) * 0.16;
      torsoPb.ditherShade(x, y, tunicRamp, 0.48 - (x - 16) * 0.03 + fold);
    }
  }
  // Crossed leather chest straps
  for (let i = 0; i < 16; i++) {
    torsoPb.set(10 + i * 0.75, 11 + i * 0.8, '#5c3c22');
    torsoPb.set(22 - i * 0.75, 11 + i * 0.8, '#452b16');
  }
  // Belt + glowing cyan crystal medallion
  for (let x = 9; x <= 23; x++) {
    torsoPb.ditherShade(x, 21, woodRamp, 0.45);
    torsoPb.ditherShade(x, 22, woodRamp, 0.35);
  }
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) <= 2) {
        torsoPb.set(17 + dx, 21 + dy, dx === 0 && dy === 0 ? '#ecfeff' : '#22d3ee', true);
      }
    }
  }
  // Lush tattered mossy neck scarf with folds
  torsoPb.fillEllipse(16, 8, 9, 4, mossRamp, -0.3, -0.7);
  const torso = torsoPb.bake(16, 30);

  // Bark pauldron with thorns + cyan crystal
  const paulPb = new PixelBuffer(20, 18);
  paulPb.fillEllipse(10, 10, 7, 5, woodRamp, -0.3, -0.6);
  // Bark spikes/thorns
  paulPb.set(7, 4, '#8f5e34');
  paulPb.set(7, 3, '#b07b4c');
  paulPb.set(13, 5, '#8f5e34');
  paulPb.set(14, 4, '#b07b4c');
  paulPb.set(10, 8, '#ecfeff', true);
  paulPb.set(11, 8, '#22d3ee', true);
  paulPb.set(10, 9, '#06b6d4', true);
  const pauldron = paulPb.bake(10, 10);

  // Round cracked wooden shield with pulsing cyan core
  const shPb = new PixelBuffer(26, 26);
  for (let y = 2; y < 24; y++) {
    for (let x = 2; x < 24; x++) {
      const dx = x - 13;
      const dy = y - 13;
      const d = Math.hypot(dx, dy);
      if (d <= 10.2) {
        if (d > 8.4) {
          shPb.ditherShade(x, y, ['#1e2530', '#3d495c', '#697a94'], 0.5 - dx * 0.05);
        } else if (dy < -1) {
          shPb.ditherShade(x, y, mossRamp, 0.55 - dx * 0.04);
        } else {
          const crack = (x === 9 && y > 13 && y < 20) || (y === 16 && x > 14 && x < 20);
          if (crack) shPb.set(x, y, '#140b04');
          else shPb.ditherShade(x, y, woodRamp, 0.5 - dx * 0.04 + (x % 3 === 0 ? -0.1 : 0.05));
        }
      }
    }
  }
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) <= 2) {
        shPb.set(13 + dx, 13 + dy, dx === 0 && dy === 0 ? '#ffffff' : '#22d3ee', true);
      }
    }
  }
  const shield = shPb.bake(13, 13);

  // Rustic gnarled wooden mace with glowing cyan crystal tips
  const wPb = new PixelBuffer(22, 46);
  // Twisted wood shaft
  for (let y = 14; y < 43; y++) {
    const off = Math.round(Math.sin(y * 0.35) * 0.9);
    for (let dx = -1; dx <= 2; dx++) {
      wPb.ditherShade(11 + off + dx, y, woodRamp, 0.55 - dx * 0.16);
    }
  }
  // Gnarled wooden mace head
  wPb.fillEllipse(11, 13, 5, 6, woodRamp, -0.35, -0.5);
  // Sharp glowing cyan crystal spikes protruding from tip & sides
  const tips: Array<[number, number, number, number]> = [
    [11, 4, 2, 5],
    [5, 11, 3, 2],
    [17, 12, 3, 2],
    [11, 18, 2, 2],
  ];
  for (const [cx, cy, rx, ry] of tips) {
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        if (Math.abs(dx) / rx + Math.abs(dy) / ry <= 1.1) {
          wPb.set(cx + dx, cy + dy, dx === 0 && dy === 0 ? '#ffffff' : '#22d3ee', true);
        }
      }
    }
  }
  const weapon = wPb.bake(11, 38);

  const thigh = buildLimbPart(14, 20, 7, 3, 7, 15, 3.6, ['#1e252e', '#323e4d', '#4d5f75'], 7, 3);
  const shin = buildLimbPart(16, 22, 8, 3, 8, 17, 3.4, stemRamp, 8, 3, (pb) => {
    // Mossy green knee pad + stone boot
    pb.fillEllipse(9, 5, 3.5, 2.5, mossRamp);
    pb.fillEllipse(9, 18, 4.5, 2.4, ['#26303d', '#435369', '#647894']);
  });
  const upperArm = buildLimbPart(12, 16, 6, 3, 6, 12, 2.8, tunicRamp, 6, 3);
  const forearm = buildLimbPart(12, 16, 6, 3, 6, 12, 2.6, woodRamp, 6, 3);

  return {
    id: 'mushroom',
    scale: 0.94,
    torso,
    head,
    thigh,
    shin,
    upperArm,
    forearm,
    forearmOffhand: forearm,
    weapon,
    capeSeg0: buildCapeSegment(14, 16, mossRamp, tunicRamp, true),
    capeSeg1: buildCapeSegment(12, 14, mossRamp, tunicRamp, true),
    capeSeg2: buildCapeSegment(10, 12, mossRamp, tunicRamp, true),
    shield,
    pauldron,
    dispose: () => {},
  };
}

// ============================================================
// 2. CORVUS — High-Density Hooded Crow & Maul Warrior
// ============================================================
function createCorvusSprites(): CharacterSpriteKit {
  const skinRamp = ['#382319', '#5c3c2c', '#825844', '#a67760', '#c2937b'];
  const hoodRamp = ['#0b0e14', '#181d27', '#272f3d', '#3a4456'];
  const wrapRamp = ['#232126', '#3d3a42', '#5b5661', '#787380'];
  const ironRamp = ['#12161f', '#272f3d', '#475469', '#70829e', '#a1b2cc'];

  // Pointed ragged hood with dark shadowed face + glowing green-yellow eyes (32x34)
  const headPb = new PixelBuffer(32, 34);
  for (let y = 3; y <= 28; y++) {
    const t = (y - 3) / 25;
    const hw = y < 12 ? 1 + (y - 3) * 0.95 : 9.5 + (t - 0.36) * 5;
    const peakShift = y < 10 ? -Math.round((10 - y) * 0.45) : 0;
    for (let x = Math.floor(16 + peakShift - hw); x <= Math.ceil(16 + peakShift + hw); x++) {
      if (y > 23 && hash2(x, 0, 77) > 0.72) continue; // torn jagged hood hem
      const fold = Math.sin(x * 0.6 + y * 0.3) * 0.16;
      headPb.ditherShade(x, y, hoodRamp, 0.52 - (x - 16) * 0.04 + fold);
    }
  }
  // Pitch-black hood shadow cavity on front face
  for (let y = 13; y <= 25; y++) {
    for (let x = 14; x <= 24; x++) {
      if (Math.hypot((x - 19) / 5.2, (y - 19) / 6.2) <= 1) {
        headPb.set(x, y, y > 22 ? '#5c3c2c' : '#050608');
      }
    }
  }
  // Two sharp glowing yellow-green eyes!
  headPb.set(16, 18, '#bef264', true);
  headPb.set(17, 18, '#ecfccb', true);
  headPb.set(21, 18, '#ecfccb', true);
  headPb.set(22, 18, '#bef264', true);
  const head = headPb.bake(16, 27);

  // Bare muscular scarred torso + belt + bird skull charm + tattered kilt strips (30x34)
  const torsoPb = new PixelBuffer(30, 34);
  for (let y = 3; y <= 20; y++) {
    const t = (y - 3) / 17;
    const hw = 7.8 - t * 1.4;
    for (let x = Math.floor(15 - hw); x <= Math.ceil(15 + hw); x++) {
      const pec = y < 12 ? Math.sin((x - 15) * 0.45) * 0.12 : 0;
      const abs = y >= 12 && Math.abs(x - 15) <= 3 && y % 3 === 0 ? -0.18 : 0;
      torsoPb.ditherShade(x, y, skinRamp, 0.58 - (x - 15) * 0.05 + pec + abs);
    }
  }
  // Battle scars across chest
  for (let i = 0; i < 7; i++) {
    torsoPb.set(11 + i, 8 + Math.floor(i * 0.5), '#4a2b1d');
    torsoPb.set(16 + Math.floor(i * 0.6), 11 + Math.floor(i * 0.5), '#4a2b1d');
  }
  // Belt + iron buckle + tattered skirt + hanging bird skull!
  for (let y = 19; y <= 31; y++) {
    const hw = 7 + (y > 22 ? (y - 22) * 0.45 : 0);
    for (let x = Math.floor(15 - hw); x <= Math.ceil(15 + hw); x++) {
      if (y > 26 && hash2(x, 0, 19) > 0.66) continue;
      if (y <= 21) {
        torsoPb.ditherShade(x, y, ['#211a16', '#3d3028', '#59473b'], 0.5);
      } else {
        torsoPb.ditherShade(x, y, hoodRamp, 0.45 - (x - 15) * 0.04);
      }
    }
  }
  // Square iron buckle
  for (let y = 19; y <= 22; y++) {
    torsoPb.set(14, y, '#8596ad');
    torsoPb.set(18, y, '#8596ad');
  }
  torsoPb.set(15, 19, '#8596ad');
  torsoPb.set(16, 19, '#8596ad');
  torsoPb.set(17, 19, '#8596ad');
  // Hanging realistic shaded bird skull on belt!
  torsoPb.fillEllipse(20, 24, 2.5, 2.3, ['#6e695e', '#b5ae9e', '#ebe6da']);
  torsoPb.set(19, 24, '#090b0f');
  torsoPb.set(21, 24, '#090b0f');
  torsoPb.set(20, 27, '#d6d0c2');
  torsoPb.set(20, 28, '#b5ae9e');
  torsoPb.set(21, 29, '#8a8478');
  const torso = torsoPb.bake(15, 21);

  // Perched Black Crow with layered feathers & green eyes (22x18) + animated wing (14x10)
  const crowPb = new PixelBuffer(22, 18);
  crowPb.fillEllipse(10, 10, 5.5, 4.2, ['#090b10', '#161b26', '#2a3345', '#3e4a61']);
  // Tail feathers
  for (let i = 0; i < 6; i++) {
    crowPb.set(4 - Math.floor(i * 0.5), 11 + Math.floor(i * 0.5), i % 2 === 0 ? '#181e29' : '#0c0f16');
    crowPb.set(5 - Math.floor(i * 0.5), 12 + Math.floor(i * 0.5), '#0c0f16');
  }
  // Head & sharp beak
  crowPb.fillEllipse(13, 6, 3.2, 3.0, ['#0c0f16', '#1e2533', '#364157']);
  crowPb.set(16, 6, '#4b576e');
  crowPb.set(17, 6, '#64748b');
  crowPb.set(18, 7, '#334155');
  crowPb.set(14, 5, '#bef264', true);
  crowPb.set(13, 5, '#ecfccb', true);
  const crowBody = crowPb.bake(10, 13);

  const cwPb = new PixelBuffer(14, 10);
  cwPb.fillEllipse(7, 5, 5, 2.5, ['#0b0e14', '#1c2330', '#313d52']);
  cwPb.set(3, 6, '#3f4d66');
  cwPb.set(6, 7, '#263040');
  const crowWing = cwPb.bake(10, 5);

  // Colossal Battle-Scarred Iron Warhammer (32x66)
  const wPb = new PixelBuffer(32, 66);
  // Long shaft with rustic cloth wrap bindings
  for (let y = 12; y < 63; y++) {
    for (let dx = -1; dx <= 2; dx++) {
      const wrapped = y % 7 < 3;
      wPb.ditherShade(15 + dx, y, wrapped ? wrapRamp : ironRamp, 0.5 - dx * 0.15);
    }
  }
  // Massive double-headed beveled hammer block (y = 4..20, x = 4..27)
  for (let y = 4; y <= 19; y++) {
    for (let x = 4; x <= 27; x++) {
      const isEdge = x < 7 || x > 24 || y === 4 || y === 19;
      const notch = (x === 9 && y < 7) || (x === 22 && y > 16) || (y === 11 && x > 18 && x < 24);
      if (notch) {
        wPb.set(x, y, '#0a0d12');
      } else {
        const light = 0.55 - (y - 4) * 0.025 - (x - 16) * 0.015 + (isEdge ? 0.18 : 0);
        wPb.ditherShade(x, y, ironRamp, light);
      }
    }
  }
  // Center haft spike
  wPb.set(15, 2, '#94a3b8');
  wPb.set(16, 2, '#cbd5e1');
  wPb.set(15, 3, '#64748b');
  wPb.set(16, 3, '#94a3b8');
  const weapon = wPb.bake(16, 52);

  // Baggy dark trousers + wrapped bandages on forearms & shins
  const thigh = buildLimbPart(16, 21, 8, 3, 8, 16, 4.5, hoodRamp, 8, 3);
  const shin = buildLimbPart(15, 23, 7.5, 3, 7.5, 18, 3.3, wrapRamp, 7.5, 3, (pb) => {
    for (let y = 5; y <= 16; y += 3) {
      pb.set(6, y, '#232126');
      pb.set(7, y + 1, '#232126');
      pb.set(8, y + 1, '#232126');
    }
    pb.fillEllipse(9, 20, 4.4, 2.1, skinRamp);
  });
  const upperArm = buildLimbPart(12, 17, 6, 3, 6, 13, 3.0, skinRamp, 6, 3, (pb) => {
    for (let x = 3; x <= 9; x++) pb.set(x, 7, '#2a221d');
  });
  const forearm = buildLimbPart(13, 17, 6.5, 3, 6.5, 13, 3.0, wrapRamp, 6.5, 3, (pb) => {
    for (let y = 4; y <= 12; y += 3) {
      pb.set(5, y, '#1e1c21');
      pb.set(7, y + 1, '#1e1c21');
    }
  });

  return {
    id: 'crow',
    scale: 1.0,
    torso,
    head,
    thigh,
    shin,
    upperArm,
    forearm,
    forearmOffhand: forearm,
    weapon,
    capeSeg0: buildCapeSegment(22, 20, hoodRamp, ['#12151c', '#1d222d', '#2b3242'], true),
    capeSeg1: buildCapeSegment(24, 20, hoodRamp, ['#12151c', '#1d222d', '#2b3242'], true),
    capeSeg2: buildCapeSegment(26, 20, hoodRamp, ['#12151c', '#1d222d', '#2b3242'], true),
    crowBody,
    crowWing,
    dispose: () => {},
  };
}

// ============================================================
// 3. KAELEN — High-Density Corinthian Spartan Warrior
// ============================================================
function createKaelenSprites(): CharacterSpriteKit {
  const skinRamp = ['#422719', '#6b422d', '#966147', '#bd8264', '#d69d7e'];
  const helmMetalRamp = ['#151a24', '#2c3545', '#4c5a73', '#7587a6', '#b0c2de'];
  const plumeRamp = ['#450a0a', '#7f1d1d', '#b91c1c', '#ef4444', '#fca5a5'];
  const cloakRamp = ['#141820', '#242b38', '#384254', '#4e5b73'];
  const pterugesRamp = ['#635e54', '#9e9788', '#ccc6b8', '#ebe6da'];

  // Corinthian Helm with aged metal texture + T-visor + voluminous textured crimson crest (34x38)
  const headPb = new PixelBuffer(34, 38);
  // Voluminous sweeping crimson horsehair crest (y = 2..15)
  for (let y = 2; y <= 16; y++) {
    for (let x = 5; x <= 28; x++) {
      const dx = (x - 16) / 11;
      const dy = (y - 10) / 8;
      if (dx * dx + dy * dy <= 1.0 && !(x > 21 && y > 13)) {
        const bristle = hash2(x, y * 2, 13) * 0.28 + Math.sin(x * 0.9) * 0.1;
        headPb.ditherShade(x, y, plumeRamp, 0.55 - dy * 0.3 + bristle);
      }
    }
  }
  // Trailing crest tail at back
  for (let y = 9; y <= 21; y++) {
    for (let x = 4; x <= 10; x++) {
      if (x + (y - 9) * 0.35 < 11) {
        headPb.ditherShade(x, y, plumeRamp, 0.45 - (y - 9) * 0.03);
      }
    }
  }
  // Gray hood/cloth neck drape behind helm
  for (let y = 21; y <= 34; y++) {
    for (let x = 7; x <= 17; x++) {
      headPb.ditherShade(x, y, cloakRamp, 0.42 - (y - 21) * 0.02);
    }
  }
  // Forged aged iron Corinthian dome + cheek guards
  headPb.fillEllipse(18, 23, 8.5, 9.5, helmMetalRamp, -0.4, -0.55);
  // Dark T-shaped visor opening + subtle eye glint
  for (let y = 21; y <= 29; y++) {
    for (let x = 18; x <= 25; x++) {
      if (y <= 24 || x === 21 || x === 22) {
        headPb.set(x, y, '#07090d');
      }
    }
  }
  headPb.set(20, 23, '#f8fafc', true);
  headPb.set(23, 23, '#fef3c7', true);
  // Nasal guard bar
  headPb.set(21, 21, '#7587a6');
  headPb.set(21, 22, '#4c5a73');
  const head = headPb.bake(18, 33);

  // Muscular bronzed torso + pinned cloak shoulder + tribal tattoo + ornate belt + pteruges (32x36)
  const torsoPb = new PixelBuffer(32, 36);
  for (let y = 3; y <= 21; y++) {
    const t = (y - 3) / 18;
    const hw = 8.4 - t * 1.6;
    for (let x = Math.floor(16 - hw); x <= Math.ceil(16 + hw); x++) {
      const pec = y < 12 ? Math.sin((x - 16) * 0.45) * 0.14 : 0;
      const abs = y >= 12 && Math.abs(x - 16) <= 3 && y % 3 === 0 ? -0.2 : 0;
      torsoPb.ditherShade(x, y, skinRamp, 0.56 - (x - 16) * 0.045 + pec + abs);
    }
  }
  // Black tribal tattoo swirling on left/rear shoulder & upper chest
  const tatPts: Array<[number, number]> = [
    [9, 5], [10, 5], [11, 6], [9, 7], [10, 8], [12, 8], [11, 10], [10, 11],
  ];
  for (const [tx, ty] of tatPts) torsoPb.set(tx, ty, '#15181e');

  // Slate cloak shoulder fold pinned by round iron brooch
  for (let y = 2; y <= 10; y++) {
    for (let x = 13; x <= 24; x++) {
      if (y - 2 < (x - 12) * 0.75) {
        torsoPb.ditherShade(x, y, cloakRamp, 0.55 - (y - 2) * 0.04);
      }
    }
  }
  torsoPb.fillEllipse(16, 7, 2.2, 2.2, helmMetalRamp);
  // Ornate belt + large round medallion
  for (let y = 20; y <= 23; y++) {
    for (let x = 8; x <= 24; x++) {
      torsoPb.ditherShade(x, y, ['#242b38', '#4c5a73', '#7587a6'], 0.48);
    }
  }
  torsoPb.fillEllipse(17, 21, 3.2, 3.0, helmMetalRamp);
  // Tattered dark kilt + 3 off-white pteruges strips with diamond embroidery
  for (let y = 24; y <= 33; y++) {
    for (let x = 8; x <= 24; x++) {
      if (y > 29 && hash2(x, 0, 61) > 0.7) continue;
      torsoPb.ditherShade(x, y, cloakRamp, 0.42);
    }
  }
  for (const sx of [11, 16, 21]) {
    for (let y = 24; y <= 32; y++) {
      torsoPb.ditherShade(sx, y, pterugesRamp, 0.7 - (y - 24) * 0.04);
      torsoPb.ditherShade(sx + 1, y, pterugesRamp, 0.65 - (y - 24) * 0.04);
    }
    torsoPb.set(sx, 29, '#252930');
  }
  const torso = torsoPb.bake(16, 22);

  // Heavy Broad Battle-Worn Curved War-Cleaver (26x58)
  const wPb = new PixelBuffer(26, 58);
  // Cloth-wrapped grip
  for (let y = 42; y < 54; y++) {
    wPb.ditherShade(12, y, ['#291b12', '#523624', '#7a5238'], y % 2 === 0 ? 0.65 : 0.3);
    wPb.ditherShade(13, y, ['#291b12', '#523624', '#7a5238'], y % 2 === 0 ? 0.5 : 0.25);
  }
  wPb.fillEllipse(12.5, 54, 2.5, 2.2, helmMetalRamp);
  // Broad heavy cleaver blade with chipped notches & characteristic stepped spine hook!
  for (let y = 4; y <= 41; y++) {
    const t = (41 - y) / 37;
    const frontX = 14 + Math.round(t * 7);
    let backX = 10 - (t > 0.38 && t < 0.56 ? 2 : 0);
    if (t > 0.75) backX += Math.round((t - 0.75) * 28);
    for (let x = backX; x <= frontX; x++) {
      // Battle wear notches along blade edge
      if ((y === 14 || y === 25) && x >= frontX - 1) continue;
      const isEdge = x >= frontX - 1;
      const fuller = x === 12 && y > 12 && y < 36;
      const light = fuller ? 0.15 : isEdge ? 0.92 : 0.48 + (x - backX) / Math.max(1, frontX - backX) * 0.3;
      wPb.ditherShade(x, y, helmMetalRamp, light);
    }
  }
  const weapon = wPb.bake(13, 48);

  const thigh = buildLimbPart(14, 20, 7, 3, 7, 16, 3.6, skinRamp, 7, 3);
  const shin = buildLimbPart(15, 23, 7.5, 3, 7.5, 18, 3.5, helmMetalRamp, 7.5, 3, (pb) => {
    // Strapped leather sandals & exposed toes
    pb.fillEllipse(9, 20, 4.4, 2.0, ['#4f3321', '#785036', '#bd8264']);
    pb.set(6, 18, '#3b2416');
    pb.set(9, 18, '#3b2416');
  });
  // Left upper arm carries the black tribal tattoo!
  const upperArm = buildLimbPart(12, 17, 6, 3, 6, 13, 3.0, skinRamp, 6, 3, (pb) => {
    pb.set(5, 5, '#15181e');
    pb.set(6, 6, '#15181e');
    pb.set(7, 7, '#15181e');
    pb.set(5, 8, '#15181e');
  });
  const forearm = buildLimbPart(15, 17, 7, 3, 7, 13, 3.2, helmMetalRamp, 7, 3);
  const forearmOffhand = buildLimbPart(17, 17, 7, 3, 7, 13, 3.2, helmMetalRamp, 7, 3, (pb) => {
    // Metallic bracer spike!
    pb.set(12, 8, '#9aaac2');
    pb.set(13, 8, '#cbd5e1');
    pb.set(14, 8, '#ffffff');
    pb.set(12, 9, '#4c5a73');
  });

  return {
    id: 'spartan',
    scale: 1.0,
    torso,
    head,
    thigh,
    shin,
    upperArm,
    forearm,
    forearmOffhand,
    weapon,
    capeSeg0: buildCapeSegment(22, 22, cloakRamp, ['#10141c', '#1c222e', '#2c3547'], true),
    capeSeg1: buildCapeSegment(24, 22, cloakRamp, ['#10141c', '#1c222e', '#2c3547'], true),
    capeSeg2: buildCapeSegment(28, 22, cloakRamp, ['#10141c', '#1c222e', '#2c3547'], true),
    dispose: () => {},
  };
}

// ============================================================
// 4. VESPER — High-Density Gothic Knight (Inspired directly by image_13.png!)
// ============================================================
function createVesperSprites(): CharacterSpriteKit {
  const plateRamp = ['#0d1118', '#1f2633', '#364154', '#5c6e8a', '#9bb0cc'];
  const crimsonRamp = ['#380811', '#69101f', '#9e1b30', '#cf3048', '#eb6374'];
  const goldRamp = ['#523912', '#8c6623', '#c89b44', '#f2cf7e'];

  // Gothic hooded iron helm with amber visor slit (30x32)
  const headPb = new PixelBuffer(30, 32);
  headPb.fillEllipse(15, 16, 8.5, 9.5, plateRamp, -0.4, -0.6);
  // Dark shadowed hood cowl framing helm
  for (let y = 7; y <= 26; y++) {
    for (let x = 6; x <= 14; x++) {
      if (Math.hypot((x - 15) / 10, (y - 16) / 11) <= 1.05) {
        headPb.ditherShade(x, y, ['#0b0e14', '#161b24', '#262e3d'], 0.45);
      }
    }
  }
  // Gold crest trim + amber visor glow
  for (let x = 13; x <= 20; x++) headPb.set(x, 7, '#d4aa55');
  for (let x = 17; x <= 22; x++) headPb.set(x, 16, '#05070a');
  headPb.set(19, 16, '#fbbf24', true);
  headPb.set(20, 16, '#fef3c7', true);
  const head = headPb.bake(15, 26);

  // Dark steel cuirass + crimson surcoat + gold belt & pauldron trim (30x34)
  const torsoPb = new PixelBuffer(30, 34);
  for (let y = 3; y <= 23; y++) {
    const hw = 8.4 - ((y - 3) / 20) * 1.8;
    for (let x = Math.floor(15 - hw); x <= Math.ceil(15 + hw); x++) {
      const isSurcoat = Math.abs(x - 16) <= 3;
      torsoPb.ditherShade(x, y, isSurcoat ? crimsonRamp : plateRamp, 0.55 - (x - 15) * 0.04);
    }
  }
  // Gold pauldron rim & belt
  for (let x = 7; x <= 23; x++) {
    torsoPb.ditherShade(x, 21, goldRamp, 0.65);
    torsoPb.ditherShade(x, 22, goldRamp, 0.45);
  }
  // Tattered crimson tabard below belt
  for (let y = 24; y <= 32; y++) {
    for (let x = 11; x <= 21; x++) {
      if (y > 28 && hash2(x, 0, 88) > 0.68) continue;
      torsoPb.ditherShade(x, y, crimsonRamp, 0.52);
    }
  }
  const torso = torsoPb.bake(15, 22);

  // Colossal Ornate Gothic Greatsword with carved fuller & skull guard (26x66)
  const wPb = new PixelBuffer(26, 66);
  for (let y = 51; y < 63; y++) wPb.ditherShade(13, y, ['#3b2416', '#6b472b'], 0.5);
  wPb.fillEllipse(13, 63, 2.5, 2.2, goldRamp);
  for (let x = 6; x <= 20; x++) {
    wPb.ditherShade(x, 49, goldRamp, 0.65);
    wPb.ditherShade(x, 50, plateRamp, 0.5);
  }
  for (let y = 3; y <= 48; y++) {
    const t = (48 - y) / 45;
    const hw = t > 0.85 ? (1 - t) * 28 : 4.2;
    for (let x = Math.floor(13 - hw); x <= Math.ceil(13 + hw); x++) {
      const isFuller = Math.abs(x - 13) <= 1 && y > 12 && y < 44;
      const isNotch = (y === 19 || y === 31) && x >= Math.ceil(13 + hw) - 1;
      if (isNotch) continue;
      wPb.ditherShade(x, y, plateRamp, isFuller ? 0.16 : x > 13 ? 0.82 : 0.45);
    }
  }
  const weapon = wPb.bake(13, 55);

  const thigh = buildLimbPart(14, 20, 7, 3, 7, 16, 3.6, plateRamp, 7, 3);
  const shin = buildLimbPart(15, 23, 7.5, 3, 7.5, 18, 3.5, plateRamp, 7.5, 3, (pb) => {
    pb.fillEllipse(8, 5, 3.6, 2.4, goldRamp);
    pb.fillEllipse(9, 20, 4.5, 2.1, plateRamp);
  });
  const upperArm = buildLimbPart(12, 17, 6, 3, 6, 13, 3.1, plateRamp, 6, 3, (pb) => {
    pb.fillEllipse(6, 4, 4, 3, goldRamp);
  });
  const forearm = buildLimbPart(13, 17, 6.5, 3, 6.5, 13, 3.0, plateRamp, 6.5, 3);

  return {
    id: 'knight',
    scale: 1.0,
    torso,
    head,
    thigh,
    shin,
    upperArm,
    forearm,
    forearmOffhand: forearm,
    weapon,
    capeSeg0: buildCapeSegment(24, 22, ['#14121b', '#261421'], crimsonRamp, true),
    capeSeg1: buildCapeSegment(28, 22, ['#14121b', '#261421'], crimsonRamp, true),
    capeSeg2: buildCapeSegment(32, 22, ['#14121b', '#261421'], crimsonRamp, true),
    dispose: () => {},
  };
}

export function createCharacterSpriteKit(id: CharacterId): CharacterSpriteKit {
  if (id === 'mushroom') return createMycelSprites();
  if (id === 'crow') return createCorvusSprites();
  if (id === 'spartan') return createKaelenSprites();
  return createVesperSprites();
}
