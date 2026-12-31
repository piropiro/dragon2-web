// @ts-nocheck
// 魔法半減が魔法のダメージだけを半分にし、回復は減らさないことを確かめる
import assert from 'node:assert/strict';
import { attackData } from './common';
import { ctx } from '../src/core/context';
import { Attack } from '../src/core/attack';
import { Body } from '../src/core/types';

ctx.attacks = attackData; ctx.magicHalf = true;
ctx.V = { get: () => 0 };
const body = (attrList = []) => {
  const b = Object.assign(new Body(), { kind: 'CHARA', strMax: 300, mstMax: 300, defMax: 100, mdfMax: 100, hitMax: 200, misMax: 100, hpMax: 50, attrList });
  b.setMax(); b.newType();
  return b;
};
const total = (n, attrs) => {
  // 射程などの地図の計算は使わないので、コンストラクターを通さない
  const a = Object.assign(Object.create(Attack.prototype), { ba: body(), data: attackData[n], effects: new Set(attackData[n].effect) });
  return a.total(body(attrs));
};
let magic = 0, other = 0, healing = 0;
attackData.forEach((d, n) => {
  if (d.damageType === 'NONE') return;
  const plain = total(n, []), half = total(n, ['MAGIC_50']);
  if (!d.damageType.startsWith('MAGIC')) { assert.equal(half, plain, d.name); other++; return; }
  if (d.effect.includes('REGENE')) {
    assert.ok(plain < 0 && half === plain, d.name);
    const undead = total(n, ['UNDEAD']);
    assert.ok(undead > 0 && total(n, ['UNDEAD', 'MAGIC_50']) === Math.trunc(undead / 2), d.name);
    healing++;
  } else { assert.ok(Math.abs(half - plain / 2) <= 1, `${d.name} ${plain} ${half}`); magic++; }
});
assert.ok(magic > 0 && other > 0 && healing > 0);
ctx.magicHalf = false;
console.log(`half: OK（魔法 ${magic}、物理 ${other}、回復 ${healing}）`);
