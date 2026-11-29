import { ArrowRight, CheckCircle2, RefreshCw, Sparkles } from 'lucide-react';
import type { PartCheckIssue } from '../types/puzzle';

interface FeedbackBannerProps {
  status: 'idle' | 'correct' | 'wrong';
  issues: PartCheckIssue[];
  hasNextPuzzle: boolean;
  onReplayCompare: () => void;
  onNextPuzzle: () => void;
  onRemoveWrongParts: () => void;
}

export function FeedbackBanner({
  status,
  issues,
  hasNextPuzzle,
  onReplayCompare,
  onNextPuzzle,
  onRemoveWrongParts,
}: FeedbackBannerProps) {
  if (status === 'idle') {
    return (
      <div className="min-h-[72px] rounded-2xl bg-[#F4ECE0]/80 border border-[#E2D6C3] px-4 py-3 flex items-center justify-center text-center text-sm text-[#7A695A]">
        從右側挑選正確的部件拖進習字格自由組字（也可點選部件後再點習字格放入），排好位置後按「檢查答案」！
      </div>
    );
  }

  if (status === 'correct') {
    return (
      <div className="min-h-[72px] rounded-2xl bg-[#EAF4EE] border-2 border-[#7BB897] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#2E7D5B] text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="font-bold text-[#1E593F] text-base">太棒了！部件細節與組字位置都完全正確！</p>
            <p className="text-xs text-[#3C6E58]">你已經掌握這個易錯字的關鍵結構囉。</p>
          </div>
        </div>
        {hasNextPuzzle && (
          <button
            type="button"
            onClick={onNextPuzzle}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E7D5B] hover:bg-[#246649] text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
          >
            下一題
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  const hasDistractorIssue = issues.some((i) => i.kind === 'wrong_distractor');

  return (
    <div className="min-h-[72px] rounded-2xl bg-[#FDF0EE] border-2 border-[#E69A92] px-4 py-3 flex flex-col gap-2.5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#D63B2F] text-white flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <p className="font-bold text-[#9E261D] text-sm sm:text-base">
              {hasDistractorIssue
                ? '差一點點！請看上方紅光閃爍的關鍵筆畫：'
                : '差一點點！請檢查以下提示：'}
            </p>
            <ul className="space-y-1">
              {issues.map((issue) => (
                <li key={issue.id} className="text-sm text-[#5E231E] font-medium flex items-start gap-1.5">
                  <span className="text-[#D63B2F] font-bold">•</span>
                  <span>{issue.hint}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasDistractorIssue && (
            <button
              type="button"
              onClick={onReplayCompare}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-[#FAE6E3] text-[#A82C22] border border-[#E6B3AD] text-xs font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              重播紅光比對
            </button>
          )}
          {hasDistractorIssue && (
            <button
              type="button"
              onClick={onRemoveWrongParts}
              className="px-3 py-1.5 rounded-lg bg-[#D63B2F] hover:bg-[#B83026] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              移掉錯誤部件
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
