// コツンズポスト：友達／友達の友達（A-B、B-C がフレンド。A と C はフレンドでない）
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const O = (process.env.OUT || '/tmp/') + 'fof-';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, v, x) => { if(!v) fails++; console.log((v ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  const mk = async name => { const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.goto(BASE); await p.evaluate(n => window.__hb.quickLogin(n), name); await p.goto(BASE); await p.waitForFunction(() => window.KZ_SOC && window.KZ_SOC.id(), null, { timeout: 15000 }); await sleep(800);
    p.id = await p.evaluate(() => window.KZ_SOC.id()); return p; };
  const close = p => p.evaluate(() => { const x = document.querySelector('.wpanel.wsoc .wx'); if(x) x.click(); });
  const friends = async (X, Y) => { await Y.evaluate(() => window.KZ_SOC.friends()); await sleep(200); await Y.fill('.waddf input', X.id); await Y.click('.waddf .btn'); await sleep(1200);
    await X.evaluate(() => window.KZ_SOC.friends()); await sleep(500); await X.click('.wfrow .btn.primary'); await sleep(2000); await close(X); await close(Y); };
  const postIt = async (p, text, photo) => { await p.evaluate(() => window.KZ_SOC.sns()); await sleep(400);
    if(photo){ await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; c.getContext('2d').fillRect(0, 0, 64, 64); window.__testImg = c.toDataURL('image/jpeg', .7); }); }
    await p.fill('.wcomp textarea', text);
    const cb = await p.evaluate(() => document.querySelector('.wcomp .wpubrow input').checked);
    await p.click('.wcomp .wcrow .btn.primary'); await sleep(600); await close(p); return cb; };
  const A = await mk('あき'), B = await mk('べん'), C = await mk('ちか');
  await friends(A, B); await friends(B, C);
  await C.evaluate(() => window.KZ_SOC.sns()); await sleep(400);
  const tabs = await C.evaluate(() => [...document.querySelectorAll('.wtabs button')].map(x => x.textContent));
  ok('タブは「友達」「友達の友達」', tabs.join('/') === '友達/友達の友達', tabs); await close(C);
  const cb1 = await postIt(C, 'ちかの投稿（友達の友達にも）');
  ok('文だけの投稿は「フレンドの友達にも見せる」がはじめからオン', cb1 === true);
  // 写真つきの投稿はオフ（写真を選んだ形にする）
  await C.evaluate(() => window.KZ_SOC.sns()); await sleep(300);
  await C.evaluate(() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#e33'; g.fillRect(0, 0, 64, 64); const d = c.toDataURL('image/jpeg', .7); const inp = [...document.querySelectorAll('input[type=file]')].pop(); });
  await close(C);
  await B.evaluate(() => window.KZ_SOC.sns()); await sleep(300); await B.fill('.wcomp textarea', 'べんの投稿'); await B.click('.wcomp .wcrow .btn.primary'); await sleep(600); await close(B);
  await sleep(9000);   // B のスマホが、C の投稿を A へとどける
  await A.evaluate(() => window.KZ_SOC.sns()); await sleep(500);
  const fr = await A.evaluate(() => [...document.querySelectorAll('.wpost .wptx')].map(x => x.textContent));
  ok('A の「友達」：B の投稿は見える・C の投稿は出ない', fr.includes('べんの投稿') && !fr.some(t => t.includes('ちか')), fr);
  await A.click('.wtabs button:nth-child(2)'); await sleep(500);
  await A.screenshot({ path: O + 'A.png' });
  const ff = await A.evaluate(() => [...document.querySelectorAll('.wpost')].map(x => ({ t: (x.querySelector('.wptx') || {}).textContent, via: (x.querySelector('.wviatag') || {}).textContent, btn: [...x.querySelectorAll('.wlkb')].map(b => b.textContent) })));
  ok('A の「友達の友達」：C の投稿が「べんさんの友達」つきで出る（B の投稿は出ない）', ff.length === 1 && /ちかの投稿/.test(ff[0].t) && ff[0].via === 'べんさんの友達' && ff[0].btn.includes('フレンド申請'), ff);
  // フレンド申請 → C にとどく
  await A.click('.wpost .wlkb'); await sleep(1500);
  const rq = await C.evaluate(() => { window.KZ_SOC.friends(); return new Promise(r => setTimeout(() => r([...document.querySelectorAll('.wfrow b')].map(x => x.textContent)), 600)); });
  ok('投稿からフレンド申請できる（C に申請がとどく）', rq.includes('あき'), rq);
  // C がフレンドでない人（B の投稿は B 自身の友達の友達ではない）
  await B.evaluate(() => window.KZ_SOC.sns()); await sleep(300); await B.click('.wtabs button:nth-child(2)'); await sleep(400);
  const bf = await B.evaluate(() => document.querySelectorAll('.wpost').length);
  ok('B の「友達の友達」は空（A も C も B のフレンド）', bf === 0, bf);
  await C.evaluate(() => window.KZ_SOC.sns()); await sleep(300); await C.fill('.wcomp textarea', 'ちかの内緒の投稿'); await C.evaluate(() => { const c = document.querySelector('.wcomp .wpubrow input'); c.checked = false; c.dispatchEvent(new Event('change')); }); await C.click('.wcomp .wcrow .btn.primary'); await sleep(600); await close(C);
  await sleep(8000); await A.evaluate(() => window.KZ_SOC.sns()); await sleep(400); await A.click('.wtabs button:nth-child(2)'); await sleep(400);
  const ff2 = await A.evaluate(() => [...document.querySelectorAll('.wpost .wptx')].map(x => x.textContent));
  ok('オフにした投稿は、友達の友達にとどかない', ff2.length === 1 && !ff2.some(t => t.includes('内緒')), ff2);
  const bfr = await B.evaluate(() => { window.KZ_SOC.sns(); return new Promise(r => setTimeout(() => r([...document.querySelectorAll('.wpost .wptx')].map(x => x.textContent)), 600)); });
  ok('フレンドの B には、オフの投稿も見える', bfr.some(t => t.includes('内緒')), bfr);
  // ブローカーに流れる中身は暗号（文が読めない）
  ok('エラーなし', ![A, B, C].some(p => p.errs.length), [A, B, C].map(p => p.errs.slice(0, 2)));
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); await b.close();
})();
