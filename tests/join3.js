// 通信サーバーが止まっている・返事をしない・ホストとゲストで届くサーバーがちがう、でも招待リンクで入れるか
const { chromium, devices } = require('playwright'); const path = require('path'); const NM = path.join(__dirname, 'node_modules');
const W = p => 'ws://127.0.0.1:' + p + '/mqtt';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, v, x) => { if(!v) fails++; console.log((v ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
(async () => {
  const b = await chromium.launch();
  const mk = async () => { const c = await b.newContext({ ...devices['iPhone 13'] });
    await c.route('https://unpkg.com/**', r => r.abort()); await c.route('https://cdn.jsdelivr.net/**', r => r.abort());   // 外のCDNが止まっていても動くか
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
  const run = async (name, hostB, guestB, n) => {
    const base = br => 'http://127.0.0.1:8082/index.html?broker=' + encodeURIComponent(br.map(W).join('|'));
    const A = await mk(); await A.goto(base(hostB) + '&debug=1'); await A.evaluate(() => window.__hb.quickLogin('ホスト')); await A.goto(base(hostB) + '&notitle=1&debug=1'); await sleep(600);
    const t0 = Date.now();
    await A.evaluate(() => { document.getElementById('b-friend').click(); }); await sleep(200); await A.evaluate(() => document.getElementById('b-create').click());
    await A.waitForSelector('#s-lobby:not([hidden])', { timeout: 15000 }).catch(() => {});
    const made = await A.evaluate(() => !document.getElementById('s-lobby').hidden), tMake = Date.now() - t0;
    const code = await A.evaluate(() => document.getElementById('iv-code').textContent);
    await sleep(1500);   // ほかのサーバーにも部屋が出るのを待つ
    const guests = [];
    for(let i = 0; i < n; i++){
      const B = await mk(); await B.goto(base(guestB) + '&debug=1'); await B.evaluate(n => window.__hb.quickLogin('ゲスト' + n), i); await B.goto(base(guestB) + '&notitle=1&room=' + code); await sleep(500);
      const t1 = Date.now(); await B.evaluate(() => document.getElementById('b-join-link').click());
      await B.waitForSelector('#s-lobby:not([hidden])', { timeout: 20000 }).catch(() => {});
      guests.push({ ok: await B.evaluate(() => !document.getElementById('s-lobby').hidden), ms: Date.now() - t1, st: await B.evaluate(() => document.getElementById('home-status').textContent) }); B.ctx = B; guests.B = (guests.B || []).concat(B);
    }
    await sleep(1200);
    const cnt = await A.evaluate(() => document.getElementById('l-count').textContent);
    ok(name + '：部屋ができる（' + tMake + 'ms）', made && tMake < 8000, { tMake });
    ok(name + '：招待で全員入れる', guests.every(g => g.ok) && cnt.startsWith(String(n + 1) + ' '), { guests: guests.map(g => [g.ok, g.ms, g.st]), cnt });
    // ゲームが始まって1問目が来るか
    await A.evaluate(() => { const ps = [...window.__hb.host().players.values()]; for(const pl of ps) for(const q of ps) if(q !== pl) pl.bumps.add(q.id); });
    await sleep(300);
    await A.evaluate(() => { const b = document.getElementById('b-start'); b.hidden = false; b.disabled = false; b.click(); });
    const started = await Promise.all(guests.B.map(B => B.waitForSelector('#s-game:not([hidden])', { timeout: 20000 }).then(() => true).catch(() => false)));
    ok(name + '：ゲームが始まる（全員）', started.every(Boolean), started);
    const errs = [A, ...guests.B].flatMap(p => p.errs); ok(name + '：エラーなし', !errs.length, errs.slice(0, 3));
    for(const p of [A, ...guests.B]) await p.context().close();
  };
  await run('ふつう（2台）', [9001, 9002], [9001, 9002], 2);
  await run('1つ目が止まっている', [9009, 9001, 9002], [9009, 9001, 9002], 2);
  await run('1つ目が返事をしない', [9003, 9001, 9002], [9003, 9001, 9002], 1);
  await run('ホストとゲストで届くサーバーがちがう', [9003, 9001, 9002], [9009, 9003, 9002], 2);
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); await b.close();
})();
