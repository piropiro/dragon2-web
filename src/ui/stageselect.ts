import { FINAL_MAP, stageName } from '../core/save';
import { IMG, sprite } from './assets';
import type { Game } from './game';

/** ステージの全体を半分の大きさで描く */
function thumbnail(game: Game, map: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 320; c.height = 240;
  g.scale(0.5, 0.5);
  g.imageSmoothingQuality = 'high';
  const { rows, units } = game.preview(map);
  rows.forEach((row, y) => row.forEach((tile, x) => sprite(g, IMG.back, tile, x * 32, y * 32)));
  for (const u of units) sprite(g, IMG.chara, u.img, u.x * 32, u.y * 32);
  return c;
}

/** ステージの一覧を作る。選べるのはクリア済み、次、通り過ぎたステージだけ */
export function showStages(game: Game, box: HTMLElement): void {
  const { nexts, cleared, skipped, isFirst } = game.progress;
  let focus: HTMLElement | null = null;
  box.replaceChildren(...Array.from({ length: FINAL_MAP }, (_, i) => {
    const map = i + 1, next = nexts.includes(map), done = cleared.includes(map), open = skipped.includes(map);
    const b = document.createElement('button'), name = document.createElement('span'), state = document.createElement('small');
    b.type = 'button';
    b.disabled = !next && !done && !open;
    b.classList.toggle('next', next);
    name.textContent = stageName(map, isFirst && map === 1);
    state.textContent = next ? '次のステージ' : done ? 'クリア済み' : open ? '未クリア・出撃可' : '未クリア';
    b.append(thumbnail(game, map), name, state);
    b.onclick = () => game.departTo(map);
    if (next) focus ??= b;
    return b;
  }));
  const f = focus as HTMLElement | null;
  f?.focus({ preventScroll: true });
  f?.scrollIntoView({ block: 'center' });
}
