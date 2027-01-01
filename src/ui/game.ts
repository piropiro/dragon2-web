import attackData from '../../assets/data/AttackData.json';
import animeData from '../../assets/data/AnimeData.json';
import initData from '../../assets/data/init.json';
import kakuseiData from '../../assets/data/kakusei.json';
import campMap from '../../assets/data/camp.txt';
import { STAGES } from './stages';
import { AnimeData, AttackData, Body, GameColor, Point } from '../core/types';
import { UnitWorks, ctx, isSleeping } from '../core/context';
import { UnitMap } from '../core/unitmap';
import { Attack } from '../core/attack';
import { Equip, addJoinSkills, fixDragonKiller, fixOwnSkills, fixSheep, keepOwnSkills, randomizeEnemies, splitMaterials } from '../core/equip';
import { Material, Summon, Treasure } from '../core/field';
import { enemyMove, isAuto } from '../core/enemy';
import { turnChange } from '../core/turn';
import { TILE } from '../core/walk';
import { HELP, HELP_TOUCH } from '../core/texts';
import { Camp, CampView } from '../core/camp';
import { FINAL_MAP, Progress, SaveData, makeSave, restore, stageName } from '../core/save';
import { talkTargets } from '../core/card';
import { Anime } from './anime';
import { drawTile } from './ground';
import { CardTable, TABLE } from './cardtable';
import { HPPanel, HelpPanel, LargePanel, MessagePanel, StatusPanel, TagPanel } from './panels';
import { BasicMode, CampMode, CardMode, EndMode, FightMode, Mode, SetupMode, SkillMode, StageMode, TalkMode, TitleMode, WaitMode, WalkMode } from './modes';

const parseMap = (text: string): number[][] => text.trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
const makeBodies = (list: unknown): Body[] => (list as Record<string, unknown>[]).map(Body.from);

/** 画面の部品（ダイアログなど）に任せる処理 */
export interface Hooks {
  title(): void;
  autosave(data: SaveData): void;
}

export interface Result { clear: boolean; last: boolean; turn: number; kill: number; items: Body[]; lost: number }

/** 主人公と妹の名前。原作は開始時に入力する */
const HERO_NAME = 'アレン', SISTER_NAME = 'エルナ';

/** ゲーム全体の進行（VPanel.java） */
export class Game implements UnitWorks, CampView {
  mode: Mode = new TitleMode(this);
  cursor: Point = { x: 0, y: 0 };
  private cursorDrawn: Point = { x: 0, y: 0 };
  /** 早送り: 押している間 / 切り替え */
  held = false;
  fast = false;
  touch = false;
  helpOn = true;
  scene: 'title' | 'camp' | 'skills' | 'stages' | 'battle' = 'title';
  /** 場面転換の白さ 0〜1 */
  white = 0;
  result: Result | null = null;
  /** 表示する範囲（マス単位） */
  area = { x: 0, y: 0, w: 20, h: 15 };
  /** 技リストで開いているタブ。0 レギュラー / 1 補欠 */
  skillTab = 0;

  treasure: Treasure | null = null;
  summon: Summon | null = null;
  material: Material | null = null;
  private equip!: Equip;
  /** カードバトルの台。出ている間だけ */
  cards: CardTable | null = null;
  progress = new Progress();
  camp: Camp | null = null;
  /** 最初のステージか。助言を出すかどうかに使う */
  first = false;
  /** 戦っているマップの番号 */
  map = 1;
  /** 次に行く場所を変えずに、前のステージへ出撃しているか */
  private replay = false;
  /** このターンにまだ誰も行動していなければ退却できる */
  canEscape = false;
  /** やり直しに使う、出撃直前のデータ */
  private checkpoint: SaveData | null = null;
  private clock = Date.now();
  private turn = 0;
  private running = 0;
  private chain: Promise<void> = Promise.resolve();
  private attackerSide = true;

