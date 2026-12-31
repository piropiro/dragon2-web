/** 壁の種類。黒壁は元の絵（back.gif）を使い、ほかはここで描く */
export type BlockKind = '石積みの壁' | '砂の壁' | '氷の壁' | '溶岩の壁' | 'ひび割れた壁' | '苔むした壁';

/** 上・左・右の面の色 */
type Faces = readonly [string, string, string];
interface Block {
  faces: Faces;
  /** 模様の色と、模様を付ける場所。u は面の左端から、v は面の上端からの距離（どちらも 0〜14）。side は 1 が左、2 が右。省くと無地 */
  marks?: Faces;
  at?(u: number, v: number, side: number): boolean;
}

/** 溶岩のひび割れ。行ごとの [左端, 幅] */
const CRACK: Record<number, [number, number]> = { 0: [3, 1], 1: [3, 1], 2: [3, 2], 3: [4, 1], 4: [4, 3], 5: [6, 1], 6: [6, 1], 7: [6, 4], 8: [9, 1], 9: [9, 1], 10: [9, 3], 11: [11, 1], 12: [11, 1], 13: [11, 1], 14: [11, 1] };
/** 苔の垂れる長さ */
const MOSS = [3, 4, 4, 2, 2, 3, 5, 6, 4, 2, 3, 3, 5, 4, 2];

const BLOCKS: Record<BlockKind, Block> = {
  // 大きさの違う石を、3段に積む
  石積みの壁: {
    faces: ['rgb(184,184,184)', 'rgb(202,202,202)', 'rgb(138,138,138)'], marks: ['', 'rgb(168,168,168)', 'rgb(110,110,110)'],
    at: (u, v) => v === 5 || v === 10 || (v < 5 ? u === 8 : v < 10 ? u === 4 || u === 11 : u === 6),
  },
  砂の壁: {
    faces: ['rgb(232,204,136)', 'rgb(248,226,166)', 'rgb(184,146,80)'], marks: ['', 'rgb(222,190,120)', 'rgb(154,118,58)'],
    at: (u, v) => v === 7 || u === (v < 7 ? 5 : 10),
  },
  氷の壁: {
    faces: ['rgb(208,240,255)', 'rgb(96,172,236)', 'rgb(32,84,164)'], marks: ['', 'rgb(200,232,255)', 'rgb(96,152,220)'],
    at: (u, v) => u + v === 9 || u + v === 10 || u + v === 13,
  },
  溶岩の壁: { faces: ['rgb(104,68,64)', 'rgb(128,88,80)', 'rgb(64,36,36)'] },
  ひび割れた壁: {
    faces: ['rgb(104,68,64)', 'rgb(128,88,80)', 'rgb(64,36,36)'], marks: ['', 'rgb(255,144,48)', 'rgb(232,88,24)'],
    at: (u, v, side) => { const c = CRACK[v], x = side === 1 ? u : 14 - u; return !!c && x >= c[0] && x < c[0] + c[1]; },
  },
  苔むした壁: {
    faces: ['rgb(120,168,72)', 'rgb(152,152,136)', 'rgb(84,84,72)'], marks: ['', 'rgb(144,192,88)', 'rgb(80,120,44)'],
    at: (u, v) => v < MOSS[u],
  },
};

export const isBlock = (kind: string): kind is BlockKind => kind in BLOCKS;

/** 元の黒壁と同じ形の立方体を、32×32 に描く */
export function paintBlock(g: CanvasRenderingContext2D, kind: BlockKind): void {
  const { faces, marks = faces, at } = BLOCKS[kind];
  for (let x = 1; x <= 30; x++) {
    const side = x <= 15 ? 1 : 2, u = side === 1 ? x - 1 : x - 16, depth = side === 1 ? u : 14 - u; // depth は手前の角ほど大きい
    const top = 8 - (depth >> 1), front = 9 + (depth >> 1);
    g.fillStyle = faces[0]; g.fillRect(x, top, 1, front - top);
    for (let v = 0; v < 15; v++) { g.fillStyle = (at?.(u, v, side) ? marks : faces)[side]; g.fillRect(x, front + v, 1, 1); }
  }
}
