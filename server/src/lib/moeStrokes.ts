/**
 * Strict MOE standard KaiTi stroke loader from local data/zh-stroke-data/json/.
 * NEVER uses Make Me a Hanzi or simplified/Japanese fonts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BBox, ParsedCharacter, ParsedStroke } from '../types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..', '..');
const STROKE_JSON_DIR =
  process.env.STROKE_DATA_DIR || path.join(ROOT_DIR, 'data', 'zh-stroke-data', 'json');

interface RawPoint {
  x: number;
  y: number;
}

type RawOutlineCmd =
  | { type: 'M'; x: number; y: number }
  | { type: 'L'; x: number; y: number }
  | { type: 'Q'; begin: RawPoint; end: RawPoint }
  | { type: 'C'; begin: RawPoint; mid: RawPoint; end: RawPoint };

interface RawStroke {
  outline: RawOutlineCmd[];
  track?: Array<{ x: number; y: number; size?: number }>;
}

const cache = new Map<string, ParsedCharacter>();

function roundCoord(n: number): number {
  return Math.round(n * 10) / 10;
}

function parseOutline(outline: RawOutlineCmd[]): { d: string; bbox: BBox } {
  const parts: string[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const trackPoint = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const cmd of outline) {
    switch (cmd.type) {
      case 'M':
        parts.push(`M${roundCoord(cmd.x)} ${roundCoord(cmd.y)}`);
        trackPoint(cmd.x, cmd.y);
        break;
      case 'L':
        parts.push(`L${roundCoord(cmd.x)} ${roundCoord(cmd.y)}`);
        trackPoint(cmd.x, cmd.y);
        break;
      case 'Q':
        parts.push(
          `Q${roundCoord(cmd.begin.x)} ${roundCoord(cmd.begin.y)} ${roundCoord(cmd.end.x)} ${roundCoord(cmd.end.y)}`
        );
        trackPoint(cmd.begin.x, cmd.begin.y);
        trackPoint(cmd.end.x, cmd.end.y);
        break;
      case 'C':
        parts.push(
          `C${roundCoord(cmd.begin.x)} ${roundCoord(cmd.begin.y)} ${roundCoord(cmd.mid.x)} ${roundCoord(cmd.mid.y)} ${roundCoord(cmd.end.x)} ${roundCoord(cmd.end.y)}`
        );
        trackPoint(cmd.begin.x, cmd.begin.y);
        trackPoint(cmd.mid.x, cmd.mid.y);
        trackPoint(cmd.end.x, cmd.end.y);
        break;
    }
  }
  parts.push('Z');

  const width = maxX - minX;
  const height = maxY - minY;
  return {
    d: parts.join(' '),
    bbox: {
      minX: roundCoord(minX),
      minY: roundCoord(minY),
      maxX: roundCoord(maxX),
      maxY: roundCoord(maxY),
      width: roundCoord(width),
      height: roundCoord(height),
      cx: roundCoord(minX + width / 2),
      cy: roundCoord(minY + height / 2),
    },
  };
}

export function loadMoeCharacter(char: string): ParsedCharacter | null {
  const trimmed = char.trim();
  if (!trimmed) return null;
  const firstChar = Array.from(trimmed)[0];
  if (cache.has(firstChar)) {
    return cache.get(firstChar)!;
  }

  const codePoint = firstChar.codePointAt(0);
  if (codePoint === undefined) return null;

  const hex = codePoint.toString(16).toLowerCase();
  const filePath = path.join(STROKE_JSON_DIR, `${hex}.json`);
  if (!fs.existsSync(filePath)) {
    return null;
  }

  const rawStrokes = JSON.parse(fs.readFileSync(filePath, 'utf8')) as RawStroke[];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const strokes: ParsedStroke[] = rawStrokes.map((stroke, index) => {
    const parsed = parseOutline(stroke.outline);
    if (parsed.bbox.minX < minX) minX = parsed.bbox.minX;
    if (parsed.bbox.minY < minY) minY = parsed.bbox.minY;
    if (parsed.bbox.maxX > maxX) maxX = parsed.bbox.maxX;
    if (parsed.bbox.maxY > maxY) maxY = parsed.bbox.maxY;
    return { index, d: parsed.d, bbox: parsed.bbox };
  });

  const width = maxX - minX;
  const height = maxY - minY;
  const result: ParsedCharacter = {
    char: firstChar,
    unicode: hex,
    viewBoxSize: 2048,
    strokeCount: strokes.length,
    bbox: {
      minX: roundCoord(minX),
      minY: roundCoord(minY),
      maxX: roundCoord(maxX),
      maxY: roundCoord(maxY),
      width: roundCoord(width),
      height: roundCoord(height),
      cx: roundCoord(minX + width / 2),
      cy: roundCoord(minY + height / 2),
    },
    strokes,
  };

  cache.set(firstChar, result);
  return result;
}
