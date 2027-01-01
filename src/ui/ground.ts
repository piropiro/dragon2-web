import { TILE } from '../core/walk';
import { IMG, sprite } from './assets';
import { SceneryKind, sceneryImage } from './scenery';

type G = CanvasRenderingContext2D;

/** 地面の種類。[地面, マスの線, 濃い模様, 明るい模様] と、模様の形 */
const KINDS = {
  草原: { colors: ['#e4f2d2', '#d0e2b9', '#b6d19c', '#f4fbeb'], marks: 'grass' },
  森: { colors: ['#d8e9c9', '#c2d8af', '#a4c090', '#edf7e4'], marks: 'grass' },
  秋の森: { colors: ['#f3ead2', '#e2d4b4', '#dfa06c', '#e6c468'], marks: 'leaf' },
  砂浜: { colors: ['#fbf6e4', '#eee5cb', '#e2d6b4', '#fffef8'], marks: 'pebble' },
  サンゴ礁: { colors: ['#fbf6e4', '#eee5cb', '#e2d6b4', '#fffef8'], marks: 'pebble' },
  砂漠: { colors: ['#f9f2be', '#ebe1a0', '#ddcf7e', '#fffce0'], marks: 'ripple' },
  雪原: { colors: ['#f3f8fd', '#d3e0ec', '#c2d4e6', '#ffffff'], marks: 'pebble' },
  湿地: { colors: ['#e5e6d2', '#d2d2b9', '#b6bb9c', '#f4f4e9'], marks: 'grass' },
  火山: { colors: ['#e7dcd6', '#d2c5be', '#baa9a0', '#f4efec'], marks: 'crack' },
  石畳: { colors: ['#d6d5d0', '#b9b8b2', '#c2c1bb', '#e8e7e3'], marks: 'slab' },
  雲: { colors: ['#f7fbff', '#d5e6f7', '#dcebfa', '#ffffff'], marks: 'puff' },
} as const;
export type GroundKind = keyof typeof KINDS;

/** ステージ A〜Y、最終ステージ、Extra Stage の地面。地形（森、砂丘、海、溶岩など）の多さに合わせて選ぶ */
const STAGE_GROUND: GroundKind[] = [
  '草原', '砂漠', '草原', '草原', '砂浜', '秋の森', '草原', '湿地', '湿地', // A〜I
  'サンゴ礁', '火山', '砂漠', '石畳', '石畳', '火山', '雪原', '湿地', '森', // J〜R
  'サンゴ礁', '石畳', '雪原', '砂漠', '雲', '湿地', '火山', '石畳', '火山', // S〜Y、最終、Extra
];
export const groundOf = (map: number): GroundKind => STAGE_GROUND[map - 1] ?? '草原';

/** 地面に合わせた木。書いていない地面は、元の絵の針葉樹 */
const TREES: Partial<Record<GroundKind, SceneryKind>> = {
  砂浜: 'ヤシの木', サンゴ礁: 'サンゴ', 砂漠: 'サボテン', 湿地: '枯れ木', 火山: '焼けた木', 雲: '雲のかたまり',
};
/** 地面に合わせた丘。書いていない地面は、元の絵の砂丘 */
const HILLS: Partial<Record<GroundKind, SceneryKind>> = {
  草原: '草の丘', 森: '草の丘', 砂浜: '砂山', 湿地: '泥の丘', 火山: '岩山', 石畳: '石の山',
};
/** 地面に合わせた壁。書いていない地面は、元の絵の黒壁 */
const WALLS: Partial<Record<GroundKind, SceneryKind>> = {
  草原: '石積みの壁', 砂浜: '砂の壁', 砂漠: '砂の壁', 雪原: '氷の壁', 湿地: '苔むした壁', 火山: '溶岩の壁',
};
const SCENERY: Record<number, Partial<Record<GroundKind, SceneryKind>>> = { [TILE.GREEN]: TREES, [TILE.YELLOW]: HILLS, [TILE.BLACK]: WALLS };
/** ステージ Y だけの、溶岩の見えるひびが入った壁 */
const OWN_WALLS: Partial<Record<number, SceneryKind>> = { 25: 'ひび割れた壁' };
const sceneryOf = (map: number, tile: number): SceneryKind | undefined =>
  (tile === TILE.BLACK ? OWN_WALLS[map] : undefined) ?? SCENERY[tile]?.[groundOf(map)];
