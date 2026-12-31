import { BlockKind, isBlock, paintBlock } from './blocks';

/** 木と丘の種類。針葉樹と砂丘は元の絵（back.gif）を使い、ほかはここで描く */
export type SceneryKind = ShapeKind | BlockKind;
type ShapeKind = 'ヤシの木' | 'サンゴ' | '雲のかたまり' | 'サボテン' | '枯れ木' | '焼けた木' | '草の丘' | '砂山' | '泥の丘' | '岩山' | '石の山';

/** 左側の明るい色と、右側の濃い色 */
type Pair = readonly [string, string];
/** 四角。[左端, 上端, 幅, 高さ] */
type Box = readonly [number, number, number, number];

/** 元の針葉樹と同じ葉と幹の色。縁取りはしない */
const LEAF: Pair = ['rgb(0,255,128)', 'rgb(0,160,0)'], BARK: Pair = ['rgb(255,128,64)', 'rgb(160,0,0)'];

/** (x, y) から斜めに伸びる線。dx, dy は1歩ごとの向き */
const slant = (x: number, y: number, dx: number, dy: number, length: number): Box[] =>
  Array.from({ length }, (_, i) => [x + dx * i, y + dy * i, 2, 3] as const);
/** 中心から左右へ同じ幅の段を、上から順に積む */
const layers = (top: number, widths: number[]): Box[] => widths.map((w, i) => [16 - w, top + i, w * 2, 1] as const);

/** 中心 (x, y)、半径 r の丸 */
const disc = (x: number, y: number, r: number): Box[] => Array.from({ length: r * 2 }, (_, i) => {
  const w = Math.round(Math.sqrt(r * r - (i + 0.5 - r) ** 2));
  return [x - w, y - r + i, w * 2, 1] as const;
});

/** 元の砂丘と同じ形。丘は色だけを変える */
const HILL = layers(8, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 13, 11, 9, 7, 5, 3, 1]);
const DEAD: Box[] = [
  [14, 4, 4, 26], [12, 28, 7, 2],
  ...slant(13, 19, -1, -1, 8), [6, 7, 2, 6], // 左の長い枝
  ...slant(17, 14, 1, -1, 6), [22, 4, 2, 6], // 右の高い枝
  ...slant(17, 21, 1, -1, 7), [24, 15, 4, 2], // 右の低い枝
];

/** 直線だけの形。中心の左を明るく、右を濃く塗る。サボテンと枯れ木は、枝の高さを左右で変える */
const SHAPES: Record<ShapeKind, [Pair, Box[]][]> = {
  ヤシの木: [[BARK, [[14, 10, 4, 20]]], [LEAF, [
    [12, 6, 8, 4],
    [5, 5, 8, 3], [3, 7, 3, 3], [2, 9, 2, 5], // 左上の葉
    [19, 5, 8, 3], [26, 7, 3, 3], [28, 9, 2, 5], // 右上の葉
    ...slant(11, 8, -1, 1, 6), [11, 8, 3, 3], [6, 14, 2, 5], // 左下の葉
    ...slant(19, 8, 1, 1, 6), [18, 8, 3, 3], [24, 14, 2, 5], // 右下の葉
  ]]],
  サンゴ: [[['rgb(255,160,168)', 'rgb(214,76,104)'], [
    [14, 16, 4, 14], [11, 28, 10, 2],
    ...slant(14, 14, -1, -1, 4), [11, 4, 3, 9], ...slant(16, 14, 1, -1, 4), [18, 2, 3, 11], // 中央の2本
    ...slant(12, 20, -1, -1, 6), ...slant(13, 20, -1, -1, 6), [6, 8, 3, 9], ...slant(6, 14, -1, -1, 3), [3, 9, 2, 5], // 左の枝
    ...slant(17, 23, 1, -1, 7), ...slant(18, 23, 1, -1, 7), [23, 10, 3, 9], ...slant(25, 15, 1, -1, 3), [27, 8, 2, 6], // 右の枝
  ]]],
  雲のかたまり: [[['rgb(206,228,250)', 'rgb(158,194,232)'], [...disc(8, 20, 6), ...disc(15, 14, 8), ...disc(24, 19, 6), [6, 20, 20, 6]]]],
  サボテン: [[LEAF, [[13, 4, 6, 26], [7, 19, 6, 3], [7, 12, 3, 8], [19, 14, 6, 3], [22, 7, 3, 8]]]],
  枯れ木: [[['rgb(196,160,126)', 'rgb(122,90,66)'], DEAD]],
  焼けた木: [[['rgb(124,110,104)', 'rgb(52,44,42)'], DEAD]],
  草の丘: [[['rgb(184,220,64)', 'rgb(112,150,16)'], HILL]],
  砂山: [[['rgb(244,220,152)', 'rgb(190,154,88)'], HILL]],
  泥の丘: [[['rgb(172,152,96)', 'rgb(108,90,48)'], HILL]],
  岩山: [[['rgb(184,146,128)', 'rgb(104,72,62)'], HILL]],
  石の山: [[['rgb(206,196,172)', 'rgb(138,126,102)'], HILL]],
};

const made = new Map<SceneryKind, HTMLCanvasElement>();
/** 背景が透明な 32×32 の絵 */
export function sceneryImage(kind: SceneryKind): HTMLCanvasElement {
  let c = made.get(kind);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  if (isBlock(kind)) paintBlock(g, kind);
  else for (const [[light, dark], boxes] of SHAPES[kind]) for (const [x, y, w, h] of boxes) {
    const left = Math.min(w, Math.max(0, 16 - x));
    g.fillStyle = light; g.fillRect(x, y, left, h);
    g.fillStyle = dark; g.fillRect(x + left, y, w - left, h);
  }
  made.set(kind, c);
  return c;
}
