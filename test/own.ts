// @ts-nocheck
// 固有技が職業の技を覚えても消えないこと、古い記録で消えていたものが戻ることを確かめる
import assert from 'node:assert/strict';
import { attackData, bodies } from './common';
import { ctx } from '../src/core/context';
import { Equip, keepOwnSkills, skillList } from '../src/core/equip';
import { Progress, makeSave, restore } from '../src/core/save';

ctx.attacks = attackData;
const all = () => [...bodies('init'), ...Array.from({ length: 27 }, (_, i) => bodies('E' + String(i + 1).padStart(2, '0'))).flat()];
const sources = all(), find = (name, kind = 'CHARA') => all().find((b) => b.kind === kind && b.name === name);
const place = (b, x = 1) => Object.assign(b, { x, y: 1, ...(x === 1 ? { goalX: 1, goalY: 1, color: 'BLUE' } : { color: 'GREEN' }) });
const id = (name) => attackData.findIndex((a) => a.name === name);
/** 職業に就いて技を覚える */
const work = (b, ...jobs) => { for (const j of jobs) new Equip([b, Object.assign(place(find('職：' + j, 'CLASS'), 2), { exp: 200 })]).equip(b); return b; };
const jobs = ['サムライ', 'スナイパー', 'ウィザード'];

let own = 0;
const names = new Set();
for (const s of sources) {
  if (s.kind !== 'CHARA' || names.has(s.name + s.atk[3]) || !(s.attrList.includes('ASK') || s.attrList.includes('TALKABLE'))) continue;
  names.add(s.name + s.atk[3]);
  const mine = [s.atk[3], s.atk[4]].filter(Boolean);
  const b = place(all().find((c) => c.name === s.name && c.kind === 'CHARA' && c.atk[3] === s.atk[3]));
  if (b.attrList.includes('HERO')) b.name = 'アレン';
  keepOwnSkills([b], sources);
  work(b, ...jobs);
  assert.deepEqual(b.atk.slice(7).filter(Boolean), mine, s.name);
  assert.deepEqual([b.atk[3], b.atk[4]], [id('乱れ射ち'), id('アイスブレード')], s.name);
  assert.deepEqual(skillList(b).slice(1, 1 + mine.length), mine);
  // 2度呼んでも、保存して読み直しても同じ
  const before = JSON.stringify(b.atk);
  keepOwnSkills([b], sources);
  assert.equal(JSON.stringify(b.atk), before);
  assert.equal(JSON.stringify(restore(JSON.parse(JSON.stringify(makeSave(new Progress(), [b])))).bodies[0].atk), before);
  if (mine.length) own++;

  // 直す前の記録: 職業の技を1つ覚えたもの、2つ覚えて固有技が消えたもの
  for (const n of [1, 2, 3]) {
    const old = work(place(all().find((c) => c.name === s.name && c.kind === 'CHARA' && c.atk[3] === s.atk[3])), ...jobs.slice(0, n));
    const learned = [old.atk[3], old.atk[4]].filter((k) => k && !mine.includes(k));
    keepOwnSkills([old], sources);
    assert.deepEqual([old.atk[3], old.atk[4]].filter(Boolean), learned, s.name);
    // ソードマスターは固有技が2種類あり、消えた後は区別できない
    if (s.name !== 'ソードマスター' || n < 2) assert.deepEqual(old.atk.slice(7).filter(Boolean), mine, s.name);
    else assert.ok(old.atk[7] !== 0);
  }
}
// 固有技と同じ技の職業に就いても、二重には覚えない
const angel = place(find('エンジェル'));
keepOwnSkills([angel], sources);
work(angel, 'エンジェル');
assert.equal(angel.atk.filter((n) => n === id('ホーリーランス')).length, 1);
console.log(`own: OK（固有技を持つ仲間 ${own}）`);
