import { Body, Point, idiv } from './types';
import { ctx, weaponGroup } from './context';
import { TILE } from './walk';
import { KIGO } from './texts';
import type { Attack } from './attack';

/** 宝箱・敵の持ち物・クリア報酬（Treasure.java） */
export class Treasure {
  private item: Body | null = null;
  private treasure: (Body | null)[] = [];
  private holder: (Body | null)[] = [];
  private status: number[] = [];
  private comment: number[] = [];
  /** 手に入れたもの */
  readonly sources: Body[] = [];

  constructor(enemies: Body[]) {
    const { V, uw } = ctx;
    const c = uw.getCrystal('BLUE');
    for (const b of enemies) {
      if (uw.have(b)) { b.setTypeState('S_LOCK', true); b.hp = 0; }
      else if (c && b.x === c.x && b.y === c.y) { this.item = b; b.hp = 0; this.push(null, 4); }
      else if (['CLASS', 'WEPON', 'ARMOR', 'ITEM', 'DOLL'].includes(b.kind)) { b.hp = 0; this.push(b, 0); }
    }
    this.treasure.forEach((t, j) => {
      if (!t || (t.goalX === 0 && t.goalY === 0)) return;
      this.status[j] = 2;
      for (const b of enemies) {
        if (b !== t && b.isAlive && b.x === t.goalX && b.y === t.goalY) { this.holder[j] = b; this.status[j] = 1; }
      }
    });
    this.treasure.forEach((t, k) => {
      if (this.holder[k] || !t || t.limitTurn === 0) return;
      V.set(0, 0, t.x, t.y, TILE.BOX);
      this.status[k] = 3;
    });
  }
  private push(t: Body | null, status: number): void {
    this.treasure.push(t); this.holder.push(null); this.status.push(status);
  }
  private inTime(b: Body | null): boolean {
    return !!b && (b.limitTurn === 0 || b.limitTurn >= ctx.uw.getTurn());
  }
  /** 場所の指定がなければクリア報酬の期限 */
  limitAt(p: Point | null): number {
    if (!p) return this.item?.limitTurn ?? 0;
    return this.treasure.find((t, i) => t && !this.holder[i] && t.x === p.x && t.y === p.y)?.limitTurn ?? 0;
  }
  countText(): string {
    return this.status.map((s, i) => {
      const t = this.inTime(this.treasure[i]);
      switch (s) {
        case 1: return KIGO[this.holder[i]!.isAlive && t ? 0 : 1];
        case 2: return KIGO[t ? 2 : 3];
        case 3: return KIGO[t ? 4 : 5];
        case 4: return KIGO[this.inTime(this.item) ? 6 : 7];
        case 5: return KIGO[8];
        default: return '';
      }
    }).join('');
  }
  add(b: Body): void { this.sources.push(b); ctx.uw.countItem(); }

  async limitOver(): Promise<void> {
    const { V, uw } = ctx;
    for (const t of this.treasure) {
      if (!t || t.limitTurn !== uw.getTurn() || V.get(0, 0, t.x, t.y) !== TILE.BOX) continue;
      V.set(0, 0, t.x, t.y, TILE.BOX_BROKEN);
      await uw.setAnime(-7, 11, t, t);
      await uw.sleep(300);
      V.set(5, 0, t.x, t.y, 0);
    }
  }
  /** カードバトルで仲間にした敵。期限のない持ち物も一緒に手に入る */
  async addMember(b: Body): Promise<void> {
    this.add(b);
    this.fromHolder(b, true);
    await this.message();
  }
  /** 倒した敵の持ち物。all は期限のないものも含める */
  fromHolder(b: Body, all = false): void {
    this.holder.forEach((h, i) => {
      const t = this.treasure[i];
      if (h !== b || !t || !this.inTime(t) || (t.limitTurn === 0 && !all)) return;
      this.add(t);
      this.comment.push(i);
      this.status[i] = 5;
    });
  }
  /** 行動を終えた場所の宝 */
  async search(b: Body): Promise<void> {
    for (let i = 0; i < this.treasure.length; i++) {
      const t = this.treasure[i];
      if (!t || !this.inTime(t) || this.holder[i] || t.x !== b.x || t.y !== b.y) continue;
      this.treasure[i] = null;
      this.status[i] = 5;
      await this.found(b, t);
      this.add(t);
      if (ctx.V.get(0, 0, b.x, b.y) === TILE.BOX) ctx.V.set(0, 0, b.x, b.y, TILE.BOX_OPEN);
    }
  }
  async clearItem(): Promise<void> {
    if (!this.item || !this.inTime(this.item)) return;
    await this.found(null, this.item);
    this.add(this.item);
  }
  async message(): Promise<void> {
    const uw = ctx.uw;
    for (const i of this.comment) {
      uw.setMPanel(this.holder[i]!.name + 'は'); uw.setMPanel('宝箱を持っていた。');
      uw.setMPanel(this.treasure[i]!.name + 'を'); uw.setMPanel('手に入れた。');
      await uw.startMPanel(this.treasure[i]!);
    }
    this.comment = [];
  }
  private async found(b: Body | null, t: Body): Promise<void> {
    const uw = ctx.uw;
    if (!b) uw.setMPanel('宝箱を発見した。');
    else if (b.name.length <= 2) uw.setMPanel(b.name + 'は宝箱を発見した。');
    else { uw.setMPanel(b.name + 'は'); uw.setMPanel('宝箱を発見した。'); }
    uw.setMPanel(t.name + 'を'); uw.setMPanel('手に入れた。');
    await uw.startMPanel(t);
  }
}

