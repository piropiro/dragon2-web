import { AttackData, AttackEffect, Attr, Body, Point, TARGET_TYPES, guard, idiv, mid } from './types';
import { ctx, isSleeping, isWalked, weaponGroup } from './context';
import { LAND, getLand } from './walk';
import { Luck } from './luck';

/** 1つの技の射程・対象・威力・命中と、攻撃の実行（AttackBase.java） */
export class Attack {
  readonly data: AttackData;
  private effects: Set<AttackEffect>;
  private targets: Body[] | null = null;
  target: Body | null = null;
  best: Body | null = null;
  bestDamage = -1;
  meichu = 0;
  private point: Point = { x: 0, y: 0 };
  private face = 0;

  constructor(readonly ba: Body, n: number) {
    this.data = ctx.attacks[n];
    this.effects = new Set(this.data.effect);
    this.setRange();
    this.searchBest();
  }

  private get tt() { return TARGET_TYPES[this.data.targetType]; }
  isEffect(e: AttackEffect): boolean { return this.effects.has(e); }

  /** 攻撃範囲をマップに表示する */
  show(): void {
    ctx.V.copy(2, 1, 1, 0);
    ctx.V.set(3, 0, this.ba.x, this.ba.y, 0);
  }

  // ---- 使えるかどうか ----
  private get energyKey() {
    return ({ STR: 'str', DEF: 'def', MST: 'mst', MDF: 'mdf', HIT: 'hit', MIS: 'mis', NONE: null } as const)[this.data.energyType];
  }
  private hasEnergy(): boolean { const k = this.energyKey; return !k || this.data.energyCost <= this.ba[k]; }
  private useEnergy(): void { const k = this.energyKey; if (k) this.ba[k] -= this.data.energyCost; }

  isCounterable(body: Body, only: boolean): boolean {
    if (isSleeping(this.ba)) return false;
    if (!this.isEffect(only ? 'COUNTER_ONLY' : 'COUNTER_ABLE')) return false;
    if (!this.hasEnergy()) return false;
    return ctx.V.get(2, 1, body.x, body.y) !== 0;
  }
  isAlive(auto: boolean): boolean {
    if (this.isEffect('COUNTER_ONLY')) return false;
    if (this.isEffect('TAME') && isWalked(this.ba)) return false;
    if (!this.hasEnergy()) return false;
    if (auto) return this.best !== null;
    let ok = false;
    ctx.V.each((x, y) => { if (ctx.V.get(2, 1, x, y) !== 0 && ctx.V.get(1, 1, x, y) !== 0) ok = true; });
    return ok;
  }

  // ---- 射程と対象 ----
  private setRange(): void {
    const V = ctx.V, { x, y } = this.ba;
    const [type, n, m] = this.tt;
    V.clear(2, 1, 0);
    switch (type) {
      case 0: V.fillDia(2, 1, x, y, n, 2); V.set(2, 1, x, y, 0); break;
      case 1: V.fillDia(2, 1, x, y, n, 2); V.fillDia(2, 1, x, y, m, 0); break;
      case 2: V.fillRect(2, 1, x - n, y - n, n * 2 + 1, n * 2 + 1, 2); V.set(2, 1, x, y, 0); break;
      case 3:
        for (let l = m + 1; l <= n; l++) {
          V.set(2, 1, x - l, y, 2); V.set(2, 1, x + l, y, 2); V.set(2, 1, x, y - l, 2); V.set(2, 1, x, y + l, 2);
        }
        break;
      case 4:
        for (let l = m + 1; l <= n; l++) for (let k = -l + 1; k <= l - 1; k++) {
          V.set(2, 1, x - l, y + k, 2); V.set(2, 1, x + l, y + k, 2);
          V.set(2, 1, x + k, y - l, 2); V.set(2, 1, x + k, y + l, 2);
        }
        break;
    }
  }

