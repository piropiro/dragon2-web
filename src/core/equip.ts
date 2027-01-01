import { Body, idiv } from './types';
import { ctx } from './context';
import { Luck } from './luck';

const STATS = ['str', 'def', 'mst', 'mdf', 'hit', 'mis'] as const;
const STAT_TEXT = { str: '攻撃力', def: '防御力', mst: '魔法力', mdf: '抵抗力', hit: '命中率', mis: '回避率' };
type Stat = (typeof STATS)[number];
const max = (s: Stat) => `${s}Max` as `${Stat}Max`;

/** 敵を倒すと手に入る赤・青・緑のマテリアルか。原作では小物と同じ種類として扱う */
export const isMaterial = (b: Body): boolean => b.kind === 'ITEM' && b.img >= 58 && b.img <= 60;
/** キャラの右に並ぶ装備の数: 職業・武器・防具・小物・マテリアル */
export const slotCount = (): number => (ctx.materialSlot ? 5 : 4);

/** マテリアルの枠がなかった頃の配置を、今の枠に合わせる。何度呼んでも結果は同じ */
export function splitMaterials(bodies: Body[]): void {
  const at = (x: number, y: number): Body | undefined => bodies.find((b) => b.x === x && b.y === y);
  /** 倉庫の空きへ。いっぱいなら編成の行の間に置く */
  const stash = (b: Body): void => {
    for (const [x0, x1, rows] of [[14, 19, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]], [0, 13, [2, 3, 5, 6, 8, 9, 11, 12, 0]]] as [number, number, number[]][]) {
      for (const y of rows) for (let x = x0; x <= x1; x++) if (!at(x, y)) { b.x = x; b.y = y; return; }
    }
  };
  for (const x of [1, 8]) for (const y of [1, 4, 7, 10]) {
    const loose = at(x + 5, y), item = at(x + 4, y);
    if (loose && !isMaterial(loose)) stash(loose);
    if (!item || !isMaterial(item)) continue;
    const other = at(x + 5, y);
    if (other) stash(other);
    item.x = x + 5;
    // 覚えていた固有技も引き継ぐ
    const owner = at(x, y);
    if (owner?.kind === 'CHARA' && owner.atk[5] !== 0 && owner.atk[5] === item.atk[0]) { owner.atk[6] = owner.atk[5]; owner.atk[5] = 0; }
  }
}

/** 固有技の枠。atk は 0 基本 / 1 武器 / 2 防具 / 3・4 職業 / 5 小物 / 6 マテリアル / 7・8 固有 */
const OWN = 7, SKILL_SLOTS = 9;
/**
 * 仲間が初めから持っている技を固有の枠へ移し、職業の技を覚えても消えないようにする。
 * すでに消えていた固有技は、仲間になる前のデータ（sources）から戻す。何度呼んでも結果は同じ
 */
