import { Point, idiv } from '../core/types';
import { ctx } from '../core/context';
import { IMG, sprite } from './assets';

type G = CanvasRenderingContext2D;
type Sleep = (ms: number) => Promise<void>;
/** 描画範囲と、その中の絵 */
interface Shot { x: number; y: number; w: number; h: number; paint: (g: G) => void }

const EXTRA: Record<number, [number[], number]> = {
  [-1]: [[105, 106, 107, 108, 0], 80],
  [-2]: [[22, 23, 24, 25, 26, 27, 28], 40], [-3]: [[28, 27, 26, 25, 24, 23, 22], 40],
  [-4]: [[15, 16, 17, 18, 19, 20, 21], 40], [-5]: [[21, 20, 19, 18, 17, 16, 15], 40],
  [-6]: [[5, 6, 7, 8, 9, 0], 40],
  [-7]: [[10, 11, 12, 13, 14, 0], 40],
  [-8]: [[30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 0], 100],
  [-9]: [[1, 2, 3, 4], 15],
  [-11]: [[120, 121, 122, 123, 124, 125, 126, 127, 0, 135, 136, 137, 138, 139, 140, 141, 142, 0, 68, 69, 70, 71, 0, 105, 106, 107, 108, 0], 50],
  [-10]: [[49, 50, 51, 52, 53, 0], 70],
};
const imagesOf = (n: number): [number[], number] => EXTRA[n] ?? [ctx.animes[n].anime, ctx.animes[n].sleep];

/** 落ちて弾む動き（Number.kt） */
class Bounce {
  constructor(public n: number, public x: number, public y: number, private a = 0, public base = 20) {}
  move(): void {
    if (this.y < 0) { this.y++; return; }
    this.y += this.a;
    if (this.y >= this.base) { this.a = -Math.trunc(Math.max(0, this.a * 0.5)); this.y = this.base; } else this.a += 2;
  }
  get end(): boolean { return this.a === 0 && this.y === this.base; }
}

/** 戦闘アニメーション（AnimePanel.java と anime/listener）。表示と同時にユニット層も書き換える */
export class Anime {
  shot: Shot | null = null;
  /** drawTile は、戦場のマスの地形を (0, 0) に描く */
  constructor(private sleep: Sleep, private drawTile: (g: G, tile: number, p: Point) => void) {}
  close(): void { this.shot = null; }

  async play(type: number, n: number, from: Point, to: Point): Promise<void> {
    switch (type) {
      case -1: await this.number(n, to); break;
      case -2: case -10: await this.erase(to); break;
      case -3: await this.split(to); break;
      case -4: await this.walk(to); break;
      case -5: await this.text(n, to); break;
      case -6: await this.finish(n, to); break;
      case -7: await this.status(n, to); break;
      case -8: await this.summon(n, to); break;
      case 1: await this.single(n, to); break;
      case 2: await this.all(n); break;
      case 3: case 4: await this.arrows(n, from, [to]); break;
      case 5: {
        const list: Point[] = [];
        ctx.V.each((x, y) => { if (ctx.V.get(4, 1, x, y) !== 0) list.push({ x, y }); });
        await this.arrows(n, from, list);
        break;
      }
      case 6: await this.rotate(n, from, to); break;
    }
    this.shot = null;
  }
  private cell(p: Point, paint: (g: G) => void): Shot { return { x: p.x * 32, y: p.y * 32, w: 32, h: 32, paint }; }

  private async number(value: number, p: Point): Promise<void> {
    const d = Math.min(Math.abs(value), 999);
    const digits = String(d).split('').map(Number);
    const x0 = [12, 6, 1][digits.length - 1];
    const nums = digits.map((n, i) => new Bounce(n, x0 + i * 10, -2 * (digits.length - 1 - i)));
    this.shot = this.cell(p, (g) => nums.forEach((k) => { if (k.y >= 0) g.drawImage(IMG.num, k.n * 10, 0, 10, 12, k.x, k.y, 10, 12); }));
    while (nums.some((k) => !k.end)) { nums.forEach((k) => k.move()); await this.sleep(25); }
  }

