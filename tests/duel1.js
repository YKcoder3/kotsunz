// すぐ対戦：フレンドリスト・コンタクト・トークから、その友達と対戦の部屋をつくってさそう
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const O = (process.env.OUT || '/home/claude/report/') + 'duel-';
const DEV = process.env.DEV || 'iPhone 13';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, v, x) => { if(!v) fails++; console.log((v ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const mk = async name => { const c = await b.newContext({ ...devices[DEV] });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.dismiss());
    await p.goto(BASE); await p.evaluate(n => { window.__hb.quickLogin(n); }, name); await p.goto(BASE); await p.waitForFunction(() => window.KZ_SOC && window.KZ_SOC.id(), null, { timeout: 15000 }); await sleep(800);
    p.id = await p.evaluate(() => window.KZ_SOC.id()); p.nm = name; return p; };
  const close = p => p.evaluate(() => { const x = document.querySelector('.wpanel.wsoc .wx'); if(x) x.click(); });
  const friends = async (X, Y) => { await Y.evaluate(() => window.KZ_SOC.friends()); await sleep(200); await Y.fill('.waddf input', X.id); await Y.click('.waddf .btn'); await sleep(1200);
    await X.evaluate(() => window.KZ_SOC.friends()); await sleep(500); await X.click('.wfrow .btn.primary'); await sleep(2000); await close(X); await close(Y); };
  const ban = p => p.evaluate(() => { const b = document.querySelector('.wbanner'); return b ? { t: b.querySelector('span').textContent, k: b.dataset.kind } : null; });
  const waitBan = async (p, re, ms) => { const t0 = Date.now(); while(Date.now() - t0 < ms){ const x = await ban(p); if(x && re.test(x.t)) return x; await sleep(300); } return await ban(p); };
  const scr = p => p.evaluate(() => document.body.dataset.scr);
  const cnt = p => p.evaluate(() => document.getElementById('l-count').textContent);
  const waitCnt = async (p, s, ms) => { const t0 = Date.now(); while(Date.now() - t0 < ms){ if((await cnt(p)).startsWith(s)) return true; await sleep(300); } return false; };
  const games = (p, fid) => p.evaluate(f => { const s = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('kz-soc:')) || 'null') || 'null'); return s && s.msgs && s.msgs[f] ? s.msgs[f].filter(m => m.k === 'game').length : -1; }, fid);
  const A = await mk('あき'), B = await mk('べん'), C = await mk('ちか');
  await friends(A, B); await friends(A, C);
  await sleep(9000);
  // ---- フレンドリスト：どの友達の行にも「すぐ対戦」 ----
  await A.evaluate(() => window.KZ_SOC.friends()); await sleep(400);
  const rows = await A.evaluate(() => [...document.querySelectorAll('.wpanel.wsoc .wfrow')].filter(r => r.querySelector('.wfi')).map(r => ({ n: r.querySelector('b').textContent, d: !!r.querySelector('.wduel'), lab: (r.querySelector('.wduel') || {}).ariaLabel, w: Math.round(r.getBoundingClientRect().width), sw: r.scrollWidth })));
  ok('フレンドの行すべてに「すぐ対戦」ボタン', rows.length === 2 && rows.every(r => r.d && /とすぐ対戦/.test(r.lab)), rows);
  ok('行がはみ出さない', rows.every(r => r.sw <= r.w + 1), rows);
  await A.screenshot({ path: O + '1-friends.png' });
  await A.evaluate(() => [...document.querySelectorAll('.wpanel.wsoc .wfrow')].find(r => /べん/.test(r.textContent) && r.querySelector('.wduel')).querySelector('.wduel').click());
  await sleep(2500);
  ok('A：部屋ができてロビーへ（パネルは閉じる）', await scr(A) === 'lobby' && !(await A.$('.wpanel.wsoc')), await scr(A));
  const code = await A.evaluate(() => document.getElementById('l-code').textContent.trim());
  const b1 = await waitBan(B, /対戦/, 8000);
  ok('B に「あきさんが対戦にさそっています！」', b1 && b1.t === '🎮 あきさんが対戦にさそっています！' && b1.k === 'duel', b1);
  await B.screenshot({ path: O + '2-banner.png' });
  await B.click('.wbanner .btn.primary');
  ok('B が入ってロビーに2人', await waitCnt(A, '2', 10000) && await waitCnt(B, '2', 5000) && await scr(B) === 'lobby', [await cnt(A), await cnt(B)]);
  // ---- ロビーで待ちながら、コンタクトから C もさそう（同じ部屋） ----
  await A.evaluate(() => window.KZ_SOC.contact()); await sleep(400);
  const crow = await A.evaluate(() => [...document.querySelectorAll('.wpanel.wsoc .wdmw')].map(w => ({ n: w.querySelector('b').textContent, d: !!w.querySelector('.wduel'), w: Math.round(w.getBoundingClientRect().width), sw: w.scrollWidth })));
  ok('コンタクトの行にも「すぐ対戦」', crow.length === 2 && crow.every(r => r.d && r.sw <= r.w + 1), crow);
  await A.screenshot({ path: O + '3-contact.png' });
  await A.evaluate(() => [...document.querySelectorAll('.wpanel.wsoc .wdmw')].find(w => /ちか/.test(w.textContent)).querySelector('.wduel').click());
  await sleep(1500);
  ok('ロビーで待っている部屋にさそう（新しい部屋はつくらない）', await A.evaluate(() => document.getElementById('l-code').textContent.trim()) === code && await scr(A) === 'lobby');
  const c1 = await waitBan(C, /対戦/, 8000);
  ok('C にもさそい', c1 && c1.k === 'duel', c1);
  // C はバナーを閉じて、トークの「入る」から入る
  await C.click('.wbanner .btn.ghost');
  await C.evaluate(id => window.KZ_SOC.thread ? window.KZ_SOC.thread(id) : null, A.id);
  if(!(await C.$('.wchat'))){ await C.evaluate(() => window.KZ_SOC.contact()); await sleep(300); await C.click('.wdmw .wdm'); }
  await sleep(500);
  const bub = await C.evaluate(() => [...document.querySelectorAll('.wchat .wmsg.sys')].map(m => m.textContent));
  ok('C のトークに「対戦にさそわれました」と「入る」', bub.some(t => /対戦にさそわれました/.test(t) && /入る/.test(t)), bub);
  const hdr = await C.evaluate(() => !!document.querySelector('.wqshare .wduelbar'));
  ok('トークの上にも「すぐ対戦」', hdr);
  await C.screenshot({ path: O + '4-thread.png' });
  await C.evaluate(() => [...document.querySelectorAll('.wchat .wmsg.sys .btn')].pop().click());
  ok('C がトークから入ってロビーに3人', await waitCnt(A, '3', 10000) && await waitCnt(C, '3', 5000), [await cnt(A), await cnt(C)]);
  await A.screenshot({ path: O + '5-lobby.png' });
  // ---- 二重にならない（ライブ＋メールボックス） ----
  await sleep(4000);
  const gb = await games(B, A.id), ga = await games(A, B.id);
  ok('さそいの記録は1件ずつ（二重にならない）', gb === 1 && ga === 1, { gb, ga });
  // ---- 対戦中は、さそいに入れない ----
  const busy = await B.evaluate(() => window.KZ_API.busyGame());
  ok('ロビーにいる間は busyGame', busy === true);
  for(const p of [A, B, C]) ok(p.nm + '：エラーなし', !p.errs.length, p.errs);
  await b.close(); console.log(fails ? 'FAILS ' + fails : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
