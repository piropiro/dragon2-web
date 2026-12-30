// 画像・データ・CSS をすべて埋め込んだ1ファイルを作る。docs は GitHub Pages の公開用で、dist と同じ内容
import { context, build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const options = {
  entryPoints: ['src/main.ts'], bundle: true, write: false, format: 'esm', target: 'es2022', charset: 'utf8',
  loader: { '.gif': 'dataurl', '.txt': 'text' },
};
async function page(js) {
  const [html, css] = await Promise.all([readFile('index.html', 'utf8'), readFile('src/style.css', 'utf8')]);
  return html.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js.replaceAll('</script', '<\\/script'));
}

if (process.argv.includes('--serve')) {
  const ctx = await context(options);
  const port = Number(process.env.PORT ?? 5173);
  createServer(async (_req, res) => {
    try {
      const { outputFiles } = await ctx.rebuild();
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(await page(outputFiles[0].text));
    } catch (e) { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(String(e)); }
  }).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}  （保存したら再読み込み）`));
} else {
  const { outputFiles } = await build({ ...options, minify: true });
  const html = await page(outputFiles[0].text);
  for (const dir of ['dist', 'docs']) {
    await mkdir(dir, { recursive: true });
    await writeFile(`${dir}/index.html`, html);
  }
  console.log(`dist/index.html, docs/index.html  ${(html.length / 1024).toFixed(0)} KB`);
}
