import { BookOpen, Grid2X2, LayoutGrid, RotateCcw, Settings, User } from 'lucide-react';
import type { DifficultyMode } from '../types/puzzle';

export interface GroupOption {
  value: string;
  label: string;
  count: number;
}

interface TopBarProps {
  groups: GroupOption[];
  selectedGroup: string;
  onSelectGroup: (group: string) => void;
  difficulty: DifficultyMode;
  activeUser: string | null;
  availableUsers: string[];
  onSelectUser: (user: string | null) => void;
  onToggleDifficulty: (mode: DifficultyMode) => void;
  onReset: () => void;
  onOpenAdmin: () => void;
}

export function TopBar({
  groups,
  selectedGroup,
  onSelectGroup,
  difficulty,
  activeUser,
  availableUsers,
  onSelectUser,
  onToggleDifficulty,
  onReset,
  onOpenAdmin,
}: TopBarProps) {
  return (
    <header className="w-full max-w-5xl mx-auto px-4 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
      {/* Brand + User */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#B83B2A] text-[#FAF6EE] flex items-center justify-center font-bold text-xl shadow-sm border border-[#962D1F]">
          字
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold tracking-wide text-[#2C2520] leading-tight">
              國字拼圖 <span className="text-sm font-medium text-[#8C7A6B]">ZiPuzzle</span>
            </h1>
            {activeUser ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFE7D8] border border-[#DFD3BE] text-xs font-bold text-[#5C4E41]">
                <User className="w-3 h-3" />
                {activeUser}
              </span>
            ) : availableUsers.length > 0 ? (
              <select
                value=""
                onChange={(e) => onSelectUser(e.target.value || null)}
                className="px-2 py-0.5 rounded-full bg-[#EFE7D8] border border-[#DFD3BE] text-xs font-bold text-[#5C4E41] cursor-pointer"
                aria-label="選擇練習帳號"
              >
                <option value="">全部題庫</option>
                {availableUsers.map((u) => (
                  <option key={u} value={u}>
                    {u} 的題本
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          <p className="text-xs text-[#8C7A6B]">教育部標準楷體・細節辨識拼圖</p>
        </div>
      </div>

      {/* Lesson / Group Range Selector */}
      <div className="flex items-center gap-1.5 bg-[#EFE7D8] px-2.5 py-1.5 rounded-xl border border-[#DFD3BE]">
        <BookOpen className="w-4 h-4 text-[#7A695A] shrink-0" />
        <label htmlFor="group-range-select" className="text-xs font-bold text-[#6D5D4E] shrink-0">
          測驗範圍
        </label>
        <select
          id="group-range-select"
          value={selectedGroup}
          onChange={(e) => onSelectGroup(e.target.value)}
          className="bg-[#FAF6EE] text-[#2C2520] text-xs sm:text-sm font-bold px-2.5 py-1 rounded-lg border border-[#D4C3A8] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#B83B2A]/40"
        >
          {groups.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}（{g.count} 題）
            </option>
          ))}
        </select>
      </div>

      {/* Mode, Reset & Admin controls */}
      <div className="flex items-center gap-2">
        <div className="flex items-center bg-[#EFE7D8] p-1 rounded-xl border border-[#DFD3BE]">
          <button
            type="button"
            onClick={() => onToggleDifficulty('challenge')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              difficulty === 'challenge'
                ? 'bg-[#FAF6EE] text-[#2C2520] shadow-sm ring-1 ring-[#D4C3A8]'
                : 'text-[#7A695A] hover:text-[#2C2520]'
            }`}
          >
            <Grid2X2 className="w-4 h-4" />
            自由組字
          </button>
          <button
            type="button"
            onClick={() => onToggleDifficulty('hint')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              difficulty === 'hint'
                ? 'bg-[#FAF6EE] text-[#2C2520] shadow-sm ring-1 ring-[#D4C3A8]'
                : 'text-[#7A695A] hover:text-[#2C2520]'
            }`}
            title="只顯示部件數量與大概位置框，不顯示筆畫答案"
          >
            <LayoutGrid className="w-4 h-4" />
            結構提示
          </button>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="p-2 rounded-xl bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#5C4E41] border border-[#DFD3BE] transition-colors cursor-pointer"
          title="重新開始這題"
          aria-label="重新開始這題"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenAdmin}
          className="p-2 rounded-xl bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#5C4E41] border border-[#DFD3BE] transition-colors cursor-pointer"
          title="出題管理後台 (/admin)"
          aria-label="出題管理後台"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
