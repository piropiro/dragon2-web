import { Body } from './types';
import { TUTO } from './texts';

/**
 * 最初のステージで出す助言（Tutorial.java）。
 * 原作は妹の分岐条件が主人公の条件と重複していて表示されなかったため、妹（SISTER）に直した。
 * 戻り値は [文, 色]。色は 1 青 / 2 緑 / 3 赤。
 */
export function tutorial(ba: Body, bb: Body | null, skill: number): [string[], number] {
  if (!bb) return [TUTO[0], 1];
  const full = bb.hp === bb.hpMax;
  type Row = Record<string, [number, number]>;
  let row: Row | null = null;
  if (ba.isType('HERO')) {
    row = skill === 0
      ? { 'ゴブリン': [1, 3], 'ピクシー': [2, 1], 'ガイコツ剣士': full ? [3, 2] : [4, 1] }
      : { 'ゴブリン': [5, 3], 'ピクシー': [6, 3], 'ガイコツ剣士': full ? [7, 1] : [8, 3] };
  } else if (ba.isType('SISTER')) {
    row = skill === 0
      ? { 'ゴブリン': [9, 1], 'ピクシー': [10, 3], 'ガイコツ剣士': full ? [11, 1] : [12, 3] }
      : { 'ゴブリン': [13, 1], 'ピクシー': [14, 3], 'ガイコツ剣士': full ? [15, 2] : [16, 1] };
  }
  const hit = row?.[bb.name];
  return hit ? [TUTO[hit[0]], hit[1]] : [TUTO[0], 1];
}
