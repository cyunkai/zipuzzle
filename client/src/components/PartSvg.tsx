import type { ParsedCharacter, PuzzleDistractor } from '../types/puzzle';
import { computeStrokesBBox, resolveRenderableStrokes } from '../lib/strokeParser';

interface PartSvgProps {
  character: ParsedCharacter;
  strokeIndices: number[];
  distractor?: PuzzleDistractor;
  /** Fixed viewBox span in 2048-unit space so all tiles share uniform stroke scale */
  viewportSpan: number;
  className?: string;
  fill?: string;
}

/**
 * Renders a single puzzle part (or distractor) centered inside a uniform-scale
 * square SVG viewBox so every tile in the option tray preserves identical
 * stroke thickness and relative proportions.
 */
export function PartSvg({
  character,
  strokeIndices,
  distractor,
  viewportSpan,
  className = 'w-full h-full',
  fill = '#1E1B18',
}: PartSvgProps) {
  const bbox = computeStrokesBBox(character.strokes, strokeIndices);
  const strokes = resolveRenderableStrokes(character, strokeIndices, distractor);

  const half = viewportSpan / 2;
  const vx = bbox.cx - half;
  const vy = bbox.cy - half;

  return (
    <svg
      viewBox={`${vx.toFixed(1)} ${vy.toFixed(1)} ${viewportSpan} ${viewportSpan}`}
      className={className}
      aria-hidden="true"
    >
      {strokes.map((stroke) => (
        <path
          key={stroke.key}
          d={stroke.d}
          transform={stroke.transform}
          fill={fill}
        />
      ))}
    </svg>
  );
}
