// コツンズコール：コツン依頼の通知・はじめた/集まっている通知・入るとコツン（キャラ誕生）・1日1回・友達の友達
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const O = (process.env.OUT || '/home/claude/report/') + 'call-';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, v, x) => { if(!v) fails++; console.log((v ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const mk = async name => { const c = await b.newContext({ ...devices['iPhone 13'], permissions: ['camera', 'microphone'] });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('dialog', d => d.dismiss());
    await p.goto(BASE); await p.evaluate(n => { window.__hb.quickLogin(n); }, name); await p.goto(BASE); await p.waitForFunction(() => window.KZ_SOC && window.KZ_SOC.id(), null, { timeout: 15000 }); await sleep(800);
    p.id = await p.evaluate(() => window.KZ_SOC.id()); p.nm = name; return p; };
  const close = p => p.evaluate(() => { const x = document.querySelector('.wpanel.wsoc .wx'); if(x) x.click(); });
  const friends = async (X, Y) => { await Y.evaluate(() => window.KZ_SOC.contact()); await sleep(200); await Y.fill('.waddf input', X.id); await Y.click('.waddf .btn'); await sleep(1200);
    await X.evaluate(() => window.KZ_SOC.contact()); await sleep(500); await X.click('.wfrow .btn.primary'); await sleep(2000); await close(X); await close(Y); };
  const ban = p => p.evaluate(() => { const b = document.querySelector('.wbanner'); return b ? { t: b.querySelector('span').textContent, k: b.dataset.kind } : null; });
  const waitBan = async (p, re, ms) => { const t0 = Date.now(); while(Date.now() - t0 < ms){ const x = await ban(p); if(x && re.test(x.t)) return x; await sleep(400); } return await ban(p); };
  const n = p => p.evaluate(() => window.KZ_API.insts().filter(i => i.src === 'bump').length);
  const births = []; 
  // 生まれる画面が出ていたら閉じる（何回出たか数える）
  const drain = async (p, ms) => { let got = []; const t0 = Date.now(); while(Date.now() - t0 < ms){ const s = await p.evaluate(() => { const o = document.getElementById('birth'); return o && !o.hidden ? document.getElementById('bi-from').textContent : null; }); if(s){ got.push(s); await sleep(300); await p.evaluate(() => document.getElementById('b-birth-x').click()); } await sleep(350); } return got; };
  const A = await mk('あき'), B = await mk('べん'), C = await mk('ちか'), D = await mk('だい');
  await friends(A, B); await friends(A, C); await friends(B, C); await friends(B, D);
  await sleep(9000);   // 開いた直後のお知らせ止めがおわるまで
  // ---- A がコツンルームをつくる → 友達に「はじめた」 ----
  await A.evaluate(() => window.KZ_SOC.call()); await sleep(400);
  const startTx = await A.evaluate(() => document.querySelector('.wcstart .wcallb b').textContent);
  ok('ボタンは「コツンルームをつくる」', startTx === 'コツンルームをつくる', startTx);
  await A.click('.wcstart .wcallb'); await sleep(300);
  const c1 = await waitBan(C, /はじめた/, 8000);
  ok('友達に「あきさんがコツンズコールをはじめた！」', c1 && c1.t.includes('あきさんがコツンズコールをはじめた！'), c1);
  await C.screenshot({ path: O + '1-start.png' });
  // ---- A が B にコツン依頼 ----
  await A.click('.wpacts .btn.primary'); await sleep(200);
  await A.evaluate(() => { const b = [...document.querySelectorAll('.wpick .wpickb')].find(x => x.textContent.includes('べん')); b.click(); }); await A.click('.wpick .btn.primary');
  const b1 = await waitBan(B, /コツン依頼/, 8000);
  ok('B に「あきさんがコツン依頼をしてきている！」', b1 && b1.t.includes('あきさんがコツン依頼をしてきている！') && b1.k === 'wave', b1);
  await B.screenshot({ path: O + '2-wave.png' });
  const nA0 = await n(A), nB0 = await n(B);
  await B.click('.wbanner .btn.primary');
  const [ga, gb] = await Promise.all([drain(A, 7000), drain(B, 7000)]);
  ok('入った瞬間にコツン：2人ともキャラが生まれる', ga.length === 1 && gb.length === 1 && /べんとコツン/.test(ga[0]) && /あきとコツン/.test(gb[0]) && await n(A) === nA0 + 1 && await n(B) === nB0 + 1, { ga, gb });
  const same = await Promise.all([A, B].map(p => p.evaluate(() => window.KZ_API.insts().filter(i => i.src === 'bump').map(i => i.cid).pop())));
  ok('2人に同じキャラ', same[0] && same[0] === same[1], same);
  await sleep(3000);
  const tiles = p => p.evaluate(() => [...document.querySelectorAll('.wtile')].map(t => (t.querySelector('.wtname') || {}).textContent + (t.querySelector('.wtwait') ? '…' : '')).join('|'));
  ok('そのまま通話がつづく（2人がつながる）', /べん(\||$)/.test(await tiles(A)) && !(await tiles(A)).includes('…'), await tiles(A));
  // ---- C に「あきさんとべんさんがコツンルームにいます！」 ----
  const c2 = await waitBan(C, /いっしょ|います/, 26000);
  ok('C に「あきさんとべんさんがコツンルームにいます！」', c2 && /あきさんとべんさんがコツンルームにいます！/.test(c2.t), c2);
  await C.screenshot({ path: O + '3-together.png' });
  // ---- D（べんだけの友達）のルーム一覧 ----
  await D.evaluate(() => window.KZ_SOC.call()); await sleep(800);
  const row = await D.evaluate(() => (document.querySelector('.wroom') || {}).textContent || '');
  ok('D の一覧：「べんが参加中」・まだ知らない人も', /べんが参加中/.test(row) && /まだ知らない人も1人/.test(row), row);
  await D.screenshot({ path: O + '4-rooms.png' });
  // ---- C が入る：A・B の2人とコツン（1体ずつ順番に） ----
  const nC0 = await n(C);
  await C.click('.wbanner .btn.primary');
  const [gc, ga2, gb2] = await Promise.all([drain(C, 9000), drain(A, 9000), drain(B, 9000)]);
  ok('C は2人とコツンして2体（1体ずつ）', gc.length === 2 && await n(C) === nC0 + 2, gc);
  ok('A・B にも C とのコツンで1体ずつ', ga2.length === 1 && gb2.length === 1 && /ちか/.test(ga2[0]) && /ちか/.test(gb2[0]), { ga2, gb2 });
  // ---- D が入る：知らない人（A・C）ともコツン ----
  const nD0 = await n(D);
  await D.click('.wroom .btn');
  const [gd] = await Promise.all([drain(D, 11000), drain(A, 11000), drain(B, 11000), drain(C, 11000)]);
  ok('友達の友達の部屋：D は3人とコツンして3体', gd.length === 3 && await n(D) === nD0 + 3, gd);
  await sleep(5000);
  const td = await tiles(D);
  ok('D の画面：知らない人は「フレンドのフレンド」で4人とつながる', (td.match(/\|/g) || []).length === 3 && /フレンドのフレンド/.test(td) && !td.includes('…'), td);
  await D.screenshot({ path: O + '5-party.png' });
  // ---- C が出て、もう一度入る：今日はもうコツン済み（キャラは生まれない・通話はつづく） ----
  await C.click('.wleave'); await sleep(2000);
  await C.evaluate(() => window.KZ_SOC.call()); await sleep(800);
  const nC1 = await n(C);
  await C.click('.wroom .btn');
  const t0 = Date.now(); let tst = ''; while(Date.now() - t0 < 6000){ tst = await C.evaluate(() => (document.getElementById('toast') || {}).textContent || ''); if(/コツン済み/.test(tst)) break; await sleep(200); }
  const gc2 = await drain(C, 3000);
  ok('2回目は「今日もうコツン済み。キャラはまた明日！」で、キャラはふえない', /今日もうコツン済み/.test(tst) && /また明日/.test(tst) && gc2.length === 0 && await n(C) === nC1, { tst, gc2 });
  await sleep(3000);
  ok('通話はつづく（C がまた入れる）', (await tiles(C)).split('|').length === 4, await tiles(C));
  ok('エラーなし', ![A, B, C, D].some(p => p.errs.length), [A, B, C, D].map(p => p.errs.slice(0, 2)));
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); await b.close();
})();
