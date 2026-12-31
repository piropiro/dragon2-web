import { Point, mid } from '../core/types';
import { ctx } from '../core/context';
import { IMG, sprite } from './assets';
import type { Game } from './game';
import { drawTile } from './ground';
import { SKILL_TABS, TAB_COLS, skillTabAt } from './modes';
import type { Panel } from './panels';

type G = CanvasRenderingContext2D;
const canvas = (w: number, h: number): [HTMLCanvasElement, G] => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
};

const CELL = 32;
/** 小さい画面のキャンプと技リストの寸法。編成5行の下に、倉庫を横に2つ並べる。真ん中の1列は空ける */
const HEAD = 18, CAMP_W = 13 * CELL, STORE_Y = HEAD * 2 + 5 * CELL, CAMP_H = STORE_Y + 7 * CELL;
/** 小さい画面の技リストで、タブの高さ。指で押せる大きさにする */
const TAB_H = 44;

/** マップと情報パネルの描画。小さい画面ではパネルを下の専用欄に出す */
export class View {
  compact = false;
  /** 映している範囲（元の 640×480 の座標。小さい画面のキャンプだけは専用の座標） */
  rect = { x: 0, y: 0, w: 640, h: 480 };
  static readonly INFO_W = 328;
  private base = canvas(640, 480);
  private packed = canvas(CAMP_W, CAMP_H);
  private up = canvas(640, 480);
  private followed: object | null = null;

  constructor(private game: Game, readonly main: HTMLCanvasElement, readonly info: HTMLCanvasElement) {}

  get infoH(): number { return this.game.scene === 'battle' ? 184 : 132; }
  private get isPacked(): boolean { return this.compact && (this.game.scene === 'camp' || this.game.scene === 'skills'); }
  /** 小さい画面で、編成の1行目を描く高さ */
  private get rowsY(): number { return this.game.scene === 'skills' ? TAB_H : HEAD; }

  /** 使える大きさから映す範囲を決め、表示サイズ（CSS px）を返す */
  layout(availW: number, availH: number): { w: number; h: number } {
    const { scene, area: a } = this.game;
    let r = { x: 0, y: 0, w: 640, h: 480 };
    if (this.isPacked) r = { x: 0, y: 0, w: CAMP_W, h: CAMP_H };
    else if (this.compact && scene === 'battle') r = { x: a.x * CELL, y: a.y * CELL, w: a.w * CELL, h: a.h * CELL };
    let s = Math.min(availW / r.w, availH / r.h);
    if (!this.compact) s = Math.min(s, 2.5);
    // 1マスが指で押せないほど小さくなるなら、一部だけを映して動かす
    if (this.compact && scene === 'battle' && !this.game.cards && s * CELL < 28) {
      s = Math.min(34, Math.max(28, availW / 12)) / CELL;
      r.w = Math.min(r.w, availW / s);
      r.h = Math.min(r.h, availH / s);
    }
    this.rect = r;
    this.followed = null;
    return { w: Math.floor(r.w * s), h: Math.floor(r.h * s) };
  }
  get canScroll(): boolean {
    const a = this.game.area;
    return this.compact && this.game.scene === 'battle' && (this.rect.w < a.w * CELL - 1 || this.rect.h < a.h * CELL - 1);
  }
  private moveTo(x: number, y: number): void {
    const a = this.game.area, r = this.rect;
    r.x = mid(a.x * CELL, x, (a.x + a.w) * CELL - r.w);
    r.y = mid(a.y * CELL, y, (a.y + a.h) * CELL - r.h);
  }
  /** 指でずらす。引数は CSS px */
  scroll(dx: number, dy: number): void {
    if (!this.canScroll) return;
    const s = this.rect.w / this.main.clientWidth;
    this.moveTo(this.rect.x - dx * s, this.rect.y - dy * s);
  }
  /** 注目する場所が端に近づいたら映す範囲を動かす */
  private follow(): void {
    const f = this.game.focus;
    if (!this.canScroll || this.followed === f) return;
    this.followed = f;
    const r = this.rect, m = 2 * CELL, x = f.x * CELL, y = f.y * CELL;
    this.moveTo(mid(x + CELL + m - r.w, r.x, x - m), mid(y + CELL + m - r.h, r.y, y - m));
  }

