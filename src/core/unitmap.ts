import type { Point } from './types';

/**
 * マップの層を持つクラス（mine/UnitMap.java）。
 * V.get(page, sheet, x, y)
 *   page : 0 地形 / 1 移動・攻撃範囲 / 2 ユニット / 3 行動済みなどの札 / 4 カーソル / 5 状態異常
 *   sheet: 0 表示用 / 1 計算用 / 2 移動コスト / 3 距離
 */
export const OUT = 65535;

export class UnitMap {
  private map: number[][][][];
  constructor(readonly pages: number, readonly w: number, readonly h: number) {
    this.map = Array.from({ length: pages }, () =>
      Array.from({ length: 4 }, () => Array.from({ length: w }, () => new Array<number>(h).fill(0))));
  }
  private inside(x: number, y: number): boolean { return x >= 0 && x < this.w && y >= 0 && y < this.h; }

  get(p: number, t: number, x: number, y: number): number {
    return this.inside(x, y) ? this.map[p][t][x][y] : OUT;
  }
  set(p: number, t: number, x: number, y: number, v: number): void {
    if (this.inside(x, y)) this.map[p][t][x][y] = v;
  }
  /** rows[y][x] を流し込む */
  load(p: number, t: number, rows: number[][]): void {
    this.each((x, y) => this.set(p, t, x, y, rows[y]?.[x] ?? 0));
  }
  each(f: (x: number, y: number) => void): void {
    for (let x = 0; x < this.w; x++) for (let y = 0; y < this.h; y++) f(x, y);
  }
  clear(p: number, t: number, v = 0): void { this.each((x, y) => this.set(p, t, x, y, v)); }
  copy(p: number, t: number, p2: number, t2: number): void {
    this.each((x, y) => this.set(p2, t2, x, y, this.map[p][t][x][y]));
  }
  /** 値が from のマスだけ、コピー先に to を書く */
  replace(p: number, t: number, from: number, p2: number, t2: number, to: number): void {
    this.each((x, y) => { if (this.map[p][t][x][y] === from) this.set(p2, t2, x, y, to); });
  }
  /** 値が from なら a、違えば b を書く */
  select(p: number, t: number, from: number, p2: number, t2: number, a: number, b: number): void {
    this.each((x, y) => this.set(p2, t2, x, y, this.map[p][t][x][y] === from ? a : b));
  }
  /** 表引きで変換する。表にない値はそのまま */
  table(p: number, t: number, p2: number, t2: number, tbl: number[]): void {
    this.each((x, y) => {
      const v = this.map[p][t][x][y];
      if (v < tbl.length) this.set(p2, t2, x, y, tbl[v]);
    });
  }
  fillRect(p: number, t: number, x: number, y: number, w: number, h: number, v: number): void {
    for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) this.set(p, t, i, j, v);
  }
  fillDia(p: number, t: number, x: number, y: number, r: number, v: number): void {
    for (let i = 0; i <= r; i++) for (let j = i - r; j <= r - i; j++) {
      this.set(p, t, x + j, y - i, v);
      this.set(p, t, x + j, y + i, v);
    }
  }
  drawDia(p: number, t: number, x: number, y: number, r: number, v: number): void {
    for (let i = 0; i <= r; i++) {
      const j = r - i;
      this.set(p, t, x + i, y - j, v); this.set(p, t, x + i, y + j, v);
      this.set(p, t, x - i, y - j, v); this.set(p, t, x - i, y + j, v);
    }
  }
  /** sheet 2 のコストを使い、(x,y) からの距離を sheet 3 に書く（上限 max） */
  distance(p: number, x: number, y: number, max: number): void {
    this.clear(p, 3, OUT);
    const queue: Point[] = [];
    const visit = (i: number, j: number, base: number): void => {
      if (!this.inside(i, j)) return;
      const d = base + this.map[p][2][i][j];
      if (d > max || this.map[p][3][i][j] <= d) return;
      this.map[p][3][i][j] = d;
      if (d !== max) queue.push({ x: i, y: j });
    };
    visit(x, y, 0);
    for (let k = 0; k < queue.length; k++) {
      const q = queue[k];
      const d = this.map[p][3][q.x][q.y];
      visit(q.x - 1, q.y, d); visit(q.x + 1, q.y, d);
      visit(q.x, q.y - 1, d); visit(q.x, q.y + 1, d);
    }
  }
  /** 距離が小さくなる隣のマス（mine/UnitSub.java の moveS）。なければ null */
  downhill(p: number, x: number, y: number): Point | null {
    let best = this.get(p, 3, x, y);
    let to: Point | null = null;
    for (const [i, j] of [[x, y - 1], [x, y + 1], [x - 1, y], [x + 1, y]]) {
      const v = this.get(p, 3, i, j);
      if (best > v) { best = v; to = { x: i, y: j }; }
    }
    return to;
  }
  /** 0 以外のマスを囲む範囲 */
  box(p: number, t: number): { x: number; y: number; w: number; h: number } {
    let x0 = this.w, y0 = this.h, x1 = 0, y1 = 0;
    this.each((x, y) => {
      if (this.map[p][t][x][y] !== 0) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
    });
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
}
