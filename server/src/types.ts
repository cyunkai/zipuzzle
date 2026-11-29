export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface ParsedStroke {
  index: number;
  d: string;
  bbox: BBox;
}

export interface ParsedCharacter {
  char: string;
  unicode: string;
  viewBoxSize: number;
  strokeCount: number;
  bbox: BBox;
  strokes: ParsedStroke[];
}

export type LayoutType =
  | 'left-right'
  | 'top-bottom'
  | 'left-mid-right'
  | 'top-mid-bottom'
  | 'enclosure'
  | 'compound';

export type ZoneId =
  | 'left'
  | 'right'
  | 'top'
  | 'middle'
  | 'bottom'
  | 'outer'
  | 'inner'
  | 'top-left'
  | 'mid-left'
  | 'bottom-left';

export interface PuzzlePart {
  id: string;
  zone: ZoneId;
  label: string;
  strokes: number[];
}

export type DistractorType =
  | 'remove_stroke'
  | 'duplicate_stroke'
  | 'transform_stroke'
  | 'replace_part';

export interface StrokeTransform {
  scaleX?: number;
  scaleY?: number;
  translateX?: number;
  translateY?: number;
  origin?: 'center' | 'top' | 'bottom' | 'left' | 'right';
}

export interface ReplacePartConfig {
  sourceChar: string;
  sourceStrokes: number[];
  scaleX?: number;
  scaleY?: number;
  translateX?: number;
  translateY?: number;
  clone?: {
    enabled: boolean;
    offsetX: number;
    offsetY: number;
    scaleX?: number;
    scaleY?: number;
  };
  resolvedStrokes?: ParsedStroke[];
}

export interface PuzzleDistractor {
  id: string;
  basePart: string;
  type: DistractorType;
  targetStrokes: number[];
  transform?: StrokeTransform;
  replacePart?: ReplacePartConfig;
  hint: string;
}

export interface PuzzleJson {
  char: string;
  zhuyin: string;
  sampleWord: string;
  layout: LayoutType;
  parts: PuzzlePart[];
  distractors: PuzzleDistractor[];
}

export interface PuzzleRow {
  id: number;
  char: string;
  puzzle_json: string;
  created_at: string;
}

export interface AssignmentRow {
  id: number;
  user_id: string;
  puzzle_id: number;
  week_tag: string;
  is_mastered: number;
}