/** 地形の説明に出す、木と丘と壁の名前。ほかの地形は undefined */
export const sceneryName = (map: number, tile: number): string | undefined =>
  sceneryOf(map, tile) ?? (tile === TILE.GREEN ? (groundOf(map) === '秋の森' ? '紅葉の木' : '針葉樹') : undefined);

/** 模様の点。[x, y, 幅, 高さ, 明るいほうの色か]。マスの半分には何も描かず、残りに3通りを散らす */
type Dot = [number, number, number, number, boolean?];
const tuft = (x: number, y: number): Dot[] => [[x, y, 1, 3], [x + 2, y - 1, 1, 4], [x + 4, y, 1, 3]];
const MARKS: Record<(typeof KINDS)[GroundKind]['marks'], Dot[][]> = {
  grass: [[...tuft(6, 9), ...tuft(20, 22)], [...tuft(22, 7), [9, 23, 2, 1, true], [8, 24, 4, 1, true]], [...tuft(11, 19), [23, 10, 2, 2, true]]],
  // 落ち葉
  leaf: [
    [[7, 8, 3, 1], [8, 9, 2, 1], [22, 21, 2, 1, true], [23, 22, 2, 1, true]],
    [[21, 8, 2, 1, true], [20, 9, 2, 1, true], [9, 22, 3, 1], [9, 23, 2, 1]],
    [[13, 14, 2, 1], [12, 15, 3, 1], [24, 25, 2, 1, true], [6, 25, 2, 1], [7, 26, 2, 1]],
  ],
  pebble: [[[7, 8, 2, 1], [22, 20, 2, 1], [15, 26, 1, 1]], [[21, 8, 3, 1], [21, 7, 2, 1, true], [8, 21, 1, 1]], [[12, 13, 1, 1], [24, 25, 2, 1], [6, 25, 2, 1]]],
  ripple: [[[5, 9, 6, 1], [11, 8, 5, 1], [16, 9, 4, 1]], [[13, 22, 5, 1], [18, 21, 6, 1], [24, 22, 3, 1]], [[7, 20, 5, 1], [12, 19, 5, 1], [20, 8, 6, 1]]],
  crack: [[[7, 7, 3, 1], [10, 8, 1, 3], [11, 11, 4, 1], [15, 12, 1, 3]], [[20, 19, 1, 4], [21, 23, 4, 1], [18, 18, 2, 1]], [[8, 23, 2, 2], [22, 9, 3, 2], [22, 8, 2, 1, true]]],
  slab: [[[1, 16, 30, 1], [16, 1, 1, 15], [1, 17, 30, 1, true]], [[1, 16, 30, 1], [10, 17, 1, 14], [1, 17, 9, 1, true]], [[21, 1, 1, 30], [22, 1, 1, 30, true]]],
  puff: [[[6, 11, 10, 2], [9, 9, 5, 2]], [[16, 21, 11, 2], [19, 19, 5, 2]], [[5, 23, 7, 2], [20, 8, 7, 2]]],
};

/** 地面だけのマスを、模様なしと3通りの模様で横に4つ並べた絵 */
function paintGround(kind: GroundKind): HTMLCanvasElement {
  const { colors: [base, line, dark, light], marks } = KINDS[kind];
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 32 * 4; c.height = 32;
  for (let i = 0; i < 4; i++) {
    g.fillStyle = line; g.fillRect(i * 32, 0, 32, 32);
    g.fillStyle = base; g.fillRect(i * 32 + 1, 1, 30, 30);
    for (const [x, y, w, h, bright] of i ? MARKS[marks][i - 1] : []) { g.fillStyle = bright ? light : dark; g.fillRect(i * 32 + x, y, w, h); }
  }
  return c;
}

