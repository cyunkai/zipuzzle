import type { PointerEvent as ReactPointerEvent } from 'react';
import type { OptionTileItem, ParsedCharacter } from '../types/puzzle';
import { PartSvg } from './PartSvg';

interface OptionTrayProps {
  character: ParsedCharacter;
  options: OptionTileItem[];
  placedIds: Set<string>;
  selectedItemId: string | null;
  draggingItemId: string | null;
  viewportSpan: number;
  disabled: boolean;
  onTilePointerDown: (e: ReactPointerEvent<HTMLButtonElement>, item: OptionTileItem) => void;
}

export function OptionTray({
  character,
  options,
  placedIds,
  selectedItemId,
  draggingItemId,
  viewportSpan,
  disabled,
  onTilePointerDown,
}: OptionTrayProps) {
  return (
    <section
      aria-label="部件選項池"
      className="w-full rounded-2xl bg-[#F4ECE0]/90 border border-[#E0D2BC] p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-1 mb-3">
        <h2 className="text-sm font-bold text-[#4F4337] tracking-wide">
          部件選項池
        </h2>
        <span className="text-xs text-[#8C7A6B]">
          拖進習字格自由擺放（小心少筆畫、多筆畫或未出頭的假部件！）
        </span>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-3 gap-2.5 sm:gap-3">
        {options.map((item) => {
          const isPlaced = placedIds.has(item.id);
          const isSelected = selectedItemId === item.id;
          const isDragging = draggingItemId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled || isPlaced}
              onPointerDown={(e) => {
                if (disabled || isPlaced) return;
                onTilePointerDown(e, item);
              }}
              style={{ touchAction: 'none' }}
              className={`group relative aspect-square rounded-xl border-2 p-2 flex items-center justify-center transition-all select-none ${
                isPlaced
                  ? 'bg-[#EAE0CF]/60 border-dashed border-[#D3C4AC] opacity-35 cursor-default'
                  : isDragging
                    ? 'bg-[#FFFDF8] border-[#C87634] opacity-40 scale-95'
                    : isSelected
                      ? 'bg-[#FFFDF8] border-[#C87634] ring-4 ring-[#D68A4B]/25 shadow-md -translate-y-0.5 cursor-grab'
                      : 'bg-[#FFFDF8] border-[#DFD2BC] hover:border-[#BFA888] hover:shadow-md hover:-translate-y-0.5 active:scale-95 cursor-grab'
              }`}
              aria-label={`生字部件選項${isPlaced ? '（已放入習字格）' : ''}`}
            >
              <div className="pointer-events-none absolute inset-1.5 border border-[#F2E9DB] rounded-lg" />
              <PartSvg
                character={character}
                strokeIndices={item.strokes}
                distractor={item.distractor}
                viewportSpan={viewportSpan}
                className="relative z-10 w-full h-full pointer-events-none"
              />
              {isSelected && !isPlaced && (
                <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#C87634] text-white text-[10px] font-bold">
                  已選取
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
