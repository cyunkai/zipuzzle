import type { ParsedCharacter, PuzzleConfig } from '../types/puzzle';
import strokesJson from './strokes.generated.json';

export const STROKE_DATA = strokesJson as unknown as Record<string, ParsedCharacter>;

export const DEMO_PUZZLES: PuzzleConfig[] = [
  {
    id: 'demo-nan',
    char: '難',
    zhuyin: 'ㄋㄢˊ',
    sampleWord: '困難',
    layout: 'compound',
    parts: [
      {
        id: 'p1',
        zone: 'top-left',
        label: '左上「廿」',
        strokes: [0, 1, 2, 3],
      },
      {
        id: 'p2',
        zone: 'mid-left',
        label: '左中「口」',
        strokes: [4, 5, 6],
      },
      {
        id: 'p3',
        zone: 'bottom-left',
        label: '左下「夫」',
        strokes: [7, 8, 9, 10],
      },
      {
        id: 'p4',
        zone: 'right',
        label: '右邊「隹」',
        strokes: [11, 12, 13, 14, 15, 16, 17, 18],
      },
    ],
    distractors: [
      {
        id: 'd1',
        basePart: 'p4',
        type: 'remove_stroke',
        targetStrokes: [16],
        hint: '右邊的「隹」裡面有四橫喔，少了中間一橫就錯了！',
      },
      {
        id: 'd2',
        basePart: 'p3',
        type: 'transform_stroke',
        targetStrokes: [9],
        transform: { scaleY: 0.68, translateY: 0, origin: 'bottom' },
        hint: '左下那一豎撇要往上貫穿過「口」喔！',
      },
      {
        id: 'd3',
        basePart: 'p1',
        type: 'remove_stroke',
        targetStrokes: [3],
        hint: '左上角是「廿」不是草字頭「艹」，下面還有一小橫喔！',
      },
    ],
  },
  {
    id: 'demo-bu',
    char: '補',
    zhuyin: 'ㄅㄨˇ',
    sampleWord: '補充',
    layout: 'left-right',
    parts: [
      {
        id: 'p1',
        zone: 'left',
        label: '左半部',
        strokes: [0, 1, 2, 3, 4],
      },
      {
        id: 'p2',
        zone: 'right',
        label: '右半部',
        strokes: [5, 6, 7, 8, 9, 10, 11],
      },
    ],
    distractors: [
      {
        id: 'd1',
        basePart: 'p1',
        type: 'remove_stroke',
        targetStrokes: [3],
        hint: '「補」和衣服有關，左邊是衣字旁「衤」不是「礻」，多一撇喔！',
      },
      {
        id: 'd2',
        basePart: 'p2',
        type: 'remove_stroke',
        targetStrokes: [11],
        hint: '右邊的「甫」右上角還有一點，別忘了加上去！',
      },
      {
        id: 'd3',
        basePart: 'p2',
        type: 'transform_stroke',
        targetStrokes: [10],
        transform: { scaleY: 0.77, translateY: 0, origin: 'bottom' },
        hint: '右邊「甫」中間那一豎要往上出頭喔！',
      },
    ],
  },
  {
    id: 'demo-zhen',
    char: '真',
    zhuyin: 'ㄓㄣ',
    sampleWord: '認真',
    layout: 'top-mid-bottom',
    parts: [
      {
        id: 'p1',
        zone: 'top',
        label: '上方「十」',
        strokes: [0, 1],
      },
      {
        id: 'p2',
        zone: 'middle',
        label: '中間「目＋橫」',
        strokes: [2, 3, 4, 5, 6, 7],
      },
      {
        id: 'p3',
        zone: 'bottom',
        label: '下方「八」',
        strokes: [8, 9],
      },
    ],
    distractors: [
      {
        id: 'd1',
        basePart: 'p2',
        type: 'remove_stroke',
        targetStrokes: [5],
        hint: '中間的「目」裡面有三橫，不能少寫一橫喔！',
      },
      {
        id: 'd2',
        basePart: 'p2',
        type: 'duplicate_stroke',
        targetStrokes: [5],
        transform: { translateY: -96, scaleY: 0.85, origin: 'center' },
        hint: '中間的「目」裡面只有三橫，這一個多了一橫喔！',
      },
      {
        id: 'd3',
        basePart: 'p1',
        type: 'transform_stroke',
        targetStrokes: [1],
        transform: { scaleY: 0.62, translateY: 0, origin: 'bottom' },
        hint: '最上面的「十」那一豎要往上出頭喔！',
      },
    ],
  },
];
