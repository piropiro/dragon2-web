import { Body } from './types';
import { ctx, isSleeping } from './context';
import { Attack } from './attack';

/** 技の選択・反撃・決着処理（FightManager.java の計算部分） */
export class Fight {
  attack: Attack | null = null;
  counter: Attack | null = null;
  target: Body | null = null;
  constructor(readonly ba: Body) {}

  select(i: number, auto: boolean): boolean {
    const ba = this.ba;
    if (!ba.atk[i]) return false;
    if (i > 0 && ba.isType('CLOSE')) return false;
    const a = (this.attack = new Attack(ba, ba.atk[i]));
    if (!a.isAlive(auto)) return false;
    a.show();
    ctx.uw.selectPanel(true);
    ctx.uw.setTPanel(a, ba);
    return true;
  }

  /** 敵が一番効く技を選ぶ */
  enemySelect(): boolean {
    let best = -1, damage = -1;
    for (let k = 0; k < this.ba.atk.length; k++) {
      if (k > 0 && this.ba.isType('CLOSE')) break;
      const a = new Attack(this.ba, this.ba.atk[k]);
      if (a.isAlive(true) && damage < a.bestDamage) { damage = a.bestDamage; best = k; }
    }
    return best !== -1 && this.select(best, true);
  }

  /** 反撃に使う技。反撃専用の技を優先する */
  setCounter(b: Body): void {
    this.target = b;
    this.counter = null;
    if (!this.attack!.isEffect('COUNTER_ABLE')) return;
    const find = (list: number[], only: boolean): Attack | null => {
      for (const n of list) {
        if (n === 0) continue;
        const a = new Attack(b, n);
        if (a.isCounterable(this.ba, only)) return a;
      }
      return null;
    };
    this.counter = find([...b.atk].reverse(), true) ?? find(b.atk, false);
    if (this.counter) {
      ctx.uw.selectPanel(false);
      this.counter.selectTarget(this.ba);
      ctx.uw.selectPanel(true);
    }
  }

  async enemy(): Promise<void> {
    const a = this.attack!, uw = ctx.uw;
    const b = (this.target = a.best!);
    a.setTarget(b.x, b.y);
    a.searchTargets();
    a.selectTarget(b);
    uw.setTPanel(a, this.ba);
    ctx.V.clear(4, 0, 0);
    this.setCounter(b);
    uw.setAPanel(a, this.counter);
    await uw.sleep(300);
    await this.run();
  }

  async run(): Promise<void> {
    const uw = ctx.uw, b = this.target;
    await this.attack!.attack();
    if (this.counter && b && b.isAlive && !isSleeping(b)) {
      uw.setTPanel(this.counter, b);
      uw.selectPanel(false);
      await this.counter.attack();
      uw.selectPanel(true);
    }
    uw.closeHPanel(); uw.closeNPanel(); uw.closeTPanel(); uw.closeAPanel();
    await uw.levelup(this.ba);
    await uw.levelup(b);
    await uw.message();
    ctx.V.clear(1, 0, 0);
    ctx.V.clear(4, 0, 0);
  }
}