  /** 画面上の割合 (0〜1) からマスを求める。マスのない場所なら null */
  cellAt(u: number, v: number): Point | null {
    const px = this.rect.x + u * this.rect.w, py = this.rect.y + v * this.rect.h;
    if (!this.isPacked) return { x: mid(0, Math.floor(px / CELL), 19), y: mid(0, Math.floor(py / CELL), 14) };
    const i = mid(0, Math.floor(px / CELL), 12);
    if (this.game.scene === 'skills') {
      const k = Math.floor((py - TAB_H) / CELL);
      return k < 0 ? { x: 1 + i, y: 0 } : k < 5 ? { x: 1 + i, y: 1 + 3 * k } : null;
    }
    if (py >= HEAD && py < HEAD + 5 * CELL) return { x: 1 + i, y: 1 + 3 * Math.floor((py - HEAD) / CELL) };
    if (py < STORE_Y || i === 6) return null;
    const j = mid(0, Math.floor((py - STORE_Y) / CELL), 6);
    return { x: 14 + (i % 7), y: 1 + j * 2 + (i > 6 ? 1 : 0) };
  }
  /** 小さい画面のキャンプ: 元の画面からマスを並べ直す */
  private pack(): void {
    const g = this.packed[1], src = this.base[0];
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#1b2340';
    g.fillRect(0, 0, CAMP_W, CAMP_H);
    const put = (x: number, y: number, dx: number, dy: number): void => g.drawImage(src, x * CELL, y * CELL, CELL, CELL, dx, dy, CELL, CELL);
    for (let k = 0; k < 5; k++) for (let i = 0; i < 13; i++) put(1 + i, 1 + 3 * k, i * CELL, this.rowsY + k * CELL);
    if (this.game.scene === 'skills') return;
    for (let y = 1; y <= 14; y++) for (let i = 0; i < 6; i++) put(14 + i, y, (i + (y % 2 ? 0 : 7)) * CELL, STORE_Y + ((y - 1) >> 1) * CELL);
  }
  /** 小さい画面のキャンプで、マスを描く場所 */
  private packedAt({ x, y }: Point): Point | null {
    if (x >= 14) return y >= 1 ? { x: (x - 14 + (y % 2 ? 0 : 7)) * CELL, y: STORE_Y + ((y - 1) >> 1) * CELL } : null;
    return x >= 1 && y % 3 === 1 ? { x: (x - 1) * CELL, y: this.rowsY + ((y - 1) / 3) * CELL } : null;
  }
  /** 掴んでいるものを、影を付けて浮かせて描く。描いた場所の左上を返す */
  private drawHeld(): Point | null {
    const held = this.game.scene === 'title' ? null : this.game.mode.lifted;
    if (!held) return null;
    const cell = held.ghost ?? this.game.cursor, p = this.isPacked ? this.packedAt(cell) : { x: cell.x * CELL, y: cell.y * CELL };
    if (!p) return null;
    const g = (this.isPacked ? this.packed : this.base)[1];
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.beginPath();
    g.ellipse(p.x + CELL / 2, p.y + CELL - 4, 12, 4, 0, 0, Math.PI * 2);
    g.fill();
    // 置いてあるものの上では、下のものが見えるように高く浮かせる
    const y = Math.max(0, p.y - (held.ghost ? 8 : 16));
    // 絵の周りの薄い枠線は除く
    sprite(g, IMG.chara, held.img, p.x, y, 1);
    return { x: p.x, y };
  }
  private fit(c: HTMLCanvasElement): number {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return w;
  }

