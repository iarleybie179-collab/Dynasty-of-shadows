import React, { useEffect, useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { getCharacterDef } from '../game/characters';
import { CharacterId } from '../game/types';

const COVER_IMAGE_URL = '/assets/aistudio/IMG-20261129-WA3628_b13ad86c.jpg';

interface MainMenuProps {
  selectedSkin: CharacterId;
  muted: boolean;
  compact?: boolean;
  onToggleMute: () => void;
  onStartGame: () => void;
  onOpenShop: () => void;
  onOpenOptions: () => void;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  warm: boolean;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  selectedSkin,
  muted,
  compact = false,
  onToggleMute,
  onStartGame,
  onOpenShop,
  onOpenOptions,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const emberCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeChar = getCharacterDef(selectedSkin);

  // Lightweight atmospheric ember & ash motes overlay sized to the horizontal stage
  useEffect(() => {
    const canvas = emberCanvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = root.clientWidth || 800;
    let height = root.clientHeight || 450;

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

    const embers: Ember[] = Array.from({ length: 28 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 14,
      vy: -(12 + Math.random() * 22),
      size: 1.2 + Math.random() * 2.1,
      alpha: 0.25 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      warm: i % 3 !== 0,
    }));

    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, width, height);

      for (const e of embers) {
        e.phase += dt * 1.9;
        e.x += (e.vx + Math.sin(e.phase) * 9) * dt;
        e.y += e.vy * dt;

        if (e.y < -12) {
          e.y = height + 10;
          e.x = Math.random() * width;
        }
        if (e.x < -12) e.x = width + 10;
        if (e.x > width + 12) e.x = -10;

        const flicker = 0.65 + 0.35 * Math.sin(e.phase * 2.1);
        ctx.globalAlpha = e.alpha * flicker;
        ctx.fillStyle = e.warm ? '#f59e0b' : '#cbd5e1';
        ctx.fillRect(Math.round(e.x), Math.round(e.y), e.size, e.size);
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  const handleStart = () => {
    soundEngine.playUiClick(true);
    onStartGame();
  };

  const handleShop = () => {
    soundEngine.playUiClick(false);
    onOpenShop();
  };

  const handleOptions = () => {
    soundEngine.playUiClick(false);
    onOpenOptions();
  };

  const buttonBase =
    'group relative flex w-full cursor-pointer items-center justify-center border bg-gradient-to-b px-5 font-display font-semibold tracking-[0.14em] uppercase transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5be6b] active:scale-[0.985]';

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 z-20 flex flex-col justify-between overflow-hidden bg-[#06090f] select-none"
    >
      {/* Full-Bleed Horizontal Cover Art Layer */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src={COVER_IMAGE_URL}
          alt="Dynasty of Shadows"
          className="h-full w-full object-cover object-center"
        />
        {/* Subtle edge vignette without obscuring the central sanctuary */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 84% 80% at 50% 44%, transparent 44%, rgba(4,6,11,0.5) 82%, rgba(4,6,11,0.86) 100%)',
          }}
        />
        {/* Soft obsidian feather behind the lower-center button dock */}
        <div
          className="absolute inset-x-0 bottom-0 h-[46%]"
          style={{
            background:
              'radial-gradient(ellipse 38% 82% at 50% 80%, rgba(6,9,15,0.95) 32%, rgba(6,9,15,0.74) 65%, transparent 100%)',
          }}
        />
      </div>

      {/* Atmospheric Ember & Ash Particles */}
      <canvas
        ref={emberCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Top Bar: Quiet Audio Mute Button */}
      <header className={`relative z-10 flex w-full items-center justify-end ${compact ? 'p-2.5' : 'p-4 sm:p-5'}`}>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Ativar áudio' : 'Silenciar áudio'}
          className="flex h-10 w-10 cursor-pointer items-center justify-center border border-[#49586e]/80 bg-[#0b1018]/85 text-slate-200 shadow-lg transition-colors hover:border-[#c89b44] hover:text-white"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </header>

      {/* Bottom Interactive Dock: Active Skin Line + 3 Dark Gothic Buttons */}
      <nav
        aria-label="Menu Principal"
        className={`relative z-10 mx-auto flex w-full flex-col items-center px-4 ${
          compact ? 'max-w-[265px] pb-2.5' : 'max-w-[330px] pb-6 sm:pb-8'
        }`}
      >
        <p
          className={`text-center tracking-wide text-slate-300/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
            compact ? 'mb-1.5 text-[10px]' : 'mb-2 text-xs'
          }`}
        >
          Skin ativa:{' '}
          <span className="font-display font-semibold text-[#e8c67a]">
            {activeChar.name}
          </span>
          {' · '}
          <span className="text-slate-400">{activeChar.title}</span>
        </p>

        <div className={`flex w-full flex-col ${compact ? 'gap-1.5' : 'gap-2.5'}`}>
          <button
            type="button"
            onClick={handleStart}
            className={`${buttonBase} border-[#b48b3e] from-[#232c3d] via-[#171f2d] to-[#101621] text-[#f5e7c8] shadow-[inset_0_1px_0_rgba(255,232,179,0.24),0_8px_22px_rgba(0,0,0,0.85)] hover:border-[#e5be6b] hover:from-[#5d151d] hover:via-[#431017] hover:to-[#280a0f] hover:text-white ${
              compact ? 'min-h-[36px] py-1.5 text-xs' : 'min-h-[46px] py-2.5 text-sm sm:text-base'
            }`}
          >
            <span className="pointer-events-none absolute left-2 h-2 w-2 rotate-45 border border-[#b48b3e]/70 bg-[#1a2230] transition-colors group-hover:border-[#f5e7c8]" />
            <span>Início da História</span>
            <span className="pointer-events-none absolute right-2 h-2 w-2 rotate-45 border border-[#b48b3e]/70 bg-[#1a2230] transition-colors group-hover:border-[#f5e7c8]" />
          </button>

          <button
            type="button"
            onClick={handleShop}
            className={`${buttonBase} border-[#51637e] from-[#1c2433] via-[#141b27] to-[#0d121b] text-slate-100 shadow-[inset_0_1px_0_rgba(203,213,225,0.16),0_8px_20px_rgba(0,0,0,0.85)] hover:border-[#c89b44] hover:from-[#263145] hover:to-[#131a27] hover:text-[#f5e7c8] ${
              compact ? 'min-h-[34px] py-1 text-xs' : 'min-h-[44px] py-2 text-sm sm:text-base'
            }`}
          >
            <span className="pointer-events-none absolute left-2 h-2 w-2 rotate-45 border border-[#5a6c87] bg-[#141b27] transition-colors group-hover:border-[#c89b44]" />
            <span>Loja</span>
            <span className="pointer-events-none absolute right-2 h-2 w-2 rotate-45 border border-[#5a6c87] bg-[#141b27] transition-colors group-hover:border-[#c89b44]" />
          </button>

          <button
            type="button"
            onClick={handleOptions}
            className={`${buttonBase} border-[#51637e] from-[#1c2433] via-[#141b27] to-[#0d121b] text-slate-100 shadow-[inset_0_1px_0_rgba(203,213,225,0.16),0_8px_20px_rgba(0,0,0,0.85)] hover:border-[#c89b44] hover:from-[#263145] hover:to-[#131a27] hover:text-[#f5e7c8] ${
              compact ? 'min-h-[34px] py-1 text-xs' : 'min-h-[44px] py-2 text-sm sm:text-base'
            }`}
          >
            <span className="pointer-events-none absolute left-2 h-2 w-2 rotate-45 border border-[#5a6c87] bg-[#141b27] transition-colors group-hover:border-[#c89b44]" />
            <span>Opções</span>
            <span className="pointer-events-none absolute right-2 h-2 w-2 rotate-45 border border-[#5a6c87] bg-[#141b27] transition-colors group-hover:border-[#c89b44]" />
          </button>
        </div>
      </nav>
    </div>
  );
};
