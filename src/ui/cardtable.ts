import { Body, Point, idiv, mid } from '../core/types';
import { Card, CardGame, HAND } from '../core/card';
import { IMG, sprite } from './assets';

type G = CanvasRenderingContext2D;
/** 札の絵: 0 白地 / 1 枠 / 2,3 裏 / 4,5 表 / 6 ×2 ボタン */
const EMPTY = -1, WHITE = 0, EDGE = 1, BACK = 2, FACE = 4, DOUBLE = 6;
const CELL = 32, W = 11, H = 13;
/** 画面の中で台が占める範囲（マス単位） */
export const TABLE = { x: 4, y: 1, w: W, h: H };
/** 台の中の場所（マス単位） */
const HAND_X = 2, BLUE_Y = 8, RED_Y = 4, BUTTON: Point = { x: 3, y: 10 };
/** 効果アニメの番号（AnimePanel.java） */
const FLIP_BLUE = -5, CLOSE_BLUE = -4, FLIP_RED = -3, CLOSE_RED = -2;

/** 台の上の札。x, y は台の左上からのピクセル */
interface Piece { card: Card; x: number; y: number; shown: boolean; fade: number }
interface Host { sleep(ms: number): Promise<void>; setAnime(type: number, n: number, from: Point, to: Point): Promise<void> }

/** カードバトルの台の表示と動き（CardPanel.java） */
export class CardTable {
  readonly rule: CardGame;
  private tiles = Array.from({ length: H }, () => new Array<number>(W).fill(EMPTY));
  private blue: Piece[];
  private red: Piece[];
  private faces: { img: number; p: Point }[] = [];
  private flyer: Point | null = null;

  constructor(private ba: Body, private bb: Body, private host: Host) {
    this.rule = new CardGame(ba, bb);
    const lay = (cards: Card[], y: number): Piece[] => cards.map((card, i) => ({ card, x: (HAND_X + i) * CELL, y: y * CELL, shown: false, fade: 0 }));
    this.blue = lay(this.rule.blue, BLUE_Y);
    this.red = lay(this.rule.red, RED_Y);
  }

  // ---- カーソルの場所（画面のマス） ----
  clamp(p: Point): Point { return { x: mid(TABLE.x, p.x, TABLE.x + W - 1), y: mid(TABLE.y, p.y, TABLE.y + H - 1) }; }
  /** 手札の番号。手札の上でなければ -1 */
  handAt(p: Point): number {
    const i = p.x - TABLE.x - HAND_X;
    return p.y === TABLE.y + BLUE_Y && i >= 0 && i < HAND ? i : -1;
  }
  handCell(i: number): Point { return { x: TABLE.x + HAND_X + i, y: TABLE.y + BLUE_Y }; }
  isDouble(p: Point): boolean { return !!this.rule.pair() && p.x === TABLE.x + BUTTON.x && p.y === TABLE.y + BUTTON.y; }

  // ---- 動き ----
  private effect(n: number, x: number, y: number): Promise<void> { const p = { x: TABLE.x + x, y: TABLE.y + y }; return this.host.setAnime(1, n, p, p); }
  private async slide(moves: [Piece, number, number][], steps = 20): Promise<void> {
    const from = moves.map(([c]) => ({ x: c.x, y: c.y }));
    for (let k = 1; k <= steps; k++) {
      moves.forEach(([c, x, y], i) => { c.x = from[i].x + idiv((x - from[i].x) * k, steps); c.y = from[i].y + idiv((y - from[i].y) * k, steps); });
      await this.host.sleep(15);
    }
  }
  /** 上下に割れて消える */
  private async vanish(list: Piece[]): Promise<void> {
    for (let k = 1; k <= 20; k++) { for (const c of list) c.fade = k; await this.host.sleep(40); }
    for (const c of list) { c.card.state = 'none'; c.shown = false; }
  }
  private async openFoe(): Promise<void> {
    const i = this.rule.openFoe();
    if (i !== null) await this.effect(FLIP_RED, HAND_X + i, RED_Y);
  }

