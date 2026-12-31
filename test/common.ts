// @ts-nocheck
import { createHash } from 'node:crypto';
import attackData from '../assets/data/AttackData.json';
import init from '../assets/data/init.json';
import campMap from '../assets/data/camp.txt';
import { STAGES } from '../src/ui/stages';
import { Body } from '../src/core/types';
import { ctx } from '../src/core/context';
import golden from './fixtures/golden.json';

export { attackData };
const parse = (t: string): number[][] => t.trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
/** 原作にはマテリアルの枠がない。比較のために元の形へ戻す */
ctx.materialSlot = false;
export const slots = parse(campMap).map((r, y) => ([1, 4, 7, 10].includes(y) ? r.map((n, x) => (x === 6 || x === 13 ? 0 : n)) : r));
export const rows = (n: number): number[][] => parse(STAGES[n - 1].map);
/** 大小の盾は回避を原作と入れ替えてある。比較のために元の数字へ戻す */
const SHIELD_MIS: Record<string, number> = { ラージシールド: 2, ミニシールド: 1 };
const original = (d: Record<string, unknown>): Record<string, unknown> => {
  const mis = SHIELD_MIS[d.name as string];
  return mis ? { ...d, mis, misMax: mis * 10 } : d;
};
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
