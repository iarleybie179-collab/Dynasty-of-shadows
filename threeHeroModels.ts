import * as THREE from 'three';
import { CharacterId } from './types';

export interface HeroRig {
  characterId: CharacterId;
  root: THREE.Group;
  turnGroup: THREE.Group;
  bodyGroup: THREE.Group;
  pelvis: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  hipL: THREE.Group;
  kneeL: THREE.Group;
  ankleL: THREE.Group;
  hipR: THREE.Group;
  kneeR: THREE.Group;
  ankleR: THREE.Group;
  shoulderL: THREE.Group;
  elbowL: THREE.Group;
  shoulderR: THREE.Group;
  elbowR: THREE.Group;
  handR: THREE.Group;
  weaponPivot: THREE.Group;
  capeSegs: THREE.Group[];
  crowGroup?: THREE.Group;
  crowWingL?: THREE.Group;
  crowWingR?: THREE.Group;
  sporeGroup?: THREE.Group;
  plumeGroup?: THREE.Group;
  scarfTail?: THREE.Group;
  flashMeshes: THREE.Mesh[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
  shadowDisc: THREE.Mesh;
  dispose: () => void;
}

export interface HeroMaterials {
  metalDark: THREE.MeshStandardMaterial;
  metalLight: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  skinLeftArm?: THREE.MeshStandardMaterial;
  clothPrimary: THREE.MeshStandardMaterial;
  clothSecondary: THREE.MeshStandardMaterial;
  capeOuter: THREE.MeshStandardMaterial;
  capeInner: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  eyeGlow: THREE.MeshStandardMaterial;
  accentGlow: THREE.MeshStandardMaterial;
  // Extra character-specific painted materials
  extraA?: THREE.MeshStandardMaterial;
  extraB?: THREE.MeshStandardMaterial;
  extraC?: THREE.MeshStandardMaterial;
}

function createOutlineMaterial(thickness = 0.016): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(0x06080e) },
    },
    vertexShader: `
      uniform float uThickness;
      void main() {
        vec3 displaced = position + normalize(normal) * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: true,
  });
}

function paintCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  anisotropy: number,
  isColor = true
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.max(1, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createMicroRoughnessTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    const frac = n - Math.floor(n);
    const v = Math.floor(175 + frac * 75);
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(2, 4, 8, 0.82)');
  grad.addColorStop(0.55, 'rgba(2, 4, 8, 0.4)');
  grad.addColorStop(1, 'rgba(2, 4, 8, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCharacterMaterials(
  id: CharacterId,
  roughTex: THREE.DataTexture,
  anisotropy: number,
  trackTex: <T extends THREE.Texture>(t: T) => T
): {
  mats: HeroMaterials;
  allMaterials: THREE.Material[];
} {
  const allMaterials: THREE.Material[] = [];
  const track = <T extends THREE.Material>(m: T): T => {
    allMaterials.push(m);
    return m;
  };

  if (id === 'spartan') {
    const metalTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          const g = ctx.createLinearGradient(0, 0, s, s);
          g.addColorStop(0, '#5a6678');
          g.addColorStop(0.5, '#3e4756');
          g.addColorStop(1, '#2b323d');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(200,215,235,0.18)';
          ctx.lineWidth = 2;
          for (let i = 0; i < 16; i++) {
            ctx.beginPath();
            ctx.moveTo(0, i * 8);
            ctx.lineTo(s, i * 8 + 6);
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(10,14,20,0.35)';
          ctx.beginPath();
          ctx.moveTo(22, 18);
          ctx.lineTo(54, 46);
          ctx.moveTo(82, 70);
          ctx.lineTo(106, 98);
          ctx.stroke();
        },
        anisotropy
      )
    );

    const tattooSkinTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          const g = ctx.createLinearGradient(0, 0, 0, s);
          g.addColorStop(0, '#ad7a5d');
          g.addColorStop(0.5, '#99684d');
          g.addColorStop(1, '#7a503a');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
          // Bold black swirling tribal tattoo
          ctx.strokeStyle = '#15181e';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(s * 0.5, s * 0.36, 26, -0.5, Math.PI * 1.45);
          ctx.stroke();
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(s * 0.25, s * 0.55);
          ctx.quadraticCurveTo(s * 0.55, s * 0.68, s * 0.72, s * 0.92);
          ctx.stroke();
        },
        anisotropy
      )
    );

    const pterugesTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          const g = ctx.createLinearGradient(0, 0, 0, s);
          g.addColorStop(0, '#dedbd0');
          g.addColorStop(0.8, '#c7c2b6');
          g.addColorStop(1, '#78736a');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#252930';
          ctx.lineWidth = 5;
          ctx.strokeRect(4, 4, s - 8, s - 8);
          // Diamond emblem near bottom
          ctx.beginPath();
          ctx.moveTo(s * 0.5, s * 0.62);
          ctx.lineTo(s * 0.68, s * 0.75);
          ctx.lineTo(s * 0.5, s * 0.88);
          ctx.lineTo(s * 0.32, s * 0.75);
          ctx.closePath();
          ctx.stroke();
        },
        anisotropy
      )
    );

    const clothTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          ctx.fillStyle = '#333b47';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#222831';
          for (let y = 0; y < s; y += 6) {
            ctx.fillRect(0, y, s, 2);
          }
          ctx.fillStyle = 'rgba(10,12,16,0.5)';
          ctx.fillRect(0, s - 16, s, 16);
        },
        anisotropy
      )
    );

    return {
      mats: {
        metalDark: track(new THREE.MeshStandardMaterial({ color: 0x525e70, map: metalTex, metalness: 0.86, roughness: 0.28, roughnessMap: roughTex })),
        metalLight: track(new THREE.MeshStandardMaterial({ color: 0x9aa9bf, map: metalTex, metalness: 0.92, roughness: 0.2, roughnessMap: roughTex })),
        gold: track(new THREE.MeshStandardMaterial({ color: 0xb98c3e, metalness: 0.9, roughness: 0.24 })),
        skin: track(new THREE.MeshStandardMaterial({ color: 0xa67356, metalness: 0.04, roughness: 0.66 })),
        skinLeftArm: track(new THREE.MeshStandardMaterial({ map: tattooSkinTex, metalness: 0.04, roughness: 0.66 })),
        clothPrimary: track(new THREE.MeshStandardMaterial({ color: 0x343d4a, map: clothTex, metalness: 0.05, roughness: 0.88 })),
        clothSecondary: track(new THREE.MeshStandardMaterial({ map: pterugesTex, metalness: 0.04, roughness: 0.82 })),
        capeOuter: track(new THREE.MeshStandardMaterial({ color: 0x2c3440, map: clothTex, metalness: 0.05, roughness: 0.88, side: THREE.DoubleSide })),
        capeInner: track(new THREE.MeshStandardMaterial({ color: 0x202630, metalness: 0.05, roughness: 0.84, side: THREE.DoubleSide })),
        leather: track(new THREE.MeshStandardMaterial({ color: 0x543828, metalness: 0.08, roughness: 0.72 })),
        wood: track(new THREE.MeshStandardMaterial({ color: 0x4a3425, metalness: 0.04, roughness: 0.85 })),
        eyeGlow: track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 1.8, roughness: 0.2 })),
        accentGlow: track(new THREE.MeshStandardMaterial({ color: 0xc81e1e, emissive: 0x7f1d1d, emissiveIntensity: 0.55, roughness: 0.6 })),
        extraA: track(new THREE.MeshStandardMaterial({ color: 0x101318, metalness: 0.05, roughness: 0.95 })), // Visor shadow void
      },
      allMaterials,
    };
  }

  if (id === 'crow') {
    const scarSkinTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          const g = ctx.createLinearGradient(0, 0, 0, s);
          g.addColorStop(0, '#9e7861');
          g.addColorStop(1, '#7a5946');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
          // Subtle scars & muscle shadow lines
          ctx.strokeStyle = '#573a2c';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(24, 34);
          ctx.lineTo(68, 52);
          ctx.moveTo(74, 28);
          ctx.lineTo(106, 60);
          ctx.moveTo(32, 74);
          ctx.lineTo(84, 86);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(235, 200, 175, 0.28)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(24, 38);
          ctx.lineTo(68, 56);
          ctx.stroke();
        },
        anisotropy
      )
    );

    const bandageTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          ctx.fillStyle = '#5c585e';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#232126';
          ctx.lineWidth = 5;
          for (let y = -16; y < s + 32; y += 22) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(s, y + 18);
            ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(210, 204, 214, 0.22)';
          ctx.lineWidth = 3;
          for (let y = -12; y < s + 32; y += 22) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(s, y + 18);
            ctx.stroke();
          }
        },
        anisotropy
      )
    );

    const hoodClothTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          const g = ctx.createLinearGradient(0, 0, 0, s);
          g.addColorStop(0, '#2a2f3a');
          g.addColorStop(0.65, '#1d2129');
          g.addColorStop(1, '#101318');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = 'rgba(130, 145, 170, 0.14)';
          ctx.lineWidth = 3;
          for (let x = 10; x < s; x += 22) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x + 8, s);
            ctx.stroke();
          }
        },
        anisotropy
      )
    );

    return {
      mats: {
        metalDark: track(new THREE.MeshStandardMaterial({ color: 0x2b323e, metalness: 0.88, roughness: 0.34, roughnessMap: roughTex })),
        metalLight: track(new THREE.MeshStandardMaterial({ color: 0x6f7c91, metalness: 0.9, roughness: 0.24, roughnessMap: roughTex })),
        gold: track(new THREE.MeshStandardMaterial({ color: 0xe6e0d0, metalness: 0.08, roughness: 0.56 })), // Bird skull bone
        skin: track(new THREE.MeshStandardMaterial({ map: scarSkinTex, metalness: 0.04, roughness: 0.72 })),
        clothPrimary: track(new THREE.MeshStandardMaterial({ map: hoodClothTex, metalness: 0.04, roughness: 0.92 })),
        clothSecondary: track(new THREE.MeshStandardMaterial({ map: bandageTex, metalness: 0.04, roughness: 0.88 })),
        capeOuter: track(new THREE.MeshStandardMaterial({ map: hoodClothTex, metalness: 0.05, roughness: 0.9, side: THREE.DoubleSide })),
        capeInner: track(new THREE.MeshStandardMaterial({ color: 0x262c36, metalness: 0.05, roughness: 0.86, side: THREE.DoubleSide })),
        leather: track(new THREE.MeshStandardMaterial({ color: 0x3b302a, metalness: 0.08, roughness: 0.78 })),
        wood: track(new THREE.MeshStandardMaterial({ color: 0x454d5c, map: bandageTex, metalness: 0.4, roughness: 0.55 })),
        eyeGlow: track(new THREE.MeshStandardMaterial({ color: 0xecfccb, emissive: 0xa3e635, emissiveIntensity: 2.8, roughness: 0.15 })),
        accentGlow: track(new THREE.MeshStandardMaterial({ color: 0x84cc16, emissive: 0x65a30d, emissiveIntensity: 1.6, roughness: 0.3 })),
        extraA: track(new THREE.MeshStandardMaterial({ color: 0x050609, metalness: 0.0, roughness: 1.0 })), // Pitch-black hood shadow mask
        extraB: track(new THREE.MeshStandardMaterial({ color: 0x11151d, metalness: 0.25, roughness: 0.52 })), // Crow feathers
      },
      allMaterials,
    };
  }

  if (id === 'mushroom') {
    const capTex = trackTex(
      paintCanvasTexture(
        256,
        (ctx, s) => {
          const g = ctx.createLinearGradient(0, 0, 0, s);
          g.addColorStop(0, '#9bd629');
          g.addColorStop(0.45, '#72ab1a');
          g.addColorStop(0.82, '#4d7812');
          g.addColorStop(1, '#2d470b');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);

          // Mossy warts & olive speckles
          const spots = [
            [38, 60, 12, '#b9ec46'],
            [92, 42, 9, '#d9f99d'],
            [156, 74, 14, '#a3e635'],
            [212, 52, 10, '#bef264'],
            [64, 134, 15, '#bef264'],
            [132, 128, 12, '#84cc16'],
            [194, 146, 13, '#a3e635'],
            [44, 198, 11, '#84cc16'],
            [176, 206, 12, '#65a30d'],
          ] as const;
          for (const [x, y, r, col] of spots) {
            ctx.fillStyle = 'rgba(20, 35, 6, 0.35)';
            ctx.beginPath();
            ctx.arc(x + 2, y + 3, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }

          // Bioluminescent cyan blotches
          const cyan = [
            [120, 26, 16],
            [28, 118, 14],
            [222, 112, 14],
            [102, 186, 16],
          ] as const;
          for (const [x, y, r] of cyan) {
            const cg = ctx.createRadialGradient(x, y, 2, x, y, r);
            cg.addColorStop(0, '#cffafe');
            cg.addColorStop(0.45, '#22d3ee');
            cg.addColorStop(1, 'rgba(6, 182, 212, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        },
        anisotropy
      )
    );

    const gillTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          ctx.fillStyle = '#364d24';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#8fa87b';
          ctx.lineWidth = 3;
          for (let x = 0; x < s; x += 8) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, s);
            ctx.stroke();
          }
        },
        anisotropy
      )
    );

    const woodTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          ctx.fillStyle = '#754e2e';
          ctx.fillRect(0, 0, s, s);
          ctx.strokeStyle = '#472d18';
          ctx.lineWidth = 3;
          for (let x = 6; x < s; x += 14) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.quadraticCurveTo(x + 5, s * 0.5, x - 2, s);
            ctx.stroke();
          }
        },
        anisotropy
      )
    );

    const shieldTex = trackTex(
      paintCanvasTexture(
        128,
        (ctx, s) => {
          ctx.fillStyle = '#7a5230';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#65a30d';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(s, 0);
          ctx.lineTo(s, s * 0.48);
          ctx.lineTo(0, s * 0.62);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#291c10';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, s - 4, s - 4);
        },
        anisotropy
      )
    );

    return {
      mats: {
        metalDark: track(new THREE.MeshStandardMaterial({ color: 0x3b5241, metalness: 0.2, roughness: 0.7 })),
        metalLight: track(new THREE.MeshStandardMaterial({ map: capTex, metalness: 0.08, roughness: 0.52 })),
        gold: track(new THREE.MeshStandardMaterial({ color: 0x84cc16, metalness: 0.12, roughness: 0.55 })),
        skin: track(new THREE.MeshStandardMaterial({ color: 0xc9d2db, metalness: 0.04, roughness: 0.72 })),
        clothPrimary: track(new THREE.MeshStandardMaterial({ color: 0x456326, metalness: 0.04, roughness: 0.88 })),
        clothSecondary: track(new THREE.MeshStandardMaterial({ color: 0x65a30d, metalness: 0.04, roughness: 0.82 })),
        capeOuter: track(new THREE.MeshStandardMaterial({ color: 0x4d7c0f, metalness: 0.04, roughness: 0.85, side: THREE.DoubleSide })),
        capeInner: track(new THREE.MeshStandardMaterial({ color: 0x65a30d, metalness: 0.04, roughness: 0.82, side: THREE.DoubleSide })),
        leather: track(new THREE.MeshStandardMaterial({ color: 0x6e492a, map: woodTex, metalness: 0.06, roughness: 0.76 })),
        wood: track(new THREE.MeshStandardMaterial({ map: woodTex, metalness: 0.04, roughness: 0.86 })),
        eyeGlow: track(new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x22d3ee, emissiveIntensity: 3.0, roughness: 0.12 })),
        accentGlow: track(new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 2.6, roughness: 0.16 })),
        extraA: track(new THREE.MeshStandardMaterial({ map: gillTex, metalness: 0.02, roughness: 0.9, side: THREE.DoubleSide })),
        extraB: track(new THREE.MeshStandardMaterial({ map: shieldTex, metalness: 0.1, roughness: 0.72 })),
        extraC: track(new THREE.MeshStandardMaterial({ color: 0x9b5a34, metalness: 0.08, roughness: 0.65 })), // Mushroom pauldron cap
      },
      allMaterials,
    };
  }

  // Default: Vesper ('knight') — Preserved intact!
  return {
    mats: {
      metalDark: track(new THREE.MeshStandardMaterial({ color: 0x242c3d, metalness: 0.88, roughness: 0.28, roughnessMap: roughTex })),
      metalLight: track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.94, roughness: 0.18, roughnessMap: roughTex })),
      gold: track(new THREE.MeshStandardMaterial({ color: 0xd1a246, metalness: 0.92, roughness: 0.2 })),
      skin: track(new THREE.MeshStandardMaterial({ color: 0x1a202c, metalness: 0.3, roughness: 0.6 })),
      clothPrimary: track(new THREE.MeshStandardMaterial({ color: 0x991b2b, metalness: 0.08, roughness: 0.78 })),
      clothSecondary: track(new THREE.MeshStandardMaterial({ color: 0xc82b3e, metalness: 0.06, roughness: 0.75 })),
      capeOuter: track(new THREE.MeshStandardMaterial({ color: 0x15141f, metalness: 0.06, roughness: 0.86, side: THREE.DoubleSide })),
      capeInner: track(new THREE.MeshStandardMaterial({ color: 0xa21c2d, metalness: 0.08, roughness: 0.76, side: THREE.DoubleSide })),
      leather: track(new THREE.MeshStandardMaterial({ color: 0x272026, metalness: 0.1, roughness: 0.74 })),
      wood: track(new THREE.MeshStandardMaterial({ color: 0x5c4228, metalness: 0.08, roughness: 0.8 })),
      eyeGlow: track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 2.2, roughness: 0.2 })),
      accentGlow: track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.8, roughness: 0.4 })),
    },
    allMaterials,
  };
}

function buildSpartanCleaver(
  mats: HeroMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  addWithOutline: (parent: THREE.Object3D, mesh: THREE.Mesh, outlineThick?: number) => void
): THREE.Group {
  const g = new THREE.Group();
  // Cloth-wrapped hilt
  const grip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.034, 0.3, 10)), mats.leather);
  grip.position.y = 0.04;
  addWithOutline(g, grip, 0.012);

  const pommel = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.048, 0)), mats.metalDark);
  pommel.position.y = -0.12;
  addWithOutline(g, pommel, 0.012);

  const guard = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8)), mats.metalDark);
  guard.position.y = 0.19;
  addWithOutline(g, guard, 0.012);

  // Heavy curved war-cleaver with characteristic hooked back notch from reference art!
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.025, 0);
  bladeShape.lineTo(0.042, 0);
  bladeShape.lineTo(0.07, 0.32);
  bladeShape.lineTo(0.175, 0.64); // Wide flaring tip
  bladeShape.lineTo(0.045, 0.88); // Sharp cleaver point
  bladeShape.lineTo(-0.045, 0.66); // Back spine
  bladeShape.lineTo(-0.015, 0.56); // Characteristic spine notch!
  bladeShape.lineTo(-0.052, 0.46); // Lower spine hook
  bladeShape.lineTo(-0.036, 0.18);
  bladeShape.closePath();

  const bladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    })
  );
  bladeGeo.translate(0, 0, -0.012);
  const blade = new THREE.Mesh(bladeGeo, mats.metalLight);
  blade.rotation.y = -Math.PI / 2;
  blade.position.y = 0.2;
  addWithOutline(g, blade, 0.014);

  return g;
}

function buildCrowMaul(
  mats: HeroMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  addWithOutline: (parent: THREE.Object3D, mesh: THREE.Mesh, outlineThick?: number) => void
): THREE.Group {
  const g = new THREE.Group();
  // Long cloth-banded iron shaft
  const haft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 1.38, 12)), mats.wood);
  haft.position.y = 0.44;
  addWithOutline(g, haft, 0.012);

  const grip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.3, 12)), mats.leather);
  grip.position.y = 0.0;
  addWithOutline(g, grip, 0.012);

  const pommel = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.06, 0.12, 8)), mats.metalDark);
  pommel.rotation.x = Math.PI;
  pommel.position.y = -0.28;
  addWithOutline(g, pommel, 0.012);

  // Massive heavy beveled double-block warhammer head
  const headCenter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.28, 8)), mats.metalDark);
  headCenter.position.y = 1.04;
  addWithOutline(g, headCenter, 0.016);

  const strikeFront = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.175, 0.155, 0.22, 6)), mats.metalLight);
  strikeFront.rotation.x = Math.PI / 2;
  strikeFront.position.set(0, 1.04, 0.18);
  addWithOutline(g, strikeFront, 0.016);

  const strikeBack = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.175, 0.155, 0.22, 6)), mats.metalLight);
  strikeBack.rotation.x = -Math.PI / 2;
  strikeBack.position.set(0, 1.04, -0.18);
  addWithOutline(g, strikeBack, 0.016);

  const sideSpike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.055, 0.16, 6)), mats.metalLight);
  sideSpike.position.y = 1.24;
  addWithOutline(g, sideSpike, 0.012);

  const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.058, 0.018, 6, 12)), mats.metalLight);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.88;
  g.add(collar);

  return g;
}

function buildMushroomMace(
  mats: HeroMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  addWithOutline: (parent: THREE.Object3D, mesh: THREE.Mesh, outlineThick?: number) => void
): THREE.Group {
  const g = new THREE.Group();
  // Gnarled rustic wooden shaft
  const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.028, 0.72, 10)), mats.wood);
  shaft.position.y = 0.24;
  addWithOutline(g, shaft, 0.012);

  const pommelRoot = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.045, 0)), mats.wood);
  pommelRoot.position.y = -0.12;
  addWithOutline(g, pommelRoot, 0.01);

  const knob = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.12, 0)), mats.wood);
  knob.position.y = 0.62;
  addWithOutline(g, knob, 0.014);

  // Glowing cyan crystals embedded at tip & sides
  const crystalOffsets: Array<[number, number, number, number, number]> = [
    [0, 0.77, 0, 0, 0],
    [0.105, 0.65, 0.04, 0, -0.7],
    [-0.095, 0.63, 0.06, 0.4, 0.6],
    [0.02, 0.62, -0.11, -0.8, 0],
  ];
  for (const [cx, cy, cz, rx, rz] of crystalOffsets) {
    const crys = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.065, 0)), mats.accentGlow);
    crys.position.set(cx, cy, cz);
    crys.rotation.set(rx, 0, rz);
    crys.scale.set(0.75, 1.45, 0.75);
    g.add(crys);
  }
  return g;
}

function buildKnightGreatsword(mats: HeroMaterials, trackGeo: <T extends THREE.BufferGeometry>(g: T) => T): THREE.Group {
  const g = new THREE.Group();
  const grip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.028, 0.28, 8)), mats.leather);
  grip.position.y = 0.02;
  g.add(grip);

  const pommel = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.048, 0)), mats.gold);
  pommel.position.y = -0.13;
  g.add(pommel);

  const guard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.038, 0.05)), mats.gold);
  guard.position.y = 0.17;
  g.add(guard);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.052, 0);
  bladeShape.lineTo(0.052, 0);
  bladeShape.lineTo(0.04, 0.88);
  bladeShape.lineTo(0, 1.06);
  bladeShape.lineTo(-0.04, 0.88);
  bladeShape.closePath();

  const bladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    })
  );
  bladeGeo.translate(0, 0, -0.009);
  const blade = new THREE.Mesh(bladeGeo, mats.metalLight);
  blade.rotation.y = Math.PI / 2;
  blade.position.y = 0.18;
  g.add(blade);

  const fuller = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.72, 0.032)), mats.metalDark);
  fuller.position.y = 0.56;
  g.add(fuller);

  return g;
}

export function createHeroRig(id: CharacterId, maxAnisotropy = 4): HeroRig {
  const geometries: THREE.BufferGeometry[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const roughTex = createMicroRoughnessTexture();
  const shadowTex = createShadowTexture();
  textures.push(roughTex, shadowTex);

  const { mats, allMaterials } = createCharacterMaterials(id, roughTex, maxAnisotropy, trackTex);
  const outlineMatThin = createOutlineMaterial(0.013);
  const outlineMatBold = createOutlineMaterial(0.018);
  allMaterials.push(outlineMatThin, outlineMatBold);

  const flashMeshes: THREE.Mesh[] = [];
  const addMesh = (parent: THREE.Object3D, mesh: THREE.Mesh, flashable = true, outlineThickness = 0) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    if (flashable) flashMeshes.push(mesh);
    if (outlineThickness > 0 && id !== 'knight') {
      const ol = new THREE.Mesh(mesh.geometry, outlineThickness > 0.015 ? outlineMatBold : outlineMatThin);
      ol.position.copy(mesh.position);
      ol.rotation.copy(mesh.rotation);
      ol.scale.copy(mesh.scale);
      parent.add(ol);
    }
    return mesh;
  };

  const addWeaponWithOutline = (parent: THREE.Object3D, mesh: THREE.Mesh, outlineThick = 0.014) => {
    addMesh(parent, mesh, true, outlineThick);
  };

  const root = new THREE.Group();
  const turnGroup = new THREE.Group();
  root.add(turnGroup);

  // Ground contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });
  allMaterials.push(shadowMat);
  const shadowDisc = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.18, 0.7)), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  const bodyGroup = new THREE.Group();
  turnGroup.add(bodyGroup);

  const isSmall = id === 'mushroom';
  const bodyScale = isSmall ? 0.92 : 1.0;
  bodyGroup.scale.setScalar(bodyScale);

  // Pelvis at y = 0.90
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.9;
  bodyGroup.add(pelvis);

  const pelvisMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.195, 0.165, 0.15, 12)), mats.clothPrimary);
  addMesh(pelvis, pelvisMesh, true, 0.014);

  const belt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.065, 14)), mats.leather);
  belt.position.y = 0.05;
  addMesh(pelvis, belt, true, 0.012);

  if (id === 'spartan') {
    // Round metallic belt medallion
    const medallion = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.04, 16)), mats.metalLight);
    medallion.rotation.x = Math.PI / 2;
    medallion.position.set(0, 0.05, 0.21);
    addMesh(pelvis, medallion, true, 0.012);

    const bossCenter = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 8, 8)), mats.metalDark);
    bossCenter.position.set(0, 0.05, 0.23);
    addMesh(pelvis, bossCenter);

    // 3 hanging off-white/cream pteruges strips + dark tattered loincloth
    const kiltBack = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.27, 0.28, 12, 1, true)), mats.clothPrimary);
    kiltBack.position.y = -0.12;
    addMesh(pelvis, kiltBack);

    for (let i = -1; i <= 1; i++) {
      const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.085, 0.34, 0.024)), mats.clothSecondary);
      strip.position.set(i * 0.095, -0.15, 0.17 - Math.abs(i) * 0.02);
      strip.rotation.y = i * 0.2;
      strip.rotation.x = -0.09;
      addMesh(pelvis, strip);
    }
  } else if (id === 'crow') {
    // Tattered front cloth strip + hanging bird skull charm + belt lantern vial
    const flap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.36, 0.032)), mats.clothPrimary);
    flap.position.set(0, -0.18, 0.17);
    flap.rotation.x = -0.1;
    addMesh(pelvis, flap);

    // Detailed bird skull hanging from belt!
    const skullGroup = new THREE.Group();
    skullGroup.position.set(0.14, -0.08, 0.19);
    skullGroup.rotation.z = 0.12;
    pelvis.add(skullGroup);
    const cranium = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 10, 8)), mats.gold);
    addMesh(skullGroup, cranium, true, 0.01);
    const beak = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.026, 0.095, 6)), mats.gold);
    beak.rotation.x = Math.PI * 0.92;
    beak.position.set(0, -0.065, 0.025);
    addMesh(skullGroup, beak, true, 0.008);
    const socketL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.015, 6, 6)), mats.extraA || mats.clothPrimary);
    socketL.position.set(0.03, -0.005, 0.042);
    addMesh(skullGroup, socketL, false);
    const socketR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.015, 6, 6)), mats.extraA || mats.clothPrimary);
    socketR.position.set(-0.03, -0.005, 0.042);
    addMesh(skullGroup, socketR, false);

    // Small iron lantern/vial next to skull
    const vial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.038, 0.095, 8)), mats.metalLight);
    vial.position.set(0.21, -0.04, 0.08);
    addMesh(pelvis, vial, true, 0.01);
  } else if (id === 'knight') {
    const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.08, 0.04)), mats.gold);
    buckle.position.set(0, 0.05, 0.2);
    addMesh(pelvis, buckle);
    const tabard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.34, 0.04)), mats.clothPrimary);
    tabard.position.set(0, -0.17, 0.16);
    tabard.rotation.x = -0.08;
    addMesh(pelvis, tabard);
  } else {
    // Mycel tattered mossy tunic flaps + leather belt with glowing cyan center gem
    const skirt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.27, 0.24, 10)), mats.clothPrimary);
    skirt.position.y = -0.08;
    addMesh(pelvis, skirt, true, 0.014);

    const gemFrame = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.045, 6)), mats.gold);
    gemFrame.rotation.x = Math.PI / 2;
    gemFrame.position.set(0, 0.055, 0.215);
    addMesh(pelvis, gemFrame, true, 0.01);

    const gemCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.06, 0)), mats.accentGlow);
    gemCore.position.set(0, 0.055, 0.235);
    addMesh(pelvis, gemCore, false);
  }

  // Articulated Left (+X) & Right (-X) Legs
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, 0, 0);
    pelvis.add(hip);

    const thighMat = id === 'spartan' ? mats.skin : mats.clothPrimary;
    const thighRadius = id === 'crow' ? 0.092 : 0.072; // Baggy dark pants for Corvus!
    const thigh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(thighRadius, 0.25, 4, 10)), thighMat);
    thigh.position.y = -0.2;
    addMesh(hip, thigh, true, 0.013);

    const knee = new THREE.Group();
    knee.position.y = -0.4;
    hip.add(knee);

    const kneeGuard = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.075, 10, 8)),
      id === 'mushroom' ? mats.gold : id === 'crow' ? mats.clothSecondary : mats.metalDark
    );
    kneeGuard.position.z = 0.02;
    addMesh(knee, kneeGuard, true, 0.012);

    const shinMat = id === 'crow' ? mats.clothSecondary : id === 'mushroom' ? mats.skin : mats.metalDark;
    const shin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.056, 0.38, 10)), shinMat);
    shin.position.y = -0.2;
    addMesh(knee, shin, true, 0.013);

    if (id === 'spartan' || id === 'knight') {
      const greaveTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.3, 0.04)), id === 'knight' ? mats.gold : mats.metalLight);
      greaveTrim.position.set(0, -0.19, 0.055);
      addMesh(knee, greaveTrim);
    }

    const ankle = new THREE.Group();
    ankle.position.y = -0.41;
    knee.add(ankle);

    if (id === 'spartan') {
      // Strapped leather sandals with exposed toes
      const sole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.115, 0.035, 0.22)), mats.leather);
      sole.position.set(0, -0.07, 0.045);
      addMesh(ankle, sole);
      const toes = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.058, 8, 6)), mats.skin);
      toes.scale.set(1.0, 0.68, 1.15);
      toes.position.set(0, -0.048, 0.13);
      addMesh(ankle, toes);
      const strap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 8)), mats.leather);
      strap.position.set(0, -0.03, 0.01);
      addMesh(ankle, strap);
    } else if (id === 'crow') {
      // Wrapped ankle + bare feet
      const foot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.062, 8, 6)), mats.skin);
      foot.scale.set(1.0, 0.65, 1.75);
      foot.position.set(0, -0.05, 0.065);
      addMesh(ankle, foot, true, 0.011);
    } else {
      const bootMat = mats.leather;
      const bootBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.118, 0.085, 0.22)), bootMat);
      bootBase.position.set(0, -0.047, 0.045);
      addMesh(ankle, bootBase);

      const toeCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.06, 8, 6)), id === 'knight' ? mats.metalDark : mats.skin);
      toeCap.scale.set(1.0, 0.72, 1.25);
      toeCap.position.set(0, -0.055, 0.14);
      addMesh(ankle, toeCap, true, 0.011);
    }

    return { hip, knee, ankle };
  };

  const legL = buildLeg(1);
  const legR = buildLeg(-1);

  // Torso Pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.06;
  pelvis.add(torsoPivot);

  if (id === 'spartan' || id === 'crow') {
    const waist = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.165, 0.22, 12)), mats.skin);
    waist.position.y = 0.11;
    addMesh(torsoPivot, waist, true, 0.014);

    const chest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.245, 0.205, 0.26, 12)), mats.skin);
    chest.scale.set(1.08, 1.0, 0.78);
    chest.position.y = 0.33;
    addMesh(torsoPivot, chest, true, 0.014);

    const pecL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 10, 8)), mats.skin);
    pecL.scale.set(1.15, 0.85, 0.65);
    pecL.position.set(0.1, 0.34, 0.14);
    addMesh(torsoPivot, pecL);

    const pecR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 10, 8)), mats.skin);
    pecR.scale.set(1.15, 0.85, 0.65);
    pecR.position.set(-0.1, 0.34, 0.14);
    addMesh(torsoPivot, pecR);

    if (id === 'spartan') {
      // Tattered slate mantle draped across RIGHT shoulder (-X), pinned with round brooch on chest, leaving LEFT (+X) bare for tribal tattoo!
      const mantle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 12)), mats.clothPrimary);
      mantle.position.set(-0.08, 0.43, -0.02);
      mantle.rotation.z = 0.32;
      addMesh(torsoPivot, mantle, true, 0.013);

      const brooch = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.028, 12)), mats.metalLight);
      brooch.rotation.x = Math.PI / 2;
      brooch.position.set(0.06, 0.41, 0.19);
      addMesh(torsoPivot, brooch, true, 0.01);

      // Left shoulder tribal tattoo curve
      const tat = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.115, 10, 8)), mats.skinLeftArm || mats.skin);
      tat.position.set(0.21, 0.4, 0.0);
      addMesh(torsoPivot, tat, true, 0.012);
    } else {
      // Corvus cross-chest straps
      const strap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12)), mats.leather);
      strap.position.y = 0.28;
      strap.rotation.z = 0.42;
      addMesh(torsoPivot, strap);
    }
  } else if (id === 'mushroom') {
    const tunic = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.25, 0.38, 12)), mats.clothPrimary);
    tunic.position.y = 0.19;
    addMesh(torsoPivot, tunic, true, 0.014);

    // Crossed leather chest harness
    const strapA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.42, 0.36)), mats.leather);
    strapA.position.y = 0.22;
    strapA.rotation.z = 0.48;
    addMesh(torsoPivot, strapA);
    const strapB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.42, 0.36)), mats.leather);
    strapB.position.y = 0.22;
    strapB.rotation.z = -0.48;
    addMesh(torsoPivot, strapB);

    // Lush mossy olive neck scarf + trailing scarf tail
    const scarf = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.22, 0.075, 10, 16)), mats.clothSecondary);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.4;
    addMesh(torsoPivot, scarf, true, 0.014);
  } else {
    // Vesper (preserved intact!)
    const cuirass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.44, 10)), mats.metalDark);
    cuirass.scale.set(1.06, 1.0, 0.8);
    cuirass.position.y = 0.24;
    addMesh(torsoPivot, cuirass);

    const surcoat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.19, 0.4, 0.04)), mats.clothPrimary);
    surcoat.position.set(0, 0.23, 0.18);
    addMesh(torsoPivot, surcoat);

    const gorget = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.15, 0.035, 8, 14)), mats.gold);
    gorget.rotation.x = Math.PI / 2;
    gorget.position.y = 0.46;
    addMesh(torsoPivot, gorget);
  }

  // Head Pivot
  const headPivot = new THREE.Group();
  headPivot.position.y = id === 'mushroom' ? 0.43 : 0.52;
  torsoPivot.add(headPivot);

  let plumeGroup: THREE.Group | undefined;
  let sporeGroup: THREE.Group | undefined;
  let scarfTail: THREE.Group | undefined;

  if (id === 'spartan') {
    const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.082, 0.105, 0.1, 10)), mats.skin);
    neck.position.y = 0.04;
    addMesh(headPivot, neck);

    // Gray cloth hood drape behind helm
    const helmDrape = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.24, 10, 1, true, Math.PI * 0.45, Math.PI * 1.1)), mats.clothPrimary);
    helmDrape.position.set(0, 0.12, -0.05);
    addMesh(headPivot, helmDrape, true, 0.012);

    const helm = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.162, 16, 14)), mats.metalDark);
    helm.scale.set(0.95, 1.12, 1.08);
    helm.position.y = 0.21;
    addMesh(headPivot, helm, true, 0.015);

    // Corinthian T-visor cheek guards + nasal bar + dark shadowed T-void
    const cheekL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.165, 0.135)), mats.metalLight);
    cheekL.position.set(0.095, 0.145, 0.08);
    addMesh(headPivot, cheekL);
    const cheekR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.165, 0.135)), mats.metalLight);
    cheekR.position.set(-0.095, 0.145, 0.08);
    addMesh(headPivot, cheekR);
    const nasal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.135, 0.045)), mats.metalLight);
    nasal.position.set(0, 0.175, 0.152);
    addMesh(headPivot, nasal);

    // Dark T-shaped visor opening
    const tBarH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.045, 0.03)), mats.extraA || mats.clothPrimary);
    tBarH.position.set(0, 0.2, 0.145);
    addMesh(headPivot, tBarH, false);
    const tBarV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.065, 0.12, 0.03)), mats.extraA || mats.clothPrimary);
    tBarV.position.set(0, 0.14, 0.142);
    addMesh(headPivot, tBarV, false);

    // Subtle fierce eye glints deep inside T-visor
    const eyeL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.016, 0.015)), mats.eyeGlow);
    eyeL.position.set(0.05, 0.2, 0.162);
    addMesh(headPivot, eyeL, false);
    const eyeR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.016, 0.015)), mats.eyeGlow);
    eyeR.position.set(-0.05, 0.2, 0.162);
    addMesh(headPivot, eyeR, false);

    // Prominent sweeping crimson curved crest plume (ExtrudeGeometry arc!)
    plumeGroup = new THREE.Group();
    plumeGroup.position.set(0, 0.34, 0);
    headPivot.add(plumeGroup);

    const crestShape = new THREE.Shape();
    crestShape.moveTo(-0.04, 0.02);
    crestShape.quadraticCurveTo(0.02, 0.22, 0.22, 0.22);
    crestShape.quadraticCurveTo(0.28, 0.1, 0.18, 0.0);
    crestShape.quadraticCurveTo(0.08, 0.08, -0.02, 0.02);
    crestShape.quadraticCurveTo(-0.24, 0.14, -0.26, -0.14);
    crestShape.quadraticCurveTo(-0.18, -0.04, -0.06, 0.02);
    crestShape.closePath();

    const crestGeo = trackGeo(
      new THREE.ExtrudeGeometry(crestShape, {
        depth: 0.048,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
      })
    );
    crestGeo.translate(0, 0, -0.024);
    const crestMesh = new THREE.Mesh(crestGeo, mats.accentGlow);
    crestMesh.rotation.y = -Math.PI / 2; // Align sweep along +Z/-Z!
    addMesh(plumeGroup, crestMesh, true, 0.014);

    const crestBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.05, 0.22)), mats.metalDark);
    crestBase.position.y = 0.02;
    addMesh(plumeGroup, crestBase);
  } else if (id === 'crow') {
    // Pitch-black shadowed face under pointed tattered hood + glowing lime-yellow eyes
    const faceShadow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.135, 12, 10)), mats.extraA || mats.clothPrimary);
    faceShadow.position.set(0, 0.17, 0.02);
    addMesh(headPivot, faceShadow, false);

    // Lower jaw/chin hint in tan skin
    const chin = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 10, 8)), mats.skin);
    chin.position.set(0, 0.11, 0.055);
    addMesh(headPivot, chin);

    // Pointed jagged tattered hood
    const hood = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.23, 0.44, 10)), mats.clothPrimary);
    hood.position.set(0, 0.29, -0.04);
    hood.rotation.x = -0.26;
    addMesh(headPivot, hood, true, 0.016);

    const cowl = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.22, 12, 1, true, Math.PI * 0.25, Math.PI * 1.5)),
      mats.clothPrimary
    );
    cowl.position.set(0, 0.16, 0.0);
    addMesh(headPivot, cowl, true, 0.013);

    // Jagged hood drapes over shoulders
    const drapeL = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.09, 0.28, 5)), mats.clothPrimary);
    drapeL.position.set(0.17, 0.01, 0.06);
    drapeL.rotation.x = Math.PI;
    addMesh(headPivot, drapeL);
    const drapeR = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.09, 0.28, 5)), mats.clothPrimary);
    drapeR.position.set(-0.17, 0.01, 0.06);
    drapeR.rotation.x = Math.PI;
    addMesh(headPivot, drapeR);

    // Sharp glowing lime-yellow eyes inside black hood shadow!
    const eyeL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 8, 6)), mats.eyeGlow);
    eyeL.scale.set(1.2, 0.65, 0.5);
    eyeL.position.set(0.052, 0.185, 0.14);
    eyeL.rotation.z = -0.2;
    addMesh(headPivot, eyeL, false);
    const eyeR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 8, 6)), mats.eyeGlow);
    eyeR.scale.set(1.2, 0.65, 0.5);
    eyeR.position.set(-0.052, 0.185, 0.14);
    eyeR.rotation.z = 0.2;
    addMesh(headPivot, eyeR, false);
  } else if (id === 'mushroom') {
    // Pale stem face deeply shadowed under wide conical mushroom cap
    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 14, 12)), mats.skin);
    head.position.y = 0.15;
    addMesh(headPivot, head, true, 0.014);

    // Two large glowing oval cyan eyes!
    const eyeL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 10, 8)), mats.eyeGlow);
    eyeL.scale.set(0.85, 1.35, 0.6);
    eyeL.position.set(0.065, 0.145, 0.155);
    addMesh(headPivot, eyeL, false);
    const eyeR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 10, 8)), mats.eyeGlow);
    eyeR.scale.set(0.85, 1.35, 0.6);
    eyeR.position.set(-0.065, 0.145, 0.155);
    addMesh(headPivot, eyeR, false);

    // Wide, conical, organic mossy mushroom cap (LatheGeometry profile matching reference!)
    const capPts = [
      new THREE.Vector2(0.0, 0.45),
      new THREE.Vector2(0.11, 0.41),
      new THREE.Vector2(0.24, 0.29),
      new THREE.Vector2(0.41, 0.14),
      new THREE.Vector2(0.56, 0.02),
      new THREE.Vector2(0.54, -0.02),
      new THREE.Vector2(0.22, 0.05),
      new THREE.Vector2(0.0, 0.06),
    ];
    const capGeo = trackGeo(new THREE.LatheGeometry(capPts, 24));
    const cap = new THREE.Mesh(capGeo, mats.metalLight);
    cap.position.y = 0.24;
    cap.rotation.x = -0.05;
    addMesh(headPivot, cap, true, 0.018);

    // Painted gill underside cone
    const gillCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.52, 0.12, 22, 1, true)), mats.extraA || mats.metalDark);
    gillCone.position.y = 0.26;
    gillCone.rotation.x = -0.05;
    addMesh(headPivot, gillCone, false);

    // Raised 3D mossy warts + glowing cyan bioluminescent crystals on top & rim!
    const cyanCrystals: Array<[number, number, number, number]> = [
      [0.04, 0.66, 0.08, 0.068],
      [-0.22, 0.49, 0.18, 0.06],
      [0.25, 0.46, 0.22, 0.065],
      [0.44, 0.31, 0.14, 0.055],
      [-0.42, 0.31, 0.18, 0.052],
      [-0.14, 0.42, -0.32, 0.055],
      [0.28, 0.38, -0.26, 0.05],
    ];
    for (const [sx, sy, sz, sr] of cyanCrystals) {
      const crys = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(sr, 0)), mats.accentGlow);
      crys.position.set(sx, sy, sz);
      crys.scale.set(0.9, 1.25, 0.9);
      addMesh(headPivot, crys, false);
    }

    const warts: Array<[number, number, number, number]> = [
      [-0.08, 0.56, 0.18, 0.052],
      [0.18, 0.54, -0.1, 0.048],
      [-0.3, 0.39, -0.1, 0.055],
      [0.34, 0.37, 0.24, 0.046],
    ];
    for (const [wx, wy, wz, wr] of warts) {
      const wart = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(wr, 8, 6)), mats.gold);
      wart.scale.set(1.2, 0.65, 1.2);
      wart.position.set(wx, wy, wz);
      addMesh(headPivot, wart);
    }

    // Softly floating cyan spore particles orbiting Mycel!
    sporeGroup = new THREE.Group();
    sporeGroup.position.y = 0.2;
    headPivot.add(sporeGroup);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const rad = 0.62 + (i % 2) * 0.16;
      const orb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.036, 0)), mats.accentGlow);
      orb.scale.set(0.75, 1.45, 0.75);
      orb.position.set(Math.cos(ang) * rad, ((i % 3) - 1) * 0.26, Math.sin(ang) * rad);
      sporeGroup.add(orb);
    }
  } else {
    // Vesper (preserved intact!)
    const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.105, 0.1, 8)), mats.metalDark);
    neck.position.y = 0.04;
    addMesh(headPivot, neck);

    const helm = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.155, 14, 12)), mats.metalDark);
    helm.scale.set(0.95, 1.12, 1.1);
    helm.position.y = 0.2;
    addMesh(headPivot, helm);

    const visor = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.135, 0.18, 4)), mats.metalLight);
    visor.rotation.x = Math.PI / 2;
    visor.rotation.y = Math.PI / 4;
    visor.position.set(0, 0.18, 0.13);
    addMesh(headPivot, visor);

    const crest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.09, 0.26)), mats.gold);
    crest.position.set(0, 0.34, -0.02);
    addMesh(headPivot, crest);

    const slit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.024, 0.02)), mats.eyeGlow);
    slit.position.set(0, 0.195, 0.195);
    addMesh(headPivot, slit, false);
  }

  // Flowing 3-segment articulated Cape / Scarf Tail on Back of Torso
  const capeSegs: THREE.Group[] = [];
  if (id === 'mushroom') {
    // Flowing green scarf tail behind Mycel
    scarfTail = new THREE.Group();
    scarfTail.position.set(0.05, 0.38, -0.2);
    torsoPivot.add(scarfTail);
    const tailA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.28, 0.035)), mats.clothSecondary);
    tailA.position.y = -0.14;
    addMesh(scarfTail, tailA);
    capeSegs.push(scarfTail);
  } else {
    let parentObj: THREE.Object3D = torsoPivot;
    let startY = 0.44;
    let startZ = -0.16;
    for (let i = 0; i < 3; i++) {
      const segPivot = new THREE.Group();
      segPivot.position.set(id === 'spartan' ? -0.06 : 0, startY, startZ);
      parentObj.add(segPivot);

      const segW = (id === 'crow' ? 0.36 : 0.44) + i * 0.08;
      const segH = 0.32;
      const capeMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segW, segH, 0.028)), i % 2 === 0 ? mats.capeOuter : mats.capeInner);
      capeMesh.position.y = -segH * 0.5;
      addMesh(segPivot, capeMesh);

      if (i === 0 && id === 'knight') {
        const trim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segW + 0.04, 0.04, 0.04)), mats.gold);
        trim.position.y = -0.02;
        addMesh(segPivot, trim);
      }

      capeSegs.push(segPivot);
      parentObj = segPivot;
      startY = -segH;
      startZ = 0;
    }
  }

  // Left (+X) & Right (-X) Articulated Arms
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.275, id === 'mushroom' ? 0.36 : 0.43, 0);
    torsoPivot.add(shoulder);

    // Shoulder armor / mushroom pauldron
    if (id === 'knight') {
      const pauldron = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6)), mats.gold);
      pauldron.position.set(side * 0.02, 0.03, 0);
      pauldron.rotation.z = -side * 0.35;
      addMesh(shoulder, pauldron);
    } else if (id === 'mushroom' && side === 1) {
      // Wooden/mushroom-cap pauldron studded with cyan crystal on LEFT shoulder (+X)
      const paulCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)), mats.extraC || mats.wood);
      paulCap.position.set(0.04, 0.04, 0);
      paulCap.rotation.z = -0.35;
      addMesh(shoulder, paulCap, true, 0.014);
      const paulGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.045, 0)), mats.accentGlow);
      paulGem.position.set(0.11, 0.08, 0.05);
      addMesh(shoulder, paulGem, false);
    } else if (id === 'crow') {
      // Upper arm band
      const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.064, 0.064, 0.04, 10)), mats.leather);
      band.position.y = -0.11;
      addMesh(shoulder, band);
    }

    const upperArmMat =
      id === 'knight'
        ? mats.metalDark
        : id === 'mushroom'
        ? mats.clothPrimary
        : id === 'spartan' && side === 1
        ? mats.skinLeftArm || mats.skin
        : mats.skin;
    const upperArm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.058, 0.18, 4, 10)), upperArmMat);
    upperArm.position.y = -0.14;
    addMesh(shoulder, upperArm, true, 0.012);

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    const forearmMat =
      id === 'spartan' || id === 'knight' ? mats.metalLight : id === 'crow' ? mats.clothSecondary : mats.leather;
    const forearm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.048, 0.24, 10)), forearmMat);
    forearm.position.y = -0.12;
    addMesh(elbow, forearm, true, 0.012);

    if (id === 'spartan') {
      // Angular forearm shield plate on both arms + big spike on LEFT bracer (+X)
      const bracerShield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.22, 0.13)), mats.metalDark);
      bracerShield.position.set(side * 0.045, -0.12, 0);
      addMesh(elbow, bracerShield);
      if (side === 1) {
        const spike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.032, 0.11, 6)), mats.metalLight);
        spike.rotation.z = -Math.PI / 2;
        spike.position.set(0.11, -0.12, 0);
        addMesh(elbow, spike, true, 0.01);
      }
    }

    const hand = new THREE.Group();
    hand.position.y = -0.25;
    elbow.add(hand);

    const fist = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 8, 8)), id === 'knight' ? mats.metalDark : mats.skin);
    addMesh(hand, fist, true, 0.01);

    return { shoulder, elbow, hand };
  };

  // Right arm (weapon) at -X, Left arm (offhand) at +X
  const armR = buildArm(-1);
  const armL = buildArm(1);

  // Offhand Round Wooden Shield with Mossy Green + Cyan Core on Mycel's LEFT Forearm (+X)
  if (id === 'mushroom') {
    const shield = new THREE.Group();
    shield.position.set(0.085, -0.12, 0.03);
    shield.rotation.y = Math.PI / 2;
    armL.elbow.add(shield);

    const disc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.048, 18)), mats.extraB || mats.wood);
    disc.rotation.x = Math.PI / 2;
    addMesh(shield, disc, true, 0.015);

    const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.23, 0.028, 8, 18)), mats.wood);
    addMesh(shield, rim);

    const boss = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.068, 0)), mats.accentGlow);
    boss.position.z = 0.038;
    addMesh(shield, boss, false);
  }

  // Perched Black Crow Companion on Corvus's RIGHT Shoulder (-X), attached to torsoPivot so it tracks torso motion!
  let crowGroup: THREE.Group | undefined;
  let crowWingL: THREE.Group | undefined;
  let crowWingR: THREE.Group | undefined;

  if (id === 'crow') {
    crowGroup = new THREE.Group();
    crowGroup.position.set(-0.26, 0.54, 0.02); // Right shoulder (-X)!
    torsoPivot.add(crowGroup);

    const crowMat = mats.extraB || mats.clothPrimary;
    const crowBody = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 12, 10)), crowMat);
    crowBody.scale.set(0.9, 1.15, 1.35);
    addMesh(crowGroup, crowBody, true, 0.012);

    const tail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.055, 0.16, 5)), crowMat);
    tail.rotation.x = -Math.PI * 0.68;
    tail.position.set(0, -0.05, -0.13);
    addMesh(crowGroup, tail);

    const crowHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.064, 10, 8)), crowMat);
    crowHead.position.set(0, 0.11, 0.055);
    addMesh(crowGroup, crowHead, true, 0.01);

    const beak = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.028, 0.095, 6)), mats.metalDark);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.11, 0.135);
    addMesh(crowGroup, beak, true, 0.008);

    // Glowing green-yellow eyes on crow!
    const cEyeL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.017, 6, 6)), mats.eyeGlow);
    cEyeL.position.set(0.042, 0.12, 0.092);
    addMesh(crowGroup, cEyeL, false);
    const cEyeR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.017, 6, 6)), mats.eyeGlow);
    cEyeR.position.set(-0.042, 0.12, 0.092);
    addMesh(crowGroup, cEyeR, false);

    crowWingL = new THREE.Group();
    crowWingL.position.set(0.065, 0.02, -0.02);
    crowGroup.add(crowWingL);
    const wL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.022, 0.13)), crowMat);
    wL.position.x = 0.085;
    addMesh(crowWingL, wL);

    crowWingR = new THREE.Group();
    crowWingR.position.set(-0.065, 0.02, -0.02);
    crowGroup.add(crowWingR);
    const wR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.022, 0.13)), crowMat);
    wR.position.x = -0.085;
    addMesh(crowWingR, wR);
  }

  // Weapon attached to Right Hand
  const weaponPivot = new THREE.Group();
  weaponPivot.rotation.x = Math.PI * 0.45;
  armR.hand.add(weaponPivot);

  const weaponModel =
    id === 'spartan'
      ? buildSpartanCleaver(mats, trackGeo, addWeaponWithOutline)
      : id === 'crow'
      ? buildCrowMaul(mats, trackGeo, addWeaponWithOutline)
      : id === 'mushroom'
      ? buildMushroomMace(mats, trackGeo, addWeaponWithOutline)
      : buildKnightGreatsword(mats, trackGeo);
  weaponModel.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      flashMeshes.push(obj as THREE.Mesh);
    }
  });
  weaponPivot.add(weaponModel);

  const emissiveMaterials = [mats.eyeGlow, mats.accentGlow];

  return {
    characterId: id,
    root,
    turnGroup,
    bodyGroup,
    pelvis,
    torsoPivot,
    headPivot,
    hipL: legL.hip,
    kneeL: legL.knee,
    ankleL: legL.ankle,
    hipR: legR.hip,
    kneeR: legR.knee,
    ankleR: legR.ankle,
    shoulderL: armL.shoulder,
    elbowL: armL.elbow,
    shoulderR: armR.shoulder,
    elbowR: armR.elbow,
    handR: armR.hand,
    weaponPivot,
    capeSegs,
    crowGroup,
    crowWingL,
    crowWingR,
    sporeGroup,
    plumeGroup,
    scarfTail,
    flashMeshes,
    emissiveMaterials,
    shadowDisc,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of allMaterials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
