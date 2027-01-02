// @ts-nocheck
import { createHash } from 'node:crypto';
import attacks from '../assets/data/AttackData.json';
import init from '../assets/data/init.json';
import campMap from '../assets/data/camp.txt';
import { STAGES } from '../src/ui/stages';
import { Body } from '../src/core/types';
import { ctx } from '../src/core/context';
import golden from './fixtures/golden.json';

/** 威力・命中・消費を原作から変えた技。比較のために元へ戻す */
const ORIGINAL_EFFECT: Record<string, [string, string]> = { 金の斧: ['DAMAGE_300', 'DAMAGE_200'], ギガスラッシュ: ['DAMAGE_200', 'MISS_4'] };
/** 必中から命中+4に変えた、動いても撃てる範囲魔法 */
export const AIMED = ['大魔法', 'アイスブレード', 'クリムゾンフレア', 'シャイニング', 'ポイズンストーム', 'ファイヤーリング', 'アイスリング', 'ファイヤーブレス', 'アイスブレス', 'ドラゴンブレス'];
export const attackData = attacks.map((a) => {
  if (AIMED.includes(a.name)) return { ...a, effect: a.effect.map((e) => (e === 'HIT_4' ? 'HICHU' : e)) };
  // タックルは威力1.5倍・防御を1消費に変えてある
  if (['フレイムタックル', 'アイスタックル'].includes(a.name)) return { ...a, energyType: 'NONE', energyCost: 0, effect: a.effect.filter((e) => e !== 'DAMAGE_150') };
  // サンダーストームは命中+4を足してある
  if (a.name === 'サンダーストーム') return { ...a, effect: a.effect.filter((e) => e !== 'HIT_4') };
  // 毒針は命中+4を外してある
  if (a.name === '毒針') return { ...a, effect: ['HIT_4', ...a.effect] };
  const c = ORIGINAL_EFFECT[a.name];
  return c ? { ...a, energyCost: 2, effect: a.effect.map((e) => (e === c[0] ? c[1] : e)) } : a;
});
const parse = (t: string): number[][] => t.trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
/** 原作にはマテリアルの枠がない。比較のために元の形へ戻す */
ctx.materialSlot = false;
/** 原作の魔法半減は名前だけで効かない */
ctx.magicHalf = false;
/** 原作の海波斬は水中の敵にだけ効く */
ctx.wideWave = false;
/** 原作は同じ武器系統の中でしか転職できない */
ctx.freeJob = false;
/** 原作は小物の数字もレベルアップの伸びに加わる */
ctx.itemGrowth = true;
export const slots = parse(campMap).map((r, y) => ([1, 4, 7, 10].includes(y) ? r.map((n, x) => (x === 6 || x === 13 ? 0 : n)) : r));
/** ステージ J の壁は木（サンゴ）に変えてある。比較のために元へ戻す */
export const rows = (n: number): number[][] => parse(STAGES[n - 1].map).map((r) => (n === 10 ? r.map((t) => (t === 2 ? 5 : t)) : r));
/** 武器・防具・小物の数字と能力、ドラゴンローブの数字と技、ドラゴンキラーの技の場所は原作から変えてある。比較のために元へ戻す */
const ORIGINAL: Record<string, Record<string, unknown>> = {
  ラージシールド: { mis: 2, misMax: 20 },
  ヘビーシールド: { mis: 1, misMax: 10 },
  ミニシールド: { hit: 0, hitMax: 0, mis: 1, misMax: 10 },
  マジックガード: { attrList: [], hit: 2, hitMax: 20, mis: 2, misMax: 20 },
  ドラゴンローブ: { atk: [17, 0, 0, 0, 0, 0], str: 3, strMax: 30, def: 2, defMax: 20, mst: 3, mstMax: 30, mdf: 2, mdfMax: 20, hit: 3, hitMax: 30, mis: 2, misMax: 20 },
  聖なる盾: { attrList: ['UNDEAD_KILLER'] },
  炎獣のマント: { atk: [17, 0, 0, 0, 0, 0] },
  スノードロップ: { atk: [47, 0, 0, 0, 0, 0], attrList: ['ICE_50', 'FIRE_200'] },
  デスサイズ: { str: 10, strMax: 100, mst: 10, mstMax: 100 },
  ガントレット: { def: 2, defMax: 20, mdf: 2, mdfMax: 20 },
  油玉: { attrList: ['FIRE_200'] },
  カーバンクル: { attrList: ['ICE_50'] },
  ゴールドクロス: { attrList: ['THUNDER_200', 'SWORD_50'] },
  ガイコツ剣士: { mis: 12, misMax: 120 },
  重装ガイコツ: { mis: 12, misMax: 120 },
  鉄格子: { mis: 10, misMax: 100 },
  魔方陣: { mis: 10, misMax: 100 },
  '職：シーフ': { attrList: ['ANTI_POISON', 'MOVE_UP_2'] },
};
const original = (d: Record<string, unknown>): Record<string, unknown> => ({
  ...d, ...ORIGINAL[d.name as string], ...(String(d.atk) === '60,123,0,0,0,0' ? { atk: [60, 0, 0, 123, 0, 0] } : {}),
});
/** ステージ G のソードマスターの技は、F と同じものに変えてある。比較のために元へ戻す */
const gigaSlash = (d: Record<string, unknown>): Record<string, unknown> => (d.name === 'ソードマスター' ? { ...d, atk: [19, 0, 0, 63, 0, 0] } : d);
/** ヒツジは移動を軽くし、ステージ C・E では魔法と命中も上げ、C では島から動かないようにしてある。比較のために元へ戻す */
const slow = (d: Record<string, unknown>): Record<string, unknown> => (d.name === 'ヒツジ' ? { ...d, moveType: 'HEAVY', moveStep: 4 } : d);
const sheep = (d: Record<string, unknown>): Record<string, unknown> => (d.name === 'ヒツジ' ? { ...slow(d), hit: 21, hitMax: 210, mst: 0, mstMax: 0, range: 6, limitTurn: 0 } : d);
/** ステージ T のウィッチの技は、魔法とメルトダウンに変えてある。比較のために大魔法と誘惑の鞭へ戻す */
const witch = (d: Record<string, unknown>): Record<string, unknown> => (d.name === 'ウィッチ' ? { ...d, atk: [10, 0, 0, 53, 0, 0] } : d);
/** ステージ M〜O の仲間の、変えた能力の元の値。比較のために戻す */
const MEMBERS: Record<string, Record<string, number>> = {
  シルク: { hpMax: 18, def: 3, defMax: 30 },
  'ケットシ－': { moveStep: 3 },
  ケルベロス: { moveStep: 5 },
  イフリート: { moveStep: 5, str: 18, strMax: 180, hit: 21, hitMax: 210, mis: 12, misMax: 120 },
};
const member = (d: Record<string, unknown>): Record<string, unknown> => ({ ...d, ...MEMBERS[d.name as string] });
/** ステージ E は、クリア報酬をポイズンダガーに変え、高速ねこの持ち物を職：ファイターからファイアソードに変えてある。ファイターはステージ A へ移した。比較のために元へ戻す */
const isFighter = (d: Record<string, unknown>): boolean => d.name === '職：ファイター';
const reward = (d: Record<string, unknown>): Record<string, unknown> => {
  if (d.name === 'ファイアソード') return { ...d, x: 2, y: 3, goalX: 0, goalY: 0 };
  if (d.name === 'ポイズンダガー') return { ...STAGES[0].enemies.find(isFighter), x: 17, y: 0, goalX: 16, goalY: 0 };
  return sheep(d);
};
const RESTORE: Record<string, typeof sheep> = { E03: sheep, E05: reward, E07: gigaSlash, E13: member, E14: member, E15: member, E17: slow, E20: witch };
/** 'init' または 'E01' など */
export const bodies = (f: string): Body[] => (f === 'init' ? init as Record<string, unknown>[] : STAGES[Number(f.slice(1)) - 1].enemies)
  .filter((d) => f !== 'E01' || !isFighter(d)).map(original).map(RESTORE[f] ?? ((d) => d)).map(Body.from);

const count: Record<string, [number, number]> = {};
export function check(kind: 'battle' | 'camp' | 'card', id: string, lines: string[]): void {
  const hash = createHash('sha256').update(lines.join('\n') + '\n').digest('hex').slice(0, 16);
  const c = (count[kind] ??= [0, 0]);
  c[0]++;
  if (hash !== (golden[kind] as Record<string, string>)[id]) { c[1]++; process.exitCode = 1; console.error(`不一致: ${kind} ${id}`); }
}
process.on('exit', () => { for (const [k, [n, ng]] of Object.entries(count)) console.log(`${k}: ${n} 件中 ${n - ng} 件が原作と一致`); });
