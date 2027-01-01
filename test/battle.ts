// @ts-nocheck
// 原作（Java）と同じ乱数で自動対戦し、全ユニットの状態の記録が一致するかを確かめる。
// 期待値は原作のクラスを test/original/Sim.java で動かした記録のハッシュ。
import assert from 'node:assert/strict';
import { check, attackData, bodies, rows } from './common';
import { STAGES } from '../src/ui/stages';
import { ctx, UnitWorks, isSleeping } from '../src/core/context';
import { Body, Point } from '../src/core/types';
import { UnitMap } from '../src/core/unitmap';
import { JavaRandom, Luck } from '../src/core/luck';
import { Equip, setupEnemies } from '../src/core/equip';
import { Material, Summon, Treasure } from '../src/core/field';
import { turnChange } from '../src/core/turn';
import { enemyMove, isAuto } from '../src/core/enemy';
const pad = (n) => String(n).padStart(2, '0');
let out: string[] = [], turn = 0, blue: Point | null, tre: Treasure, sum: Summon, mat: Material, eq: Equip;
const V = () => ctx.V;
const anime = async (t: number, n: number, _f: Point, p: Point) => { const { x, y } = p, v = V();
  if (t === -2 || t === -10) { v.set(2, 0, x, y, 0); v.set(5, 0, x, y, 0); } else if (t === -3) v.set(2, 0, x, y, 0);
  else if (t === -4) { const i = v.get(2, 0, x, y), s = v.get(5, 0, x, y); v.set(2, 0, x, y, 0); v.set(5, 0, x, y, 0); let q = { x, y }, r; while ((r = v.downhill(0, q.x, q.y))) q = r; v.set(2, 0, q.x, q.y, i); v.set(5, 0, q.x, q.y, s); }
  else if (t === -7) v.set(5, 0, x, y, n); else if (t === -8) v.set(2, 0, x, y, n); };
const uw = { getTurn: () => turn, getCrystal: (c) => (c === 'BLUE' ? blue : null), search: (x, y) => ctx.charas.find((b) => b.isAlive && b.x === x && b.y === y) ?? null,
  have: (b) => eq.have(b), countItem() {}, async sleep() {}, setAnime: anime, async levelup(b) { if (b?.isPlayer) await eq.levelup(b); }, async message() { await tre.message(); await mat.message(); }, async limitOver() {},
  async dead(a) { const x = a.ba, y = a.target!; await anime(-2, 0, y, y); if (x.isPlayer) { eq.getExp(x, y); tre.fromHolder(y); const t = mat.get(a); if (t) tre.add(t); } },
  setMPanel(s) { out.push('M ' + s); }, async startMPanel() {}, selectPanel() {}, setHPanel() {}, closeHPanel() {}, hpdamage(n) { out.push('D ' + n); }, async hphenka() {}, async setNPanel() {}, closeNPanel() {}, setTPanel() {}, closeTPanel() {}, setAPanel() {}, closeAPanel() {}, setHelp() {} } satisfies UnitWorks;
const dump = (h: string) => { out.push('# ' + h);
  for (const b of ctx.charas) out.push(`${b.name} ${b.x},${b.y} ${b.hp}/${b.hpMax} s${b.store} ${b.str},${b.def},${b.mst},${b.mdf},${b.hit},${b.mis} e${b.exp} L${b.level} [${b.atk}] ${b.types.join('+')}`);
  for (const p of [0, 2, 3, 5]) { let k = 0; for (let x = 0; x < 20; x++) for (let y = 0; y < 15; y++) k = (Math.imul(k, 31) + V().get(p, 0, x, y)) | 0; out.push(`V${p} ${k}`); }
  out.push(`T ${tre.countText()} ${tre.sources.length}`); };
