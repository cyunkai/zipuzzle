/**
 * Extract MOE standard KaiTi stroke data from local data/zh-stroke-data/json/
 * and write parsed SVG paths + bounding boxes for Phase 1 characters.
 *
 * Strictly uses local g0v/zh-stroke-data (MOE standard KaiTi).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const STROKE_JSON_DIR = path.join(ROOT_DIR, 'data', 'zh-stroke-data', 'json');
const OUTPUT_PATH = path.join(ROOT_DIR, 'client', 'src', 'data', 'strokes.generated.json');

const PHASE1_CHARS = ['難', '補', '真'];

function roundCoord(n) {
  return Math.round(n * 10) / 10;
}

function parseOutline(outline) {
  const parts = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const trackPoint = (x, y) => {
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
      default:
        throw new Error(`Unsupported outline command type: ${cmd.type}`);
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

function parseCharacter(char) {
  const codePoint = char.codePointAt(0);
  if (codePoint === undefined) {
    throw new Error(`Invalid character: ${char}`);
  }
  const hex = codePoint.toString(16).toLowerCase();
  const filePath = path.join(STROKE_JSON_DIR, `${hex}.json`);

  if (!fs.existsSync(filePath)) {
    throw new Error(`MOE stroke data not found for "${char}" (U+${hex.toUpperCase()}) at ${filePath}`);
  }

  const rawStrokes = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const strokes = rawStrokes.map((stroke, index) => {
    const parsed = parseOutline(stroke.outline);
    if (parsed.bbox.minX < minX) minX = parsed.bbox.minX;
    if (parsed.bbox.minY < minY) minY = parsed.bbox.minY;
    if (parsed.bbox.maxX > maxX) maxX = parsed.bbox.maxX;
    if (parsed.bbox.maxY > maxY) maxY = parsed.bbox.maxY;
    return {
      index,
      d: parsed.d,
      bbox: parsed.bbox,
    };
  });

  const width = maxX - minX;
  const height = maxY - minY;

  return {
    char,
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
}

const result = {};
for (const char of PHASE1_CHARS) {
  result[char] = parseCharacter(char);
  console.log(`Parsed "${char}" (U+${result[char].unicode.toUpperCase()}): ${result[char].strokeCount} strokes`);
}

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(result, null, 2), 'utf8');
console.log(`Wrote ${OUTPUT_PATH}`);