  readonly sp = new StatusPanel(true, this);
  readonly sp2 = new StatusPanel(false, this);
  readonly hp = new HPPanel(true);
  readonly hp2 = new HPPanel(false);
  readonly tag = new TagPanel();
  readonly large = new LargePanel(() => this.redraw());
  readonly message$ = new MessagePanel();
  readonly help = new HelpPanel();
  readonly anime = new Anime((ms) => this.sleep(ms), (g, tile, p) => drawTile(g, this.map, tile, p.x, p.y, 0, 0));

  constructor(private readonly redraw: () => void, readonly hooks: Hooks) {
    ctx.uw = this;
    ctx.attacks = attackData as AttackData[];
    ctx.animes = animeData as AnimeData[];
    ctx.V = new UnitMap(6, 20, 15);
  }
  get busy(): boolean { return this.running > 0; }

  // ---- 進行 ----
  /** 時間のかかる処理。前の処理が終わってから順番に実行する（ActionBase.java） */
  action(f: () => Promise<void>): void {
    this.setMode(new WaitMode(this));
    this.running++;
    this.chain = this.chain.then(f).catch((e) => { console.error(e); this.notice('エラーが発生しました', 'RED', 5000); })
      .finally(() => { this.running--; this.redraw(); });
  }
  setMode(m: Mode): void { this.mode = m; this.held = false; m.enter(); this.redraw(); }

  /** 白く消えてから次の場面へ */
  fade(f: () => void): void {
    this.action(async () => {
      for (let i = 0; i <= 16; i++) { this.white = i / 16; await this.sleep(20); }
      f();
      for (let i = 16; i >= 0; i--) { this.white = i / 16; await this.sleep(20); }
    });
  }

  // ---- はじめる・記録する ----
  newGame(): void {
    this.progress = new Progress();
    this.clock = Date.now();
    this.equip = new Equip(makeBodies(initData));
    for (const b of this.equip.bodies) {
      if (b.attrList.includes('HERO')) b.name = HERO_NAME;
      if (b.attrList.includes('SISTER')) b.name = SISTER_NAME;
    }
    this.helpOn = true;
    this.campStart();
  }
  /** 不正なデータなら例外を投げ、今の状態は変えない */
  load(data: unknown): void {
    const s = restore(data);
    this.progress = s.progress;
    this.clock = Date.now();
    splitMaterials(s.bodies);
    fixDragonKiller(s.bodies);
    this.equip = new Equip(s.bodies);
    this.campStart();
  }
  private tick(): void {
    const now = Date.now();
    this.progress.playTime += Math.max(0, now - this.clock);
    this.clock = now;
  }
  /** キャンプの状態を保存用にまとめる。掴んだままのものは先に戻す */
  save(): SaveData | null {
    if (this.scene === 'camp' && !this.camp!.release()) { this.notice('掴んでいるものを置いて下さい', 'RED', 1500); return null; }
    this.tick();
    this.progress.record(this.equip.bodies);
    return makeSave(this.progress, this.equip.bodies);
  }
  private autosave(): void {
    this.checkpoint = this.save();
    if (this.checkpoint) this.hooks.autosave(this.checkpoint);
  }
  /** 出撃直前のキャンプに戻る */
  retry(): void { if (!this.busy && this.checkpoint) { this.load(this.checkpoint); } }
  /** パワースコア（Rank.java の getScore2） */
  get powerScore(): number {
    let n = this.progress.stage * 500 + this.progress.item * 10 + this.progress.kill * 5;
    for (const b of this.equip.bodies) {
      if (!b.isPlayer) continue;
      this.equip.equip(b);
      n += b.hpMax + b.str + b.def + b.mst + b.mdf + b.hit + b.mis;
    }
    return n;
  }

