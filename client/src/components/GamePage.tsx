import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Check, Loader2, Trash2 } from 'lucide-react';
import { DEMO_PUZZLES, STROKE_DATA } from '../data/demoPuzzles';
import {
  fetchGamePuzzles,
  fetchUsers,
  recordProgress,
  type GamePuzzleItem,
} from '../lib/api';
import {
  buildOptionPool,
  CANVAS_SIZE,
  computeStrokesBBox,
  resolveRenderableStrokes,
} from '../lib/strokeParser';
import type {
  DifficultyMode,
  OptionTileItem,
  PartCheckIssue,
  PlacedPart,
} from '../types/puzzle';
import { TopBar, type GroupOption } from './TopBar';
import { QuestionNav } from './QuestionNav';
import { CalligraphyBoard } from './CalligraphyBoard';
import { OptionTray } from './OptionTray';
import { FeedbackBanner } from './FeedbackBanner';

interface DragState {
  source: 'tray' | 'board';
  item: OptionTileItem;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  isDragging: boolean;
}

interface SessionPuzzle extends GamePuzzleItem {
  isReview?: boolean;
}

interface GamePageProps {
  onOpenAdmin: () => void;
}

function buildFallbackPuzzles(): SessionPuzzle[] {
  return DEMO_PUZZLES.map((p) => ({
    ...p,
    character: STROKE_DATA[p.char],
  }));
}

