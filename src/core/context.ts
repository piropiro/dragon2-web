import { Attr, AttackData, AnimeData, Body, GameColor, Point } from './types';
import type { UnitMap } from './unitmap';
import type { Attack } from './attack';

/** 画面側に依頼する処理（UnitWorks.java のうち戦闘で使うもの） */
export interface UnitWorks {
  getTurn(): number;
  getCrystal(color: GameColor): Point | null;
  search(x: number, y: number): Body | null;
  have(body: Body): boolean;
  countItem(): void;
  sleep(ms: number): Promise<void>;
  setAnime(type: number, n: number, from: Point, to: Point): Promise<void>;
  dead(attack: Attack): Promise<void>;
  levelup(body: Body | null): Promise<void>;
  message(): Promise<void>;
  limitOver(): Promise<void>;
  /** 画面に出す文をためる / まとめて表示する */
  setMPanel(s: string): void;
  startMPanel(body: Body): Promise<void>;
  selectPanel(attacker: boolean): void;
  setHPanel(target: Body, by: Body, damage: number, hit: boolean): void;
  closeHPanel(): void;
  hpdamage(n: number): void;
  hphenka(): Promise<void>;
  setNPanel(body: Body, n: number): Promise<void>;
  closeNPanel(): void;
  setTPanel(attack: Attack, body: Body): void;
  closeTPanel(): void;
  setAPanel(a: Attack | null, b: Attack | null): void;
  closeAPanel(): void;
  setHelp(lines: string[], color: number): void;
}

/** 原作の static フィールド（PaintBase / AttackBase / Statics）をまとめたもの */
export const ctx = {
  uw: null as unknown as UnitWorks,
  V: null as unknown as UnitMap,
  charas: [] as Body[],
  attacks: [] as AttackData[],
  animes: [] as AnimeData[],
  /** 移動前の位置（Rewalk.java） */
  walkFrom: { x: 0, y: 0 } as Point,
  /**
   * 「眠っている」状態を表す属性。
   * 原作の現行ソースは ANTI_SLEEP（睡眠無効）を眠り状態として使っており、耐性と状態が混ざっている。
   * ここでは SLEEP に直した。原作との比較テストでだけ ANTI_SLEEP に切り替える。
   */
  sleeping: 'SLEEP' as Attr,
  /** マテリアルを小物と別の枠に装備する。原作は同じ枠なので、原作との比較テストでだけ false にする */
  materialSlot: true,
  /** 魔法半減が効く。原作は名前が出るだけなので、原作との比較テストでだけ false にする */
  magicHalf: true,
  /** 海波斬が沼と溶岩、濡れた敵と油まみれの敵にも効く。原作は水中だけなので、原作との比較テストでだけ false にする */
  wideWave: true,
  /** どの職業にも転職できる。原作は同じ武器系統の中だけなので、原作との比較テストでだけ false にする */
  freeJob: true,
  /** レベルアップの伸びに小物の数字も加える。原作は加えるので、原作との比較テストでだけ true にする */
  itemGrowth: false,
};

export const isSleeping = (b: Body): boolean => b.isType(ctx.sleeping);
export const isWalked = (b: Body): boolean => b.x !== ctx.walkFrom.x || b.y !== ctx.walkFrom.y;
export const setWalkFrom = (b: Body): void => { ctx.walkFrom = { x: b.x, y: b.y }; };

/** 武器の系統: 1 剣斧突進 / 2 短剣槍弓 / 3 魔法など */
export const weaponGroup = (n: number): number => (n >= 1 && n <= 3 ? 1 : n >= 4 && n <= 6 ? 2 : 3);
