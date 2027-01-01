import { skillList } from '../core/equip';
import { ATTR_TEXT, Attr, Body, GameColor, MOVE_TYPES, Point, guard, idiv, mid } from '../core/types';
import { ctx, isSleeping } from '../core/context';
import type { Attack } from '../core/attack';
import type { Material, Summon, Treasure } from '../core/field';
import { CAMP_PLACE, DAMAGE_TEXT, EFFECT_TEXT, ENERGY_TEXT, PLACE, TARGET_TEXT } from '../core/texts';
import { TILE } from '../core/walk';
import { IMG, sprite } from './assets';
import { drawTile, sceneryName } from './ground';

type G = CanvasRenderingContext2D;
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic",Meiryo,sans-serif';
const BG: Partial<Record<GameColor, string>> = { BLUE: 'rgba(0,0,150,.8)', RED: 'rgba(150,0,0,.8)', GREEN: 'rgba(0,100,0,.86)' };
const SOLID: Partial<Record<GameColor, string>> = { BLUE: 'rgb(0,0,150)', RED: 'rgb(150,0,0)', GREEN: 'rgb(0,100,0)' };
const LABEL: Record<GameColor, [string, string]> = {
  NONE: ['#000', '#fff'], BLUE: ['#00f', '#fff'], RED: ['#f00', '#fff'], GREEN: ['#0f0', '#000'],
  YELLOW: ['#969600', '#000'], WHITE: ['#fff', '#000'], SKY: ['#3264ff', '#fff'],
};

export abstract class Panel {
  x = 0; y = 0; visible = false;
  constructor(public w: number, public h: number) {}
  abstract draw(g: G): void;
  protected frame(g: G, color: string): void {
    g.fillStyle = color;
    g.fillRect(0, 0, this.w, this.h);
    g.strokeStyle = '#fff';
    g.lineWidth = 1;
    g.strokeRect(2.5, 2.5, this.w - 5, this.h - 5);
    g.fillStyle = '#fff';
    g.font = `14px ${FONT}`;
  }
}

/** HP の数字とゲージ。攻撃前は予想、攻撃後は減る様子を表示する */
class HPBar {
  private hit = false; private dead = false; private hurt = false;
  private w = 0; private start = 0; private end = 0;
  private hp = 0; private max = 10; private min = 0;
  setup(hit: boolean, hp: number, max: number): void { this.hit = hit; this.hp = hp; this.max = Math.max(1, max); this.setMin(hp, false); }
  setMin(n: number, hurt: boolean): void {
    this.min = mid(0, n, this.max);
    this.hurt = hurt;
    this.dead = n < 0;
    this.w = this.start = idiv(60 * this.hp, this.max);
    this.end = idiv(60 * this.min, this.max);
  }
  step(): boolean {
    if (this.w === this.end) return false;
    if (this.w > this.end) { this.w--; this.hp = mid(this.min, idiv(this.w * this.max, 60), this.hp); }
    else { this.w++; this.hp = mid(this.hp, idiv(this.w * this.max, 60), this.min); }
    return true;
  }
  get delay(): number { return idiv(400, Math.max(1, Math.abs(this.start - this.end))); }
  draw(g: G, x: number, y: number): void {
    g.fillStyle = '#fff';
    g.fillText(String(this.hp), x, y);
    const l = x + 30, t = y - 8;
    g.fillStyle = '#fff'; g.fillRect(l - 2, t - 2, 64, 10);
    g.fillStyle = '#000'; g.fillRect(l - 1, t - 1, 62, 8);
    const bar = (w: number, c: string): void => { g.fillStyle = c; g.fillRect(l, t, w, 6); };
    if (this.min <= this.hp) {
      bar(this.w, this.hurt ? 'rgb(128,128,0)' : this.hit && this.dead ? 'rgb(150,200,255)' : 'orange');
      bar(this.end, 'yellow');
      if (this.w !== 0 && !this.hurt && !this.hit) { g.fillStyle = 'yellow'; g.fillRect(l + this.w - 2, t, 1, 6); }
    } else {
      bar(this.end, this.hurt ? 'rgb(150,200,255)' : 'rgb(100,150,200)');
      bar(this.w, 'yellow');
    }
    g.fillStyle = '#fff';
  }
}

