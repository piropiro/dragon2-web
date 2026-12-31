import { skillList } from '../core/equip';
import { Body, Point, mid } from '../core/types';
import { ctx, isSleeping } from '../core/context';
import { Fight } from '../core/fight';
import { Walk, TILE } from '../core/walk';
import { HELP } from '../core/texts';
import { tutorial } from '../core/tutorial';
import { DOLL_ROW, skillNote } from '../core/camp';
import { talkTargets } from '../core/card';
import type { CardTable } from './cardtable';
import type { Game } from './game';

/** 画面のボタン。スマホでは大きなボタンとして並ぶ */
export interface Action { label: string; run: () => void; primary?: boolean }

/** 掴んでいるものの絵と、仮に描いている空きマス。何かあるマスの上では ghost が null */
export interface Lifted { img: number; ghost: Point | null }

/** 操作の状態（paint/*.java）。カーソル移動・決定・取り消しの意味が状態ごとに変わる */
export abstract class Mode {
  /** 掴んでいるもの。画面では浮かせて描く */
  get lifted(): Lifted | null { return null; }
  constructor(protected game: Game) {}
  /** 状態に入ったときに一度だけ呼ばれる */
  enter(): void {}
  hover(p: Point): void { this.game.moveCursor(p); }
  left(): void {}
  right(): void {}
  /** キーの「次へ」で止まる場所か */
  isNext(_p: Point): boolean { return false; }
  /** タッチのとき、1回のタップで決定まで進めてよい場所か */
  isQuick(_p: Point): boolean { return false; }
  actions(): Action[] { return []; }
  showBody(b: Body): void { this.game.setSPanel(b); }
  showPlace(p: Point): void { this.game.displayPlace(p); }
}

const canAct = (b: Body | null): b is Body =>
  !!b && !isSleeping(b) && ctx.V.get(3, 0, b.x, b.y) === 0 && b.isPlayer !== b.isType('CHARM');

/** タイトル */
export class TitleMode extends Mode {
  override hover(): void {}
  override left(): void { this.game.hooks.title(); }
  override isQuick(): boolean { return true; }
}

/** 待ち時間。取り消しボタンを押している間は早送り */
export class WaitMode extends Mode {
  override enter(): void { ctx.V.clear(4, 0, 0); }
  override hover(): void {}
  override right(): void { this.game.held = true; }
}

/** 出撃前の配置 */
export class SetupMode extends Mode {
  private ghost: Point | null = null;
  private max = 0;
  constructor(game: Game, private players: Body[]) { super(game); }
  private get isHolding(): boolean { return this.players.length > 0 && this.count < this.max; }
  override get lifted(): Lifted | null { return this.isHolding ? { img: this.players[this.players.length - 1].img, ghost: this.ghost } : null; }

