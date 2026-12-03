// v9 のバトルルール（ホスト判定）を、答えを決めて確かめる
const { chromium, devices } = require('playwright'); const path = require('path'); const NM = path.join(__dirname, 'node_modules');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt' + (process.env.UI ? '&ui=' + process.env.UI : '');
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, v, x) => { if(!v) fails++; console.log((v ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ ...devices['iPhone 13'] });
  await c.route('https://unpkg.com/**', r => r.fulfill({ path: path.join(NM, 'mqtt/dist/mqtt.min.js'), contentType:'application/javascript' }));
  await c.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: path.join(NM, 'qrcode-generator/qrcode.js'), contentType:'application/javascript' }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE); await p.evaluate(() => window.__hb.quickLogin('ほすと')); await p.goto(BASE); await sleep(600);
  await p.$eval('#b-friend', x => x.click()); await sleep(300); await p.click('#b-create'); await p.waitForSelector('#s-lobby:not([hidden])');
  const N = 5;
  await p.evaluate(N => { const H = window.__hb; const f = JSON.parse(JSON.stringify(H.host().players.get('host').fighter));
    for(let i = 1; i < N; i++) H.hh('g' + i, { t:'hello', name: 'ゲスト' + i, deviceId: 'd' + i, fighter: f, myG: i === 1 ? ['anime', 'soccer'] : i === 2 ? ['history'] : [] });
    const ps = [...H.host().players.values()]; for(const pl of ps){ for(const q of ps) if(q !== pl) pl.bumps.add(q.id); } }, N);
  await p.evaluate(() => { window.__hb.state().myG = ['japan_geo']; }); await sleep(300);
  await p.evaluate(() => { document.querySelector('#l-count-seg button[data-n="10"]').click(); }); await sleep(300);
  await p.evaluate(() => { const b = document.getElementById('b-start'); b.hidden = false; b.disabled = false; b.click(); });
  await p.waitForSelector('#s-game:not([hidden])');
  const G = () => p.evaluate(() => { const g = window.__hb.host().game; return g ? { r: g.r, q: !!g.q, total: g.total, genres: g.genres, picks: !!g.picks } : null; });
  const sync = async () => { await p.waitForFunction(() => { const H = window.__hb, g = H.host().game; if(g && g.picks) for(const x of g.picks.list) H.hh(x.who, { t:'pickans', r: g.picks.r, k: x.kind, v: x.opts[0] }); return g && g.q && performance.now() > g.qAt; }, null, { timeout: 30000, polling: 300 }); };
  const play = async plan => {
    await sync();
    const lim = await p.evaluate(() => Object.keys(window.__hb.host().game.lastQ.limit || {}));
    await p.evaluate(plan => { const H = window.__hb, g = H.host().game; for(const [id, [okk, ms]] of Object.entries(plan)){ const c = okk ? g.q.answer : (g.q.answer + 1) % 4; H.hh(id, { t:'ans', r: g.r, c, ms }); } }, plan);
    const r0 = await p.evaluate(() => window.__hb.host().game.r);
    await p.waitForFunction(r => { const g = window.__hb.host().game; return !g || (g.lastRes && g.lastRes.r === r); }, r0, { timeout: 30000 });
    return { R: await p.evaluate(() => window.__hb.host().game.lastRes), lim };
  };
  const pl = (o) => Object.fromEntries(Object.entries(o));
  // 1問目：g4 をKO
  await sync(); await p.evaluate(() => { window.__hb.host().players.get('g4').hp = 1; });
  let { R } = await play(pl({ host: [1, 1000], g1: [1, 2000], g2: [0, 900], g3: [0, 900], g4: [0, 900] }));
  ok('g4 がKO', R.out.includes('g4'), R.out);
  // 2問目：g4 が一番早く正解 → 復活
  let x = await play(pl({ host: [1, 2000], g1: [1, 2500], g2: [0, 900], g3: [0, 900], g4: [1, 800] }));
  ok('KO中の g4 は答えられる（1回目）', x.lim.includes('g4'), x.lim);
  ok('1回目の敗者復活はできる', x.R.revive === 'g4', x.R.revive);
  // 3問目：もう一度KO（守りを外してHP1に）
  await sync(); await p.evaluate(() => { const g4 = window.__hb.host().players.get('g4'); g4.revived = false; g4.hp = 1; });
  ({ R } = await play(pl({ host: [1, 1000], g1: [1, 2000], g2: [0, 900], g3: [0, 900], g4: [0, 900] })));
  ok('g4 がもう一度KO', R.out.includes('g4'), R.out);
  // 4問目：また一番早く正解しても復活しない
  x = await play(pl({ host: [1, 2000], g1: [1, 2500], g2: [0, 900], g3: [0, 900], g4: [1, 800] }));
  ok('2回目のKOのあとは回答の枠がない', !x.lim.includes('g4'), x.lim);
  ok('2回目の敗者復活はできない', x.R.revive == null && !(await p.evaluate(() => window.__hb.host().players.get('g4').alive)), x.R.revive);
  // 自分（host）の画面：1回復活したあと再KOで「敗者復活チャンス」が出ない
  await sync(); await p.evaluate(() => { window.__hb.host().players.get('host').hp = 1; });
  ({ R } = await play(pl({ host: [0, 900], g1: [1, 1000], g2: [1, 1200], g3: [0, 900] })));
  ok('host がKO', R.out.includes('host'), R.out);
  await sync(); await sleep(400);
  const ui1 = await p.evaluate(() => ({ revq: !!document.querySelector('.revq'), st: document.getElementById('g-stat').textContent }));
  ok('1回目のKO：敗者復活をねらえる表示', /敗者復活/.test(ui1.st), ui1);
  x = await play(pl({ host: [1, 500], g1: [1, 1000], g2: [1, 1200], g3: [0, 900] }));
  ok('host が復活', x.R.revive === 'host', x.R.revive);
  await sync(); await p.evaluate(() => { const h = window.__hb.host().players.get('host'); h.revived = false; h.hp = 1; });
  ({ R } = await play(pl({ host: [0, 900], g1: [1, 1000], g2: [1, 1200], g3: [0, 900] })));
  ok('host がもう一度KO', R.out.includes('host'), R.out);
  await sync(); await sleep(400);
  const ui2 = await p.evaluate(() => ({ revq: !!document.querySelector('.revq'), st: document.getElementById('g-stat').textContent, gh: (document.querySelector('#g-ghost .gh-hd small') || {}).textContent }));
  ok('2回目のKO：チャンス表示なし・見守る表示', !ui2.revq && !/敗者復活を/.test(ui2.st) && /1回まで/.test(ui2.gh || ''), ui2);
  await p.screenshot({ path: 'shots/rev1.png' });
  ok('エラーなし', !errs.length, errs.slice(0, 3));
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); await b.close();
})();
