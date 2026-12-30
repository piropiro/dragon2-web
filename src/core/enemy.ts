import { Body, Point, idiv } from './types';
import { ctx, isSleeping, setWalkFrom } from './context';
import { Fight } from './fight';
import { Walk } from './walk';

/** 敵ターンに自動で動くユニットか */
export const isAuto = (b: Body): boolean =>
  b.isAlive && !isSleeping(b)
  && ((b.kind === 'DOLL' && b.isType('BERSERK')) || b.isPlayer === b.isType('CHARM'));

/** 1ユニット分の思考（EnemyTurn.java） */
export async function enemyMove(ba: Body): Promise<void> {
  setWalkFrom(ba);
  const walked = await walk(ba);
  const fought = await attack(ba);
  ctx.V.clear(1, 0, 0);
  ctx.V.clear(4, 0, 0);
  if (walked || fought) await ctx.uw.sleep(200);
}

async function attack(ba: Body): Promise<boolean> {
  const f = new Fight(ba);
  if (!f.enemySelect()) return false;
  ctx.V.set(1, 0, ba.x, ba.y, 4);
  await f.enemy();
  return true;
}

async function walk(ba: Body): Promise<boolean> {
  const V = ctx.V;
  const w = new Walk(ba);
  V.set(1, 0, ba.x, ba.y, 4);
  V.set(4, 0, ba.x, ba.y, 4);
  markGoal(ba);
  if (!isWalkable(ba)) return false;
  decideRoute(ba);
  const p = nearest(ba);
  if (p.x === ba.x && p.y === ba.y) return false;
  await ctx.uw.sleep(300);
  V.set(1, 0, ba.x, ba.y, 1);
  V.set(4, 0, ba.x, ba.y, 0);
  await w.moveTo(p);
  return true;
}

/** 行きたい場所に印を付ける: 3 ちょうどよい間合い / 2 その内側 */
function markGoal(ba: Body): void {
  const V = ctx.V;
  V.clear(1, 1, 0);
  V.distance(0, ba.x, ba.y, 100);
  V.distance(1, ba.x, ba.y, 100);
  if (!ba.isPlayer) {
    const c = ba.color === 'RED' ? ctx.uw.getCrystal('BLUE') : null;
    if (c && V.get(1, 0, c.x, c.y) !== 0) { V.set(1, 1, c.x, c.y, 3); return; }
    if (ba.goalX !== 0 || ba.goalY !== 0) {
      V.fillDia(1, 1, ba.goalX, ba.goalY, 1, 2);
      V.set(1, 1, ba.goalX, ba.goalY, 3);
      return;
    }
  }
  const others = ctx.charas.filter((b) => b.isAlive && b !== ba);
  const isFoe = (b: Body) => (b.color === ba.color) === ba.isType('CHARM');
  for (const b of others) if (isFoe(b)) V.fillDia(1, 1, b.x, b.y, ba.scope - 1, 2);
  for (const b of others) if (isFoe(b)) V.drawDia(1, 1, b.x, b.y, ba.scope, 3);
  for (const b of others) if (!isFoe(b) && V.get(1, 1, b.x, b.y) !== 0) V.set(1, 1, b.x, b.y, 1);
}

/** 相手が近い、または待機ターンを過ぎたら動く */
function isWalkable(ba: Body): boolean {
  let d = 255;
  ctx.V.each((x, y) => { if (ctx.V.get(1, 1, x, y) !== 0) d = Math.min(d, ctx.V.get(1, 3, x, y)); });
  if (ba.isPlayer || ba.range === 0) return true;
  return d + ba.scope <= ba.range + 1 || ctx.uw.getTurn() >= ba.limitTurn;
}

function decideRoute(ba: Body): void {
  const V = ctx.V;
  const near = { d: 255, x: ba.x, y: ba.y };   // 他ユニットを避けた最短
  const direct = { d: 255, x: ba.x, y: ba.y }; // ユニットを無視した最短
  const just = { d: 255, x: ba.x, y: ba.y };   // 理想の間合い
  const min = (m: typeof near, d: number, x: number, y: number): void => { if (d < m.d) { m.d = d; m.x = x; m.y = y; } };
  for (let y = 0; y < V.h; y++) for (let x = 0; x < V.w; x++) {
    const k = V.get(1, 1, x, y);
    if (k > 1) { min(near, V.get(0, 3, x, y), x, y); min(direct, V.get(1, 3, x, y), x, y); }
    if (k === 3) min(just, V.get(0, 3, x, y), x, y);
  }
  const step = ba.isType('OIL') ? idiv(ba.moveStep, 2) : ba.moveStep;
  if (just.d <= step + 1) V.distance(0, just.x, just.y, 100);
  else if (near.d < direct.d + step + 1) V.distance(0, near.x, near.y, 100);
  else if (direct.d < 100) { V.distance(1, direct.x, direct.y, 100); V.copy(1, 3, 0, 3); }
}

function nearest(ba: Body): Point {
  const V = ctx.V;
  let d = 255;
  let p: Point = { x: ba.x, y: ba.y };
  for (let y = 0; y < V.h; y++) for (let x = 0; x < V.w; x++) {
    if (V.get(1, 0, x, y) !== 0 && V.get(0, 3, x, y) < d) { d = V.get(0, 3, x, y); p = { x, y }; }
  }
  return p;
}
