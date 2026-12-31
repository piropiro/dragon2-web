import { Body, BodyKind, GameColor, Point } from './types';
import { ctx, weaponGroup } from './context';
import { Equip, isMaterial, slotCount } from './equip';

/** キャンプから画面側に依頼する処理 */
export interface CampView {
  notice(text: string, color: GameColor, ms: number): void;
  /** 空の枠の説明。番号は CAMP_PLACE に対応する */
  showSlot(p: Point, n: number): void;
  showBody(b: Body | null): void;
  showSkills(b: Body): void;
  analyze(b: Body): void;
}

const KIND_TEXT: Record<BodyKind, string> = { CLASS: '職業', WEPON: '武器', ARMOR: '防具', ITEM: '小物', DOLL: '人形', WAZA: '技説明', CHARA: '仲間' };
/** 装備品ごとの、キャラから数えた位置 */
const OFFSET: Partial<Record<BodyKind, number>> = { CLASS: 1, WEPON: 2, ARMOR: 3, ITEM: 4 };
const inMaterialSlot = (b: Body): boolean => ctx.materialSlot && isMaterial(b);
export const DOLL_ROW = 13;
/** 枠の種類（マップ層1の値） */
const FREE = 0, SLOT = 1, FIXED = 2, DUST = 3;

/** 技の説明書。図鑑やキャンプの一覧に並ぶ */
export function skillNote(n: number): Body {
  const d = ctx.attacks[n], b = new Body();
  b.img = d.attackN1 + 169; b.name = d.name; b.level = n; b.hpMax = 1; b.color = 'GREEN';
  b.atk[0] = n; b.kind = 'WAZA';
  b.setMax();
  b.newType();
  return b;
}

/** 出撃メンバーの編成と装備、倉庫の整理（Camp.java） */
export class Camp {
  cursor: Point = { x: 0, y: 0 };
  /** 掴んでいるもの。bodies からは外れている */
  held: Body | null = null;
  /** キャラと一緒に掴んだ装備 [キャラ, 職業, 武器, 防具, 小物] */
  private group: (Body | null)[] = [];
  private withItems = false;
  /** 掴んでいるものを仮に描いている空きマス。何かあるマスの上では null */
  ghost: Point | null = null;
  /** 削除の確認中の場所 */
  marked: Point | null = null;

  /** gains は戦闘で手に入れたもの。倉庫の空きに入れ、入った分は配列から取り除く */
  constructor(readonly equip: Equip, private view: CampView, gains: Body[] = []) {
    ctx.V.clear(2, 0, 0);
    for (const b of this.bodies) {
      b.setMax();
      b.newType();
      if (b.isPlayer) { b.x = b.goalX; b.y = b.goalY; }
      ctx.V.set(2, 0, b.x, b.y, b.img);
    }
    this.store(gains, false);
  }
  private get bodies(): Body[] { return this.equip.bodies; }
  private at(p: Point): Body | null { return this.equip.search(p.x, p.y); }
  private take(b: Body): void { this.bodies.splice(this.bodies.indexOf(b), 1); }

  draw(slots: number[][]): void {
    const V = ctx.V;
    V.load(1, 0, slots);
    for (const p of [0, 2, 3, 4, 5]) V.clear(p, 0, 0);
    for (const b of this.bodies) {
      if (V.get(1, 0, b.x, b.y) === SLOT) V.set(1, 0, b.x, b.y, FIXED);
      V.set(2, 0, b.x, b.y, b.img);
    }
  }

  /** 倉庫の空きに順に入れる。fromBottom は技の説明書用 */
  private store(list: Body[], fromBottom: boolean): void {
    for (let i = 1; i < 15; i++) {
      const y = fromBottom ? 14 - i : i;
      for (let x = 14; x < 20 && list.length > 0; x++) {
        if (ctx.V.get(2, 0, x, y) !== 0) continue;
        const b = list.shift()!;
        b.x = x; b.y = y;
        b.setMax();
        this.bodies.push(b);
        ctx.V.set(2, 0, x, y, b.img);
      }
    }
  }

