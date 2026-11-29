import React, { useEffect, useRef, useState } from 'react';
import { CinematicIntro } from './components/CinematicIntro';
import { GameHud } from './components/GameHud';
import { MainMenu } from './components/MainMenu';
import { OptionsModal } from './components/OptionsModal';
import { SkinShopModal } from './components/SkinShopModal';
import { TouchControls } from './components/TouchControls';
import { soundEngine } from './game/audio';
import { GameEngine } from './game/engine';
import { PixelHeroOverlay } from './game/pixelHeroOverlay';
import {
  GameSettings,
  getDefaultSettings,
  loadSettings,
  saveSettings,
} from './game/settings';
import { CharacterId, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  characterId: 'spartan',
  hp: 120,
  maxHp: 120,
  trailHp: 120,
  mp: 80,
  maxMp: 80,
  vials: 5,
  maxVials: 13,
  essence: 0,
  crescentUnlocked: false,
  parryUnlocked: false,
  crescentReady: false,
  parryReady: false,
  dashReady: true,
  bossName: null,
  bossHp: 0,
  bossMaxHp: 1,
  bannerText: null,
  interactPrompt: null,
  enemiesSlain: 0,
  totalEnemies: 6,
  chestsOpened: 0,
  totalChests: 2,
  gamepadConnected: false,
  elapsedSeconds: 0,
};

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

