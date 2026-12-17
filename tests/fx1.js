// 見せ場の演出：「K.O.」「逆転」「〇回連続1位」「FINISH」だけが出る（下剋上・起死回生などは出ない）
//   ホスト＋にせの3人。1問目は P1 が1位（ホストは正解だけど遅い）。2問目からホストがずっと1位 → 2問目に「逆転」、4問目に「3回連続1位」、5問目に K.O. と「4回連続1位」、最後に FINISH
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const OUT = process.env.OUT || '/home/claude/report/fx-';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let F = 0;
const ok = (n, c, x) => { if(!c) F++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 500) : '')); };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const c = await b.newContext({ ...devices[process.env.DEV || 'iPhone 13'] }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE); await p.evaluate(() => window.__hb.quickLogin('ホスト')); await p.goto(BASE); await sleep(600);
  await p.$eval('#b-friend', x => x.click()); await sleep(200); await p.click('#b-create'); await p.waitForSelector('#s-lobby:not([hidden])');
  await p.evaluate(() => { const H = window.__hb; const base = JSON.parse(JSON.stringify(H.host().players.get('host').fighter));
    for(let i = 1; i < 4; i++) H.hh('g' + i, { t:'hello', name: 'P' + i, deviceId: 'd' + i + Math.random(), fighter: Object.assign({}, base), myG: [] });
    const ps = [...H.host().players.values()]; for(const pl of ps){ for(const q of ps) if(q !== pl) pl.bumps.add(q.id); if(pl.ab) pl.ab.off = true; } });   // 能力は切って、ダメージを読みやすく
  await sleep(800);
  await p.evaluate(() => document.querySelector('#l-count-seg button[data-n="0"]').click());
  await p.evaluate(() => { const b = document.getElementById('b-start'); b.hidden = false; b.disabled = false; b.click(); });
  await p.waitForSelector('#s-game:not([hidden])', { timeout: 20000 });
  await p.evaluate(() => { window.__fx = []; const box = document.getElementById('g-bigfx'); new MutationObserver(() => { const m = box.querySelector('.bf-main'); if(m && box.classList.contains('on')) { const t = m.textContent + ' / ' + ((box.querySelector('.bf-sub') || {}).textContent || ''); if(window.__fx[window.__fx.length - 1] !== t) window.__fx.push(t); } }).observe(box, { childList: true, subtree: true, attributes: true }); });
  let lastR = -1, shot = false;
  for(let k = 0; k < 20; k++){
    const got = await p.waitForFunction(lr => { const H = window.__hb.host(); if(H.phase !== 'game' || !H.game) return 'end'; const g = H.game; if(g.picks){ for(const x of g.picks.list) if(x.who !== 'host') window.__hb.hh(x.who, { t:'pickans', r: g.picks.r, k: x.kind, v: x.opts[0] }); } return g.q && g.r !== lr && performance.now() > g.qAt ? 'q' : false; }, lastR, { timeout: 45000, polling: 150 }).then(h => h.jsonValue()).catch(() => 'stuck');
    if(got !== 'q') break;
    const r = await p.evaluate(() => { const H = window.__hb, g = H.host().game, a = g.q.answer, n = g.q.choices.length, w = (a + 1) % n, alive = id => H.host().players.get(id).alive;
      const first = g.r < 1 ? 'g1' : 'host';
      for(const id of ['host', 'g1', 'g2', 'g3']){ if(!alive(id)) continue; const slowOk = (g.r === 0 && id === 'host') || (g.r >= 2 && id === 'g1') || (g.r >= 1 && id === 'g3');   // 正解だけど遅い（ダメージ半分）：1問目のホスト、3問目からのP1、2問目からのP3。P2はずっとまちがい
        const c = id === first || slowOk ? a : w, ms = id === first ? 500 : 2000;
        if(id === 'host') H.toHost({ t:'ans', r: g.r, c, ms, k: 1 }); else H.hh(id, { t:'ans', r: g.r, c, ms, k: 1 }); }
      return g.r; });
    lastR = r;
    if(!shot){ const t0 = Date.now(); while(Date.now() - t0 < 6000){ const t = await p.evaluate(() => { const b = document.getElementById('g-bigfx'); return b.classList.contains('on') && /連続1位/.test(b.textContent) ? b.textContent : ''; }); if(t){ await sleep(450); await p.screenshot({ path: OUT + 'run.png' }); shot = true; break; } await sleep(100); } }
  }
  await p.waitForSelector('#s-end:not([hidden])', { timeout: 30000 }).catch(() => {});
  const fx = await p.evaluate(() => window.__fx);
  console.log('出た演出', JSON.stringify(fx));
  ok('「3回連続1位」が出る（名前は「あなた」）', fx.some(t => /^3回連続1位 \/ あなた/.test(t)), fx);
  ok('「4回連続1位」以降も数がふえる', fx.some(t => /^4回連続1位/.test(t)), fx);
  ok('逆転が出る（あなたがトップに）', fx.some(t => t === '逆転 / あなたがトップに'), fx);
  ok('K.O. が名前つきで出る', fx.some(t => /^K\.O\. \/ P\d+さん/.test(t)), fx);
  ok('最後は FINISH（あなたの勝ち）', fx.some(t => t === 'FINISH / あなたの勝ち'), fx);
  ok('下剋上・起死回生・反撃は出ない', !fx.some(t => /下剋上|起死回生|反撃/.test(t)), fx);
  ok('エラーなし', !errs.length, errs);
  await b.close(); console.log(F ? F + ' FAILED' : 'ALL PASS'); process.exit(F ? 1 : 0);
})();