  override enter(): void {
    const V = ctx.V;
    V.replace(0, 0, TILE.START_RED, 0, 0, TILE.WHITE);
    for (let y = 0; y < V.h; y++) for (let x = 0; x < V.w; x++) {
      if (V.get(0, 0, x, y) === TILE.START_BLUE && this.max < 5 && this.put(x, y)) this.max++;
    }
    this.game.setHelp(HELP.SETMENS, 1);
  }
  private get count(): number { return ctx.charas.filter((b) => b.isPlayer).length; }
  private put(x: number, y: number): boolean {
    const b = this.players.pop();
    if (!b) return false;
    ctx.charas.push(b);
    b.x = x; b.y = y;
    ctx.V.set(2, 0, x, y, b.img);
    this.ghost = null;
    return true;
  }
  private pick(x: number, y: number): void {
    const b = this.game.search(x, y);
    if (!b) return;
    ctx.charas.splice(ctx.charas.indexOf(b), 1);
    this.players.push(b);
    this.ghost = { x, y };
  }
  private carry(p: Point): void {
    const V = ctx.V;
    if (!this.isHolding) return;
    if (this.ghost) V.set(2, 0, this.ghost.x, this.ghost.y, 0);
    if (([TILE.BOX, TILE.CRYSTAL_BLUE, TILE.CRYSTAL_RED, TILE.MAGIC] as number[]).includes(V.get(0, 0, p.x, p.y))) { this.ghost = null; return; }
    if (V.get(2, 0, p.x, p.y) === 0) { V.set(2, 0, p.x, p.y, this.players[this.players.length - 1].img); this.ghost = p; } else this.ghost = null;
  }
  private rotate(p: Point): void {
    if (this.players.length <= 1) return;
    this.players.unshift(this.players.pop()!);
    this.carry(p);
  }
  override hover(p: Point): void { this.game.moveCursor(p, false); this.carry(p); this.game.paintCursor(); }
  override left(): void {
    const p = this.game.cursor, V = ctx.V;
    if (V.get(2, 0, p.x, p.y) === 0) { this.game.displayData(p); return; }
    if (V.get(0, 0, p.x, p.y) === TILE.START_BLUE) { if (this.game.search(p.x, p.y)) this.pick(p.x, p.y); else this.put(p.x, p.y); }
    else if (!this.game.search(p.x, p.y)) this.rotate(p);
  }
  override right(): void {
    const b = this.game.search(this.game.cursor.x, this.game.cursor.y);
    if (b) this.game.setAnalyze(b);
  }
  override isNext(p: Point): boolean { return !!this.game.search(p.x, p.y)?.isPlayer; }
  override isQuick(p: Point): boolean { return ctx.V.get(0, 0, p.x, p.y) === TILE.START_BLUE; }
  override actions(): Action[] { return [{ label: '戦闘開始', primary: true, run: () => this.begin() }]; }
  begin(): void {
    if (this.count === 0) { this.game.notice('出撃するキャラがいません', 'RED', 1500); return; }
    this.game.setupEnd();
  }
}

/** 行動するキャラを選ぶ */
export class BasicMode extends Mode {
  override enter(): void { this.game.setHelp(HELP.BASIC, 1); }
  override left(): void {
    const p = this.game.cursor, b = this.game.search(p.x, p.y);
    if (!b) { this.game.displayData(p); return; }
    if (ctx.V.get(3, 0, p.x, p.y) !== 0) { this.special(b); return; }
    this.game.setMode(new WalkMode(this.game, b));
    this.game.setSkills(b);
  }
  /** 行動を終えたキャラを選んだとき: 覚醒・暴走・補欠との交代 */
  private special(b: Body): void {
    const game = this.game;
    if (!b.isPlayer) return;
    if (game.progress.allClear && b.isType('SISTER')) game.setMode(new AwakenMode(game, b));
    else if (b.isType('SUMMON') && !b.isType('BERSERK')) game.setMode(new BerserkMode(game, b));
    else {
      const r = game.getReserve(b);
      if (r) game.setMode(new ChangeMode(game, b, r));
    }
  }
  override right(): void {
    const p = this.game.cursor, b = this.game.search(p.x, p.y);
    if (b) this.game.setAnalyze(b);
    else this.game.setMode(new TurnEndMode(this.game, p));
  }
  override isNext(p: Point): boolean { return canAct(this.game.search(p.x, p.y)); }
  override isQuick(p: Point): boolean { return this.isNext(p); }
  override actions(): Action[] {
    return [
      { label: 'くわしく', run: () => { const c = this.game.cursor; const b = this.game.search(c.x, c.y); if (b) this.game.setAnalyze(b); else this.game.displayData(c); } },
      { label: '次のキャラ', run: () => this.game.nextPoint() },
      { label: 'ターン終了', run: () => this.game.playerTurnEnd() },
    ];
  }
}

