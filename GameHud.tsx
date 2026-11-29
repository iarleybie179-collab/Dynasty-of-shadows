import React from 'react';
import { Gamepad2, Pause, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouch: boolean;
  showHints?: boolean;
  compact?: boolean;
  onToggleMute: () => void;
  onToggleTouch: () => void;
  onPause: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  showTouch,
  showHints = true,
  compact = false,
  onToggleMute,
  onToggleTouch,
  onPause,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const trailPct = Math.max(0, Math.min(100, (hud.trailHp / hud.maxHp) * 100));
  const mpPct = Math.max(0, Math.min(100, (hud.mp / hud.maxMp) * 100));
  const crestGem =
    hud.characterId === 'mushroom'
      ? '#22d3ee'
      : hud.characterId === 'crow'
      ? '#a3e635'
      : '#dc2626';

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-10 flex flex-col justify-between ${
        compact ? 'p-2.5' : 'p-4 sm:p-5'
      }`}
    >
      {/* Top Row: Top-Left Vitals & Top-Right Essence + Controls */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Gothic Vitals Cluster (matching reference layout) */}
        <div className="flex items-start gap-2.5">
          {/* Medallion Crest + Vial Counter below */}
          <div className="flex flex-col items-center">
            <div
              className={`relative flex items-center justify-center rounded-sm border border-[#52627a]/70 bg-[#0d121a]/90 shadow-lg ${
                compact ? 'h-10 w-10' : 'h-12 w-12'
              }`}
            >
              <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden="true">
                <path
                  d="M20 3 L24 14 L36 16 L26 23 L29 36 L20 29 L11 36 L14 23 L4 16 L16 14 Z"
                  fill="#1f2938"
                  stroke="#b48b3e"
                  strokeWidth="1.5"
                />
                <path d="M20 6 L20 33" stroke="#e2e8f0" strokeWidth="2" />
                <path d="M13 18 L27 18" stroke="#c89b44" strokeWidth="2" />
                <circle cx="20" cy="18" r="2.5" fill={crestGem} />
              </svg>
            </div>
            {/* Vial Counter beneath crest */}
            <div className="mt-1 flex items-center gap-1 px-1 text-xs font-semibold text-slate-200">
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-slate-300" aria-hidden="true">
                <path
                  d="M6 2 H10 V4.5 L12.5 8.5 V13.5 H3.5 V8.5 L6 4.5 Z"
                  fill="#1e293b"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
                <rect x="4.8" y="9.5" width="6.4" height="3" fill="#b91c1c" />
              </svg>
              <span className="font-mono-tabular text-[12px] tracking-tight text-slate-100">
                {hud.vials}
              </span>
            </div>
          </div>

          {/* Health & Mana Bars */}
          <div className="flex flex-col gap-1.5 pt-1">
            {/* Crimson Health Bar */}
            <div className="flex items-center gap-2">
              <div className="relative h-3 w-40 overflow-hidden border border-[#49586e]/80 bg-[#090d14] sm:w-52">
                <div
                  className="absolute inset-y-0 left-0 bg-amber-200/70 transition-[width] duration-150"
                  style={{ width: `${trailPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#88131d] via-[#b91c1c] to-[#dc2626]"
                  style={{ width: `${hpPct}%` }}
                />
                <div className="absolute inset-x-0 top-0 h-[1px] bg-white/20" />
              </div>
              <span className="font-mono-tabular text-[11px] font-medium text-slate-300/90">
                {hud.hp}/{hud.maxHp}
              </span>
            </div>

            {/* Steel-Blue Mana Bar */}
            <div className="flex items-center gap-2">
              <div className="relative h-2 w-32 overflow-hidden border border-[#49586e]/70 bg-[#090d14] sm:w-40">
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#1d4ed8] via-[#3b82f6] to-[#7dd3fc]"
                  style={{ width: `${mpPct}%` }}
                />
              </div>
              <span className="font-mono-tabular text-[10px] text-slate-400">
                {hud.mp}
              </span>
            </div>
          </div>
        </div>

        {/* Center Area Banner (transient discovery/zone title) */}
        {hud.bannerText && (
          <div className="hidden flex-col items-center pt-1 md:flex">
            <p className="font-display text-sm tracking-[0.2em] text-[#e5cfa0] uppercase drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              {hud.bannerText}
            </p>
            <div className="mt-1 h-[1px] w-44 bg-gradient-to-r from-transparent via-[#b48b3e]/70 to-transparent" />
          </div>
        )}

        {/* Top-Right Essence Counter + Quiet Action Controls */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 border border-[#435268]/70 bg-[#0c1119]/90 px-3 py-1.5 shadow-md">
            <svg viewBox="0 0 20 20" className="h-4 w-4 text-slate-200" aria-hidden="true">
              <path
                d="M10 1 L12.4 7.6 L19 10 L12.4 12.4 L10 19 L7.6 12.4 L1 10 L7.6 7.6 Z"
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="1.4"
              />
              <circle cx="10" cy="10" r="2" fill="#e2e8f0" />
            </svg>
            <span className="font-mono-tabular text-sm font-bold tracking-wider text-slate-100">
              {hud.essence}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {hud.gamepadConnected && (
              <span
                title="Gamepad connected"
                className="flex h-8 w-8 items-center justify-center border border-[#435268]/60 bg-[#0c1119]/85 text-[#d4aa55]"
              >
                <Gamepad2 className="h-4 w-4" />
              </span>
            )}
            <button
              type="button"
              onClick={onToggleTouch}
              title={showTouch ? 'Hide touch controls' : 'Show touch controls'}
              aria-label="Toggle touch controls"
              className={`flex h-8 w-8 items-center justify-center border transition-colors ${
                showTouch
                  ? 'border-[#b48b3e] bg-[#1e2634] text-[#f3e4c4]'
                  : 'border-[#435268]/60 bg-[#0c1119]/85 text-slate-300 hover:border-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute audio' : 'Mute audio'}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-8 w-8 items-center justify-center border border-[#435268]/60 bg-[#0c1119]/85 text-slate-300 transition-colors hover:border-slate-400 hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Pause (Esc)"
              aria-label="Pause game"
              className="flex h-8 w-8 items-center justify-center border border-[#435268]/60 bg-[#0c1119]/85 text-slate-300 transition-colors hover:border-slate-400 hover:text-white"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Upper-Center Boss Health Bar (clear of top vitals and bottom touch controls) */}
      {hud.bossName && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-10 flex justify-center px-4 ${
            compact ? 'top-11' : 'top-14'
          }`}
        >
          <div className="flex w-full max-w-xs flex-col items-center rounded-sm border border-[#3a485e]/60 bg-[#080c13]/85 px-3 py-1.5 shadow-lg sm:max-w-md">
            <div className="mb-1 flex w-full items-baseline justify-between text-xs">
              <span className="font-display tracking-wider text-slate-100">{hud.bossName}</span>
              <span className="font-mono-tabular text-[11px] text-slate-300">
                {hud.bossHp}/{hud.bossMaxHp}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden border border-[#5a6b84]/80 bg-[#090d14]">
              <div
                className="h-full bg-gradient-to-r from-[#7f1d1d] via-[#be123c] to-[#f43f5e]"
                style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Bottom Row: Ability Slots (centered cleanly when TouchControls are active) & Desktop Hint */}
      <div
        className={`flex items-end gap-4 ${
          showTouch ? 'justify-center' : 'justify-between'
        }`}
      >
        {/* Gothic Skill Slots */}
        <div className={`flex items-end ${compact ? 'gap-1.5' : 'gap-2'}`}>
          {/* Slot 1: Character Signature Weapon */}
          <div className="relative flex h-11 w-11 flex-col items-center justify-center border border-[#5a6b84]/80 bg-[#0d131d]/90 shadow-md">
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-slate-200" aria-hidden="true">
              {hud.characterId === 'crow' ? (
                <>
                  <path d="M6 18 L15 9" stroke="currentColor" strokeWidth="2.2" />
                  <rect x="13" y="4" width="7" height="7" fill="#94a3b8" transform="rotate(45 16.5 7.5)" />
                </>
              ) : hud.characterId === 'mushroom' ? (
                <>
                  <path d="M6 18 L15 9" stroke="#92623a" strokeWidth="2.4" />
                  <circle cx="16.5" cy="7.5" r="4" fill="#22d3ee" />
                </>
              ) : (
                <>
                  <path d="M5 19 L17 7 L19 5 L17 9 L7 19 Z" fill="currentColor" />
                  <path d="M6 14 L10 18" stroke="#c89b44" strokeWidth="2" />
                </>
              )}
            </svg>
            <span className="font-mono-tabular absolute right-1 bottom-0.5 text-[9px] text-slate-400">
              J
            </span>
          </div>

          {/* Slot 2: Sanguine Vial */}
          <div
            className={`relative flex h-11 w-11 flex-col items-center justify-center border bg-[#0d131d]/90 shadow-md ${
              hud.vials > 0 ? 'border-[#7c2d36]/90' : 'border-slate-700/60 opacity-45'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
              <path
                d="M9 4 H15 V7 L18 12 V19 H6 V12 L9 7 Z"
                fill="#1e2430"
                stroke="#cbd5e1"
                strokeWidth="1.4"
              />
              <path d="M7.5 13.5 H16.5 V17.5 H7.5 Z" fill="#dc2626" />
            </svg>
            <span className="font-mono-tabular absolute right-1 bottom-0.5 text-[9px] text-slate-200">
              {hud.vials}
            </span>
            <span className="font-mono-tabular absolute top-0.5 left-1 text-[8px] text-slate-400">
              Q
            </span>
          </div>

          {/* Slot 3: Crimson Crescent (unlocked via Sanctuary Chest) */}
          <div
            className={`relative flex h-11 w-11 flex-col items-center justify-center border bg-[#0d131d]/90 shadow-md ${
              hud.crescentUnlocked
                ? hud.crescentReady
                  ? 'border-[#b91c1c]'
                  : 'border-[#5a6b84]/60 opacity-60'
                : 'border-slate-800/70 opacity-35'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
              <path
                d="M7 5 C16 7 18 17 7 19 C12 15 12 9 7 5 Z"
                fill={hud.crescentUnlocked ? '#ef4444' : '#475569'}
              />
            </svg>
            <span className="font-mono-tabular absolute right-1 bottom-0.5 text-[9px] text-slate-400">
              L
            </span>
          </div>

          {/* Slot 4 (appears once West Reliquary unlocked): Umbral Parry */}
          {hud.parryUnlocked && (
            <div
              className={`relative flex h-11 w-11 flex-col items-center justify-center border bg-[#0d131d]/90 shadow-md ${
                hud.parryReady ? 'border-sky-500/80' : 'border-slate-700/60 opacity-55'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6 text-sky-300" aria-hidden="true">
                <path
                  d="M12 3 L19 6 V12 C19 16.5 15.5 19.8 12 21 C8.5 19.8 5 16.5 5 12 V6 Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
              </svg>
              <span className="font-mono-tabular absolute right-1 bottom-0.5 text-[9px] text-slate-400">
                U
              </span>
            </div>
          )}
        </div>

        {/* Quiet inline keybind line on desktop when touch controls are hidden */}
        {showHints && !showTouch && !compact && (
          <div className="hidden text-[11px] text-slate-400/80 lg:block">
            A/D Mover · Espaço Pular · Shift Dash · J/Clique Atacar · E Interagir
          </div>
        )}
      </div>
    </div>
  );
};
