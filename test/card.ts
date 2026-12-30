// @ts-nocheck
// カードバトルの規則が原作と一致すること、挑める相手の条件、仲間にしたときの持ち物を確かめる。
// 期待値は原作のクラスを test/original/CardSim.java で動かした記録のハッシュ。
import assert from 'node:assert/strict';
import { check, bodies } from './common';
import { ctx } from '../src/core/context';
import { Body } from '../src/core/types';
import { UnitMap } from '../src/core/unitmap';
import { JavaRandom, Luck } from '../src/core/luck';
import { CardGame, talkTargets } from '../src/core/card';
import { Treasure } from '../src/core/field';

const CODE = { none: 0, closed: 1, open: 2, lost: 0, won: 4 };
for (let group = 0; group < 10; group++) {
  const out = [];
  for (let seed = group * 30; seed < group * 30 + 30; seed++) {
    const r = new JavaRandom(seed), max = [12, 60, 400][seed % 3];
    const make = () => Object.assign(new Body(), Object.fromEntries(['str', 'def', 'mst', 'mdf', 'hit', 'mis', 'hp'].map((k) => [k, r.nextIntBound(max)])));
    const a = make(), b = make();
    Luck.setup(seed + 1);
    const g = new CardGame(a, b);
    for (let i = 0; i < 3; i++) g.openFoe();
    const dump = (h) => out.push(`${h} ${[g.blue, g.red].map((l) => l.map((c) => `${c.n}:${CODE[c.state]}`).join(' ')).join(' / ')} ${g.wins}-${g.losses}`);
    dump('start ' + seed);
    while (g.outcome === null) {
      const op = r.nextIntBound(9);
      if (op > 6) { const p = g.pair(); if (p) g.merge(p); }
      else if (g.blue[op].state === 'open') { g.duel(op); if (g.outcome === null) g.openFoe(); }
      else if (g.canOpen(op)) g.open(op);
      if (g.outcome === null) dump('op ' + op);
    }
    out.push('end ' + (g.outcome ? '説得に成功した。' : '説得に失敗した。'));
  }
  check('card', String(group), out);
}
Luck.setup();

const unit = (over, ...attrs) => { const b = Object.assign(new Body(), { name: 'u', hp: 1, level: 5, color: 'RED', attrList: attrs, x: 6, y: 5 }, over); b.newType(); return b; };
const hero = (over, ...attrs) => unit({ color: 'BLUE', x: 5, ...over }, ...attrs);
let owned = false;
ctx.uw = { search: (x, y) => ctx.charas.find((b) => b.hp > 0 && b.x === x && b.y === y) ?? null, have: () => owned, countItem() {}, getTurn: () => 1, getCrystal: () => null, setMPanel() {}, async startMPanel() {} };
const count = (a, ...foes) => { ctx.charas = [a, ...foes]; return talkTargets(a).length; };
const sleeping = ctx.sleeping;
ctx.sleeping = 'SLEEP';
assert.equal(count(hero({}, 'ASK'), unit({}, 'TALKABLE'), unit({ x: 4 }, 'ASK'), unit({ x: 5, y: 4 }), unit({ x: 5, y: 7 }, 'ASK')), 2);
assert.equal(count(hero({}, 'ASK'), unit({ level: 6 }, 'TALKABLE')), 0);
assert.equal(count(hero({}, 'ASK'), unit({}, 'TALKABLE', 'SLEEP')), 0);
assert.equal(count(hero({}), unit({}, 'TALKABLE')), 0);
assert.equal(count(hero({}, 'MASTER'), unit({})), 1);
assert.equal(count(hero({}, 'ASK'), unit({ color: 'BLUE' }, 'ASK')), 0);
assert.equal(count(unit({ x: 5 }, 'ASK', 'CHARM'), hero({ x: 6 }, 'ASK')), 0);
owned = true;
assert.equal(count(hero({}, 'ASK'), unit({}, 'TALKABLE')), 0);
owned = false;
ctx.sleeping = sleeping;

// 期限のない持ち物は、倒したときは手に入らず、仲間にしたときだけ手に入る
ctx.V = new UnitMap(6, 20, 15);
const foe = unit({ x: 3, y: 3 }), gift = Object.assign(new Body(), { kind: 'ITEM', name: 'gift', hpMax: 1, x: 1, y: 1, goalX: 3, goalY: 3 });
const t = new Treasure([foe, gift]);
t.fromHolder(foe);
assert.equal(t.sources.length, 0);
t.addMember(foe).then(() => { assert.deepEqual(t.sources, [foe, gift]); console.log('card: OK'); });
assert.ok(bodies('E05').some((b) => b.attrList.includes('TALKABLE')));
