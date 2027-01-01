// @ts-nocheck
// ソードマスターの固有技がどのステージでも同じことと、シルク・ヒツジ・レオナが仲間になると固有技を覚えることを確かめる
import assert from 'node:assert/strict';
import { attackData } from './common';
import attacks from '../assets/data/AttackData.json';
import { STAGES } from '../src/ui/stages';
import { ctx } from '../src/core/context';
import { Body } from '../src/core/types';
import { Attack } from '../src/core/attack';
import { Equip, addJoinSkills, fixOwnSkills, fixSheep, keepOwnSkills, skillList } from '../src/core/equip';

ctx.attacks = attackData;
const id = (name) => attackData.findIndex((a) => a.name === name), air = id('空裂斬'), giga = id('ギガスラッシュ');
const all = () => STAGES.flatMap((s) => s.enemies).map(Body.from);
const find = (name) => all().filter((b) => b.kind === 'CHARA' && b.name === name);
const place = (b) => Object.assign(b, { x: 1, y: 1, goalX: 1, goalY: 1, color: 'BLUE' });
/** キャンプに入るたびに行う処理 */
const camp = (b) => { fixOwnSkills([b]); keepOwnSkills([b], all()); addJoinSkills([b]); new Equip([b]).equip(b); return b; };
const job = (name, exp = 200) => Object.assign(all().find((b) => b.name === '職：' + name), { x: 2, y: 1, color: 'GREEN', exp });

