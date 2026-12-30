import { restore, stageName } from '../core/save';
import type { Game, Result } from './game';
import { SLOTS, exportFile, readSlot, writeSlot } from './storage';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const box = $<HTMLDialogElement>('dialog');

type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}
const list = (...items: (HTMLElement | null)[]): HTMLElement => el('div', { className: 'list' }, ...items.filter((i): i is HTMLElement => !!i));
function button(label: string, run: () => void, className = '', note = ''): HTMLButtonElement {
  return el('button', { type: 'button', className, onclick: run }, label, ...(note ? [el('small', {}, note)] : []));
}
function table(rows: [string, string][]): HTMLElement {
  return el('dl', {}, ...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
}

/** 閉じられないダイアログ（結果など）では false */
let cancelable = true;
function open(title: string, canCancel: boolean, ...body: Child[]): void {
  cancelable = canCancel;
  box.classList.remove('over');
  $('dialog-title').textContent = title;
  $('dialog-body').replaceChildren(...body);
  if (!box.open) box.showModal();
  const area = $('dialog-body');
  (area.querySelector<HTMLElement>('input') ?? area.querySelector<HTMLElement>('.primary') ?? area.querySelector<HTMLElement>('button'))?.focus();
}
export const dialogOpen = (): boolean => box.open;
export function closeDialog(): void { if (box.open) box.close(); }
box.addEventListener('cancel', (e) => { if (!cancelable) e.preventDefault(); });
box.addEventListener('close', () => dispatchEvent(new Event('dialogclosed')));
const closeButton = (): HTMLButtonElement => button('閉じる', closeDialog, 'plain');
const showError = (e: unknown): void => {
  $('dialog-body').querySelector('.error')?.remove();
  $('dialog-body').prepend(el('p', { className: 'error', role: 'alert' }, e instanceof Error ? e.message : String(e)));
};

// ---- 記録の表示 ----
const time = (ms: number): string => [ms / 3600000, (ms / 60000) % 60, (ms / 1000) % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
/** 読める記録なら説明、空なら null、壊れていれば error */
function describe(n: number): { text: string; ok: boolean } | null {
  const data = readSlot(n);
  if (!data) return null;
  try {
    const { progress: p, savedAt } = restore(data);
    const next = p.isFirst ? stageName(1, true) : p.routes.filter((m, i, a) => a.indexOf(m) === i).map((m) => stageName(m)).join(' / ');
    const at = new Date(savedAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    return { ok: true, text: `次: ${next}　${at}　${time(p.playTime)}` };
  } catch { return { ok: false, text: 'データが壊れています' }; }
}
const slotName = (n: number): string => (n === 0 ? 'オートセーブ' : `記録 ${n}`);

function loadList(game: Game, back: () => void): void {
  const load = (data: unknown): void => {
    try {
      restore(data); // 先に確かめ、壊れていれば今の状態を残す
      closeDialog();
      game.fade(() => game.load(data));
    } catch (e) { showError(e); }
  };
  open('つづきから', true, list(
    ...SLOTS.map((n) => {
      const d = describe(n);
      const b = button(slotName(n), () => load(readSlot(n)), '', d?.text ?? '（なし）');
      b.disabled = !d?.ok;
      return b;
    }),
    button('ファイルから読み込む', () => {
      const f = $<HTMLInputElement>('file');
      f.value = '';
      f.onchange = async () => {
        const file = f.files?.[0];
        if (!file) return;
        if (file.size > 5_000_000) { showError('ファイルが大きすぎます'); return; }
        try { load(JSON.parse(await file.text())); } catch { showError('セーブデータを読めません（JSON ではありません）'); }
      };
      f.click();
    }),
    button('もどる', back, 'plain'),
  ));
}

function saveList(game: Game): void {
  const save = (n: number): void => {
    const data = game.save();
    if (!data) { closeDialog(); return; }
    const kept = writeSlot(n, data);
    closeDialog();
    game.notice(kept ? `${slotName(n)} に保存しました` : 'この環境では保存が残りません', kept ? 'BLUE' : 'RED', kept ? 1500 : 3000);
  };
  open('セーブ', true, list(
    ...SLOTS.filter((n) => n > 0).map((n) => {
      const d = describe(n);
      const b = button(slotName(n), () => {
        if (d && b.dataset.armed !== '1') { b.dataset.armed = '1'; b.lastElementChild!.textContent = 'もう一度押すと上書きします'; return; }
        save(n);
      }, '', d?.text ?? '（なし）');
      return b;
    }),
    button('ファイルに書き出す', () => { const d = game.save(); closeDialog(); if (d) exportFile(d); }, '', 'ほかの端末に移すとき、控えを残すとき'),
    button('もどる', () => menuDialog(game), 'plain'),
  ));
}

// ---- 各ダイアログ ----
export function titleDialog(game: Game): void {
  const has = SLOTS.some((n) => describe(n));
  open('RyuTaiji 2', true, list(
    button('つづきから', () => loadList(game, () => titleDialog(game)), has ? 'primary' : '', has ? '' : '記録がないときは、ファイルから読み込めます'),
    button('はじめから', () => newGameDialog(game), has ? '' : 'primary'),
  ));
  if (!has) $('dialog-body').querySelector('.list')!.prepend($('dialog-body').querySelector('.primary')!);
}

function newGameDialog(game: Game): void {
  const input = (value: string): HTMLInputElement => el('input', { type: 'text', value, maxLength: 8, autocomplete: 'off' });
  const hero = input('僕'), sister = input('妹');
  // <form> は使わない。チャットのプレビューなど、送信を禁じた枠の中では反応しなくなるため
  const start = (): void => {
    closeDialog();
    game.fade(() => game.newGame(hero.value.trim() || '僕', sister.value.trim() || '妹'));
  };
  for (const i of [hero, sister]) i.addEventListener('keydown', (e) => {
    // 漢字変換を確定する Enter では始めない
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); start(); }
  });
  open('はじめから', true,
    el('label', {}, '主人公の名前', hero), el('label', {}, '妹の名前', sister),
    ...(describe(0) ? [el('p', {}, '最初の出撃で、今のオートセーブは上書きされます。')] : []),
    list(button('はじめる', start, 'primary'), button('もどる', () => titleDialog(game), 'plain')));
}

export function departDialog(game: Game): void {
  const names = game.routeNames();
  const go = (i: number) => (): void => { closeDialog(); game.depart(i); };
  if (names.length === 1) { go(0)(); return; }
  open('どちらへ進みますか', true, list(button(names[0], go(0), '', '左の道'), button(names[1], go(1), '', '右の道'), closeButton()));
}

export function menuDialog(game: Game): void {
  const camp = game.scene === 'camp';
  open('メニュー', true, list(
    camp ? button('セーブ', () => saveList(game)) : null,
    button('つづきから', () => loadList(game, () => menuDialog(game)), '', '今の状態は失われます'),
    camp ? null : button('出撃前に戻る', () => { closeDialog(); game.retry(); }, '', 'この戦闘をやめて、キャンプからやり直します'),
    camp ? button('成績', () => scoreDialog(game)) : null,
    closeButton(),
  ));
}

function scoreDialog(game: Game): void {
  if (!game.save()) { closeDialog(); return; }
  const p = game.progress;
  open('成績', true, table([
    ['ステージ数', String(p.stage)], ['アイテム数', String(p.item)], ['倒した敵数', String(p.kill)], ['プレイ時間', time(p.playTime)],
    ['総ターン数', String(p.turn)], ['逃げた回数', String(p.escape)], ['死んだ回数', String(p.dead)],
    ['速さスコア', String(p.speedScore)], ['強さスコア', String(game.powerScore)],
  ]), list(button('もどる', () => menuDialog(game), 'plain')));
}

export function resultDialog(game: Game, r: Result): void {
  open(r.clear ? (r.last ? 'ALL CLEAR!!' : 'STAGE CLEAR') : 'GAME OVER', false,
    table([['ターン数', String(r.turn)], ['倒した数', String(r.kill)], ['手に入れたもの', r.items.map((b) => b.name).join('、') || 'なし']]),
    ...(r.lost > 0 ? [el('p', {}, `倉庫がいっぱいで、${r.lost}個は持ち帰れませんでした。`)] : []),
    ...(r.clear ? [] : [el('p', {}, 'この戦闘で得た経験値とアイテムは失われます。')]),
    list(button('キャンプへ', () => {
      if (r.clear) game.campStart(); else game.retry();
      closeDialog();
    }, 'primary')));
  box.classList.toggle('over', !r.clear);
}

