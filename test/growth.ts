// @ts-nocheck
// レベルアップの伸びが職業とマテリアルで決まり、武器・防具・小物は影響しないことを確かめる
import assert from 'node:assert/strict';
import { attackData, bodies } from './common';
import { ctx } from '../src/core/context';
import { Body } from '../src/core/types';
import { Equip } from '../src/core/equip';

const before = { uw: ctx.uw, materialSlot: ctx.materialSlot, itemGrowth: ctx.itemGrowth };
Object.assign(ctx, { attacks: attackData, materialSlot: true, itemGrowth: false, uw: { setMPanel() {}, async startMPanel() {} } });
const STATS = ['str', 'def', 'mst', 'mdf', 'hit', 'mis'];
/** 枠 i（1 職業 / 2 武器 / 3 防具 / 4 小物 / 5 マテリアル）に、すべての数字が n の装備を置く */
const gear = (i, n) => Object.assign(new Body(), {
  kind: ['', 'CLASS', 'WEPON', 'ARMOR', 'ITEM', 'ITEM'][i], color: 'GREEN', name: 'g' + i, img: i === 5 ? 59 : 84, x: 1 + i, y: 1, hpMax: n * 10,
  ...Object.fromEntries(STATS.map((s) => [s + 'Max', n])),
});
/** 1レベル上がったときの、6つの能力の伸びと HP の伸び */
const grow = (...list) => {
  const h = Object.assign(bodies('init').find((b) => b.kind === 'CHARA'), { x: 1, y: 1, goalX: 1, goalY: 1, color: 'BLUE', level: 5, exp: 100 });
  const old = STATS.map((s) => h[s + 'Max']), hp = h.hpMax;
  new Equip([h, ...list]).levelup(h);
  assert.equal(h.level, 6);
  return [STATS.map((s, i) => h[s + 'Max'] - old[i]), h.hpMax - hp];
};
const check = (list, n) => {
  const [stats, hp] = grow(...list);
  assert.deepEqual(stats, STATS.map(() => n));
  assert.ok(hp >= n * 10 && hp <= n * 10 + 1, `HP ${hp}`); // HP には少しだけ運が加わる
};
check([gear(1, 100)], 10);
for (const i of [2, 3, 4]) check([gear(1, 100), gear(i, 50)], 10);
check([gear(1, 100), gear(5, 50)], 15);
check([1, 2, 3, 4, 5].map((i) => gear(i, i === 1 ? 100 : 50)), 15);
ctx.itemGrowth = true;
check([gear(1, 100), gear(4, 50)], 15);
Object.assign(ctx, before);
console.log('growth: OK');
