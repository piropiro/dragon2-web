// @ts-nocheck
// ドラゴンキラーで「竜斬り」を覚えられることを確かめる
import assert from 'node:assert/strict';
import e21 from '../assets/data/stages/E21.json';
import { attackData, bodies } from './common';
import { ctx } from '../src/core/context';
import { Body } from '../src/core/types';
import { Equip } from '../src/core/equip';

ctx.attacks = attackData;
const skill = attackData.findIndex((a) => a.name === '竜斬り');
const get = (from) => Object.assign(Body.from(from), { x: 3, y: 1, color: 'GREEN' });
const killer = e21.find((b) => b.name === 'ドラゴンキラー');
/** 熟練度 exp の武器を持たせたときの、武器の技 */
const learned = (w, exp) => {
  const h = Object.assign(bodies('init').find((b) => b.kind === 'CHARA'), { x: 1, y: 1, goalX: 1, goalY: 1, color: 'BLUE' });
  w.exp = exp;
  new Equip([h, w]).equip(h);
  return h.atk[1];
};
assert.equal(learned(get(killer), 99), 0);
assert.equal(learned(get(killer), 100), skill);
console.log('dragon: OK');