export function GamePage({ onOpenAdmin }: GamePageProps) {
  const [activeUser, setActiveUser] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('user')?.trim().toLowerCase() || null;
  });
  const [availableUsers, setAvailableUsers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [allPuzzles, setAllPuzzles] = useState<SessionPuzzle[]>(() => buildFallbackPuzzles());
  const [selectedGroup, setSelectedGroup] = useState<string>('__all__');
  const [queue, setQueue] = useState<SessionPuzzle[]>(() => buildFallbackPuzzles());

  const [puzzleIndex, setPuzzleIndex] = useState(0);
  const [difficulty, setDifficulty] = useState<DifficultyMode>('challenge');
  const [solvedKeys, setSolvedKeys] = useState<Set<string>>(() => new Set());

  const groupOptions = useMemo<GroupOption[]>(() => {
    const opts: GroupOption[] = [
      { value: '__all__', label: '全部題目', count: allPuzzles.length },
    ];
    const unmasteredCount = allPuzzles.filter((p) => !p.isMastered).length;
    if (unmasteredCount > 0 && unmasteredCount < allPuzzles.length) {
      opts.push({ value: '__unmastered__', label: '未精熟／錯題', count: unmasteredCount });
    }
    const counts = new Map<string, number>();
    for (const p of allPuzzles) {
      const tag = p.weekTag?.trim() || '未分類';
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    for (const [tag, count] of counts.entries()) {
      opts.push({ value: tag, label: tag, count });
    }
    return opts;
  }, [allPuzzles]);

  const applyGroupFilter = useCallback(
    (source: SessionPuzzle[], group: string) => {
      let filtered = source;
      if (group === '__unmastered__') {
        filtered = source.filter((p) => !p.isMastered);
      } else if (group !== '__all__') {
        filtered = source.filter((p) => (p.weekTag?.trim() || '未分類') === group);
      }
      const nextQueue = filtered.length > 0 ? filtered : source;
      setQueue(nextQueue);
      setPuzzleIndex(0);
      setOptions(nextQueue[0] ? buildOptionPool(nextQueue[0]) : []);
      setPlacedParts([]);
      setSelectedTrayItemId(null);
      setSelectedBoardItemId(null);
      setSolvedKeys(new Set());
      setCheckStatus('idle');
      setCheckIssues([]);
    },
    []
  );

  const handleSelectGroup = useCallback(
    (group: string) => {
      setSelectedGroup(group);
      applyGroupFilter(allPuzzles, group);
    },
    [allPuzzles, applyGroupFilter]
  );

  const puzzle = queue[puzzleIndex] ?? queue[0];
  const character = puzzle?.character;

  const [options, setOptions] = useState<OptionTileItem[]>(() =>
    puzzle ? buildOptionPool(puzzle) : []
  );
  const [placedParts, setPlacedParts] = useState<PlacedPart[]>([]);
  const [selectedTrayItemId, setSelectedTrayItemId] = useState<string | null>(null);
  const [selectedBoardItemId, setSelectedBoardItemId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [isOverBoard, setIsOverBoard] = useState(false);

  const [checkStatus, setCheckStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [checkIssues, setCheckIssues] = useState<PartCheckIssue[]>([]);
  const [compareAnimKey, setCompareAnimKey] = useState(0);

  const boardRef = useRef<HTMLDivElement | null>(null);

  // Load assigned puzzles from backend SQLite API (fallback to Phase 1 demos if offline)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    Promise.all([
      fetchGamePuzzles(activeUser),
      fetchUsers().catch(() => []),
    ])
      .then(([puzzleRes, users]) => {
        if (cancelled) return;
        setAvailableUsers(users.map((u) => u.user_id));
        const loaded: SessionPuzzle[] =
          puzzleRes.items.length > 0 ? puzzleRes.items : buildFallbackPuzzles();
        setAllPuzzles(loaded);
        setSelectedGroup('__all__');
        applyGroupFilter(loaded, '__all__');
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = buildFallbackPuzzles();
        setAllPuzzles(fallback);
        setSelectedGroup('__all__');
        applyGroupFilter(fallback, '__all__');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeUser, applyGroupFilter]);

  const handleSelectUser = (user: string | null) => {
    setActiveUser(user);
    const url = new URL(window.location.href);
    if (user) {
      url.searchParams.set('user', user);
    } else {
      url.searchParams.delete('user');
    }
    window.history.replaceState({}, '', url.toString());
  };

  const uniformViewportSpan = useMemo(() => {
    if (!puzzle || !character) return 1400;
    let maxDim = 920;
    for (const part of puzzle.parts) {
      const bbox = computeStrokesBBox(character.strokes, part.strokes);
      maxDim = Math.max(maxDim, bbox.width, bbox.height);
    }
    return Math.min(2048, Math.ceil(maxDim * 1.18));
  }, [puzzle, character]);

  const placedIds = useMemo(
    () => new Set(placedParts.map((p) => p.item.id)),
    [placedParts]
  );

  const resetPuzzleState = useCallback(
    (targetIndex: number) => {
      const nextPuzzle = queue[targetIndex];
      if (!nextPuzzle) return;
      setPuzzleIndex(targetIndex);
      setOptions(buildOptionPool(nextPuzzle));
      setPlacedParts([]);
      setSelectedTrayItemId(null);
      setSelectedBoardItemId(null);
      setDragState(null);
      setIsOverBoard(false);
      setCheckStatus('idle');
      setCheckIssues([]);
    },
    [queue]
  );

  const computeClampedOffset = useCallback(
    (item: OptionTileItem, centerClientX: number, centerClientY: number) => {
      const boardEl = boardRef.current;
      if (!boardEl || !character) return null;
      const rect = boardEl.getBoundingClientRect();
      const dropSvgX = ((centerClientX - rect.left) / rect.width) * CANVAS_SIZE;
      const dropSvgY = ((centerClientY - rect.top) / rect.height) * CANVAS_SIZE;

      const bbox = computeStrokesBBox(character.strokes, item.strokes);
      let offsetX = dropSvgX - bbox.cx;
      let offsetY = dropSvgY - bbox.cy;

      const margin = 48;
      const minOffsetX = margin - bbox.minX;
      const maxOffsetX = CANVAS_SIZE - margin - bbox.maxX;
      const minOffsetY = margin - bbox.minY;
      const maxOffsetY = CANVAS_SIZE - margin - bbox.maxY;

      offsetX = Math.max(minOffsetX, Math.min(maxOffsetX, offsetX));
      offsetY = Math.max(minOffsetY, Math.min(maxOffsetY, offsetY));

      return { offsetX, offsetY };
    },
    [character]
  );

  const isPointerInsideBoard = useCallback((clientX: number, clientY: number, pad = 16) => {
    const boardEl = boardRef.current;
    if (!boardEl) return false;
    const rect = boardEl.getBoundingClientRect();
    return (
      clientX >= rect.left - pad &&
      clientX <= rect.right + pad &&
      clientY >= rect.top - pad &&
      clientY <= rect.bottom + pad
    );
  }, []);

  const upsertPlacedPart = useCallback(
    (item: OptionTileItem, offsetX: number, offsetY: number) => {
      setPlacedParts((prev) => {
        const exists = prev.some((p) => p.item.id === item.id);
        if (exists) {
          return prev.map((p) =>
            p.item.id === item.id ? { ...p, offsetX, offsetY } : p
          );
        }
        return [...prev, { item, offsetX, offsetY }];
      });
      setSelectedTrayItemId(null);
      setSelectedBoardItemId(null);
      setCheckStatus('idle');
      setCheckIssues([]);
    },
    []
  );

  const removePlacedPart = useCallback((itemId: string) => {
    setPlacedParts((prev) => prev.filter((p) => p.item.id !== itemId));
    setSelectedBoardItemId((prev) => (prev === itemId ? null : prev));
    setCheckStatus('idle');
    setCheckIssues([]);
  }, []);

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      const movedEnough = dragState.isDragging || Math.hypot(dx, dy) > 6;

      if (movedEnough) {
        e.preventDefault();
        const centerX = e.clientX - dragState.grabOffsetX;
        const centerY = e.clientY - dragState.grabOffsetY;
        setIsOverBoard(isPointerInsideBoard(centerX, centerY));
      }

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              currentX: e.clientX,
              currentY: e.clientY,
              isDragging: movedEnough,
            }
          : null
      );
    };

    const handlePointerUp = (e: PointerEvent) => {
      const centerX = e.clientX - dragState.grabOffsetX;
      const centerY = e.clientY - dragState.grabOffsetY;

      if (dragState.isDragging) {
        if (isPointerInsideBoard(centerX, centerY)) {
          const clamped = computeClampedOffset(dragState.item, centerX, centerY);
          if (clamped) {
            upsertPlacedPart(dragState.item, clamped.offsetX, clamped.offsetY);
          }
        } else if (dragState.source === 'board') {
          removePlacedPart(dragState.item.id);
        }
      } else {
        if (dragState.source === 'tray') {
          setSelectedTrayItemId((prev) =>
            prev === dragState.item.id ? null : dragState.item.id
          );
          setSelectedBoardItemId(null);
        } else {
          setSelectedBoardItemId((prev) =>
            prev === dragState.item.id ? null : dragState.item.id
          );
          setSelectedTrayItemId(null);
        }
      }

      setDragState(null);
      setIsOverBoard(false);
    };

    const handlePointerCancel = () => {
      setDragState(null);
      setIsOverBoard(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [
    dragState,
    isPointerInsideBoard,
    computeClampedOffset,
    upsertPlacedPart,
    removePlacedPart,
  ]);

  const handleTilePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, item: OptionTileItem) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      setDragState({
        source: 'tray',
        item,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        grabOffsetX: 0,
        grabOffsetY: 0,
        isDragging: false,
      });
    },
    []
  );

  const handlePlacedPartPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, placed: PlacedPart) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();

      const boardEl = boardRef.current;
      let grabOffsetX = 0;
      let grabOffsetY = 0;
      if (boardEl && character) {
        const rect = boardEl.getBoundingClientRect();
        const bbox = computeStrokesBBox(character.strokes, placed.item.strokes);
        const partScreenCx = rect.left + ((bbox.cx + placed.offsetX) / CANVAS_SIZE) * rect.width;
        const partScreenCy = rect.top + ((bbox.cy + placed.offsetY) / CANVAS_SIZE) * rect.height;
        grabOffsetX = e.clientX - partScreenCx;
        grabOffsetY = e.clientY - partScreenCy;
      }

      setDragState({
        source: 'board',
        item: placed.item,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        grabOffsetX,
        grabOffsetY,
        isDragging: false,
      });
    },
    [character]
  );

  const handleBoardClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (checkStatus === 'correct') return;

      if (selectedTrayItemId) {
        const selectedItem = options.find((o) => o.id === selectedTrayItemId);
        if (selectedItem) {
          const clamped = computeClampedOffset(selectedItem, e.clientX, e.clientY);
          if (clamped) {
            upsertPlacedPart(selectedItem, clamped.offsetX, clamped.offsetY);
          }
          return;
        }
      }

      setSelectedBoardItemId(null);
    },
    [checkStatus, selectedTrayItemId, options, computeClampedOffset, upsertPlacedPart]
  );

  const handleCheckAnswer = () => {
    if (!puzzle || !character) return;
    const issues: PartCheckIssue[] = [];
    const partById = new Map(puzzle.parts.map((p) => [p.id, p]));

    for (const placed of placedParts) {
      if (placed.item.isDistractor && placed.item.distractor) {
        issues.push({
          id: `dist-${placed.item.id}`,
          kind: 'wrong_distractor',
          itemId: placed.item.id,
          basePartId: placed.item.basePartId,
          hint: placed.item.distractor.hint,
          distractor: placed.item.distractor,
        });
      }
    }

    const byBasePart = new Map<string, PlacedPart[]>();
    for (const placed of placedParts) {
      const list = byBasePart.get(placed.item.basePartId) ?? [];
      list.push(placed);
      byBasePart.set(placed.item.basePartId, list);
    }
    for (const [basePartId, list] of byBasePart.entries()) {
      if (list.length > 1) {
        const label = partById.get(basePartId)?.label ?? '同一個位置';
        issues.push({
          id: `dup-${basePartId}`,
          kind: 'duplicate_part',
          itemId: list[1].item.id,
          basePartId,
          hint: `「${label}」放了重複的部件喔，請移掉多餘的那一個！`,
        });
      }
    }

    const missingParts = puzzle.parts.filter((p) => !byBasePart.has(p.id));
    if (missingParts.length > 0) {
      issues.push({
        id: 'missing-parts',
        kind: 'missing_part',
        hint: `這個字需要 ${puzzle.parts.length} 個部件，還少了 ${missingParts.length} 個喔！`,
      });
    }

    if (issues.length === 0) {
      const placedInfo = placedParts.map((placed) => {
        const bbox = computeStrokesBBox(character.strokes, placed.item.strokes);
        return {
          placed,
          part: partById.get(placed.item.basePartId)!,
          nativeCx: bbox.cx,
          nativeCy: bbox.cy,
          actualCx: bbox.cx + placed.offsetX,
          actualCy: bbox.cy + placed.offsetY,
        };
      });

      const misplacedIds = new Set<string>();

      for (let i = 0; i < placedInfo.length; i++) {
        for (let j = i + 1; j < placedInfo.length; j++) {
          const a = placedInfo[i];
          const b = placedInfo[j];

          if (a.nativeCx + 280 < b.nativeCx && a.actualCx > b.actualCx - 60) {
            misplacedIds.add(a.placed.item.id);
            misplacedIds.add(b.placed.item.id);
          } else if (b.nativeCx + 280 < a.nativeCx && b.actualCx > a.actualCx - 60) {
            misplacedIds.add(a.placed.item.id);
            misplacedIds.add(b.placed.item.id);
          }

          if (Math.abs(a.nativeCx - b.nativeCx) < 420) {
            if (a.nativeCy + 260 < b.nativeCy && a.actualCy > b.actualCy - 40) {
              misplacedIds.add(a.placed.item.id);
              misplacedIds.add(b.placed.item.id);
            } else if (b.nativeCy + 260 < a.nativeCy && b.actualCy > a.actualCy - 40) {
              misplacedIds.add(a.placed.item.id);
              misplacedIds.add(b.placed.item.id);
            }
          }
        }
      }

      for (const info of placedInfo) {
        const dist = Math.hypot(info.placed.offsetX, info.placed.offsetY);
        if (dist > 680) {
          misplacedIds.add(info.placed.item.id);
        }
      }

      if (misplacedIds.size > 0) {
        for (const info of placedInfo) {
          if (misplacedIds.has(info.placed.item.id)) {
            issues.push({
              id: `pos-${info.placed.item.id}`,
              kind: 'wrong_position',
              itemId: info.placed.item.id,
              basePartId: info.part.id,
              hint: `部件選對了，但「${info.part.label}」的位置擺偏了，試著拖曳調整一下！`,
            });
          }
        }
      }
    }

    setCheckIssues(issues);
    const isCorrect = issues.length === 0;
    const firstWrongDistractorId =
      issues.find((i) => i.kind === 'wrong_distractor')?.distractor?.id ?? null;

    // Report attempt to backend SQLite (fire-and-forget)
    if (puzzle.dbId) {
      recordProgress({
        user_id: activeUser || 'guest',
        puzzle_id: puzzle.dbId,
        is_correct: isCorrect,
        wrong_distractor_id: firstWrongDistractorId,
      }).catch(() => {});
    }

    if (isCorrect) {
      setCheckStatus('correct');
      setSolvedKeys((prev) => new Set(prev).add(`${puzzle.id}-${puzzleIndex}`));
    } else {
      setCheckStatus('wrong');
      setCompareAnimKey((k) => k + 1);

      // Auto-queue missed puzzle at the end of the session for review (avoid duplicates after current index)
      setQueue((prev) => {
        const alreadyQueuedLater = prev
          .slice(puzzleIndex + 1)
          .some((item) => item.id === puzzle.id);
        if (alreadyQueuedLater) return prev;
        return [...prev, { ...puzzle, isReview: true }];
      });
    }
  };

  const handleReplayCompare = () => {
    setCompareAnimKey((k) => k + 1);
  };

  const handleRemoveWrongParts = () => {
    const wrongItemIds = new Set(
      checkIssues
        .filter((i) => i.kind === 'wrong_distractor' && i.itemId)
        .map((i) => i.itemId!)
    );
    setPlacedParts((prev) => prev.filter((p) => !wrongItemIds.has(p.item.id)));
    setCheckStatus('idle');
    setCheckIssues([]);
  };

  const renderDragGhost = () => {
    if (!dragState?.isDragging || !character) return null;
    const boardWidth = boardRef.current?.getBoundingClientRect().width ?? 360;
    const bbox = computeStrokesBBox(character.strokes, dragState.item.strokes);
    const pad = 40;
    const svgW = bbox.width + pad * 2;
    const svgH = bbox.height + pad * 2;
    const scale = boardWidth / CANVAS_SIZE;
    const pxW = Math.max(44, svgW * scale);
    const pxH = Math.max(44, svgH * scale);

    const ghostLeft = dragState.currentX - dragState.grabOffsetX;
    const ghostTop = dragState.currentY - dragState.grabOffsetY;
    const willRemove = dragState.source === 'board' && !isOverBoard;

    const strokes = resolveRenderableStrokes(
      character,
      dragState.item.strokes,
      dragState.item.distractor
    );

    return (
      <div
        className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
        style={{ left: ghostLeft, top: ghostTop }}
      >
        <div
          style={{ width: pxW, height: pxH }}
          className={`transition-opacity ${
            willRemove
              ? 'opacity-45'
              : 'opacity-90 drop-shadow-[0_10px_18px_rgba(44,37,32,0.28)]'
          }`}
        >
          <svg
            viewBox={`${(bbox.minX - pad).toFixed(1)} ${(bbox.minY - pad).toFixed(1)} ${svgW.toFixed(1)} ${svgH.toFixed(1)}`}
            className="w-full h-full"
          >
            {strokes.map((s) => (
              <path
                key={s.key}
                d={s.d}
                transform={s.transform}
                fill={willRemove ? '#B83B2A' : '#1E1B18'}
              />
            ))}
          </svg>
        </div>
        {willRemove && (
          <span className="mt-1 px-2 py-0.5 rounded-full bg-[#B83B2A] text-white text-[11px] font-bold shadow">
            放開退回選項池
          </span>
        )}
      </div>
    );
  };

  if (loading || !puzzle || !character) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-[#7A695A] gap-2">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span className="text-sm font-semibold">正在載入教育部標準楷體題庫…</span>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <TopBar
        groups={groupOptions}
        selectedGroup={selectedGroup}
        onSelectGroup={handleSelectGroup}
        difficulty={difficulty}
        activeUser={activeUser}
        availableUsers={availableUsers}
        onSelectUser={handleSelectUser}
        onToggleDifficulty={setDifficulty}
        onReset={() => resetPuzzleState(puzzleIndex)}
        onOpenAdmin={onOpenAdmin}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-3 flex flex-col gap-4">
        <QuestionNav
          items={queue}
          currentIndex={puzzleIndex}
          solvedKeys={solvedKeys}
          onSelect={resetPuzzleState}
        />

        <FeedbackBanner
          status={checkStatus}
          issues={checkIssues}
          hasNextPuzzle={puzzleIndex < queue.length - 1}
          onReplayCompare={handleReplayCompare}
          onNextPuzzle={() => resetPuzzleState(puzzleIndex + 1)}
          onRemoveWrongParts={handleRemoveWrongParts}
        />

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-6 flex flex-col items-center gap-4">
            <CalligraphyBoard
              boardRef={boardRef}
              puzzle={puzzle}
              character={character}
              placedParts={placedParts}
              difficulty={difficulty}
              isBoardDropActive={Boolean(dragState?.isDragging && isOverBoard)}
              hasSelectedTrayItem={Boolean(selectedTrayItemId)}
              selectedBoardItemId={selectedBoardItemId}
              draggingBoardItemId={
                dragState?.isDragging && dragState.source === 'board'
                  ? dragState.item.id
                  : null
              }
              checkStatus={checkStatus}
              checkIssues={checkIssues}
              compareAnimKey={compareAnimKey}
              onBoardClick={handleBoardClick}
              onPlacedPartPointerDown={handlePlacedPartPointerDown}
              onRemovePlacedPart={removePlacedPart}
            />

            <div className="w-full max-w-[380px] flex items-center gap-2.5">
              <button
                type="button"
                disabled={placedParts.length === 0 || checkStatus === 'correct'}
                onClick={handleCheckAnswer}
                className={`flex-1 py-3.5 px-6 rounded-2xl font-bold text-base flex items-center justify-center gap-2 transition-all shadow-sm ${
                  checkStatus === 'correct'
                    ? 'bg-[#2E7D5B] text-white cursor-default'
                    : placedParts.length > 0
                      ? 'bg-[#B83B2A] hover:bg-[#9E2F20] active:scale-[0.98] text-[#FAF6EE] shadow-md cursor-pointer'
                      : 'bg-[#E5DAC8] text-[#A29382] cursor-not-allowed'
                }`}
              >
                <Check className="w-5 h-5" />
                {checkStatus === 'correct' ? '已過關！' : '檢查答案'}
              </button>

              {placedParts.length > 0 && checkStatus !== 'correct' && (
                <button
                  type="button"
                  onClick={() => {
                    setPlacedParts([]);
                    setSelectedBoardItemId(null);
                    setCheckStatus('idle');
                    setCheckIssues([]);
                  }}
                  className="p-3.5 rounded-2xl bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#5C4E41] border border-[#DFD3BE] transition-colors cursor-pointer"
                  title="清空習字格"
                  aria-label="清空習字格"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-6">
            <OptionTray
              character={character}
              options={options}
              placedIds={placedIds}
              selectedItemId={selectedTrayItemId}
              draggingItemId={
                dragState?.isDragging && dragState.source === 'tray'
                  ? dragState.item.id
                  : null
              }
              viewportSpan={uniformViewportSpan}
              disabled={checkStatus === 'correct'}
              onTilePointerDown={handleTilePointerDown}
            />
          </div>
        </div>
      </main>

      {renderDragGhost()}
    </div>
  );
}
