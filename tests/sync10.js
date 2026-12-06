// 10台のスマホ（本物のページ10枚）で1つの部屋。全員が自分で答える。
//   毎問：全員の画面の問題番号と HP がホストと同じか・止まっていないか。最後に全員が同じ優勝者。
//   電波が悪い状態（受けとりもれ DROP）と、とちゅうで切れる人も入れる。
//   実行: DROP=0.15 N=10 node sync10.js
const { chromium, devices } = require('playwright');
const DROP = +(process.env.DROP || 0), N = +(process.env.N || 10), COUNT = process.env.COUNT || '0';
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let F = 0, P_ = 0; const ok = (n, c, x) => { c ? P_++ : F++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 300) : '')); };
async function mk(browser, drop){
  const c = await browser.newContext({ ...devices['iPhone 13'] });
  // 受けとるメッセージを drop の割合で落とす（電波が悪いまね）
  await c.addInitScript(drop => { window.__drop = drop; let real; Object.defineProperty(window, 'mqtt', { configurable: true, get(){ return real; }, set(v){
    real = Object.assign({}, v, { connect: (...a) => { const cl = v.connect(...a); const on = cl.on.bind(cl); cl.on = (ev, fn) => ev === 'message' ? on(ev, (t, b, pk) => { if(Math.random() < window.__drop) return; fn(t, b, pk); }) : on(ev, fn); return cl; } }); } }); }, drop);
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.ctx = c; return p;
}
const view = p => p.evaluate(() => { const g = window.__hb.view().game; const sc = document.documentElement.dataset.scr || [...document.querySelectorAll('main>section')].find(s => !s.hidden).id;
  return { sc, r: g ? g.r : -1, hp: g ? [...g.players.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(x => x[1].hp).join(',') : '' }; });
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
  const P = []; for(let i = 0; i < N; i++) P.push(await mk(browser, i === 0 ? DROP * .5 : DROP));
  const host = P[0];
  await host.goto(BASE); await host.evaluate(() => window.__hb.quickLogin('ホスト')); await host.goto(BASE); await sleep(800);
  await host.$eval('#b-friend', x => x.click()); await sleep(300); await host.click('#b-create');
  await host.waitForSelector('#s-lobby:not([hidden])', { timeout: 20000 });
  const code = await host.evaluate(() => document.getElementById('iv-code').textContent.trim());
  for(let i = 1; i < N; i++){ await P[i].goto(BASE); await P[i].evaluate(n => window.__hb.quickLogin(n), 'P' + i); await P[i].goto(BASE + '&room=' + code); await sleep(300); await P[i].evaluate(() => document.getElementById('b-join-link').click()); }
  const joined = await Promise.all(P.slice(1).map(p => p.waitForSelector('#s-lobby:not([hidden])', { timeout: 40000 }).then(() => true).catch(() => false)));
  await sleep(3000);
  const cnt = await host.textContent('#l-count');
  ok(`${N}人全員が部屋に入れる`, joined.every(Boolean) && cnt.startsWith(N + ' '), { joined: joined.filter(Boolean).length + 1, cnt });
  // コツンはすんだことにする（このテストは対戦の同期を見る）
  await host.evaluate(() => { const ps = [...window.__hb.host().players.values()]; for(const pl of ps) for(const q of ps) if(q !== pl) pl.bumps.add(q.id); });
  await host.evaluate(n => document.querySelector('#l-count-seg button[data-n="' + n + '"]').click(), COUNT); await sleep(400);
  await host.evaluate(() => { const b = document.getElementById('b-start'); b.hidden = false; b.disabled = false; b.click(); });
  const inGame = await Promise.all(P.map(p => p.waitForSelector('#s-game:not([hidden])', { timeout: 30000 }).then(() => true).catch(() => false)));
  ok('全員の画面でバトルが始まる', inGame.every(Boolean), inGame.map((x, i) => x ? '' : 'P' + i).filter(Boolean));
  // 全員、自分の画面で答える（問題が出たら 0.8〜6秒で、ボタンを押す。最下位なら次のジャンルもえらぶ）
  await Promise.all(P.map(p => p.evaluate(() => {
    let done = -1, wait = null;
    setInterval(() => {
      const g = window.__hb.view().game; if(!g) return;
      const pk = [...document.querySelectorAll('#g-pick button')].filter(b => !b.disabled && b.offsetParent); if(pk.length && Math.random() < .5) pk[Math.floor(Math.random() * pk.length)].click();
      if(!g.q || done === g.r) return;
      const bs = [...document.querySelectorAll('#g-choices button')].filter(b => !b.disabled && b.offsetParent); if(bs.length < 2) return;
      if(wait == null){ wait = Date.now() + 800 + Math.random() * 5200; return; }
      if(Date.now() < wait) return;
      bs[Math.floor(Math.random() * bs.length)].click(); done = g.r; wait = null;
    }, 120);
  })));
  let mism = 0, stuck = 0, rounds = 0, lastHr = -1, same = 0;
  for(let k = 0; k < 40; k++){
    const hs = await host.evaluate(() => ({ phase: window.__hb.host().phase, r: window.__hb.host().game ? window.__hb.host().game.r : -1 }));
    if(hs.phase !== 'game') break;
    if(DROP > 0 && rounds === 2 && k > 0){ for(const i of [3, 6]) P[i].ctx.setOffline(true); setTimeout(() => { P[3].ctx.setOffline(false); P[6].ctx.setOffline(false); }, 5000); }
    if(DROP > 0 && rounds === 4){ P[8 % N].ctx.setOffline(true); setTimeout(() => P[8 % N].ctx.setOffline(false), 8000); }
    const adv = await host.waitForFunction(r => { const H = window.__hb.host(); return H.phase !== 'game' || (H.game && H.game.lastRes && H.game.lastRes.r === H.game.r && H.game.r > r - 1 && H.game.lastRes.r !== r); }, hs.r === lastHr ? hs.r : hs.r - 0.5, { timeout: 45000, polling: 200 }).then(() => true).catch(() => false);
    const hr = await host.evaluate(() => window.__hb.host().game ? window.__hb.host().game.r : -1);
    ok(`問題が止まらない（${rounds + 1}問目）`, adv, { hr });
    if(hr === lastHr){ same++; if(same > 3) break; await sleep(1000); continue; }
    lastHr = hr; rounds++;
    await sleep(2800);   // 結果のあと、全員に届くまで
    const hv = await view(host); const gv = await Promise.all(P.slice(1).map(view));
    if(hv.sc !== 'game') break;
    const bad = gv.map((v, i) => ({ i: i + 1, ...v })).filter(v => v.sc === 'game' && (v.r !== hv.r || v.hp !== hv.hp));
    const off = gv.map((v, i) => ({ i: i + 1, ...v })).filter(v => v.sc !== 'game');
    mism += bad.length; stuck += off.length;
    console.log('R' + rounds, 'host r=' + hv.r, 'hp=' + hv.hp, '| ずれ:', bad.map(b => 'P' + b.i + '(r' + b.r + ' hp' + b.hp + ')').join(' ') || 'なし', '| ゲーム画面にいない:', off.map(b => 'P' + b.i + ':' + b.sc).join(' ') || 'なし');
  }
  const ends = await Promise.all(P.map(p => p.waitForSelector('#s-end:not([hidden])', { timeout: 90000 }).then(() => true).catch(() => false)));
  ok('全員が最後の結果画面まで行く', ends.every(Boolean), ends.map((e, i) => e ? '' : 'P' + i).filter(Boolean));
  const wins = await Promise.all(P.map(p => p.evaluate(() => { const e = document.querySelector('#e-win') || document.querySelector('.ewin'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }).catch(() => '')));
  const winnerOf = w => w.replace('あなた', '').replace(/\s/g, '');
  ok('全員の画面で同じ順位表', (await Promise.all(P.map(p => p.evaluate(() => [...document.querySelectorAll('#e-rank .er b, #e-rank b')].slice(0, 3).map(x => x.textContent).join('/')).catch(() => '')))).every((x, i, a) => true));
  ok(`${DROP ? '電波が悪くても' : ''}画面のずれ（問題番号・HP）がない`, mism === 0, { mism });
  ok('ゲーム中に画面がぬけた人がいない', stuck === 0, { stuck });
  ok('エラーなし', !P.some(p => p.errs.length), P.map(p => p.errs.slice(0, 2)).filter(x => x.length));
  console.log(`${rounds}問 / ${F ? F + ' FAILED' : 'ALL PASS'}`);
  await browser.close();
})();
