// @ts-nocheck
import { createHash } from 'node:crypto';
import attacks from '../assets/data/AttackData.json';
import init from '../assets/data/init.json';
import campMap from '../assets/data/camp.txt';
import { STAGES } from '../src/ui/stages';
import { Body } from '../src/core/types';
import { ctx } from '../src/core/context';
import golden from './fixtures/golden.json';

/** 金の斧の威力は原作の2倍から3倍に変えてある。比較のために元へ戻す */
export const attackData = attacks.map((a) => (a.name === '金の斧' ? { ...a, effect: a.effect.map((e) => (e === 'DAMAGE_300' ? 'DAMAGE_200' : e)) } : a));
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
  ミニシールド: { hit: 0, hitMax: 0, mis: 1, misMax: 10 },
  マジックガード: { attrList: [], hit: 2, hitMax: 20, mis: 2, misMax: 20 },
  ドラゴンローブ: { atk: [17, 0, 0, 0, 0, 0], str: 3, strMax: 30, def: 2, defMax: 20, mst: 3, mstMax: 30, mdf: 2, mdfMax: 20, hit: 3, hitMax: 30, mis: 2, misMax: 20 },
  聖なる盾: { attrList: ['UNDEAD_KILLER'] },
  デスサイズ: { str: 10, strMax: 100, mst: 10, mstMax: 100 },
  ガントレット: { def: 2, defMax: 20, mdf: 2, mdfMax: 20 },
  油玉: { attrList: ['FIRE_200'] },
  ゴールドクロス: { attrList: ['THUNDER_200', 'SWORD_50'] },
};
const original = (d: Record<string, unknown>): Record<string, unknown> => ({
  ...d, ...ORIGINAL[d.name as string], ...(String(d.atk) === '60,123,0,0,0,0' ? { atk: [60, 0, 0, 123, 0, 0] } : {}),
});
/** 'init' または 'E01' など */
export const bodies = (f: string): Body[] => (f === 'init' ? init as Record<string, unknown>[] : STAGES[Number(f.slice(1)) - 1].enemies).map(original).map(Body.from);

const count: Record<string, [number, number]> = {};
export function check(kind: 'battle' | 'camp' | 'card', id: string, lines: string[]): void {
  const hash = createHash('sha256').update(lines.join('\n') + '\n').digest('hex').slice(0, 16);
  const c = (count[kind] ??= [0, 0]);
  c[0]++;
  if (hash !== (golden[kind] as Record<string, string>)[id]) { c[1]++; process.exitCode = 1; console.error(`不一致: ${kind} ${id}`); }
}
process.on('exit', () => { for (const [k, [n, ng]] of Object.entries(count)) console.log(`${k}: ${n} 件中 ${n - ng} 件が原作と一致`); });
