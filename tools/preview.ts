// @ts-nocheck
// 全ステージをクリアしたセーブ入りの preview-allclear.html を作る
import { writeFileSync, readFileSync } from 'node:fs';
import { attackData, bodies } from '../test/common';
import { ctx } from '../src/core/context';
import { Progress, makeSave, restore } from '../src/core/save';
ctx.attacks = attackData;
const list = bodies('init');
for (const b of list) {
  const hero = b.attrList.includes('HERO'), sis = b.attrList.includes('SISTER');
  if (!hero && !sis) continue;
  b.name = hero ? 'アレン' : 'エルナ';
  Object.assign(b, { level: 30, hpMax: 200, strMax: 600, defMax: 400, mstMax: 600, mdfMax: 400, hitMax: 600, misMax: 300 });
  b.setMax();
}
const p = Object.assign(new Progress(), { mapNum: 26, allClear: true, stage: 26, cleared: Array.from({ length: 26 }, (_, i) => i + 1) });
p.record(list);
const save = JSON.parse(JSON.stringify(makeSave(p, list)));
const r = restore(save);
const html = readFileSync('docs/index.html', 'utf8'), key = 'dragon2-web:slot';
if (html.split(key).length !== 2 || html.split('<head>').length !== 2) throw new Error('差し込む場所が違う');
const seed = '<script>try{var k="dragon2-preview:slot1";if(!localStorage.getItem(k))localStorage.setItem(k,' + JSON.stringify(JSON.stringify(save)).replace(/</g, '\\u003c') + ')}catch(e){}</script>';
const out = html.split(key).join('dragon2-preview:slot').split('<head>').join('<head>' + seed);
writeFileSync('preview-allclear.html', out);
console.log('nexts', r.progress.nexts, 'cleared', r.progress.cleared.length, list.map((b) => b.name + ':' + b.color).join(' '));
