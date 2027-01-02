# dragon2-web

Java 版 SRPG「RyuTaiji 2」を TypeScript で書き直したブラウザゲーム。遊び方と、原作から変えた点の一覧は README.md にある。

## 進め方

- 日本語で答える
- 「比較して」「強すぎる」のような相談には、まず数字で比べて案を出す。ファイルは、どう変えるか決まってから直す
- コミットとプッシュは、「mainへプッシュ」のように頼まれたときだけ行う
- ソースは簡潔に保つ。セーブデータの互換は考えず、移し替えのコードを書かない。変更後も前の値のまま残るもの（仲間にしたキャラ、手に入れたアイテム、途中のステージ）は、言葉で伝える

## 確認

Node.js を使う。部品がなければ `npm ci` で入れる。

```
npm run verify                # 全テスト、型の確認、dist と docs の作成、preview-allclear.html の作り直し（数秒）
node test/run.mjs 調べたい.ts   # TypeScript を1つだけ動かす
npm run dev                   # http://localhost:5173 で試す
```

- 変更のたびに `npm run verify` を通す。カード10件、キャンプ30件、戦闘108件が原作と一致すればよい
- テストは同じ `ctx` を使い回す。非同期のテストは `test/battle.ts` の末尾に足すと、ほかと混ざらない
- `npm` が見つからないときは、`export PATH=/usr/local/bin:$PATH` を先に実行する
- `preview-allclear.html` は全ステージを選べる状態で手元で試すためのファイル。コミットしない

## データ

- `assets/data/stages/E01.json`〜`E26.json` がステージ A〜Z、`E27.json` が Extra Stage
- 能力は `str` と `strMax`（10倍の値）のように組で持つ。両方を直す
- 同じ名前のキャラやアイテムが複数のステージにいる。直すときは全部を探す
- 技は `assets/data/AttackData.json` の並び順が番号になる。途中に足さず、末尾に足す
- JSON は整形し直さず、必要な行だけを直す

## 原作から変えたとき

1. `test/common.ts` で、比較のために元の値へ戻す
2. README.md の「原作から変えた点」に1行足す
3. 新しい動きには、確かめるテストを足す

## バランスの方針

- 移動不可はかなり重い制約。軽く付けない
- 必中は強すぎるので広げない
- 再行動の技は、プリティキッスがあるので増やさない
- 自然治癒は見た目より強い
- 移動の1の差は大きい
- 固有技は、キャラごとに違うものにする

## 公開（頼まれたときだけ）

作業は `feature/ground` で行う。始める前に `git switch feature/ground && git merge --ff-only main`。

1. `npm run verify` を通し、`git add README.md CLAUDE.md package.json package-lock.json assets dist docs src test tools` でコミットする。メッセージは日本語
2. `git switch main && git merge --ff-only feature/ground && git push origin main`
3. https://piropiro.github.io/dragon2-web/ が `docs/index.html` と同じになるまで待って確かめる（30秒ほど）