/**
 * 命中のバー。全長 16 で、技の命中を左から、相手の蓄積を右から伸ばす。命中が 16 を超えた分は、もう一度左から重ねる。
 * 1枚なら黄色、2枚重なればオレンジ（当たる）、3枚重なれば緑（2回以上当たる）
 */
function drawHitBar(g: G, a: Attack, x: number, y: number): void {
  const { meichu } = a, store = a.target!.store, l = x + 54, t = y - 9;
  /** from から to まで（0〜16）を塗る */
  const bar = (from: number, to: number, c: string): void => {
    const p = mid(0, from, 16) * 4, q = mid(0, to, 16) * 4;
    if (q > p) { g.fillStyle = c; g.fillRect(l + p, t, q - p, 8); }
  };
  g.fillStyle = '#fff';
  g.fillText('命中', x, y);
  g.fillText(String(meichu), x + 32, y, 18);
  g.fillRect(l - 2, t - 2, 68, 12);
  g.fillStyle = '#000'; g.fillRect(l - 1, t - 1, 66, 10);
  bar(0, meichu, 'yellow');
  bar(16 - store, 16, 'yellow');
  bar(16 - store, meichu, 'orange');
  bar(0, meichu - 16, 'orange');
  bar(16 - store, meichu - 16, 'rgb(40,180,60)');
  bar(0, meichu - 32, 'rgb(40,180,60)');
  g.fillStyle = '#fff'; g.fillText(String(store), l + 69, y, 18);
}

/** 顔・名前・HP と4行の情報が入るパネルの共通部分 */
abstract class StatusBase extends Panel {
  protected bar = new HPBar();
  constructor(private left: boolean) { super(160, 128); }
  protected locate(a: Point, b: Point, n: number): void {
    let x = Math.min((a.x + b.x) * 16 + 80, 640 - this.w * n);
    const lo = Math.max(a.y, b.y), hi = Math.min(a.y, b.y);
    if (lo < 10) this.y = Math.min(lo * 32 + 112, 480 - this.h);
    else if (hi >= 5) this.y = Math.max(0, hi * 32 - this.h - 80);
    else this.y = (a.y + b.y) * 16 + 16 - this.h / 2;
    if (!this.left) x += this.w;
    this.x = x;
  }
  protected head(g: G, b: Body, hp: boolean, marks = ''): void {
    sprite(g, IMG.back, 0, 10, 10);
    sprite(g, IMG.chara, b.img, 10, 10);
    g.fillText(b.name, 50, 22, 103);
    g.fillText('Lv.' + b.level, 52, 41);
    g.fillText(marks, 112, 41);
    if (hp) { this.line(g, 'ＨＰ', 0, 0); this.bar.draw(g, 52, 60); }
  }
  protected line(g: G, s: string, col: number, row: number): void { g.fillText(s, 10 + 70 * col, 60 + 19 * row, 146 - 70 * col); }
  protected value(g: G, s: string, n: number | string, col: number, row: number): void {
    this.line(g, s, col, row);
    g.fillText(String(n), 52 + 70 * col, 60 + 19 * row);
  }
  protected async animateBar(rate: number, sleep: (ms: number) => Promise<void>): Promise<void> {
    const d = Math.trunc(this.bar.delay / rate);
    while (this.bar.step()) await sleep(d);
  }
}

type Info = { map: number; getTurn(): number; treasure: Treasure | null; summon: Summon | null; material: Material | null; marks(b: Body): string };

/** ユニット・地形・攻撃の情報（SPanel.java） */
export class StatusPanel extends StatusBase {
  private type: 'status' | 'analyze' | 'types' | 'skills' | 'attack' | 'counter' | 'place' | 'slot' | 'note' = 'status';
  private body: Body | null = null;
  private attack: Attack | null = null;
  private color: GameColor = 'BLUE';
  private place = { p: { x: 0, y: 0 }, tile: 0 };
  constructor(left: boolean, private info: Info) { super(left); }

