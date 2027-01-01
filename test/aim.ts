// @ts-nocheck
// 動いても撃てる範囲魔法が必中ではなく命中+4になり、残りの必中の技は変わっていないことを確かめる
import assert from 'node:assert/strict';
import attacks from '../assets/data/AttackData.json';
import { AIMED, attackData } from './common';
import { ctx } from '../src/core/context';
import { Attack } from '../src/core/attack';
import { Body } from '../src/core/types';

ctx.V = { get: () => 0 };
const unit = (hit, mis) => {
  const b = Object.assign(new Body(), { kind: 'CHARA', strMax: 200, mstMax: 200, defMax: 50, mdfMax: 50, hitMax: hit * 10, misMax: mis * 10, hpMax: 50, attrList: [] });
  b.setMax(); b.newType();
  return b;
};
const make = (a, hit, target) => Object.assign(Object.create(Attack.prototype), { ba: unit(hit, 10), data: a, effects: new Set(a.effect), target });
const at = (name) => attacks.find((a) => a.name === name), magic = at('魔法');
for (const name of AIMED) {
  const a = at(name), foe = unit(20, 14);
  assert.ok(a.damageType === 'MAGIC' && !a.targetType.startsWith('SINGLE') && !a.effect.includes('TAME') && !a.effect.includes('HICHU'), name);
  assert.equal(make(a, 18, foe).hitValue(foe, false), make(magic, 18, foe).hitValue(foe, false) + 4, name);
  // 命中が低いと外れ、高いと当たる
  assert.equal(make(a, 12, foe).isHit(), false, name);
  assert.equal(make(a, 30, foe).isHit(), true, name);
}
// サンダーストームは必中ではなく命中+4
const storm = at('サンダーストーム'), foe = unit(20, 14);
assert.equal(make(storm, 18, foe).hitValue(foe, false), make(magic, 18, foe).hitValue(foe, false) + 4);
// ほかの技の必中は原作のまま
attacks.forEach((a, i) => { if (!AIMED.includes(a.name)) assert.equal(a.effect.includes('HICHU'), attackData[i].effect.includes('HICHU'), a.name); });
for (const name of ['ゼロキャノン', 'ブリザード', 'スパーク', 'ナイトメア', 'リフレクト']) assert.ok(at(name).effect.includes('HICHU'), name);
console.log(`aim: OK（${AIMED.length} 個）`);