  /** 台を組み立てて札を配り、敵が3枚開くまで */
  async show(): Promise<void> {
    const edge: Point[] = [];
    for (let x = 0; x < W; x++) edge.push({ x, y: 0 });
    for (let y = 1; y < H; y++) edge.push({ x: W - 1, y });
    for (let x = W - 2; x >= 0; x--) edge.push({ x, y: H - 1 });
    for (let y = H - 2; y >= 1; y--) edge.push({ x: 0, y });
    let from = edge[0];
    for (const p of edge) {
      for (let k = 1; k <= 3; k++) { this.flyer = { x: (from.x + ((p.x - from.x) * k) / 3) * CELL, y: (from.y + ((p.y - from.y) * k) / 3) * CELL }; await this.host.sleep(8); }
      this.tiles[p.y][p.x] = EDGE;
      from = p;
    }
    this.flyer = null;
    for (let y = 1; y < H - 1; y++) { this.tiles[y].fill(WHITE, 1, W - 1); await this.host.sleep(50); }
    this.faces.push({ img: this.ba.img, p: { x: 5, y: 10 } });
    await this.host.sleep(100);
    this.faces.push({ img: this.bb.img, p: { x: 5, y: 2 } });
    await this.host.sleep(100);
    for (const c of [...this.red].reverse()) { c.shown = true; await this.host.sleep(60); }
    for (const c of this.blue) { c.shown = true; await this.host.sleep(60); }
    for (let k = 0; k < 3; k++) { await this.openFoe(); await this.host.sleep(150); }
  }
  async open(i: number): Promise<void> {
    this.rule.open(i);
    await this.effect(FLIP_BLUE, HAND_X + i, BLUE_Y);
    await this.updateDouble();
  }
  private async updateDouble(): Promise<void> {
    const row = this.tiles[BUTTON.y], on = !!this.rule.pair();
    if (on === (row[BUTTON.x] === DOUBLE)) return;
    row[BUTTON.x] = on ? DOUBLE : WHITE;
    if (on) await this.effect(FLIP_BLUE, BUTTON.x, BUTTON.y);
  }
  async merge(): Promise<void> {
    const pair = this.rule.pair();
    if (!pair) return;
    const [a, b] = pair.map((i) => this.blue[i]), home = { x: a.x, y: a.y }, x = BUTTON.x * CELL, y = BUTTON.y * CELL;
    await this.slide([[a, x, y], [b, x, y]]);
    await this.host.sleep(100);
    this.rule.merge(pair);
    this.tiles[BUTTON.y][BUTTON.x] = WHITE;
    await this.effect(FLIP_BLUE, BUTTON.x, BUTTON.y);
    await this.slide([[a, home.x, home.y]]);
    await this.updateDouble();
  }
  async duel(i: number): Promise<void> {
    const { wins, losses } = this.rule, { foe, result } = this.rule.duel(i);
    const a = this.blue[i], b = this.red[foe], y = 6 * CELL;
    // ぶつかるまでは2枚とも表のまま見せる
    const end = [a.card.state, b.card.state] as const;
    a.card.state = b.card.state = 'open';
    await this.slide([[a, 3 * CELL, y], [b, 7 * CELL, y]]);
    await this.host.sleep(500);
    await this.slide([[a, 6 * CELL, y], [b, 4 * CELL, y]]);
    [a.card.state, b.card.state] = end;
    if (result === 'draw') await this.vanish([a, b]);
    else {
      const [winner, loser] = result === 'win' ? [a, b] : [b, a], x = result === 'win' ? 6 : 4;
      winner.card.state = 'open';
      await this.vanish([loser]);
      const p = { x: TABLE.x + x, y: TABLE.y + 6 };
      await this.host.setAnime(-5, 4, p, p);
      await this.host.sleep(400);
      winner.card.state = 'won';
      await this.effect(result === 'win' ? CLOSE_BLUE : CLOSE_RED, x, 6);
      // 勝った札は、勝ち数としてそれぞれの顔の横に並べる
      await this.slide([[winner, (result === 'win' ? 6 + wins : 4 - losses) * CELL, (result === 'win' ? 10 : 2) * CELL]]);
      await this.host.sleep(200);
    }
    if (this.rule.outcome !== null) return;
    await this.openFoe();
    await this.updateDouble();
  }
  /** 台を上から片付ける */
  async hide(): Promise<void> {
    for (const c of [...this.blue, ...this.red]) c.shown = false;
    for (let y = 0; y < H; y++) {
      this.tiles[y].fill(EMPTY);
      this.tiles[y + 1]?.fill(EDGE);
      this.faces = this.faces.filter((f) => f.p.y > y + 1);
      await this.host.sleep(60);
    }
  }

  // ---- 描画 ----
  draw(g: G, cursor: Point | null): void {
    g.save();
    g.translate(TABLE.x * CELL, TABLE.y * CELL);
    this.tiles.forEach((row, y) => row.forEach((n, x) => { if (n !== EMPTY) this.tile(g, n, x * CELL, y * CELL); }));
    for (const f of this.faces) sprite(g, IMG.chara, f.img, f.p.x * CELL, f.p.y * CELL);
    if (cursor) sprite(g, IMG.waku, 31, (cursor.x - TABLE.x) * CELL, (cursor.y - TABLE.y) * CELL);
    for (const c of [...this.blue, ...this.red].filter((p) => p.shown).sort((a, b) => Number(a.card.state === 'open') - Number(b.card.state === 'open'))) this.piece(g, c);
    if (this.flyer) this.tile(g, BACK, this.flyer.x, this.flyer.y, 1);
    if (cursor && this.handAt(cursor) >= 0) sprite(g, IMG.waku, 31, (cursor.x - TABLE.x) * CELL, (cursor.y - TABLE.y) * CELL);
    g.restore();
  }
  private tile(g: G, n: number, x: number, y: number, inset = 0): void {
    const s = CELL - inset * 2;
    g.drawImage(IMG.card, n * CELL + inset, inset, s, s, x + inset, y + inset, s, s);
  }
  private piece(g: G, { card, x, y, fade }: Piece): void {
    const color = card.red ? 1 : 0;
    if (card.state === 'closed' || card.state === 'won') this.tile(g, BACK + color, x, y, 1);
    if (card.state === 'open') {
      this.tile(g, FACE + color, x, y, 1);
      const d = String(card.n);
      [...d].forEach((c, i) => g.drawImage(IMG.num, Number(c) * 10, 0, 10, 12, x + (d.length === 1 ? 11 : 6 + 9 * i), y + 10, 10, 12));
    }
    if (card.state === 'lost') {
      const sx = (FACE + color) * CELL + 1, dir = card.red ? -1 : 1;
      g.globalAlpha = (20 - fade) / 20;
      g.drawImage(IMG.card, sx, 1, 30, 15, x + 1 + fade * 3 * dir, y + 1, 30, 15);
      g.drawImage(IMG.card, sx, 16, 30, 15, x + 1 + fade * dir, y + 16, 30, 15);
      g.globalAlpha = 1;
    }
  }
}