  /** 射程内の相手に印を付け、敵が狙う相手を決める */
  private searchBest(): void {
    const V = ctx.V;
    const type = this.tt[3], n = this.tt[4];
    V.clear(1, 1, 0);
    for (const b of ctx.charas) {
      if (!this.isTarget(b)) continue;
      if (type === 3) V.fillDia(1, 1, b.x, b.y, n, 1);
      else V.set(1, 1, b.x, b.y, 1);
      if (V.get(2, 1, b.x, b.y) === 0) continue;
      V.set(2, 1, b.x, b.y, 3);
      let k = this.damage(b) * this.rate(b);
      if (!b.isType('S_LOCK')) {
        if (this.isPossible(b, 'CHARM')) k += idiv(b.hp, 2);
        if (this.isPossible(b, 'SLEEP')) k += idiv(b.hp, 2);
      }
      if (this.isPossible(b, 'DEATH')) k += b.hp;
      if (this.isPossible(b, 'GUARD_DOWN')) k += Math.min(guard(b), this.guardLoss());
      if ((type as number) === 1) k *= 2;
      if (b.color === this.ba.color) k = -k;
      if (this.ba.isType('CHARM')) k = -k;
      if (this.bestDamage < k) { this.bestDamage = k; this.best = b; }
    }
  }

  /** 狙った場所から、実際に当たる範囲をカーソル層に描く */
  setTarget(x: number, y: number): void {
    const V = ctx.V, ba = this.ba;
    this.point = { x, y };
    const [, , , type, n, m] = this.tt;
    const dx = x - ba.x, dy = y - ba.y;
    this.face = Math.abs(dx) > Math.abs(dy) ? (dx >= 0 ? 1 : 0) : dy >= 0 ? 3 : 2;
    const ahead = (l: number, k: number): Point =>
      [{ x: ba.x - l, y: ba.y + k }, { x: ba.x + l, y: ba.y + k }, { x: ba.x + k, y: ba.y - l }, { x: ba.x + k, y: ba.y + l }][this.face];
    switch (type) {
      case 0: V.set(4, 0, x, y, 3); break;
      case 1: V.select(1, 0, 0, 4, 0, 0, 3); break;
      case 2: for (let l = m + 1; l <= n; l++) { const p = ahead(l, 0); V.set(4, 0, p.x, p.y, 3); } break;
      case 3: V.fillDia(4, 0, x, y, n, 3); break;
      case 4:
        for (let l = m + 1; l <= n; l++) for (let k = -l + 1; k <= l - 1; k++) { const p = ahead(l, k); V.set(4, 0, p.x, p.y, 3); }
        break;
    }
    V.set(4, 0, ba.x, ba.y, 0);
    V.copy(4, 0, 4, 1);
  }

  isTarget(b: Body): boolean {
    const ba = this.ba;
    if (b === ba || !b.isAlive) return false;
    const same = b.color === ba.color;
    if (this.isEffect('NO_ATTACK')) {
      if (this.isEffect('REGENE') !== same) return false;
      return (['CRITICAL', 'DEATH', 'SLEEP', 'CHARM', 'POISON', 'WET', 'ATTACK_UP', 'GUARD_UP', 'UPPER', 'CHOP', 'REFRESH', 'OIL', 'CURE'] as const)
        .some((e) => this.isPossible(b, e));
    }
    if (b.isType('CHARM')) return true;
    const d = this.damage(b);
    if (d === 0) return this.isEffect('REGENE') ? same : !same;
    if (d < 0 && b.hp >= b.hpMax) return false;
    let flag = !same;
    if (ba.isType('CHARM')) flag = !flag;
    if (d < 0) flag = !flag;
    return flag;
  }

  searchTargets(): boolean {
    if (this.isEffect('COUNTER_ABLE') && !this.target) return false;
    this.targets = ctx.charas.filter((b) => this.isTarget(b) && ctx.V.get(4, 0, b.x, b.y) !== 0);
    return this.targets.length !== 0;
  }