  draw(): void {
    const game = this.game, r = this.rect;
    this.follow();
    this.drawMap();
    if (this.isPacked) this.pack();
    const held = this.drawHeld();
    const s = this.fit(this.main) / r.w;
    const g = this.main.getContext('2d')!;
    // ドット絵は整数倍に拡大してから縮め、にじみとムラを防ぐ
    const k = Math.max(1, Math.ceil(s));
    const [uc, ug] = this.up;
    const uw = Math.round(r.w * k), uh = Math.round(r.h * k);
    if (uc.width !== uw || uc.height !== uh) { uc.width = uw; uc.height = uh; }
    ug.imageSmoothingEnabled = false;
    ug.drawImage((this.isPacked ? this.packed : this.base)[0], r.x, r.y, r.w, r.h, 0, 0, uc.width, uc.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(uc, 0, 0, this.main.width, this.main.height);
    g.setTransform(s, 0, 0, s, -r.x * s, -r.y * s);
    g.imageSmoothingEnabled = false;

    if (game.scene === 'skills') this.drawTabs(g);
    if (this.isPacked && game.scene === 'camp') {
      g.fillStyle = '#fff';
      g.font = '12px "Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif';
      g.textBaseline = 'middle';
      g.fillText('レギュラー', 4, HEAD / 2 + 1);
      g.fillText('補欠', 7 * CELL + 4, HEAD / 2 + 1);
      g.fillText('倉庫', 4, STORE_Y - HEAD / 2 + 1);
      g.fillText('▼ 右下の赤枠はごみ箱', 7 * CELL + 4, STORE_Y - HEAD / 2 + 1);
      // 浮かせたものが見出しの文字に隠れないように、上から重ねる
      if (held) {
        g.imageSmoothingEnabled = true;
        g.drawImage(uc, held.x * k, held.y * k, CELL * k, CELL * k, held.x, held.y, CELL, CELL);
        g.imageSmoothingEnabled = false;
      }
    }
    if (game.scene !== 'title') {
      game.help.locate(game.cursor, false);
      if (!this.compact) {
        if (game.helpOn) this.panel(g, game.help);
        this.panel(g, game.sp2);
        this.panel(g, game.sp);
      }
      const center = (p: Panel, cy: number): void => { p.x = r.x + r.w / 2 - p.w / 2 - (this.compact ? 0 : 20); p.y = cy - p.h / 2; };
      center(game.message$, r.y + r.h / 2);
      this.panel(g, game.message$);
      game.large.layout(g);
      center(game.large, r.y + r.h / 2 - 40);
      this.panel(g, game.large);
      for (const p of [game.hp2, game.hp]) { p.x = mid(r.x, p.x, Math.max(r.x, r.x + r.w - p.w)); this.panel(g, p); }
      if (game.tag.visible) { game.tag.layout(g); this.panel(g, game.tag); }
    }
    if (game.white > 0) { g.fillStyle = `rgba(255,255,255,${game.white})`; g.fillRect(r.x, r.y, r.w, r.h); }
    if (this.compact) this.drawInfo();
  }

  /** 技リストのタブ。開いているほうを明るくする */
  private drawTabs(g: G): void {
    const { skillTab, cursor } = this.game, w = TAB_COLS * CELL, h = this.isPacked ? TAB_H : CELL, left = this.isPacked ? 0 : CELL;
    g.save();
    g.font = `${this.isPacked ? 16 : 14}px "Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    SKILL_TABS.forEach((label, i) => {
      const x = left + i * w, on = i === skillTab;
      g.fillStyle = on ? '#ffd84a' : '#3a4670';
      g.fillRect(x + 1, on ? 2 : 6, w - 2, h - (on ? 2 : 6));
      if (!this.compact && skillTabAt(cursor) === i) { g.strokeStyle = '#00f'; g.lineWidth = 2; g.strokeRect(x + 2, on ? 3 : 7, w - 4, h - (on ? 4 : 8)); }
      g.fillStyle = on ? '#1b2340' : '#fff';
      g.fillText(label, x + w / 2, h / 2 + 2);
    });
    g.restore();
  }

  private panel(g: G, p: Panel, x = p.x, y = p.y): void {
    if (!p.visible) return;
    g.save();
    g.translate(x, y);
    g.textBaseline = 'alphabetic';
    p.draw(g);
    g.restore();
  }

  private drawInfo(): void {
    const game = this.game, s = this.fit(this.info) / View.INFO_W;
    const g = this.info.getContext('2d')!;
    g.setTransform(s, 0, 0, s, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, View.INFO_W, this.infoH);
    if (game.scene === 'title') return;
    if (game.scene !== 'battle') {
      this.panel(g, game.sp, 2, 2);
      if (game.helpOn) { g.save(); g.translate(166, 2); game.help.drawNarrow(g); g.restore(); }
      return;
    }
    if (game.helpOn) this.panel(g, game.help, 20, 2);
    this.panel(g, game.sp, 2, 54);
    this.panel(g, game.sp2, 166, 54);
  }

  private drawMap(): void {
    const [, g] = this.base, V = ctx.V;
    g.imageSmoothingEnabled = false;
    if (this.game.scene === 'title') { g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 480); g.drawImage(IMG.title, 0, 0); return; }
    const lifted = this.game.mode.lifted?.ghost, battle = this.game.scene === 'battle';
    for (let x = 0; x < V.w; x++) for (let y = 0; y < V.h; y++) {
      const X = x * 32, Y = y * 32, v = (p: number) => V.get(p, 0, x, y);
      if (battle) drawTile(g, this.game.map, v(0), x, y); else sprite(g, IMG.back, v(0), X, Y);
      if (v(1)) sprite(g, IMG.waku, 15 + v(1), X, Y);
      if (v(2) && !(lifted?.x === x && lifted.y === y)) sprite(g, IMG.chara, v(2), X, Y, battle ? 1 : 0); // 色の付いた地面では、絵の周りの灰色の枠線を除く
      if (v(3)) sprite(g, IMG.waku, v(3), X, Y);
      if (v(4)) sprite(g, IMG.waku, 30 + v(4), X, Y);
      if (v(5)) sprite(g, IMG.status, v(5), X, Y, battle ? 1 : 0);
    }
    const { cards, busy, cursor } = this.game;
    cards?.draw(g, busy ? null : cursor);
    const shot = this.game.anime.shot;
    if (shot) {
      g.save();
      g.beginPath();
      g.rect(shot.x, shot.y, shot.w, shot.h);
      g.clip();
      g.translate(shot.x, shot.y);
      shot.paint(g);
      g.restore();
    }
  }
}