  // ---- 一括操作 ----
  removeDust(): void {
    for (const b of [...this.bodies]) {
      if (b.kind !== 'WAZA' && ctx.V.get(1, 0, b.x, b.y) !== DUST) continue;
      this.take(b);
      ctx.V.set(2, 0, b.x, b.y, 0);
    }
  }
  dustCount(): number { return this.bodies.filter((b) => b.kind === 'WAZA' || ctx.V.get(1, 0, b.x, b.y) === DUST).length; }
  sort(): void {
    const items: Body[] = [], notes: Body[] = [];
    for (const b of [...this.bodies].reverse()) {
      if (b.y === 0 || b.y === 14 || b.x < 14) continue;
      (b.kind === 'WAZA' ? notes : items).push(b);
      this.take(b);
      ctx.V.set(2, 0, b.x, b.y, 0);
    }
    // Array.sort は同点の順序を保つので、原作の「先に見つけた最大値」と同じ並びになる
    const by = (a: Body, b: Body): number => score(b) - score(a);
    this.store(items.sort(by), false);
    this.store(notes.sort(by), true);
  }
  /** 出撃メンバーが使える技の説明書を倉庫に並べる。画面では技リスト（SkillMode）に替えたので、原作との比較テストだけが使う */
  skillNotes(): void {
    const list: Body[] = [];
    for (const x of [1, 8]) for (let y = 1; y <= DOLL_ROW; y += 3) {
      const b = this.equip.search(x, y);
      if (!b) continue;
      this.equip.equip(b);
      for (const n of b.atk) {
        if (n === 0) continue;
        const note = skillNote(n);
        if (!this.equip.have(note)) list.push(note);
      }
    }
    this.store(list, true);
  }
  /** 掴んだものと削除の確認を片付ける。置く場所がなければ false */
  release(): boolean {
    this.cancelMark();
    const b = this.held;
    if (!b) return true;
    if (this.withItems) {
      const home = { x: b.goalX, y: b.goalY };
      const slots = [home, ...[1, 8].flatMap((x) => [1, 4, 7, 10].map((y) => ({ x, y })))];
      const free = slots.find((p) => !this.at(p));
      if (!free) return false;
      this.carry(free);
      this.putGroup(free, this.group);
    } else this.back();
    return !this.held;
  }

  // ---- 掴む・置く ----
  private back(): void {
    for (let i = 1; i < 15; i++) {
      const y = this.held!.kind === 'WAZA' ? 14 - i : i;
      for (let x = 14; x < 20; x++) {
        if (ctx.V.get(2, 0, x, y) !== 0) continue;
        this.carry({ x, y });
        this.put({ x, y }, this.held!);
        return;
      }
    }
  }
  private carry(p: Point): void {
    const V = ctx.V;
    this.cancelMark();
    if (!this.held) return;
    if (this.ghost) V.set(2, 0, this.ghost.x, this.ghost.y, 0);
    if (V.get(2, 0, p.x, p.y) === 0) { V.set(2, 0, p.x, p.y, this.held.img); this.ghost = p; } else this.ghost = null;
  }
  private put(p: Point, b: Body): void {
    if (this.at(p)) return;
    this.bodies.push(b);
    b.x = p.x; b.y = p.y;
    ctx.V.set(2, 0, p.x, p.y, b.img);
    this.ghost = null;
    this.held = null;
  }
  private pick(p: Point): Body | null {
    const b = this.at(p);
    if (!b) { this.explain(p); return null; }
    b.color = 'GREEN';
    this.take(b);
    this.ghost = p;
    return b;
  }
  private swap(p: Point): void {
    const next = this.at(p) ? this.pick(p) : null;
    this.put(p, this.held!);
    this.held = next;
  }