assert.deepEqual(find('ソードマスター').map((b) => b.atk[3]), [air, air]);
const dream = id('夢見の矢'), thrust = id('紅蓮突き');
assert.deepEqual([dream, thrust], [136, 137], '技の番号はセーブデータに残るので、前の技の後ろに加える');
for (const [name, skill, count] of [['シルク', giga, 2], ['ヒツジ', dream, 3], ['レオナ', thrust, 2]]) {
  assert.equal(find(name).length, count);
  assert.ok(find(name).every((b) => !b.atk.includes(skill)), `敵の${name}は使わない`);
}
for (const [name, skill] of [['ソードマスター', air], ['シルク', giga], ['ヒツジ', dream], ['レオナ', thrust]]) for (const b of find(name)) {
  assert.deepEqual(camp(place(b)).atk.slice(7), [skill, 0], name);
  // 職業の技を覚えても消えず、何度呼んでも増えない
  for (const j of ['スナイパー', 'ウィザード', 'ハンター']) { new Equip([b, job(j)]).equip(b); camp(b); }
  assert.deepEqual(b.atk.slice(7), [skill, 0], name);
  assert.equal(skillList(b).filter((n) => n === skill).length, 1);
}
// 前に仲間にした記録: 固有技の枠ができる前と後
for (const atk of [[19, 0, 0, giga, 0, 0], [19, 0, 0, 0, 0, 0, 0, giga, 0]]) {
  const b = camp(place(Object.assign(find('ソードマスター')[0], { atk })));
  assert.ok(!b.atk.includes(giga));
  assert.deepEqual([b.atk[3], b.atk[4], b.atk[7], b.atk[8]], [0, 0, air, 0]);
}
for (const [name, skill] of [['シルク', giga], ['ヒツジ', dream], ['レオナ', thrust]]) for (const own of [[], [0, 0, 0]]) {
  const b = place(find(name)[0]);
  b.atk = [b.atk[0], 0, 0, 0, 0, 0, ...own];
  assert.deepEqual(camp(b).atk.slice(7), [skill, 0], name);
}
// ほかのキャラは変えない
for (const b of all().filter((c) => c.kind === 'CHARA' && !['ソードマスター', 'シルク', 'ヒツジ', 'レオナ', 'ウィッチ'].includes(c.name))) {
  const before = JSON.stringify(b.atk);
  fixOwnSkills([b]); addJoinSkills([b]);
  assert.equal(JSON.stringify(b.atk), before, b.name);
}
// 技の効き目
ctx.V = { get: () => 0 };
const unit = (o = {}, attrList = []) => {
  const b = Object.assign(new Body(), { kind: 'CHARA', strMax: 200, mstMax: 210, defMax: 50, mdfMax: 100, hitMax: 200, misMax: 100, hpMax: 50, attrList, ...o });
  b.setMax(); b.newType();
  return b;
};
const attack = (n, ba = unit()) => Object.assign(Object.create(Attack.prototype), { ba, data: attackData[n], effects: new Set(attackData[n].effect) });
const bow = id('弓'), spear = id('槍');
// 夢見の矢: 弓と同じ威力で4だけ当たりやすく、魔法が抵抗の2倍より高いときだけ眠る
assert.equal(attack(dream).total(unit()), attack(bow).total(unit()));
const bird = unit({}, ['SORA']);
assert.equal(attack(dream).total(bird), attack(dream).total(unit()) * 2);
assert.equal(attack(dream).total(bird), attack(bow).total(bird));
assert.equal(attack(dream).hitValue(unit({ misMax: 150 }), false), attack(bow).hitValue(unit({ misMax: 150 }), false) + 4);
assert.equal(attack(dream).isPossible(unit(), 'SLEEP'), true);
assert.equal(attack(dream).isPossible(unit({ mdfMax: 110 }), 'SLEEP'), false);
assert.equal(attack(dream).isPossible(unit({}, ['ANTI_SLEEP']), 'SLEEP'), false);
// 魔法が0だと誰も眠らせられないので、C・E のヒツジにも魔法がある
assert.deepEqual(find('ヒツジ').map((b) => b.mstMax), [140, 140, 210]);
// ヒツジは移動5の軽歩。前に仲間にした遅いヒツジもそろえ、ほかのキャラは変えない
const pace = (b) => [b.moveType, b.moveStep];
for (const b of find('ヒツジ')) assert.deepEqual(pace(b), ['LITE', 5]);
const slow = Object.assign(new Body(), { name: 'ヒツジ', moveType: 'HEAVY', moveStep: 4 }), other = Object.assign(new Body(), { name: 'レオナ', moveType: 'HEAVY', moveStep: 4 });
fixSheep([slow, other]);
assert.deepEqual([slow.mstMax, other.mstMax], [140, 0]);
const grown = Object.assign(new Body(), { name: 'ヒツジ', mstMax: 175 });
fixSheep([grown]);
assert.equal(grown.mstMax, 175, '育っていればそのまま');
assert.deepEqual([pace(slow), pace(other)], [['LITE', 5], ['HEAVY', 4]]);
// 紅蓮突き: 槍の1.5倍で、火炎への強さ・弱さに左右される
const fire = (...a) => attack(thrust).total(unit({}, a)), plain = attack(spear).total(unit());
assert.equal(fire(), Math.trunc(plain * 1.5));
assert.equal(fire('FIRE_0'), 0);
assert.equal(fire('FIRE_200'), Math.trunc(plain * 2.5));
// ギガスラッシュ: 剣の2倍の威力で、命中は剣と同じ（比較テスト用に戻す前の、実際のデータで調べる）
const real = (n) => Object.assign(attack(n), { data: attacks[n], effects: new Set(attacks[n].effect) }), sword = id('剣');
assert.equal(real(giga).total(unit()), real(sword).total(unit()) * 2);
assert.equal(real(giga).hitValue(unit({ misMax: 150 }), false), real(sword).hitValue(unit({ misMax: 150 }), false));
assert.equal(real(giga).total(unit({}, ['THUNDER_0'])), 0);
// 加入時のシルク（魔法9）は3回まで撃てる
const slash = real(giga);
slash.ba = unit({ mstMax: find('シルク')[0].mstMax });
let shots = 0;
while (slash.hasEnergy()) { slash.useEnergy(); shots++; }
assert.equal(shots, 3);
// タックル: 剣の1.5倍の威力で、防御を1消費する。敵も味方も同じ技を使う
for (const [name, tackle, element] of [['イフリート', 'フレイムタックル', 'FIRE'], ['サスカッチ', 'アイスタックル', 'ICE']]) {
  const n = id(tackle), b = unit(), a = real(n);
  assert.ok(find(name).every((c) => c.atk[3] === n && camp(place(c)).atk[7] === n), name);
  assert.equal(a.total(unit()), Math.trunc(real(sword).total(unit()) * 1.5));
  assert.equal(a.total(unit({}, [element + '_0'])), 0);
  a.ba = b; a.useEnergy();
  assert.equal(b.def, 4);
  a.ba = unit({ defMax: 0 });
  assert.equal(a.hasEnergy(), false);
}
// 消費: 命中1と魔法2。足りないと使えない
for (const [n, k, max, cost] of [[dream, 'hit', 'hitMax', 1], [thrust, 'mst', 'mstMax', 2]]) {
  const b = unit(), a = attack(n, b), before = b[k];
  a.useEnergy();
  assert.equal(b[k], before - cost);
  assert.equal(attack(n, unit({ [max]: (cost - 1) * 10 })).hasEnergy(), false);
}
console.log('join: OK');
