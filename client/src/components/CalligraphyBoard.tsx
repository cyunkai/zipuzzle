import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { X } from 'lucide-react';
import type {
  DifficultyMode,
  ParsedCharacter,
  PartCheckIssue,
  PlacedPart,
  PuzzleConfig,
} from '../types/puzzle';
import {
  CANVAS_SIZE,
  computeStrokesBBox,
  resolveRenderableStrokes,
} from '../lib/strokeParser';

interface CalligraphyBoardProps {
  boardRef: RefObject<HTMLDivElement | null>;
  puzzle: PuzzleConfig;
  character: ParsedCharacter;
  placedParts: PlacedPart[];
  difficulty: DifficultyMode;
  isBoardDropActive: boolean;
  hasSelectedTrayItem: boolean;
  selectedBoardItemId: string | null;
  draggingBoardItemId: string | null;
  checkStatus: 'idle' | 'correct' | 'wrong';
  checkIssues: PartCheckIssue[];
  compareAnimKey: number;
  onBoardClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  onPlacedPartPointerDown: (e: ReactPointerEvent<HTMLDivElement>, placed: PlacedPart) => void;
  onRemovePlacedPart: (itemId: string) => void;
}

export function CalligraphyBoard({
  boardRef,
  puzzle,
  character,
  placedParts,
  difficulty,
  isBoardDropActive,
  hasSelectedTrayItem,
  selectedBoardItemId,
  draggingBoardItemId,
  checkStatus,
  checkIssues,
  compareAnimKey,
  onBoardClick,
  onPlacedPartPointerDown,
  onRemovePlacedPart,
}: CalligraphyBoardProps) {
  const partById = new Map(puzzle.parts.map((p) => [p.id, p]));
  const distractorIssueByItemId = new Map(
    checkIssues
      .filter((i) => i.kind === 'wrong_distractor' && i.itemId)
      .map((i) => [i.itemId!, i])
  );
  const wrongPositionItemIds = new Set(
    checkIssues
      .filter((i) => (i.kind === 'wrong_position' || i.kind === 'duplicate_part') && i.itemId)
      .map((i) => i.itemId!)
  );

  // When all correct, glide every placed part smoothly into exact (0, 0) MOE alignment.
  // When wrong_distractor is shown, align the wrong distractor to (0, 0) to compare cleanly.
  const isAllCorrect = checkStatus === 'correct';

  return (
    <div className="flex flex-col items-center">
      {/* Header badge: zhuyin & sample word */}
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2.5">
        <span className="px-3 py-1 rounded-full bg-[#EFE7D8] border border-[#DFD3BE] text-sm font-bold text-[#5C4E41] tracking-wider">
          {puzzle.zhuyin}
        </span>
        <span className="text-sm font-medium text-[#7A695A]">
          語詞提示：<strong className="text-[#2C2520]">{puzzle.sampleWord.replaceAll(puzzle.char, '□')}</strong>
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-[#F7F1E5] border border-[#E5D8C5] text-xs font-semibold text-[#7A695A]">
          共 {puzzle.parts.length} 個部件（已放 {placedParts.length}）
        </span>
      </div>

      {/* Open Free-Assembly Calligraphy Square */}
      <div
        ref={boardRef}
        onClick={onBoardClick}
        className={`relative w-[310px] h-[310px] sm:w-[380px] sm:h-[380px] rounded-2xl bg-[#FFFDF8] border-[3px] shadow-[0_8px_28px_rgba(92,70,48,0.10)] select-none overflow-hidden transition-colors ${
          isBoardDropActive
            ? 'border-[#C87634] ring-4 ring-[#D68A4B]/20'
            : hasSelectedTrayItem
              ? 'border-[#C88E5B] cursor-crosshair'
              : 'border-[#C98E7C]'
        } ${checkStatus === 'wrong' ? 'animate-gentle-shake' : ''}`}
      >
        {/* Background Rice-Paper Calligraphy Grid (田字格 + 米字格) + SVG Strokes */}
        <svg
          viewBox={`0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}`}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {/* Inner margin frame */}
          <rect
            x="48"
            y="48"
            width={CANVAS_SIZE - 96}
            height={CANVAS_SIZE - 96}
            fill="none"
            stroke="#E7C9BE"
            strokeWidth="8"
          />
          {/* Crosshair (田字格) */}
          <line
            x1={CANVAS_SIZE / 2}
            y1="48"
            x2={CANVAS_SIZE / 2}
            y2={CANVAS_SIZE - 48}
            stroke="#E9CFC5"
            strokeWidth="6"
            strokeDasharray="28 22"
          />
          <line
            x1="48"
            y1={CANVAS_SIZE / 2}
            x2={CANVAS_SIZE - 48}
            y2={CANVAS_SIZE / 2}
            stroke="#E9CFC5"
            strokeWidth="6"
            strokeDasharray="28 22"
          />
          {/* Diagonals (米字格 subtle) */}
          <line
            x1="48"
            y1="48"
            x2={CANVAS_SIZE - 48}
            y2={CANVAS_SIZE - 48}
            stroke="#F2DFD7"
            strokeWidth="4"
            strokeDasharray="24 28"
          />
          <line
            x1={CANVAS_SIZE - 48}
            y1="48"
            x2="48"
            y2={CANVAS_SIZE - 48}
            stroke="#F2DFD7"
            strokeWidth="4"
            strokeDasharray="24 28"
          />

          {/* Structural Hint Mode: ONLY soft dashed region boxes — NEVER shows answer strokes */}
          {difficulty === 'hint' && !isAllCorrect && (
            <g>
              {puzzle.parts.map((part, idx) => {
                const b = computeStrokesBBox(character.strokes, part.strokes);
                const pad = 42;
                const rx = Math.max(64, b.minX - pad);
                const ry = Math.max(64, b.minY - pad);
                const rw = Math.min(CANVAS_SIZE - 64 - rx, b.width + pad * 2);
                const rh = Math.min(CANVAS_SIZE - 64 - ry, b.height + pad * 2);
                return (
                  <g key={`struct-hint-${part.id}`}>
                    <rect
                      x={rx}
                      y={ry}
                      width={rw}
                      height={rh}
                      rx="56"
                      fill="#C99B6B"
                      fillOpacity="0.06"
                      stroke="#C99B6B"
                      strokeOpacity="0.45"
                      strokeWidth="10"
                      strokeDasharray="26 20"
                    />
                    <text
                      x={rx + 46}
                      y={ry + 92}
                      fontSize="74"
                      fontWeight="700"
                      fill="#B58D63"
                      fillOpacity="0.55"
                    >
                      {idx + 1}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* Placed Parts + Error Overlay Comparison */}
          {placedParts.map((placed) => {
            if (draggingBoardItemId === placed.item.id) return null;

            const distractorIssue =
              checkStatus === 'wrong' ? distractorIssueByItemId.get(placed.item.id) : undefined;
            const isWrongPos =
              checkStatus === 'wrong' && wrongPositionItemIds.has(placed.item.id);
            const correctPart = partById.get(placed.item.basePartId);

            const placedStrokes = resolveRenderableStrokes(
              character,
              placed.item.strokes,
              placed.item.distractor
            );

            // When all correct, glide smoothly to (0, 0).
            // When comparing a wrong distractor, keep it at the user's placed offset so it doesn't teleport,
            // and overlay the correct part at the EXACT same offset so the red diff is right in place!
            const tx = isAllCorrect ? 0 : placed.offsetX;
            const ty = isAllCorrect ? 0 : placed.offsetY;

            if (distractorIssue && correctPart && placed.item.distractor) {
              const distractor = placed.item.distractor;
              const targetSet = new Set(distractor.targetStrokes);
              const correctStrokes = resolveRenderableStrokes(character, correctPart.strokes);

              return (
                <g
                  key={`placed-compare-${placed.item.id}-${compareAnimKey}`}
                  style={{
                    transform: `translate(${tx}px, ${ty}px)`,
                  }}
                >
                  {/* 1. Wrong distractor at opacity 0.35 */}
                  <g opacity="0.35">
                    {placedStrokes.map((s) => {
                      if (distractor.type === 'duplicate_stroke' && s.isDuplicate) {
                        return null;
                      }
                      return (
                        <path
                          key={`wrong-${s.key}`}
                          d={s.d}
                          transform={s.transform}
                          fill="#1E1B18"
                        />
                      );
                    })}
                  </g>

                  {/* 2. Correct part overlay + 2s red pulse on differing stroke(s) */}
                  <g>
                    {correctStrokes.map((s) => {
                      const isDiffStroke =
                        (distractor.type === 'remove_stroke' ||
                          distractor.type === 'transform_stroke' ||
                          distractor.type === 'replace_part') &&
                        targetSet.has(s.sourceIndex);

                      return (
                        <path
                          key={`correct-overlay-${s.key}`}
                          d={s.d}
                          fill={isDiffStroke ? '#D63B2F' : '#1E1B18'}
                          opacity={isDiffStroke ? 1 : 0.9}
                          className={isDiffStroke ? 'animate-stroke-error' : undefined}
                        />
                      );
                    })}

                    {/* 3. For duplicate_stroke or additive replace_part (no hidden targetStrokes), pulse the extra strokes in red */}
                    {(distractor.type === 'duplicate_stroke' ||
                      (distractor.type === 'replace_part' && targetSet.size === 0)) &&
                      placedStrokes
                        .filter((s) =>
                          distractor.type === 'duplicate_stroke' ? s.isDuplicate : s.sourceIndex < 0
                        )
                        .map((s) => (
                          <path
                            key={`extra-dup-${s.key}`}
                            d={s.d}
                            transform={s.transform}
                            fill="#D63B2F"
                            className="animate-stroke-error"
                          />
                        ))}
                  </g>
                </g>
              );
            }

            return (
              <g
                key={`placed-${placed.item.id}`}
                style={{
                  transform: `translate(${tx}px, ${ty}px)`,
                  transition: isAllCorrect
                    ? 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)'
                    : 'none',
                }}
              >
                {placedStrokes.map((s) => (
                  <path
                    key={s.key}
                    d={s.d}
                    transform={s.transform}
                    fill={isWrongPos ? '#C85A32' : '#1E1B18'}
                  />
                ))}
              </g>
            );
          })}
        </svg>

        {/* Interactive Hitboxes for Placed Parts (Drag to Reposition / Tap to Select & Remove) */}
        {!isAllCorrect &&
          placedParts.map((placed) => {
            if (draggingBoardItemId === placed.item.id) return null;
            const b = computeStrokesBBox(character.strokes, placed.item.strokes);
            const pad = 55;
            const leftPct = ((b.minX + placed.offsetX - pad) / CANVAS_SIZE) * 100;
            const topPct = ((b.minY + placed.offsetY - pad) / CANVAS_SIZE) * 100;
            const widthPct = ((b.width + pad * 2) / CANVAS_SIZE) * 100;
            const heightPct = ((b.height + pad * 2) / CANVAS_SIZE) * 100;
            const isSelected = selectedBoardItemId === placed.item.id;
            const isWrongPos =
              checkStatus === 'wrong' && wrongPositionItemIds.has(placed.item.id);
            const isWrongDist =
              checkStatus === 'wrong' && distractorIssueByItemId.has(placed.item.id);

            return (
              <div
                key={`hit-${placed.item.id}`}
                onPointerDown={(e) => onPlacedPartPointerDown(e, placed)}
                onClick={(e) => e.stopPropagation()}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  width: `${widthPct}%`,
                  height: `${heightPct}%`,
                  touchAction: 'none',
                }}
                className={`group absolute rounded-xl cursor-grab active:cursor-grabbing transition-colors ${
                  isWrongDist
                    ? 'ring-2 ring-dashed ring-[#D63B2F]/70 bg-[#D63B2F]/5'
                    : isWrongPos
                      ? 'ring-2 ring-dashed ring-[#C87634] bg-[#D68A4B]/10'
                      : isSelected
                        ? 'ring-2 ring-[#C87634] bg-[#D68A4B]/8'
                        : 'hover:ring-2 hover:ring-dashed hover:ring-[#C2AE93]/80'
                }`}
              >
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemovePlacedPart(placed.item.id);
                  }}
                  className={`absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-[#B83B2A] hover:bg-[#962D1F] text-white shadow-md flex items-center justify-center transition-opacity cursor-pointer ${
                    isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                  title="移回選項池"
                  aria-label="移回選項池"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

        {/* Empty Canvas Guide */}
        {placedParts.length === 0 && !isAllCorrect && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="px-3 py-1.5 rounded-xl bg-[#FAF6EE]/85 border border-[#E5D8C5] text-xs sm:text-sm font-medium text-[#9C8873]">
              把部件拖到這裡自由組合
            </span>
          </div>
        )}

        {/* Victory Seal Stamp */}
        {isAllCorrect && (
          <div className="pointer-events-none absolute top-3 right-3 w-16 h-16 rounded-xl border-[3px] border-[#C83E37] bg-[#FFFDF8]/92 text-[#C83E37] flex flex-col items-center justify-center shadow-md animate-stamp-pop">
            <span className="text-lg font-black leading-none tracking-widest">答對</span>
            <span className="text-[10px] font-bold tracking-widest mt-0.5">優等印</span>
          </div>
        )}
      </div>

      {/* Helper caption under board */}
      <p className="mt-2.5 text-xs text-[#8C7A6B] text-center">
        {isAllCorrect
          ? '已自動歸位為教育部標準楷體字形！'
          : '在習字格內可自由拖曳調整部件位置，拖出框外或點 ✕ 即可退回選項池。'}
      </p>
    </div>
  );
}
