// @ts-nocheck
// ソードマスターの固有技がどのステージでも同じことと、シルク・ヒツジ・レオナ・アムリタ・エンジェルが仲間になると固有技を覚えることを確かめる
import assert from 'node:assert/strict';
import { attackData } from './common';
import attacks from '../assets/data/AttackData.json';
import { STAGES } from '../src/ui/stages';
import { ctx } from '../src/core/context';
import { Body } from '../src/core/types';
import { Attack } from '../src/core/attack';
import { Equip, keepOwnSkills, skillList } from '../src/core/equip';

ctx.attacks = attackData;
const id = (name) => attackData.findIndex((a) => a.name === name), air = id('空裂斬'), giga = id('ギガスラッシュ');
const all = () => STAGES.flatMap((s) => s.enemies).map(Body.from);
const find = (name) => all().filter((b) => b.kind === 'CHARA' && b.name === name);
const place = (b) => Object.assign(b, { x: 1, y: 1, goalX: 1, goalY: 1, color: 'BLUE' });
/** キャンプに入るたびに行う処理 */
const camp = (b) => { keepOwnSkills([b]); new Equip([b]).equip(b); return b; };
const job = (name, exp = 200) => Object.assign(all().find((b) => b.name === '職：' + name), { x: 2, y: 1, color: 'GREEN', exp });

