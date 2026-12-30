import back from '../../assets/image/back.gif';
import waku from '../../assets/image/waku.gif';
import chara from '../../assets/image/chara.gif';
import anime from '../../assets/image/anime.gif';
import status from '../../assets/image/status.gif';
import text from '../../assets/image/text.gif';
import num from '../../assets/image/num.gif';
import card from '../../assets/image/card.gif';
import title from '../../assets/image/title.gif';

const urls = { back, waku, chara, anime, status, text, num, card, title };
export const IMG = {} as Record<keyof typeof urls, HTMLImageElement>;

export async function loadImages(): Promise<void> {
  await Promise.all((Object.keys(urls) as (keyof typeof urls)[]).map(async (k) => {
    const im = new Image();
    im.src = urls[k];
    await im.decode();
    IMG[k] = im;
  }));
}

/** 32×32 が横に15個並ぶ画像から n 番目を描く。inset は枠線を除く幅 */
export function sprite(g: CanvasRenderingContext2D, im: CanvasImageSource, n: number, x: number, y: number, inset = 0): void {
  const s = 32 - inset * 2;
  g.drawImage(im, (n % 15) * 32 + inset, Math.floor(n / 15) * 32 + inset, s, s, x + inset, y + inset, s, s);
}
