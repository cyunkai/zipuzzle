import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Edit3,
  Loader2,
  Lock,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UserPlus,
  Wand2,
  X,
} from 'lucide-react';
import {
  assignPuzzleToUser,
  batchCreateAdminPuzzles,
  createAdminPuzzle,
  deleteAdminPuzzle,
  fetchAdminPuzzles,
  fetchAdminStrokes,
  generatePuzzleAi,
  unassignPuzzleFromUser,
  updateAdminPuzzle,
  verifyAdminPin,
  type AdminPuzzleRecord,
} from '../lib/api';
import { CANVAS_SIZE, computeStrokesBBox } from '../lib/strokeParser';
import type {
  DistractorType,
  ParsedCharacter,
  PuzzleDistractor,
  PuzzlePart,
} from '../types/puzzle';
import { PartSvg } from './PartSvg';

const PART_COLORS = ['#2563EB', '#16A34A', '#9333EA', '#EA580C', '#0D9488', '#DB2777'];

interface AdminPageProps {
  onBackToGame: () => void;
}

export function AdminPage({ onBackToGame }: AdminPageProps) {
  const [pin, setPin] = useState(() => sessionStorage.getItem('zipuzzle_admin_pin') || '');
  const [pinInput, setPinInput] = useState('');
  const [isAuthed, setIsAuthed] = useState(false);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');
  const [authError, setAuthError] = useState('');

  // Library state
  const [puzzles, setPuzzles] = useState<AdminPuzzleRecord[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [assignDraftUser, setAssignDraftUser] = useState('');
  const [assignDraftWeek, setAssignDraftWeek] = useState('第1課');
  const [libraryGroupFilter, setLibraryGroupFilter] = useState<string>('__all__');

  // Editor state
  const [creatorMode, setCreatorMode] = useState<'single' | 'batch'>('single');
  const [batchInput, setBatchInput] = useState('');
  const [editingDbId, setEditingDbId] = useState<number | null>(null);
  const [charInput, setCharInput] = useState('');
  const [character, setCharacter] = useState<ParsedCharacter | null>(null);
  const [draft, setDraft] = useState<AdminPuzzleRecord['puzzle'] | null>(null);
  const [activePartId, setActivePartId] = useState<string>('p1');
  const [showStrokeNums, setShowStrokeNums] = useState(true);
  const [selectedAssignUsers, setSelectedAssignUsers] = useState<string[]>([]);
  const [customUserInput, setCustomUserInput] = useState('');
  const [weekTag, setWeekTag] = useState('第1課');
  const [refCharCache, setRefCharCache] = useState<Record<string, ParsedCharacter>>({});
  const [refCharInputs, setRefCharInputs] = useState<Record<string, string>>({});

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadLibrary = useCallback(async (verifiedPin: string) => {
    setLoadingList(true);
    try {
      const items = await fetchAdminPuzzles(verifiedPin);
      setPuzzles(items);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '無法讀取題庫');
    } finally {
      setLoadingList(false);
    }
  }, [showToast]);

  // Auto-verify stored PIN on mount
  useEffect(() => {
    if (!pin) return;
    verifyAdminPin(pin)
      .then((res) => {
        setIsAuthed(true);
        setHasGeminiKey(res.hasGeminiKey);
        setGeminiModel(res.geminiModel);
        loadLibrary(pin);
      })
      .catch(() => {
        sessionStorage.removeItem('zipuzzle_admin_pin');
        setPin('');
        setIsAuthed(false);
      });
  }, [pin, loadLibrary]);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await verifyAdminPin(pinInput.trim());
      sessionStorage.setItem('zipuzzle_admin_pin', pinInput.trim());
      setPin(pinInput.trim());
      setIsAuthed(true);
      setHasGeminiKey(res.hasGeminiKey);
      setGeminiModel(res.geminiModel);
      loadLibrary(pinInput.trim());
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'PIN 碼錯誤');
    }
  };

  // Load MOE strokes for manual editing
  const handleLoadManual = async () => {
    const ch = Array.from(charInput.trim())[0];
    if (!ch) {
      showToast('err', '請先輸入一個繁體國字');
      return;
    }
    setBusyAction('manual');
    try {
      const parsed = await fetchAdminStrokes(pin, ch);
      const mid = Math.max(1, Math.floor(parsed.strokeCount / 2));
      const allIndices = parsed.strokes.map((s) => s.index);
      setEditingDbId(null);
      setCharacter(parsed);
      setDraft({
        char: parsed.char,
        zhuyin: '',
        sampleWord: parsed.char,
        layout: 'compound',
        parts: ([
          { id: 'p1', zone: 'left', label: '部件 1', strokes: allIndices.slice(0, mid) },
          { id: 'p2', zone: 'right', label: '部件 2', strokes: allIndices.slice(mid) },
        ] as PuzzlePart[]).filter((p) => p.strokes.length > 0),
        distractors: [],
      });
      setActivePartId('p1');
      showToast('ok', `已載入「${parsed.char}」（教育部標準楷體，共 ${parsed.strokeCount} 畫）`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '載入失敗');
    } finally {
      setBusyAction(null);
    }
  };

  // AI Generate via Gemini Structured Outputs (preserves editingDbId if re-running AI on currently edited char)
  const handleAiGenerate = async () => {
    const ch = Array.from(charInput.trim())[0];
    if (!ch) {
      showToast('err', '請先輸入一個繁體國字');
      return;
    }
    setBusyAction('ai');
    try {
      const res = await generatePuzzleAi(pin, ch);
      if (draft?.char !== res.character.char) {
        setEditingDbId(null);
      }
      setCharacter(res.character);
      setDraft(res.puzzle);
      setActivePartId(res.puzzle.parts[0]?.id || 'p1');
      showToast('ok', `AI 已完成「${res.character.char}」拆解與假部件建議，可直接微調後儲存！`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'AI 出題失敗');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCloseEditor = () => {
    setEditingDbId(null);
    setDraft(null);
    setCharacter(null);
    setCharInput('');
  };

  const parsedBatchChars = useMemo(() => {
    // Keep only CJK Unified Ideographs (and deduplicate)
    const matches = batchInput.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) ?? [];
    return Array.from(new Set(matches));
  }, [batchInput]);

  const handleBatchCreate = async () => {
    if (parsedBatchChars.length === 0) {
      showToast('err', '請輸入至少一個繁體國字（可直接貼上整課生字）');
      return;
    }
    setBusyAction('batch');
    try {
      const users = [...selectedAssignUsers];
      if (customUserInput.trim()) {
        users.push(customUserInput.trim().toLowerCase());
      }
      const res = await batchCreateAdminPuzzles(pin, parsedBatchChars, users, weekTag);
      const createdChars = res.created.map((c) => c.char).join('');
      const msg =
        res.notFound.length > 0
          ? `已建立 ${res.created.length} 個生字（${createdChars}）；找不到教育部資料：${res.notFound.join('、')}`
          : `已批次建立 ${res.created.length} 個待編輯生字（${createdChars}），請於下方逐一編輯！`;
      showToast('ok', msg);
      setBatchInput('');
      if (weekTag.trim()) {
        setLibraryGroupFilter(weekTag.trim());
      }
      await loadLibrary(pin);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '批次建立失敗');
    } finally {
      setBusyAction(null);
    }
  };

  // Load existing puzzle into editor
  const handleEditExisting = async (record: AdminPuzzleRecord) => {
    setBusyAction(`edit-${record.id}`);
    try {
      const parsed = await fetchAdminStrokes(pin, record.char);
      setCreatorMode('single');
      setEditingDbId(record.id);
      setCharInput(record.char);
      setCharacter(parsed);
      setDraft(structuredClone(record.puzzle));
      setActivePartId(record.puzzle.parts[0]?.id || 'p1');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '無法載入字形資料');
    } finally {
      setBusyAction(null);
    }
  };

  // Toggle or assign a clicked stroke to the active part:
  // - If already in activePartId -> remove it (becomes unassigned/gray)
  // - Otherwise -> move it into activePartId
  const handleStrokeClick = (strokeIdx: number) => {
    if (!draft) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const activePart = prev.parts.find((p) => p.id === activePartId);
      const alreadyInActive = activePart?.strokes.includes(strokeIdx) ?? false;

      const parts = prev.parts.map((p) => {
        const filtered = p.strokes.filter((s) => s !== strokeIdx);
        if (p.id === activePartId && !alreadyInActive) {
          return { ...p, strokes: [...filtered, strokeIdx].sort((a, b) => a - b) };
        }
        return { ...p, strokes: filtered };
      });
      return { ...prev, parts };
    });
  };

  const handleRemoveStrokeFromPart = (partId: string, strokeIdx: number) => {
    if (!draft) return;
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        parts: prev.parts.map((p) =>
          p.id === partId
            ? { ...p, strokes: p.strokes.filter((s) => s !== strokeIdx) }
            : p
        ),
      };
    });
  };

  const handleAddPart = () => {
    if (!draft) return;
    const nextNum = draft.parts.length + 1;
    const id = `p${Date.now().toString().slice(-4)}`;
    const newPart: PuzzlePart = {
      id,
      zone: 'middle',
      label: `部件 ${nextNum}`,
      strokes: [],
    };
    setDraft({ ...draft, parts: [...draft.parts, newPart] });
    setActivePartId(id);
  };

  const handleRemovePart = (partId: string) => {
    if (!draft || draft.parts.length <= 1) return;
    const target = draft.parts.find((p) => p.id === partId);
    const remaining = draft.parts.filter((p) => p.id !== partId);
    if (target && target.strokes.length > 0) {
      remaining[0] = {
        ...remaining[0],
        strokes: [...remaining[0].strokes, ...target.strokes].sort((a, b) => a - b),
      };
    }
    const distractors = draft.distractors.filter((d) => d.basePart !== partId);
    setDraft({ ...draft, parts: remaining, distractors });
    if (activePartId === partId) {
      setActivePartId(remaining[0].id);
    }
  };

  const handleAddDistractor = () => {
    if (!draft || draft.parts.length === 0) return;
    const basePart = draft.parts.find((p) => p.id === activePartId) || draft.parts[0];
    const defaultStroke = basePart.strokes[basePart.strokes.length - 1] ?? 0;
    const newDist: PuzzleDistractor = {
      id: `d${Date.now().toString().slice(-4)}`,
      basePart: basePart.id,
      type: 'remove_stroke',
      targetStrokes: [defaultStroke],
      hint: '仔細看看這一筆有沒有寫漏喔！',
    };
    setDraft({ ...draft, distractors: [...draft.distractors, newDist] });
  };

  const updateDistractor = (distId: string, patch: Partial<PuzzleDistractor>) => {
    if (!draft) return;
    setDraft({
      ...draft,
      distractors: draft.distractors.map((d) => (d.id === distId ? { ...d, ...patch } : d)),
    });
  };

  const removeDistractor = (distId: string) => {
    if (!draft) return;
    setDraft({
      ...draft,
      distractors: draft.distractors.filter((d) => d.id !== distId),
    });
  };

  const handleLoadRefChar = async (distId: string, rawChar: string) => {
    const ch = Array.from(rawChar.trim())[0];
    if (!ch) {
      showToast('err', '請輸入一個參考繁體字（例如：兒、船、示）');
      return;
    }
    try {
      let parsed = refCharCache[ch];
      if (!parsed) {
        parsed = await fetchAdminStrokes(pin, ch);
        setRefCharCache((prev) => ({ ...prev, [ch]: parsed }));
      }
      setRefCharInputs((prev) => ({ ...prev, [distId]: ch }));
      // Default to last 2 strokes for multi-stroke chars like 兒 (ㄦ is the last 2 strokes), or all strokes if <= 3
      const defaultIndices =
        parsed.strokeCount <= 3
          ? parsed.strokes.map((s) => s.index)
          : parsed.strokes.slice(-2).map((s) => s.index);
      const resolved = defaultIndices
        .map((i) => parsed.strokes[i])
        .filter((s): s is NonNullable<typeof s> => Boolean(s));

      updateDistractor(distId, {
        replacePart: {
          sourceChar: parsed.char,
          sourceStrokes: defaultIndices,
          scaleX: 1,
          scaleY: 1,
          translateX: 0,
          translateY: 0,
          resolvedStrokes: resolved,
        },
      });
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '無法載入參考字形');
    }
  };

  const toggleRefStroke = (dist: PuzzleDistractor, strokeIdx: number) => {
    const rp = dist.replacePart;
    if (!rp) return;
    const refChar = refCharCache[rp.sourceChar];
    if (!refChar) return;

    const exists = rp.sourceStrokes.includes(strokeIdx);
    const nextIndices = exists
      ? rp.sourceStrokes.filter((i) => i !== strokeIdx)
      : [...rp.sourceStrokes, strokeIdx].sort((a, b) => a - b);

    const resolved = nextIndices
      .map((i) => refChar.strokes[i])
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    updateDistractor(dist.id, {
      replacePart: {
        ...rp,
        sourceStrokes: nextIndices,
        resolvedStrokes: resolved,
      },
    });
  };

  const handleSavePuzzle = async () => {
    if (!draft || !character) return;
    const nonEmptyParts = draft.parts.filter((p) => p.strokes.length > 0);
    if (nonEmptyParts.length === 0) {
      showToast('err', '請至少分配一個包含筆畫的部件');
      return;
    }

    const cleanPuzzle = { ...draft, parts: nonEmptyParts };
    setBusyAction('save');
    try {
      if (editingDbId !== null) {
        await updateAdminPuzzle(pin, editingDbId, cleanPuzzle);
        showToast('ok', `已更新「${cleanPuzzle.char}」的題目設定！`);
      } else {
        const users = [...selectedAssignUsers];
        if (customUserInput.trim()) {
          users.push(customUserInput.trim().toLowerCase());
        }
        await createAdminPuzzle(pin, cleanPuzzle, users, weekTag);
        showToast('ok', `已儲存「${cleanPuzzle.char}」並指派給 ${users.join('、') || '題庫'}！`);
      }
      await loadLibrary(pin);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '儲存失敗');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeletePuzzle = async (record: AdminPuzzleRecord) => {
    if (!window.confirm(`確定要刪除「${record.char}」嗎？相關指派與紀錄也會一併移除。`)) {
      return;
    }
    try {
      await deleteAdminPuzzle(pin, record.id);
      if (editingDbId === record.id) {
        setEditingDbId(null);
        setDraft(null);
        setCharacter(null);
      }
      showToast('ok', `已刪除「${record.char}」`);
      await loadLibrary(pin);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '刪除失敗');
    }
  };

  const knownUsers = useMemo(() => {
    const set = new Set<string>();
    for (const rec of puzzles) {
      for (const a of rec.assignments) {
        if (a.user_id.trim()) set.add(a.user_id.trim());
      }
    }
    return Array.from(set).sort();
  }, [puzzles]);

  const strokeToPartIndex = useMemo(() => {
    const map = new Map<number, number>();
    if (!draft) return map;
    draft.parts.forEach((p, idx) => {
      p.strokes.forEach((s) => map.set(s, idx));
    });
    return map;
  }, [draft]);

  const editorViewportSpan = useMemo(() => {
    if (!draft || !character) return 1400;
    let maxDim = 900;
    for (const p of draft.parts) {
      if (p.strokes.length === 0) continue;
      const b = computeStrokesBBox(character.strokes, p.strokes);
      maxDim = Math.max(maxDim, b.width, b.height);
    }
    return Math.min(2048, Math.ceil(maxDim * 1.18));
  }, [draft, character]);

  // --- PIN Lock Screen ---
  if (!isAuthed) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-2xl bg-[#FFFDF8] border-2 border-[#DFD2BC] shadow-lg p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#B83B2A] text-[#FAF6EE] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#2C2520]">出題管理後台</h1>
              <p className="text-xs text-[#8C7A6B]">國字拼圖 ZiPuzzle Admin</p>
            </div>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-[#4F4337] mb-1.5">
                請輸入管理員 PIN 碼
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="預設 1234（可於 .env 修改）"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border border-[#D4C3A8] focus:outline-none focus:ring-2 focus:ring-[#B83B2A] text-base tracking-widest"
                autoFocus
              />
              {authError && <p className="mt-1.5 text-xs font-medium text-[#D63B2F]">{authError}</p>}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#B83B2A] hover:bg-[#9E2F20] text-white font-bold text-sm transition-colors cursor-pointer"
            >
              解鎖後台
            </button>
          </form>

          <button
            type="button"
            onClick={onBackToGame}
            className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-[#7A695A] hover:text-[#2C2520] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回國字拼圖遊戲
          </button>
        </div>
      </div>
    );
  }

  // --- Main Admin Dashboard ---
  return (
    <div className="min-h-dvh pb-12">
      {/* Admin Top Header */}
      <header className="w-full max-w-6xl mx-auto px-4 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2D6C3]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToGame}
            className="p-2 rounded-xl bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#5C4E41] border border-[#DFD3BE] cursor-pointer"
            title="返回遊戲"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-[#2C2520]">
              出題與題庫管理後台
            </h1>
            <p className="text-xs text-[#8C7A6B]">
              字形來源：本地教育部標準楷體・Gemini API：
              {hasGeminiKey ? (
                <span className="text-[#2E7D5B] font-semibold">已連線 ({geminiModel})</span>
              ) : (
                <span className="text-[#B86A2A] font-semibold">未設定金鑰（可使用手動拆解）</span>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem('zipuzzle_admin_pin');
            setPin('');
            setIsAuthed(false);
          }}
          className="px-3 py-1.5 rounded-lg bg-[#EFE7D8] hover:bg-[#E5DAC6] text-xs font-semibold text-[#5C4E41] border border-[#DFD3BE] cursor-pointer"
        >
          鎖定登出
        </button>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold flex items-center gap-2 bg-[#FFFDF8] border-[#D4C3A8] text-[#2C2520]">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              toast.type === 'ok' ? 'bg-[#2E7D5B]' : 'bg-[#D63B2F]'
            }`}
          />
          <span>{toast.text}</span>
        </div>
      )}

      <main className="w-full max-w-6xl mx-auto px-4 pt-5 space-y-6">
        {/* Section 1: Character Lookup & AI / Manual / Batch Creation */}
        <section className="rounded-2xl bg-[#FFFDF8] border border-[#DFD2BC] p-5 shadow-sm space-y-5">
          {/* Mode Tabs: Single vs Batch */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE0CF] pb-3">
            <div className="flex items-center gap-1.5 bg-[#EFE7D8] p-1 rounded-xl border border-[#DFD3BE]">
              <button
                type="button"
                onClick={() => setCreatorMode('single')}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  creatorMode === 'single'
                    ? 'bg-[#FFFDF8] text-[#2C2520] shadow-sm ring-1 ring-[#D4C3A8]'
                    : 'text-[#6D5D4E] hover:text-[#2C2520]'
                }`}
              >
                單字出題與編輯
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatorMode('batch');
                  handleCloseEditor();
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  creatorMode === 'batch'
                    ? 'bg-[#FFFDF8] text-[#2C2520] shadow-sm ring-1 ring-[#D4C3A8]'
                    : 'text-[#6D5D4E] hover:text-[#2C2520]'
                }`}
              >
                批次匯入多個生字
              </button>
            </div>

            {(draft || editingDbId !== null) && (
              <div className="flex items-center gap-2">
                {editingDbId !== null && (
                  <span className="px-3 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-bold border border-[#F5D08A]">
                    正在編輯既有題目 #{editingDbId}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleCloseEditor}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#4F4337] border border-[#D4C3A8] text-xs font-bold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  結束編輯（新增其他字）
                </button>
              </div>
            )}
          </div>

          {creatorMode === 'batch' ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#6D5D4E] mb-1.5">
                  一次輸入或貼上多個生字（會自動過濾標點與重複字，先建立待編輯題目後再逐一微調）
                </label>
                <textarea
                  rows={3}
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                  placeholder="例如：贏、餐、幫、設、船、沒、股、殺、搬"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EE] border border-[#D4C3A8] text-base font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-[#B83B2A]"
                />
                {parsedBatchChars.length > 0 && (
                  <p className="mt-1.5 text-xs text-[#6D5D4E]">
                    偵測到 <strong className="text-[#2C2520]">{parsedBatchChars.length}</strong> 個不重複生字：
                    <span className="ml-1 tracking-widest font-bold text-[#2C2520]">
                      {parsedBatchChars.join(' ')}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-[#5C4E41]">指派給學生：</span>
                  {knownUsers.map((u) => {
                    const checked = selectedAssignUsers.includes(u);
                    return (
                      <button
                        key={u}
                        type="button"
                        onClick={() =>
                          setSelectedAssignUsers((prev) =>
                            checked ? prev.filter((x) => x !== u) : [...prev, u]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                          checked
                            ? 'bg-[#2E7D5B] text-white border-[#2E7D5B]'
                            : 'bg-white text-[#5C4E41] border-[#D4C3A8]'
                        }`}
                      >
                        {checked ? '✓ ' : ''}
                        {u}
                      </button>
                    );
                  })}
                  <input
                    type="text"
                    list="student-user-list"
                    value={customUserInput}
                    onChange={(e) => setCustomUserInput(e.target.value)}
                    placeholder="輸入學生帳號"
                    className="w-32 px-2 py-1 rounded-lg bg-[#FAF6EE] border border-[#D4C3A8] text-xs"
                  />
                  <input
                    type="text"
                    list="lesson-group-list"
                    value={weekTag}
                    onChange={(e) => setWeekTag(e.target.value)}
                    placeholder="課次／分組（如：第1課）"
                    className="w-36 px-2 py-1 rounded-lg bg-[#FAF6EE] border border-[#D4C3A8] text-xs"
                  />
                </div>

                <button
                  type="button"
                  disabled={busyAction !== null || parsedBatchChars.length === 0}
                  onClick={handleBatchCreate}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2E7D5B] hover:bg-[#246649] disabled:opacity-50 text-white text-sm font-bold shadow-sm cursor-pointer"
                >
                  {busyAction === 'batch' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  批次建立 {parsedBatchChars.length || ''} 個待編輯生字
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-bold text-[#6D5D4E] mb-1">
                  輸入生字（單一繁體國字）
                </label>
                <input
                  type="text"
                  value={charInput}
                  onChange={(e) => setCharInput(e.target.value)}
                  placeholder="例如：贏、餐、幫"
                  maxLength={2}
                  className="w-36 px-3.5 py-2 rounded-xl bg-[#FAF6EE] border border-[#D4C3A8] text-xl font-bold text-center focus:outline-none focus:ring-2 focus:ring-[#B83B2A]"
                />
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleAiGenerate}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B83B2A] hover:bg-[#9E2F20] disabled:opacity-50 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                {busyAction === 'ai' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                AI 一鍵出題預覽
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleLoadManual}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#EFE7D8] hover:bg-[#E5DAC6] disabled:opacity-50 text-[#4F4337] border border-[#D4C3A8] text-sm font-bold transition-colors cursor-pointer"
              >
                {busyAction === 'manual' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wand2 className="w-4 h-4" />
                )}
                載入筆畫手動拆解
              </button>
            </div>
          )}

          {/* Visual Stroke Grouping & Distractor Editor */}
          {draft && character && (
            <div className="pt-4 border-t border-[#EAE0CF] grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Interactive MOE SVG Stroke Selector */}
              <div className="lg:col-span-5 flex flex-col items-center gap-3">
                <div className="w-full flex items-center justify-between">
                  <span className="text-sm font-bold text-[#4F4337]">
                    點選筆畫分配到選取中的部件（共 {character.strokeCount} 畫）
                  </span>
                  <label className="flex items-center gap-1.5 text-xs text-[#6D5D4E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showStrokeNums}
                      onChange={(e) => setShowStrokeNums(e.target.checked)}
                    />
                    顯示筆畫編號
                  </label>
                </div>

                <div className="w-[290px] h-[290px] sm:w-[340px] sm:h-[340px] rounded-2xl bg-[#FAF6EE] border-2 border-[#D4C3A8] relative overflow-hidden">
                  <svg viewBox={`0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}`} className="w-full h-full">
                    {/* Subtle cross grid */}
                    <line x1={1024} y1={0} x2={1024} y2={2048} stroke="#E5D8C5" strokeWidth="6" strokeDasharray="24 20" />
                    <line x1={0} y1={1024} x2={2048} y2={1024} stroke="#E5D8C5" strokeWidth="6" strokeDasharray="24 20" />

                    {character.strokes.map((s) => {
                      const pIdx = strokeToPartIndex.get(s.index) ?? -1;
                      const color = pIdx >= 0 ? PART_COLORS[pIdx % PART_COLORS.length] : '#9CA3AF';
                      return (
                        <g
                          key={s.index}
                          onClick={() => handleStrokeClick(s.index)}
                          className="cursor-pointer hover:opacity-75 transition-opacity"
                        >
                          <path d={s.d} fill={color} />
                          {showStrokeNums && (
                            <g className="pointer-events-none">
                              <circle
                                cx={s.bbox.cx}
                                cy={s.bbox.cy}
                                r="56"
                                fill="#FFFDF8"
                                fillOpacity="0.9"
                                stroke={color}
                                strokeWidth="8"
                              />
                              <text
                                x={s.bbox.cx}
                                y={s.bbox.cy + 24}
                                textAnchor="middle"
                                fontSize="68"
                                fontWeight="800"
                                fill={color}
                              >
                                {s.index}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Metadata inputs */}
                <div className="w-full grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#6D5D4E] mb-1">注音</label>
                    <input
                      type="text"
                      value={draft.zhuyin}
                      onChange={(e) => setDraft({ ...draft, zhuyin: e.target.value })}
                      placeholder="例如：ㄧㄥˊ"
                      className="w-full px-3 py-1.5 rounded-lg bg-[#FAF6EE] border border-[#D4C3A8] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#6D5D4E] mb-1">語詞提示</label>
                    <input
                      type="text"
                      value={draft.sampleWord}
                      onChange={(e) => setDraft({ ...draft, sampleWord: e.target.value })}
                      placeholder="例如：贏得"
                      className="w-full px-3 py-1.5 rounded-lg bg-[#FAF6EE] border border-[#D4C3A8] text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Right: Parts + Distractors + Save */}
              <div className="lg:col-span-7 space-y-5">
                {/* Parts Grouping */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#2C2520]">
                      1. 部件分組（點左側筆畫可加入／再點一次移除）
                    </h3>
                    <button
                      type="button"
                      onClick={handleAddPart}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EFE7D8] hover:bg-[#E5DAC6] text-xs font-bold text-[#4F4337] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      新增部件
                    </button>
                  </div>

                  {(() => {
                    const unassigned = character.strokes
                      .map((s) => s.index)
                      .filter((idx) => !strokeToPartIndex.has(idx));
                    if (unassigned.length === 0) return null;
                    return (
                      <div className="px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#F5D08A] text-xs text-[#92400E] flex flex-wrap items-center gap-1.5">
                        <span className="font-bold">未分配筆畫（灰色）：</span>
                        {unassigned.map((idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleStrokeClick(idx)}
                            className="px-1.5 py-0.5 rounded bg-white border border-[#E5C07B] font-bold hover:bg-[#FAF6EE] cursor-pointer"
                            title="點擊加入目前選取的部件"
                          >
                            +{idx}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                  <div className="space-y-2">
                    {draft.parts.map((part, idx) => {
                      const color = PART_COLORS[idx % PART_COLORS.length];
                      const isActive = activePartId === part.id;
                      return (
                        <div
                          key={part.id}
                          onClick={() => setActivePartId(part.id)}
                          className={`p-2.5 rounded-xl border-2 flex flex-col gap-2 cursor-pointer transition-all ${
                            isActive
                              ? 'bg-[#FAF6EE] border-[#B83B2A] shadow-sm'
                              : 'bg-white border-[#E5D8C5] hover:border-[#C9B79C]'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <input
                              type="text"
                              value={part.label}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  parts: draft.parts.map((p) =>
                                    p.id === part.id ? { ...p, label: e.target.value } : p
                                  ),
                                })
                              }
                              className="w-32 px-2 py-1 rounded-md bg-white border border-[#DFD2BC] text-xs font-bold"
                            />
                            <span className="text-xs text-[#7A695A] flex-1">
                              共 {part.strokes.length} 畫
                            </span>
                            {draft.parts.length > 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemovePart(part.id);
                                }}
                                className="p-1 text-[#9C8873] hover:text-[#D63B2F] cursor-pointer"
                                title="刪除此部件"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            {part.strokes.length === 0 ? (
                              <span className="text-[11px] text-[#9C8873]">
                                尚未分配筆畫，請點選左側筆畫加入
                              </span>
                            ) : (
                              part.strokes.map((sIdx) => (
                                <button
                                  key={sIdx}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveStrokeFromPart(part.id, sIdx);
                                  }}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white border border-[#DFD2BC] hover:border-[#D63B2F] hover:text-[#D63B2F] text-[11px] font-bold text-[#5C4E41] cursor-pointer"
                                  title="點擊從此部件移除此筆畫"
                                >
                                  #{sIdx}
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Distractor Builder */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#2C2520]">2. 高混淆假部件設定與即時預覽</h3>
                    <button
                      type="button"
                      onClick={handleAddDistractor}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EFE7D8] hover:bg-[#E5DAC6] text-xs font-bold text-[#4F4337] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      新增假部件
                    </button>
                  </div>

                  {draft.distractors.length === 0 && (
                    <p className="text-xs text-[#8C7A6B] bg-[#FAF6EE] p-3 rounded-xl border border-dashed border-[#D4C3A8]">
                      尚未設定假部件，點擊上方「新增假部件」可測試少一筆、多一筆或縮短未出頭！
                    </p>
                  )}

                  <div className="space-y-3">
                    {draft.distractors.map((dist) => {
                      const basePart = draft.parts.find((p) => p.id === dist.basePart) || draft.parts[0];
                      return (
                        <div
                          key={dist.id}
                          className="p-3 rounded-xl bg-[#FAF6EE] border border-[#DFD2BC] space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={dist.basePart}
                              onChange={(e) => {
                                const newBase = draft.parts.find((p) => p.id === e.target.value);
                                updateDistractor(dist.id, {
                                  basePart: e.target.value,
                                  targetStrokes: newBase?.strokes.slice(-1) ?? [],
                                });
                              }}
                              className="px-2 py-1 rounded-lg bg-white border border-[#D4C3A8] text-xs font-semibold"
                            >
                              {draft.parts.map((p) => (
                                <option key={p.id} value={p.id}>
                                  基於：{p.label}
                                </option>
                              ))}
                            </select>

                            <select
                              value={dist.type}
                              onChange={(e) => {
                                const nextType = e.target.value as DistractorType;
                                updateDistractor(dist.id, {
                                  type: nextType,
                                  transform:
                                    nextType === 'transform_stroke'
                                      ? { scaleY: 0.72, translateY: 0, origin: 'bottom' }
                                      : nextType === 'duplicate_stroke'
                                        ? { translateY: -90, scaleY: 0.9, origin: 'center' }
                                        : undefined,
                                });
                              }}
                              className="px-2 py-1 rounded-lg bg-white border border-[#D4C3A8] text-xs font-semibold"
                            >
                              <option value="remove_stroke">少筆畫 (remove)</option>
                              <option value="transform_stroke">縮短／位移 (transform)</option>
                              <option value="duplicate_stroke">多筆畫 (duplicate)</option>
                              <option value="replace_part">替換形近部件 (replace)</option>
                            </select>

                            <button
                              type="button"
                              onClick={() => removeDistractor(dist.id)}
                              className="ml-auto p-1 text-[#9C8873] hover:text-[#D63B2F] cursor-pointer"
                              title="移除此假部件"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Target stroke selector chips */}
                          {basePart && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-[#7A695A]">
                                {dist.type === 'replace_part'
                                  ? '要隱藏／替換的原筆畫（不選＝全部保留僅疊加）：'
                                  : '目標筆畫：'}
                              </span>
                              {dist.type === 'replace_part' && dist.targetStrokes.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => updateDistractor(dist.id, { targetStrokes: [] })}
                                  className="px-1.5 py-0.5 rounded bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#4F4337] text-[10px] font-bold cursor-pointer"
                                >
                                  全部保留
                                </button>
                              )}
                              {basePart.strokes.map((sIdx) => {
                                const active = dist.targetStrokes.includes(sIdx);
                                return (
                                  <button
                                    key={sIdx}
                                    type="button"
                                    onClick={() => {
                                      const next = active
                                        ? dist.targetStrokes.filter((x) => x !== sIdx)
                                        : [...dist.targetStrokes, sIdx];
                                      updateDistractor(dist.id, {
                                        targetStrokes:
                                          dist.type === 'replace_part'
                                            ? next
                                            : next.length > 0
                                              ? next
                                              : [sIdx],
                                      });
                                    }}
                                    className={`px-2 py-0.5 rounded-md text-xs font-bold cursor-pointer ${
                                      active
                                        ? 'bg-[#D63B2F] text-white'
                                        : 'bg-white text-[#5C4E41] border border-[#DFD2BC]'
                                    }`}
                                  >
                                    #{sIdx}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Transform sliders if transform_stroke or duplicate_stroke */}
                          {(dist.type === 'transform_stroke' || dist.type === 'duplicate_stroke') && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                              <label className="flex flex-col gap-0.5">
                                <span className="text-[#7A695A]">垂直縮放 ({dist.transform?.scaleY ?? 1})</span>
                                <input
                                  type="range"
                                  min="0.4"
                                  max="1.2"
                                  step="0.02"
                                  value={dist.transform?.scaleY ?? 1}
                                  onChange={(e) =>
                                    updateDistractor(dist.id, {
                                      transform: { ...dist.transform, scaleY: Number(e.target.value) },
                                    })
                                  }
                                />
                              </label>
                              <label className="flex flex-col gap-0.5">
                                <span className="text-[#7A695A]">水平縮放 ({dist.transform?.scaleX ?? 1})</span>
                                <input
                                  type="range"
                                  min="0.4"
                                  max="1.2"
                                  step="0.02"
                                  value={dist.transform?.scaleX ?? 1}
                                  onChange={(e) =>
                                    updateDistractor(dist.id, {
                                      transform: { ...dist.transform, scaleX: Number(e.target.value) },
                                    })
                                  }
                                />
                              </label>
                              <label className="flex flex-col gap-0.5">
                                <span className="text-[#7A695A]">縮放錨點</span>
                                <select
                                  value={dist.transform?.origin ?? 'center'}
                                  onChange={(e) =>
                                    updateDistractor(dist.id, {
                                      transform: {
                                        ...dist.transform,
                                        origin: e.target.value as 'center' | 'top' | 'bottom' | 'left' | 'right',
                                      },
                                    })
                                  }
                                  className="px-1.5 py-0.5 rounded bg-white border border-[#D4C3A8]"
                                >
                                  <option value="bottom">下端固定</option>
                                  <option value="top">上端固定</option>
                                  <option value="left">左端固定</option>
                                  <option value="right">右端固定</option>
                                  <option value="center">中心固定</option>
                                </select>
                              </label>
                              <label className="flex flex-col gap-0.5">
                                <span className="text-[#7A695A]">垂直位移 ({dist.transform?.translateY ?? 0})</span>
                                <input
                                  type="range"
                                  min="-200"
                                  max="200"
                                  step="8"
                                  value={dist.transform?.translateY ?? 0}
                                  onChange={(e) =>
                                    updateDistractor(dist.id, {
                                      transform: { ...dist.transform, translateY: Number(e.target.value) },
                                    })
                                  }
                                />
                              </label>
                              <label className="flex flex-col gap-0.5">
                                <span className="text-[#7A695A]">水平位移 ({dist.transform?.translateX ?? 0})</span>
                                <input
                                  type="range"
                                  min="-200"
                                  max="200"
                                  step="8"
                                  value={dist.transform?.translateX ?? 0}
                                  onChange={(e) =>
                                    updateDistractor(dist.id, {
                                      transform: { ...dist.transform, translateX: Number(e.target.value) },
                                    })
                                  }
                                />
                              </label>
                            </div>
                          )}

                          {/* Replace Part Builder: borrow MOE strokes from another character (e.g. 兒 -> ㄦ) */}
                          {dist.type === 'replace_part' && (
                            <div className="p-2.5 rounded-lg bg-white border border-[#E5D8C5] space-y-2.5">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-bold text-[#4F4337]">從教育部字庫借用形近筆畫：</span>
                                <input
                                  type="text"
                                  maxLength={2}
                                  value={refCharInputs[dist.id] ?? dist.replacePart?.sourceChar ?? ''}
                                  onChange={(e) =>
                                    setRefCharInputs((prev) => ({ ...prev, [dist.id]: e.target.value }))
                                  }
                                  placeholder="如：兒、船"
                                  className="w-20 px-2 py-1 rounded bg-[#FAF6EE] border border-[#D4C3A8] font-bold text-center"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleLoadRefChar(
                                      dist.id,
                                      refCharInputs[dist.id] ?? dist.replacePart?.sourceChar ?? ''
                                    )
                                  }
                                  className="px-2.5 py-1 rounded bg-[#B83B2A] hover:bg-[#9E2F20] text-white font-bold cursor-pointer"
                                >
                                  載入字形
                                </button>
                                <span className="text-[11px] text-[#8C7A6B]">常用：</span>
                                {['兒', '几', '船', '示', '目'].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => handleLoadRefChar(dist.id, preset)}
                                    className="px-1.5 py-0.5 rounded bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#4F4337] font-bold cursor-pointer"
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>

                              {dist.replacePart && refCharCache[dist.replacePart.sourceChar] && (() => {
                                const refChar = refCharCache[dist.replacePart.sourceChar];
                                const rp = dist.replacePart;
                                return (
                                  <div className="flex flex-wrap items-start gap-3">
                                    {/* Mini clickable SVG to pick strokes from reference char */}
                                    <div className="w-28 h-28 rounded-lg bg-[#FAF6EE] border border-[#D4C3A8] shrink-0 overflow-hidden">
                                      <svg viewBox={`0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}`} className="w-full h-full">
                                        {refChar.strokes.map((s) => {
                                          const picked = rp.sourceStrokes.includes(s.index);
                                          return (
                                            <path
                                              key={s.index}
                                              d={s.d}
                                              fill={picked ? '#D63B2F' : '#CBD5E1'}
                                              onClick={() => toggleRefStroke(dist, s.index)}
                                              className="cursor-pointer hover:opacity-80"
                                            />
                                          );
                                        })}
                                      </svg>
                                    </div>

                                    <div className="flex-1 min-w-[200px] space-y-2 text-xs">
                                      <div className="flex flex-wrap items-center gap-1">
                                        <span className="text-[11px] text-[#7A695A] font-semibold">
                                          點擊「{rp.sourceChar}」要借用的筆畫（紅＝已選）：
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateDistractor(dist.id, {
                                              replacePart: {
                                                ...rp,
                                                sourceStrokes: refChar.strokes.map((s) => s.index),
                                                resolvedStrokes: refChar.strokes,
                                              },
                                            })
                                          }
                                          className="px-1.5 py-0.5 rounded bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#4F4337] text-[10px] font-bold cursor-pointer"
                                        >
                                          全選
                                        </button>
                                        {refChar.strokes.map((s) => {
                                          const picked = rp.sourceStrokes.includes(s.index);
                                          return (
                                            <button
                                              key={s.index}
                                              type="button"
                                              onClick={() => toggleRefStroke(dist, s.index)}
                                              className={`px-1.5 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                                                picked
                                                  ? 'bg-[#D63B2F] text-white'
                                                  : 'bg-[#FAF6EE] text-[#6D5D4E] border border-[#DFD2BC]'
                                              }`}
                                            >
                                              #{s.index}
                                            </button>
                                          );
                                        })}
                                      </div>

                                      <div className="grid grid-cols-2 gap-2">
                                        <label className="flex flex-col">
                                          <span className="text-[11px] text-[#7A695A]">水平微調縮放 ({rp.scaleX ?? 1})</span>
                                          <input
                                            type="range"
                                            min="0.3"
                                            max="1.4"
                                            step="0.02"
                                            value={rp.scaleX ?? 1}
                                            onChange={(e) =>
                                              updateDistractor(dist.id, {
                                                replacePart: { ...rp, scaleX: Number(e.target.value) },
                                              })
                                            }
                                          />
                                        </label>
                                        <label className="flex flex-col">
                                          <span className="text-[11px] text-[#7A695A]">垂直微調縮放 ({rp.scaleY ?? 1})</span>
                                          <input
                                            type="range"
                                            min="0.3"
                                            max="1.4"
                                            step="0.02"
                                            value={rp.scaleY ?? 1}
                                            onChange={(e) =>
                                              updateDistractor(dist.id, {
                                                replacePart: { ...rp, scaleY: Number(e.target.value) },
                                              })
                                            }
                                          />
                                        </label>
                                        <label className="flex flex-col">
                                          <span className="text-[11px] text-[#7A695A]">水平位移 ({rp.translateX ?? 0})</span>
                                          <input
                                            type="range"
                                            min="-600"
                                            max="600"
                                            step="10"
                                            value={rp.translateX ?? 0}
                                            onChange={(e) =>
                                              updateDistractor(dist.id, {
                                                replacePart: { ...rp, translateX: Number(e.target.value) },
                                              })
                                            }
                                          />
                                        </label>
                                        <label className="flex flex-col">
                                          <span className="text-[11px] text-[#7A695A]">垂直位移 ({rp.translateY ?? 0})</span>
                                          <input
                                            type="range"
                                            min="-600"
                                            max="600"
                                            step="10"
                                            value={rp.translateY ?? 0}
                                            onChange={(e) =>
                                              updateDistractor(dist.id, {
                                                replacePart: { ...rp, translateY: Number(e.target.value) },
                                              })
                                            }
                                          />
                                        </label>
                                      </div>

                                      {/* Clone / duplicate borrowed strokes & arrange position */}
                                      <div className="pt-2 border-t border-[#EFE7D8] space-y-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#4F4337] cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={Boolean(rp.clone?.enabled)}
                                              onChange={(e) => {
                                                const checked = e.target.checked;
                                                updateDistractor(dist.id, {
                                                  replacePart: {
                                                    ...rp,
                                                    scaleX: checked && (rp.scaleX ?? 1) > 0.7 ? 0.52 : rp.scaleX ?? 1,
                                                    translateX: checked && (rp.translateX ?? 0) === 0 ? -240 : checked ? rp.translateX : 0,
                                                    clone: checked
                                                      ? { enabled: true, offsetX: 480, offsetY: 0, scaleX: 1, scaleY: 1 }
                                                      : undefined,
                                                  },
                                                });
                                              }}
                                            />
                                            複製第二份並自訂排列位置
                                          </label>

                                          {rp.clone?.enabled && (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateDistractor(dist.id, {
                                                    replacePart: {
                                                      ...rp,
                                                      scaleX: 0.52,
                                                      scaleY: 1,
                                                      translateX: -240,
                                                      translateY: 0,
                                                      clone: { enabled: true, offsetX: 480, offsetY: 0, scaleX: 1, scaleY: 1 },
                                                    },
                                                  })
                                                }
                                                className="px-1.5 py-0.5 rounded bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[10px] font-bold text-[#4F4337] cursor-pointer"
                                              >
                                                左右並排
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateDistractor(dist.id, {
                                                    replacePart: {
                                                      ...rp,
                                                      scaleX: 1,
                                                      scaleY: 0.52,
                                                      translateX: 0,
                                                      translateY: -220,
                                                      clone: { enabled: true, offsetX: 0, offsetY: 440, scaleX: 1, scaleY: 1 },
                                                    },
                                                  })
                                                }
                                                className="px-1.5 py-0.5 rounded bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[10px] font-bold text-[#4F4337] cursor-pointer"
                                              >
                                                上下疊放
                                              </button>
                                            </>
                                          )}
                                        </div>

                                        {rp.clone?.enabled && (
                                          <div className="grid grid-cols-2 gap-2">
                                            <label className="flex flex-col">
                                              <span className="text-[11px] text-[#7A695A]">
                                                第二份水平間距 ({rp.clone.offsetX})
                                              </span>
                                              <input
                                                type="range"
                                                min="-800"
                                                max="800"
                                                step="10"
                                                value={rp.clone.offsetX}
                                                onChange={(e) =>
                                                  updateDistractor(dist.id, {
                                                    replacePart: {
                                                      ...rp,
                                                      clone: { ...rp.clone!, offsetX: Number(e.target.value) },
                                                    },
                                                  })
                                                }
                                              />
                                            </label>
                                            <label className="flex flex-col">
                                              <span className="text-[11px] text-[#7A695A]">
                                                第二份垂直間距 ({rp.clone.offsetY})
                                              </span>
                                              <input
                                                type="range"
                                                min="-800"
                                                max="800"
                                                step="10"
                                                value={rp.clone.offsetY}
                                                onChange={(e) =>
                                                  updateDistractor(dist.id, {
                                                    replacePart: {
                                                      ...rp,
                                                      clone: { ...rp.clone!, offsetY: Number(e.target.value) },
                                                    },
                                                  })
                                                }
                                              />
                                            </label>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                          )}

                          {/* Side-by-side Live Preview + Hint input */}
                          <div className="flex items-center gap-3 pt-1">
                            {basePart && basePart.strokes.length > 0 && (
                              <div className="flex items-center gap-2 shrink-0">
                                <div className="w-16 h-16 rounded-lg bg-white border border-[#DFD2BC] p-1 relative">
                                  <span className="absolute top-0.5 left-1 text-[9px] font-bold text-[#2E7D5B]">正</span>
                                  <PartSvg
                                    character={character}
                                    strokeIndices={basePart.strokes}
                                    viewportSpan={editorViewportSpan}
                                  />
                                </div>
                                <div className="w-16 h-16 rounded-lg bg-white border border-[#E69A92] p-1 relative">
                                  <span className="absolute top-0.5 left-1 text-[9px] font-bold text-[#D63B2F]">假</span>
                                  <PartSvg
                                    character={character}
                                    strokeIndices={basePart.strokes}
                                    distractor={dist}
                                    viewportSpan={editorViewportSpan}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="flex-1">
                              <label className="block text-[11px] font-semibold text-[#7A695A] mb-0.5">
                                答錯提示語（hint）
                              </label>
                              <input
                                type="text"
                                value={dist.hint}
                                onChange={(e) => updateDistractor(dist.id, { hint: e.target.value })}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#D4C3A8] text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Save & Assign */}
                <div className="pt-3 border-t border-[#EAE0CF] flex flex-wrap items-end justify-between gap-3">
                  {editingDbId === null && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#5C4E41]">儲存並指派給：</span>
                      {knownUsers.map((u) => {
                        const checked = selectedAssignUsers.includes(u);
                        return (
                          <button
                            key={u}
                            type="button"
                            onClick={() =>
                              setSelectedAssignUsers((prev) =>
                                checked ? prev.filter((x) => x !== u) : [...prev, u]
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                              checked
                                ? 'bg-[#2E7D5B] text-white border-[#2E7D5B]'
                                : 'bg-white text-[#5C4E41] border-[#D4C3A8]'
                            }`}
                          >
                            {checked ? '✓ ' : ''}
                            {u}
                          </button>
                        );
                      })}
                      <input
                        type="text"
                        list="student-user-list"
                        value={customUserInput}
                        onChange={(e) => setCustomUserInput(e.target.value)}
                        placeholder="輸入學生帳號"
                        className="w-32 px-2 py-1 rounded-lg bg-[#FAF6EE] border border-[#D4C3A8] text-xs"
                      />
                      <input
                        type="text"
                        list="lesson-group-list"
                        value={weekTag}
                        onChange={(e) => setWeekTag(e.target.value)}
                        placeholder="課次／分組（如：第1課）"
                        className="w-36 px-2 py-1 rounded-lg bg-[#FAF6EE] border border-[#D4C3A8] text-xs"
                      />
                    </div>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCloseEditor}
                      className="px-4 py-2.5 rounded-xl bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#4F4337] border border-[#D4C3A8] text-sm font-bold cursor-pointer"
                    >
                      結束編輯
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleSavePuzzle}
                      className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2E7D5B] hover:bg-[#246649] text-white text-sm font-bold shadow-sm cursor-pointer"
                    >
                      {busyAction === 'save' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      {editingDbId !== null ? '更新題目' : '儲存題目至題庫'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Section 2: Saved Puzzle Library & Assignments */}
        {(() => {
          const allGroupTags = Array.from(
            new Set(
              puzzles.flatMap((rec) =>
                rec.assignments.map((a) => a.week_tag.trim()).filter(Boolean)
              )
            )
          );
          const filteredPuzzles =
            libraryGroupFilter === '__all__'
              ? puzzles
              : libraryGroupFilter === '__ungrouped__'
                ? puzzles.filter((rec) => rec.assignments.every((a) => !a.week_tag.trim()))
                : puzzles.filter((rec) =>
                    rec.assignments.some((a) => a.week_tag.trim() === libraryGroupFilter)
                  );

          return (
            <section className="rounded-2xl bg-[#FFFDF8] border border-[#DFD2BC] p-5 shadow-sm space-y-4">
              <datalist id="lesson-group-list">
                {allGroupTags.map((tag) => (
                  <option key={tag} value={tag} />
                ))}
              </datalist>
              <datalist id="student-user-list">
                {knownUsers.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-[#2C2520]">
                  題庫與學生指派列表（顯示 {filteredPuzzles.length} / 共 {puzzles.length} 題）
                </h2>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#7A695A] font-semibold">快速指派對象：</span>
                  <input
                    type="text"
                    list="student-user-list"
                    value={assignDraftUser}
                    onChange={(e) => setAssignDraftUser(e.target.value)}
                    placeholder="學生帳號"
                    className="w-28 px-2 py-1 rounded-lg bg-[#FAF6EE] border border-[#D4C3A8] font-semibold"
                  />
                  <input
                    type="text"
                    list="lesson-group-list"
                    value={assignDraftWeek}
                    onChange={(e) => setAssignDraftWeek(e.target.value)}
                    className="w-32 px-2 py-1 rounded-lg bg-[#FAF6EE] border border-[#D4C3A8]"
                    placeholder="課次／分組"
                  />
                </div>
              </div>

              {/* Group filter pills */}
              {allGroupTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-[#7A695A] mr-1">依課次篩選：</span>
                  <button
                    type="button"
                    onClick={() => setLibraryGroupFilter('__all__')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                      libraryGroupFilter === '__all__'
                        ? 'bg-[#B83B2A] text-white border-[#B83B2A]'
                        : 'bg-[#FAF6EE] text-[#5C4E41] border-[#DFD2BC] hover:border-[#BFA888]'
                    }`}
                  >
                    全部 ({puzzles.length})
                  </button>
                  {allGroupTags.map((tag) => {
                    const cnt = puzzles.filter((r) =>
                      r.assignments.some((a) => a.week_tag.trim() === tag)
                    ).length;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setLibraryGroupFilter(tag)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                          libraryGroupFilter === tag
                            ? 'bg-[#B83B2A] text-white border-[#B83B2A]'
                            : 'bg-[#FAF6EE] text-[#5C4E41] border-[#DFD2BC] hover:border-[#BFA888]'
                        }`}
                      >
                        {tag} ({cnt})
                      </button>
                    );
                  })}
                </div>
              )}

              {loadingList ? (
                <div className="py-8 flex justify-center text-[#8C7A6B]">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredPuzzles.map((rec) => {
                const acc =
                  rec.stats.total_attempts > 0
                    ? Math.round((rec.stats.correct_attempts / rec.stats.total_attempts) * 100)
                    : null;

                return (
                  <div
                    key={rec.id}
                    className="rounded-xl bg-[#FAF6EE] border border-[#DFD2BC] p-3.5 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-white border border-[#D4C3A8] flex items-center justify-center text-2xl font-black text-[#2C2520]">
                          {rec.char}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#2C2520]">
                              {rec.puzzle.zhuyin || '—'}
                            </span>
                            <span className="text-xs text-[#7A695A]">
                              {rec.puzzle.sampleWord}
                            </span>
                            {rec.puzzle.distractors.length === 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] border border-[#F5D08A] text-[10px] font-bold">
                                待編輯
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#8C7A6B] mt-0.5">
                            {rec.puzzle.parts.length} 部件・{rec.puzzle.distractors.length} 假部件
                            {acc !== null && `・答對率 ${acc}% (${rec.stats.total_attempts}次)`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditExisting(rec)}
                          className="p-1.5 rounded-lg bg-white hover:bg-[#EFE7D8] text-[#5C4E41] border border-[#DFD2BC] cursor-pointer"
                          title="編輯題目"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePuzzle(rec)}
                          className="p-1.5 rounded-lg bg-white hover:bg-[#FDF0EE] text-[#9C8873] hover:text-[#D63B2F] border border-[#DFD2BC] cursor-pointer"
                          title="刪除題目"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Assigned users */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E5D8C5]">
                      {rec.assignments.map((a) => (
                        <span
                          key={a.id}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold ${
                            a.is_mastered
                              ? 'bg-[#EAF4EE] text-[#1E593F] border border-[#A5D6BC]'
                              : 'bg-white text-[#5C4E41] border border-[#D4C3A8]'
                          }`}
                        >
                          {a.is_mastered ? <Check className="w-3 h-3" /> : null}
                          {a.user_id}
                          {a.week_tag ? ` (${a.week_tag})` : ''}
                          <button
                            type="button"
                            onClick={async () => {
                              await unassignPuzzleFromUser(pin, a.user_id, rec.id);
                              loadLibrary(pin);
                            }}
                            className="ml-0.5 hover:text-[#D63B2F] cursor-pointer"
                            title="取消指派"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}

                      <button
                        type="button"
                        onClick={async () => {
                          const targetUser = assignDraftUser.trim().toLowerCase();
                          if (!targetUser) return;
                          await assignPuzzleToUser(pin, targetUser, rec.id, assignDraftWeek);
                          showToast('ok', `已將「${rec.char}」指派給 ${targetUser}`);
                          loadLibrary(pin);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFE7D8] hover:bg-[#E5DAC6] text-[#5C4E41] text-xs font-bold cursor-pointer"
                      >
                        <UserPlus className="w-3 h-3" />
                        指派給 {assignDraftUser || '...'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
              )}
            </section>
          );
        })()}
      </main>
    </div>
  );
}
