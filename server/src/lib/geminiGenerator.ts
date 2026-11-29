import { GoogleGenAI, Type } from '@google/genai';
import type { ParsedCharacter, PuzzleJson, PuzzlePart, ZoneId } from '../types.js';

const VALID_ZONES = new Set<ZoneId>([
  'left',
  'right',
  'top',
  'middle',
  'bottom',
  'outer',
  'inner',
  'top-left',
  'mid-left',
  'bottom-left',
]);

/**
 * Generate a suggested puzzle_json using Gemini Structured Outputs
 * based on local MOE standard KaiTi stroke coordinates.
 */
export async function generatePuzzleWithGemini(
  character: ParsedCharacter
): Promise<PuzzleJson> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('尚未設定 GEMINI_API_KEY 環境變數，請於根目錄 .env 設定後再試，或直接使用下方手動拆解。');
  }

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const ai = new GoogleGenAI({ apiKey });

  // Summarize every stroke's spatial features in 0..2048 MOE coordinates
  const strokeSummary = character.strokes
    .map((s) => {
      const b = s.bbox;
      const ratio = b.width / Math.max(1, b.height);
      const shape =
        ratio > 2.2 ? '橫向筆畫' : ratio < 0.45 ? '直向筆畫' : b.width < 320 && b.height < 320 ? '點/短撇' : '折/撇/捺/框';
      return `筆畫 ${s.index}: x[${Math.round(b.minX)}..${Math.round(b.maxX)}] y[${Math.round(b.minY)}..${Math.round(b.maxY)}] 中心(${Math.round(b.cx)},${Math.round(b.cy)}) 寬${Math.round(b.width)}x高${Math.round(b.height)} (${shape})`;
    })
    .join('\n');

  const prompt = `你是台灣國小國語生字教學專家。請根據下方「${character.char}」的教育部標準楷體筆畫座標（畫布 0~2048，Y 軸向下，共 ${character.strokeCount} 畫，索引 0 到 ${character.strokeCount - 1}），設計一道「國字細節拼圖」題目。

【筆畫座標資訊】
${strokeSummary}

【設計規則】
1. 每個筆畫索引（0 到 ${character.strokeCount - 1}）必須**恰好出現一次**於 parts 中，不可遺漏也不可重複。
2. 優先拆分為 2 到 4 個有意義的國字部件（例如「難」可拆為「廿、口、夫、隹」4個部件；簡單字拆 2~3 個部件）。
3. 設計 2 到 3 個台灣國小生最常寫錯的「高混淆假部件」（distractors）：
   - remove_stroke：少寫一橫、少一點、少一撇（例如「隹」少一橫、「衤」少一撇變「礻」、「甫」少右上點）。
   - duplicate_stroke：多寫一橫或一點（需提供合理的 translateX / translateY 位移量，單位為 0~2048 座標，通常在 -120 到 120 之間）。
   - transform_stroke：縮短某一豎或撇造成「未貫穿」或「未出頭」（scaleY 約 0.62~0.78，origin 設為 "bottom" 或 "top"）。
4. hint 請用親切的台灣國小生繁體中文口吻（25字以內），直接點出容易寫錯的關鍵細節。
5. zhuyin 必須是正確的台灣教育部注音符號（含聲調），sampleWord 是一個常見二字國語語詞（包含「${character.char}」）。`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          char: { type: Type.STRING },
          zhuyin: { type: Type.STRING },
          sampleWord: { type: Type.STRING },
          layout: {
            type: Type.STRING,
            enum: ['left-right', 'top-bottom', 'left-mid-right', 'top-mid-bottom', 'enclosure', 'compound'],
          },
          parts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                zone: {
                  type: Type.STRING,
                  enum: ['left', 'right', 'top', 'middle', 'bottom', 'outer', 'inner', 'top-left', 'mid-left', 'bottom-left'],
                },
                label: { type: Type.STRING },
                strokes: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                },
              },
              required: ['id', 'zone', 'label', 'strokes'],
            },
          },
          distractors: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                basePart: { type: Type.STRING },
                type: {
                  type: Type.STRING,
                  enum: ['remove_stroke', 'duplicate_stroke', 'transform_stroke'],
                },
                targetStrokes: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                },
                transform: {
                  type: Type.OBJECT,
                  properties: {
                    scaleX: { type: Type.NUMBER },
                    scaleY: { type: Type.NUMBER },
                    translateX: { type: Type.NUMBER },
                    translateY: { type: Type.NUMBER },
                    origin: {
                      type: Type.STRING,
                      enum: ['center', 'top', 'bottom', 'left', 'right'],
                    },
                  },
                },
                hint: { type: Type.STRING },
              },
              required: ['id', 'basePart', 'type', 'targetStrokes', 'hint'],
            },
          },
        },
        required: ['char', 'zhuyin', 'sampleWord', 'layout', 'parts', 'distractors'],
      },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini 回傳空白內容，請稍後再試。');
  }

  const parsed = JSON.parse(text) as PuzzleJson;
  return sanitizePuzzleJson(parsed, character);
}

/**
 * Ensure every stroke index 0..strokeCount-1 is validly assigned without out-of-range indices.
 */
function sanitizePuzzleJson(raw: PuzzleJson, character: ParsedCharacter): PuzzleJson {
  const maxIdx = character.strokeCount - 1;
  const used = new Set<number>();

  const parts: PuzzlePart[] = (raw.parts || [])
    .map((p, idx) => {
      const cleanStrokes: number[] = [];
      for (const s of p.strokes || []) {
        if (Number.isInteger(s) && s >= 0 && s <= maxIdx && !used.has(s)) {
          used.add(s);
          cleanStrokes.push(s);
        }
      }
      return {
        id: p.id || `p${idx + 1}`,
        zone: VALID_ZONES.has(p.zone) ? p.zone : 'left',
        label: p.label || `部件 ${idx + 1}`,
        strokes: cleanStrokes,
      };
    })
    .filter((p) => p.strokes.length > 0);

  // Append any omitted strokes to the last part (or create a fallback part)
  const missing: number[] = [];
  for (let i = 0; i <= maxIdx; i++) {
    if (!used.has(i)) missing.push(i);
  }
  if (missing.length > 0) {
    if (parts.length > 0) {
      parts[parts.length - 1].strokes.push(...missing);
    } else {
      parts.push({ id: 'p1', zone: 'left', label: '完整字', strokes: missing });
    }
  }

  const partMap = new Map(parts.map((p) => [p.id, p]));
  const distractors = (raw.distractors || [])
    .map((d, idx) => {
      const base = partMap.get(d.basePart);
      if (!base) return null;
      const validTargets = (d.targetStrokes || []).filter((s) => base.strokes.includes(s));
      if (validTargets.length === 0) return null;
      return {
        ...d,
        id: d.id || `d${idx + 1}`,
        targetStrokes: validTargets,
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  return {
    char: character.char,
    zhuyin: raw.zhuyin || '',
    sampleWord: raw.sampleWord || character.char,
    layout: raw.layout || 'compound',
    parts,
    distractors,
  };
}