/** 何もない場所の右クリックで出る「TURN END? YES」 */
export class TurnEndMode extends Mode {
  constructor(game: Game, private p: Point) { super(game); }
  override enter(): void {
    const { x, y } = this.p, V = ctx.V;
    V.set(4, 0, x, y === 0 ? y + 1 : y - 1, 5);
    V.set(1, 0, x, y, 5);
    V.set(4, 0, x, y, 0);
  }
  override hover(p: Point): void { this.right(); this.game.mode.hover(p); }
  override left(): void { this.game.playerTurnEnd(); }
  override right(): void {
    const { x, y } = this.p, V = ctx.V;
    V.set(4, 0, x, y - 1, 0); V.set(4, 0, x, y + 1, 0); V.set(1, 0, x, y, 0);
    this.game.setMode(new BasicMode(this.game));
  }
  override actions(): Action[] { return [{ label: 'もどる', run: () => this.right() }, { label: 'ターン終了', primary: true, run: () => this.left() }]; }
}

/** 移動先を選ぶ */
export class WalkMode extends Mode {
  private walk!: Walk;
  constructor(game: Game, private ba: Body) { super(game); }
  override enter(): void {
    this.walk = new Walk(this.ba);
    if (this.ba.isPlayer) this.game.setHelp(HELP.WALK, 1);
  }
  override left(): void {
    const p = this.game.cursor, ba = this.ba;
    if (ctx.V.get(1, 0, p.x, p.y) === 0) { this.right(); return; }
    if (isSleeping(ba) || ba.isPlayer === ba.isType('CHARM')) return;
    this.game.action(async () => {
      await this.walk.moveTo(p);
      this.game.nextSkill(new FightMode(this.game, ba));
    });
  }
  override right(): void { ctx.V.clear(1, 0, 0); this.game.setMode(new BasicMode(this.game)); }
  override actions(): Action[] {
    const back = { label: 'もどる', run: () => this.right() };
    if (!canAct(this.ba)) return [back];
    return [back, { label: 'ここで行動', run: () => { this.game.moveCursor({ x: this.ba.x, y: this.ba.y }); this.left(); } }];
  }
}

/** 攻撃する相手を選ぶ（FightManager.java の操作部分） */
export class FightMode extends Mode {
  readonly fight: Fight;
  skill = -1;
  private bb: Body | null = null;
  constructor(game: Game, readonly ba: Body) { super(game); this.fight = new Fight(ba); }
  override enter(): void { this.bb = null; this.game.setHelp(HELP.FIGHT2, 1); }

  /** 次に使える技へ。なくなったら false */
  next(): boolean {
    while (++this.skill < this.ba.atk.length) if (this.fight.select(this.skill, false)) return true;
    return false;
  }
  private inRange(p: Point): boolean { return ctx.V.get(1, 0, p.x, p.y) !== 0; }

  override hover(p: Point): void {
    const V = ctx.V, game = this.game, attack = this.fight.attack!;
    const was = this.inRange(game.cursor), now = this.inRange(p);
    game.moveCursor(p, false);
    if (was || now) V.clear(4, 0, 0);
    game.paintCursor();
    if (now) attack.setTarget(p.x, p.y);
    const bb = (this.bb = this.fight.target = game.search(p.x, p.y));
    attack.selectTarget(bb);
    if (game.first) game.setHelp(...tutorial(this.ba, bb, this.skill));
    else game.setHelp(bb ? HELP.FIGHT1 : HELP.FIGHT2, bb ? 2 : 1);
    if (bb && bb !== this.ba) {
      if (!attack.isTarget(bb)) return;
      this.fight.setCounter(bb);
      game.setAPanel(attack, this.fight.counter);
    } else {
      game.closeAPanel();
      attack.selectTarget(null);
    }
  }
  override left(): void {
    const p = this.game.cursor;
    if (p.x === this.ba.x && p.y === this.ba.y) { this.game.nextSkill(this); return; }
    if (this.inRange(p) && this.fight.attack!.searchTargets()) {
      this.game.action(async () => { await this.fight.run(); await this.game.setEnd(this.ba, false); });
    }
  }
  override right(): void { this.game.rewalk(this.ba); }
  override isNext(p: Point): boolean { return ctx.V.get(1, 0, p.x, p.y) === 3 && !!this.game.search(p.x, p.y); }
  override showBody(): void {}
  override showPlace(): void {}
  override actions(): Action[] {
    const p = this.game.cursor;
    const list: Action[] = [
      { label: 'もどる', run: () => this.right() },
      { label: '次の技', run: () => { this.leave(); this.game.nextSkill(this); } },
    ];
    if (this.bb && this.bb !== this.ba && this.inRange(p) && this.fight.attack!.isTarget(this.bb)) list.push({ label: '攻撃', primary: true, run: () => this.left() });
    if (talkTargets(this.ba).length > 0) list.push({ label: 'カード勝負', run: () => { this.leave(); this.game.setMode(new TalkMode(this.game, this.ba)); } });
    if (!list.some((a) => a.primary)) list.push({ label: '行動終了', run: () => { this.leave(); const m = new EndMode(this.game, this.ba); this.game.setMode(m); m.left(); } });
    return list;
  }
  /** カーソルを自分に戻し、狙いの表示を片付ける */
  private leave(): void {
    this.game.closeAPanel(); this.game.closeHPanel(); this.game.closeTPanel();
    ctx.V.clear(4, 0, 0);
    this.game.moveCursor({ x: this.ba.x, y: this.ba.y }, false);
  }
}