  // ---- キャンプ ----
  campStart(): void {
    const V = ctx.V;
    fixOwnSkills(this.equip.bodies);
    keepOwnSkills(this.equip.bodies, makeBodies([...initData, ...STAGES.flatMap((s) => s.enemies as unknown[])]));
    addJoinSkills(this.equip.bodies);
    fixSheep(this.equip.bodies);
    this.scene = 'camp';
    this.cards = null;
    this.large.visible = false;
    this.result = null;
    this.canEscape = false;
    this.closeAPanel(); this.closeTPanel(); this.closeHPanel();
    for (let p = 0; p < 6; p++) V.clear(p, 0, 0);
    ctx.charas = [];
    this.treasure = this.summon = this.material = null;
    this.area = { x: 0, y: 0, w: 20, h: 15 };
    this.camp = new Camp(this.equip, this);
    this.camp.draw(parseMap(campMap));
    this.camp.cursor = this.cursor;
    this.progress.record(this.equip.bodies);
    this.setMode(new CampMode(this));
  }
  /** キャンプから技リストへ。戻るときは campStart でキャンプを組み直す */
  skillStart(): void {
    if (this.busy || this.scene !== 'camp') return;
    if (!this.camp!.release()) { this.notice('掴んでいるものを置いて下さい', 'RED', 1500); return; }
    this.scene = 'skills';
    this.skillTab = 0;
    this.setMode(new SkillMode(this));
  }
  /** 戦利品を倉庫に入れて記録する。入りきらなかった数を返す */
  private bank(): number {
    const V = ctx.V, gains = this.treasure!.sources;
    // 戦場の表示を残したまま、別のマップの上で倉庫を組み立てる
    ctx.V = new UnitMap(6, 20, 15);
    try { new Camp(this.equip, this, gains); } finally { ctx.V = V; }
    this.autosave();
    return gains.length;
  }
  private canDepart(): boolean {
    if (this.busy) return false;
    if (!this.camp!.release()) { this.notice('掴んでいるものを置いて下さい', 'RED', 1500); return false; }
    if (this.equip.getPlayers().length === 0) { this.notice('レギュラー枠にキャラがいません', 'RED', 1500); return false; }
    return true;
  }
  private launch(map: number, replay: boolean): void {
    this.replay = replay;
    this.autosave();
    this.stageStart(map);
  }

  // ---- ステージセレクト ----
  stageSelect(): void {
    if (this.scene !== 'camp' || !this.canDepart()) return;
    this.closeAPanel();
    this.scene = 'stages';
    this.setMode(new StageMode(this));
  }
  /** 一覧から選んだマップへ。「次」でなければ、次に行く場所は変わらない */
  departTo(map: number): void {
    const { nexts, cleared, skipped } = this.progress, next = nexts.includes(map);
    if (this.scene === 'stages' && (next || cleared.includes(map) || skipped.includes(map)) && this.canDepart()) this.launch(map, !next);
  }
  /** 縮小画面に描く地形と、最初から見えている敵 */
  preview(map: number): { rows: number[][]; units: { x: number; y: number; img: number }[] } {
    const stage = STAGES[map - 1];
    const rows = parseMap(stage.map).slice(0, 15).map((r) => r.slice(0, 20));
    const units = makeBodies(stage.enemies).filter((b) => b.kind === 'CHARA' && !b.attrList.includes('SUMMON') && !this.equip.have(b))
      .map(({ x, y, img }) => ({ x, y, img }));
    if (!this.progress.reverseAt(map)) return { rows, units };
    return { rows: rows.map((r) => r.reverse()).reverse(), units: units.map((u) => ({ x: 19 - u.x, y: 14 - u.y, img: u.img })) };
  }