  /** キャラ・装備の枠に置く */
  private putSlot(p: Point): void {
    const b = this.held!;
    if (this.at(p)) return;
    const off = inMaterialSlot(b) ? 5 : OFFSET[b.kind];
    if (b.kind === 'CHARA') {
      if (p.x === 1 || p.x === 8) {
        if (this.withItems) { this.putGroup(p, this.group); return; }
        b.goalX = p.x; b.goalY = p.y; b.color = 'BLUE';
        ctx.V.set(1, 0, p.x, p.y, FIXED);
        this.put(p, b);
        return;
      }
    } else if (off && (p.x === 1 + off || p.x === 8 + off)) {
      const owner = this.equip.search(p.x - off, p.y);
      if (!owner) { this.warn('キャラがいません'); return; }
      if (!this.fits(owner, b)) return;
      if (b.kind === 'CLASS') {
        if (this.equip.search(p.x + 1, p.y)) { this.warn('武器を外して下さい'); return; }
        ctx.V.set(1, 0, p.x, p.y, FIXED);
        this.put(p, b);
        // 原作は職業のほうを計算していて、キャラを選び直すまで前の職業の武器しか持てない
        this.equip.equip(ctx.freeJob ? owner : b);
      } else this.put(p, b);
      return;
    }
    this.reject(b);
  }
  private warn(s: string): void { this.view.notice(s, 'RED', 1000); }
  private reject(b: Body): void { this.warn(`そこに${inMaterialSlot(b) ? 'マテリアル' : KIND_TEXT[b.kind]}は置けません`); }
  private fits(owner: Body, b: Body): boolean {
    const a = ctx.attacks[owner.atk[0]].attackN1, n = ctx.attacks[b.atk[0]].attackN1;
    if (a === 0 || n === 0) return true;
    if (b.kind === 'CLASS' && !ctx.freeJob && weaponGroup(a) !== weaponGroup(n)) { this.warn('武器系統が違うので転職できません'); return false; }
    if (b.kind === 'WEPON' && a !== n) { this.warn('装備できません'); return false; }
    return true;
  }

  // ---- キャラと装備をまとめて動かす ----
  private pickGroup(p: Point): (Body | null)[] {
    const V = ctx.V, group: (Body | null)[] = [null];
    for (let k = 1; k <= slotCount(); k++) {
      const b = (group[k] = this.equip.search(p.x + k, p.y));
      if (!b) continue;
      V.set(2, 0, p.x + k, p.y, 0);
      b.color = 'GREEN';
      this.take(b);
      this.withItems = true;
    }
    V.set(1, 0, p.x, p.y, SLOT);
    V.set(1, 0, p.x + 1, p.y, SLOT);
    group[0] = this.held = this.pick(p);
    return group;
  }
  private putGroup(p: Point, group: (Body | null)[]): void {
    const V = ctx.V, b = group[0]!;
    for (let k = 1; k <= slotCount(); k++) {
      const e = group[k];
      if (!e) continue;
      this.bodies.push(e);
      e.x = p.x + k; e.y = p.y;
      V.set(2, 0, e.x, e.y, e.img);
    }
    b.goalX = p.x; b.goalY = p.y; b.color = 'BLUE';
    V.set(1, 0, p.x, p.y, FIXED);
    this.put(p, b);
    if (group[1]) V.set(1, 0, p.x + 1, p.y, FIXED);
    this.withItems = false;
  }
  private swapGroup(p: Point): void {
    if ((p.x !== 1 && p.x !== 8) || !this.withItems) return;
    const next = this.pickGroup(p);
    this.putGroup(p, this.group);
    this.group = next;
    this.held = next[0];
    this.withItems = next.slice(1).some((b) => b);
  }

  /** ドールの行。空の枠にも入れ替えにも使う */
  private putDoll(p: Point): void {
    if (ctx.V.get(1, 0, p.x, p.y) === FIXED) return;
    const b = this.held!;
    const ok = (b.kind === 'WEPON' && p.x === 3) || (b.kind === 'ARMOR' && p.x === 4) || (b.kind === 'ITEM' && p.x >= 6) || (b.kind === 'DOLL' && p.x === 1);
    if (!ok) { this.reject(b); return; }
    if (b.kind === 'DOLL') { b.goalX = p.x; b.goalY = p.y; b.color = 'BLUE'; }
    this.swap(p);
  }