/** カードバトルを挑む敵を選ぶ（TalkPaint.java） */
export class TalkMode extends Mode {
  private targets: Body[];
  constructor(game: Game, private ba: Body) { super(game); this.targets = talkTargets(ba); }
  override enter(): void {
    const V = ctx.V, { x, y } = this.ba;
    V.clear(1, 0, 0);
    V.set(3, 0, x, y, 3);
    for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) V.set(1, 0, x + i, y + j, 2);
    for (const b of this.targets) V.set(1, 0, b.x, b.y, 3);
    this.game.setHelp(HELP.TALK, 1);
  }
  private get target(): Body | undefined { const { x, y } = this.game.cursor; return this.targets.find((b) => b.x === x && b.y === y); }
  private end(): EndMode { const m = new EndMode(this.game, this.ba); this.game.setMode(m); return m; }
  override left(): void {
    const { x, y } = this.game.cursor, bb = this.target;
    if (x === this.ba.x && y === this.ba.y) this.end();
    else if (bb) this.game.cardStart(this.ba, bb);
  }
  override right(): void { this.game.rewalk(this.ba); }
  override isNext(p: Point): boolean { return this.targets.some((b) => b.x === p.x && b.y === p.y); }
  override actions(): Action[] {
    return [
      { label: 'もどる', run: () => this.right() },
      { label: '行動終了', run: () => { this.game.moveCursor({ x: this.ba.x, y: this.ba.y }); this.end().left(); } },
      this.target ? { label: '挑む', primary: true, run: () => this.left() } : { label: '相手を選ぶ', run: () => this.game.nextPoint() },
    ];
  }
}

