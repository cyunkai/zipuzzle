import type {
  BBox,
  OptionTileItem,
  ParsedCharacter,
  ParsedStroke,
  PuzzleConfig,
  PuzzleDistractor,
  RenderableStroke,
  StrokeTransform,
} from '../types/puzzle';

export const CANVAS_SIZE = 2048;

/**
 * Compute combined bounding box for a subset of strokes.
 */
export function computeStrokesBBox(strokes: ParsedStroke[], indices: number[]): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const idx of indices) {
    const s = strokes[idx];
    if (!s) continue;
    if (s.bbox.minX < minX) minX = s.bbox.minX;
    if (s.bbox.minY < minY) minY = s.bbox.minY;
    if (s.bbox.maxX > maxX) maxX = s.bbox.maxX;
    if (s.bbox.maxY > maxY) maxY = s.bbox.maxY;
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: CANVAS_SIZE, maxY: CANVAS_SIZE, width: CANVAS_SIZE, height: CANVAS_SIZE, cx: CANVAS_SIZE / 2, cy: CANVAS_SIZE / 2 };
  }

  const width = maxX - minX;
  const height = maxY - minY;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    cx: minX + width / 2,
    cy: minY + height / 2,
  };
}

/**
 * Build an SVG transform attribute string anchored at the stroke's specified origin.
 */
export function buildStrokeTransformAttr(bbox: BBox, transform?: StrokeTransform): string | undefined {
  if (!transform) return undefined;
  const sx = transform.scaleX ?? 1;
  const sy = transform.scaleY ?? 1;
  const tx = transform.translateX ?? 0;
  const ty = transform.translateY ?? 0;

  if (sx === 1 && sy === 1 && tx === 0 && ty === 0) return undefined;

  let ox = bbox.cx;
  let oy = bbox.cy;
  switch (transform.origin) {
    case 'top':
      oy = bbox.minY;
      break;
    case 'bottom':
      oy = bbox.maxY;
      break;
    case 'left':
      ox = bbox.minX;
      break;
    case 'right':
      ox = bbox.maxX;
      break;
    default:
      break;
  }

  return `translate(${(ox + tx).toFixed(1)} ${(oy + ty).toFixed(1)}) scale(${sx} ${sy}) translate(${(-ox).toFixed(1)} ${(-oy).toFixed(1)})`;
}

/**
 * Resolve the list of SVG strokes to render for either a correct part or a distractor.
 */
export function resolveRenderableStrokes(
  character: ParsedCharacter,
  strokeIndices: number[],
  distractor?: PuzzleDistractor
): RenderableStroke[] {
  const targetSet = new Set(distractor?.targetStrokes ?? []);
  const result: RenderableStroke[] = [];

  for (const idx of strokeIndices) {
    const stroke = character.strokes[idx];
    if (!stroke) continue;

    if (distractor && targetSet.has(idx)) {
      if (distractor.type === 'remove_stroke' || distractor.type === 'replace_part') {
        continue;
      }
      if (distractor.type === 'transform_stroke') {
        result.push({
          key: `s-${idx}-transformed`,
          sourceIndex: idx,
          d: stroke.d,
          transform: buildStrokeTransformAttr(stroke.bbox, distractor.transform),
          isModified: true,
        });
        continue;
      }
      if (distractor.type === 'duplicate_stroke') {
        result.push({
          key: `s-${idx}`,
          sourceIndex: idx,
          d: stroke.d,
        });
        result.push({
          key: `s-${idx}-dup`,
          sourceIndex: idx,
          d: stroke.d,
          transform: buildStrokeTransformAttr(stroke.bbox, distractor.transform),
          isDuplicate: true,
          isModified: true,
        });
        continue;
      }
    }

    result.push({
      key: `s-${idx}`,
      sourceIndex: idx,
      d: stroke.d,
    });
  }

  // For replace_part: auto-fit borrowed MOE strokes into the replaced targetStrokes' bounding box
  if (
    distractor?.type === 'replace_part' &&
    distractor.replacePart?.resolvedStrokes &&
    distractor.replacePart.resolvedStrokes.length > 0
  ) {
    const rp = distractor.replacePart;
    const targetIndices =
      distractor.targetStrokes.length > 0 ? distractor.targetStrokes : strokeIndices;
    const targetBBox = computeStrokesBBox(character.strokes, targetIndices);
    const sourceStrokes = rp.resolvedStrokes!;
    const sourceBBox = computeStrokesBBox(
      sourceStrokes,
      sourceStrokes.map((_, i) => i)
    );

    const baseScaleX = targetBBox.width / Math.max(1, sourceBBox.width);
    const baseScaleY = targetBBox.height / Math.max(1, sourceBBox.height);
    const sx = baseScaleX * (rp.scaleX ?? 1);
    const sy = baseScaleY * (rp.scaleY ?? 1);
    const tx = rp.translateX ?? 0;
    const ty = rp.translateY ?? 0;

    const fitTransform = `translate(${(targetBBox.cx + tx).toFixed(1)} ${(targetBBox.cy + ty).toFixed(1)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(${(-sourceBBox.cx).toFixed(1)} ${(-sourceBBox.cy).toFixed(1)})`;

    sourceStrokes.forEach((s, i) => {
      result.push({
        key: `rp-${rp.sourceChar}-${s.index}-${i}`,
        sourceIndex: -1 - i,
        d: s.d,
        transform: fitTransform,
        isModified: true,
      });
    });

    if (rp.clone?.enabled) {
      const csx = sx * (rp.clone.scaleX ?? 1);
      const csy = sy * (rp.clone.scaleY ?? 1);
      const cloneTransform = `translate(${(targetBBox.cx + tx + rp.clone.offsetX).toFixed(1)} ${(targetBBox.cy + ty + rp.clone.offsetY).toFixed(1)}) scale(${csx.toFixed(4)} ${csy.toFixed(4)}) translate(${(-sourceBBox.cx).toFixed(1)} ${(-sourceBBox.cy).toFixed(1)})`;

      sourceStrokes.forEach((s, i) => {
        result.push({
          key: `rp-clone-${rp.sourceChar}-${s.index}-${i}`,
          sourceIndex: -1000 - i,
          d: s.d,
          transform: cloneTransform,
          isModified: true,
        });
      });
    }
  }

  return result;
}

/**
 * Create a shuffled pool of correct parts and distractors for a puzzle.
 */
export function buildOptionPool(puzzle: PuzzleConfig): OptionTileItem[] {
  const partMap = new Map(puzzle.parts.map((p) => [p.id, p]));
  const items: OptionTileItem[] = [];

  for (const part of puzzle.parts) {
    items.push({
      id: part.id,
      isDistractor: false,
      basePartId: part.id,
      targetZone: part.zone,
      strokes: part.strokes,
    });
  }

  for (const d of puzzle.distractors) {
    const basePart = partMap.get(d.basePart);
    if (!basePart) continue;
    items.push({
      id: d.id,
      isDistractor: true,
      basePartId: basePart.id,
      targetZone: basePart.zone,
      strokes: basePart.strokes,
      distractor: d,
    });
  }

  // Fisher-Yates shuffle
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