type MenuModal = 'none' | 'shop' | 'options';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const settingsRef = useRef<GameSettings>(settings);
  settingsRef.current = settings;

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    characterId: settings.selectedSkin,
  }));
  const [menuModal, setMenuModal] = useState<MenuModal>('none');
  const menuModalRef = useRef<MenuModal>(menuModal);
  menuModalRef.current = menuModal;

  const [showIntro, setShowIntro] = useState(true);
  const showIntroRef = useRef(showIntro);
  showIntroRef.current = showIntro;

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const updateViewport = () => {
      const w = window.visualViewport?.width ?? window.innerWidth;
      const h = window.visualViewport?.height ?? window.innerHeight;
      setViewport({ w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) });
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
    };
  }, []);

  useEffect(() => {
    const initialSettings = settingsRef.current;
    soundEngine.setMuted(initialSettings.muted);
    soundEngine.setMasterVolume(initialSettings.masterVolume);
    soundEngine.setSfxVolume(initialSettings.sfxVolume);

    const engine = new GameEngine((snapshot) => {
      setHud(snapshot);
    });
    engine.setCharacter(initialSettings.selectedSkin);
    engineRef.current = engine;

    const canvas = canvasRef.current;
    const threeMount = threeMountRef.current;
    if (!canvas || !threeMount) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const threeOverlay = new PixelHeroOverlay(threeMount, initialSettings.selectedSkin);

    const WORLD_VIEW_W = 1280;
    const WORLD_VIEW_H = 720;
    canvas.width = 640;
    canvas.height = 360;
    ctx.imageSmoothingEnabled = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
      ) {
        e.preventDefault();
      }
      if (engine.getPhase() === 'TITLE') {
        if (showIntroRef.current) return;
        if (e.code === 'Escape' && menuModalRef.current !== 'none') {
          setMenuModal('none');
          return;
        }
        if (
          menuModalRef.current === 'none' &&
          (e.code === 'Enter' || e.code === 'Space') &&
          !(document.activeElement instanceof HTMLButtonElement)
        ) {
          engine.startGame();
        }
        return;
      }
      engine.handleKeyDown(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engine.handleKeyUp(e.code);
    };

    const onBlur = () => {
      engine.clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      engine.step(rawDt, WORLD_VIEW_W, WORLD_VIEW_H, ctx);
      threeOverlay.syncAndRender(engine.getThreeSyncState());
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      threeOverlay.dispose();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const updateSettings = (patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next: GameSettings = { ...prev, ...patch };
      saveSettings(next);
      if (patch.muted !== undefined) soundEngine.setMuted(next.muted);
      if (patch.masterVolume !== undefined) soundEngine.setMasterVolume(next.masterVolume);
      if (patch.sfxVolume !== undefined) soundEngine.setSfxVolume(next.sfxVolume);
      if (patch.selectedSkin !== undefined) {
        engineRef.current?.setCharacter(next.selectedSkin);
      }
      return next;
    });
  };

  const handleResetDefaults = () => {
    const defaults = getDefaultSettings();
    const preservedSkin = settings.selectedSkin;
    const next: GameSettings = { ...defaults, selectedSkin: preservedSkin };
    saveSettings(next);
    setSettings(next);
    soundEngine.setMuted(next.muted);
    soundEngine.setMasterVolume(next.masterVolume);
    soundEngine.setSfxVolume(next.sfxVolume);
  };

  const handleToggleMute = () => {
    const nextMuted = !settings.muted;
    updateSettings({ muted: nextMuted });
    if (!nextMuted) {
      soundEngine.playUiClick(false);
    }
  };

  const handleToggleTouch = () => {
    updateSettings({ showTouch: !settings.showTouch });
  };

  const handleStart = () => {
    soundEngine.unlock();
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: 'landscape') => Promise<void>;
      };
      orientation?.lock?.('landscape').catch(() => {});
    } catch {
      // Ignore if browser or iframe restricts orientation lock
    }
    setMenuModal('none');
    engineRef.current?.setCharacter(settings.selectedSkin);
    engineRef.current?.startGame();
  };

  const handleRestart = () => {
    engineRef.current?.restartGame();
  };

  const handleResume = () => {
    engineRef.current?.togglePause();
  };

  const handleContinueAfterVictory = () => {
    engineRef.current?.resumeContinueAfterVictory();
  };

  const handleSelectCharacter = (id: CharacterId) => {
    updateSettings({ selectedSkin: id });
  };

  const handleSwitchHero = () => {
    setMenuModal('none');
    engineRef.current?.returnToTitle();
  };

  const isPortraitViewport = viewport.h > viewport.w;
  const stageW = isPortraitViewport ? viewport.h : viewport.w;
  const stageH = isPortraitViewport ? viewport.w : viewport.h;
  const compact = stageH < 520;
  const gameW = Math.min(stageW, (stageH * 16) / 9);
  const gameH = Math.min(stageH, (stageW * 9) / 16);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#05070b]">
      {/* Always-Horizontal Stage (rotates 90deg seamlessly when viewport is vertical) */}
      <div
        className="relative flex items-center justify-center overflow-hidden bg-[#05070b]"
        style={
          isPortraitViewport
            ? {
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: `${stageW}px`,
                height: `${stageH}px`,
                transform: 'translate(-50%, -50%) rotate(90deg)',
                transformOrigin: 'center center',
              }
            : {
                width: `${stageW}px`,
                height: `${stageH}px`,
              }
        }
      >
        {/* Locked 16:9 Viewport Housing Both 2D Pixel World & Pixel Hero Overlay */}
        <div
          className="relative"
          style={{ width: `${gameW}px`, height: `${gameH}px` }}
        >
          <canvas
            ref={canvasRef}
            onMouseDown={(e) => engineRef.current?.handleCanvasClick(e.button)}
            onContextMenu={(e) => e.preventDefault()}
            className="pixel-canvas block h-full w-full cursor-crosshair"
          />
          <div
            ref={threeMountRef}
            className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          />
        </div>

        {/* MAIN MENU & SUB-MODALS */}
        {hud.phase === 'TITLE' && (
          <>
            <MainMenu
              selectedSkin={settings.selectedSkin}
              muted={settings.muted}
              compact={compact}
              onToggleMute={handleToggleMute}
              onStartGame={handleStart}
              onOpenShop={() => setMenuModal('shop')}
              onOpenOptions={() => setMenuModal('options')}
            />

            {menuModal === 'shop' && (
              <SkinShopModal
                selectedSkin={settings.selectedSkin}
                compact={compact}
                onSelectSkin={handleSelectCharacter}
                onClose={() => setMenuModal('none')}
                onStartGame={handleStart}
              />
            )}

            {menuModal === 'options' && (
              <OptionsModal
                settings={settings}
                compact={compact}
                onUpdateSettings={updateSettings}
                onResetDefaults={handleResetDefaults}
                onClose={() => setMenuModal('none')}
              />
            )}

            {showIntro && (
              <CinematicIntro
                compact={compact}
                onComplete={() => setShowIntro(false)}
              />
            )}
          </>
        )}

        {/* ACTIVE GAME HUD */}
        {hud.phase !== 'TITLE' && (
          <GameHud
            hud={hud}
            muted={settings.muted}
            showTouch={settings.showTouch}
            showHints={settings.showHints}
            compact={compact}
            onToggleMute={handleToggleMute}
            onToggleTouch={handleToggleTouch}
            onPause={handleResume}
          />
        )}

        {/* OPTIONAL TOUCH CONTROLS */}
        {hud.phase === 'PLAYING' && settings.showTouch && (
          <TouchControls
            crescentUnlocked={hud.crescentUnlocked}
            canInteract={Boolean(hud.interactPrompt)}
            scale={settings.touchScale}
            opacity={settings.touchOpacity}
            compact={compact}
            onControl={(control, active) => engineRef.current?.setTouchButton(control, active)}
          />
        )}

        {/* PAUSE MODAL */}
        {hud.phase === 'PAUSED' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-3">
            <div
              className={`max-h-[94%] w-full max-w-xl overflow-y-auto border border-[#49586e] bg-[#0d121a] shadow-2xl ${
                compact ? 'p-4' : 'p-6'
              }`}
            >
              <h2
                className={`font-display text-center font-semibold tracking-wider text-slate-100 uppercase ${
                  compact ? 'text-lg' : 'text-2xl'
                }`}
              >
                Paused
              </h2>
              <div
                className={`grid grid-cols-2 border-y border-slate-800 text-xs text-slate-300 ${
                  compact ? 'mt-2.5 gap-x-5 gap-y-1.5 py-2.5' : 'mt-4 gap-x-6 gap-y-2 py-4'
                }`}
              >
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Move</span>
                  <span>A / D · Arrows</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Jump</span>
                  <span>Space / W</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Dash</span>
                  <span>Shift / K</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Slash</span>
                  <span>J / Left Click</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Crescent</span>
                  <span>L / Right Click</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Vial / Parry</span>
                  <span>Q · U · E (Chest)</span>
                </div>
              </div>

              <div className={`flex flex-wrap items-center justify-center gap-2.5 ${compact ? 'mt-3' : 'mt-5'}`}>
                <button
                  type="button"
                  onClick={handleResume}
                  className="cursor-pointer border border-[#b48b3e] bg-[#1a2230] px-5 py-2 text-xs font-semibold tracking-wider text-[#f3e4c4] uppercase transition-colors hover:bg-[#273347]"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={handleSwitchHero}
                  className="cursor-pointer border border-slate-700 bg-[#111620] px-4 py-2 text-xs font-semibold tracking-wider text-slate-300 uppercase transition-colors hover:border-slate-500 hover:text-white"
                >
                  Menu Principal
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="cursor-pointer border border-slate-700 bg-[#111620] px-4 py-2 text-xs font-semibold tracking-wider text-slate-300 uppercase transition-colors hover:border-slate-500 hover:text-white"
                >
                  Restart
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VICTORY / GAME OVER MODAL */}
        {(hud.phase === 'VICTORY' || hud.phase === 'GAME_OVER') && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-3">
            <div
              className={`max-h-[94%] w-full max-w-md overflow-y-auto border border-[#52627a] bg-[#0c1119] text-center shadow-2xl ${
                compact ? 'p-4' : 'p-7'
              }`}
            >
              <h2
                className={`font-display font-bold tracking-widest uppercase ${
                  compact ? 'text-2xl' : 'text-3xl'
                } ${hud.phase === 'VICTORY' ? 'text-[#f3e4c4]' : 'text-red-400'}`}
              >
                {hud.phase === 'VICTORY' ? 'Choir Silenced' : 'Fallen in Ash'}
              </h2>
              <p className="mt-1.5 text-xs text-slate-400">
                {hud.phase === 'VICTORY'
                  ? 'The eastern sanctuary lies still beneath the flickering vigil.'
                  : 'Your ember fades among the broken stonework.'}
              </p>

              <div
                className={`grid grid-cols-4 gap-2 border-y border-slate-800 text-left text-xs ${
                  compact ? 'mt-3 py-2.5' : 'mt-5 py-4'
                }`}
              >
                <div>
                  <div className="text-[11px] text-slate-400">Essence</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-100">
                    {hud.essence}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Time</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-100">
                    {formatTime(hud.elapsedSeconds)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Foes</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-100">
                    {hud.enemiesSlain}/{hud.totalEnemies}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Chests</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-100">
                    {hud.chestsOpened}/{hud.totalChests}
                  </div>
                </div>
              </div>

              <div className={`flex flex-wrap items-center justify-center gap-2.5 ${compact ? 'mt-3.5' : 'mt-6'}`}>
                {hud.phase === 'VICTORY' && (
                  <button
                    type="button"
                    onClick={handleContinueAfterVictory}
                    className="cursor-pointer border border-slate-600 bg-[#141b26] px-4 py-2 text-xs font-semibold tracking-wider text-slate-200 uppercase transition-colors hover:border-slate-400"
                  >
                    Explore Ruins
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSwitchHero}
                  className="cursor-pointer border border-slate-600 bg-[#141b26] px-4 py-2 text-xs font-semibold tracking-wider text-slate-200 uppercase transition-colors hover:border-slate-400"
                >
                  Menu Principal
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="cursor-pointer border border-[#b48b3e] bg-[#88131d] px-5 py-2 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-[#a31824]"
                >
                  Play Again
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
