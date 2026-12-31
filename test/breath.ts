// @ts-nocheck
// ドラゴンブレスが属性に左右されない威力1.5倍の魔法で、ドラゴンローブから覚えられることを確かめる
import assert from 'node:assert/strict';
import e02 from '../assets/data/stages/E02.json';
import { attackData, bodies } from './common';
import { ctx } from '../src/core/context';
import { Attack } from '../src/core/attack';
import { Body } from '../src/core/types';
import { Equip } from '../src/core/equip';

ctx.attacks = attackData; ctx.V = { get: () => 0 };
const find = (name) => attackData.findIndex((a) => a.name === name), skill = find('ドラゴンブレス');
assert.equal(skill, 135, '技の番号はセーブデータに残るので、前の技の後ろに加える');
const body = (attrList = []) => {
  const b = Object.assign(new Body(), { kind: 'CHARA', strMax: 300, mstMax: 300, defMax: 100, mdfMax: 100, hitMax: 200, misMax: 100, hpMax: 50, attrList });
  b.setMax(); b.newType();
  return b;
};
const total = (n, attrs = []) => Object.assign(Object.create(Attack.prototype), { ba: body(), data: attackData[n], effects: new Set(attackData[n].effect) }).total(body(attrs));
const power = total(skill);
assert.ok(power > 0);
assert.equal(power, Math.trunc(total(find('ブレス')) * 1.5));
for (const e of ['FIRE', 'ICE', 'THUNDER']) for (const k of ['0', '50', '200']) assert.equal(total(skill, [`${e}_${k}`]), power);

const h = Object.assign(bodies('init').find((b) => b.kind === 'CHARA'), { x: 1, y: 1, goalX: 1, goalY: 1, color: 'BLUE' });
const robe = Object.assign(Body.from(e02.find((b) => b.name === 'ドラゴンローブ')), { x: 4, y: 1, color: 'GREEN' });
const learned = (exp) => { robe.exp = exp; new Equip([h, robe]).equip(h); return h.atk[2]; };
assert.equal(learned(99), 0);
assert.equal(learned(100), skill);
console.log('breath: OK');