  showBody(b: Body, type: 'status' | 'skills' = 'status'): void {
    this.type = b.kind === 'WAZA' ? 'note' : type;
    this.body = b;
    this.locate(b, b, 1);
    this.bar.setup(false, b.hp, b.hpMax);
    this.color = b.color;
    this.visible = true;
  }
  /** 押すたびに 能力 → 詳細 → 特性 → 技 と切り替える */
  cycle(b: Body): void {
    const next = { status: 'analyze', analyze: 'types', types: 'skills', skills: 'status' } as const;
    const t = this.type in next ? next[this.type as keyof typeof next] : 'status';
    this.showBody(b);
    if (b.kind !== 'WAZA') this.type = t;
  }
  showPlace(p: Point, tile: number): void {
    this.type = 'place';
    this.place = { p, tile };
    this.locate(p, p, 1);
    this.color = 'GREEN';
    this.visible = true;
  }
  /** キャンプの枠の説明 */
  showSlot(p: Point, n: number): void {
    this.type = 'slot';
    this.place = { p, tile: n };
    this.locate(p, p, 1);
    this.color = n === 7 ? 'RED' : 'BLUE';
    this.visible = true;
  }
  showAttack(mine: Attack | null, other: Attack | null): void {
    if (!mine && !other) { this.visible = false; return; }
    this.attack = mine;
    const me = mine ? mine.ba : other!.target!;
    const you = mine ? mine.target! : other!.ba;
    this.type = mine ? 'attack' : 'counter';
    this.body = me;
    this.locate(me, you, 2);
    this.bar.setup(!!other?.isHit(), me.hp, me.hpMax);
    if (other) this.bar.setMin(me.hp - other.total(me), false);
    this.color = me.color;
    this.visible = true;
  }
  damage(n: number): void { if (this.body) this.bar.setMin(this.body.hp - n, true); }
  henka(sleep: (ms: number) => Promise<void>): Promise<void> { return this.animateBar(2, sleep); }

  draw(g: G): void {
    this.frame(g, BG[this.color] ?? BG.GREEN!);
    if (this.type === 'place') { this.drawPlace(g); return; }
    if (this.type === 'slot') {
      const [icon, title, ...text] = CAMP_PLACE[this.place.tile];
      sprite(g, IMG.back, 0, 10, 10);
      sprite(g, IMG.waku, icon, 10, 10);
      g.fillText(title, 50, 32);
      text.forEach((t, i) => this.line(g, t, 0, i));
      return;
    }
    const b = this.body;
    if (!b) return;
    if (this.type === 'note') { this.drawNote(g, b); return; }
    this.head(g, b, this.type !== 'skills' && this.type !== 'types', this.info.marks(b));
    switch (this.type) {
      case 'status':
        this.value(g, '攻撃', b.str, 0, 1); this.value(g, '防御', guard(b), 1, 1);
        this.value(g, '魔法', b.mst, 0, 2); this.value(g, '抵抗', b.mdf, 1, 2);
        this.value(g, '命中', b.hit, 0, 3); this.value(g, '回避', b.mis, 1, 3);
        break;
      case 'analyze': {
        const step = b.moveStep + (b.isType('MOVE_UP_1') ? 1 : 0) + (b.isType('MOVE_UP_2') ? 2 : 0) - (b.isType('MOVE_DOWN_1') ? 1 : 0);
        this.value(g, MOVE_TYPES[b.moveType].text, step, 0, 1); this.value(g, '蓄積', b.store, 1, 1);
        this.value(g, '間合', b.range, 0, 2); this.value(g, '射程', b.scope, 1, 2);
        this.value(g, '時限', b.limitTurn, 0, 3); this.value(g, 'EXP', b.exp, 1, 3);
        break;
      }
      case 'skills':
        skillList(b).slice(0, 4).forEach((n, i) => this.line(g, ctx.attacks[n].name, 0, i));
        break;
      case 'types': this.drawTypes(g, b); break;
      case 'attack': this.drawAttack(g, this.attack!); break;
      case 'counter': if (isSleeping(b)) this.line(g, '  SLEEPING...', 0, 2); break;
    }
  }