export function keepOwnSkills(bodies: Body[], sources: Body[]): void {
  const same = (a: Body, b: Body): boolean => (['HERO', 'SISTER'] as const).some((t) => a.attrList.includes(t) && b.attrList.includes(t)) || (a.name === b.name && a.img === b.img);
  for (const b of bodies) {
    if (b.kind !== 'CHARA' || b.atk.length >= SKILL_SLOTS) continue;
    const found = sources.filter((s) => s.kind === 'CHARA' && same(s, b)).map((s) => [s.atk[3], s.atk[4]].filter((n) => n !== 0));
    // 同じ名前でも固有技が違うことがあるので、今持っている技と合うものを優先する
    const own = found.find((l) => l.some((n) => n === b.atk[3] || n === b.atk[4])) ?? found[0] ?? [];
    const job = [b.atk[3], b.atk[4]].filter((n) => n !== 0 && !own.includes(n));
    b.atk = [b.atk[0], b.atk[1], b.atk[2], job[0] ?? 0, job[1] ?? 0, b.atk[5], b.atk[6] ?? 0, own[0] ?? 0, own[1] ?? 0];
  }
}
const AIR_SLASH = 121, GIGA_SLASH = 63, DREAM_ARROW = 136, CRIMSON_THRUST = 137, CHARM_WHIP = 53, MELTDOWN = 138;
/** 前に仲間にしたキャラの、差し替えた固有技。[前の技, 今の技] */
const REPLACED: Record<string, [number, number]> = { ソードマスター: [GIGA_SLASH, AIR_SLASH], ウィッチ: [CHARM_WHIP, MELTDOWN] };
/** 前に仲間にしたキャラの固有技を、今のものにそろえる。keepOwnSkills より先に呼ぶ */
export function fixOwnSkills(bodies: Body[]): void {
  for (const b of bodies) {
    const c = b.kind === 'CHARA' ? REPLACED[b.name] : undefined;
    if (c) b.atk = b.atk.map((n) => (n === c[0] ? c[1] : n));
  }
}
/** 敵のときは使わず、仲間になると覚える固有技。keepOwnSkills の後に呼ぶ */
const JOIN_SKILLS: Record<string, number> = { シルク: GIGA_SLASH, ヒツジ: DREAM_ARROW, レオナ: CRIMSON_THRUST };
export function addJoinSkills(bodies: Body[]): void {
  for (const b of bodies) {
    const n = b.kind === 'CHARA' ? JOIN_SKILLS[b.name] : undefined;
    if (n && !b.atk.includes(n)) b.atk[b.atk[OWN] === 0 ? OWN : OWN + 1] = n;
  }
}
/** 前に仲間にしたヒツジの移動を、今のものにそろえる。魔法は、今の初めの値より低ければ上げる */
export function fixSheep(bodies: Body[]): void {
  for (const b of bodies) {
    if (b.kind !== 'CHARA' || b.name !== 'ヒツジ') continue;
    b.moveType = 'LITE'; b.moveStep = 5;
    b.mstMax = Math.max(b.mstMax, 140);
  }
}
/** 一覧に出す技。固有技を基本の技のすぐ後に並べる */
export const skillList = (b: Body): number[] => [b.atk[0], ...b.atk.slice(OWN), ...b.atk.slice(1, OWN)].filter((n) => n !== 0);

/** 直す前に手に入れたドラゴンキラーの「竜斬り」を、武器の技として覚えられる場所へ移す */
export function fixDragonKiller(bodies: Body[]): void {
  for (const b of bodies) if (b.kind === 'WEPON' && b.atk[1] === 0 && b.atk[3] !== 0) { b.atk[1] = b.atk[3]; b.atk[3] = 0; }
}

/** 原作の技の数。ドールの材料から技を決める計算に使う。技を増やしても、同じ材料から同じ技が出るように固定する */
const DOLL_SKILLS = 135;

/** 装備・経験値・レベルアップ（Equip.java） */
export class Equip {
  constructor(readonly bodies: Body[]) {}

  /** ユニットの goalX/goalY が装備欄の行を表し、その右のマスに装備品が並ぶ */
  private slot(b: Body, i: number): Body | null {
    return this.bodies.find((e) => e.color === 'GREEN' && e.x === b.goalX + i && e.y === b.goalY) ?? null;
  }
  have(b: Body): boolean {
    return this.bodies.some((e) => e.img === b.img && e.name === b.name && !(e.y === 14 && e.x >= 14));
  }

  /** 出撃するユニット。後ろから順に配置される */
  getPlayers(): Body[] {
    const list: Body[] = [];
    for (let i = 4; i >= 0; i--) {
      const b = this.bodies.find((e) => e.x === 1 && e.y === 1 + i * 3);
      if (!b) continue;
      b.color = 'BLUE';
      this.equip(b);
      list.push(b);
    }
    return list;
  }

  /** 交代できる補欠。レギュラーの7マス右に置いたキャラ */
  getReserve(b: Body): Body | null {
    if (!b.isPlayer) return null;
    const r = this.bodies.find((e) => e.isPlayer && e.goalX === b.goalX + 7 && e.goalY === b.goalY) ?? null;
    if (r) this.equip(r);
    return r;
  }
  search(x: number, y: number): Body | null { return this.bodies.find((e) => e.x === x && e.y === y) ?? null; }