assert.deepEqual(find('ソードマスター').map((b) => b.atk[3]), [air, air]);
const dream = id('夢見の矢'), thrust = id('紅蓮突き');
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
// 技の効き目
ctx.V = { get: () => 0 };
const unit = (o = {}, attrList = []) => {
  const b = Object.assign(new Body(), { kind: 'CHARA', strMax: 200, mstMax: 210, defMax: 50, mdfMax: 100, hitMax: 200, misMax: 100, hpMax: 50, attrList, ...o });
  b.setMax(); b.newType();
  return b;
};
const attack = (n, ba = unit()) => Object.assign(Object.create(Attack.prototype), { ba, data: attackData[n], effects: new Set(attackData[n].effect) });
const bow = id('弓'), spear = id('槍');
// 夢見の矢: 弓と同じ威力と当たりやすさで、魔法が抵抗の2倍より高いときだけ眠る
assert.equal(attack(dream).total(unit()), attack(bow).total(unit()));
const bird = unit({}, ['SORA']);
assert.equal(attack(dream).total(bird), attack(dream).total(unit()) * 2);
assert.equal(attack(dream).total(bird), attack(bow).total(bird));
assert.equal(attack(dream).hitValue(unit({ misMax: 150 }), false), attack(bow).hitValue(unit({ misMax: 150 }), false));
assert.equal(attack(dream).isPossible(unit(), 'SLEEP'), true);
assert.equal(attack(dream).isPossible(unit({ mdfMax: 110 }), 'SLEEP'), false);
assert.equal(attack(dream).isPossible(unit({}, ['ANTI_SLEEP']), 'SLEEP'), false);
// 魔法が0だと誰も眠らせられないので、C・E のヒツジにも魔法がある
assert.deepEqual(find('ヒツジ').map((b) => b.mstMax), [100, 100, 210]);
// アレンよりシーフに向くように、命中を上げてある
assert.deepEqual(find('ヒツジ').map((b) => b.hitMax), [240, 240, 240]);
// 軽歩の仲間の移動
for (const [name, step] of [['ヒツジ', 4], ['ケットシ－', 5], ['ケルベロス', 4], ['イフリート', 4]]) for (const b of find(name)) assert.deepEqual([b.moveType, b.moveStep], ['LITE', step]);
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
// ヒールレイン: 自分の魔法と同じ量だけ、2マス以内の傷ついた味方を回復する。アムリタが仲間になると、サンダーボルトに加えて覚える
const rain = id('ヒールレイン'), amrita = find('アムリタ')[0];
assert.ok(!amrita.atk.includes(rain), '敵のアムリタは使わない');
assert.deepEqual(camp(place(amrita)).atk.slice(7), [id('サンダーボルト'), rain]);
assert.equal(attackData[rain].targetType, 'ALL_2');
const shower = attack(rain, amrita), hurt = (o = {}, attrs = []) => Object.assign(unit({ color: 'BLUE', ...o }, attrs), { hp: 10 });
assert.equal(shower.total(hurt()), -18);
assert.equal(shower.total(hurt({}, ['MAGIC_50'])), -18, '魔法半減でも回復は減らない');
assert.deepEqual([hurt(), unit({ color: 'BLUE' }), hurt({ color: 'RED' }), hurt({ color: 'RED' }, ['UNDEAD']), hurt({}, ['UNDEAD'])].map((b) => shower.isTarget(b)), [true, false, false, true, false]);
// 移動した後は使えない
const stay = ctx.walkFrom;
shower.best = hurt();
for (const [x, ok] of [[1, true], [2, false]]) { ctx.walkFrom = { x, y: 1 }; assert.equal(shower.isAlive(true), ok); }
ctx.walkFrom = stay;
let showers = 0;
while (shower.hasEnergy()) { shower.useEnergy(); showers++; }
assert.equal(showers, 4);
// 浄化の光: 2マス以内の、状態異常にかかった味方だけを治す。エンジェルが仲間になると、ホーリーランスに加えて覚える
const purify = id('浄化の光'), angel = find('エンジェル')[0];
assert.ok(!angel.atk.includes(purify), '敵のエンジェルは使わない');
assert.deepEqual(camp(place(angel)).atk.slice(7), [id('ホーリーランス'), purify]);
const light = attack(purify, angel), BAD = ['SLEEP', 'CHARM', 'POISON', 'CLOSE', 'OIL', 'GUARD_DOWN'];
const sick = (color, ...a) => { const b = unit({ color }); for (const t of a) b.setTypeState(t, true); return b; };
for (const t of BAD) assert.deepEqual([light.isTarget(sick('BLUE', t)), light.isTarget(sick('RED', t))], [true, false], t);
assert.equal(light.isTarget(sick('BLUE', 'GUARD_DOWN', 'ANTI_ALL')), true, '全部無効でも防御低下は治る');
assert.equal(light.isTarget(sick('BLUE', 'ATTACK_UP', 'HEAL')), false, '異常がなければ対象にしない');
const ill = sick('BLUE', ...BAD, 'GUARD_UP', 'HEAL'), icons = [], [oldV, oldUw] = [ctx.V, ctx.uw];
ctx.V = { get: () => 0, set: (...a) => icons.push(a) };
ctx.uw = { setAnime: async () => {} };
light.addEffects(ill).then(() => {
  assert.deepEqual([...BAD, 'GUARD_UP', 'HEAL'].map((t) => ill.isType(t)), [false, false, false, false, false, false, true, true]);
  assert.deepEqual(icons, [[5, 0, ill.x, ill.y, 5]]);
});
[ctx.V, ctx.uw] = [oldV, oldUw];
// 氷の花: スノードロップで覚える。隣から攻撃されたときだけ使い、氷の魔法で反撃して眠らせる
const flower = id('氷の花'), drop = all().find((b) => b.name === 'スノードロップ');
const wearer = place(find('レオナ')[0]);
const wear = (exp) => { new Equip([wearer, Object.assign(drop, { x: 5, y: 1, color: 'GREEN', exp })]).equip(wearer); return wearer.atk.includes(flower); };
assert.deepEqual([wear(99), wear(100)], [false, true]);
const bloom = attack(flower), ice = attack(id('アイスボール'));
assert.equal(bloom.total(unit()), ice.total(unit()));
assert.equal(bloom.total(unit({}, ['ICE_200'])), ice.total(unit()) * 2);
assert.deepEqual([bloom.isPossible(unit(), 'SLEEP'), bloom.isPossible(unit({ mdfMax: 110 }), 'SLEEP')], [true, false]);
assert.equal(bloom.isAlive(true), false, '自分からは使えない');
const near = ctx.V;
ctx.V = { get: () => 1 };
assert.deepEqual([bloom.isCounterable(unit(), true), bloom.isCounterable(unit(), false)], [true, false]);
ctx.V = near;
// 消費: 命中1と魔法2。足りないと使えない
for (const [n, k, max, cost] of [[dream, 'hit', 'hitMax', 1], [thrust, 'mst', 'mstMax', 2]]) {
  const b = unit(), a = attack(n, b), before = b[k];
  a.useEnergy();
  assert.equal(b[k], before - cost);
  assert.equal(attack(n, unit({ [max]: (cost - 1) * 10 })).hasEnergy(), false);
}
console.log('join: OK');
