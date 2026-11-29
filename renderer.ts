import { BiomeId, BiomeTheme, DEFAULT_BIOME_ID, getBiomeTheme } from './biomes';
import { createEnemySpriteKit, drawEnemyWithSprite, EnemySpriteKit } from './enemySprites';
import {
  FLOOR_Y,
  SANCTUARY_CENTER_X,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './level';
import {
  Afterimage,
  Breakable,
  Candle,
  Chest,
  Enemy,
  FloatingText,
  Particle,
  Platform,
  Player,
  Projectile,
  SlashArc,
} from './types';

export interface RenderState {
  biomeId?: BiomeId;
  time: number;
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  platforms: Platform[];
  candles: Candle[];
  chests: Chest[];
  breakables: Breakable[];
  enemies: Enemy[];
  player: Player;
  projectiles: Projectile[];
  particles: Particle[];
  afterimages: Afterimage[];
  slashArcs: SlashArc[];
  floatingTexts: FloatingText[];
  ambientMotes: Array<{ x: number; y: number; r: number; speed: number; drift: number; phase: number }>;
  interactTargetId: string | null;
}

// 1 pixel on the 640x360 pixel-art canvas = 2 world units (1280x720 world view)
export const PIXEL_W = 640;
export const PIXEL_H = 360;
const S = 0.5;

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function pHash(x: number, y: number, seed = 1337): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function makePixelCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}

function px(g: CanvasRenderingContext2D, x: number, y: number, color: string, w = 1, h = 1) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function bayerShade(x: number, y: number, ramp: readonly string[], light: number, seed = 91): string {
  const n = (pHash(x, y, seed) - 0.5) * 0.11;
  const v = Math.max(0, Math.min(0.999, light + n));
  const scaled = v * (ramp.length - 1);
  const lo = Math.floor(scaled);
  const hi = Math.min(ramp.length - 1, lo + 1);
  const frac = scaled - lo;
  const threshold = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
  return frac > threshold ? ramp[hi] : ramp[lo];
}

function outlinedBox(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline = '#070a0f'
) {
  px(g, x - 1, y - 1, outline, w + 2, h + 2);
  px(g, x, y, fill, w, h);
}

export class GameRenderer {
  private activeBiomeId: BiomeId | null = null;
  private farBgLayer: HTMLCanvasElement | null = null;
  private midBgLayer: HTMLCanvasElement | null = null;
  private worldLayer: HTMLCanvasElement | null = null;
  private lightSprite: HTMLCanvasElement | null = null;
  private angelLeftSprite: HTMLCanvasElement | null = null;
  private angelRightSprite: HTMLCanvasElement | null = null;
  private shroudedSprite: HTMLCanvasElement | null = null;
  private chestClosedSprite: HTMLCanvasElement | null = null;
  private chestOpenSprite: HTMLCanvasElement | null = null;
  private skullSprites: HTMLCanvasElement[] = [];
  private enemyKit: EnemySpriteKit | null = null;

  private ensureEnemyKit(): EnemySpriteKit {
    if (!this.enemyKit) {
      this.enemyKit = createEnemySpriteKit();
    }
    return this.enemyKit;
  }

