import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { db } from '../db/database.js';
import { loadMoeCharacter } from '../lib/moeStrokes.js';
import { generatePuzzleWithGemini } from '../lib/geminiGenerator.js';
import type { PuzzleJson, PuzzleRow } from '../types.js';

export const adminRouter = Router();

function getAdminPin(): string {
  return process.env.ADMIN_PIN?.trim() || '1234';
}

function requireAdminPin(req: Request, res: Response, next: NextFunction) {
  const pin = req.header('x-admin-pin') || '';
  if (pin !== getAdminPin()) {
    res.status(401).json({ error: 'PIN 碼錯誤，請重新驗證。' });
    return;
  }
  next();
}

// Verify PIN without needing other data
adminRouter.post('/verify', (req, res) => {
  const pin = String(req.body?.pin ?? '').trim();
  if (pin !== getAdminPin()) {
    res.status(401).json({ ok: false, error: 'PIN 碼錯誤' });
    return;
  }
  res.json({
    ok: true,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  });
});

// Protect all other /api/admin/* endpoints
adminRouter.use(requireAdminPin);

// Lookup MOE stroke data for any character
adminRouter.get('/strokes/:char', (req, res) => {
  const char = req.params.char;
  const parsed = loadMoeCharacter(char);
  if (!parsed) {
    res.status(404).json({ error: `本地教育部筆順資料庫找不到「${char}」` });
    return;
  }
  res.json(parsed);
});

// AI generate puzzle_json using Gemini Structured Outputs
adminRouter.post('/generate', async (req, res) => {
  try {
    const char = String(req.body?.char ?? '').trim();
    if (!char) {
      res.status(400).json({ error: '請輸入一個繁體國字' });
      return;
    }

    const character = loadMoeCharacter(char);
    if (!character) {
      res.status(404).json({ error: `本地教育部筆順資料庫找不到「${char}」` });
      return;
    }

    const puzzle = await generatePuzzleWithGemini(character);
    res.json({ puzzle, character });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI 出題失敗';
    res.status(500).json({ error: message });
  }
});

// List all puzzles with assignments & attempt stats
adminRouter.get('/puzzles', (_req, res) => {
  const rows = db
    .prepare('SELECT id, char, puzzle_json, created_at FROM puzzles ORDER BY id DESC')
    .all() as PuzzleRow[];

  const assignments = db
    .prepare('SELECT id, user_id, puzzle_id, week_tag, is_mastered FROM assignments ORDER BY user_id, id')
    .all() as Array<{
    id: number;
    user_id: string;
    puzzle_id: number;
    week_tag: string;
    is_mastered: number;
  }>;

  const stats = db
    .prepare(
      `SELECT puzzle_id,
              COUNT(*) as total_attempts,
              SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) as correct_attempts
       FROM attempts
       GROUP BY puzzle_id`
    )
    .all() as Array<{ puzzle_id: number; total_attempts: number; correct_attempts: number }>;

  const assignMap = new Map<number, typeof assignments>();
  for (const a of assignments) {
    const list = assignMap.get(a.puzzle_id) ?? [];
    list.push(a);
    assignMap.set(a.puzzle_id, list);
  }

  const statMap = new Map(stats.map((s) => [s.puzzle_id, s]));

  const items = rows.map((row) => ({
    id: row.id,
    char: row.char,
    puzzle: JSON.parse(row.puzzle_json) as PuzzleJson,
    created_at: row.created_at,
    assignments: assignMap.get(row.id) ?? [],
    stats: statMap.get(row.id) ?? { total_attempts: 0, correct_attempts: 0 },
  }));

  res.json({ items });
});

// Create a new puzzle (optionally assign to users immediately)
adminRouter.post('/puzzles', (req, res) => {
  const puzzle = req.body?.puzzle as PuzzleJson | undefined;
  const assignUsers = (req.body?.assignUsers as string[] | undefined) ?? [];
  const weekTag = String(req.body?.weekTag ?? '').trim();

  if (!puzzle || !puzzle.char || !Array.isArray(puzzle.parts) || puzzle.parts.length === 0) {
    res.status(400).json({ error: '題目格式不完整，至少需包含一個部件。' });
    return;
  }

  const character = loadMoeCharacter(puzzle.char);
  if (!character) {
    res.status(404).json({ error: `本地教育部筆順資料庫找不到「${puzzle.char}」` });
    return;
  }

  const insertPuzzle = db.prepare('INSERT INTO puzzles (char, puzzle_json) VALUES (?, ?)');
  const insertAssign = db.prepare(
    'INSERT OR IGNORE INTO assignments (user_id, puzzle_id, week_tag) VALUES (?, ?, ?)'
  );

  const tx = db.transaction(() => {
    const info = insertPuzzle.run(character.char, JSON.stringify({ ...puzzle, char: character.char }));
    const puzzleId = Number(info.lastInsertRowid);
    for (const rawUser of assignUsers) {
      const userId = rawUser.trim().toLowerCase();
      if (userId) {
        insertAssign.run(userId, puzzleId, weekTag);
      }
    }
    return puzzleId;
  });

  const id = tx();
  res.status(201).json({ id, ok: true });
});

