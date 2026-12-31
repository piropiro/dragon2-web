// @ts-nocheck
// 海波斬が、水・沼・溶岩にいる敵と、濡れた敵・油まみれの敵にだけ効くことを確かめる
import assert from 'node:assert/strict';
import { attackData } from './common';
import { ctx } from '../src/core/context';
import { Attack } from '../src/core/attack';
import { Body } from '../src/core/types';
import { TILE } from '../src/core/walk';

ctx.attacks = attackData; ctx.wideWave = true;
const wave = attackData.find((a) => a.name === '海波斬');
/** 地形 tile にいる敵への倍率 */
const rate = (tile, state = [], moveType = 'LITE') => {
  const make = (over) => { const b = Object.assign(new Body(), { kind: 'CHARA', hpMax: 50 }, over); b.setMax(); b.newType(); return b; };
  const ba = make({ x: 0, y: 0, moveType: 'LITE' }), b = make({ x: 1, y: 0, moveType });
  for (const s of state) b.setTypeState(s, true);
  ctx.V = { get: (_p, _q, x) => (x === 1 ? tile : TILE.WHITE) };
  return Object.assign(Object.create(Attack.prototype), { ba, data: wave, effects: new Set(wave.effect) }).rate(b);
};
for (const t of [TILE.AQUA, TILE.BLUE, TILE.POISON, TILE.OIL, TILE.FIRE]) assert.equal(rate(t), 200, `地形 ${t}`);
for (const t of [TILE.WHITE, TILE.YELLOW, TILE.GREEN, TILE.ICE]) {
  assert.equal(rate(t), 0, `地形 ${t}`);
  assert.equal(rate(t, ['CLOSE']), 200); assert.equal(rate(t, ['OIL']), 200);
}
assert.equal(rate(TILE.AQUA, ['CLOSE', 'OIL']), 200, '重なっても倍率は同じ');
assert.equal(rate(TILE.OIL, [], 'SWIM'), 200);
// 飛んでいる敵は、沼や水の上にいても、濡れるか油まみれになるまで効かない
for (const t of [TILE.AQUA, TILE.POISON, TILE.WHITE]) { assert.equal(rate(t, [], 'FLY'), 0); assert.equal(rate(t, ['CLOSE'], 'FLY'), 200); assert.equal(rate(t, ['OIL'], 'HOVER'), 200); }
// 原作の形
ctx.wideWave = false;
assert.equal(rate(TILE.AQUA), 200); assert.equal(rate(TILE.OIL), 0); assert.equal(rate(TILE.WHITE, ['CLOSE', 'OIL']), 0);
console.log('wave: OK');