  private drawAttack(g: G, a: Attack): void {
    this.line(g, a.data.name, 0, 1);
    const b = a.target!;
    if (a.isEffect('NO_ATTACK')) this.line(g, '効果　' + effectName(a, b), 0, 2);
    else {
      this.value(g, '威力', Math.abs(a.damage(b)), 0, 2);
      const r = a.rate(b) / 100;
      this.line(g, '倍率　' + (Number.isInteger(r) ? r.toFixed(1) : r), 1, 2);
    }
    drawHitBar(g, a, 10, 117);
  }

  /** 技の説明書 */
  private drawNote(g: G, b: Body): void {
    const d = ctx.attacks[b.atk[0]], has = new Set(d.effect);
    sprite(g, IMG.back, 0, 10, 10);
    sprite(g, IMG.chara, b.img, 10, 10);
    g.fillText(b.name, 50, 22, 103);
    g.fillText('No.' + b.level, 52, 41);
    this.line(g, DAMAGE_TEXT[d.damageType], 0, 0);
    this.line(g, TARGET_TEXT[d.targetType], 1, 0);
    const hit = has.has('HICHU') ? 32 : (has.has('HIT_12') ? 12 : 0) + (has.has('HIT_4') ? 4 : 0) - (has.has('MISS_4') ? 4 : 0);
    this.line(g, ({ [-4]: '命中低め', 4: '命中高め', 12: '高速攻撃', 16: '連撃確定', 32: '必中攻撃' } as Record<number, string>)[hit] ?? '', 0, 1);
    this.line(g, ENERGY_TEXT[d.energyType], 1, 1);
    (Object.keys(EFFECT_TEXT) as (keyof typeof EFFECT_TEXT)[]).filter((e) => has.has(e)).slice(0, 4)
      .forEach((e, i) => this.line(g, EFFECT_TEXT[e], i % 2, 2 + idiv(i, 2)));
  }

  private drawTypes(g: G, b: Body): void {
    const list: Attr[] = ['BADITEM', 'MASTER', 'DRAGON', 'UNDEAD', 'DRAGON_KILLER', 'UNDEAD_KILLER', 'SWORD_50', 'MAGIC_50'];
    for (const e of ['FIRE', 'ICE', 'THUNDER'] as const) list.push(b.isType(`${e}_0`) ? `${e}_0` : b.isType(`${e}_200`) ? `${e}_200` : `${e}_50`);
    if (b.isType('ANTI_ALL')) list.push('ANTI_ALL', 'GUARD_DOWN');
    else list.push(...(b.isType('NKILL') ? ['NKILL'] : ['ANTI_CRITICAL', 'ANTI_DEATH']) as Attr[],
      'ANTI_SLEEP', 'ANTI_POISON', 'ANTI_CHARM', 'POISON', 'GUARD_DOWN', 'HEAL', 'FLY_ABLE', 'SWIM_ABLE', 'LITE_WALK', 'MOVE_UP_1', 'MOVE_UP_2', 'MOVE_DOWN_1', 'S_LOCK');
    const have = list.filter((a) => b.isType(a)).slice(0, 8);
    have.forEach((a, i) => this.line(g, ATTR_TEXT[a], idiv(i, 4), i % 4));
    if (have.length === 0) this.line(g, '特性なし', 0, 0);
  }

