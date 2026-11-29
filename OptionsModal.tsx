import React from 'react';
import { RotateCcw, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { GameSettings } from '../game/settings';

interface OptionsModalProps {
  settings: GameSettings;
  compact?: boolean;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export const OptionsModal: React.FC<OptionsModalProps> = ({
  settings,
  compact = false,
  onUpdateSettings,
  onResetDefaults,
  onClose,
}) => {
  const handleClose = () => {
    soundEngine.playUiClick(false);
    onClose();
  };

  const handleReset = () => {
    onResetDefaults();
    soundEngine.playUiClick(false);
  };

  const masterPct = Math.round(settings.masterVolume * 100);
  const sfxPct = Math.round(settings.sfxVolume * 100);
  const scalePct = Math.round(settings.touchScale * 100);
  const opacityPct = Math.round(settings.touchOpacity * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="options-modal-title"
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#04060a]/85 p-2.5 backdrop-blur-[2px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="flex max-h-[95%] w-full max-w-2xl flex-col border border-[#546682] bg-[#0b1018]/98 shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
        {/* Header */}
        <div
          className={`flex items-center justify-between border-b border-[#253042] ${
            compact ? 'px-4 py-2' : 'px-5 py-3.5 sm:px-6'
          }`}
        >
          <h2
            id="options-modal-title"
            className={`font-display font-bold tracking-[0.14em] text-[#f3e4c4] uppercase ${
              compact ? 'text-base' : 'text-lg sm:text-2xl'
            }`}
          >
            Opções
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar opções"
            className={`flex cursor-pointer items-center justify-center border border-[#3a475d] bg-[#121925] text-slate-300 transition-colors hover:border-slate-300 hover:text-white ${
              compact ? 'h-8 w-8' : 'h-10 w-10'
            }`}
          >
            <X className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
          </button>
        </div>

        {/* Two-Column Horizontal Settings Body */}
        <div className={`overflow-y-auto ${compact ? 'p-3' : 'p-4 sm:p-6'}`}>
          <div className={`grid grid-cols-2 ${compact ? 'gap-4' : 'gap-6'}`}>
            {/* Audio Section */}
            <section className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
              <h3 className="font-display border-b border-[#222d3e] pb-1 text-xs font-semibold tracking-[0.14em] text-[#c89b44] uppercase">
                Áudio
              </h3>

              {/* Mute Toggle */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className={`font-medium text-slate-100 ${compact ? 'text-xs' : 'text-sm'}`}>
                    Som do Jogo
                  </div>
                  {!compact && (
                    <div className="text-[11px] text-slate-400">
                      Silencia imediatamente o áudio
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !settings.muted;
                    onUpdateSettings({ muted: nextMuted });
                    if (!nextMuted) soundEngine.playUiClick(false);
                  }}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 border px-2.5 font-semibold tracking-wider uppercase transition-colors ${
                    compact ? 'min-h-[32px] min-w-[96px] text-[10px]' : 'min-h-[38px] min-w-[116px] text-xs'
                  } ${
                    settings.muted
                      ? 'border-[#7c3038] bg-[#2a1216] text-red-200 hover:border-red-400'
                      : 'border-[#b48b3e] bg-[#16202e] text-[#f3e4c4] hover:border-[#e5be6b]'
                  }`}
                >
                  {settings.muted ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5" />
                      Mudo
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      Ativado
                    </>
                  )}
                </button>
              </div>

              {/* Master Volume */}
              <div className={settings.muted ? 'opacity-50' : ''}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label htmlFor="opt-master-vol" className="font-medium text-slate-200">
                    Volume Geral
                  </label>
                  <span className="font-mono-tabular text-slate-300">{masterPct}%</span>
                </div>
                <input
                  id="opt-master-vol"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={masterPct}
                  onChange={(e) =>
                    onUpdateSettings({ masterVolume: Number(e.target.value) / 100 })
                  }
                  onPointerUp={() => soundEngine.playUiClick(false)}
                  onKeyUp={() => soundEngine.playUiClick(false)}
                  className="h-2 w-full cursor-pointer accent-[#c89b44]"
                />
              </div>

              {/* SFX Volume */}
              <div className={settings.muted ? 'opacity-50' : ''}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label htmlFor="opt-sfx-vol" className="font-medium text-slate-200">
                    Volume dos Efeitos
                  </label>
                  <span className="font-mono-tabular text-slate-300">{sfxPct}%</span>
                </div>
                <input
                  id="opt-sfx-vol"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={sfxPct}
                  onChange={(e) =>
                    onUpdateSettings({ sfxVolume: Number(e.target.value) / 100 })
                  }
                  onPointerUp={() => soundEngine.playUiClick(false)}
                  onKeyUp={() => soundEngine.playUiClick(false)}
                  className="h-2 w-full cursor-pointer accent-[#c89b44]"
                />
              </div>
            </section>

            {/* Controls & HUD Section */}
            <section className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
              <h3 className="font-display border-b border-[#222d3e] pb-1 text-xs font-semibold tracking-[0.14em] text-[#c89b44] uppercase">
                Controles e Tela
              </h3>

              {/* Touch Controls Toggle */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className={`font-medium text-slate-100 ${compact ? 'text-xs' : 'text-sm'}`}>
                    Botões Touch
                  </div>
                  {!compact && (
                    <div className="text-[11px] text-slate-400">
                      Controles virtuais na partida
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick(false);
                    onUpdateSettings({ showTouch: !settings.showTouch });
                  }}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 border px-2.5 font-semibold tracking-wider uppercase transition-colors ${
                    compact ? 'min-h-[32px] min-w-[96px] text-[10px]' : 'min-h-[38px] min-w-[116px] text-xs'
                  } ${
                    settings.showTouch
                      ? 'border-[#b48b3e] bg-[#16202e] text-[#f3e4c4] hover:border-[#e5be6b]'
                      : 'border-[#3a475d] bg-[#111722] text-slate-400 hover:border-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  {settings.showTouch ? 'Ativados' : 'Ocultos'}
                </button>
              </div>

              {/* Touch Scale */}
              <div className={!settings.showTouch ? 'opacity-50' : ''}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label htmlFor="opt-touch-scale" className="font-medium text-slate-200">
                    Tamanho Touch
                  </label>
                  <span className="font-mono-tabular text-slate-300">{scalePct}%</span>
                </div>
                <input
                  id="opt-touch-scale"
                  type="range"
                  min={80}
                  max={130}
                  step={5}
                  value={scalePct}
                  onChange={(e) =>
                    onUpdateSettings({ touchScale: Number(e.target.value) / 100 })
                  }
                  className="h-2 w-full cursor-pointer accent-[#c89b44]"
                />
              </div>

              {/* Touch Opacity */}
              <div className={!settings.showTouch ? 'opacity-50' : ''}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label htmlFor="opt-touch-opacity" className="font-medium text-slate-200">
                    Opacidade Touch
                  </label>
                  <span className="font-mono-tabular text-slate-300">{opacityPct}%</span>
                </div>
                <input
                  id="opt-touch-opacity"
                  type="range"
                  min={40}
                  max={100}
                  step={5}
                  value={opacityPct}
                  onChange={(e) =>
                    onUpdateSettings({ touchOpacity: Number(e.target.value) / 100 })
                  }
                  className="h-2 w-full cursor-pointer accent-[#c89b44]"
                />
              </div>

              {/* Control Hints Toggle */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className={`font-medium text-slate-100 ${compact ? 'text-xs' : 'text-sm'}`}>
                  Dicas na Tela
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick(false);
                    onUpdateSettings({ showHints: !settings.showHints });
                  }}
                  className={`flex cursor-pointer items-center justify-center border px-2.5 font-semibold tracking-wider uppercase transition-colors ${
                    compact ? 'min-h-[30px] min-w-[96px] text-[10px]' : 'min-h-[36px] min-w-[116px] text-xs'
                  } ${
                    settings.showHints
                      ? 'border-[#b48b3e] bg-[#16202e] text-[#f3e4c4] hover:border-[#e5be6b]'
                      : 'border-[#3a475d] bg-[#111722] text-slate-400 hover:border-slate-400 hover:text-slate-200'
                  }`}
                >
                  {settings.showHints ? 'Visíveis' : 'Ocultas'}
                </button>
              </div>
            </section>
          </div>
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-between gap-2.5 border-t border-[#253042] bg-[#080c12]/90 ${
            compact ? 'px-4 py-2' : 'px-5 py-3.5 sm:px-6'
          }`}
        >
          <button
            type="button"
            onClick={handleReset}
            className={`flex cursor-pointer items-center gap-1.5 border border-[#3a475d] bg-[#111722] font-semibold tracking-wider text-slate-300 uppercase transition-colors hover:border-slate-400 hover:text-white ${
              compact ? 'min-h-[34px] px-3 py-1 text-[11px]' : 'min-h-[42px] px-3.5 py-2 text-xs'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Padrões
          </button>

          <button
            type="button"
            onClick={handleClose}
            className={`cursor-pointer border border-[#b48b3e] bg-[#182231] font-semibold tracking-[0.1em] text-[#f3e4c4] uppercase transition-colors hover:bg-[#233147] ${
              compact ? 'min-h-[34px] px-4 py-1 text-[11px]' : 'min-h-[42px] px-5 py-2 text-xs'
            }`}
          >
            Voltar ao Menu
          </button>
        </div>
      </div>
    </div>
  );
};