  equip(b: Body): void {
    b.setMax();
    b.newType();
    if (b.kind === 'DOLL') { this.equipDoll(b); return; }
    for (let i = 1; i <= slotCount(); i++) {
      const e = this.slot(b, i);
      if (!e) continue;
      b.mergeTypeState(e.attrList);
      if (i >= 2) for (const s of STATS) b[s] += e[s];
    }
    this.learn(b);
    restrict(b);
  }

  private equipDoll(b: Body): void {
    for (let i = 2; i < 12; i++) {
      const e = this.slot(b, i);
      if (!e) continue;
      for (const s of STATS) b[s] += e[s];
      b.mergeTypeState(e.attrList);
    }
    b.atk[0] = this.slot(b, 2)?.atk[0] ?? 0;
    b.atk[2] = this.slot(b, 5)?.atk[0] ?? 0;
    b.atk[5] = this.slot(b, 6)?.atk[0] ?? 0;
    b.atk[1] = 0;
    const mats = [8, 9, 10, 11].map((i) => this.slot(b, i));
    if (mats.some((m) => !m)) return;
    const n = mats.map((m) => (m!.img % 3) + idiv(m!.img, 75) * 3);
    b.atk[1] = (n[0] + n[1] * 3 + n[2] * 9 + n[3] * 27) % DOLL_SKILLS;
  }

  /** 装備と熟練度から使える技を決める。新しく覚えた枠を返す */
  private learn(b: Body): boolean[] {
    const learned = new Array<boolean>(7).fill(false);
    const [job, weapon, armor, item] = [1, 2, 3, 4].map((i) => this.slot(b, i));
    if (job) b.atk[0] = job.atk[0];
    if (weapon) {
      b.atk[0] = weapon.atk[0];
      if (b.atk[1] !== weapon.atk[1]) b.atk[1] = 0;
    } else {
      b.atk[0] = ctx.attacks[b.atk[0]].attackN1;
      b.atk[1] = 0;
    }
    if (!armor || b.atk[2] !== armor.atk[0]) b.atk[2] = 0;
    if (!item || b.atk[5] !== item.atk[0]) b.atk[5] = 0;
    const material = ctx.materialSlot ? this.slot(b, 5) : null;
    if (ctx.materialSlot && (!material || b.atk[6] !== material.atk[0])) b.atk[6] = 0;
    const take = (i: number, e: Body | null, j: number, need: number): boolean => {
      if (!e || b.atk[i] === e.atk[j] || e.atk[j] === 0 || e.exp < need) return false;
      b.atk[i] = e.atk[j];
      return true;
    };
    learned[1] = take(1, weapon, 1, 100);
    learned[2] = take(2, armor, 0, 100);
    learned[5] = take(5, item, 0, 100);
    if (ctx.materialSlot) learned[6] = take(6, material, 0, 100);
    if (job && job.atk[1] !== 0 && job.atk[1] !== b.atk[3] && job.atk[1] !== b.atk[4] && !b.atk.includes(job.atk[1], OWN)) {
      if (b.atk[3] === 0) learned[3] = take(3, job, 1, 200);
      else {
        const old = b.atk[4];
        learned[4] = take(4, job, 1, 200);
        if (old !== 0 && learned[4]) b.atk[3] = old;
      }
    }
    return learned;
  }

  /** ba が bb を倒したときの経験値 */
  getExp(ba: Body, bb: Body): void {
    let i = bb.exp;
    if (ba.level !== 0) {
      if (bb.level === 0) i = Math.trunc(i * 1.5);
      else if (ba.level > bb.level) i = idiv(i, Math.min(ba.level - bb.level + 1, 4));
      else i += idiv(i * (bb.level - ba.level), 2);
    }
    ba.exp += i;
    bb.exp = 0;
    const doll = ba.kind === 'DOLL';
    for (let k = doll ? 2 : 1; k <= (doll ? 11 : slotCount()); k++) {
      const e = this.slot(ba, k);
      if (e) e.exp = Math.trunc(e.exp + (doll ? i * 1.5 : i));
    }
  }