  selectTarget(b: Body | null): void {
    this.target = b;
    if (!b) { ctx.uw.closeHPanel(); return; }
    if (!this.targets) this.targets = [b];
    this.meichu = this.hitValue(b, false);
    ctx.uw.setHPanel(b, this.ba, this.total(b), this.isHit());
  }

  // ---- 威力・倍率・命中 ----
  damage(b: Body): number {
    const ba = this.ba, land = getLand(b);
    let k = 0, l = 0;
    switch (this.data.damageType) {
      case 'SWORD': k = ba.str; l = guard(b); break;
      case 'MAGIC': k = ba.mst; l = b.mdf; break;
      case 'SWORD_ALL': k = ba.str; break;
      case 'MAGIC_ALL': k = ba.mst; break;
    }
    const mul = (cond: boolean, r: number): void => { if (cond) k = Math.trunc(k * r); };
    const ice = this.isEffect('ICE'), thunder = this.isEffect('THUNDER'), fire = this.isEffect('FIRE');
    if (ba.isType('ATTACK_UP')) k += idiv(ba.str + ba.mst, 4);
    if (b.isType('GUARD_UP')) k -= idiv(guard(b) + b.mdf, 4);
    mul(ice && isSleeping(b), 1.25);
    mul(thunder && b.isType('CHARM'), 1.25);
    mul(ice && b.isType('CLOSE'), 1.25);
    mul(thunder && b.isType('CLOSE'), 1.25);
    mul(fire && b.isType('OIL'), 1.5);
    mul(thunder && land === LAND.SEA, 1.5);
    mul(ice && land === LAND.ICE, 1.5);
    mul(ba.isType('DRAGON_KILLER') && b.isType('DRAGON'), 1.5);
    mul(ba.isType('UNDEAD_KILLER') && b.isType('UNDEAD'), 1.5);
    const d = Math.max(0, k - l);
    return this.isEffect('REGENE') && !b.isType('UNDEAD') && d !== 0 ? -d : d;
  }

  /** ダメージ倍率（%） */
  rate(b: Body): number {
    const land = getLand(b);
    const e = (x: AttackEffect) => this.isEffect(x), t = (x: Attr) => b.isType(x);
    let j = 100;
    if (e('DAMAGE_200')) j += 100;
    if (e('DAMAGE_300')) j += 200;
    if (e('DAMAGE_150')) j += 50;
    if (e('FIRE') && t('FIRE_200')) j += 100;
    if (e('ICE') && t('ICE_200')) j += 100;
    if (e('THUNDER') && t('THUNDER_200')) j += 100;
    if (e('SORA_200') && land === LAND.SKY) j += 100;
    if (e('MIZU_200') && land === LAND.SEA) j += 100;
    if (e('RIKU_150') && land === LAND.LAND) j += 50;
    if (e('DRAGON_200') && t('DRAGON')) j += 100;
    if (e('UNDEAD_200') && t('UNDEAD')) j += 100;
    if (isSleeping(b)) j += 150;
    const half = (c: boolean): void => { if (c) j = idiv(j, 2); };
    half(e('FIRE') && t('CLOSE'));
    half(e('FIRE') && t('FIRE_50'));
    half(e('ICE') && t('ICE_50'));
    half(e('THUNDER') && t('THUNDER_50'));
    half(e('FIRE') && land === LAND.SEA);
    half(e('FIRE') && land === LAND.ICE);
    half(weaponGroup(this.data.attackN1) === 1 && t('SWORD_50'));
    // 回復の技は減らさない（死霊には回復がダメージになるので減らす）
    half(ctx.magicHalf && this.data.damageType.startsWith('MAGIC') && t('MAGIC_50') && (!e('REGENE') || t('UNDEAD')));
    // 水中の相手には、水中用・電撃以外の攻撃は半減
    if ((b.moveType === 'SWIM' || b.moveType === 'TWIN') && (land === LAND.SEA || land === LAND.POOL)
      && !e('MIZU_100') && !e('THUNDER')) {
      const mine = getLand(this.ba);
      half(mine === LAND.SKY || mine === LAND.LAND);
    }
    if (e('RIKU_0') && land !== LAND.LAND) j = 0;
    // LAND.POOL は毒沼・油沼・溶岩。濡れと油まみれは、立っている場所や飛行に関係なく効く
    const soaked = land === LAND.SEA || (ctx.wideWave && (land === LAND.POOL || t('CLOSE') || t('OIL')));
    if (e('MIZU_0') && !soaked) j = 0;
    if (e('FIRE') && t('FIRE_0')) j = 0;
    if (e('ICE') && t('ICE_0')) j = 0;
    if (e('THUNDER') && t('THUNDER_0')) j = 0;
    return j;
  }
  total(b: Body): number { return idiv(this.damage(b) * this.rate(b), 100); }

