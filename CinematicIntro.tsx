import React, { useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { soundEngine } from '../game/audio';

const INTRO_IMAGE_1 = '/assets/aistudio/IMG_20261129_083328_9cd96b7b.png';

interface CinematicIntroProps {
  compact?: boolean;
  onComplete: () => void;
}

interface IntroParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  shard: boolean;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export const CinematicIntro: React.FC<CinematicIntroProps> = ({
  compact = false,
  onComplete,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const img1LayerRef = useRef<HTMLDivElement | null>(null);
  const lightSweepRef = useRef<HTMLDivElement | null>(null);
  const energyPulseRef = useRef<HTMLDivElement | null>(null);
  const studioStageRef = useRef<HTMLDivElement | null>(null);
  const studioSweepRef = useRef<HTMLDivElement | null>(null);
  const aiStageRef = useRef<HTMLDivElement | null>(null);
  const aiLineRef = useRef<HTMLDivElement | null>(null);
  const creditsStageRef = useRef<HTMLDivElement | null>(null);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const skipRequestedAtRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const mountTimeRef = useRef<number>(performance.now());

  const triggerSkip = () => {
    soundEngine.unlock();
    if (skipRequestedAtRef.current === null && !finishedRef.current) {
      skipRequestedAtRef.current = performance.now();
    }
  };

  useEffect(() => {
    // Preload provided image
    const preload1 = new Image();
    preload1.src = INTRO_IMAGE_1;

    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );

    let width = root.clientWidth || 1280;
    let height = root.clientHeight || 720;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, root.clientWidth || window.innerWidth);
      height = Math.max(1, root.clientHeight || window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(root);
    window.addEventListener('resize', resize);

    const particles: IntroParticle[] = Array.from({ length: 56 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 18,
      vy: -(10 + Math.random() * 24),
      size: i % 5 === 0 ? 2.8 : 1.2 + Math.random() * 1.8,
      alpha: 0.28 + Math.random() * 0.62,
      phase: Math.random() * Math.PI * 2,
      shard: i % 4 === 0,
    }));

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        triggerSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const startNow = performance.now();
    mountTimeRef.current = startNow;
    let lastNow = startNow;
    let energySoundPlayed = false;
    let impactSoundPlayed = false;
    let rafId = 0;

    const TOTAL_END = 13.6;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const t = (now - startNow) / 1000;

      // Audio cues (play gracefully if AudioContext is unlocked)
      if (!energySoundPlayed && t >= 3.55) {
        energySoundPlayed = true;
        soundEngine.playIntroPulse('energy');
      }
      if (!impactSoundPlayed && t >= 5.9) {
        impactSoundPlayed = true;
        soundEngine.playIntroPulse('impact');
      }

      // Skip fade-out or natural Stage 6 fade-out into MainMenu
      let rootOpacity = 1;
      if (skipRequestedAtRef.current !== null) {
        const skipElapsed = (now - skipRequestedAtRef.current) / 1000;
        rootOpacity = clamp01(1 - skipElapsed / 0.35);
        if (skipElapsed >= 0.35 && !finishedRef.current) {
          finishedRef.current = true;
          onCompleteRef.current();
          return;
        }
      } else if (t >= 13.0) {
        rootOpacity = clamp01(1 - (t - 13.0) / 0.6);
        if (t >= TOTAL_END && !finishedRef.current) {
          finishedRef.current = true;
          onCompleteRef.current();
          return;
        }
      }

      root.style.opacity = rootOpacity.toFixed(3);

      // --- 1. Background Image Layer (zero distortion) ---
      // Image 1: Fade in at 0.45s->2.1s, smooth fade out through energy transition at 3.4s->5.2s; subtle aura during Stage 4
      const img1Intro =
        smoothstep(0.45, 2.1, t) * (1 - smoothstep(3.4, 5.2, t));
      const img1AiBackdrop =
        0.24 * smoothstep(8.5, 9.1, t) * (1 - smoothstep(10.25, 10.7, t));
      const img1Opacity = Math.max(img1Intro, img1AiBackdrop);
      const img1Scale = reducedMotion ? 1 : 1.01 + smoothstep(0.4, 5.2, t) * 0.065;
      const img1PanX = reducedMotion ? 0 : (smoothstep(0.4, 5.2, t) - 0.5) * 18;
      if (img1LayerRef.current) {
        img1LayerRef.current.style.opacity = img1Opacity.toFixed(3);
        img1LayerRef.current.style.transform = `translate3d(${img1PanX.toFixed(1)}px, 0, 0) scale(${img1Scale.toFixed(4)})`;
      }

      // Stage 1: Blue light sweep crossing screen (0.95s -> 2.75s)
      if (lightSweepRef.current) {
        const sweepT = smoothstep(0.95, 2.75, t);
        const sweepAlpha = Math.sin(sweepT * Math.PI) * 0.85;
        const sweepX = -35 + sweepT * 170;
        lightSweepRef.current.style.opacity = sweepAlpha.toFixed(3);
        lightSweepRef.current.style.transform = `translate3d(${sweepX.toFixed(1)}vw, 0, 0) skewX(-18deg)`;
      }

      // Stage 2: Technological blue energy surge growing and receding (3.55s -> 5.75s)
      if (energyPulseRef.current) {
        const pulseUp = smoothstep(3.55, 4.45, t);
        const pulseDown = 1 - smoothstep(4.55, 5.75, t);
        const pulseAlpha = pulseUp * pulseDown * 0.88;
        const pulseScale = 0.72 + pulseUp * 0.55;
        energyPulseRef.current.style.opacity = pulseAlpha.toFixed(3);
        energyPulseRef.current.style.transform = `scale(${pulseScale.toFixed(3)})`;
      }

      // Stage 3: Studio Logo ("IARLEY GAMES") 5.8s -> 8.5s
      if (studioStageRef.current) {
        const inOp = smoothstep(5.8, 6.45, t);
        const outOp = 1 - smoothstep(8.05, 8.5, t);
        const studioOp = inOp * outOp;
        const studioScale = reducedMotion ? 1 : 0.94 + inOp * 0.06 + (1 - outOp) * 0.02;
        studioStageRef.current.style.opacity = studioOp.toFixed(3);
        studioStageRef.current.style.transform = `scale(${studioScale.toFixed(4)})`;
      }
      if (studioSweepRef.current) {
        const sSweep = smoothstep(6.2, 7.55, t);
        studioSweepRef.current.style.opacity = (Math.sin(sSweep * Math.PI) * 0.9).toFixed(3);
        studioSweepRef.current.style.transform = `translate3d(${(-120 + sSweep * 240).toFixed(1)}%, 0, 0) skewX(-20deg)`;
      }

      // Stage 4: AI Presentation ("CRIADO COM IA") 8.5s -> 10.7s
      if (aiStageRef.current) {
        const inOp = smoothstep(8.5, 9.05, t);
        const outOp = 1 - smoothstep(10.25, 10.7, t);
        const aiOp = inOp * outOp;
        const yOff = reducedMotion ? 0 : (1 - inOp) * 14;
        aiStageRef.current.style.opacity = aiOp.toFixed(3);
        aiStageRef.current.style.transform = `translate3d(0, ${yOff.toFixed(1)}px, 0)`;
      }
      if (aiLineRef.current) {
        const lineW = smoothstep(8.65, 9.35, t);
        aiLineRef.current.style.transform = `scaleX(${lineW.toFixed(3)})`;
      }

      // Stage 5: Development Credits ("DESENVOLVIDO COM AUXÍLIO DE INTELIGÊNCIA ARTIFICIAL") 10.7s -> 13.0s
      if (creditsStageRef.current) {
        const inOp = smoothstep(10.7, 11.35, t);
        const outOp = 1 - smoothstep(12.45, 13.0, t);
        const credOp = inOp * outOp;
        const credScale = reducedMotion ? 1 : 0.97 + smoothstep(10.7, 12.9, t) * 0.04;
        creditsStageRef.current.style.opacity = credOp.toFixed(3);
        creditsStageRef.current.style.transform = `scale(${credScale.toFixed(4)})`;
      }

      // --- Blue Energy Particle & Fragment Canvas ---
      ctx.clearRect(0, 0, width, height);
      const particleIntroFade = smoothstep(0.15, 1.35, t);
      const particleEndFade = 1 - smoothstep(12.6, 13.3, t);
      const energyBoost =
        1 + smoothstep(3.5, 4.4, t) * (1 - smoothstep(4.6, 5.8, t)) * 2.2;
      const studioBoost =
        smoothstep(5.8, 6.4, t) * (1 - smoothstep(8.1, 8.5, t)) * 0.85;
      const speedMult = reducedMotion ? 0.25 : energyBoost + studioBoost;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += dt * 2.2;
        p.x += (p.vx * speedMult + Math.sin(p.phase) * 10) * dt;
        p.y += p.vy * speedMult * dt;

        if (p.y < -16) {
          p.y = height + 14;
          p.x = Math.random() * width;
        }
        if (p.x < -16) p.x = width + 14;
        if (p.x > width + 16) p.x = -14;

        const flicker = 0.55 + 0.45 * Math.sin(p.phase * 2.3);
        const alpha = p.alpha * flicker * particleIntroFade * particleEndFade;
        if (alpha <= 0.01) continue;

        ctx.globalAlpha = alpha;
        if (p.shard && energyBoost > 1.25) {
          // Luminous cyan/blue technological fragment during energy transition
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size * 2.4, Math.max(1.2, p.size * 0.65));
        } else {
          ctx.fillStyle = i % 3 === 0 ? '#93c5fd' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Subtle glowing halo around studio emblem during Stage 3
      if (t >= 5.8 && t <= 8.55) {
        const haloAlpha =
          smoothstep(5.8, 6.45, t) * (1 - smoothstep(8.05, 8.55, t)) * 0.34;
        if (haloAlpha > 0.01) {
          const cx = width * 0.5;
          const cy = height * 0.5;
          const rad = Math.min(width, height) * 0.42;
          const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
          grad.addColorStop(0, `rgba(56, 189, 248, ${haloAlpha})`);
          grad.addColorStop(0.45, `rgba(37, 99, 235, ${haloAlpha * 0.45})`);
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
        }
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleBackgroundTap = () => {
    // Allow brief 250ms window after mount so initial load clicks don't accidentally skip
    if (performance.now() - mountTimeRef.current > 250) {
      triggerSkip();
    }
  };

  return (
    <div
      ref={rootRef}
      onClick={handleBackgroundTap}
      role="region"
      aria-label="Abertura cinematográfica"
      className="absolute inset-0 z-40 overflow-hidden bg-black select-none"
    >
      {/* 1. First Provided Image Layer (Individual Asset — No Collage) */}
      <div
        ref={img1LayerRef}
        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 will-change-transform"
      >
        <img
          src={INTRO_IMAGE_1}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover object-center opacity-25 blur-xl"
        />
        <img
          src={INTRO_IMAGE_1}
          alt="Abertura tecnológica IA"
          className="relative h-full w-full object-contain object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 74% 82% at 50% 50%, transparent 45%, rgba(0,0,0,0.62) 80%, #000000 100%)',
          }}
        />
      </div>

      {/* Sweeping Light Beam Effect (Stage 1) */}
      <div
        ref={lightSweepRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[34vw] opacity-0 will-change-transform"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(56,189,248,0.12) 35%, rgba(186,230,253,0.42) 50%, rgba(56,189,248,0.12) 65%, transparent 100%)',
        }}
      />

      {/* Technological Energy Surge Overlay (Stage 2) */}
      <div
        ref={energyPulseRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 will-change-transform"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(125,211,252,0.42) 0%, rgba(37,99,235,0.28) 32%, rgba(2,6,23,0.5) 68%, transparent 100%)',
        }}
      />

      {/* Blue Particle & Luminous Shard Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* 3. Dedicated Studio Screen: IARLEY GAMES */}
      <div
        ref={studioStageRef}
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55 px-6 text-center opacity-0 will-change-transform"
      >
        <div className="relative overflow-hidden px-6 py-3">
          <h1
            className={`font-display font-bold tracking-[0.22em] text-white uppercase drop-shadow-[0_0_26px_rgba(56,189,248,0.85)] ${
              compact ? 'text-2xl sm:text-4xl' : 'text-4xl sm:text-6xl'
            }`}
          >
            IARLEY GAMES
          </h1>
          <div
            ref={studioSweepRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-0"
            style={{
              background:
                'linear-gradient(90deg, transparent, rgba(186,230,253,0.55), transparent)',
            }}
          />
        </div>
        <div className="mt-1 h-[2px] w-40 bg-gradient-to-r from-transparent via-sky-400 to-transparent shadow-[0_0_16px_rgba(56,189,248,0.9)] sm:w-64" />
      </div>

      {/* 4. Separate AI Screen: CRIADO COM IA */}
      <div
        ref={aiStageRef}
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/68 px-6 text-center opacity-0 will-change-transform"
      >
        <p
          className={`font-semibold tracking-[0.26em] text-sky-100 uppercase drop-shadow-[0_0_20px_rgba(56,189,248,0.7)] ${
            compact ? 'text-xl sm:text-3xl' : 'text-3xl sm:text-5xl'
          }`}
        >
          CRIADO COM <span className="text-sky-400">IA</span>
        </p>
        <div
          ref={aiLineRef}
          className="mt-3 h-[2px] w-48 origin-center bg-gradient-to-r from-transparent via-sky-400 to-transparent shadow-[0_0_14px_rgba(56,189,248,0.9)] sm:w-72"
        />
      </div>

      {/* 5. Separate Development Credits Screen */}
      <div
        ref={creditsStageRef}
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/78 px-6 text-center opacity-0 will-change-transform"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-56 w-[70%] rounded-full bg-sky-500/15 blur-3xl"
        />
        <p
          className={`relative max-w-3xl font-medium tracking-[0.18em] text-balance text-slate-100 uppercase drop-shadow-[0_0_18px_rgba(56,189,248,0.6)] ${
            compact ? 'text-sm leading-relaxed sm:text-xl' : 'text-lg leading-relaxed sm:text-3xl'
          }`}
        >
          DESENVOLVIDO COM AUXÍLIO DE{' '}
          <span className="font-semibold text-sky-300">INTELIGÊNCIA ARTIFICIAL</span>
        </p>
      </div>

      {/* Discreet Skip Intro Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          triggerSkip();
        }}
        className={`absolute right-3 bottom-3 z-50 flex cursor-pointer items-center gap-1 border border-sky-400/40 bg-[#050b16]/80 font-medium tracking-[0.14em] text-sky-100 uppercase backdrop-blur-xs transition-colors hover:border-sky-300 hover:bg-sky-950/85 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 sm:right-5 sm:bottom-5 ${
          compact ? 'min-h-[36px] px-3 py-1 text-[10px]' : 'min-h-[42px] px-4 py-2 text-xs'
        }`}
      >
        <span>Pular</span>
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