  // ---- 転職（職業を外す）と説明書の削除 ----
  private mark(p: Point): void {
    const b = this.at(p);
    if (!b) return;
    if (b.color === 'BLUE') { this.group = this.pickGroup(p); return; }
    this.marked = p;
    ctx.V.set(1, 0, p.x, p.y, DUST);
    ctx.V.set(3, 0, p.x, p.y, 4);
    ctx.V.set(4, 0, p.x, p.y, 0);
  }
  private removeMarked(p: Point): void {
    const V = ctx.V, b = this.at(p)!;
    this.take(b);
    this.marked = null;
    if (b.kind === 'CLASS') { V.set(1, 0, p.x, p.y, SLOT); b.exp = 0; this.store([b], false); }
    if (b.kind === 'WAZA') V.set(1, 0, p.x, p.y, FREE);
    V.set(2, 0, p.x, p.y, 0);
    V.set(3, 0, p.x, p.y, 0);
  }
  cancelMark(): void {
    const p = this.marked;
    if (!p) return;
    this.marked = null;
    const b = this.at(p)!;
    if (b.kind === 'CLASS') ctx.V.set(1, 0, p.x, p.y, FIXED);
    if (b.kind === 'WAZA') ctx.V.set(1, 0, p.x, p.y, FREE);
    ctx.V.set(3, 0, p.x, p.y, 0);
  }

  private explain(p: Point): void {
    if (p.y === DOLL_ROW) {
      const n = ({ 1: 6, 3: 10, 4: 11, 6: 8, 7: 8, 9: 9, 10: 9, 11: 9, 12: 9 } as Record<number, number>)[p.x];
      if (n !== undefined) { this.view.showSlot(p, n); return; }
    }
    const kind = ctx.V.get(1, 0, p.x, p.y);
    if (kind === DUST) this.view.showSlot(p, 7);
    else if (kind === SLOT || kind === 4) this.view.showSlot(p, p.x === 1 ? 0 : p.x === 8 ? 1 : p.x === 6 || p.x === 13 ? 12 : ((p.x - 1) % 7) + 1);
  }

  // ---- 入力 ----
  hover(p: Point): void {
    this.cursor = p;
    const b = this.at(p);
    if (b?.color === 'BLUE') this.equip.equip(b);
    this.view.showBody(b);
    this.carry(p);
  }
  left(): void {
    const p = this.cursor, V = ctx.V, b = this.at(p);
    if (b) this.view.showSkills(b);
    if (p.y === DOLL_ROW && p.x >= 1 && p.x <= 12) {
      if (this.held) this.putDoll(p); else this.held = this.pick(p);
      return;
    }
    switch (V.get(1, 0, p.x, p.y)) {
      case FREE:
        if (this.withItems) return;
        if (this.held) this.swap(p);
        else if (b) { if (b.kind === 'WAZA') this.mark(p); else this.held = this.pick(p); }
        break;
      case SLOT: case 4: if (this.held) this.putSlot(p); else this.held = this.pick(p); break;
      case FIXED: if (this.held) this.swapGroup(p); else this.mark(p); break;
      case DUST:
        if (this.withItems) return;
        if (V.get(3, 0, p.x, p.y) !== 0) { if (!this.held) this.removeMarked(p); }
        else if (this.held) this.put(p, this.held);
        else this.held = this.pick(p);
        break;
    }
  }
  right(): void {
    const p = this.cursor;
    if (this.withItems) {
      const home = { x: this.held!.goalX, y: this.held!.goalY };
      this.carry(home);
      this.putSlot(home);
      return;
    }
    if (ctx.V.get(1, 0, p.x, p.y) === DUST) { this.cancelMark(); return; }
    if (this.held) { this.back(); return; }
    const b = this.at(p);
    if (!b) this.left();
    else if (b.kind === 'WAZA') this.mark(p);
    else this.view.analyze(b);
  }
}

/** 並べ替えの優先度（Sort.java） */
function score(b: Body): number {
  if (b.kind === 'WAZA') return -b.level - b.img * 100;
  const weapon = ctx.attacks[b.atk[0]].attackN1 * 1_000_000;
  let i = { CHARA: 80_000_000, DOLL: 70_000_000, CLASS: 60_000_000 - weapon, WEPON: 50_000_000 - weapon, ARMOR: 40_000_000, ITEM: 30_000_000 }[b.kind];
  if (b.kind === 'ITEM') i -= ({ 59: 1, 58: 2, 60: 3 } as Record<number, number>)[b.img] * 1_000_000 || 0;
  return i + b.level * 10000 + b.strMax + b.defMax + b.mstMax + b.mdfMax + b.hitMax + b.misMax;
}