  private stageStart(map: number): void {
    const V = ctx.V, stage = STAGES[map - 1], { isFirst } = this.progress, reverse = this.progress.reverseAt(map);
    this.scene = 'battle';
    this.camp = null;
    this.map = map;
    this.first = isFirst;
    this.closeAPanel(); this.closeTPanel(); this.closeHPanel();
    for (let p = 1; p < 6; p++) V.clear(p, 0, 0);
    let rows = parseMap(stage.map);
    if (reverse) rows = rows.slice(0, 15).map((r) => r.slice(0, 20).reverse()).reverse();
    V.load(0, 0, rows);
    this.area = this.playArea();
    this.turn = 0;
    const players = this.equip.getPlayers();
    const enemies = makeBodies(stage.enemies);
    randomizeEnemies(enemies, this.progress.enemyLevelAt(map));
    if (reverse) for (const b of enemies) {
      b.x = 19 - b.x; b.y = 14 - b.y;
      if (b.goalX !== 0 || b.goalY !== 0) { b.goalX = 19 - b.goalX; b.goalY = 14 - b.goalY; }
    }
    this.treasure = new Treasure(enemies);
    this.summon = new Summon(enemies);
    this.material = new Material();
    ctx.charas = [...enemies];
    this.putUnits();
    this.setMode(new SetupMode(this, players));
    this.focus = ctx.charas.find((b) => b.isPlayer) ?? this.cursor;
    this.notice(stageName(map, isFirst), 'BLUE', 1500);
  }
  /** 誰も行動していないターンだけ退却できる。手に入れたものと経験値は残る */
  escape(): void {
    if (!this.canEscape) { this.notice('行動した後は退却できません', 'RED', 1200); return; }
    this.progress.escape++;
    this.closeAPanel(); this.closeTPanel(); this.closeHPanel();
    this.notice('ESCAPE', 'RED', 1200);
    this.action(async () => {
      await this.sleep(1200);
      this.bank();
      this.campStart();
    });
  }
  getReserve(b: Body): Body | null { return this.equip.getReserve(b); }
  replaceChara(a: Body, b: Body): void { ctx.charas.splice(ctx.charas.indexOf(a), 1); ctx.charas.push(b); }
  /** 覚醒した妹。能力は元の妹から決まる */
  awaken(s: Body): Body {
    const k = makeBodies(kakuseiData)[0], i = s.defMax + s.mdfMax + s.misMax;
    k.strMax = s.strMax * 2 + i; k.mstMax = s.mstMax + i; k.hitMax = s.hitMax + i;
    k.setMax();
    k.newType();
    k.x = s.x; k.y = s.y; k.goalX = s.goalX; k.goalY = s.goalY;
    this.replaceChara(s, k);
    return k;
  }

  /** 開始位置から歩ける範囲と、それを囲む壁。小さい画面ではここだけを映す */
  private playArea(): { x: number; y: number; w: number; h: number } {
    const V = ctx.V;
    V.table(0, 0, 0, 2, Array.from({ length: 32 }, (_, i) => (i === TILE.BLACK ? 9999 : 1)));
    const starts: Point[] = [];
    V.each((x, y) => { if (V.get(0, 0, x, y) === TILE.START_BLUE) starts.push({ x, y }); });
    let [x0, y0, x1, y1] = [19, 14, 0, 0];
    // Extra Stage は、壁で分かれた2部屋から始まる
    for (const s of starts.length > 0 ? starts : [{ x: 10, y: 7 }]) {
      V.distance(0, s.x, s.y, 999);
      V.each((x, y) => { if (V.get(0, 3, x, y) < 999) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } });
    }
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(19, x1 + 1); y1 = Math.min(14, y1 + 1);
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  private putUnits(): void {
    ctx.V.clear(2, 0, 0);
    for (const b of ctx.charas) if (b.isAlive) ctx.V.set(2, 0, b.x, b.y, b.img || 1);
  }
  setupEnd(): void {
    ctx.V.replace(0, 0, TILE.START_BLUE, 0, 0, TILE.WHITE);
    ctx.V.replace(0, 0, TILE.START_RED, 0, 0, TILE.WHITE);
    this.putUnits();
    this.playerTurnStart();
  }
  private playerTurnStart(): void {
    this.turn++;
    this.progress.turn++;
    this.canEscape = true;
    this.action(async () => { await turnChange(true); this.setMode(new BasicMode(this)); });
    this.notice('Turn ' + this.turn, 'BLUE', 1500);
  }
  playerTurnEnd(): void {
    this.canEscape = false;
    this.closeAPanel(); this.closeTPanel(); this.closeHPanel();
    this.action(async () => {
      await turnChange(false);
      await this.limitOver();
      this.action(() => this.enemyTurn());
    });
    this.notice('Enemy Turn ' + this.turn, 'RED', 1000);
  }
  private async enemyTurn(): Promise<void> {
    this.help.visible = false;
    this.closeAPanel();
    await this.sleep(300);
    for (const b of [...ctx.charas]) {
      if (!isAuto(b)) continue;
      await enemyMove(b);
      if (await this.endJudge(b)) return;
    }
    this.playerTurnStart();
  }