type RGB = [number, number, number];
/** 全面の地形の塗り替え。[元の色, 落ち着いた色]。海は元の色のまま使う */
const REPAINT: Partial<Record<number, [RGB, RGB][]>> = {
  [TILE.POISON]: [[[189, 0, 189], [128, 98, 146]], [[255, 128, 255], [186, 160, 200]], [[55, 55, 55], [88, 64, 102]]],
  [TILE.OIL]: [[[19, 105, 168], [82, 76, 72]], [[26, 179, 217], [148, 150, 164]], [[55, 55, 55], [52, 47, 45]]],
  [TILE.FIRE]: [[[196, 0, 0], [196, 84, 46]], [[255, 128, 64], [250, 190, 98]], [[55, 55, 55], [130, 48, 32]]],
};

/** back.gif で使っている色のすべて。back.gif を描き変えたら、ここも直す */
const BACK_COLORS = new Set([
  0xffffff, 0xcadbff, 0xc0c0c0, 0x808080, 0x5f5f5f, 0x373737, 0x77bbff, 0x4000ff, 0x0080ff, 0x0000c4, 0x1369a8, 0x1ab3d9,
  0x00ff80, 0x00a000, 0xe1d817, 0x808000, 0xff8040, 0xc40000, 0xa00000, 0xff7575, 0xffe6e6, 0xbd00bd, 0xff00ff, 0xff80ff,
]);
/** 読み取った色が、back.gif の色と過不足なく同じか。指紋対策で、本物と違う色を返すブラウザがある */
function isIntact(d: Uint8ClampedArray): boolean {
  const found = new Set<number>();
  for (let i = 0; i < d.length; i += 4) {
    const color = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    if (d[i + 3] !== 255 || !BACK_COLORS.has(color)) return false;
    found.add(color);
  }
  return found.size === BACK_COLORS.size;
}

/** 地形の絵から、物の周りの白い地面とマスの線を抜く。水や沼など全面の絵は、線だけをその色になじませる。色を正しく読み取れなければ null */
function cutTiles(): ImageData | null {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!;
  c.width = IMG.back.width; c.height = IMG.back.height;
  g.drawImage(IMG.back, 0, 0);
  const all = g.getImageData(0, 0, c.width, c.height);
  if (!isIntact(all.data)) return null;
  for (const n of Object.values(TILE)) {
    const im = cell(all, n), d = im.data;
    const flat = ([TILE.AQUA, TILE.BLUE, TILE.ICE, TILE.POISON, TILE.OIL, TILE.FIRE, TILE.SKY] as number[]).includes(n);
    const at = (x: number, y: number): number => (y * 32 + x) * 4;
    const isEdge = (x: number, y: number): boolean => x === 0 || y === 0 || x === 31 || y === 31;
    const paint = REPAINT[n];
    if (paint) for (let i = 0; i < d.length; i += 4) {
      const to = paint.find(([[r, gr, b]]) => d[i] === r && d[i + 1] === gr && d[i + 2] === b)?.[1];
      if (to) d.set(to, i);
    }
    if (flat) {
      if (n === TILE.SKY) continue;
      // 模様を拾わないように、内側で一番多い色を少し暗くして線にする
      const count = new Map<string, number>();
      for (let y = 1; y < 31; y++) for (let x = 1; x < 31; x++) { const k = d.slice(at(x, y), at(x, y) + 3).join(); count.set(k, (count.get(k) ?? 0) + 1); }
      const main = [...count].sort((a, b) => b[1] - a[1])[0][0].split(',').map((v) => Math.round(Number(v) * 0.86));
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (isEdge(x, y)) d.set(main, at(x, y));
    } else {
      const todo: [number, number][] = [];
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (isEdge(x, y)) d[at(x, y) + 3] = 0;
      for (let i = 1; i < 31; i++) todo.push([i, 1], [i, 30], [1, i], [30, i]);
      // 外側からつながった白だけを抜き、物の中の白は残す
      for (let p = todo.pop(); p; p = todo.pop()) {
        const [x, y] = p, i = at(x, y);
        if (isEdge(x, y) || d[i + 3] === 0 || d[i] !== 255 || d[i + 1] !== 255 || d[i + 2] !== 255) continue;
        d[i + 3] = 0;
        todo.push([x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]);
      }
    }
    for (let y = 0; y < 32; y++) all.data.set(d.subarray(y * 128, y * 128 + 128), offset(all, n, y));
  }
  return all;
}
/** n 番目のマスの y 行目が始まる位置 */
const offset = (im: ImageData, n: number, y: number): number => ((Math.floor(n / 15) * 32 + y) * im.width + (n % 15) * 32) * 4;
/** n 番目のマスの写し */
function cell(from: ImageData, n: number): ImageData {
  const im = new ImageData(32, 32);
  for (let y = 0; y < 32; y++) im.data.set(from.data.subarray(offset(from, n, y), offset(from, n, y) + 128), y * 128);
  return im;
}
function toCanvas(im: ImageData): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  c.getContext('2d')!.putImageData(im, 0, 0);
  return c;
}

