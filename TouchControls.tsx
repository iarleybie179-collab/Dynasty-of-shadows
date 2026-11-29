import React from 'react';

interface TouchControlsProps {
  onControl: (
    control: 'left' | 'right' | 'up' | 'down' | 'jump' | 'dash' | 'attack' | 'crescent' | 'heal' | 'interact',
    active: boolean
  ) => void;
  crescentUnlocked: boolean;
  canInteract: boolean;
  scale?: number;
  opacity?: number;
  compact?: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onControl,
  crescentUnlocked,
  canInteract,
  scale = 1,
  opacity = 0.85,
  compact = false,
}) => {
  const bindHold = (control: 'left' | 'right' | 'jump' | 'dash' | 'attack' | 'crescent' | 'heal' | 'interact') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      onControl(control, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onControl(control, false);
    },
    onPointerCancel: () => onControl(control, false),
  });

  const btnClass =
    'flex items-center justify-center border border-[#5a6c85]/80 bg-[#0b1018]/85 text-slate-100 shadow-lg active:scale-95 active:bg-[#1e293b] touch-none select-none font-semibold';

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 z-20 flex items-end justify-between ${
        compact ? 'bottom-3 px-3.5' : 'bottom-5 px-5 sm:px-7'
      }`}
      style={{ opacity }}
    >
      {/* Bottom-Left Thumb Zone: Large, close Left / Right arrows */}
      <div
        className="pointer-events-auto flex origin-bottom-left items-center gap-2"
        style={{ transform: `scale(${scale})` }}
      >
        <button
          type="button"
          aria-label="Move Left"
          className={`${btnClass} rounded-sm text-lg ${compact ? 'h-14 w-14' : 'h-16 w-16'}`}
          {...bindHold('left')}
        >
          ◀
        </button>
        <button
          type="button"
          aria-label="Move Right"
          className={`${btnClass} rounded-sm text-lg ${compact ? 'h-14 w-14' : 'h-16 w-16'}`}
          {...bindHold('right')}
        >
          ▶
        </button>
      </div>

      {/* Bottom-Right Thumb Zone: Secondary skills above, main combat actions below */}
      <div
        className={`pointer-events-auto flex origin-bottom-right flex-col items-end ${
          compact ? 'gap-1.5' : 'gap-2'
        }`}
        style={{ transform: `scale(${scale})` }}
      >
        <div className="flex items-center gap-2">
          {canInteract && (
            <button
              type="button"
              className={`${btnClass} rounded-sm border-[#c89b44] px-3 text-xs text-[#f3e4c4] ${
                compact ? 'h-9' : 'h-11'
              }`}
              {...bindHold('interact')}
            >
              Open
            </button>
          )}
          <button
            type="button"
            className={`${btnClass} rounded-sm text-xs ${compact ? 'h-9 w-12' : 'h-11 w-13'}`}
            {...bindHold('heal')}
          >
            Vial
          </button>
          {crescentUnlocked && (
            <button
              type="button"
              className={`${btnClass} rounded-sm border-red-700/80 text-xs text-red-200 ${
                compact ? 'h-9 w-13' : 'h-11 w-14'
              }`}
              {...bindHold('crescent')}
            >
              Wave
            </button>
          )}
        </div>

        <div className="flex items-end gap-2">
          <button
            type="button"
            className={`${btnClass} rounded-sm text-xs ${compact ? 'h-12 w-13' : 'h-14 w-15'}`}
            {...bindHold('dash')}
          >
            Dash
          </button>
          <button
            type="button"
            className={`${btnClass} rounded-sm border-red-800/85 text-xs ${
              compact ? 'h-14 w-14' : 'h-16 w-16'
            }`}
            {...bindHold('attack')}
          >
            Slash
          </button>
          <button
            type="button"
            className={`${btnClass} rounded-sm border-[#7b8ea8]/85 text-xs ${
              compact ? 'h-14 w-14' : 'h-16 w-16'
            }`}
            {...bindHold('jump')}
          >
            Jump
          </button>
        </div>
      </div>
    </div>
  );
};
