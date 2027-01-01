import { ATTR_TEXT, Body, MOVE_TYPES } from './types';
import { ctx } from './context';

/** 次に行けるマップ [左, 右]。添字は最後にクリアしたマップ番号（stages.txt） */
const ROUTES = [
  [1, 1], [2, 2], [3, 3], [4, 5], [6, 7], [6, 7], [8, 9], [8, 9], [10, 11], [10, 11], [12, 13], [12, 13], [14, 15], [14, 15],
  [16, 17], [16, 17], [18, 19], [18, 19], [20, 21], [20, 21], [22, 23], [22, 23], [24, 25], [24, 25], [26, 1], [26, 1], [1, 1],
];
export const FINAL_MAP = 26;
/** 最終ステージをクリアすると、ステージセレクトで選べるようになるおまけ。道筋には入らない */
export const EXTRA_MAP = 27;

/** ゲームの進み具合（SaveData.java） */
export class Progress {
  mapNum = 0;
  enemyLevel = 0;
  reverse = false;
  /** おまけをクリアした回数。最終ステージの周回とは別に数える */
  extraLevel = 0;
  allClear = false;
  score = 0;
  turn = 0; dead = 0; kill = 0; item = 0; escape = 0; stage = 0;
  /** ミリ秒 */
  playTime = 0;
  /** 見つけたアイテム（絵の番号:名前）と覚えた技。アイテム収集の部屋を作るときのための記録 */
  items: string[] = [];
  skills: number[] = [];
  /** 一度でもクリアしたマップ。ステージセレクトで選べる */
  cleared: number[] = [];

  get routes(): [number, number] { return ROUTES[this.mapNum] as [number, number]; }
  get isFirst(): boolean { return this.mapNum === 0; }

  /** ステージセレクトで「次」になるマップ。最終面の手前にある、最初のマップへ戻る道は含めない */
  get nexts(): number[] {
    const [l, r] = this.routes;
    return r > l ? [l, r] : [l];
  }
  get extraOpen(): boolean { return this.cleared.includes(FINAL_MAP); }
  /** 分かれ道で選ばず、クリアしないまま通り過ぎたマップと、まだクリアしていないおまけ。いつでも行ける */
  get skipped(): number[] {
    const { cleared, nexts } = this, open = new Set(cleared.flatMap((m) => ROUTES[m] ?? []));
    if (this.extraOpen) open.add(EXTRA_MAP);
    return [...open].filter((m) => !cleared.includes(m) && !nexts.includes(m)).sort((a, b) => a - b);
  }
  /** そのマップの敵の周回数。進みすぎたときは原作と同じ式で下げる */
  enemyLevelAt(map: number): number {
    const k = map === EXTRA_MAP ? 'extraLevel' : 'enemyLevel';
    if (this[k] >= 16) this[k] = Math.trunc(this[k] / 8) - 2;
    return this[k];
  }
  /** マップを上下左右逆にするか。周回ごとに入れ替わる */
  reverseAt(map: number): boolean { return map === EXTRA_MAP ? this.extraLevel % 2 === 1 : this.reverse; }
  /** replay は前のステージを選び直したとき。次に行く場所は変えず、初めてのクリアだけをステージ数に数える */
  stageClear(map: number, replay = false): void {
    const isNew = !this.cleared.includes(map);
    if (isNew) this.cleared = [...this.cleared, map].sort((a, b) => a - b);
    if (isNew || !replay) this.stage++;
    if (map === EXTRA_MAP) this.extraLevel++;
    if (replay) return;
    if (map === FINAL_MAP) {
      if (!this.allClear) { this.score = this.speedScore; this.allClear = true; }
      this.enemyLevel++;
      this.reverse = !this.reverse;
    }
    this.mapNum = map;
  }
  /** 速さスコア（Rank.java） */
  get speedScore(): number {
    if (this.allClear) return this.score;
    return this.stage * 5000 + this.item * 50 + this.kill * 50 - this.turn * 100 - this.dead * 100 - this.escape * 500 - Math.trunc(this.playTime / 60000);
  }
  record(bodies: Body[]): void {
    const items = new Set(this.items), skills = new Set(this.skills);
    for (const b of bodies) {
      if (b.kind === 'WAZA') skills.add(b.level);
      else if (b.isPlayer) b.atk.forEach((n) => { if (n) skills.add(n); });
      if (b.kind !== 'WAZA' && b.kind !== 'CHARA') items.add(`${b.img}:${b.name}`);
    }
    this.items = [...items];
    this.skills = [...skills].sort((a, b) => a - b);
  }
}