  /** 使える次の技に切り替える。なければカードバトルの相手選びか、行動終了の確認へ */
  nextSkill(m: FightMode): void {
    if (m.next()) this.setMode(m);
    else { this.closeTPanel(); this.setMode(talkTargets(m.ba).length > 0 ? new TalkMode(this, m.ba) : new EndMode(this, m.ba)); }
  }
  /** カードバトルを始める。勝てば相手が仲間になり、負けると相手の HP が全快する */
  cardStart(ba: Body, bb: Body): void {
    const area = this.area;
    this.canEscape = false;
    ctx.V.clear(1, 0, 0);
    this.closeAPanel(); this.closeTPanel(); this.closeHPanel();
    this.action(async () => {
      const table = (this.cards = new CardTable(ba, bb, this));
      this.area = TABLE;
      await table.show();
      this.cursor = table.handCell(0);
      this.setMode(new CardMode(this, table, async (won) => {
        if (won) {
          for (const s of ['説得に成功した。', bb.name + 'が', '仲間になった。']) this.setMPanel(s);
          await this.startMPanel(bb);
          ctx.V.set(2, 0, bb.x, bb.y, 0);
          ctx.V.set(5, 0, bb.x, bb.y, 0);
          bb.hp = 0;
          await this.treasure!.addMember(bb);
        } else {
          bb.hp = bb.hpMax;
          for (const s of ['説得に失敗した。', bb.name + 'の', 'HPが回復した。']) this.setMPanel(s);
          await this.startMPanel(bb);
        }
        await table.hide();
        this.cards = null;
        this.area = area;
        this.cursor = this.focus = { x: ba.x, y: ba.y };
        await this.setEnd(ba, false);
      }));
    });
  }
  /** 移動を取り消す（Rewalk.java） */
  rewalk(b: Body): void {
    const V = ctx.V;
    V.clear(4, 0, 0); V.clear(1, 0, 0);
    V.set(2, 0, b.x, b.y, 0); V.set(3, 0, b.x, b.y, 0);
    const s = V.get(5, 0, b.x, b.y);
    V.set(5, 0, b.x, b.y, 0);
    b.x = ctx.walkFrom.x; b.y = ctx.walkFrom.y;
    V.set(2, 0, b.x, b.y, b.img); V.set(5, 0, b.x, b.y, s);
    this.closeHPanel(); this.closeTPanel(); this.closeAPanel();
    this.setMode(new WalkMode(this, b));
  }
  async setEnd(b: Body, again: boolean): Promise<void> {
    this.canEscape = false;
    if (b.isAlive) { await this.treasure!.search(b); ctx.V.set(3, 0, b.x, b.y, 1); }
    if (await this.endJudge(b)) return;
    const rest = ctx.charas.some((c) => c.isAlive && c.isPlayer && !isSleeping(c) && !c.isType('CHARM')
      && !(c.kind === 'DOLL' && c.isType('BERSERK')) && (this.getReserve(c) || ctx.V.get(3, 0, c.x, c.y) === 0));
    if (!rest) { this.playerTurnEnd(); return; }
    this.setMode(new BasicMode(this));
    if (again) this.mode.left();
  }

