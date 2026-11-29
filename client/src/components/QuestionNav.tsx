import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

export interface QuestionNavItem {
  id: string;
  char: string;
  isReview?: boolean;
  isMastered?: boolean;
}

interface QuestionNavProps {
  items: QuestionNavItem[];
  currentIndex: number;
  solvedKeys: Set<string>;
  onSelect: (index: number) => void;
}

/**
 * Compact progress stepper + expandable grid designed to handle 20~30+
 * characters per lesson cleanly without cluttering the header or spoiling answers.
 */
export function QuestionNav({
  items,
  currentIndex,
  solvedKeys,
  onSelect,
}: QuestionNavProps) {
  const [expanded, setExpanded] = useState(false);

  const total = items.length;
  const solvedCount = items.reduce(
    (acc, item, idx) => acc + (solvedKeys.has(`${item.id}-${idx}`) ? 1 : 0),
    0
  );
  const progressPct = total > 0 ? Math.round((solvedCount / total) * 100) : 0;

  return (
    <div className="w-full rounded-2xl bg-[#F4ECE0]/90 border border-[#E0D2BC] px-3.5 py-2.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Prev / Current / Next stepper */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentIndex <= 0}
            onClick={() => onSelect(currentIndex - 1)}
            className="p-1.5 rounded-lg bg-[#FFFDF8] hover:bg-[#FAF6EE] disabled:opacity-40 text-[#5C4E41] border border-[#DFD2BC] transition-colors cursor-pointer disabled:cursor-not-allowed"
            aria-label="上一題"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="px-2.5 py-1 rounded-lg bg-[#FFFDF8] border border-[#DFD2BC] text-xs sm:text-sm font-bold text-[#2C2520] tabular-nums">
            第 {currentIndex + 1} / {total} 題
            {items[currentIndex]?.isReview && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#D63B2F] text-white text-[10px] font-bold">
                複習
              </span>
            )}
          </span>

          <button
            type="button"
            disabled={currentIndex >= total - 1}
            onClick={() => onSelect(currentIndex + 1)}
            className="p-1.5 rounded-lg bg-[#FFFDF8] hover:bg-[#FAF6EE] disabled:opacity-40 text-[#5C4E41] border border-[#DFD2BC] transition-colors cursor-pointer disabled:cursor-not-allowed"
            aria-label="下一題"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="flex-1 min-w-[120px] max-w-xs flex items-center gap-2">
          <div className="flex-1 h-2 rounded-full bg-[#E5DAC8] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#2E7D5B] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-xs font-bold text-[#6D5D4E] tabular-nums shrink-0">
            已完成 {solvedCount}/{total}
          </span>
        </div>

        {/* Expand / collapse full question grid */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFFDF8] hover:bg-[#FAF6EE] text-xs font-bold text-[#5C4E41] border border-[#DFD2BC] transition-colors cursor-pointer"
        >
          題目總覽
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expandable responsive grid (handles 20~30+ items cleanly) */}
      {expanded && (
        <div className="mt-3 pt-3 border-t border-[#E2D6C3] grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
          {items.map((item, idx) => {
            const isActive = idx === currentIndex;
            const isSolved = solvedKeys.has(`${item.id}-${idx}`);

            return (
              <button
                key={`${item.id}-${idx}`}
                type="button"
                onClick={() => {
                  onSelect(idx);
                  setExpanded(false);
                }}
                title={
                  item.isReview
                    ? `複習題 #${idx + 1}`
                    : isSolved
                      ? `已通過：${item.char}`
                      : `第 ${idx + 1} 題`
                }
                className={`relative h-9 rounded-lg text-sm font-bold transition-all cursor-pointer flex items-center justify-center ${
                  isActive
                    ? 'bg-[#B83B2A] text-[#FAF6EE] shadow-sm ring-2 ring-[#B83B2A]/30'
                    : isSolved
                      ? 'bg-[#EAF4EE] text-[#1E593F] border border-[#9FD0B5] hover:bg-[#DCF0E4]'
                      : 'bg-[#FFFDF8] text-[#5C4E41] border border-[#DFD2BC] hover:border-[#BFA888]'
                }`}
              >
                {isSolved ? item.char : idx + 1}
                {item.isReview && !isSolved && (
                  <span className="absolute -top-1 -right-1 px-1 rounded bg-[#D63B2F] text-white text-[9px] leading-tight font-bold">
                    複
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