/**
 * クリアの記録がない古いセーブデータのために、進み具合から推定する。
 * 分かれ道でどちらを通ったかは残っていないので、今いる場所より前は両方をクリア済みとみなす
 */
function guessCleared(p: Progress): number[] {
  const maps = Array.from({ length: FINAL_MAP }, (_, i) => i + 1);
  return maps.filter((m) => p.allClear || m === p.mapNum || (m < p.mapNum && ROUTES[m][0] !== ROUTES[p.mapNum][0]));
}

export function stageName(map: number, first = false): string {
  return first ? 'Tutorial' : map === FINAL_MAP ? 'Final Stage' : map === EXTRA_MAP ? 'Extra Stage' : 'Stage ' + String.fromCharCode(64 + map);
}

export interface SaveData {
  game: 'dragon2-web';
  version: 1;
  savedAt: number;
  progress: Record<string, unknown>;
  bodies: Record<string, unknown>[];
}

export function makeSave(progress: Progress, bodies: Body[]): SaveData {
  return structuredClone({
    game: 'dragon2-web', version: 1, savedAt: Date.now(), progress: { ...progress },
    bodies: bodies.map((b) => { const { attrs: _a, ...rest } = b as unknown as Record<string, unknown>; return rest; }),
  });
}

/** 壊れたデータや別のファイルを読み込まないように、中身を確かめて復元する。不正なら例外 */
export function restore(data: unknown): { progress: Progress; bodies: Body[]; savedAt: number } {
  const fail = (why: string): never => { throw new Error('セーブデータを読めません（' + why + '）'); };
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isObj(data) || data.game !== 'dragon2-web') return fail('このゲームのデータではありません');
  if (data.version !== 1) return fail('対応していない版です');
  if (!isObj(data.progress) || !Array.isArray(data.bodies) || data.bodies.length > 500) return fail('形式が違います');

  /** ひな形と同じ型の値だけを写す */
  const fill = <T extends object>(to: T, from: Record<string, unknown>): T => {
    for (const [k, v] of Object.entries(to)) {
      const n = from[k];
      if (n === undefined || k === 'attrs') continue;
      const ok = typeof v === 'number' ? Number.isSafeInteger(n) : Array.isArray(v) ? Array.isArray(n) : typeof n === typeof v;
      if (!ok) fail(k);
      (to as Record<string, unknown>)[k] = structuredClone(n);
    }
    return to;
  };
  const progress = fill(new Progress(), data.progress);
  if (!ROUTES[progress.mapNum]) fail('mapNum');
  if (progress.enemyLevel < 0 || progress.extraLevel < 0) fail('enemyLevel');
  if (data.progress.cleared === undefined) progress.cleared = guessCleared(progress);
  if (!progress.cleared.every((m) => Number.isInteger(m) && m >= 1 && m <= EXTRA_MAP)) fail('cleared');
  if (!progress.items.every((s) => typeof s === 'string') || !progress.skills.every((n) => !!ctx.attacks[n])) fail('記録');

  const bodies = data.bodies.map((src) => {
    if (!isObj(src)) return fail('bodies');
    const b = fill(new Body(), src);
    if (b.name.length > 40 || !Object.hasOwn(MOVE_TYPES, b.moveType)) fail(b.name);
    if (!['CHARA', 'CLASS', 'WEPON', 'ARMOR', 'ITEM', 'DOLL', 'WAZA'].includes(b.kind) || !['NONE', 'BLUE', 'RED', 'GREEN'].includes(b.color)) fail(b.name);
    if (![6, 7, 9].includes(b.atk.length) || !b.atk.every((n) => !!ctx.attacks[n]) || !b.attrList.every((a) => Object.hasOwn(ATTR_TEXT, a))) fail(b.name);
    if (b.x < 0 || b.x > 19 || b.y < 0 || b.y > 14 || b.img < 0 || b.img > 179 || b.hpMax < 0) fail(b.name);
    b.newType();
    return b;
  });
  if (!bodies.some((b) => b.kind === 'CHARA' && b.isPlayer)) fail('キャラがいません');
  return { progress, bodies, savedAt: Number(data.savedAt) || 0 };
}
