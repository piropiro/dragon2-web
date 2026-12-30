// @ts-nocheck
// 保存して読み直しても同じ状態に戻ること、壊れたデータを受け付けないことを確かめる
import assert from 'node:assert/strict';
import { attackData, bodies } from './common';
import { ctx } from '../src/core/context';
import { Progress, makeSave, restore } from '../src/core/save';

ctx.attacks = attackData;
const p = new Progress();
const list = [...bodies('init'), ...bodies('E07').filter((b) => b.kind !== 'CHARA')];
p.stageClear(1); p.playTime = 12345; p.record(list);
const text = JSON.stringify(makeSave(p, list));
const r = restore(JSON.parse(text));
const strip = (s) => JSON.stringify({ ...JSON.parse(s), savedAt: 0 });
assert.equal(strip(JSON.stringify(makeSave(r.progress, r.bodies))), strip(text));

const broken = (f) => { const d = JSON.parse(text); f(d); return d; };
for (const d of [null, [], {}, 'x', broken((d) => { d.game = 'x'; }), broken((d) => { d.version = 9; }), broken((d) => { d.progress.mapNum = 99; }),
  broken((d) => { d.bodies = []; }), broken((d) => { d.bodies[0].hpMax = 'x'; }), broken((d) => { d.bodies[0].atk = [999, 0, 0, 0, 0, 0]; }),
  broken((d) => { d.bodies[0].attrList = ['NOPE']; }), broken((d) => { d.bodies[0].moveType = 'toString'; }), broken((d) => { d.bodies[1].x = 99; }), broken((d) => { d.bodies.push(5); })]) {
  assert.throws(() => restore(d), /セーブデータ/);
}

// 分岐と周回
const q = new Progress(), route = [];
while (!q.allClear) { const m = q.routes[0]; route.push(m); q.stageClear(m); }
assert.deepEqual(route, [1, 2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26]);
assert.equal(q.enemyLevel, 1); assert.equal(q.reverse, true); assert.deepEqual(q.routes, [1, 1]);
console.log('save: OK');