  /** 命中値。相手の蓄積と足して 16 以上なら当たる */
  private hitValue(b: Body, random: boolean): number {
    const ba = this.ba;
    if (ba.hit === 0) return 0;
    if (this.isEffect('HICHU')) return 16;
    let i = 32 - idiv(b.mis * 32, ba.hit);
    if (random) i += Luck.swing(1, ba);
    if (this.isEffect('HIT_12')) i += 12;
    if (this.isEffect('HIT_4')) i += 4;
    if (this.isEffect('MISS_4')) i -= 4;
    if (isSleeping(b)) i = Math.max(16 - b.store, i);
    if (b.isType('RIKU')) i = Math.max(16 - b.store, i);
    i = this.isEffect('COMBO') ? Math.max(2, i) : mid(2, i, 32 - b.store - 1);
    if (ba.isType('ATTACK_UP')) i += 2;
    if (b.isType('GUARD_UP')) i -= 2;
    return i;
  }
  isHit(): boolean {
    const b = this.target!;
    if (this.isEffect('HICHU') || isSleeping(b) || b.isType('RIKU')) return true;
    return this.hitValue(b, false) + b.store > 16;
  }

  /** 「防御低下」で下げる量。使う側の魔法の6分の1 */
  private guardLoss(): number { return idiv(this.ba.mst, 6); }

  /** 追加効果が相手に通るか */
  isPossible(b: Body, e: AttackEffect): boolean {
    const ba = this.ba, t = (x: Attr) => b.isType(x);
    if (e === 'CURE') return this.isEffect(e) && ailments(b).length > 0;
    // 防御低下だけは、全部無効の相手にも効く
    if (!this.isEffect(e) || (t('ANTI_ALL') && e !== 'GUARD_DOWN')) return false;
    if (e === 'CRITICAL' || e === 'DEATH') {
      if (t('NKILL') || ba.level < b.level || t('GUARD_UP')) return false;
    }
    if (e === 'SLEEP' || e === 'CHARM') {
      if (b.mdf * 2 >= ba.mst || t('GUARD_UP')) return false;
    }
    switch (e) {
      case 'CRITICAL': return !t('ANTI_CRITICAL') && (t('POISON') || guard(b) < ba.str);
      case 'DEATH':
        if (t('UNDEAD') || t('ANTI_DEATH')) return false;
        return t('POISON') || (b.mdf < ba.mst && b.hp <= idiv(b.hpMax * 3, 4));
      case 'SLEEP': return !t('SLEEP') && !t('ANTI_SLEEP');
      case 'CHARM': return !t('ANTI_CHARM') && !t('CHARM');
      case 'WET': return !t('CLOSE');
      case 'OIL': return !t('OIL');
      case 'POISON': return !t('ANTI_POISON') && !t('POISON');
      case 'ATTACK_UP': return !t('ATTACK_UP');
      case 'GUARD_UP': return !t('GUARD_UP');
      case 'GUARD_DOWN': return this.guardLoss() > 0 && guard(b) > 0 && !t('GUARD_UP');
      case 'UPPER': return getLand(b) !== LAND.SKY;
      case 'REFRESH': return ctx.V.get(3, 0, b.x, b.y) !== 0;
      default: return true;
    }
  }

