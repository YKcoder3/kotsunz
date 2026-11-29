// v9：友達対戦（3台）で、KOされたゲストの優勝予想・おじゃまが通信で届くか
const { chromium, devices } = require('playwright');
const path = require('path'); const NM = process.env.NM || path.join(__dirname, 'node_modules');
const BASE = 'http://127.0.0.1:8081/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let F = 0; const ok = (name, cond, extra) => { if(!cond) F++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); };
async function mk(b){ const c = await b.newContext({ ...devices['iPhone 13'] });
  await c.route('https://unpkg.com/**', r => r.fulfill({ path: path.join(NM, 'mqtt/dist/mqtt.min.js'), contentType:'application/javascript' }));
  await c.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: path.join(NM, 'qrcode-generator/qrcode.js'), contentType:'application/javascript' }));
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => { p.errs.push(e.message); console.log('PAGEERROR', e.message); });
  return p; }
const shots = process.env.SHOTS;
(async () => {
  const b = await chromium.launch();
  const A = await mk(b), B = await mk(b), D = await mk(b);
  for(const [p, n] of [[A, 'ほすと'], [B, 'ゆうれい'], [D, 'まと']]){ await p.goto(BASE); await p.evaluate(n => window.__hb.quickLogin(n), n); }
  await A.click('#b-friend'); await sleep(350); await A.click('#b-create'); await A.waitForSelector('#s-lobby:not([hidden])');
  const code = await A.textContent('#l-code');
  for(const p of [B, D]){ await p.click('#b-friend'); await sleep(350); await p.fill('#code', code); await p.click('#b-join'); await p.waitForSelector('#s-lobby:not([hidden])'); }
  await sleep(800);
  await Promise.all([A.click('#b-bump'), B.click('#b-bump'), D.click('#b-bump')]); await sleep(2000);
  for(const p of [A, B, D]) await p.evaluate(() => { document.getElementById('birth').hidden = true; });
  const lob = await B.evaluate(() => ({ jam: window.__hb.view().lobby.jam, txt: document.getElementById('l-genre-text').textContent }));
  ok('ゲストのロビーにも「おじゃまあり」が見える', lob.jam === true && lob.txt.includes('おじゃまあり'), lob);
  await A.click('#l-set'); await sleep(400); await A.click('#l-count-seg button[data-n="10"]'); await sleep(200); await A.click('#sh-genre [data-close]'); await sleep(300);
  await A.click('#b-start'); await A.waitForSelector('#s-game:not([hidden])'); await B.waitForSelector('#s-game:not([hidden])'); await D.waitForSelector('#s-game:not([hidden])');
  const ids = await A.evaluate(() => { const H = window.__hb.host(); const m = {}; for(const p of H.players.values()) m[p.name] = p.id; return m; });
  const gB = ids['ゆうれい'], gD = ids['まと'];
  // 1問目：ゆうれい（B）だけHP1にして、まちがえさせる → KO
  await B.waitForFunction(() => { const v = window.__hb.view().game; return v && v.q && v.q.r === 0; }, null, { timeout: 15000 });
  await A.evaluate(id => { window.__hb.host().players.get(id).hp = 1; }, gB);
  await B.waitForFunction(() => document.querySelectorAll('#g-choices button:not([disabled])').length >= 3, null, { timeout: 15000 });
  await A.waitForFunction(() => document.querySelectorAll('#g-choices button:not([disabled])').length >= 3, null, { timeout: 15000 });
  const ans = await A.evaluate(() => window.__hb.host().game.q.answer);
  await A.evaluate(a => document.querySelectorAll('#g-choices button')[a].click(), ans);       // ホストが1位で正解 → 攻撃
  await B.evaluate(a => document.querySelectorAll('#g-choices button')[(a + 1) % 4].click(), ans);
  await D.evaluate(a => document.querySelectorAll('#g-choices button')[a].click(), ans);
  await B.waitForFunction(() => !!document.querySelector('#g-card .ansbox'), null, { timeout: 20000 });
  await sleep(2000);
  const k = await B.evaluate(() => ({ ov: !document.getElementById('ko').hidden, by: document.getElementById('ko-by').textContent }));
  ok('ゲストがKO → K.O.画面に、だれの一撃か出る', k.ov && k.by.includes('ほすと'), k);
  const aSees = await A.evaluate(() => ({ stamp: document.querySelectorAll('.rs.koed .kostamp').length, big: (document.querySelector('#g-bigfx .bf-main') || {}).textContent }));
  ok('ホストの画面にも K.O. の演出', aSees.stamp >= 1 && !!aSees.big, aSees);
  await sleep(2300);
  // 優勝予想
  await B.waitForSelector('#g-ghost:not([hidden]) .gh-p.guess', { timeout: 8000 });
  await B.click('#g-ghost .gh-p.guess'); await sleep(900);
  const gs = await A.evaluate(id => window.__hb.host().players.get(id).guess, gB);
  ok('ゲストの優勝予想がホストに届く', !!gs, gs);
  // 2問目のジャンル発表中に、まと（D）へおじゃま
  await B.waitForFunction(() => { const v = window.__hb.view().game; return v && v.q && v.q.r === 1 && !v.shown; }, null, { timeout: 15000 });
  await sleep(500);
  if(shots) await B.screenshot({ path: path.join(shots, 'f1_ghost.png') });
  await B.evaluate(to => { const b = [...document.querySelectorAll('#g-ghost .gh-p.jam')].find(x => !x.disabled && x.textContent.includes('まと')); if(b) b.click(); }, gD);
  await sleep(900);
  const jams = await A.evaluate(() => [...window.__hb.host().game.jams.entries()]);
  ok('ゲストのおじゃまがホストに届く', jams.length === 1 && jams[0][0] === gD && jams[0][1] === gB, jams);
  const banners = await A.evaluate(() => document.getElementById('g-banner').textContent);
  ok('ほかの人にも「〇〇 → △△におじゃま！」が出る', banners.includes('おじゃま'), banners);
  await D.waitForSelector('#g-jam', { timeout: 8000 }).catch(() => {});
  const dj = await D.evaluate(() => ({ cover: !!document.getElementById('g-jam'), jammed: document.getElementById('g-choices').classList.contains('jammed') }));
  ok('おじゃまされたゲストの選択肢がかくれる', dj.cover && dj.jammed, dj);
  if(shots) await D.screenshot({ path: path.join(shots, 'f2_jammed.png') });
  await sleep(2300);
  const dj2 = await D.evaluate(() => !!document.getElementById('g-jam'));
  ok('2秒後に見えるようになる', !dj2, dj2);
  const bUsed = await B.evaluate(() => document.getElementById('g-ghost').textContent.includes('使いました'));
  ok('使ったゲストの画面は「使いました」', bUsed, bUsed);
  ok('ページのエラーなし（3台）', !A.errs.length && !B.errs.length && !D.errs.length, A.errs.concat(B.errs, D.errs).slice(0, 3));
  console.log(F ? F + ' FAILED' : 'ALL PASS');
  await b.close(); process.exit(F ? 1 : 0);
})();