  private drawPlace(g: G): void {
    const { p, tile } = this.place, turn = this.info.getTurn();
    const lines = (list: string[]): void => {
      g.fillText(list[0], 50, 32);
      list.slice(1).forEach((s, i) => this.line(g, s, 0, i));
    };
    drawTile(g, this.info.map, tile === TILE.WHITE ? TILE.CRYSTAL_BLUE : tile, 0, 0, 10, 10);
    if (tile === TILE.WHITE) {
      const { treasure: t, material: m } = this.info;
      lines(['戦況データ', `ターン数　${turn} / ${t?.limitAt(null) ?? 0}`, `倒した数　${m?.count ?? 0}`, `宝箱の数　${t?.countText() ?? ''}`,
        '残る能力　' + ['防御', '抵抗', '回避'][turn % 3]]);
    } else if (tile >= TILE.BOX && tile <= TILE.BOX_BROKEN) {
      const n = this.info.treasure?.limitAt(p) ?? 0;
      if (n === 0) lines(['宝箱（空っぽ）']);
      else if (n < turn) lines(['壊れた宝箱', `時間制限　${turn} / ${n}`, '', 'もう手遅れです。', '取れません。']);
      else lines(['宝箱', `時間制限　${turn} / ${n}`, '', '制限ターンを過ぎると', '自動的に壊れます。']);
    } else if (tile === TILE.MAGIC || tile === TILE.MAGIC_OPEN) {
      const n = this.info.summon?.limitAt(p) ?? 64;
      if (n === 64) lines(['召喚パネル（済）', '召喚済みです。', 'これ以上は出ません。']);
      else if (n < turn) lines(['召喚パネル', `時間制限　${turn} / ${n}`, '', '召喚待ちです。']);
      else lines(['召喚パネル', `時間制限　${turn} / ${n}`, '', '制限ターンを過ぎると', '敵が召喚されます。']);
    } else {
      const [name, ...rest] = PLACE[tile] ?? [''];
      lines([sceneryName(this.info.map, tile) ?? name, ...rest]);
    }
  }
}

function effectName(a: Attack, b: Body): string {
  let s = 'NO EFFECT';
  const names = { REFRESH: 'REFRESH', CURE: 'CURE', OIL: 'OIL', ATTACK_UP: 'ATTACK', GUARD_UP: 'GUARD', GUARD_DOWN: 'BREAK', UPPER: 'UP', CHOP: 'DOWN', WET: 'CLOSE',
    POISON: 'POISON', SLEEP: 'SLEEP', CHARM: 'CHARM', CRITICAL: 'FINISH', DEATH: 'DEATH' } as const;
  for (const [e, n] of Object.entries(names)) if (a.isPossible(b, e as keyof typeof names)) s = n;
  return (s === 'SLEEP' || s === 'CHARM') && b.isType('S_LOCK') ? 'LOCK' : s;
}

/** 狙った相手の横に出る小さな HP ゲージ（HPanel.java） */
export class HPPanel extends Panel {
  private bar = new HPBar();
  private body: Body | null = null;
  constructor(private high: boolean) { super(96, 14); }
  show(b: Body, by: Body, damage: number, hit: boolean): void {
    this.body = b;
    this.bar.setup(hit, b.hp, b.hpMax);
    this.bar.setMin(b.hp - damage, false);
    const near = b.y === by.y && Math.abs(b.x - by.x) < 5;
    let x = b.x >= by.x ? b.x * 32 + 32 : b.x * 32 - this.w;
    if (b.x < 3) x = (near ? Math.max(b.x, by.x) : b.x) * 32 + 32;
    if (b.x > 16) x = (near ? Math.min(b.x, by.x) : b.x) * 32 - this.w;
    this.x = x;
    this.y = b.y * 32 + (this.high ? 1 : 17);
    this.visible = true;
  }
  damage(n: number): void { if (this.body) this.bar.setMin(this.body.hp - n, true); }
  async henka(sleep: (ms: number) => Promise<void>): Promise<void> {
    const d = this.bar.delay;
    while (this.bar.step()) await sleep(d);
  }
  draw(g: G): void {
    g.fillStyle = '#000'; g.fillRect(0, 0, this.w, this.h);
    g.fillStyle = SOLID[this.body!.color] ?? '#333'; g.fillRect(1, 1, this.w - 2, this.h - 2);
    g.font = `14px ${FONT}`;
    this.bar.draw(g, 2, 12);
  }
}

/** ユニットの足元に出る技の名札（TPanel.java） */
export class TagPanel extends Panel {
  private text = ''; private color: GameColor = 'WHITE'; private body: Body | null = null;
  constructor() { super(30, 15); }
  show(a: Attack, b: Body): void { this.text = a.data.label; this.color = a.data.labelColor; this.body = b; this.visible = true; }
  draw(g: G): void {
    const [bg, fg] = LABEL[this.color];
    g.fillStyle = '#000'; g.fillRect(0, 0, this.w, this.h);
    g.fillStyle = bg; g.fillRect(1, 1, this.w - 2, this.h - 2);
    g.fillStyle = fg; g.fillText(this.text, 2, 12);
  }
  layout(g: G): void {
    g.font = `12px ${FONT}`;
    this.w = Math.ceil(g.measureText(this.text).width) + 4;
    const b = this.body!;
    this.x = mid(0, b.x * 32 + 16 - this.w / 2, 640 - this.w);
    this.y = mid(0, b.y * 32 + 20, 480 - this.h);
  }
}

