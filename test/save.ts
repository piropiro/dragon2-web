// @ts-nocheck
// 保存して読み直しても同じ状態に戻ること、壊れたデータを受け付けないことを確かめる
import assert from 'node:assert/strict';
import { attackData, bodies } from './common';
import { ctx } from '../src/core/context';
import { Progress, makeSave, restore, stageName } from '../src/core/save';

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
assert.deepEqual(q.cleared, route);

// ステージセレクト: 前のステージをやり直しても進み具合は変わらない
const s = new Progress();
for (const m of [1, 2, 3, 5]) s.stageClear(m);
const before = JSON.stringify(s);
s.stageClear(2, true);
assert.equal(JSON.stringify(s), before);
assert.deepEqual(s.nexts, [6, 7]);
for (const m of [7, 8, 10, 12, 14, 16, 18, 20, 22, 24]) s.stageClear(m);
assert.deepEqual(s.nexts, [26]);
s.stageClear(26, true);
assert.equal(s.enemyLevel, 0); assert.equal(s.reverse, false);

// 分かれ道で通り過ぎたステージ: あとから行けて、クリアしても次に行く場所は変わらない
const t = new Progress();
assert.deepEqual(t.skipped, []);
for (const m of [1, 2, 3]) t.stageClear(m);
assert.deepEqual([t.nexts, t.skipped], [[4, 5], []]);
t.stageClear(5);
assert.deepEqual([t.nexts, t.skipped, t.stage], [[6, 7], [4], 4]);
t.stageClear(6);
assert.deepEqual([t.nexts, t.skipped], [[8, 9], [4, 7]]);
t.stageClear(4, true);
assert.deepEqual([t.nexts, t.skipped, t.stage, t.mapNum], [[8, 9], [7], 6, 6]);
t.stageClear(4, true);
assert.equal(t.stage, 6);
for (const m of [8, 10, 12, 14, 16, 18, 20, 22, 24, 26]) t.stageClear(m);
assert.deepEqual([t.nexts, t.skipped], [[1], [7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27]]);
for (const m of t.skipped.filter((n) => n !== 27)) t.stageClear(m, true);
assert.deepEqual([t.nexts, t.skipped, t.cleared.length, t.enemyLevel], [[1], [27], 26, 1]);
// Extra Stage: 最終ステージをクリアすると選べる。クリアしても次に行く場所や周回は変わらず、記録にも残せる
assert.equal(s.extraOpen, true); assert.equal(new Progress().extraOpen, false);
assert.equal(stageName(27), 'Extra Stage');
const look = (p) => [26, 27].map((m) => [p.enemyLevelAt(m), p.reverseAt(m)]);
assert.deepEqual(look(t), [[1, true], [0, false]], '初回は1周目の強さ');
t.stageClear(27, true);
assert.deepEqual([t.nexts, t.skipped, t.cleared.length, t.mapNum], [[1], [], 27, 26]);
// おまけの周回は、おまけをクリアしたときだけ進む
assert.deepEqual(look(t), [[1, true], [1, true]]);
t.stageClear(27, true);
assert.deepEqual(look(t), [[1, true], [2, false]]);
const final = Object.assign(new Progress(), { mapNum: 24, extraLevel: 2 });
final.stageClear(26);
assert.deepEqual(look(final), [[1, true], [2, false]]);
assert.equal(Object.assign(new Progress(), { extraLevel: 16 }).enemyLevelAt(27), 0);
// 周回数も記録に残り、ない古いデータは0回とみなす
const kept = (f) => restore(broken((d) => { d.progress.cleared = t.cleared; f(d.progress); })).progress;
assert.equal(kept((d) => { d.extraLevel = 2; }).extraLevel, 2);
assert.deepEqual([kept((d) => { delete d.extraLevel; }).extraLevel, kept(() => {}).cleared], [0, t.cleared]);
t.stageClear(1);
assert.deepEqual([t.nexts, t.skipped], [[2], []]);

// クリアの記録がない古いデータ
const old = (f) => restore(broken((d) => { delete d.progress.cleared; f(d.progress); })).progress.cleared;
assert.deepEqual(old((d) => { d.mapNum = 0; }), []);
assert.deepEqual(old((d) => { d.mapNum = 5; }), [1, 2, 3, 5]);
assert.deepEqual(old((d) => { d.mapNum = 6; }), [1, 2, 3, 4, 5, 6]);
assert.equal(old((d) => { d.mapNum = 1; d.allClear = true; }).length, 26);
assert.throws(() => restore(broken((d) => { d.progress.cleared = [99]; })), /セーブデータ/);
console.log('save: OK');
