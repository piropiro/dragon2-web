// @ts-nocheck
// 状態異常「防御低下」が物理攻撃にだけ効き、消えずに積み重なることと、ウィッチのメルトダウンを確かめる
import assert from 'node:assert/strict';
import attacks from '../assets/data/AttackData.json';
import e20 from '../assets/data/stages/E20.json';
import { ctx } from '../src/core/context';
import { Attack } from '../src/core/attack';
import { Fight } from '../src/core/fight';
import { UnitMap } from '../src/core/unitmap';
import { Body, guard } from '../src/core/types';
import { fixOwnSkills, keepOwnSkills } from '../src/core/equip';
import { turnChange } from '../src/core/turn';

const id = (name) => attacks.findIndex((a) => a.name === name), melt = id('メルトダウン');
assert.equal(melt, 138, '技の番号はセーブデータに残るので、前の技の後ろに加える');
const icons = new Map();
// ターンの処理は待ちが入る。ほかのテストと ctx を取り合わないよう、全部終わってから動かす
const run = async () => {
  ctx.V = { get: (p, l, x, y) => (l === 0 && p === 5 ? icons.get(`${x},${y}`) ?? 0 : 0), set: (p, l, x, y, n) => { if (p === 5) icons.set(`${x},${y}`, n); }, clear: () => {} };
  ctx.uw = { setAnime: async () => {} };
  const unit = (attrs = [], o = {}) => {
    const b = Object.assign(new Body(), { kind: 'CHARA', color: 'RED', strMax: 300, mstMax: 300, defMax: 110, mdfMax: 100, hitMax: 200, misMax: 100, hpMax: 50, attrList: attrs, x: 3, y: 3, ...o });
    b.setMax(); b.newType();
    return b;
  };
  const attack = (n) => Object.assign(Object.create(Attack.prototype), { ba: unit(), data: attacks[n], effects: new Set(attacks[n].effect) });

  // 魔法30の6分の1で、物理は防御11が6になる。魔法のダメージは変わらない
  const plain = unit(), weak = unit();
  ctx.charas = [weak];
  await attack(melt).addEffects(weak);
  assert.equal(weak.guardLoss, 5);
  assert.equal(attack(id('剣')).total(plain), 19);
  assert.equal(attack(id('剣')).total(weak), 24);
  assert.equal(attack(id('魔法')).total(weak), attack(id('魔法')).total(plain));
  assert.equal(weak.def, 11, '元の防御は減らさない');
  // 防御は0より下がらず、付けた側の魔法が6より小さいと付かない
  assert.equal(guard(unit(['GUARD_DOWN'], { defMax: 30, guardLoss: 5 })), 0);
  assert.equal(Object.assign(attack(melt), { ba: unit([], { mstMax: 50 }) }).isPossible(plain, 'GUARD_DOWN'), false);
  // 全部無効の相手と、すでに下がっている相手にも付く。防御態勢の相手と、防御が残っていない相手には付かない
  for (const [attrs, ok] of [[[], true], [['GUARD_UP'], false], [['ANTI_ALL'], true], [['GUARD_DOWN'], true]]) assert.equal(attack(melt).isPossible(unit(attrs), 'GUARD_DOWN'), ok, String(attrs));
  assert.equal(attack(melt).isPossible(unit(['GUARD_DOWN'], { guardLoss: 11 }), 'GUARD_DOWN'), false);
  assert.equal(attack(id('みだれ油')).isPossible(unit(['ANTI_ALL']), 'OIL'), false, 'ほかの状態異常は、全部無効には効かないまま');
  // 当たるたびに5ずつ積み重なり、ターンが変わっても消えない。先に付いていた油まみれの長さは変えない
  const b = unit(); ctx.charas = [b]; icons.clear();
  await attack(id('みだれ油')).addEffects(b);
  await attack(melt).addEffects(b);
  await turnChange(false);
  assert.ok(b.isType('OIL')); assert.equal(icons.get('3,3'), 10, 'ほかの印を先に出す'); assert.equal(guard(b), 6);
  await turnChange(true);
  assert.ok(!b.isType('OIL')); assert.equal(icons.get('3,3'), 13); assert.equal(guard(b), 6);
  for (const left of [1, 0, 0]) { await attack(melt).addEffects(b); await turnChange(false); await turnChange(true); assert.equal(guard(b), left); assert.equal(icons.get('3,3'), 13); }
  // 出撃し直すと元に戻り、前の分は残らない
  b.newType(); assert.equal(guard(b), 11);
  await attack(melt).addEffects(b); assert.equal(guard(b), 6);
  // ウィッチ: 敵も同じ技。前に仲間にしたウィッチの誘惑の鞭も替わる
  const all = () => e20.map(Body.from), whip = id('誘惑の鞭'), witch = () => all().find((b) => b.name === 'ウィッチ');
  assert.deepEqual(witch().atk, [id('魔法'), 0, 0, melt, 0, 0]);
  for (const atk of [witch().atk, [10, 0, 0, whip, 0, 0], [10, 0, 0, 0, 0, 0, 0, whip, 0]]) {
    const b = Object.assign(witch(), { atk: [...atk] });
    fixOwnSkills([b]); keepOwnSkills([b], all());
    assert.deepEqual([b.atk[3], b.atk[4], b.atk[7], b.atk[8]], [0, 0, melt, 0]);
  }
  // 敵のウィッチは大魔法を持たない。ダメージが同じ魔法より、防御が残っている相手へのメルトダウンを選ぶ
  ctx.attacks = attacks; ctx.uw = { selectPanel() {}, setTPanel() {} };
  for (const [attrs, name, guardLoss = 0] of [[[], 'メルトダウン'], [['GUARD_DOWN'], 'メルトダウン', 5], [['GUARD_DOWN'], '魔法', 11]]) {
    const w = Object.assign(witch(), { x: 5, y: 5 }), foe = unit(attrs, { x: 7, y: 5, color: 'BLUE', guardLoss });
    w.setMax(); w.newType();
    ctx.V = new UnitMap(6, 20, 15); ctx.charas = [w, foe];
    const f = new Fight(w);
    assert.ok(f.enemySelect());
    assert.equal(f.attack.data.name, name);
  }
  console.log('guard: OK');
};
process.once('beforeExit', () => { void run(); });