  // ---- 勝敗 ----
  private async endJudge(b: Body): Promise<boolean> {
    const V = ctx.V, alive = (p: boolean) => ctx.charas.some((c) => c.isAlive && c.isPlayer === p);
    const on = b.isAlive ? V.get(0, 0, b.x, b.y) : -1;
    if (!alive(false)) await this.finish(true);
    else if (!alive(true)) await this.finish(false);
    else if (b.isPlayer && on === TILE.CRYSTAL_RED) { V.fillDia(0, 0, b.x, b.y, 1, TILE.BROKEN_RED); await this.finish(true); }
    else if (!b.isPlayer && on === TILE.CRYSTAL_BLUE) { V.fillDia(0, 0, b.x, b.y, 1, TILE.BROKEN_BLUE); await this.finish(false); }
    else return false;
    return true;
  }
  private async finish(clear: boolean): Promise<void> {
    if (clear) await this.treasure!.clearItem();
    this.setMode(new WaitMode(this));
    this.closeAPanel();
    const last = clear && this.map === FINAL_MAP && !this.replay;
    this.notice(clear ? (last ? 'ALL CLEAR!!' : 'STAGE CLEAR') : 'GAME OVER', clear ? 'BLUE' : 'RED', 5000);
    this.setHelp(clear ? HELP.CLEAR : HELP.OVER, 1);
    const result: Result = { clear, last, turn: this.turn, kill: this.material!.count, items: [...this.treasure!.sources], lost: 0 };
    if (clear) { this.tick(); this.progress.stageClear(this.map, this.replay); result.lost = this.bank(); }
    await this.sleep(1800);
    this.result = result;
  }

  // ---- カーソル ----
  /** 小さい画面で映しておきたい場所 */
  focus: Point = { x: 0, y: 0 };
  moveCursor(p: Point, paint = true): void {
    this.cursor = this.focus = p;
    const b = this.search(p.x, p.y);
    if (b) this.mode.showBody(b); else this.mode.showPlace(p);
    this.help.locate(p, false);
    if (paint) this.paintCursor();
  }
  paintCursor(): void {
    ctx.V.set(4, 0, this.cursorDrawn.x, this.cursorDrawn.y, 0);
    ctx.V.set(4, 0, this.cursor.x, this.cursor.y, 1);
    this.cursorDrawn = this.cursor;
    this.redraw();
  }
  nextPoint(): void {
    const { w, h } = ctx.V, start = this.cursor.y * w + this.cursor.x;
    for (let i = 1; i < w * h; i++) {
      const n = (start + i) % (w * h), p = { x: n % w, y: Math.floor(n / w) };
      if (this.mode.isNext(p)) { this.mode.hover(p); return; }
    }
  }
  displayData(p: Point): void { const t = ctx.V.get(0, 0, p.x, p.y); if (t <= TILE.SKY) this.sp.showPlace(p, t); this.redraw(); }
  displayPlace(p: Point): void {
    const t = ctx.V.get(0, 0, p.x, p.y);
    if (t === TILE.START_BLUE || t === TILE.CRYSTAL_BLUE || t === TILE.CRYSTAL_RED || (t >= TILE.BOX && t <= TILE.MAGIC)) this.sp.showPlace(p, t);
    else this.sp.visible = false;
  }
  showSlot(p: Point, n: number): void { this.sp.showSlot(p, n); }
  showBody(b: Body | null): void { if (b) this.sp.showBody(b); else this.sp.visible = false; }
  showSkills(b: Body): void { this.setSkills(b); }
  analyze(b: Body): void { this.setAnalyze(b); }
  /** 手に入れたマテリアルの色 */
  marks(b: Body): string {
    if (b.kind !== 'CHARA' || b.isPlayer) return '';
    return ([[59, 'R'], [60, 'G'], [58, 'B']] as const).filter(([n]) => this.equip.bodies.some((e) => e.kind === 'ITEM' && e.img === n && e.name === b.name)).map(([, c]) => c).join('');
  }
  setSPanel(b: Body): void { this.sp.showBody(b); }
  setSkills(b: Body): void { this.sp.showBody(b, 'skills'); this.redraw(); }
  setAnalyze(b: Body): void { this.sp.cycle(b); this.redraw(); }
  notice(text: string, color: GameColor, ms: number): void { this.large.show(text, color, ms); }