  // ---- 実行 ----
  private async anime(hitting: boolean): Promise<void> {
    const { ba, data } = this, uw = ctx.uw;
    const from = { x: ba.x, y: ba.y };
    const to = this.target ? { x: this.target.x, y: this.target.y } : this.point;
    const once = { ALL: 2, SOME_ARROW: 5, ROTATE: 6 } as Record<string, number>;
    const each = { SINGLE: 1, SINGLE_ARROW: 3 } as Record<string, number>;
    if (!hitting && once[data.animeType]) await uw.setAnime(once[data.animeType], data.animeN1, from, to);
    else if (hitting && each[data.animeType]) await uw.setAnime(each[data.animeType], data.animeN1, from, to);
    else if (!hitting && data.animeType.startsWith('LASER')) {
      const n = this.tt[4];
      if (this.tt[3] === 2) {
        if (this.face === 0) to.x = Math.max(0, from.x - n);
        if (this.face === 1) to.x = Math.min(19, from.x + n);
        if (this.face === 2) to.y = Math.max(0, from.y - n);
        if (this.face === 3) to.y = Math.min(14, from.y + n);
      }
      await uw.setAnime(4, data.animeN1, from, to);
    }
  }

  async attack(): Promise<void> {
    const uw = ctx.uw, V = ctx.V;
    await this.anime(false);
    let targets = this.targets ?? [];
    if (this.target) targets = [this.target, ...targets.filter((b) => b !== this.target)];
    else { this.target = targets[0]; uw.setAPanel(this, null); }
    this.targets = targets;
    for (let i = 0; i < targets.length; i++) {
      const b = (this.target = targets[i]);
      this.meichu = this.hitValue(b, true);
      uw.setHPanel(b, this.ba, this.total(b), this.isHit());
      if (i > 0) uw.setAPanel(this, null);
      if (V.get(3, 0, b.x, b.y) === 2) V.set(3, 0, b.x, b.y, 0);
      if (await this.miss(b)) continue;
      if (await this.critical(b)) continue;
      if (await this.main(b)) continue;
      await this.addEffects(b);
      await uw.sleep(300);
    }
    this.useEnergy();
  }

  private async miss(b: Body): Promise<boolean> {
    if (this.meichu + b.store >= 16) return false;
    b.store += this.meichu;
    this.meichu = 0;
    await this.anime(true);
    ctx.uw.hpdamage(0);
    await ctx.uw.setAnime(-5, 0, pt(b), pt(b));
    await ctx.uw.sleep(500);
    return true;
  }

  private async critical(b: Body): Promise<boolean> {
    let kind: [number, number] | null = null;
    if (this.isPossible(b, 'CRITICAL') && Luck.swing(1, this.ba) === 1) kind = [-6, 3];
    else if (this.isPossible(b, 'DEATH')) kind = [-7, 5];
    if (!kind) return false;
    const uw = ctx.uw, p = pt(b);
    uw.hpdamage(b.hpMax);
    await uw.setAnime(1, kind[0], p, p);
    await uw.setAnime(-3, 0, p, p);
    await uw.setAnime(-6, kind[1], p, p);
    await uw.sleep(200);
    await uw.hphenka();
    b.hp = 0;
    await uw.dead(this);
    uw.closeNPanel();
    return true;
  }