  async levelup(b: Body): Promise<void> {
    const uw = ctx.uw;
    if (b.level === 0) {
      if (b.exp >= 1000) {
        b.exp -= 1000;
        uw.setMPanel(b.name + 'は'); uw.setMPanel('レベルが上がった。');
        this.statusUp(b);
        await uw.startMPanel(b);
      }
      for (let i = 2; i <= 11; i++) itemUp(this.slot(b, i));
      return;
    }
    for (let i = 1; i <= slotCount(); i++) itemUp(this.slot(b, i));
    while (b.exp >= 100) {
      b.exp -= 100;
      if (b.name.length <= 1) uw.setMPanel(b.name + 'はレベルが上がった。');
      else { uw.setMPanel(b.name + 'は'); uw.setMPanel('レベルが上がった。'); }
      this.statusUp(b);
      b.level++;
    }
    const learned = this.learn(b);
    ([[1, '武器'], [2, '防具'], [3, '職業'], [4, '職業'], [5, '小物'], [6, 'マテリアル']] as const).forEach(([i, s]) => {
      if (!learned[i]) return;
      const name = ctx.attacks[b.atk[i]].name;
      uw.setMPanel(s + 'レベルが上がった。');
      if (name.length <= 5) uw.setMPanel(name + 'を覚えた。');
      else { uw.setMPanel(name + 'を'); uw.setMPanel('覚えた。'); }
    });
    await uw.startMPanel(b);
  }

  /** レベルアップ。伸びは職業とマテリアルで決まる */
  private statusUp(b: Body): void {
    const oldHp = b.hpMax;
    const old = STATS.map((s) => idiv(b[max(s)], 10));
    // 原作はマテリアルも小物の枠に入る
    const job = this.slot(b, 1), item = ctx.itemGrowth ? this.slot(b, 4) : null, material = ctx.materialSlot ? this.slot(b, 5) : null;
    if (b.level === 0) {
      b.hpMax += 10;
      for (const s of STATS) b[max(s)] *= 2;
    } else if (!job) {
      b.hpMax += Luck.rnd(2);
      for (const s of STATS) b[max(s)] += Luck.rnd(12);
    } else {
      b.hpMax += idiv(job.hpMax + (item?.hpMax ?? 0) + (material?.hpMax ?? 0) + Luck.rnd(9), 10);
      for (const s of STATS) b[max(s)] += idiv(job[max(s)] + (item?.[max(s)] ?? 0) + (material?.[max(s)] ?? 0), 10);
    }
    restrict(b);
    const up = (text: string, k: number): number => {
      if (k > 0) ctx.uw.setMPanel(`${text}が ${k} 上がった。`);
      return k;
    };
    b.hp += up('ＨＰ', b.hpMax - oldHp);
    STATS.forEach((s, i) => { b[s] += up(STAT_TEXT[s], idiv(b[max(s)], 10) - old[i]); });
  }
}

function itemUp(e: Body | null): void {
  if (!e || e.exp < 1000) return;
  e.exp -= 1000;
  e.level += 10;
  e.hpMax = idiv(e.hpMax * 3, 2) + 1;
  for (const s of STATS) e[max(s)] = idiv(e[max(s)] * 3, 2) + 10;
  restrict(e);
}

export function restrict(b: Body): void {
  b.hpMax = Math.min(999, b.hpMax);
  for (const s of STATS) b[max(s)] = Math.min(9999, b[max(s)]);
}

/** 敵の能力に個体差を付ける（VPanel.java の randomize）。level は周回数で、1周ごとに約1.5倍 */
export function randomizeEnemies(enemies: Body[], level = 0): void {
  let j = 256;
  for (let k = level; k > 0; k--) j = Math.trunc(j * 1.5);
  for (const b of enemies) {
    if (b.level !== 0) b.level += level * 10;
    b.hpMax = idiv(b.hpMax * j, 256);
    for (const s of STATS) if (b[max(s)] !== 0) b[max(s)] = Math.max(0, idiv(b[max(s)] * j, 256) + Luck.swing(10, b) + 5);
    restrict(b);
    b.setMax();
    b.newType();
    if (b.color === 'RED' && !b.isType('ASK') && b.isType('TALKABLE')) for (const s of STATS) b[s] = Math.max(0, b[s] - 2);
    if (b.isType('POWERUP')) for (const s of STATS) b[s] = Math.min(999, idiv(b[s] * 3, 2));
  }
}
