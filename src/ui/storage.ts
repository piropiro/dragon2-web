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

export function exportFile(data: SaveData): void {
  const d = new Date(data.savedAt), p = (n: number): string => String(n).padStart(2, '0');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `ryutaiji2_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
