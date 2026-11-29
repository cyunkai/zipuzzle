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

export interface PuzzleConfig {
  id: string;
  char: string;
  zhuyin: string;
  sampleWord: string;
  layout: LayoutType;
  parts: PuzzlePart[];
  distractors: PuzzleDistractor[];
}

export interface OptionTileItem {
  id: string;
  isDistractor: boolean;
  basePartId: string;
  targetZone: ZoneId;
  strokes: number[];
  distractor?: PuzzleDistractor;
}

export interface PlacedPart {
  item: OptionTileItem;
  /** Offset in 2048-unit SVG space from the part's native MOE bbox center */
  offsetX: number;
  offsetY: number;
}

export interface RenderableStroke {
  key: string;
  sourceIndex: number;
  d: string;
  transform?: string;
  isDuplicate?: boolean;
  isModified?: boolean;
}

export type DifficultyMode = 'challenge' | 'hint';

export interface PartCheckIssue {
  id: string;
  kind: 'wrong_distractor' | 'wrong_position' | 'missing_part' | 'duplicate_part';
  itemId?: string;
  basePartId?: string;
  hint: string;
  distractor?: PuzzleDistractor;
}
