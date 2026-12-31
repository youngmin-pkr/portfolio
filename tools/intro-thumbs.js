// 인트로 카드 그림을 js/cover.js의 장면에서 캡처한다. 장면(SCENES)을 고쳤을 때 저장소 맨 위 폴더에서 실행: node tools/intro-thumbs.js
// 필요한 것: playwright, ImageMagick(convert)
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'images/intro');
(async () => {
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' };
  const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0].replace(/\/$/, '/index.html'))); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || '' }); r.end(b); }); }).listen(0);
  const browser = await chromium.launch();
  await Promise.all([['', 1000, 1900], ['-wide', 1400, 700]].map(async ([end, width, height]) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`http://localhost:${server.address().port}/#about`);
    await page.addStyleTag({ content: 'body > :not(.cv-fly) { display: none !important; }' });
    for (const key of await page.evaluate(() => Cover.keys)) {
      await page.evaluate(async ([key, w, h]) => {
        document.querySelectorAll('.cv-fly').forEach(e => e.remove());
        const box = Object.assign(document.createElement('div'), { className: 'cv-fly' }), s = Cover.scene(key);
        box.append(s.el); document.body.append(box);
        await Promise.all([...box.querySelectorAll('img')].map(i => i.decode())); await document.fonts.ready;
        await document.fonts.load(getComputedStyle(s.name).font, s.name.textContent); Cover.place(s, 0, 0, w, h);
      }, [key, width, height]);
      await page.waitForTimeout(250);
      const png = path.join(out, key + end + '.png');
      await page.screenshot({ path: png }); execFileSync('convert', [png, '-quality', '84', png.replace('.png', '.webp')]); fs.unlinkSync(png);
    }
  }));
  await browser.close(); server.close();
})();
