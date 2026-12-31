// @ts-nocheck
// 系統の違う職業に転職できること、武器は転職後の職業に合う種類だけを装備できることを確かめる
import assert from 'node:assert/strict';
import { attackData, bodies, slots } from './common';
import { ctx } from '../src/core/context';
import { Body } from '../src/core/types';
import { UnitMap } from '../src/core/unitmap';
import { Equip } from '../src/core/equip';
import { Camp } from '../src/core/camp';

ctx.attacks = attackData;
const all = Array.from({ length: 26 }, (_, i) => bodies('E' + String(i + 1).padStart(2, '0'))).flat();
const type = (b) => attackData[b.atk[0]].attackN1;
const setup = () => {
  ctx.V = new UnitMap(6, 20, 15);
  const hero = bodies('init').find((b) => b.kind === 'CHARA');
  Object.assign(hero, { x: 1, y: 1, goalX: 1, goalY: 1, color: 'BLUE' });
  hero.atk = [1, 0, 0, 0, 0, 0];
  const eq = new Equip([hero]), notes = [];
  const camp = new Camp(eq, { notice(t) { notes.push(t); }, showSlot() {}, showBody() {}, showSkills() {}, analyze() {} }, []);
  camp.draw(slots);
  /** 手に持って枠に置く。置けたら true */
  const put = (b, x) => { camp.held = b; b.color = 'GREEN'; camp.putSlot({ x, y: 1 }); const ok = eq.bodies.includes(b); camp.held = null; return ok; };
  const drop = (b) => { eq.bodies.splice(eq.bodies.indexOf(b), 1); ctx.V.set(2, 0, b.x, b.y, 0); };
  return { hero, put, drop, notes };
};
const copy = (b) => Body.from(structuredClone(Object.fromEntries(Object.entries(b).filter(([k]) => k !== 'attrs'))));
const jobs = [...new Map(all.filter((b) => b.kind === 'CLASS').map((b) => [b.name, b])).values()];
const weapons = [...new Map(all.filter((b) => b.kind === 'WEPON').map((b) => [type(b), b])).values()];

ctx.freeJob = true;
const s = setup();
for (const j of [...jobs, ...jobs.toReversed()]) {
  const job = copy(j);
  assert.ok(s.put(job, 2), job.name);
  assert.equal(type(s.hero), type(job), job.name);
  for (const w of weapons) {
    const weapon = copy(w), ok = s.put(weapon, 3);
    assert.equal(ok, type(weapon) === type(job), `${job.name} ${weapon.name}`);
    if (ok) {
      // 武器を持ったままでは転職できない
      s.drop(job);
      assert.ok(!s.put(copy(j), 2)); assert.equal(s.notes.at(-1), '武器を外して下さい');
      s.drop(weapon); assert.ok(s.put(job, 2));
    }
  }
  s.drop(job);
}
// 原作の縛り
ctx.freeJob = false;
const t = setup(), mage = copy(jobs.find((b) => type(b) === 7));
assert.ok(!t.put(mage, 2)); assert.equal(t.notes.at(-1), '武器系統が違うので転職できません');
console.log(`job: OK（${jobs.length} 職）`);