/** Turn 1 などの大きな文字（LPanel.java） */
export class LargePanel extends Panel {
  private text = ''; private color: GameColor = 'BLUE'; private timer = 0;
  constructor(private redraw: () => void) { super(200, 32); }
  show(text: string, color: GameColor, ms: number): void {
    this.text = text; this.color = color; this.visible = true;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { this.visible = false; this.redraw(); }, ms);
    this.redraw();
  }
  layout(g: G): void { g.font = `24px ${FONT}`; this.w = Math.ceil(g.measureText(this.text).width) + 20; }
  draw(g: G): void {
    this.frame(g, BG[this.color]!);
    g.font = `24px ${FONT}`;
    g.fillText(this.text, 10, 24);
  }
}

/** レベルアップや宝箱の知らせ。1文字ずつ出る（MPanel.java） */
export class MessagePanel extends StatusBase {
  private list: string[] = []; private body: Body | null = null; private n = 0; private chars = 0;
  constructor() { super(true); }
  add(s: string): void { this.list.push(s); }
  async show(b: Body, sleep: (ms: number) => Promise<void>): Promise<void> {
    if (this.list.length === 0) return;
    this.body = b;
    this.bar.setup(false, b.hp, b.hpMax);
    this.visible = true;
    for (this.n = 0; this.n < this.list.length; this.n++) {
      for (this.chars = 0; this.chars <= this.list[this.n].length; this.chars++) await sleep(80);
      this.chars = 999;
      await sleep(200);
    }
    this.n--;
    await sleep(700);
    this.list = [];
    this.visible = false;
  }
  draw(g: G): void {
    const b = this.body!;
    this.frame(g, BG[b.color] ?? BG.GREEN!);
    this.head(g, b, true);
    const top = Math.max(0, this.n - 2);
    for (let j = top; j <= this.n && j < this.list.length; j++) {
      this.line(g, j === this.n ? this.list[j].slice(0, this.chars) : this.list[j], 0, j - top + 1);
    }
  }
}

/** 操作の説明（HelpPanel.java） */
export class HelpPanel extends Panel {
  lines: string[] = []; color = 1;
  private left = false; private up = false;
  constructor() { super(288, 48); }
  /** カーソルと重ならない隅に置く。force でなければ近づいたときだけ動く */
  locate(p: Point, force: boolean): void {
    if (force) { this.left = p.x > 5; this.up = p.y > 5; }
    else {
      if (this.left ? p.x < 4 : p.x > 15) this.left = !this.left;
      if (this.up ? p.y < 4 : p.y > 10) this.up = !this.up;
    }
    this.x = this.left ? 16 : 640 - this.w - 16;
    this.y = this.up ? 8 : 480 - this.h - 8;
  }
  /** 幅の狭い欄に折り返して描く */
  drawNarrow(g: G): void {
    const w = this.w, h = this.h;
    this.w = 160; this.h = 128;
    this.frame(g, BG.BLUE!);
    this.w = w; this.h = h;
    let y = 24;
    for (const s of this.lines) {
      let row = '';
      for (const c of s.replace(/　+/g, '　')) {
        // 句読点は行の先頭に来ないようにぶら下げる
        if (g.measureText(row + c).width > 140 && !'、。」'.includes(c)) { g.fillText(row, 10, y); y += 19; row = ''; }
        row += c;
      }
      g.fillText(row, 10, y);
      y += 24;
    }
  }
  draw(g: G): void {
    this.frame(g, BG[this.color === 3 ? 'RED' : this.color === 2 ? 'GREEN' : 'BLUE']!);
    this.lines.forEach((s, i) => g.fillText(s, 10, 19 + 19 * i, this.w - 18));
  }
}
