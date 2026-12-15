// 10台・電波が悪い（受けとりもれ DROP と、おくれ LAG）。ぎりぎり（9秒すぎ）に押す人もいる。
//   押した答えが、ホストの答え合わせに必ず入るか（「押したのに遅い・未回答」にならないか）
//   全員が答えてから結果が出るまでの待ち時間、問題が出るまでのずれ、HPのずれ
//   実行: DROP=0.1 LAG=350 N=10 node lag10.js
const { chromium, devices } = require('playwright');
const DROP = +(process.env.DROP || 0), LAG = +(process.env.LAG || 0), N = +(process.env.N || 10), COUNT = process.env.COUNT || '10';
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let F = 0; const ok = (n, c, x) => { if(!c) F++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 400) : '')); };
async function mk(browser, drop, lag){
  const c = await browser.newContext({ ...devices['iPhone 13'] });
  // 受けとるメッセージを落とす・おくらせる（順番は変えない。スマホの回線のまね）
  await c.addInitScript(([drop, lag]) => { let real, last = 0; Object.defineProperty(window, 'mqtt', { configurable: true, get(){ return real; }, set(v){
    real = Object.assign({}, v, { connect: (...a) => { const cl = v.connect(...a); const on = cl.on.bind(cl); cl.on = (ev, fn) => ev === 'message' ? on(ev, (t, b, pk) => {
      if(Math.random() < drop) return;
      if(!lag) return fn(t, b, pk);
      const at = Math.max(last, performance.now() + lag * (0.3 + Math.random() * 0.7)); last = at;
      setTimeout(() => fn(t, b, pk), at - performance.now()); }) : on(ev, fn); return cl; } }); } }); }, [drop, lag]);
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.ctx = c; return p;
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
  const P = []; for(let i = 0; i < N; i++) P.push(await mk(browser, i === 0 ? DROP * .5 : DROP, LAG));
  const host = P[0];
  await host.goto(BASE); await host.evaluate(() => window.__hb.quickLogin('ホスト')); await host.goto(BASE); await sleep(800);
  await host.$eval('#b-friend', x => x.click()); await sleep(300); await host.click('#b-create');
  await host.waitForSelector('#s-lobby:not([hidden])', { timeout: 20000 });
  const code = await host.evaluate(() => document.getElementById('iv-code').textContent.trim());
  for(let i = 1; i < N; i++){ await P[i].goto(BASE); await P[i].evaluate(n => window.__hb.quickLogin(n), 'P' + i); await P[i].goto(BASE + '&room=' + code); await sleep(300); await P[i].evaluate(() => document.getElementById('b-join-link').click()); }
  // 受けとりもれで部屋の目印を落とした人は、ふつうの人と同じように「入る」をもう一度押す
  const joinOne = async p => { for(let k = 0; k < 3; k++){ if(await p.waitForSelector('#s-lobby:not([hidden])', { timeout: 25000 }).then(() => true).catch(() => false)) return true; await p.evaluate(() => { const b = document.getElementById('b-join-link'); if(b && document.body.dataset.scr === 'home') b.click(); }); } return false; };
  const joined = await Promise.all(P.slice(1).map(joinOne));
  await sleep(3000);
  ok(`${N}人全員が部屋に入れる`, joined.every(Boolean), joined.filter(Boolean).length + 1);
  await host.evaluate(() => { const ps = [...window.__hb.host().players.values()]; for(const pl of ps) for(const q of ps) if(q !== pl) pl.bumps.add(q.id); });
  await host.evaluate(n => document.querySelector('#l-count-seg button[data-n="' + n + '"]').click(), COUNT); await sleep(400);
  // ホスト：毎問の答え合わせを記録。全員が答えた時刻も
  await host.evaluate(() => { window.__log = {}; window.__allAt = {}; window.__aq = {}; setInterval(() => { const G = window.__hb.host() && window.__hb.host().game; if(!G) return;
    if(G.q && !window.__aq[G.r]) window.__aq[G.r] = Object.fromEntries([...window.__hb.host().players.values()].map(p => [p.id, p.hp])); if(G.q && G.ans && !window.__allAt[G.r]){ const H = window.__hb.host(); const need = [...H.players.values()].filter(p => !p.gone && (p.alive || (G.limit && G.limit[p.id]))); if(need.every(p => G.ans.has(p.id) || (G.gans && G.gans.has(p.id)))) window.__allAt[G.r] = performance.now(); }
    const R = G.lastRes; if(R && !window.__log[R.r]) window.__log[R.r] = { ans2: G.ans ? Object.fromEntries([...G.ans].map(([k, v]) => [k, v.c])) : null, retry: G.retry ? [...G.retry.keys()] : [], cut: G.cut, answers: R.answers, rank: R.ranking, at: performance.now(), skip: R.skip }; }, 20); });
  await host.evaluate(() => { const b = document.getElementById('b-start'); b.hidden = false; b.disabled = false; b.click(); });
  const inGame = await Promise.all(P.map(p => p.waitForSelector('#s-game:not([hidden])', { timeout: 40000 }).then(() => true).catch(() => false)));
  ok('全員の画面でバトルが始まる', inGame.every(Boolean));
  // 全員が自分で押す。3割は 9.0〜9.8 秒のぎりぎり。押した問題・番号・自分で数えた秒数・押せたかを記録
  await Promise.all(P.map(p => p.evaluate(() => {
    window.__press = []; window.__qseen = {}; let done = -1, wait = null;
    setInterval(() => {
      const g = window.__hb.view().game; if(!g) return;
      const pk = [...document.querySelectorAll('#g-pick button')].filter(b => !b.disabled && b.offsetParent); if(pk.length && Math.random() < .5) pk[Math.floor(Math.random() * pk.length)].click();
      if(!g.q || done === g.r || !g.qShownAt) return;
      if(!window.__qseen[g.r]) window.__qseen[g.r] = Date.now() - (performance.now() - g.qShownAt);
      const bs = [...document.querySelectorAll('#g-choices button')].filter(b => !b.disabled && b.offsetParent && !b.classList.contains('gone')); if(bs.length < 2) return;
      if(wait == null){ wait = g.qShownAt + (Math.random() < .3 ? 9000 + Math.random() * 800 : 700 + Math.random() * 6000); return; }
      if(performance.now() < wait) return;
      const b = bs[Math.floor(Math.random() * bs.length)], i = [...document.querySelectorAll('#g-choices button')].indexOf(b);
      const me = g.players.get(window.__hb.me());
      b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, button: 0, pointerType: 'touch' })); b.click();
      window.__press.push({ r: g.r, i, ms: performance.now() - g.qShownAt, alive: !!(me && me.alive), took: b.classList.contains('mine') }); done = g.r; wait = null;
    }, 30);
  })));
  const ends = await Promise.all(P.map(p => p.waitForSelector('#s-end:not([hidden])', { timeout: 400000 }).then(() => true).catch(() => false)));
  ok('全員が最後の結果画面まで行く', ends.every(Boolean), ends.map((e, i) => e ? '' : 'P' + i).filter(Boolean));
  const aq = await host.evaluate(() => window.__aq); const log = await host.evaluate(() => window.__log), allAt = await host.evaluate(() => window.__allAt);
  let lost = 0, total = 0, late = 0, msErr = [], lostList = [];
  for(const p of P){
    const id = await p.evaluate(() => window.__hb.me()); const pr = await p.evaluate(() => window.__press);
    for(const x of pr){ if(!x.alive || !x.took) continue; const L = log[x.r]; if(!L || L.skip) continue; total++;
      const got = L.answers[id];
      if(got === undefined || got === -1){ lost++; lostList.push({ who: id, r: x.r, ms: Math.round(x.ms), i: x.i, got, hostHp: (aq[x.r] || {})[id], ans2: (L.ans2 || {})[id], retry: L.retry.includes(id), cut: (L.cut || {})[id] }); if(x.ms > 8500) late++; continue; }
      const rk = (L.rank || []).find(z => z.id === id); if(rk) msErr.push(Math.abs(rk.ms - x.ms)); }
  }
  const seen = await Promise.all(P.map(p => p.evaluate(() => window.__qseen))); const spread = [];
  for(const r of Object.keys(seen[0] || {})){ const v = seen.map(x => x[r]).filter(Boolean); spread.push(Math.round(Math.max(...v) - Math.min(...v))); }
  console.log('問題が出た時刻の、いちばん早い人と遅い人の差', spread.join(','), 'ms');
  const waits = Object.keys(allAt).filter(r => log[r]).map(r => Math.round(log[r].at - allAt[r]));
  msErr.sort((a, b) => a - b);
  console.log('押した数', total, '/ 答え合わせに入らなかった', lost, '（9秒すぎ ' + late + '）', lostList.slice(0, 8));
  console.log('秒数のずれ（ホスト記録とボタンを押した時刻）中央値', msErr[msErr.length >> 1], 'ms / 最大', msErr[msErr.length - 1], 'ms');
  console.log('全員が答えてから結果まで', waits.join(','), 'ms');
  ok('押した答えは全部、答え合わせに入る', lost === 0, { lost, total });
  ok('全員が答えたら1.2秒以内に結果', waits.length && waits.every(w => w < 1200 + LAG * 2), waits);
  ok('エラーなし', !P.some(p => p.errs.length), P.map(p => p.errs.slice(0, 2)).filter(x => x.length));
  console.log(F ? F + ' FAILED' : 'ALL PASS');
  await browser.close(); process.exit(F ? 1 : 0);
})();