  // ---- UnitWorks ----
  getTurn(): number { return this.turn; }
  getCrystal(color: GameColor): Point | null {
    const t = color === 'BLUE' ? TILE.CRYSTAL_BLUE : TILE.CRYSTAL_RED;
    let p: Point | null = null;
    ctx.V.each((x, y) => { if (ctx.V.get(0, 0, x, y) === t) p = { x, y }; });
    return p;
  }
  search(x: number, y: number): Body | null { return ctx.charas.find((b) => b.isAlive && b.x === x && b.y === y) ?? null; }
  have(b: Body): boolean { return this.equip.have(b); }
  countItem(): void { this.progress.item++; }
  sleep(ms: number): Promise<void> {
    this.redraw();
    return new Promise((ok) => setTimeout(ok, this.held || this.fast ? ms / 3 : ms));
  }
  setAnime(type: number, n: number, from: Point, to: Point): Promise<void> { this.focus = { x: to.x, y: to.y }; return this.anime.play(type, n, from, to); }
  async dead(a: Attack): Promise<void> {
    const b = a.target!;
    await this.setAnime(-2, 0, b, b);
    if (b.isPlayer) this.progress.dead++;
    if (!a.ba.isPlayer) return;
    this.progress.kill++;
    this.equip.getExp(a.ba, b);
    this.treasure!.fromHolder(b);
    const m = this.material!.get(a);
    if (m) this.treasure!.add(m);
  }
  async levelup(b: Body | null): Promise<void> { if (b?.isPlayer) await this.equip.levelup(b); }
  async message(): Promise<void> { await this.treasure!.message(); await this.material!.message(); }
  async limitOver(): Promise<void> { await this.summon!.summon(); await this.treasure!.limitOver(); }
  setMPanel(s: string): void { this.message$.add(s); }
  async startMPanel(b: Body): Promise<void> { this.closeAPanel(); await this.message$.show(b, (ms) => this.sleep(ms)); }
  selectPanel(attacker: boolean): void { this.attackerSide = attacker; }
  setHPanel(b: Body, by: Body, damage: number, hit: boolean): void { (this.attackerSide ? this.hp : this.hp2).show(b, by, damage, hit); }
  closeHPanel(): void { this.hp.visible = this.hp2.visible = false; }
  hpdamage(n: number): void {
    if (this.attackerSide) { this.sp2.damage(n); this.hp.damage(n); } else { this.sp.damage(n); this.hp2.damage(n); }
  }
  async hphenka(): Promise<void> {
    const s = (ms: number) => this.sleep(ms);
    if (this.attackerSide) { await this.hp.henka(s); await this.sp2.henka(s); } else { await this.hp2.henka(s); await this.sp.henka(s); }
  }
  setNPanel(b: Body, n: number): Promise<void> { return this.setAnime(-1, n, b, b); }
  closeNPanel(): void { this.anime.close(); }
  setTPanel(a: Attack, b: Body): void { this.tag.show(a, b); }
  closeTPanel(): void { this.tag.visible = false; }
  setAPanel(a: Attack | null, b: Attack | null): void { this.sp.showAttack(a, b); this.sp2.showAttack(b, a); }
  closeAPanel(): void { this.sp.visible = this.sp2.visible = false; }
  setHelp(lines: string[], color: number): void {
    const key = (Object.keys(HELP) as (keyof typeof HELP)[]).find((k) => HELP[k] === lines);
    this.help.lines = (this.touch && key && HELP_TOUCH[key]) || lines;
    this.help.color = color;
    this.help.locate(this.cursor, true);
    this.help.visible = true;
  }
}