/** カードバトルの操作（CardPaint.java） */
export class CardMode extends Mode {
  constructor(game: Game, private table: CardTable, private done: (won: boolean) => Promise<void>) { super(game); }
  override enter(): void { this.game.setHelp(HELP.CARD, 1); }
  override hover(p: Point): void { this.game.moveCursor(this.table.clamp(p)); }
  override showBody(): void {}
  override showPlace(): void {}
  /** 1手ごとに、動きが終わってから次の操作を受け付ける */
  private play(f: () => Promise<void>): void {
    this.game.action(async () => {
      await f();
      const won = this.table.rule.outcome;
      if (won === null) this.game.setMode(this); else await this.done(won);
    });
  }
  override left(): void {
    const { table } = this, p = this.game.cursor, i = table.handAt(p);
    if (table.isDouble(p)) this.play(() => table.merge());
    else if (i >= 0 && table.rule.blue[i].state === 'open') this.play(() => table.duel(i));
    else if (i >= 0 && table.rule.canOpen(i)) this.play(() => table.open(i));
  }
  override isNext(p: Point): boolean {
    const i = this.table.handAt(p);
    return this.table.isDouble(p) || (i >= 0 && (this.table.rule.blue[i].state === 'open' || this.table.rule.canOpen(i)));
  }
  /** 開くのは1回、勝負に出すのは取り消せないので2回タップ */
  override isQuick(p: Point): boolean { const i = this.table.handAt(p); return this.table.isDouble(p) || (i >= 0 && this.table.rule.canOpen(i)); }
  override actions(): Action[] {
    const { rule } = this.table, i = this.table.handAt(this.game.cursor), list: Action[] = [];
    if (rule.pair()) list.push({ label: '合体（２倍）', run: () => this.play(() => this.table.merge()) });
    if (i >= 0 && rule.blue[i].state === 'open') list.push({ label: '勝負', primary: true, run: () => this.play(() => this.table.duel(i)) });
    else if (i >= 0 && rule.canOpen(i)) list.push({ label: '開く', primary: true, run: () => this.play(() => this.table.open(i)) });
    return list.length > 0 ? list : [{ label: '次のカード', run: () => this.game.nextPoint() }];
  }
}

/** 行動を終えるかの確認 */
export class EndMode extends Mode {
  constructor(game: Game, private ba: Body) { super(game); }
  override enter(): void {
    ctx.V.clear(1, 0, 0);
    ctx.V.set(1, 0, this.ba.x, this.ba.y, 3);
    ctx.V.set(3, 0, this.ba.x, this.ba.y, 1);
    this.game.setHelp(HELP.END, 1);
  }
  override left(): void {
    ctx.V.set(1, 0, this.ba.x, this.ba.y, 0);
    const { x, y } = this.game.cursor;
    const away = x !== this.ba.x || y !== this.ba.y;
    this.game.action(() => this.game.setEnd(this.ba, away));
  }
  override right(): void { this.game.rewalk(this.ba); }
  override isNext(p: Point): boolean { return canAct(this.game.search(p.x, p.y)); }
  override actions(): Action[] { return [{ label: 'もどる', run: () => this.right() }, { label: '行動終了', primary: true, run: () => this.left() }]; }
}

/** 行動済みのキャラに出る「交代」などの確認の共通部分 */
abstract class SpecialMode extends Mode {
  protected abstract icon: number;
  protected abstract label: string;
  constructor(game: Game, protected ba: Body) { super(game); }
  override enter(): void {
    const { x, y } = this.ba, V = ctx.V;
    V.clear(1, 0, 0);
    V.set(1, 0, x, y, 4); V.set(3, 0, x, y, this.icon); V.set(4, 0, x, y, 0);
  }
  override hover(p: Point): void { this.right(); this.game.mode.hover(p); }
  override left(): void {
    this.game.action(async () => {
      await this.run();
      ctx.V.set(1, 0, this.ba.x, this.ba.y, 0);
      this.game.setMode(new BasicMode(this.game));
    });
  }
  protected abstract run(): Promise<void>;
  override right(): void {
    ctx.V.set(1, 0, this.ba.x, this.ba.y, 0);
    ctx.V.set(3, 0, this.ba.x, this.ba.y, 1);
    this.game.setMode(new BasicMode(this.game));
  }
  override actions(): Action[] { return [{ label: 'もどる', run: () => this.right() }, { label: this.label, primary: true, run: () => this.left() }]; }
}

/** 補欠と交代する。交代したキャラはすぐに動ける（ChangePaint.java） */
export class ChangeMode extends SpecialMode {
  protected icon = 5; protected label = '交代';
  constructor(game: Game, ba: Body, private bb: Body) { super(game, ba); }
  override enter(): void {
    super.enter();
    this.bb.x = this.ba.x; this.bb.y = this.ba.y;
    this.game.setSPanel(this.bb);
    this.game.setHelp(HELP.CHANGE, 1);
  }
  protected async run(): Promise<void> {
    const p = { x: this.ba.x, y: this.ba.y };
    this.game.replaceChara(this.ba, this.bb);
    await this.game.setAnime(-10, 0, p, p);
    await this.game.setAnime(-8, this.bb.img, p, p);
  }
}