/** 紅葉の [左の明るい葉, 右の濃い葉]。赤・橙・黄をマスごとに混ぜる */
const AUTUMN: [RGB, RGB][] = [
  [[240, 112, 80], [184, 48, 40]], [[255, 168, 72], [212, 100, 28]], [[250, 212, 84], [208, 152, 32]],
];
/** 元の針葉樹を、紅葉の色に塗り替えて横に並べた絵 */
function paintAutumn(from: ImageData): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 32 * AUTUMN.length; c.height = 32;
  AUTUMN.forEach(([light, dark], n) => {
    const im = cell(from, TILE.GREEN), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const leaf = d[i + 1] > d[i], bright = leaf ? d[i + 1] > 200 : d[i] > 200;
      d.set(leaf ? (bright ? light : dark) : bright ? [160, 112, 76] : [104, 64, 40], i);
    }
    g.putImageData(im, n * 32, 0);
  });
  return c;
}

/** 地形の絵。色を正しく読み取れないブラウザでは、元の絵をそのまま使い、紅葉はなし */
let tiles: { image: CanvasImageSource; autumn: HTMLCanvasElement | null } | null = null;
function makeTiles(): NonNullable<typeof tiles> {
  const cut = cutTiles();
  return cut ? { image: toCanvas(cut), autumn: paintAutumn(cut) } : { image: IMG.back, autumn: null };
}
const grounds = new Map<GroundKind, HTMLCanvasElement>();

/** 戦場の1マス。ステージの地面の上に、地形の絵を重ねる。(x, y) はマスの番号 */
export function drawTile(g: G, map: number, tile: number, x: number, y: number, px = x * 32, py = y * 32): void {
  const kind = groundOf(map);
  let ground = grounds.get(kind);
  if (!ground) grounds.set(kind, (ground = paintGround(kind)));
  tiles ??= makeTiles();
  // 同じ場所にはいつも同じ模様が出る
  const h = ((x * 73856093) ^ (y * 19349663)) >>> 0, i = Math.max(0, ((h >>> 3) % 6) - 2);
  g.drawImage(ground, i * 32, 0, 32, 32, px, py, 32, 32);
  const scenery = sceneryOf(map, tile);
  if (scenery) g.drawImage(sceneryImage(scenery), px, py);
  else if (tile === TILE.GREEN && kind === '秋の森' && tiles.autumn) g.drawImage(tiles.autumn, ((h >>> 9) % AUTUMN.length) * 32, 0, 32, 32, px, py, 32, 32);
  else if (tile !== TILE.WHITE) sprite(g, tiles.image, tile, px, py);
}