  /** 命中値を1ずつ蓄積に移し、16 たまるたびに1回当たる。倒したら true */
  private async main(b: Body): Promise<boolean> {
    const uw = ctx.uw;
    if (this.isEffect('NO_ATTACK')) {
      b.store = (b.store + this.meichu) % 16;
      this.meichu = 0;
      await this.anime(true);
      return false;
    }
    let sum = 0;
    while (this.meichu > 0) {
      b.store++;
      this.meichu--;
      if (b.store >= 16) {
        await this.anime(true);
        const d = this.total(b);
        // Luck は原作と同じ順番で1回だけ引く
        sum += d >= 0 ? Math.max(1, d + Luck.swing(1, this.ba)) : Math.min(-1, d - Luck.swing(1, this.ba));
        uw.hpdamage(sum);
        await uw.setNPanel(b, sum);
        b.store -= 16;
      }
    }
    await uw.sleep(200);
    await uw.hphenka();
    b.hp = mid(0, b.hp - sum, b.hpMax);
    if (b.hp > 0) return false;
    await uw.dead(this);
    uw.closeNPanel();
    await uw.sleep(300);
    return true;
  }

  private async addEffects(b: Body): Promise<void> {
    const uw = ctx.uw, V = ctx.V, p = pt(b);
    const show = (n: number) => uw.setAnime(-7, n, p, p);
    const bind = async (n: number, a: Attr): Promise<void> => {
      if (b.isType('S_LOCK')) { b.setTypeState('S_LOCK', false); return; }
      await show(n);
      b.setTypeState(a, true);
      b.setTypeState('S_LOCK', false);
      b.setTypeState('S_WAIT', true);
    };
    const hold = async (n: number, a: Attr): Promise<void> => {
      await show(n);
      b.setTypeState(a, true);
      b.setTypeState('S_WAIT', true);
    };
    const swap = async (n: number, a: Attr, opposite: Attr): Promise<void> => {
      await show(n);
      if (b.isType(opposite)) { b.setTypeState(opposite, false); V.set(5, 0, b.x, b.y, 0); } else b.setTypeState(a, true);
    };
    if (this.isPossible(b, 'SLEEP')) await bind(1, ctx.sleeping);
    if (this.isPossible(b, 'CHARM')) await bind(6, 'CHARM');
    if (this.isPossible(b, 'POISON')) await swap(2, 'POISON', 'HEAL');
    if (this.isPossible(b, 'HEAL')) await swap(7, 'HEAL', 'POISON');
    if (this.isPossible(b, 'WET')) await hold(3, 'CLOSE');
    if (this.isPossible(b, 'OIL')) await hold(10, 'OIL');
    if (this.isPossible(b, 'ATTACK_UP')) await hold(4, 'ATTACK_UP');
    if (this.isPossible(b, 'GUARD_UP')) await hold(5, 'GUARD_UP');
    if (this.isPossible(b, 'GUARD_DOWN')) {
      await show(13);
      b.guardLoss = (b.isType('GUARD_DOWN') ? b.guardLoss : 0) + this.guardLoss();
      b.setTypeState('GUARD_DOWN', true);
    }
    if (this.isPossible(b, 'UPPER')) await swap(8, 'SORA', 'RIKU');
    if (this.isPossible(b, 'CHOP')) await swap(9, 'RIKU', 'SORA');
    if (this.isPossible(b, 'CURE')) {
      for (const a of ailments(b)) b.setTypeState(a, false);
      V.set(5, 0, b.x, b.y, b.isType('GUARD_UP') ? 5 : b.isType('ATTACK_UP') ? 4 : b.isType('HEAL') ? 7 : 0);
      await uw.setAnime(1, -1, p, p);
    }
    if (this.isPossible(b, 'REFRESH')) { V.set(3, 0, b.x, b.y, 0); await uw.setAnime(1, -1, p, p); }
  }
}

/** かかっている状態異常 */
const ailments = (b: Body): Attr[] => ([ctx.sleeping, 'CHARM', 'POISON', 'CLOSE', 'OIL', 'GUARD_DOWN'] as Attr[]).filter((a) => b.isType(a));
const pt = (b: Body): Point => ({ x: b.x, y: b.y });