  /** 弾んで出る文字。0 が MISS、4 が WIN */
  private async text(type: number, p: Point): Promise<void> {
    const cs = (type === 4 ? [[12, 2, -4], [4, 15, -2], [9, 20, 0]] : [[9, 4, -6], [3, 13, -4], [6, 16, -2], [6, 22, 0]]).map(([w, x, y]) => new Bounce(w, x, y));
    this.shot = this.cell(p, (g) => cs.forEach((k) => g.drawImage(IMG.text, type * 32 + k.x, 0, k.n, 12, k.x, k.y, k.n, 12)));
    while (cs.some((k) => !k.end)) { cs.forEach((k) => k.move()); await this.sleep(25); }
    await this.sleep(100);
  }

  private async finish(type: number, p: Point): Promise<void> {
    const table = type === 3 ? [[6, 1, 10], [3, 7, 8], [6, 10, 6], [3, 16, 4], [5, 19, 2], [6, 24, 0]]
      : [[7, 1, 10], [6, 8, 8], [6, 14, 6], [5, 20, 2], [6, 25, 0]];
    const cs = table.map(([w, xf, wait]) => ({ w, xf, wait, x: xf - 32, t1: 0, t2: 0 }));
    this.shot = this.cell(p, (g) => cs.forEach((c) => g.drawImage(IMG.text, type * 32 + c.xf, 0, c.w, 12, c.x, 10, c.w, 12)));
    while (cs[0].x !== cs[0].xf) { cs.forEach((c) => { if (++c.t1 > c.wait) c.x = Math.min(c.x + 2, c.xf); }); await this.sleep(25); }
    await this.sleep(500);
    while (cs[0].x <= 32) { cs.forEach((c) => { if (++c.t2 > c.wait) c.x += 2; }); await this.sleep(15); }
    await this.sleep(100);
  }

  private async single(n: number, p: Point): Promise<void> {
    const [imgs, ms] = imagesOf(n);
    for (const i of imgs) { this.shot = this.cell(p, (g) => sprite(g, IMG.anime, i, 0, 0)); await this.sleep(ms); }
  }
  private async all(n: number): Promise<void> {
    const [imgs, ms] = imagesOf(n);
    const pts: Point[] = [];
    ctx.V.each((x, y) => { if (ctx.V.get(4, 1, x, y) !== 0) pts.push({ x: x * 32, y: y * 32 }); });
    for (const i of imgs) {
      this.shot = { x: 0, y: 0, w: 640, h: 480, paint: (g) => pts.forEach((p) => sprite(g, IMG.anime, i, p.x, p.y)) };
      await this.sleep(ms);
    }
  }
  private turned(g: G, i: number, x: number, y: number, theta: number): void {
    g.save();
    g.translate(x + 16, y + 16);
    g.rotate(theta);
    sprite(g, IMG.anime, i, -16, -16, 1);
    g.restore();
  }
  private async arrows(n: number, from: Point, to: Point[]): Promise<void> {
    const [imgs, ms] = imagesOf(n), MAX = 16;
    for (let k = 1; k <= MAX; k++) {
      const i = imgs[k === MAX ? imgs.length - 1 : k % Math.max(1, imgs.length - 1)];
      this.shot = { x: 0, y: 0, w: 640, h: 480, paint: (g) => to.forEach((p) =>
        this.turned(g, i, from.x * 32 + idiv((p.x - from.x) * 32 * k, MAX), from.y * 32 + idiv((p.y - from.y) * 32 * k, MAX), Math.atan2(p.y - from.y, p.x - from.x))) };
      await this.sleep(ms);
    }
    await this.sleep(ms);
  }
  private async rotate(n: number, from: Point, to: Point): Promise<void> {
    const [imgs, ms] = imagesOf(n), MAX = 36;
    const r = Math.hypot(to.x - from.x, to.y - from.y) * 32;
    let theta = Math.atan2(to.y - from.y, to.x - from.x);
    for (let k = 1; k <= MAX; k++) {
      theta += Math.PI / 18;
      const i = imgs[k === MAX ? imgs.length - 1 : k % Math.max(1, imgs.length - 1)], t = theta;
      this.shot = { x: 0, y: 0, w: 640, h: 480, paint: (g) =>
        this.turned(g, i, from.x * 32 + Math.trunc(r * Math.cos(t)), from.y * 32 + Math.trunc(r * Math.sin(t)), t) };
      await this.sleep(ms);
    }
    await this.sleep(ms);
  }

