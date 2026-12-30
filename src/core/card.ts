import { Body, idiv, mid } from './types';
import { ctx, isSleeping } from './context';
import { Luck } from './luck';

/** none 使い終わった / closed 伏せた / open 開いた / lost 負けて消える途中 / won 勝って場に残る */
export type CardState = 'none' | 'closed' | 'open' | 'lost' | 'won';
export class Card {
  state: CardState = 'closed';
  constructor(public n: number, readonly red: boolean) {}
}
export interface Duel { foe: number; result: 'win' | 'lose' | 'draw' }

export const HAND = 7;
const OPEN_MAX = 3, GOAL = 3;

/** 能力値の 1/3 が札の数字になる。最後の1枚は HP で、並びは混ぜない */
function deal(b: Body, red: boolean): Card[] {
  const n = [b.str, b.def, b.mst, b.mdf, b.hit, b.mis, b.hp].map((v) => mid(0, idiv(v, 3), 99));
  for (let j = 0; j < 6; j++) { const k = Luck.rnd(5); [n[j], n[k]] = [n[k], n[j]]; }
  return n.map((v) => new Card(v, red));
}

/** カードバトルの規則（CardPanel.java の計算部分）。先に3勝するか、札を使い切ったときに勝ち数が多ければ勝ち */
export class CardGame {
  readonly blue: Card[];
  readonly red: Card[];
  wins = 0; losses = 0;
  /** 使った味方の札と敵の札の枚数。合体させた札も数える */
  private used = 0; private foes = 0;
  constructor(ba: Body, bb: Body) { this.blue = deal(ba, false); this.red = deal(bb, true); }

  canOpen(i: number): boolean { return this.blue[i].state === 'closed' && this.blue.filter((c) => c.state === 'open').length < OPEN_MAX; }
  open(i: number): void { this.blue[i].state = 'open'; }
  /** 敵が伏せ札を1枚開く。最初に3枚、あとは勝負のたびに1枚。もう開く札がなければ null */
  openFoe(): number | null {
    if (!this.red.some((c) => c.state === 'closed')) return null;
    let i: number;
    do i = Luck.rnd(6); while (this.red[i].state !== 'closed');
    this.red[i].state = 'open';
    return i;
  }

  /** 合体できる、同じ数字の2枚 */
  pair(): [number, number] | null {
    for (let i = 0; i < HAND; i++) for (let j = i + 1; j < HAND; j++) {
      const a = this.blue[i], b = this.blue[j];
      if (a.state === 'open' && b.state === 'open' && a.n === b.n) return [i, j];
    }
    return null;
  }
  /** 2枚を1枚にまとめて数字を2倍にする */
  merge([i, j]: [number, number]): void {
    this.blue[i].n = Math.min(this.blue[i].n * 2, 99);
    this.blue[j].state = 'none';
    this.used++;
  }

  /** どちらかがあと1勝なら、味方の一番強い札に勝てる最小の札。それ以外は開いた札から無作為 */
  private foeSelect(): number {
    const open = (list: Card[]): Card[] => list.filter((c) => c.state === 'open');
    if (this.wins === GOAL - 1 || this.losses === GOAL - 1) {
      const top = Math.max(...open(this.blue).map((c) => c.n));
      const best = open(this.red).filter((c) => c.n > top).sort((a, b) => a.n - b.n)[0];
      if (best) return this.red.indexOf(best);
    }
    let i: number;
    do i = Luck.rnd(6); while (this.red[i].state !== 'open');
    return i;
  }
  duel(i: number): Duel {
    this.used++; this.foes++;
    const foe = this.foeSelect(), a = this.blue[i], b = this.red[foe];
    if (a.n === b.n) { a.state = b.state = 'lost'; return { foe, result: 'draw' }; }
    const win = a.n > b.n;
    (win ? a : b).state = 'won'; (win ? b : a).state = 'lost';
    if (win) this.wins++; else this.losses++;
    return { foe, result: win ? 'win' : 'lose' };
  }
  /** 決着がついていれば勝ったかどうか。合体で札が先に尽きると、敵の残り札は敵の勝ちに数える */
  get outcome(): boolean | null {
    if (this.losses === GOAL) return false;
    if (this.wins === GOAL) return true;
    return this.used < HAND ? null : this.wins > this.losses + HAND - this.foes;
  }
}

/** 隣にいる、カードバトルを挑める敵（TalkPaint.java） */
export function talkTargets(ba: Body): Body[] {
  const talks = (b: Body): boolean => b.isType('ASK') || b.isType('TALKABLE');
  const ok = (b: Body | null): b is Body => !!b && !b.isPlayer && !isSleeping(b) && (ba.level === 0 || b.level <= ba.level)
    && !ctx.uw.have(b) && (ba.isType('MASTER') || (talks(ba) && talks(b)));
  if (!ba.isPlayer) return [];
  return [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, y]) => ctx.uw.search(ba.x + x, ba.y + y)).filter(ok);
}
