/** 原作の enum / Body.kt / AttackData.kt に対応するデータ定義 */

export type GameColor = 'NONE' | 'BLUE' | 'RED' | 'GREEN' | 'YELLOW' | 'WHITE' | 'SKY';
export type BodyKind = 'CHARA' | 'CLASS' | 'WEPON' | 'ARMOR' | 'ITEM' | 'DOLL' | 'WAZA';
export type EnergyType = 'NONE' | 'STR' | 'DEF' | 'MST' | 'MDF' | 'HIT' | 'MIS';
export type DamageType = 'NONE' | 'SWORD' | 'MAGIC' | 'SWORD_ALL' | 'MAGIC_ALL';
export type AnimeType = 'NONE' | 'SINGLE' | 'ALL' | 'SINGLE_ARROW' | 'LASER_ARROW_2' | 'LASER_ARROW_3' | 'SOME_ARROW' | 'ROTATE';
export interface Point { x: number; y: number }

/** 移動タイプごとの名前と、地形番号 0〜10 の移動コスト */
export const MOVE_TYPES = {
  NONE: { text: '移動', steps: [1, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9] },
  FLY: { text: '飛行', steps: [1, 1, 1, 1, 1, 99, 1, 1, 1, 1, 1] },
  HEAVY: { text: '重歩', steps: [1, 3, 99, 6, 99, 99, 1, 2, 2, 2, 99] },
  LITE: { text: '軽歩', steps: [1, 1, 99, 3, 99, 99, 1, 2, 2, 2, 99] },
  SWIM: { text: '水中', steps: [99, 99, 99, 1, 1, 99, 1, 1, 1, 1, 99] },
  TWIN: { text: '水陸', steps: [2, 6, 99, 1, 1, 99, 1, 1, 1, 1, 99] },
  HOVER: { text: '浮遊', steps: [1, 1, 99, 1, 1, 99, 1, 1, 1, 1, 99] },
} as const;
export type MoveType = keyof typeof MOVE_TYPES;

/** [射程タイプ, 射程1, 射程2, 対象タイプ, 対象1, 対象2] */
export const TARGET_TYPES = {
  SINGLE_1: [0, 1, 0, 0, 0, 0], SINGLE_2: [0, 2, 0, 0, 0, 0], SINGLE_3: [0, 3, 0, 0, 0, 0],
  ALL_1: [1, 1, 0, 1, 0, 0], ALL_2: [1, 2, 0, 1, 0, 0], ALL_3: [1, 3, 0, 1, 0, 0], ALL_4: [1, 4, 0, 1, 0, 0],
  LONG_2: [1, 2, 1, 0, 0, 0], LONG_3: [1, 3, 1, 0, 0, 0],
  RING_2: [1, 2, 1, 1, 0, 0], RING_3: [1, 3, 1, 1, 0, 0],
  LASER_2: [3, 2, 0, 2, 2, 0], LASER_3: [3, 3, 0, 2, 3, 0],
  CROSS_2: [3, 2, 0, 1, 0, 0], CROSS_3: [3, 3, 0, 1, 0, 0],
  BREATH: [4, 2, 0, 4, 2, 0], HLINE: [4, 2, 1, 4, 2, 1],
  SQUARE_1: [2, 1, 0, 1, 0, 0], SPREAD: [1, 2, 1, 3, 1, 0],
} as const;
export type TargetType = keyof typeof TARGET_TYPES;

export const ATTR_TEXT = {
  DRAGON: '竜族', FIRE_200: '火炎倍打', FIRE_50: '火炎半減', FIRE_0: '火炎無効',
  ICE_200: '氷結倍打', ICE_50: '氷結半減', ICE_0: '氷結無効',
  THUNDER_200: '電撃倍打', THUNDER_50: '電撃半減', THUNDER_0: '電撃無効',
  TALKABLE: '会話可能', ASK: '説得可能', ANTI_ALL: '全部無効', ANTI_CRITICAL: '必殺無効',
  ANTI_DEATH: 'デス無効', NKILL: '即死無効', SLEEP: '睡眠', ANTI_SLEEP: '睡眠無効',
  POISON: '毒', ANTI_POISON: '毒無効', CLOSE: '封印', OIL: '油まみれ', CHARM: '魅了',
  ANTI_CHARM: '魅了無効', HEAL: '自然治癒', ATTACK_UP: '攻撃態勢', GUARD_UP: '防御態勢', GUARD_DOWN: '防御低下',
  S_WAIT: 'ウエイト', POWERUP: '強化', UNDEAD: '死霊', S_LOCK: 'ロック', SORA: '飛行', RIKU: '歩行',
  SUMMON: '召喚', DRAGON_KILLER: '竜退治', UNDEAD_KILLER: '死霊退治', MASTER: '魔物使い',
  SWORD_50: '剣斧半減', BADITEM: '劣化品', MAGIC_50: '魔法半減', FLY_ABLE: '飛行可能',
  SWIM_ABLE: '水中可能', MOVE_UP_1: '移動＋１', MOVE_UP_2: '移動＋２', SISTER: '妹', HERO: '主人公',
  M_RED: '赤玉', M_GREEN: '緑玉', M_BLUE: '青玉', MOVE_DOWN_1: '移動－１', LITE_WALK: '軽歩可能',
  BERSERK: '暴走', REGENE: '自然治癒',
} as const;
export type Attr = keyof typeof ATTR_TEXT;