  private ensureLightSprite(): HTMLCanvasElement {
    if (this.lightSprite) return this.lightSprite;
    const size = 128;
    const [c, g] = makePixelCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - cx, y - cy) / (size / 2);
        if (d >= 1) continue;
        const bayer = ((x & 1) * 2 + (y & 1)) * 0.032;
        const falloff = Math.pow(1 - d, 2.1);
        const alpha = Math.max(0, falloff * 0.46 - bayer * 0.2);
        if (alpha > 0.014) {
          const r = Math.round(255 - d * 68);
          const gr = Math.round(230 - d * 62);
          const b = Math.round(166 - d * 48);
          g.fillStyle = `rgba(${r},${gr},${b},${alpha.toFixed(3)})`;
          g.fillRect(x, y, 1, 1);
        }
      }
    }
    this.lightSprite = c;
    return c;
  }

  private drawOrganicPixelRoot(
    g: CanvasRenderingContext2D,
    theme: BiomeTheme,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    thickness: number,
    seed: number
  ) {
    const { rootBarkRamp, mossRamp, sporeBud } = theme.palette;
    const steps = Math.max(16, Math.floor(Math.hypot(x1 - x0, y1 - y0) * 1.35));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sway =
        Math.sin(t * Math.PI * 3.1 + seed) * (6 + thickness * 1.6) +
        Math.cos(t * 10.5 + seed * 2.1) * 2.6;
      const cx = Math.round(x0 + (x1 - x0) * t + sway * Math.sin(t * Math.PI));
      const cy = Math.round(y0 + (y1 - y0) * t);
      const r = Math.max(1, Math.round(thickness * (1 - t * 0.45)));

      // Bark thickness with dark outline & 3-tone grained bark highlight
      px(g, cx - r, cy - r, rootBarkRamp[0], r * 2 + 1, r * 2 + 1);
      px(
        g,
        cx - r + 1,
        cy - r + 1,
        rootBarkRamp[1],
        Math.max(1, r * 2 - 1),
        Math.max(1, r * 2 - 1)
      );

      if (r >= 1) {
        const grain = pHash(cx, cy, seed + 9);
        if (grain > 0.52) {
          px(g, cx - r + 1, cy - r + 1, grain > 0.84 ? mossRamp[1] : rootBarkRamp[2], 1, 1);
        }
      }

      // Secondary hanging rootlets + pale glowing spore buds
      if (i > 4 && i < steps - 4 && pHash(cx, cy, seed) > 0.85) {
        const dropLen = 8 + Math.floor(pHash(cy, cx, seed + 5) * 20);
        for (let dy = 0; dy < dropLen; dy++) {
          const rx = cx + Math.round(Math.sin(dy * 0.45 + seed) * 1.7);
          const col = dy % 4 === 0 ? rootBarkRamp[2] : rootBarkRamp[1];
          px(g, rx, cy + dy, col, 1, 1);
        }
        if (theme.props.hangingAccentType === 'spores') {
          px(g, cx, cy + dropLen, sporeBud, 1, 2);
          px(g, cx, cy + dropLen, '#c7d9eb', 1, 1);
        } else {
          px(g, cx, cy + dropLen, sporeBud, 1, 2);
        }
      }
    }
  }

  private buildAngelSprite(theme: BiomeTheme, facing: 1 | -1): HTMLCanvasElement {
    const w = 156;
    const h = 204;
    const [c, g] = makePixelCanvas(w, h);
    const [tmp, tg] = makePixelCanvas(w, h);
    const { stoneRamp, mossRamp, outline } = theme.palette;

    const cx = 78;
    const baseY = 196;

    // 1. Weathered carved stone plinth with 3D bevel, recessed panel, cracks & moss
    for (let y = baseY - 46; y < baseY; y++) {
      for (let x = cx - 36; x < cx + 36; x++) {
        const n = pHash(x, y, 71);
        if (x === cx - 36 || x === cx + 35 || y === baseY - 46 || y === baseY - 1) {
          px(tg, x, y, outline);
          continue;
        }
        let light = 0.34 - ((y - (baseY - 46)) / 46) * 0.14;
        if (y < baseY - 40) light = 0.78 - (y - (baseY - 45)) * 0.08;
        else if (y === baseY - 40) light = 0.12;
        else if (x < cx - 28) light += 0.14;
        else if (x > cx + 28) light -= 0.14;

        let col = bayerShade(x, y, stoneRamp, light, 71);
        if (y <= baseY - 42 && n > 0.72) col = mossRamp[n > 0.88 ? 2 : 1];
        px(tg, x, y, col);
      }
    }
    // Recessed carved gothic relief inside plinth
    px(tg, cx - 23, baseY - 34, outline, 46, 24);
    for (let y = baseY - 33; y < baseY - 11; y++) {
      for (let x = cx - 22; x < cx + 22; x++) {
        const isBevel = y === baseY - 33 || x === cx - 22;
        px(tg, x, y, bayerShade(x, y, stoneRamp, isBevel ? 0.55 : 0.24, 17));
      }
    }
    // Chiseled fracture running down plinth
    for (let i = 0; i < 20; i++) {
      const fx = cx - 15 + Math.round(Math.sin(i * 0.6) * 2 + i * 0.4);
      px(tg, fx, baseY - 40 + i * 2, outline, 1, 2);
    }

    // 2. Sculpted multi-tiered feathered angel wings (high-detail Bayer shading + feather barbs)
    const drawFeather = (
      fx: number,
      fy: number,
      len: number,
      ang: number,
      thickBase: number,
      tierBias: number
    ) => {
      const steps = Math.ceil(len);
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        const pxX = Math.round(fx + Math.cos(ang) * i);
        const pxY = Math.round(fy + Math.sin(ang) * i);
        const thick = Math.max(2, Math.round(thickBase * (1 - t * 0.55)));
        px(tg, pxX - 1, pxY - 1, outline, thick + 2, thick + 2);
        for (let dy = 0; dy < thick; dy++) {
          for (let dx = 0; dx < thick; dx++) {
            const featherLight = 0.24 + t * 0.42 + (1 - dy / thick) * 0.25 + tierBias;
            let col = bayerShade(pxX + dx, pxY + dy, stoneRamp, featherLight, 53);
            if (pHash(pxX + dx, pxY + dy, 311) > 0.94 && t < 0.5) {
              col = mossRamp[1];
            }
            px(tg, pxX + dx, pxY + dy, col);
          }
        }
        // Fine feather quill line
        if (i > 4 && i % 2 === 0) {
          px(tg, pxX, pxY, stoneRamp[4]);
        }
      }
    };

    // Primary tall outer wing feathers
    for (let f = 0; f < 16; f++) {
      const fy = baseY - 76 - f * 6.5;
      const fx = cx - 8 - f * 1.45;
      const len = 38 + Math.sin((f / 15) * Math.PI) * 30;
      const ang = -2.46 + f * 0.078;
      drawFeather(fx, fy, len, ang, 4.4, 0.08);
    }
    // Secondary overlapping covert feathers
    for (let f = 0; f < 11; f++) {
      const fy = baseY - 70 - f * 6.0;
      const fx = cx - 4 - f * 1.1;
      const len = 24 + f * 2.2;
      const ang = -2.18 + f * 0.095;
      drawFeather(fx, fy, len, ang, 3.8, -0.05);
    }

    // 3. Flowing chiseled stone robe with deep Bayer-dithered drapery folds
    for (let y = baseY - 130; y < baseY - 46; y++) {
      const t = (y - (baseY - 130)) / 84;
      const halfW = Math.round(11 + t * 13);
      for (let x = cx - halfW; x <= cx + halfW; x++) {
        if (x === cx - halfW || x === cx + halfW) {
          px(tg, x, y, outline);
          continue;
        }
        const nx = (x - cx) / halfW;
        const fold = Math.sin((x - cx) * 0.62 + t * 2.6) * 0.28;
        const light = 0.45 + nx * 0.2 + fold - t * 0.1;
        let col = bayerShade(x, y, stoneRamp, light, 99);
        if (t > 0.72 && pHash(x, y, 412) > 0.91) col = mossRamp[1];
        px(tg, x, y, col);
      }
    }

    // 4. Bowed stone head, sculpted veil, & weathered stone halo
    for (let dy = -12; dy <= 12; dy++) {
      for (let dx = -10; dx <= 10; dx++) {
        const d2 = (dx * dx) / 88 + (dy * dy) / 118;
        if (d2 <= 1.15 && d2 > 0.94) {
          px(tg, cx + 2 + dx, baseY - 140 + dy, outline);
        } else if (d2 <= 0.94) {
          const light = 0.5 + (dx / 10) * 0.3 - (dy / 12) * 0.2;
          px(tg, cx + 2 + dx, baseY - 140 + dy, bayerShade(dx + 20, dy + 20, stoneRamp, light, 44));
        }
      }
    }
    // Broken carved halo
    for (let a = -2.85; a < 0.9; a += 0.09) {
      if (Math.abs(a + 1.4) < 0.2) continue;
      const hx = Math.round(cx + 2 + Math.cos(a) * 16);
      const hy = Math.round(baseY - 142 + Math.sin(a) * 16);
      px(tg, hx - 1, hy - 1, outline, 3, 3);
      px(tg, hx, hy, stoneRamp[3], 2, 2);
      px(tg, hx, hy, stoneRamp[4], 1, 1);
    }

    // Folded stone arms across chest
    for (let x = cx - 7; x <= cx + 15; x++) {
      for (let y = baseY - 115; y <= baseY - 103; y++) {
        if (x === cx - 7 || x === cx + 15 || y === baseY - 115 || y === baseY - 103) {
          px(tg, x, y, outline);
        } else {
          const light = 0.72 - ((y - (baseY - 115)) / 12) * 0.45;
          px(tg, x, y, bayerShade(x, y, stoneRamp, light, 61));
        }
      }
    }

    // Entangled climbing vines & roots around plinth and wing base
    this.drawOrganicPixelRoot(tg, theme, cx - 38, baseY - 4, cx + 14, baseY - 76, 2, 31);
    this.drawOrganicPixelRoot(tg, theme, cx - 30, baseY - 22, cx - 44, baseY - 126, 1, 55);

    if (facing === -1) {
      g.translate(w, 0);
      g.scale(-1, 1);
    }
    g.drawImage(tmp, 0, 0);
    return c;
  }

  private buildShroudedStatueSprite(theme: BiomeTheme): HTMLCanvasElement {
    const w = 84;
    const h = 172;
    const [c, g] = makePixelCanvas(w, h);
    const { stoneRamp, mossRamp, outline } = theme.palette;
    const cx = 42;
    const footY = 132;

    // Stepped stone pedestal
    for (let y = footY; y < h; y++) {
      for (let x = cx - 30; x < cx + 30; x++) {
        if (x === cx - 30 || x === cx + 29 || y === footY || y === h - 1) {
          px(g, x, y, outline);
          continue;
        }
        const light = y < footY + 5 ? 0.78 : 0.34 - ((y - footY) / (h - footY)) * 0.16;
        let col = bayerShade(x, y, stoneRamp, light, 211);
        if (y < footY + 4 && pHash(x, y, 212) > 0.78) col = mossRamp[1];
        px(g, x, y, col);
      }
    }

    // Tall hooded stone mourner with deep Bayer-dithered cloth folds
    for (let y = 16; y < footY; y++) {
      const t = (y - 16) / (footY - 16);
      const halfW =
        t < 0.22 ? Math.round(3 + t * 44) : Math.round(13 + (t - 0.22) * 11);
      for (let x = cx - halfW; x <= cx + halfW; x++) {
        if (x === cx - halfW || x === cx + halfW || y === 16) {
          px(g, x, y, outline);
          continue;
        }
        if (y > 24 && y < 48 && Math.abs(x - cx) < 6) {
          px(g, x, y, '#06080d'); // deep dark hollow beneath hood
          continue;
        }
        const fold = Math.sin((x - cx) * 0.68 + t * 1.8) * 0.28;
        const light = 0.48 - Math.abs(x - cx) / (halfW * 2.2) + fold;
        px(g, x, y, bayerShade(x, y, stoneRamp, light, 303));
      }
    }

    // Carved praying hands emerging beneath shroud folds
    for (let y = 62; y < 74; y++) {
      for (let x = cx - 5; x <= cx + 5; x++) {
        px(g, x, y, bayerShade(x, y, stoneRamp, 0.72 - Math.abs(x - cx) * 0.08, 309));
      }
    }

    return c;
  }

  private buildChestSprites(theme: BiomeTheme) {
    const { outline } = theme.palette;
    const woodRamp = ['#1b120d', '#2b1d15', '#3d2a1e', '#543b2a', '#6e4f39'];
    const goldRamp = ['#4a3414', '#7d5a24', '#b08338', '#deb156', '#fae096'];
    const shroudRamp = ['#2b2a33', '#42404d', '#5c5969', '#7d798c'];

    const buildOne = (opened: boolean): HTMLCanvasElement => {
      const w = 44;
      const h = 36;
      const [c, g] = makePixelCanvas(w, h);
      const baseY = 34;

      px(g, 2, baseY, '#05070b', 40, 2);

      // Lower chest body with Bayer-dithered oak planks & brass bands
      for (let y = 16; y < baseY; y++) {
        for (let x = 4; x < w - 4; x++) {
          const isBorder = x === 4 || x === w - 5 || y === 16 || y === baseY - 1;
          const isBand = x === 9 || x === 10 || x === w - 11 || x === w - 10;
          if (isBorder) {
            px(g, x, y, outline);
            continue;
          }
          const plankLight = 0.55 - ((y - 16) / (baseY - 16)) * 0.35 + (y % 4 === 0 ? -0.15 : 0);
          if (isBand) {
            px(g, x, y, bayerShade(x, y, goldRamp, 0.68 - ((y - 16) / 18) * 0.35, 402));
          } else {
            px(g, x, y, bayerShade(x, y, woodRamp, plankLight, 401));
          }
        }
      }
      // Ornate lock escutcheon
      outlinedBox(g, 19, 17, 6, 7, '#cfa24e', outline);
      px(g, 21, 19, outline, 2, 4);
      px(g, 20, 18, '#fae096', 2, 1);

      if (!opened) {
        for (let y = 8; y < 16; y++) {
          for (let x = 3; x < w - 3; x++) {
            const isRim = y === 8 || x === 3 || x === w - 4;
            const isBand = x === 9 || x === 10 || x === w - 11 || x === w - 10;
            if (isRim) {
              px(g, x, y, outline);
              continue;
            }
            const t = (y - 8) / 8;
            px(
              g,
              x,
              y,
              bayerShade(x, y, isBand ? goldRamp : woodRamp, 0.8 - t * 0.45, 405)
            );
          }
        }
      } else {
        // Open interior shadow + raised lid
        px(g, 5, 14, '#08070b', w - 10, 3);
        px(g, 6, 14, '#e5bf70', w - 12, 1);
        for (let y = 3; y < 13; y++) {
          for (let x = 3; x < w - 3; x++) {
            const isRim = y === 3 || x === 3 || x === w - 4 || y === 12;
            const isBand = x === 9 || x === 10 || x === w - 11 || x === w - 10;
            if (isRim) {
              px(g, x, y, outline);
              continue;
            }
            if (x > 6 && x < w - 7 && y > 4 && y < 11) {
              px(g, x, y, '#0e0b12');
            } else {
              px(g, x, y, bayerShade(x, y, isBand ? goldRamp : woodRamp, 0.55, 409));
            }
          }
        }
      }

      // Tattered burial shroud strips draped over the chest
      const drapeL = [
        [7, 16, 7], [7, 17, 7], [8, 18, 6], [8, 19, 5], [9, 20, 5],
        [9, 21, 4], [10, 22, 4], [10, 23, 3], [11, 24, 3], [11, 25, 2],
        [11, 26, 2], [12, 27, 2], [12, 28, 1],
      ];
      for (const [dx, dy, dw] of drapeL) {
        for (let i = 0; i < dw; i++) {
          px(g, dx + i, dy, bayerShade(dx + i, dy, shroudRamp, i === dw - 1 ? 0.85 : 0.4, 415));
        }
      }
      const drapeR = [
        [30, 16, 6], [30, 17, 6], [31, 18, 5], [31, 19, 5], [32, 20, 4],
        [32, 21, 4], [33, 22, 3], [33, 23, 3], [34, 24, 2], [34, 25, 2],
      ];
      for (const [dx, dy, dw] of drapeR) {
        for (let i = 0; i < dw; i++) {
          px(g, dx + i, dy, bayerShade(dx + i, dy, shroudRamp, i === 0 ? 0.85 : 0.4, 416));
        }
      }

      return c;
    };

    this.chestClosedSprite = buildOne(false);
    this.chestOpenSprite = buildOne(true);
  }

  private buildSkullSprites(theme: BiomeTheme) {
    const boneRamp = ['#2a3340', '#48566b', '#6d7f99', '#99adc7'];
    const { outline } = theme.palette;

    const [s1, g1] = makePixelCanvas(16, 13);
    for (let y = 1; y < 11; y++) {
      for (let x = 2; x < 14; x++) {
        const d = Math.hypot((x - 7.5) / 4.6, (y - 5) / 4.2);
        if (d <= 1.15 && d > 0.92) px(g1, x, y, outline);
        else if (d <= 0.92) px(g1, x, y, bayerShade(x, y, boneRamp, 0.72 - (y / 11) * 0.45, 701));
      }
    }
    px(g1, 5, 5, outline, 2, 2);
    px(g1, 9, 5, outline, 2, 2);
    px(g1, 7, 7, outline, 2, 1);
    px(g1, 6, 9, '#99adc7', 1, 2);
    px(g1, 8, 9, '#99adc7', 1, 2);

    const [s2, g2] = makePixelCanvas(20, 11);
    for (let y = 2; y < 9; y++) {
      for (let x = 2; x < 18; x++) {
        if (y === 2 || y === 8 || x === 2 || x === 17) px(g2, x, y, outline);
        else px(g2, x, y, bayerShade(x, y, boneRamp, 0.65 - (y / 10) * 0.35, 702));
      }
    }
    px(g2, 5, 3, outline, 1, 4);
    px(g2, 9, 3, outline, 1, 4);
    px(g2, 13, 3, outline, 1, 4);

    this.skullSprites = [s1, s2];
  }

  private buildParallaxAndWorldLayers(platforms: Platform[], theme: BiomeTheme) {
    const pw = Math.ceil(WORLD_WIDTH * S);
    const ph = Math.ceil(WORLD_HEIGHT * S);
    const {
      voidTop,
      voidMid,
      voidBottom,
      farWallRamp,
      archTrim,
      archHighlight,
      stoneRamp,
      mossRamp,
      moonlightTint,
      bannerDark,
      bannerMid,
      bannerLight,
      bannerGold,
      outline,
    } = theme.palette;

    // --- LAYER 1: FAR BACKGROUND (Dithered ashlar stone, pointed lancet arches, moonlight shafts) ---
    const [farC, farG] = makePixelCanvas(pw, ph);
    const bgGrad = farG.createLinearGradient(0, 0, 0, ph);
    bgGrad.addColorStop(0, voidTop);
    bgGrad.addColorStop(0.55, voidMid);
    bgGrad.addColorStop(1, voidBottom);
    farG.fillStyle = bgGrad;
    farG.fillRect(0, 0, pw, ph);

    const floorPxY = Math.round(FLOOR_Y * S);
    for (let y = 16; y < floorPxY; y += 14) {
      const off = ((y / 14) % 2) * 16;
      for (let x = 0; x < pw; x += 32) {
        const n = pHash(x, y, 17);
        const shade = n > 0.72 ? farWallRamp[2] : n < 0.22 ? farWallRamp[0] : farWallRamp[1];
        px(farG, x + off, y, shade, 31, 13);
        if (n > 0.8) px(farG, x + off + 3, y + 1, archTrim, 9, 1);
        if (n < 0.14) px(farG, x + off + 11, y + 6, voidTop, 2, 4);
        if (n > 0.89 && theme.props.floorMossDensity > 0) {
          px(farG, x + off + 5, y, mossRamp[0], 5, 2);
        }
      }
    }

    // Tall gothic lancet windows + trefoil mullions + dithered moonlight shafts
    for (let x = 60; x < pw - 60; x += 120) {
      for (let y = 78; y < floorPxY; y++) {
        const archHalf = y < 142 ? Math.max(2, Math.round(((y - 78) / 64) * 30)) : 30;
        px(farG, x - archHalf, y, voidTop, archHalf * 2, 1);
        px(farG, x - archHalf - 5, y, archTrim, 5, 1);
        px(farG, x + archHalf, y, archTrim, 5, 1);
        px(farG, x - archHalf - 1, y, archHighlight, 1, 1);
        px(farG, x + archHalf, y, archHighlight, 1, 1);

        // Dual gothic mullions + trefoil ring near apex
        if (y > 106 && y < 236) {
          px(farG, x - 1, y, farWallRamp[2], 2, 1);
          if (y > 125) {
            px(farG, x - 14, y, farWallRamp[1], 1, 1);
            px(farG, x + 13, y, farWallRamp[1], 1, 1);
          }
        }
        // Dithered diagonal moonlight shaft
        if (theme.props.hasMoonlightShafts && y > 96 && y < 292 && archHalf > 10) {
          const shift = Math.round((y - 96) * 0.22);
          if ((x + y) % 2 === 0) {
            px(farG, x - 10 + shift, y, moonlightTint, 22, 1);
          }
        }
      }
      // Stone window sill & balustrade
      px(farG, x - 48, 228, farWallRamp[2], 96, 6);
      for (let bx = x - 42; bx <= x + 42; bx += 8) {
        px(farG, bx, 210, archTrim, 3, 18);
        px(farG, bx, 210, archHighlight, 1, 18);
      }
      px(farG, x - 50, 206, archHighlight, 100, 4);
    }
    this.farBgLayer = farC;

    // --- LAYER 2: MIDGROUND (Fluted crumbling columns + rich ceiling root canopy) ---
    const [midC, midG] = makePixelCanvas(pw, ph);
    const rootStep = Math.max(24, Math.round(46 / Math.max(0.4, theme.props.ceilingRootsDensity)));
    for (let x = 24; x < pw - 24; x += rootStep) {
      const drop = 42 + Math.floor(pHash(x, 7, 51) * 90);
      this.drawOrganicPixelRoot(
        midG,
        theme,
        x,
        10,
        x + Math.round((pHash(x, 11, 52) - 0.5) * 40),
        10 + drop,
        2,
        x
      );
    }

    // Fluted gothic columns with carved capitals & weathering cracks
    for (let x = 90; x < pw - 90; x += 210) {
      // Ornate stepped stone capital
      px(midG, x - 15, 22, stoneRamp[1], 30, 8);
      px(midG, x - 13, 22, stoneRamp[2], 26, 2);
      for (let y = 30; y < floorPxY; y += 2) {
        const chip = Math.sin(y * 0.08 + x) > 0.76 ? 1 : 0;
        for (let pxX = x - 10 + chip; pxX < x + 10; pxX++) {
          const fluting = (pxX - x) % 4 === 0 ? -0.18 : 0.08;
          const light = 0.25 - ((pxX - x) / 14) * 0.18 + fluting;
          px(midG, pxX, y, bayerShade(pxX, y, stoneRamp, light, 155), 1, 2);
        }
        if (y % 30 === 0) px(midG, x - 10, y, outline, 20, 1);
      }
    }
    this.midBgLayer = midC;

    // --- LAYER 3: FOREGROUND WORLD STATIC ---
    const [wC, wG] = makePixelCanvas(pw, ph);
    const scx = Math.round(SANCTUARY_CENTER_X * S);
    const sBaseY = Math.round((FLOOR_Y - 42) * S);

    // Grand Sanctuary cathedral apse arch + carved rim + balustrade
    for (let y = 48; y < sBaseY + 28; y++) {
      const hw =
        y < 142
          ? Math.max(8, Math.round(Math.sqrt(Math.max(0, 1 - Math.pow((142 - y) / 94, 2))) * 144))
          : 144;
      px(wG, scx - hw, y, voidTop, hw * 2, 1);
      px(wG, scx - hw - 6, y, stoneRamp[1], 6, 1);
      px(wG, scx + hw, y, stoneRamp[1], 6, 1);
      px(wG, scx - hw - 1, y, stoneRamp[3], 1, 1);
      px(wG, scx + hw, y, stoneRamp[2], 1, 1);
    }

    // Sanctuary carved stone balustrade behind altar
    px(wG, scx - 124, 212, stoneRamp[1], 248, 7);
    px(wG, scx - 126, 190, stoneRamp[3], 252, 4);
    for (let bx = scx - 116; bx <= scx + 116; bx += 11) {
      px(wG, bx, 194, stoneRamp[2], 4, 18);
      px(wG, bx, 194, stoneRamp[4], 1, 18);
    }

    // Recessed stone niche framing the Shrouded Mourner
    px(wG, scx - 30, 118, voidTop, 60, 116);
    px(wG, scx - 32, 116, stoneRamp[3], 64, 2);
    px(wG, scx - 32, 116, stoneRamp[3], 2, 118);
    px(wG, scx + 30, 116, stoneRamp[2], 2, 118);

    // Tattered liturgical banner with Bayer-dithered cloth & gold embroidery
    for (let y = 74; y < 152; y++) {
      const t = (y - 74) / 78;
      const bw = 15 - Math.floor(t * 2);
      for (let x = scx - bw; x <= scx + bw; x++) {
        if (y > 134 && pHash(x, y, 612) > 0.52) continue;
        let col = bayerShade(x, y, [bannerDark, bannerMid, bannerLight], 0.55 - t * 0.25, 613);
        if (Math.abs(x - scx) < 2 && y > 84 && y < 128) col = bannerGold;
        else if (x === scx - bw || x === scx + bw) col = bannerDark;
        px(wG, x, y, col);
      }
    }

    if (!this.shroudedSprite) this.shroudedSprite = this.buildShroudedStatueSprite(theme);
    if (!this.angelLeftSprite) this.angelLeftSprite = this.buildAngelSprite(theme, 1);
    if (!this.angelRightSprite) this.angelRightSprite = this.buildAngelSprite(theme, -1);
    if (!this.chestClosedSprite) this.buildChestSprites(theme);
    if (this.skullSprites.length === 0) this.buildSkullSprites(theme);

    wG.drawImage(this.shroudedSprite, scx - 42, 108);
    wG.drawImage(this.angelLeftSprite, scx - 104 - 78, sBaseY - 190);
    wG.drawImage(this.angelRightSprite, scx + 104 - 78, sBaseY - 190);

    // Dense intertwined organic ceiling roots & framing archway vines
    for (let i = 0; i < 22; i++) {
      const rx = scx - 295 + i * 28;
      const ry = 12 + Math.floor(pHash(i, 3, 88) * 18);
      const tx = rx + Math.round((pHash(i, 9, 88) - 0.5) * 66);
      const ty = ry + 72 + Math.floor(pHash(i, 15, 88) * 98);
      this.drawOrganicPixelRoot(wG, theme, rx, ry, tx, ty, i % 3 === 0 ? 3 : 2, i + 100);
    }
    for (let i = 0; i < 10; i++) {
      this.drawOrganicPixelRoot(
        wG,
        theme,
        scx - 295,
        52 + i * 24,
        scx - 138 + (i % 3) * 20,
        136 + i * 22,
        3,
        i + 200
      );
      this.drawOrganicPixelRoot(
        wG,
        theme,
        scx + 295,
        52 + i * 24,
        scx + 138 - (i % 3) * 20,
        136 + i * 22,
        3,
        i + 300
      );
    }

    // 3D-Beveled stone platforms & floor masonry
    for (const plat of platforms) {
      this.drawPixelPlatform(wG, plat, theme);
    }

    // Foreground rubble mounds, skulls & rib bones across floor
    for (let wx = 110; wx < WORLD_WIDTH - 110; wx += 42) {
      const fx = Math.round(wx * S);
      const fyWorld = wx >= 1520 && wx <= 1820 ? 778 : wx >= 1380 && wx <= 1980 ? 798 : FLOOR_Y;
      const fy = Math.round(fyWorld * S);
      const n = pHash(wx, 1, 909);

      if (n > 0.62) {
        const mw = 10 + Math.floor(n * 14);
        const mh = 4 + Math.floor(pHash(wx, 2, 909) * 5);
        for (let dy = 0; dy < mh; dy++) {
          const inset = Math.floor((mh - dy) * 0.7);
          for (let dx = inset; dx < mw - inset; dx++) {
            const col = bayerShade(fx + dx, fy - mh + dy, stoneRamp, dy === 0 ? 0.75 : 0.26, 911);
            px(wG, fx + dx, fy - mh + dy, col);
          }
        }
      } else if (n < 0.25) {
        const sp = this.skullSprites[wx % 2];
        wG.drawImage(sp, fx, fy - sp.height);
      }
    }

    this.worldLayer = wC;
  }

  private drawPixelPlatform(g: CanvasRenderingContext2D, p: Platform, theme: BiomeTheme) {
    const x0 = Math.round(p.x * S);
    const y0 = Math.round(p.y * S);
    const w = Math.max(2, Math.round(p.w * S));
    const h = Math.max(2, Math.round(p.h * S));
    const { stoneRamp, mossRamp, outline } = theme.palette;

    if (p.oneWay) {
      // Beveled carved stone ledge with mortar joints, cracks & hanging underside corbels
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const gx = x0 + x;
          const gy = y0 + y;
          const jointOff = Math.floor(pHash(Math.floor(gx / 18), gy, 771) * 4);
          const isMortar = (x + 8 + jointOff) % 19 === 0 && y > 1 && y < h - 1;
          if (y === h - 1 || x === 0 || x === w - 1 || isMortar) {
            px(g, gx, gy, outline);
            continue;
          }
          const n = pHash(gx, gy, 777);
          let light = 0.42 - (y / h) * 0.22;
          if (y === 0) light = 0.88;
          else if (y === 1) light = 0.66;
          let col = bayerShade(gx, gy, stoneRamp, light, 777);
          if (y <= 1 && n > 0.77) col = mossRamp[y === 0 ? 2 : 1];
          px(g, gx, gy, col);
        }
      }
      // Sculpted corbel stone brackets & trailing moss/roots underneath
      for (let bx = 6; bx < w - 8; bx += 26) {
        px(g, x0 + bx - 1, y0 + h, outline, 8, 4);
        px(g, x0 + bx, y0 + h, stoneRamp[2], 6, 3);
        px(g, x0 + bx + 1, y0 + h + 3, stoneRamp[1], 4, 2);
        if (pHash(x0 + bx, y0, 33) > 0.42) {
          px(g, x0 + bx + 11, y0 + h, mossRamp[1], 2, 5);
          px(g, x0 + bx + 12, y0 + h + 4, mossRamp[0], 1, 3);
        }
      }
      return;
    }

    // Thick structural stone masonry with irregular stone courses, 3D beveled lip & moss
    const maxDrawH = Math.min(h, 96);
    for (let y = 0; y < maxDrawH; y++) {
      const rowH = y % 25 < 12 ? 12 : 13;
      const rowIdx = Math.floor(y / 12);
      const brickOff = (rowIdx % 2) * 11 + Math.floor(pHash(rowIdx, 1, 502) * 5);
      for (let x = 0; x < w; x++) {
        const gx = x0 + x;
        const gy = y0 + y;
        const isRowMortar = y > 3 && y % rowH === 0;
        const brickCell = Math.floor((x + brickOff) / 22);
        const cellVar = (pHash(brickCell, rowIdx, 504) - 0.5) * 0.16;
        const isColMortar = y > 3 && (x + brickOff) % 22 === 0;
        const depthFade = y / maxDrawH;

        if (isRowMortar || isColMortar) {
          px(g, gx, gy, outline);
          continue;
        }

        const n = pHash(gx, gy, 505);
        let light = 0.42 - depthFade * 0.34 + cellVar;
        if (y === 0) light = 0.9;
        else if (y === 1) light = 0.7;
        else if (y === 2) light = 0.52;

        let col = bayerShade(gx, gy, stoneRamp, light, 505);
        if (y <= 1 && n > 0.79) col = mossRamp[y === 0 ? 2 : 1];
        px(g, gx, gy, col);
      }
    }
    if (h > maxDrawH) {
      px(g, x0, y0 + maxDrawH, '#06080c', w, h - maxDrawH);
    }

    // Chiseled vertical cracks + stone joint moss tufts
    for (let cx = 8; cx < w - 8; cx += 19) {
      if (pHash(x0 + cx, y0, 121) > 0.4) {
        px(g, x0 + cx, y0 + 2, outline, 1, 5);
        px(g, x0 + cx + 1, y0 + 6, outline, 1, 4);
      }
      if (pHash(x0 + cx, y0, 222) > 0.5) {
        px(g, x0 + cx - 2, y0, mossRamp[2], 4, 1);
        px(g, x0 + cx - 1, y0 + 1, mossRamp[1], 3, 1);
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, _worldViewW: number, _worldViewH: number, state: RenderState) {
    const biomeId = state.biomeId ?? DEFAULT_BIOME_ID;
    const theme = getBiomeTheme(biomeId);

    if (
      this.activeBiomeId !== biomeId ||
      !this.worldLayer ||
      !this.farBgLayer ||
      !this.midBgLayer
    ) {
      this.activeBiomeId = biomeId;
      this.shroudedSprite = null;
      this.angelLeftSprite = null;
      this.angelRightSprite = null;
      this.chestClosedSprite = null;
      this.chestOpenSprite = null;
      this.skullSprites = [];
      this.buildParallaxAndWorldLayers(state.platforms, theme);
    }

    const lightSprite = this.ensureLightSprite();
    const enemyKit = this.ensureEnemyKit();

    ctx.imageSmoothingEnabled = false;
    px(ctx, 0, 0, theme.palette.voidTop, PIXEL_W, PIXEL_H);

    const camPxX = Math.round((state.cameraX + state.shakeX) * S);
    const camPxY = Math.round((state.cameraY + state.shakeY) * S);

    // LAYER 1: Far Background (0.35x parallax)
    const farX = Math.max(0, Math.min(this.farBgLayer!.width - PIXEL_W, Math.round(camPxX * 0.35)));
    const farY = Math.max(0, Math.min(this.farBgLayer!.height - PIXEL_H, Math.round(camPxY * 0.5)));
    ctx.drawImage(this.farBgLayer!, farX, farY, PIXEL_W, PIXEL_H, 0, 0, PIXEL_W, PIXEL_H);

    // LAYER 2: Midground (0.65x parallax)
    const midX = Math.max(0, Math.min(this.midBgLayer!.width - PIXEL_W, Math.round(camPxX * 0.65)));
    const midY = Math.max(0, Math.min(this.midBgLayer!.height - PIXEL_H, Math.round(camPxY * 0.75)));
    ctx.drawImage(this.midBgLayer!, midX, midY, PIXEL_W, PIXEL_H, 0, 0, PIXEL_W, PIXEL_H);

    // Volumetric creeping ground mist bands
    if (theme.props.hasGroundMist) {
      ctx.save();
      for (let i = 0; i < 8; i++) {
        const mx =
          ((i * 118 - camPxX * 0.78 + state.time * (6 + (i % 4) * 2.2)) % (PIXEL_W + 200)) - 100;
        const my = Math.round(FLOOR_Y * S - camPxY) - 18 - (i % 3) * 14;
        ctx.fillStyle = theme.palette.mistColor;
        ctx.fillRect(Math.round(mx), my, 136, 12);
        ctx.fillRect(Math.round(mx) + 18, my - 4, 96, 4);
      }
      ctx.restore();
    }

    // LAYER 3: Playfield
    ctx.save();
    ctx.translate(-camPxX, -camPxY);

    const sx = Math.max(0, camPxX - 4);
    const sy = Math.max(0, camPxY - 4);
    const sw = Math.min(this.worldLayer!.width - sx, PIXEL_W + 8);
    const sh = Math.min(this.worldLayer!.height - sy, PIXEL_H + 8);
    if (sw > 0 && sh > 0) {
      ctx.drawImage(this.worldLayer!, sx, sy, sw, sh, sx, sy, sw, sh);
    }

    for (const chest of state.chests) {
      const sp = chest.opened ? this.chestOpenSprite! : this.chestClosedSprite!;
      const cx = Math.round(chest.x * S) - 4;
      const cy = Math.round((chest.y + chest.h) * S) - 34;
      ctx.drawImage(sp, cx, cy);
      if (!chest.opened && Math.sin(state.time * 5) > 0.15) {
        px(ctx, cx + 21, cy + 18, '#fde68a', 2, 2);
      }
    }

    for (const br of state.breakables) {
      if (!br.broken) this.drawPixelBreakable(ctx, br, theme);
    }

    for (const c of state.candles) {
      const cx = Math.round(c.x * S);
      if (cx < camPxX - 24 || cx > camPxX + PIXEL_W + 24) continue;
      this.drawPixelCandle(ctx, c, state.time, theme);
    }

    // High-density Bayer-dithered enemies & boss
    for (const enemy of state.enemies) {
      if (enemy.state !== 'dead') {
        drawEnemyWithSprite(ctx, enemy, state.time, enemyKit, S);
      }
    }

    for (const proj of state.projectiles) {
      this.drawPixelProjectile(ctx, proj, state.time);
    }

    // Additive warm candle lighting & glowing sparks
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const c of state.candles) {
      const cx = Math.round(c.x * S);
      if (cx < camPxX - 80 || cx > camPxX + PIXEL_W + 80) continue;
      const cy = Math.round(c.y * S - c.height * S);
      const flicker =
        0.9 + Math.sin(state.time * 10 + c.phase) * 0.08 + Math.sin(state.time * 23 + c.phase) * 0.04;
      const rad = Math.round((c.cluster ? 56 : 42) * c.scale * (1 + c.flameBoost * 0.45) * flicker);
      ctx.globalAlpha = Math.min(0.95, (c.cluster ? 0.68 : 0.48) + c.flameBoost * 0.35);
      ctx.drawImage(lightSprite, cx - rad, cy - rad, rad * 2, rad * 2);
    }

    const pLightRad = 54;
    ctx.globalAlpha = 0.25;
    ctx.drawImage(
      lightSprite,
      Math.round((state.player.x + state.player.w / 2) * S) - pLightRad,
      Math.round((state.player.y + state.player.h / 2) * S) - pLightRad,
      pLightRad * 2,
      pLightRad * 2
    );

    for (const p of state.particles) {
      if (!p.glow) continue;
      ctx.globalAlpha = Math.max(0, p.alpha * (p.life / p.maxLife));
      const sz = Math.max(1, Math.round(p.size * S));
      px(ctx, Math.round(p.x * S), Math.round(p.y * S), p.color, sz, sz);
    }
    ctx.restore();

    for (const p of state.particles) {
      if (p.glow) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha * (p.life / p.maxLife));
      const sz = Math.max(1, Math.round(p.size * S));
      px(ctx, Math.round(p.x * S), Math.round(p.y * S), p.color, sz, sz);
      ctx.restore();
    }

    // Floating ash & cathedral dust motes
    if (theme.props.hasFloatingAsh) {
      for (const m of state.ambientMotes) {
        const mx = Math.round(m.x * S);
        if (mx < camPxX - 8 || mx > camPxX + PIXEL_W + 8) continue;
        const a = 0.24 + Math.sin(state.time * 2 + m.phase) * 0.16;
        ctx.save();
        ctx.globalAlpha = Math.max(0.05, a);
        px(ctx, mx, Math.round(m.y * S), theme.palette.ashMoteColor, 1, 1);
        ctx.restore();
      }
    }

    // Rising candle embers
    for (let i = 0; i < state.candles.length; i += 2) {
      const c = state.candles[i];
      const cx = Math.round(c.x * S);
      if (cx < camPxX - 20 || cx > camPxX + PIXEL_W + 20) continue;
      const t = (state.time * 0.72 + c.phase) % 1;
      const ex = cx + Math.round(Math.sin(t * 7 + c.phase) * 3);
      const ey = Math.round(c.y * S - c.height * S - 4 - t * 22);
      ctx.fillStyle = `rgba(255, 224, 150, ${(1 - t) * 0.78})`;
      ctx.fillRect(ex, ey, 1, 1);
    }

    for (const ft of state.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.5);
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      const fx = Math.round(ft.x * S);
      const fy = Math.round(ft.y * S);
      ctx.fillStyle = '#05070b';
      ctx.fillText(ft.text, fx + 1, fy + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, fx, fy);
      ctx.restore();
    }

    if (state.interactTargetId) {
      const chest = state.chests.find((ch) => ch.id === state.interactTargetId);
      if (chest && !chest.opened) {
        const bx = Math.round((chest.x + chest.w / 2) * S);
        const by = Math.round(chest.y * S) - 18 + Math.round(Math.sin(state.time * 5) * 1.5);
        px(ctx, bx - 30, by - 7, '#090d14', 60, 12);
        px(ctx, bx - 30, by - 7, '#b48b3e', 60, 1);
        px(ctx, bx - 30, by + 4, '#b48b3e', 60, 1);
        px(ctx, bx - 30, by - 7, '#b48b3e', 1, 12);
        px(ctx, bx + 29, by - 7, '#b48b3e', 1, 12);
        ctx.font = 'bold 7px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#f3e4c4';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('[E] OPEN', bx, by - 1);
      }
    }

    ctx.restore();

    // Soft gothic vignette frame
    const vig = ctx.createRadialGradient(PIXEL_W * 0.5, PIXEL_H * 0.48, 128, PIXEL_W * 0.5, PIXEL_H * 0.5, 398);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, theme.palette.vignetteEdge);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);
  }

  private drawPixelCandle(ctx: CanvasRenderingContext2D, c: Candle, time: number, theme: BiomeTheme) {
    const { candleWax, candleFlameOuter, candleFlameCore } = theme.palette;
    const drawStick = (ox: number, hPx: number, phaseOff: number) => {
      const x = Math.round(c.x * S) + ox;
      const y = Math.round(c.y * S);
      // Melted wax puddle base + shaded pillar + wax drip bead
      px(ctx, x - 2, y - 1, candleWax[0], 4, 1);
      px(ctx, x - 1, y - hPx, candleWax[1], 2, hPx);
      px(ctx, x - 1, y - hPx, candleWax[2], 1, hPx);
      if (hPx >= 6) {
        px(ctx, x + 1, y - hPx + 2, candleWax[0], 1, 2);
        px(ctx, x - 2, y - hPx + 4, candleWax[2], 1, 2);
      }

      const sway = Math.round(Math.sin(time * 13 + c.phase + phaseOff));
      const fh = Math.max(2, Math.round((2.8 + c.flameBoost * 2.6) * c.scale));
      px(ctx, x - 1 + sway, y - hPx - fh, candleFlameOuter, 2, fh);
      px(ctx, x + sway, y - hPx - fh - 1, candleFlameCore, 1, Math.max(1, fh - 1));
    };

    const hPx = Math.max(4, Math.round(c.height * S));
    drawStick(0, hPx, 0);
    if (c.cluster) {
      drawStick(-4, Math.max(3, Math.round(hPx * 0.68)), 1.9);
      drawStick(4, Math.max(3, Math.round(hPx * 0.82)), 3.7);
    }
  }

  private drawPixelBreakable(ctx: CanvasRenderingContext2D, br: Breakable, theme: BiomeTheme) {
    const x = Math.round(br.x * S);
    const y = Math.round(br.y * S);
    const w = Math.round(br.w * S);
    const h = Math.round(br.h * S);
    const flash = br.hitFlash > 0;
    const { stoneRamp, outline } = theme.palette;

    if (br.kind === 'urn') {
      // Shaded gothic stone amphora/urn with crack & rim highlight
      outlinedBox(ctx, x + 2, y + 3, w - 4, h - 3, flash ? '#ffffff' : stoneRamp[1], outline);
      px(ctx, x + 1, y + 5, flash ? '#ffffff' : stoneRamp[2], w - 2, h - 8);
      px(ctx, x + 2, y + 6, flash ? '#ffffff' : stoneRamp[3], Math.max(1, Math.floor(w / 3)), h - 10);
      px(ctx, x + 3, y, flash ? '#ffffff' : stoneRamp[4], w - 6, 3);
      px(ctx, x + 4, y + 3, outline, w - 8, 2);
      if (!flash) px(ctx, x + Math.floor(w / 2), y + 8, outline, 1, 4);
    } else if (br.kind === 'crate') {
      outlinedBox(ctx, x, y, w, h, flash ? '#ffffff' : '#261e19', outline);
      px(ctx, x, y, '#594636', w, 2);
      px(ctx, x, y + h - 2, '#3d2f24', w, 2);
      px(ctx, x, y, '#4f3f31', 2, h);
      px(ctx, x + w - 2, y, '#2e241c', 2, h);
      px(ctx, x + 3, y + 3, '#3b2e23', w - 6, 2);
      px(ctx, x + 1, y + 1, '#94a3b8', 1, 1); // iron corner rivet
      px(ctx, x + w - 2, y + 1, '#94a3b8', 1, 1);
    } else {
      // Gilded shrine reliquary
      outlinedBox(ctx, x + 2, y + 4, w - 4, h - 4, flash ? '#ffffff' : stoneRamp[2], outline);
      px(ctx, x + 1, y + 3, '#c89b44', w - 2, 2);
      px(ctx, x + Math.floor(w / 2) - 1, y, '#fae096', 2, 3);
      if (!flash) px(ctx, x + Math.floor(w / 2) - 1, y + 7, '#b91c1c', 2, 4);
    }
  }

  private drawPixelProjectile(ctx: CanvasRenderingContext2D, proj: Projectile, time: number) {
    const x = Math.round(proj.x * S);
    const y = Math.round(proj.y * S);
    ctx.save();
    ctx.translate(x, y);
    if (proj.kind === 'crescent') {
      ctx.scale(proj.facing, 1);
      const col = proj.color || '#dc2626';
      px(ctx, -3, -15, '#070a0f', 8, 30);
      px(ctx, -2, -14, col, 6, 28);
      px(ctx, 2, -10, '#f8fafc', 4, 20);
      px(ctx, 5, -6, '#ffffff', 3, 12);
    } else if (proj.kind === 'shockwave') {
      px(ctx, -7, -13, '#070a0f', 14, 14);
      px(ctx, -6, -12, '#be123c', 12, 12);
      px(ctx, -3, -15, '#fb7185', 6, 15);
      px(ctx, -1, -17, '#ffe4e6', 2, 17);
    } else {
      const r = Math.sin(time * 16) > 0 ? 5 : 4;
      px(ctx, -r - 1, -r - 1, '#070a0f', r * 2 + 2, r * 2 + 2);
      px(ctx, -r, -r, '#9333ea', r * 2, r * 2);
      px(ctx, -2, -2, '#f5d0fe', 4, 4);
    }
    ctx.restore();
  }
}