// Batch-create starter puzzles for multiple characters so creator can edit them one by one
adminRouter.post('/puzzles/batch', (req, res) => {
  const rawChars = (req.body?.chars as string[] | undefined) ?? [];
  const assignUsers = (req.body?.assignUsers as string[] | undefined) ?? [];
  const weekTag = String(req.body?.weekTag ?? '').trim();

  const uniqueChars = Array.from(
    new Set(
      rawChars
        .map((c) => Array.from(String(c).trim())[0])
        .filter((c): c is string => Boolean(c))
    )
  );

  if (uniqueChars.length === 0) {
    res.status(400).json({ error: '請至少輸入一個繁體國字' });
    return;
  }

  const insertPuzzle = db.prepare('INSERT INTO puzzles (char, puzzle_json) VALUES (?, ?)');
  const insertAssign = db.prepare(
    'INSERT OR IGNORE INTO assignments (user_id, puzzle_id, week_tag) VALUES (?, ?, ?)'
  );

  const created: Array<{ id: number; char: string }> = [];
  const notFound: string[] = [];

  const tx = db.transaction(() => {
    for (const ch of uniqueChars) {
      const parsed = loadMoeCharacter(ch);
      if (!parsed) {
        notFound.push(ch);
        continue;
      }
      const allIndices = parsed.strokes.map((s) => s.index);
      const mid = Math.max(1, Math.floor(parsed.strokeCount / 2));
      const starter: PuzzleJson = {
        char: parsed.char,
        zhuyin: '',
        sampleWord: parsed.char,
        layout: 'compound',
        parts: [
          { id: 'p1', zone: 'left' as const, label: '部件 1', strokes: allIndices.slice(0, mid) },
          { id: 'p2', zone: 'right' as const, label: '部件 2', strokes: allIndices.slice(mid) },
        ].filter((p) => p.strokes.length > 0),
        distractors: [],
      };

      const info = insertPuzzle.run(parsed.char, JSON.stringify(starter));
      const puzzleId = Number(info.lastInsertRowid);
      for (const rawUser of assignUsers) {
        const userId = rawUser.trim().toLowerCase();
        if (userId) {
          insertAssign.run(userId, puzzleId, weekTag);
        }
      }
      created.push({ id: puzzleId, char: parsed.char });
    }
  });

  tx();
  res.status(201).json({ ok: true, created, notFound });
});

// Update an existing puzzle
adminRouter.put('/puzzles/:id', (req, res) => {
  const id = Number(req.params.id);
  const puzzle = req.body?.puzzle as PuzzleJson | undefined;
  if (!Number.isInteger(id) || !puzzle || !puzzle.char) {
    res.status(400).json({ error: '無效的題目 ID 或資料格式' });
    return;
  }

  const info = db
    .prepare('UPDATE puzzles SET char = ?, puzzle_json = ? WHERE id = ?')
    .run(puzzle.char, JSON.stringify(puzzle), id);

  if (info.changes === 0) {
    res.status(404).json({ error: '找不到指定的題目' });
    return;
  }
  res.json({ ok: true });
});

// Delete a puzzle
adminRouter.delete('/puzzles/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: '無效的題目 ID' });
    return;
  }
  db.prepare('DELETE FROM puzzles WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Assign a puzzle to a user
adminRouter.post('/assignments', (req, res) => {
  const userId = String(req.body?.user_id ?? '').trim().toLowerCase();
  const puzzleId = Number(req.body?.puzzle_id);
  const weekTag = String(req.body?.week_tag ?? '').trim();

  if (!userId || !Number.isInteger(puzzleId)) {
    res.status(400).json({ error: '請提供有效的 user_id 與 puzzle_id' });
    return;
  }

  db.prepare(
    `INSERT INTO assignments (user_id, puzzle_id, week_tag, is_mastered)
     VALUES (?, ?, ?, 0)
     ON CONFLICT(user_id, puzzle_id) DO UPDATE SET week_tag = excluded.week_tag`
  ).run(userId, puzzleId, weekTag);

  res.json({ ok: true });
});

// Remove an assignment
adminRouter.delete('/assignments', (req, res) => {
  const userId = String(req.body?.user_id ?? '').trim().toLowerCase();
  const puzzleId = Number(req.body?.puzzle_id);
  if (!userId || !Number.isInteger(puzzleId)) {
    res.status(400).json({ error: '請提供有效的 user_id 與 puzzle_id' });
    return;
  }
  db.prepare('DELETE FROM assignments WHERE user_id = ? AND puzzle_id = ?').run(userId, puzzleId);
  res.json({ ok: true });
});
