import { EXTRA_MAP, FINAL_MAP, stageName } from '../core/save';
import { IMG, sprite } from './assets';
import type { Game } from './game';
import { drawTile } from './ground';

/** ステージの全体を半分の大きさで描く */
function thumbnail(game: Game, map: number): HTMLCanvasElement {
  const full = document.createElement('canvas'), g = full.getContext('2d')!;
  full.width = 640; full.height = 480;
  const { rows, units } = game.preview(map);
  rows.forEach((row, y) => row.forEach((tile, x) => drawTile(g, map, tile, x, y)));
  for (const u of units) sprite(g, IMG.chara, u.img, u.x * 32, u.y * 32, 1);
  // 1枚の絵にしてから縮める。別々に縮めると、絵の周りの枠線がにじむ
  const c = document.createElement('canvas'), small = c.getContext('2d')!;
  c.width = 320; c.height = 240;
  small.imageSmoothingQuality = 'high';
  small.drawImage(full, 0, 0, 320, 240);
  return c;
}

/** ステージの一覧を作る。選べるのはクリア済み、次、通り過ぎたステージだけ。おまけは選べるようになるまで出さない */
export function showStages(game: Game, box: HTMLElement): void {
  const { nexts, cleared, skipped, isFirst, extraOpen } = game.progress;
  let focus: HTMLElement | null = null;
  box.replaceChildren(...Array.from({ length: extraOpen ? EXTRA_MAP : FINAL_MAP }, (_, i) => {
    const map = i + 1, next = nexts.includes(map), done = cleared.includes(map), open = skipped.includes(map);
    const b = document.createElement('button'), name = document.createElement('span'), state = document.createElement('small');
    b.type = 'button';
    b.disabled = !next && !done && !open;
    b.classList.toggle('next', next);
    name.textContent = stageName(map, isFirst && map === 1);
    state.textContent = next ? '次のステージ' : done ? 'クリア済み' : open ? '未クリア・出撃可' : '未クリア';
    // おまけの周回は別に数えるので、次に挑む周を出す
    if (map === EXTRA_MAP) state.textContent = `${done ? 'クリア済み' : '未クリア'}・${game.progress.enemyLevelAt(map) + 1}周目`;
    b.append(thumbnail(game, map), name, state);
    b.onclick = () => game.departTo(map);
    if (next) focus ??= b;
    return b;
  }));
  const f = focus as HTMLElement | null;
  f?.focus({ preventScroll: true });
  f?.scrollIntoView({ block: 'center' });
}
