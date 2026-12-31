// @ts-nocheck
// ドラゴンキラーで「竜斬り」を覚えられること、前に手に入れたものも読み込むと直ることを確かめる
import assert from 'node:assert/strict';
import e21 from '../assets/data/stages/E21.json';
import { attackData, bodies } from './common';
import { ctx } from '../src/core/context';
import { Body } from '../src/core/types';
import { Equip, fixDragonKiller } from '../src/core/equip';

ctx.attacks = attackData;
const skill = attackData.findIndex((a) => a.name === '竜斬り');
const get = (from) => Object.assign(Body.from(from), { x: 3, y: 1, color: 'GREEN' });
const now = e21.find((b) => b.name === 'ドラゴンキラー'), old = { ...now, atk: [60, 0, 0, skill, 0, 0] };
/** 熟練度 exp の武器を持たせたときの、武器の技 */
const learned = (w, exp) => {
  const h = Object.assign(bodies('init').find((b) => b.kind === 'CHARA'), { x: 1, y: 1, goalX: 1, goalY: 1, color: 'BLUE' });
  w.exp = exp;
  new Equip([h, w]).equip(h);
  return h.atk[1];
};
assert.equal(learned(get(now), 99), 0);
assert.equal(learned(get(now), 100), skill);
assert.equal(learned(get(old), 100), 0);

const list = [...bodies('init'), ...Array.from({ length: 27 }, (_, i) => bodies('E' + String(i + 1).padStart(2, '0'))).flat().filter((b) => b.name !== 'ドラゴンキラー')];
const before = JSON.stringify(list), w = get(old);
fixDragonKiller([...list, w]);
assert.equal(JSON.stringify(list), before, 'ほかのものは変えない');
assert.deepEqual(w.atk, [60, skill, 0, 0, 0, 0]);
fixDragonKiller([w]);
assert.equal(learned(w, 100), skill);
console.log('dragon: OK');