/** 決まったターンに現れる敵（Summon.java） */
export class Summon {
  private devils: (Body | null)[] = [];
  constructor(enemies: Body[]) {
    for (const b of enemies) {
      if (!b.isType('SUMMON')) continue;
      ctx.V.set(0, 0, b.goalX, b.goalY, TILE.MAGIC);
      b.x = b.goalX; b.y = b.goalY;
      b.goalX = 0; b.goalY = 0; b.hp = 0;
      this.devils.push(b);
    }
  }
  limitAt(p: Point): number {
    return this.devils.reduce((n, b) => (b && b.x === p.x && b.y === p.y ? Math.min(n, b.limitTurn) : n), 64);
  }
  async summon(): Promise<void> {
    const { V, uw } = ctx;
    for (let j = 0; j < this.devils.length; j++) {
      const b = this.devils[j];
      if (!b || b.limitTurn > uw.getTurn() || V.get(2, 0, b.x, b.y) !== 0) continue;
      V.set(0, 0, b.x, b.y, TILE.MAGIC_OPEN);
      await uw.setAnime(1, -8, b, b);
      await uw.setAnime(-8, b.img, b, b);
      b.hp = b.hpMax;
      this.devils[j] = null;
    }
  }
}

/** 6体倒すごとに手に入るマテリアル（Material.java） */
export class Material {
  count = 0;
  private material: Body | null = null;

  get(attack: Attack): Body | null {
    if (++this.count % 6 !== 0) return null;
    const b = attack.target!;
    if (b.isPlayer) return null;
    const m = b.copy();
    m.atk[0] = b.atk[3];
    m.kind = 'ITEM';
    for (const a of ['M_RED', 'M_GREEN', 'M_BLUE'] as const) m.setTypeState(a, false);
    for (let i = 1; i < m.atk.length; i++) m.atk[i] = 0;
    m.hpMax = Math.max(1, idiv(b.hpMax, 6));
    m.strMax = m.defMax = m.mstMax = m.mdfMax = m.hitMax = m.misMax = 0;
    const g = weaponGroup(attack.data.attackN1);
    if (g === 1) { m.img = 59; m.strMax = idiv(b.strMax, 6); }
    if (g === 2) { m.img = 60; m.hitMax = idiv(b.hitMax, 6); }
    if (g === 3) { m.img = 58; m.mstMax = idiv(b.mstMax, 6); }
    const t = ctx.uw.getTurn() % 3;
    if (t === 0) m.defMax = idiv(b.defMax, 6);
    if (t === 1) m.mdfMax = idiv(b.mdfMax, 6);
    if (t === 2) m.misMax = idiv(b.misMax, 6);
    this.material = ctx.uw.have(m) ? null : m;
    return this.material;
  }
  async message(): Promise<void> {
    const m = this.material, uw = ctx.uw;
    if (!m) return;
    this.material = null;
    uw.setMPanel(m.name + 'は'); uw.setMPanel('マテリアルになった。');
    uw.setMPanel(({ 59: '赤', 58: '青', 60: '緑' } as Record<number, string>)[m.img] + 'マテリアルを');
    uw.setMPanel('手に入れた。');
    await uw.startMPanel(m);
  }
}