/** 能力を1.5倍にして、以後は自動で戦う（BerserkPaint.java） */
export class BerserkMode extends SpecialMode {
  protected icon = 6; protected label = '暴走';
  protected async run(): Promise<void> {
    const b = this.ba, p = { x: b.x, y: b.y };
    b.setTypeState('BERSERK', true);
    b.hp = b.hpMax;
    for (const k of ['str', 'def', 'mst', 'mdf', 'hit', 'mis'] as const) b[k] = Math.trunc(b[k] * 1.5);
    ctx.charas.splice(ctx.charas.indexOf(b), 1);
    ctx.charas.unshift(b);
    ctx.V.set(3, 0, b.x, b.y, 0);
    await this.game.setAnime(1, -1, p, p);
    await this.game.setAnime(-7, 12, p, p);
  }
}

/** 全ステージクリア後の妹の覚醒（KakuseiPaint.java） */
export class AwakenMode extends SpecialMode {
  protected icon = 2; protected label = '覚醒';
  protected async run(): Promise<void> {
    const p = { x: this.ba.x, y: this.ba.y }, k = this.game.awaken(this.ba);
    ctx.V.set(3, 0, p.x, p.y, 0);
    ctx.V.set(5, 0, p.x, p.y, 0);
    await this.game.setAnime(1, -11, p, p);
    await this.game.setAnime(1, -9, p, p);
    ctx.V.set(2, 0, p.x, p.y, k.img);
  }
}

/** キャンプ */
export class CampMode extends Mode {
  private get camp() { return this.game.camp!; }
  override get lifted(): Lifted | null { const { held, ghost } = this.camp; return held && { img: held.img, ghost }; }
  override enter(): void { this.refresh(); }
  private refresh(): void {
    const { held, cursor: c } = this.camp;
    let h = HELP.CAMP;
    if (held) h = held.kind === 'CHARA' ? HELP.CAMP_CHARA : held.kind === 'DOLL' ? HELP.CAMP_DOLL : HELP.CAMP_ITEM;
    else if (ctx.V.get(3, 0, c.x, c.y) !== 0) h = c.x < 14 ? HELP.CAMP_CLASS : HELP.CAMP_NOTE;
    this.game.setHelp(h, 1);
  }
  private do(f: () => void): void { f(); this.refresh(); }
  override hover(p: Point): void { this.game.cursor = p; this.do(() => this.camp.hover(p)); this.game.paintCursor(); }
  override left(): void { this.do(() => this.camp.left()); }
  override right(): void { this.do(() => this.camp.right()); }
  override isNext(p: Point): boolean { return ctx.V.get(1, 0, p.x, p.y) === 0 && !!this.camp.equip.search(p.x, p.y); }
  /** 転職は取り消すと経験値が消えるので、必ず2回タップにする */
  override isQuick(): boolean { return !!this.camp.held && this.camp.held.kind !== 'CLASS'; }

  sort(): void { this.do(() => { if (this.camp.release()) this.camp.sort(); }); }
  notes(): void { this.game.skillStart(); }
  dust(): void { this.do(() => { if (this.camp.release()) this.camp.removeDust(); }); }

  override actions(): Action[] {
    const { held, marked, cursor: c } = this.camp;
    if (marked) return [{ label: 'やめる', run: () => this.do(() => this.camp.cancelMark()) }, { label: marked.x < 14 ? '職業を外す' : '消す', primary: true, run: () => this.left() }];
    if (held) {
      const back = { label: held.kind === 'CHARA' ? '元に戻す' : '倉庫へ', run: () => this.do(() => { this.camp.release(); }) };
      const slot = c.x < 14 && (c.y === DOLL_ROW || ctx.V.get(1, 0, c.x, c.y) !== 0);
      return held.kind === 'CLASS' && slot ? [back, { label: 'ここに置く', primary: true, run: () => this.left() }] : [back];
    }
    const b = this.camp.equip.search(c.x, c.y);
    return [
      { label: 'ステージ', primary: true, run: () => this.game.stageSelect() },
      { label: 'くわしく', run: () => { if (b) this.game.setAnalyze(b); } },
      { label: '整理', run: () => this.sort() },
      { label: '技リスト', run: () => this.notes() },
    ];
  }
}