  private async walk(start: Point): Promise<void> {
    const V = ctx.V;
    let p = { ...start };
    const img = V.get(2, 0, p.x, p.y), sts = V.get(5, 0, p.x, p.y);
    V.set(2, 0, p.x, p.y, 0);
    V.set(5, 0, p.x, p.y, 0);
    let q: Point | null;
    while ((q = V.downhill(0, p.x, p.y))) {
      for (let i = 1; i <= 8; i++) {
        this.shot = { x: p.x * 32 + (q.x - p.x) * 4 * i, y: p.y * 32 + (q.y - p.y) * 4 * i, w: 32, h: 32,
          paint: (g) => { sprite(g, IMG.chara, img, 0, 0, 1); sprite(g, IMG.status, sts, 0, 0, 1); } };
        await this.sleep(15);
      }
      p = q;
    }
    V.set(2, 0, p.x, p.y, img);
    V.set(5, 0, p.x, p.y, sts);
  }

  /** しま模様に消える */
  private async erase(p: Point): Promise<void> {
    const V = ctx.V, tile = V.get(0, 0, p.x, p.y);
    for (let c = 1; c <= 4; c++) {
      this.shot = this.cell(p, (g) => {
        g.beginPath();
        for (let i = 0; i < 8; i++) { g.rect(i * 4, 0, c, 32); g.rect(0, i * 4, 32, c); }
        g.clip();
        this.drawTile(g, tile, p);
      });
      await this.sleep(100);
    }
    V.set(2, 0, p.x, p.y, 0);
    V.set(3, 0, p.x, p.y, 0);
    V.set(5, 0, p.x, p.y, 0);
  }
  /** 上下に割れて消える */
  private async split(p: Point): Promise<void> {
    const img = ctx.V.get(2, 0, p.x, p.y);
    ctx.V.set(2, 0, p.x, p.y, 0);
    const sx = (img % 15) * 32 + 1, sy = Math.floor(img / 15) * 32;
    for (let c = 0; c <= 8; c++) {
      this.shot = { x: (p.x - 1) * 32, y: p.y * 32, w: 96, h: 32, paint: (g) => {
        g.globalAlpha = (8 - c) / 8;
        g.drawImage(IMG.chara, sx, sy + 1, 30, 15, 33 + c * 4, 1, 30, 15);
        g.drawImage(IMG.chara, sx, sy + 16, 30, 15, 33 - c * 2, 16, 30, 15);
        g.globalAlpha = 1;
      } };
      await this.sleep(50);
    }
  }
  private async status(n: number, p: Point): Promise<void> {
    const k = new Bounce(30, 1, 0);
    ctx.V.set(5, 0, p.x, p.y, 0);
    this.shot = { x: p.x * 32, y: p.y * 32 - 16, w: 32, h: 48, paint: (g) => sprite(g, IMG.status, n, 0, k.y - 5, 1) };
    while (!k.end) { k.move(); await this.sleep(25); }
    ctx.V.set(5, 0, p.x, p.y, n);
    await this.sleep(100);
  }
  private async summon(img: number, p: Point): Promise<void> {
    const k = new Bounce(30, 1, 56, -14, 100);
    const paint = (g: G): void => sprite(g, IMG.chara, img, 0, k.y - 5, 1);
    this.shot = { x: p.x * 32, y: p.y * 32 - 32, w: 32, h: 56, paint };
    while (k.y > 8) { k.move(); await this.sleep(30); }
    this.shot = { x: p.x * 32, y: p.y * 32 - 32, w: 32, h: 64, paint };
    k.base = 36;
    while (!k.end) { k.move(); await this.sleep(30); }
    ctx.V.set(2, 0, p.x, p.y, img);
    await this.sleep(100);
  }
}
