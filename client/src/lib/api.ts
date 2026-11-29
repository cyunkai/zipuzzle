import type { ParsedCharacter, PuzzleConfig, PuzzleDistractor, PuzzlePart, LayoutType } from '../types/puzzle';

export interface GamePuzzleItem extends PuzzleConfig {
  dbId?: number;
  weekTag?: string;
  isMastered?: boolean;
  wrongCount?: number;
  character: ParsedCharacter;
}

export interface AdminPuzzleRecord {
  id: number;
  char: string;
  puzzle: {
    char: string;
    zhuyin: string;
    sampleWord: string;
    layout: LayoutType;
    parts: PuzzlePart[];
    distractors: PuzzleDistractor[];
  };
  created_at: string;
  assignments: Array<{
    id: number;
    user_id: string;
    puzzle_id: number;
    week_tag: string;
    is_mastered: number;
  }>;
  stats: {
    total_attempts: number;
    correct_attempts: number;
  };
}

export interface UserSummary {
  user_id: string;
  total_puzzles: number;
  mastered_puzzles: number;
}

/**
 * Derive API base prefix so the app works both at `/` and under reverse-proxy subpaths like `/zipuzzle/`.
 */
export function getBasePath(): string {
  const injected = (window as unknown as { __ZIPUZZLE_BASE_PATH__?: string })
    .__ZIPUZZLE_BASE_PATH__;
  if (typeof injected === 'string') {
    return injected;
  }
  const path = window.location.pathname;
  if (path.endsWith('/admin') || path.endsWith('/admin/')) {
    return path.replace(/\/admin\/?$/, '');
  }
  return path.replace(/\/+$/, '');
}

function apiUrl(endpoint: string): string {
  const base = getBasePath();
  return `${base}/api${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `請求失敗 (${res.status})`);
  }
  return data as T;
}

export async function fetchUsers(): Promise<UserSummary[]> {
  const data = await handleJson<{ users: UserSummary[] }>(await fetch(apiUrl('/users')));
  return data.users;
}

export async function fetchGamePuzzles(user?: string | null): Promise<{
  user: string | null;
  items: GamePuzzleItem[];
}> {
  const qs = user ? `?user=${encodeURIComponent(user)}` : '';
  return handleJson(await fetch(apiUrl(`/puzzles${qs}`)));
}

export async function recordProgress(payload: {
  user_id: string;
  puzzle_id: number;
  is_correct: boolean;
  wrong_distractor_id?: string | null;
}): Promise<void> {
  await handleJson(
    await fetch(apiUrl('/progress'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  );
}

// --- Admin APIs ---

export async function verifyAdminPin(pin: string): Promise<{
  ok: boolean;
  hasGeminiKey: boolean;
  geminiModel: string;
}> {
  return handleJson(
    await fetch(apiUrl('/admin/verify'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    })
  );
}

export async function fetchAdminStrokes(pin: string, char: string): Promise<ParsedCharacter> {
  return handleJson(
    await fetch(apiUrl(`/admin/strokes/${encodeURIComponent(char)}`), {
      headers: { 'x-admin-pin': pin },
    })
  );
}

export async function generatePuzzleAi(
  pin: string,
  char: string
): Promise<{
  puzzle: AdminPuzzleRecord['puzzle'];
  character: ParsedCharacter;
}> {
  return handleJson(
    await fetch(apiUrl('/admin/generate'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ char }),
    })
  );
}

export async function fetchAdminPuzzles(pin: string): Promise<AdminPuzzleRecord[]> {
  const data = await handleJson<{ items: AdminPuzzleRecord[] }>(
    await fetch(apiUrl('/admin/puzzles'), {
      headers: { 'x-admin-pin': pin },
    })
  );
  return data.items;
}

export async function createAdminPuzzle(
  pin: string,
  puzzle: AdminPuzzleRecord['puzzle'],
  assignUsers: string[],
  weekTag: string
): Promise<{ id: number }> {
  return handleJson(
    await fetch(apiUrl('/admin/puzzles'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ puzzle, assignUsers, weekTag }),
    })
  );
}

export async function batchCreateAdminPuzzles(
  pin: string,
  chars: string[],
  assignUsers: string[],
  weekTag: string
): Promise<{
  ok: boolean;
  created: Array<{ id: number; char: string }>;
  notFound: string[];
}> {
  return handleJson(
    await fetch(apiUrl('/admin/puzzles/batch'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ chars, assignUsers, weekTag }),
    })
  );
}

export async function updateAdminPuzzle(
  pin: string,
  id: number,
  puzzle: AdminPuzzleRecord['puzzle']
): Promise<void> {
  await handleJson(
    await fetch(apiUrl(`/admin/puzzles/${id}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ puzzle }),
    })
  );
}

export async function deleteAdminPuzzle(pin: string, id: number): Promise<void> {
  await handleJson(
    await fetch(apiUrl(`/admin/puzzles/${id}`), {
      method: 'DELETE',
      headers: { 'x-admin-pin': pin },
    })
  );
}

export async function assignPuzzleToUser(
  pin: string,
  userId: string,
  puzzleId: number,
  weekTag: string
): Promise<void> {
  await handleJson(
    await fetch(apiUrl('/admin/assignments'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ user_id: userId, puzzle_id: puzzleId, week_tag: weekTag }),
    })
  );
}

export async function unassignPuzzleFromUser(
  pin: string,
  userId: string,
  puzzleId: number
): Promise<void> {
  await handleJson(
    await fetch(apiUrl('/admin/assignments'), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': pin },
      body: JSON.stringify({ user_id: userId, puzzle_id: puzzleId }),
    })
  );
}