/** ステージセレクト。一覧の表示と選択は stageselect.ts */
export class StageMode extends Mode {
  override hover(): void {}
  override right(): void { this.game.campStart(); }
}

/** 1人の技を並べる数。キャラの右に、縮めずに並べる */
const SKILL_COLS = 12;
/** 技リストの一番上の行に並べるタブと、1つの幅（マス） */
export const SKILL_TABS = ['レギュラー', '補欠'], TAB_COLS = 4;
/** そのマスにあるタブの番号。なければ -1 */
export const skillTabAt = (p: Point): number =>
  p.y === 0 && p.x >= 1 && p.x <= SKILL_TABS.length * TAB_COLS ? Math.floor((p.x - 1) / TAB_COLS) : -1;

/** 技リスト。レギュラーと補欠をタブで切り替え、キャラの右に使える技のアイコンを並べる */
export class SkillMode extends Mode {
  private cells: { x: number; y: number; body: Body }[] = [];
  /** キャンプに戻ったときのカーソルの場所 */
  private home = this.game.cursor;

  override enter(): void { this.open(0); }
  private open(tab: number): void {
    const { game } = this, V = ctx.V, equip = game.camp!.equip;
    for (let p = 0; p < 6; p++) V.clear(p, 0, 0);
    this.cells = [];
    game.skillTab = tab;
    const put = (x: number, y: number, body: Body, frame: number): void => {
      this.cells.push({ x, y, body });
      V.set(1, 0, x, y, frame);
      V.set(2, 0, x, y, body.img);
    };
    // 行はキャンプと同じ。補欠も左端に寄せて、技を並べる幅を取る
    for (let y = 1; y <= DOLL_ROW; y += 3) {
      const b = tab === 1 && y === DOLL_ROW ? null : equip.search(tab === 1 ? 8 : 1, y);
      if (!b) continue;
      equip.equip(b);
      put(1, y, b, 2);
      skillList(b).slice(0, SKILL_COLS).forEach((n, i) => put(2 + i, y, skillNote(n), 4));
    }
    const first = this.cells.find((c) => c.body.kind === 'WAZA') ?? { x: 1, y: 1 };
    this.hover({ x: first.x, y: first.y });
    game.setHelp(this.cells.length ? HELP.SKILLS : HELP.SKILLS_NONE, 1);
  }
  private at(p: Point): Body | null { return this.cells.find((c) => c.x === p.x && c.y === p.y)?.body ?? null; }
  override hover(p: Point): void {
    const { game } = this;
    // 右の余白は、説明が出る場所なので選ばない
    p = { x: Math.min(p.x, 1 + SKILL_COLS), y: p.y };
    game.cursor = p;
    const b = this.at(p);
    game.showBody(b);
    // 一覧に重ならないように、倉庫があった右側へ出す
    if (b) { game.sp.x = 456; game.sp.y = mid(8, p.y * 32 - 48, 288); }
    game.paintCursor();
  }
  override left(): void { const tab = skillTabAt(this.game.cursor); if (tab >= 0) this.open(tab); }
  override isQuick(p: Point): boolean { return skillTabAt(p) >= 0; }
  override right(): void { this.back(); }
  override isNext(p: Point): boolean { return this.at(p)?.kind === 'WAZA'; }
  override actions(): Action[] { return [{ label: 'キャンプ', primary: true, run: () => this.back() }]; }
  back(): void { this.game.cursor = this.home; this.game.campStart(); }
}
