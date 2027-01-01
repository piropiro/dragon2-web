import { Attr, Body, idiv } from './types';
import { ctx, isSleeping } from './context';
import { LAND, TILE, getLand } from './walk';

/** ターンの変わり目の処理（TurnManager.java の turnChange） */
export async function turnChange(player: boolean): Promise<void> {
  const V = ctx.V;
  V.clear(1, 0, 0); V.clear(3, 0, 0); V.clear(4, 0, 0);
  for (const b of ctx.charas) {
    if (!b.isAlive) continue;
    if (!b.isType('S_WAIT')) V.set(5, 0, b.x, b.y, 0);
    b.setTypeState('SORA', false);
    b.setTypeState('RIKU', false);
    await land(b, player);
    await poison(b, player);
    await heal(b, player);
    await berserk(b, player);
    status(b, 'ATTACK_UP', 4);
    status(b, 'GUARD_UP', 5);
    status(b, 'CLOSE', 3);
    status(b, 'OIL', 10);
    status(b, 'CHARM', 6);
    status(b, ctx.sleeping, 1);
    // 防御低下は消えない。ほかの印が出ていなければ、その印を出す
    if (b.isType('GUARD_DOWN') && V.get(5, 0, b.x, b.y) === 0) V.set(5, 0, b.x, b.y, 13);
    if (b.isType('S_WAIT')) {
      b.setTypeState('S_WAIT', false);
      if (b.isType('CHARM') || isSleeping(b)) b.setTypeState('S_LOCK', true);
    }
  }
}

function status(b: Body, a: Attr, icon: number): void {
  if (!b.isType('S_WAIT')) b.setTypeState(a, false);
  else if (b.isType(a)) ctx.V.set(5, 0, b.x, b.y, icon);
}

async function land(b: Body, player: boolean): Promise<void> {
  if (getLand(b) === LAND.SKY) return;
  const p = { x: b.x, y: b.y }, uw = ctx.uw;
  switch (ctx.V.get(0, 0, b.x, b.y)) {
    case TILE.CRYSTAL_BLUE:
      if (b.isPlayer !== player) return;
      if (b.hp === b.hpMax && !b.isType('POISON')) return;
      b.setTypeState('POISON', false);
      await uw.setAnime(1, -1, p, p);
      b.hp = Math.min(b.hp + Math.max(2, idiv(b.hpMax, 4)), b.hpMax);
      return;
    case TILE.AQUA: case TILE.BLUE:
      if (b.isType('ANTI_ALL') || b.isType('SWIM_ABLE') || b.moveType === 'SWIM' || b.moveType === 'TWIN') return;
      b.setTypeState('CLOSE', true);
      if (!isSleeping(b) && !b.isType('CHARM')) b.setTypeState('S_WAIT', true);
      return;
    case TILE.POISON:
      if (!b.isType('ANTI_ALL') && !b.isType('ANTI_POISON')) b.setTypeState('POISON', true);
      return;
    case TILE.OIL:
      if (b.isType('ANTI_ALL')) return;
      b.setTypeState('OIL', true);
      if (!isSleeping(b) && !b.isType('CHARM')) b.setTypeState('S_WAIT', true);
      return;
    case TILE.FIRE: {
      if (b.isPlayer !== player || b.isType('FIRE_0')) return;
      let i = 4;
      if (b.isType('FIRE_200')) i *= 2;
      if (b.isType('OIL')) i *= 2;
      if (b.isType('FIRE_50')) i = idiv(i, 2);
      await uw.setAnime(1, -10, p, p);
      b.hp = Math.max(1, b.hp - Math.max(2, idiv(b.hpMax * i, 16)));
    }
  }
}

async function poison(b: Body, player: boolean): Promise<void> {
  if (!b.isType('POISON')) return;
  if (b.isPlayer !== player || b.hp === 1) ctx.V.set(5, 0, b.x, b.y, 2);
  else {
    await ctx.uw.setAnime(-7, 2, b, b);
    b.hp = Math.max(1, b.hp - Math.max(1, idiv(b.hpMax, 8)));
  }
  if (b.hp === 1) b.setTypeState('POISON', false);
}

async function berserk(b: Body, player: boolean): Promise<void> {
  if (b.kind !== 'DOLL' || !b.isType('BERSERK')) return;
  if (b.isPlayer !== player) { ctx.V.set(5, 0, b.x, b.y, 12); return; }
  for (const k of ['str', 'def', 'mst', 'mdf', 'hit', 'mis'] as const) b[k] = Math.max(0, b[k] - 1);
  await ctx.uw.setAnime(-7, 12, b, b);
}

async function heal(b: Body, player: boolean): Promise<void> {
  if (!b.isType('HEAL')) return;
  if (b.isPlayer !== player || b.hp === b.hpMax) ctx.V.set(5, 0, b.x, b.y, 7);
  else if (b.mst > 0) {
    await ctx.uw.setAnime(-7, 7, b, b);
    b.mst = Math.max(0, b.mst - 2);
    b.hp = Math.min(b.hpMax, b.hp + idiv(b.hpMax, 2));
  } else b.setTypeState('HEAL', false);
}
