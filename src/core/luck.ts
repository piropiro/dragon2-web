import type { Body } from './types';

/** java.util.Random と同じ乱数列を作る。シードを揃えると原作と結果を比較できる */
export class JavaRandom {
  private seed: bigint;
  constructor(seed: number | bigint = BigInt(Date.now()) * 1000003n + BigInt(Math.floor(Math.random() * 2 ** 32))) {
    this.seed = (BigInt(seed) ^ 0x5deece66dn) & ((1n << 48n) - 1n);
  }
  private next(bits: number): number {
    this.seed = (this.seed * 0x5deece66dn + 0xbn) & ((1n << 48n) - 1n);
    return Number(BigInt.asIntN(32, this.seed >> BigInt(48 - bits)));
  }
  nextInt(): number { return this.next(32); }
  nextIntBound(n: number): number {
    if ((n & -n) === n) return Number((BigInt(n) * BigInt(this.next(31))) >> 31n);
    for (;;) {
      const bits = this.next(31);
      const val = bits % n;
      if (bits - val + (n - 1) <= 0x7fffffff) return val;
    }
  }
}

let random = new JavaRandom();
export const Luck = {
  setup(seed?: number): void { random = seed === undefined ? new JavaRandom() : new JavaRandom(seed); },
  /** 0〜i */
  rnd(i: number): number { return random.nextIntBound(i + 1); },
  /** -i〜+i。原作はモードによって敵味方で偏らせるため Body を受け取る（通常モードでは未使用） */
  swing(i: number, _body: Body): number { return (random.nextInt() % (i + 1)) + 0; },
};
