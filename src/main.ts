import { loadImages } from './ui/assets';
import { Game } from './ui/game';
import { BasicMode, CampMode, SetupMode, SkillMode } from './ui/modes';
import { closeDialog, departDialog, dialogOpen, menuDialog, resultDialog, titleDialog } from './ui/dialogs';
import { writeSlot } from './ui/storage';
import { ctx } from './core/context';
import { showStages } from './ui/stageselect';
import { View } from './ui/view';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const map = $<HTMLCanvasElement>('map'), info = $<HTMLCanvasElement>('info');
const root = document.documentElement;

let ready = false; // 画像の読み込みが済むまで描かない
let queued = false;
const redraw = (): void => {
  if (queued || !ready) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
};
const game: Game = new Game(redraw, {
  title: () => titleDialog(game),
  depart: () => departDialog(game),
  autosave: (data) => { writeSlot(0, data); },
});
const view = new View(game, map, info);

// ---- レイアウト ----
function layout(): void {
  // innerWidth は中身がはみ出すと広がるので、回転した後に古い幅へ引きずられる
  const { clientWidth: W, clientHeight: H } = $('app');
  view.compact = W < 700 || H < 520;
  const wide = view.compact && W > H;

  root.classList.toggle('compact', view.compact);
  root.classList.toggle('wide', wide);
  root.classList.toggle('title', game.scene === 'title');
  const stages = game.scene === 'stages';
  root.classList.toggle('stages', stages);
  $('stages').hidden = !stages;
  map.hidden = stages;
  if (stages) { $('menu').style.width = ''; redraw(); return; } // 並べ方は CSS に任せる
  const menu = game.scene === 'title' ? 0 : $('menu').offsetHeight;
  const actions = 48, pad = 16, gap = 8;
  let availW = W, availH = H - menu;
  let infoW = 0;
  if (view.compact && game.scene !== 'title') {
    if (wide) {
      infoW = Math.min(View.INFO_W, W * 0.44, ((H - actions - pad - gap) * View.INFO_W) / view.infoH);
      availW = W - infoW - pad;
    } else {
      // 情報欄が読める大きさを残し、あとをマップに使う
      infoW = Math.min(W - pad, 420);
      availH = H - menu - (infoW * view.infoH) / View.INFO_W - actions - pad - gap;
    }
  }
  const size = view.layout(availW, availH);
  map.style.width = `${size.w}px`;
  map.style.height = `${size.h}px`;
  if (view.compact) {
    info.style.width = `${infoW}px`;
    info.style.height = `${(infoW * view.infoH) / View.INFO_W}px`;
    $('side').style.width = `${infoW + pad}px`;
  }
  $('menu').style.width = wide || !view.compact ? map.style.width : '100vw';
  redraw();
}

// ---- メニュー ----
/** 2回押しで確定するボタン */
let armed = '';
let armTimer = 0;
const arm = (id: string, run: () => void) => (): void => {
  clearTimeout(armTimer);
  if (armed === id) { armed = ''; run(); return; }
  armed = id;
  armTimer = window.setTimeout(() => { armed = ''; redraw(); }, 2500);
};
interface Item { id: string; label: () => string; scene: 'camp' | 'skills' | 'stages' | 'battle' | 'both'; enabled?: () => boolean; pressed?: () => boolean; run: () => void; push?: boolean; big?: boolean }
const campMode = (): CampMode | null => (game.mode instanceof CampMode ? game.mode : null);
const inCamp = (): boolean => !game.busy && !!campMode();
const items: Item[] = [
  { id: 'depart', scene: 'camp', label: () => '出撃', big: true, enabled: inCamp, run: () => departDialog(game) },
  { id: 'sort', scene: 'camp', label: () => '整理', big: true, enabled: inCamp, run: () => campMode()?.sort() },
  { id: 'notes', scene: 'camp', label: () => '技リスト', big: true, enabled: inCamp, run: () => campMode()?.notes() },
  { id: 'stages', scene: 'camp', label: () => 'ステージ', enabled: inCamp, run: () => game.stageSelect() },
  { id: 'dust', scene: 'camp', label: () => (armed === 'dust' ? 'もう一度押す' : 'ごみ箱を空に'), enabled: () => inCamp() && game.camp!.dustCount() > 0, run: arm('dust', () => campMode()?.dust()) },
  { id: 'camp', scene: 'skills', label: () => 'キャンプ', big: true, run: () => { if (game.mode instanceof SkillMode) game.mode.back(); } },
  { id: 'back', scene: 'stages', label: () => 'キャンプ', run: () => game.mode.right() },
  { id: 'start', scene: 'battle', label: () => (game.mode instanceof SetupMode ? '戦闘開始' : 'ターン終了'), big: true,
    enabled: () => !game.busy && (game.mode instanceof SetupMode || game.mode instanceof BasicMode),
    run: () => { if (game.mode instanceof SetupMode) game.mode.begin(); else game.playerTurnEnd(); } },
  { id: 'escape', scene: 'battle', label: () => (armed === 'escape' ? 'もう一度押す' : '退却'), enabled: () => !game.busy && game.mode instanceof BasicMode && game.canEscape, run: arm('escape', () => game.escape()) },
  { id: 'fast', scene: 'battle', label: () => '早送り', pressed: () => game.fast, run: () => { game.fast = !game.fast; } },
  { id: 'help', scene: 'both', label: () => 'ヘルプ', pressed: () => game.helpOn, run: () => { game.helpOn = !game.helpOn; } },
  { id: 'menu', scene: 'both', label: () => 'メニュー', push: true, enabled: () => !game.busy, run: () => menuDialog(game) },
];
const buttons = items.map((it) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = `menu-${it.id}`;
  if (it.push) b.className = 'push';
  b.onclick = () => { it.run(); map.focus({ preventScroll: true }); redraw(); };
  $('menu').append(b);
  return b;
});