ctx.sleeping = 'ANTI_SLEEP'; ctx.uw = uw; ctx.attacks = attackData;
for (let stage = 1; stage <= 27; stage++) for (let sd = 0; sd < 4; sd++) {
  out = [];
  const seed = stage * 1000 + sd, r = new JavaRandom(seed); Luck.setup(seed + 1); turn = 0;
  const v = (ctx.V = new UnitMap(6, 20, 15)); v.load(0, 0, rows(stage));
  blue = null; v.each((x, y) => { if (v.get(0, 0, x, y) === 17) blue = { x, y }; }); blue ??= { x: -1, y: -1 };
  ctx.charas = []; eq = new Equip(bodies('init')); const pl = eq.getPlayers(), en = bodies('E' + pad(stage)); setupEnemies(en, 0, (n) => (n === 0 ? 0 : Math.max(0, n + Luck.swing(10) + 5)));
  tre = new Treasure(en); sum = new Summon(en); mat = new Material(); let c = 0;
  for (const b of bodies('E' + pad((stage % 27) + 1))) if (b.kind === 'CHARA' && c < 6) { c++; b.color = 'BLUE'; b.setMax(); b.newType(); b.setTypeState('SUMMON', false); b.goalX = b.goalY = 0; pl.push(b); }
  ctx.charas.push(...en); for (const b of en) if (b.isAlive) v.set(2, 0, b.x, b.y, b.img);
  for (const b of pl) { let x, y; do { x = r.nextIntBound(20); y = r.nextIntBound(15); } while (v.get(0, 0, x, y) === 5 || v.get(0, 0, x, y) >= 17 || v.get(2, 0, x, y) !== 0); b.x = x; b.y = y; ctx.charas.push(b); v.set(2, 0, x, y, b.img); }
  for (const b of ctx.charas) if (b.kind === 'CHARA' && sd % 2 === 1) { for (let i = 1; i < 4; i++) b.atk[i] = 1 + r.nextIntBound(134); b.mst += r.nextIntBound(30); b.str += r.nextIntBound(30); }
  dump(`start ${stage}/${sd}`);
  for (let t = 1; t <= 10; t++) { turn = t; await turnChange(true); dump('turn ' + t);
    for (const b of [...ctx.charas]) if (b.isAlive && b.isPlayer && !isSleeping(b) && !b.isType('CHARM')) { await enemyMove(b); if (b.isAlive) { await tre.search(b); v.set(3, 0, b.x, b.y, 1); } dump('P ' + b.name); }
    await turnChange(false); await sum.summon(); await tre.limitOver(); dump('enemy ' + t);
    for (const b of [...ctx.charas]) if (isAuto(b)) { await enemyMove(b); dump('E ' + b.name); } }
  check('battle', `${stage}/${sd}`, out);
}
// 原作との比較ではなく、今のデータの確認。ステージ C のヒツジは軽歩でも、浅瀬に囲まれた島から動かない
const moves = async (o) => {
  let n = 0;
  for (let y = 0; y < 15; y++) for (let x = 0; x < 20; x++) for (turn of [1, 30]) {
    const sheep = Object.assign(Body.from(STAGES[2].enemies[0]), o), foe = bodies('init').find((b) => b.kind === 'CHARA');
    if ((x === 9 && y === 8) || rows(3)[y][x] === 5) continue;
    const v = (ctx.V = new UnitMap(6, 20, 15)); v.load(0, 0, rows(3));
    Object.assign(foe, { x, y, color: 'BLUE' }); ctx.charas = [sheep, foe];
    for (const b of ctx.charas) { b.setMax(); b.newType(); }
    await enemyMove(sheep);
    if (sheep.x !== 9 || sheep.y !== 8) n++;
  }
  return n;
};
assert.equal(await moves({}), 0);
assert.ok((await moves({ range: 6, limitTurn: 0 })) > 0);
console.log('sheep: OK');
// 宝の置き場所。ステージ E: 高速ねこを倒すとファイアソード、14ターンまでにクリアするとポイズンダガー
// ステージ A: ガイコツ剣士を倒すと職：ファイター。ただし、もう持っていると出ない
const gains = async (n, name, at, own = []) => {
  turn = at; ctx.V = new UnitMap(6, 20, 15); ctx.V.load(0, 0, rows(n)); eq = new Equip(own);
  ctx.V.each((x, y) => { if (ctx.V.get(0, 0, x, y) === 17) blue = { x, y }; });
  const list = STAGES[n - 1].enemies.map(Body.from); setupEnemies(list);
  const t = new Treasure(list);
  t.fromHolder(list.find((b) => b.name === name));
  await t.clearItem();
  return t.sources.map((b) => b.name);
};
assert.deepEqual(await gains(5, '高速ねこ', 14), ['ファイアソード', 'ポイズンダガー']);
assert.deepEqual(await gains(5, '高速ねこ', 15), []);
assert.deepEqual(await gains(1, 'ガイコツ剣士', 14), ['職：ファイター']);
assert.deepEqual(await gains(1, 'ガイコツ剣士', 14, bodies('init')), []);
console.log('reward: OK');
// 配置するキャラとアイテムの能力は、乱数で変わらずデータどおりになる
for (const { enemies } of STAGES) {
  const list = enemies.map(Body.from); setupEnemies(list);
  list.forEach((b, i) => { for (const s of ['str', 'def', 'mst', 'mdf', 'hit', 'mis']) assert.equal(b[s + 'Max'], enemies[i][s + 'Max'], `${b.name} ${s}`); });
}
console.log('fixed: OK');
