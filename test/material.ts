// @ts-nocheck
// 小物とマテリアルを別の枠に装備できることを確かめる
import assert from 'node:assert/strict';
import { attackData, bodies } from './common';
import { ctx } from '../src/core/context';
import { Body } from '../src/core/types';
import { Equip } from '../src/core/equip';

ctx.attacks = attackData; ctx.materialSlot = true;
const make = (img, x, y, skill, over = {}) => Object.assign(new Body(), { kind: 'ITEM', color: 'GREEN', name: 'i' + img, img, x, y, exp: 100, hpMax: 1, strMax: 50, atk: [skill, 0, 0, 0, 0, 0] }, over);
const ready = (b) => { b.setMax(); return b; };
const hero = () => Object.assign(bodies('init').find((b) => b.kind === 'CHARA'), { x: 1, y: 1, goalX: 1, goalY: 1, color: 'BLUE' });

// 両方の能力と固有技が効く
const a = hero(), base = hero();
new Equip([base]).equip(base);
new Equip([a, ready(make(84, 5, 1, 16)), ready(make(59, 6, 1, 20))]).equip(a);
assert.equal(a.str, base.str + 10);
assert.deepEqual([a.atk[5], a.atk[6]], [16, 20]);

ctx.materialSlot = false;
console.log('material: OK');