let actionKey = '';
function renderButtons(): void {
  items.forEach((it, i) => {
    const b = buttons[i];
    const label = it.label();
    if (b.textContent !== label) b.textContent = label;
    b.disabled = !(it.enabled?.() ?? true);
    if (it.pressed) b.setAttribute('aria-pressed', String(it.pressed()));
    b.hidden = (!!it.big && view.compact) || (it.scene !== 'both' && it.scene !== game.scene) || (it.id === 'menu' && game.scene === 'skills')
      || (it.scene === 'both' && game.scene === 'stages');
  });
  if (!view.compact) return;
  const list = game.busy ? [] : game.mode.actions();
  const key = list.map((a) => a.label + (a.primary ? '*' : '')).join('|') || (game.busy ? 'wait' : '');
  if (key === actionKey) return;
  actionKey = key;
  const box = $('actions');
  box.replaceChildren(...(list.length ? list : [{ label: game.busy ? '進行中…' : ' ', run: () => {} }]).map((a, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = a.label;
    b.disabled = list.length === 0;
    if ('primary' in a && a.primary) b.className = 'primary';
    // 押した時点の状態の処理を使う
    b.onclick = () => { game.touch = true; if (!game.busy) game.mode.actions()[i]?.run(); redraw(); };
    return b;
  }));
}

let sceneKey = '';
function render(): void {
  const key = `${game.scene}:${Object.values(game.area).join()}`;
  if (key !== sceneKey) {
    sceneKey = key;
    renderButtons(); // メニューの高さを決めてから配置する
    layout();
    if (game.scene === 'stages') showStages(game, $('stages'));
  }
  if (game.scene !== 'stages') view.draw();
  renderButtons();
  if (game.result && !dialogOpen()) resultDialog(game, game.result);
}

// ---- 入力 ----
type Cell = { x: number; y: number };
const cellAt = (e: PointerEvent): Cell | null => {
  const r = map.getBoundingClientRect();
  return view.cellAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
};
const same = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;

/** 触れている指。少し動いたら地図をずらす操作とみなし、タップにはしない */
let finger: { id: number; x: number; y: number; moved: boolean } | null = null;
map.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') {
    if (!finger || finger.id !== e.pointerId) return;
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    if (!finger.moved && Math.hypot(dx, dy) < 10) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: true };
    view.scroll(dx, dy);
    redraw();
    return;
  }
  game.touch = false;
  const p = cellAt(e);
  if (p && !same(p, game.cursor)) { game.mode.hover(p); redraw(); }
});
map.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  map.focus({ preventScroll: true });
  if (e.pointerType === 'touch') {
    if (!finger) finger = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    return;
  }
  game.touch = false;
  const p = cellAt(e);
  if (!p) return;
  if (!same(p, game.cursor)) game.mode.hover(p);
  if (e.button === 0) game.mode.left();
  if (e.button === 2) game.mode.right();
  redraw();
});
map.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch' || !finger || finger.id !== e.pointerId) return;
  const tap = !finger.moved;
  finger = null;
  const p = tap ? cellAt(e) : null;
  if (!p) return;
  // 1回目のタップで選び、同じ場所の2回目で決定する
  game.touch = true;
  const again = same(p, game.cursor), quick = game.mode.isQuick(p);
  if (!again) game.mode.hover(p);
  if (again || quick || game.mode.isQuick(p)) game.mode.left();
  redraw();
});
map.addEventListener('pointercancel', () => { finger = null; });
// タップで開いたダイアログのボタンが、同じタップの click で押されるのを防ぐ
map.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
addEventListener('pointerup', () => { game.held = false; });
addEventListener('pointercancel', () => { game.held = false; });
map.addEventListener('contextmenu', (e) => e.preventDefault());

const arrows: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || dialogOpen()) return;
  if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return;
  const d = arrows[e.key], k = e.key.toLowerCase();
  // 一覧のスクロールやボタンの移動はブラウザに任せる
  if (game.scene === 'stages' && k !== 'x' && k !== 'escape') return;
  if (d) {
    const p = { x: Math.max(0, Math.min(19, game.cursor.x + d[0])), y: Math.max(0, Math.min(14, game.cursor.y + d[1])) };
    if (!same(p, game.cursor)) game.mode.hover(p);
  } else if (e.repeat) { /* 押しっぱなしでは決定・取消を繰り返さない */
  } else if (k === 'z' || k === 'enter') game.mode.left();
  else if (k === 'x' || k === 'escape') game.mode.right();
  else if (k === 'c' || k === ' ') game.nextPoint();
  else return;
  e.preventDefault();
  game.touch = false;
  redraw();
});
addEventListener('keyup', () => { game.held = false; });
addEventListener('blur', () => { game.held = false; });
addEventListener('resize', layout);

loadImages().then(() => { ready = true; layout(); map.focus({ preventScroll: true }); });
addEventListener('dialogclosed', () => { closeDialog(); map.focus({ preventScroll: true }); redraw(); });
// 動作確認用
Object.assign(window, { dragon2: { game: Object.assign(game, { dbg: ctx }), view } });
