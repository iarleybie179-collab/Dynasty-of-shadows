import React from 'react';
import { Check, Play, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { CHARACTERS, getCharacterDef } from '../game/characters';
import { CharacterId } from '../game/types';

interface SkinShopModalProps {
  selectedSkin: CharacterId;
  compact?: boolean;
  onSelectSkin: (id: CharacterId) => void;
  onClose: () => void;
  onStartGame: () => void;
}

export const SkinShopModal: React.FC<SkinShopModalProps> = ({
  selectedSkin,
  compact = false,
  onSelectSkin,
  onClose,
  onStartGame,
}) => {
  const activeChar = getCharacterDef(selectedSkin);

  const handleEquip = (id: CharacterId) => {
    soundEngine.playUiClick(id !== selectedSkin);
    onSelectSkin(id);
  };

  const handleClose = () => {
    soundEngine.playUiClick(false);
    onClose();
  };

  const handleStart = () => {
    soundEngine.playUiClick(true);
    onStartGame();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="skin-shop-title"
      className="absolute inset-0 z-30 flex items-center justify-center bg-[#04060a]/85 p-2.5 backdrop-blur-[2px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="flex max-h-[95%] w-full max-w-4xl flex-col border border-[#546682] bg-[#0b1018]/98 shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
        {/* Header */}
        <div
          className={`flex items-center justify-between border-b border-[#253042] ${
            compact ? 'px-4 py-2' : 'px-5 py-3.5 sm:px-6'
          }`}
        >
          <div className="flex items-baseline gap-3">
            <h2
              id="skin-shop-title"
              className={`font-display font-bold tracking-[0.14em] text-[#f3e4c4] uppercase ${
                compact ? 'text-base' : 'text-lg sm:text-2xl'
              }`}
            >
              Loja de Skins
            </h2>
            <p className="hidden text-xs text-slate-400 sm:block">
              Todas as armaduras estão liberadas gratuitamente por enquanto.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar loja"
            className={`flex cursor-pointer items-center justify-center border border-[#3a475d] bg-[#121925] text-slate-300 transition-colors hover:border-slate-300 hover:text-white ${
              compact ? 'h-8 w-8' : 'h-10 w-10'
            }`}
          >
            <X className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
          </button>
        </div>

        {/* Horizontal 4-Card Skin Row */}
        <div className={`overflow-y-auto ${compact ? 'p-2.5' : 'p-4 sm:p-5'}`}>
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {CHARACTERS.map((char) => {
              const isEquipped = selectedSkin === char.id;
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => handleEquip(char.id)}
                  className={`group flex cursor-pointer flex-col overflow-hidden border text-left transition-all duration-150 ${
                    isEquipped
                      ? 'border-[#c89b44] bg-[#151d2b] shadow-[0_0_24px_rgba(200,155,68,0.22)]'
                      : 'border-[#334055] bg-[#0e141f] hover:border-[#687a96] hover:bg-[#131b29]'
                  }`}
                >
                  {/* Portrait Stage */}
                  <div
                    className={`relative w-full overflow-hidden bg-[#080c12] ${
                      compact ? 'aspect-[16/10]' : 'aspect-[4/3]'
                    }`}
                  >
                    {char.portraitUrl ? (
                      <img
                        src={char.portraitUrl}
                        alt={`${char.name} — ${char.title}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#18202e] to-[#0a0d14]">
                        <svg
                          viewBox="0 0 64 48"
                          className={compact ? 'h-10 w-14 text-[#c89b44]' : 'h-14 w-20 text-[#c89b44]'}
                          aria-hidden="true"
                        >
                          <path
                            d="M32 6 L32 42 M24 18 L40 18"
                            stroke="#e2e8f0"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                          />
                          <path
                            d="M27 19 C18 12 10 13 6 20 C14 21 20 25 26 28"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                          <path
                            d="M37 19 C46 12 54 13 58 20 C50 21 44 25 38 28"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                          <circle cx="32" cy="18" r="2.6" fill="#b91c1c" />
                        </svg>
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0e141f] to-transparent" />
                  </div>

                  {/* Card Info */}
                  <div className={`flex flex-1 flex-col justify-between ${compact ? 'p-2' : 'p-3'}`}>
                    <div>
                      <div className="flex items-baseline justify-between gap-1">
                        <span
                          className={`font-display truncate font-bold tracking-wide text-slate-100 ${
                            compact ? 'text-xs' : 'text-sm'
                          }`}
                        >
                          {char.name}
                        </span>
                        <span
                          className={`font-mono-tabular shrink-0 font-bold tracking-wider text-[#e5be6b] uppercase ${
                            compact ? 'text-[9px]' : 'text-[11px]'
                          }`}
                        >
                          GRÁTIS
                        </span>
                      </div>
                      <p className={`mt-0.5 truncate text-slate-400 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
                        {char.title} · {char.weapon}
                      </p>
                      {!compact && (
                        <p className="mt-1.5 text-[11px] font-medium text-slate-300/90">
                          {char.summary}
                        </p>
                      )}
                    </div>

                    <div
                      className={`flex items-center justify-center gap-1 border font-semibold tracking-[0.12em] uppercase transition-colors ${
                        compact ? 'mt-1.5 min-h-[28px] px-1.5 py-1 text-[10px]' : 'mt-3 min-h-[36px] px-2 py-1.5 text-[11px]'
                      } ${
                        isEquipped
                          ? 'border-[#c89b44] bg-[#2a2112]/80 text-[#f5dfaa]'
                          : 'border-[#39475e] bg-[#121925] text-slate-300 group-hover:border-slate-400 group-hover:text-white'
                      }`}
                    >
                      {isEquipped ? (
                        <>
                          <Check className="h-3 w-3 text-[#e5be6b]" />
                          Equipada
                        </>
                      ) : (
                        'Equipar'
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-between gap-3 border-t border-[#253042] bg-[#080c12]/90 ${
            compact ? 'px-4 py-2' : 'px-5 py-3.5 sm:px-6'
          }`}
        >
          <div className="text-xs text-slate-300">
            Skin equipada:{' '}
            <span className="font-display font-semibold text-[#f3e4c4]">
              {activeChar.name}
            </span>{' '}
            <span className="text-slate-400">· {activeChar.weapon}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className={`cursor-pointer border border-[#44536b] bg-[#121925] font-semibold tracking-[0.1em] text-slate-200 uppercase transition-colors hover:border-slate-300 hover:text-white ${
                compact ? 'min-h-[34px] px-3 py-1 text-[11px]' : 'min-h-[42px] px-4 py-2 text-xs'
              }`}
            >
              Voltar ao Menu
            </button>
            <button
              type="button"
              onClick={handleStart}
              className={`flex cursor-pointer items-center gap-1.5 border border-[#b48b3e] bg-[#7a121c] font-semibold tracking-[0.1em] text-[#fdf2d9] uppercase transition-colors hover:bg-[#941622] ${
                compact ? 'min-h-[34px] px-3.5 py-1 text-[11px]' : 'min-h-[42px] px-5 py-2 text-xs'
              }`}
            >
              <Play className="h-3 w-3 fill-current" />
              Iniciar História
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
