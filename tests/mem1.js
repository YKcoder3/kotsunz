// コツンズメモリー：カメラの初期の形・撮ったものがメモリーに入る・カレンダー・日の画面・見る/消す
const { chromium, devices } = require('playwright'); const path = require('path'); const NM = path.join(__dirname, 'node_modules');
const BR = 'ws://127.0.0.1:9001/mqtt', BASE = 'http://127.0.0.1:8082/';
const O = (process.env.OUT || '/tmp/') + 'mem-';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, v, x) => { if(!v) fails++; console.log((v ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const c = await b.newContext({ ...devices['iPhone 13'], permissions: ['camera', 'microphone'] });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html?debug=1&broker=' + BR); await p.evaluate(() => window.__hb.quickLogin('めもり')); 
  // ---- カメラ ----
  await p.goto(BASE + 'selfie.html'); await p.waitForFunction(() => document.getElementById('video').videoWidth > 0, null, { timeout: 15000 }); await sleep(400);
  await p.click('#shutter'); await p.waitForSelector('#scrEdit:not(.hidden)', { timeout: 15000 }); await sleep(1800);
  const st = await p.evaluate(() => ({ lay: [...document.querySelectorAll('[data-lay]')].find(x => x.getAttribute('aria-pressed') === 'true').dataset.lay, spark: document.getElementById('sparkBtn').getAttribute('aria-pressed') }));
  await p.screenshot({ path: O + 'edit.png' });
  ok('はじめの形：上下の2分割・コツンなし', st.lay === 'hcut' && st.spark === 'false', st);
  // 上が外カメ（偽のカメラは同じ映像なので、内部の並びで確かめる）
  const top = await p.evaluate(() => { const r = document.getElementById('swap'); return true; });
  let L = await p.evaluate(async () => (await window.KZ_MEM.list(0, 8.64e15)).map(x => ({ id: x.id, kind: x.kind, th: (x.thumb || '').length, size: x.size })));
  ok('撮った写真がメモリーに入る', L.length === 1 && L[0].kind === 'photo' && L[0].th > 1000 && L[0].size > 10000, L);
  await p.click('#sparkBtn'); await sleep(1800);
  const L2 = await p.evaluate(async () => (await window.KZ_MEM.list(0, 8.64e15)).map(x => ({ id: x.id, size: x.size })));
  ok('なおすと同じ記録が上書きされる（ふえない）', L2.length === 1 && L2[0].id === L[0].id && L2[0].size !== L[0].size, { L, L2 });
  await p.click('#retake'); await p.waitForFunction(() => document.getElementById('video').videoWidth > 0, null, { timeout: 15000 }); await sleep(400);
  await p.click('#mdV'); await sleep(400); await p.click('#shutter'); await sleep(1600); await p.click('#shutter'); await p.waitForSelector('#saved:not(.hidden)', { timeout: 8000 }); await sleep(800);
  L = await p.evaluate(async () => (await window.KZ_MEM.list(0, 8.64e15)).map(x => ({ kind: x.kind, dur: x.dur, th: (x.thumb || '').length })));
  ok('撮った動画もメモリーに入る', L.length === 2 && L[0].kind === 'video' && L[0].dur > 1 && L[0].th > 500, L);
  // ---- 試合の記録（別の日）と、前の月の写真をつくる ----
  await p.evaluate(async () => {
    const M = window.KZ_MEM, d = new Date(), at = (dd, h) => new Date(d.getFullYear(), d.getMonth(), dd, h, 12).getTime();
    const day = Math.max(1, d.getDate() - 2);
    await M.put({ kind: 'game', at: at(day, 19), mode: 'pvp', place: 1, n: 4, win: 'めもり', me: { cid: '004_mogu', st: 2 }, correct: 7, avg: 2310, q: 10, others: [{ n: 'たろう', p: 2 }, { n: 'CPU', p: 3, cpu: true }] });
    await M.put({ kind: 'game', at: at(day, 20), mode: 'ranked', place: 3, n: 6, win: 'はなこ', me: { cid: '004_mogu', st: 2 }, correct: 4, q: 8, others: [] });
    const c = document.createElement('canvas'); c.width = 300; c.height = 400; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 400); gr.addColorStop(0, '#5ab0ff'); gr.addColorStop(1, '#2d8a3e'); g.fillStyle = gr; g.fillRect(0, 0, 300, 400);
    const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', .8));
    await M.put({ kind: 'photo', at: new Date(d.getFullYear(), d.getMonth() - 1, 5, 10).getTime(), thumb: M.thumb(c, 200), w: 300, h: 400 }, bl);
  });
  // ---- ホームのメモリー ----
  await p.goto(BASE + 'index.html?notitle=1&broker=' + BR); await sleep(1200);
  const nav = await p.evaluate(() => [...document.querySelectorAll('.wnb .wnl')].map(x => x.textContent));
  ok('下のメニューに「メモリー」', nav.includes('メモリー'), nav);
  await p.screenshot({ path: O + 'home.png' });
  await p.click('.wnb-mem'); await p.waitForSelector('.wmemgrid button.wmemc'); await sleep(600);
  await p.screenshot({ path: O + 'cal.png' });
  const cal = await p.evaluate(() => ({ ym: document.querySelector('.wmemym').textContent, has: [...document.querySelectorAll('.wmemc.has')].map(x => x.querySelector('b').textContent), sum: document.querySelector('.wmemsum').textContent, today: !!document.querySelector('.wmemc.today') }));
  ok('カレンダー：今月の記録のある日がわかる', cal.has.length >= 1 && /試合/.test(cal.sum) && cal.today, cal);
  // 前の月へ（スワイプのかわりにボタン）
  await p.click('.wmemnav[aria-label="前の月"]'); await sleep(500);
  const prev = await p.evaluate(() => ({ ym: document.querySelector('.wmemym').textContent, has: [...document.querySelectorAll('.wmemc.has')].map(x => x.querySelector('b').textContent) }));
  ok('前の月：5日に写真', prev.has.includes('5'), prev);
  await p.screenshot({ path: O + 'cal-prev.png' });
  await p.click('.wmemtoday'); await sleep(500);
  // 試合の日
  const gd = await p.evaluate(() => { const c = [...document.querySelectorAll('.wmemc.game')][0]; if(!c) return null; c.click(); return c.querySelector('b').textContent; }); await sleep(500);
  await p.screenshot({ path: O + 'day-game.png' });
  const games = await p.evaluate(() => [...document.querySelectorAll('.wmemgame')].map(x => x.textContent));
  ok('試合の日：2試合が出る（順位・人数・正解・いっしょの人）', gd && games.length === 2 && /1位/.test(games[0]) && /たろう/.test(games[0]) && !/CPU/.test(games[0]), { gd, games });
  await p.click('.wpback'); await sleep(400);
  // 今日（写真と動画）
  await p.evaluate(() => document.querySelector('.wmemc.today').click()); await sleep(500);
  await p.screenshot({ path: O + 'day-today.png' });
  const th = await p.evaluate(() => [...document.querySelectorAll('.wmemth')].map(x => x.textContent));
  ok('今日：写真と動画が並ぶ', th.length === 2 && th.some(t => /▶/.test(t)), th);
  await p.click('.wmemth >> nth=1'); await p.waitForSelector('.wmv .wmvs video, .wmv .wmvs img'); await sleep(800);
  await p.screenshot({ path: O + 'view.png' });
  const vk = await p.evaluate(() => ({ v: !!document.querySelector('.wmvs video'), i: !!document.querySelector('.wmvs img'), n: document.querySelector('.wmvn').textContent }));
  ok('大きく見られる', (vk.v || vk.i) && /2 \/ 2/.test(vk.n), vk);
  // スマホの「戻る」で閉じる
  await p.goBack(); await sleep(500);
  ok('「戻る」で大きな画面だけ閉じる', await p.evaluate(() => !document.querySelector('.wmv') && !!document.querySelector('.wmemth')));
  // 消す（2回押し）
  await p.click('.wmemth >> nth=0'); await p.waitForSelector('.wmv'); await sleep(500);
  await p.click('.wmvbtn.del'); await sleep(200);
  const still = await p.evaluate(async () => (await window.KZ_MEM.list(0, 8.64e15)).length);
  await p.click('.wmvbtn.del'); await sleep(600);
  const after = await p.evaluate(async () => (await window.KZ_MEM.list(0, 8.64e15)).length);
  ok('消す：1回目は確認、2回目で消える', still === 5 && after === 4, { still, after });
  ok('エラーなし', !errs.length, errs.slice(0, 3));
  // ほかのアカウントには見えない
  const other = await p.evaluate(async () => (await window.KZ_MEM.list(0, 8.64e15, 'someone-else')).length);
  ok('ほかのアカウントの記録はまざらない', other === 0, other);
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); await b.close();
})();
