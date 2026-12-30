// @ts-nocheck
import { createHash } from 'node:crypto';
import attackData from '../assets/data/AttackData.json';
import init from '../assets/data/init.json';
import campMap from '../assets/data/camp.txt';
import { STAGES } from '../src/ui/stages';
import { Body } from '../src/core/types';
import golden from './fixtures/golden.json';

export { attackData };
const parse = (t: string): number[][] => t.trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
export const slots = parse(campMap);
export const rows = (n: number): number[][] => parse(STAGES[n - 1].map);
/** 'init' または 'E01' など */
export const bodies = (f: string): Body[] => (f === 'init' ? init as Record<string, unknown>[] : STAGES[Number(f.slice(1)) - 1].enemies).map(Body.from);

const count: Record<string, [number, number]> = {};
export function check(kind: 'battle' | 'camp', id: string, lines: string[]): void {
  const hash = createHash('sha256').update(lines.join('\n') + '\n').digest('hex').slice(0, 16);
  const c = (count[kind] ??= [0, 0]);
  c[0]++;
  if (hash !== (golden[kind] as Record<string, string>)[id]) { c[1]++; process.exitCode = 1; console.error(`不一致: ${kind} ${id}`); }
}
process.on('exit', () => { for (const [k, [n, ng]] of Object.entries(count)) console.log(`${k}: ${n} 件中 ${n - ng} 件が原作と一致`); });