export type AttackEffect =
  | 'DAMAGE_200' | 'DAMAGE_300' | 'HICHU' | 'TAME' | 'COUNTER_ABLE' | 'COMBO' | 'FIRE' | 'ICE' | 'THUNDER'
  | 'SORA_200' | 'DRAGON_200' | 'COUNTER_ONLY' | 'REGENE' | 'CRITICAL' | 'DEATH' | 'SLEEP' | 'POISON' | 'WET'
  | 'CHARM' | 'ATTACK_UP' | 'GUARD_UP' | 'NO_ATTACK' | 'REFRESH' | 'HIT_4' | 'MISS_4' | 'UPPER' | 'CHOP' | 'HEAL'
  | 'RIKU_0' | 'MIZU_0' | 'DAMAGE_150' | 'UNDEAD_200' | 'OIL' | 'RIKU_150' | 'MIZU_200' | 'MIZU_100' | 'HIT_12' | 'GUARD_DOWN' | 'CURE';

export interface AttackData {
  name: string; label: string; labelColor: GameColor; effect: AttackEffect[];
  damageType: DamageType; attackN1: number; targetType: TargetType;
  animeType: AnimeType; animeN1: number; energyType: EnergyType; energyCost: number;
}
export interface AnimeData { name: string; sleep: number; anime: number[] }

/** ユニット・アイテム共通のデータ（Body.kt） */
export class Body {
  name = 'none';
  x = 0; y = 0; level = 0; exp = 0;
  hp = 0; hpMax = 0;
  str = 0; strMax = 0; def = 0; defMax = 0; mst = 0; mstMax = 0;
  mdf = 0; mdfMax = 0; hit = 0; hitMax = 0; mis = 0; misMax = 0;
  moveStep = 0; moveType: MoveType = 'NONE';
  color: GameColor = 'NONE'; img = 0;
  atk: number[] = [0, 0, 0, 0, 0, 0];
  kind: BodyKind = 'CHARA';
  attrList: Attr[] = [];
  range = 0; scope = 0; limitTurn = 0; goalX = 0; goalY = 0; store = 0;
  /** 「防御低下」で下がっている量。当たるたびに積み重なる */
  guardLoss = 0;
  private attrs = new Set<Attr>();

  static from(src: Record<string, unknown>): Body {
    const b = new Body();
    const { attrSet: _s, alive: _a, ...rest } = src;
    Object.assign(b, structuredClone(rest));
    return b;
  }
  /** Java の clone() と同じ浅いコピー */
  copy(): Body { return Object.assign(new Body(), this); }

  /** 〜Max の値から現在値を決める（能力値は 1/10） */
  setMax(): void {
    this.hp = this.hpMax;
    this.str = idiv(this.strMax, 10); this.def = idiv(this.defMax, 10);
    this.mst = idiv(this.mstMax, 10); this.mdf = idiv(this.mdfMax, 10);
    this.hit = idiv(this.hitMax, 10); this.mis = idiv(this.misMax, 10);
    this.store = 8;
  }
  newType(): void { this.attrs = new Set(this.attrList); }
  mergeTypeState(list: Attr[]): void { for (const a of list) this.attrs.add(a); }
  setTypeState(a: Attr, on: boolean): void { if (on) this.attrs.add(a); else this.attrs.delete(a); }
  isType(a: Attr): boolean { return this.attrs.has(a); }
  get types(): Attr[] { return [...this.attrs].sort(); }
  get isAlive(): boolean { return this.hp > 0; }
  get isPlayer(): boolean { return this.color === 'BLUE'; }
}

/** 物理攻撃を受けるときの防御。「防御低下」の間は下がる */
export const guard = (b: Body): number => (b.isType('GUARD_DOWN') ? Math.max(0, b.def - b.guardLoss) : b.def);

/** Java の int 割り算（0 方向への切り捨て） */
export const idiv = (a: number, b: number): number => Math.trunc(a / b);
export const mid = (lo: number, v: number, hi: number): number => Math.max(lo, Math.min(v, hi));
