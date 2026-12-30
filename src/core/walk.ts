import { Body, MOVE_TYPES, MoveType, Point } from './types';
import { ctx, setWalkFrom } from './context';
import { OUT } from './unitmap';

/** 地形番号（back.gif の並び順） */
export const TILE = {
  WHITE: 0, YELLOW: 1, GREEN: 2, AQUA: 3, BLUE: 4, BLACK: 5, ICE: 6, POISON: 7, OIL: 8, FIRE: 9, SKY: 10,
  START_BLUE: 15, START_RED: 16, CRYSTAL_BLUE: 17, CRYSTAL_RED: 18, BROKEN_BLUE: 19, BROKEN_RED: 20,
  BOX: 21, BOX_OPEN: 22, BOX_BROKEN: 23, MAGIC_OPEN: 24, MAGIC: 25,
} as const;

/** 立っている場所の種類。getTikei の戻り値 */
export const LAND = { SKY: 1, LAND: 2, SEA: 3, POOL: 4, ICE: 5 } as const;

export function getLand(b: Body): number {
  if (b.isType('SORA')) return LAND.SKY;
  if (!b.isType('RIKU') && !b.isType('SLEEP') && (b.moveType === 'FLY' || b.moveType === 'HOVER')) return LAND.SKY;
  switch (ctx.V.get(0, 0, b.x, b.y)) {
    case TILE.ICE: return LAND.ICE;
    case TILE.AQUA: case TILE.BLUE: return LAND.SEA;
    case TILE.POISON: case TILE.OIL: case TILE.FIRE: return LAND.POOL;
    default: return LAND.LAND;
  }
}

/** 移動範囲の計算と移動（Walk.java） */
export class Walk {
  private step: number;
  constructor(readonly ba: Body) {
    const V = ctx.V;
    let type: MoveType = ba.moveType;
    let step = ba.moveStep;
    if (ba.isType('MOVE_UP_2')) step += 2;
    if (ba.isType('MOVE_UP_1')) step += 1;
    if (ba.isType('MOVE_DOWN_1')) step -= 1;
    if (ba.isType('OIL')) step = Math.trunc((step + 1) / 2);
    if (ba.isType('SORA')) type = 'FLY';
    if (ba.isType('RIKU')) type = 'HEAVY';
    if (ba.isType('FLY_ABLE')) type = 'FLY';
    this.step = step;

    const cost: number[] = [...MOVE_TYPES[type].steps];
    if (ba.isType('LITE_WALK')) { cost[0] = 1; cost[1] = 1; }
    if (ba.isType('SWIM_ABLE')) { cost[3] = 1; cost[4] = 1; }
    for (let i = 0; i < cost.length; i++) if (cost[i] > step) cost[i] = 255;

    V.clear(0, 2, 0);
    V.table(0, 0, 0, 2, cost);
    V.replace(0, 2, 0, 0, 2, 1);
    V.copy(0, 2, 1, 2);
    for (const b of ctx.charas) if (b.isAlive) V.set(0, 2, b.x, b.y, 255);
    V.set(0, 2, ba.x, ba.y, 1);
    V.distance(0, ba.x, ba.y, step + 1);
    V.select(0, 3, OUT, 1, 0, 0, 1);
    for (const b of ctx.charas) if (b.isAlive) V.set(1, 0, b.x, b.y, 0);
    V.set(1, 0, ba.x, ba.y, 1);
  }

  async moveTo(p: Point): Promise<void> {
    setWalkFrom(this.ba);
    ctx.V.distance(0, p.x, p.y, this.step + 1);
    const from = { x: this.ba.x, y: this.ba.y };
    await ctx.uw.setAnime(-4, 0, from, from);
    this.ba.x = p.x;
    this.ba.y = p.y;
    ctx.V.clear(1, 0, 0);
  }
}
