import type { SaveData } from '../core/save';

/** 0 はオートセーブ、1〜3 は手動 */
export const SLOTS = [0, 1, 2, 3];
const key = (n: number): string => `dragon2-web:slot${n}`;
/** ブラウザに保存できない環境でも、開いている間だけは使えるようにする */
const memory = new Map<number, string>();

/** ブラウザに残せたら true */
export function writeSlot(n: number, data: SaveData): boolean {
  const text = JSON.stringify(data);
  memory.set(n, text);
  try { localStorage.setItem(key(n), text); return true; } catch { return false; }
}
export function readSlot(n: number): unknown {
  let text: string | null | undefined;
  try { text = localStorage.getItem(key(n)); } catch { /* 使えない環境 */ }
  text ??= memory.get(n);
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}
