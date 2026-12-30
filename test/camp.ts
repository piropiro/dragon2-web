// @ts-nocheck
// キャンプに無作為な操作を与え、1操作ごとの状態が原作と一致するかを確かめる（test/original/CampSim.java）
import { check, attackData, bodies, slots } from './common';
import { ctx } from '../src/core/context'; import { Body } from '../src/core/types'; import { UnitMap } from '../src/core/unitmap';
import { JavaRandom } from '../src/core/luck'; import { Equip } from '../src/core/equip'; import { Camp } from '../src/core/camp';
const pad = (n) => String(n).padStart(2, '0');
const cm = slots;
ctx.attacks = attackData; let out: string[] = []; let eq: Equip;
const dump = (h: string, c: Camp) => { out.push('# ' + h, 'H ' + (c.held?.name ?? '-'));
  for (const b of eq.bodies) out.push(`${b.name} ${b.x},${b.y} ${b.goalX},${b.goalY} ${b.color} ${b.str},${b.def},${b.mst},${b.mdf},${b.hit},${b.mis} e${b.exp} [${b.atk}] ${b.types.join('+')}`);
  for (const p of [1, 2, 3]) { let k = 0; for (let x = 0; x < 20; x++) for (let y = 0; y < 15; y++) k = (Math.imul(k, 31) + ctx.V.get(p, 0, x, y)) | 0; out.push(`V${p} ${k}`); } };
for (let sd = 0; sd < 30; sd++) { out = []; const r = new JavaRandom(sd); ctx.V = new UnitMap(6, 20, 15); eq = new Equip(bodies('init')); const got: Body[] = [];
  for (let k = 0; k < 4; k++) for (const b of bodies('E' + pad(1 + r.nextIntBound(27)))) if (b.kind !== 'CHARA' || r.nextIntBound(4) === 0) { b.color = 'GREEN'; b.exp = r.nextIntBound(400); b.newType(); got.push(b); }
  const c = new Camp(eq, { notice(t) { out.push('L ' + t); }, showSlot(_p, n) { out.push('C ' + n); }, showBody() {}, showSkills() {}, analyze() {} }, got); c.draw(cm); dump('start ' + sd, c);
  for (let i = 0; i < 250; i++) { const op = r.nextIntBound(100); let h;
    if (op < 45 || i % 2 === 0) { const q = r.nextIntBound(3); let x, y; if (q === 0) { x = 14 + r.nextIntBound(6); y = 1 + r.nextIntBound(14); } else if (q === 1) { x = 1 + r.nextIntBound(12); y = 1 + 3 * r.nextIntBound(5); } else { x = r.nextIntBound(20); y = r.nextIntBound(15); } c.hover({ x, y }); h = `move ${x},${y}`; }
    else if (op < 85) { c.left(); h = 'left'; } else if (op < 96) { c.right(); h = 'right'; } else if (op < 97) { c.sort(); h = 'sort'; } else if (op < 99) { c.skillNotes(); h = 'notes'; } else { c.removeDust(); c.marked = null; h = 'dust'; }
    dump(h, c); }   check('camp', String(sd), out); }
