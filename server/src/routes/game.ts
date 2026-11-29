import { Router } from 'express';
import { db } from '../db/database.js';
import { loadMoeCharacter } from '../lib/moeStrokes.js';
import type { PuzzleJson } from '../types.js';

export const gameRouter = Router();

// List known users (for convenience when opening root without ?user=)
gameRouter.get('/users', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT user_id,
              COUNT(*) as total_puzzles,
              SUM(CASE WHEN is_mastered = 1 THEN 1 ELSE 0 END) as mastered_puzzles
       FROM assignments
       GROUP BY user_id
       ORDER BY user_id`
    )
    .all();
  res.json({ users: rows });
});

// Fetch puzzles assigned to ?user=xxx (or all puzzles if no user is specified)
// Orders unmastered & recently-missed puzzles first!
gameRouter.get('/puzzles', (req, res) => {
  const userId = String(req.query.user ?? '').trim().toLowerCase();

  if (userId) {
    const rows = db
      .prepare(
        `SELECT p.id, p.char, p.puzzle_json, a.week_tag, a.is_mastered,
                (SELECT COUNT(*) FROM attempts t
                 WHERE t.user_id = a.user_id AND t.puzzle_id = p.id AND t.is_correct = 0) as wrong_count
         FROM assignments a
         JOIN puzzles p ON p.id = a.puzzle_id
         WHERE a.user_id = ?
         ORDER BY a.is_mastered ASC, wrong_count DESC, a.id DESC`
      )
      .all(userId) as Array<{
      id: number;
      char: string;
      puzzle_json: string;
      week_tag: string;
      is_mastered: number;
      wrong_count: number;
    }>;

    const items = rows
      .map((row) => {
        const character = loadMoeCharacter(row.char);
        if (!character) return null;
        const puzzleJson = JSON.parse(row.puzzle_json) as PuzzleJson;
        return {
          id: String(row.id),
          dbId: row.id,
          weekTag: row.week_tag,
          isMastered: Boolean(row.is_mastered),
          wrongCount: row.wrong_count,
          ...puzzleJson,
          character,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    res.json({ user: userId, items });
    return;
  }

  // Fallback: all puzzles in DB (include latest assigned week_tag as group)
  const rows = db
    .prepare(
      `SELECT p.id, p.char, p.puzzle_json,
              COALESCE((SELECT a.week_tag FROM assignments a WHERE a.puzzle_id = p.id AND a.week_tag != '' ORDER BY a.id DESC LIMIT 1), '') as week_tag
       FROM puzzles p
       ORDER BY p.id ASC`
    )
    .all() as Array<{ id: number; char: string; puzzle_json: string; week_tag: string }>;

  const items = rows
    .map((row) => {
      const character = loadMoeCharacter(row.char);
      if (!character) return null;
      const puzzleJson = JSON.parse(row.puzzle_json) as PuzzleJson;
      return {
        id: String(row.id),
        dbId: row.id,
        weekTag: row.week_tag,
        isMastered: false,
        wrongCount: 0,
        ...puzzleJson,
        character,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  res.json({ user: null, items });
});

// Record an attempt and update mastery status
gameRouter.post('/progress', (req, res) => {
  const userId = String(req.body?.user_id ?? '').trim().toLowerCase() || 'guest';
  const puzzleId = Number(req.body?.puzzle_id);
  const isCorrect = Boolean(req.body?.is_correct);
  const wrongDistractorId = req.body?.wrong_distractor_id
    ? String(req.body.wrong_distractor_id)
    : null;

  if (!Number.isInteger(puzzleId)) {
    res.status(400).json({ error: '無效的 puzzle_id' });
    return;
  }

  db.prepare(
    `INSERT INTO attempts (user_id, puzzle_id, is_correct, wrong_distractor_id)
     VALUES (?, ?, ?, ?)`
  ).run(userId, puzzleId, isCorrect ? 1 : 0, wrongDistractorId);

  // Update mastery on assignment:
  // Correct -> mark mastered; Wrong -> mark unmastered so it stays in review queue
  db.prepare(
    `UPDATE assignments
     SET is_mastered = ?
     WHERE user_id = ? AND puzzle_id = ?`
  ).run(isCorrect ? 1 : 0, userId, puzzleId);

  res.json({ ok: true });
});
