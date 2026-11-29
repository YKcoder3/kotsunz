// v9：KOバトルの演出（HP表示・KO・逆転）と、KO後の観戦（優勝予想・おじゃま）のテスト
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
const shot = async (p, n) => { if(shots) await p.screenshot({ path: path.join(shots, n + '.png') }); };
// ジャンル発表（問題文はまだ）を待つ
const waitCountdown = p => p.waitForFunction(() => { const g = window.__hb.host().game; return !g || (g.q && !document.querySelector('#g-card .qprompt')); }, null, { timeout: 25000 }).catch(() => {});
const waitChoices = p => p.waitForFunction(() => document.querySelectorAll('#g-choices button:not([disabled])').length >= 3 || window.__hb.host().phase !== 'game', null, { timeout: 20000 }).catch(() => {});
const waitRes = p => p.waitForFunction(() => !!document.querySelector('#g-card .ansbox') || window.__hb.host().phase !== 'game', null, { timeout: 30000 });
const click = (p, right) => p.evaluate(w => { const g = window.__hb.host().game; if(!g || !g.q) return false; const bs = document.querySelectorAll('#g-choices button'); let k = w ? g.q.answer : (g.q.answer + 1) % bs.length; if(bs[k] && bs[k].classList.contains('gone')) k = (k + 1) % bs.length; bs[k].click(); return true; }, right);
async function demo(C, count, jam){
  await C.click('#b-demo'); await C.waitForSelector('#s-lobby:not([hidden])'); await sleep(300);
  await C.click('#l-set'); await sleep(400);
  await C.click('#l-count-seg button[data-n="' + count + '"]'); await sleep(150);
  if(jam !== undefined){ await C.click('#l-jam-seg button[data-j="' + (jam ? 1 : 0) + '"]'); await sleep(150); }
  await C.click('#sh-genre [data-close]'); await sleep(300);
}
(async () => {
  const b = await chromium.launch();
  const C = await mk(b); await C.goto(BASE); await C.evaluate(() => window.__hb.quickLogin('KOテスト'));

  // ===== 1) 設定：おじゃまの オン・オフ =====
  await demo(C, 15);
  const L0 = await C.evaluate(() => ({ jam: window.__hb.host().jam, txt: document.getElementById('l-genre-text').textContent }));
  ok('おじゃまは最初「あり」', L0.jam === true && L0.txt.includes('おじゃまあり'), L0);
  await C.click('#l-set'); await sleep(300); await C.click('#l-jam-seg button[data-j="0"]'); await sleep(200);
  const L1 = await C.evaluate(() => ({ jam: window.__hb.host().jam, txt: document.getElementById('l-genre-text').textContent, pressed: document.querySelector('#l-jam-seg button[data-j="0"]').getAttribute('aria-pressed') }));
  ok('設定で「なし」にできる', L1.jam === false && L1.txt.includes('おじゃまなし') && L1.pressed === 'true', L1);
  await C.click('#l-jam-seg button[data-j="1"]'); await sleep(200); await C.click('#sh-genre [data-close]'); await sleep(300);
  await shot(C, '01_lobby');

  // ===== 2) HP表示：ピンチ・あと1発・残り人数 =====
  await C.evaluate(() => window.__hb.host().cpuLv = 'easy');
  await C.click('#b-start'); await C.waitForSelector('#s-game:not([hidden])');
  await waitCountdown(C);
  await C.evaluate(() => { const H = window.__hb.host(); H.players.get('cpu2').hp = 12; H.players.get('cpu3').hp = 30; const v = window.__hb.view().game; v.players.get('cpu2').hp = 12; v.players.get('cpu3').hp = 30; });
  await waitChoices(C); await sleep(300);
  await C.evaluate(() => { window.__hb.hh('host', { t:'sync' }); });   // キャラ一覧をホストの値で描き直す
  await sleep(500);
  const hp1 = await C.evaluate(() => ({ alive: document.getElementById('g-alive').textContent, one: !!document.querySelector('.rs[data-id="cpu2"] .pinch.one'), pinch: (document.querySelector('.rs[data-id="cpu3"] .pinch') || {}).textContent || '', mid: !!document.querySelector('.rs .hpb i.mid, .rs .hpb i.low') }));
  ok('残り人数が出る', hp1.alive.includes('残り') && hp1.alive.includes('4'), hp1);
  ok('HP14以下は「あと1発」、3割以下は「ピンチ」', hp1.one && hp1.pinch === 'ピンチ', hp1);
  await shot(C, '02_hp');

  // ===== 3) KOの演出（ほかの人）と、逆転の演出 =====
  // 自分はピンチ（HP20）で1番に正解 → 起死回生 / cpu2（HP12）はKO → 下剋上KO
  await C.evaluate(() => { const H = window.__hb.host(); H.players.get('host').hp = 20; window.__hb.view().game.players.get('host').hp = 20; });
  await click(C, true);
  await waitRes(C); await sleep(1900);
  const fx1 = await C.evaluate(() => { const r = window.__hb.view().game.res; return { out: r.out, top: r.ranking[0] && r.ranking[0].id, big: document.getElementById('g-bigfx').className, main: (document.querySelector('#g-bigfx .bf-main') || {}).textContent, stamp: [...document.querySelectorAll('.rs.koed .kostamp')].map(x => x.closest('.rs').dataset.id), rev: !!document.querySelector('.rs.rev .revtag') }; });
  await shot(C, '03_ko_rev');
  const iWon = fx1.top === 'host';
  ok('KOされた人のカードに K.O. のスタンプ', fx1.out.every(id => fx1.stamp.includes(id)) && (fx1.out.length === 0 || fx1.stamp.length > 0), fx1);
  if(iWon){
    ok('ピンチから1位で攻撃 → 逆転の演出（下剋上KO / 起死回生）', fx1.rev && /下剋上|起死回生|逆転/.test(fx1.main || ''), fx1);
  }else ok('（自分が1位でなかったので逆転の確認はスキップ）', true, fx1);

  // ===== 4) 自分がKO → 観戦パネル・優勝予想・おじゃま =====
  for(let i = 0; i < 8; i++){
    if(await C.evaluate(() => !window.__hb.host().players.get('host').alive)) break;
    await waitCountdown(C);
    await C.evaluate(() => { window.__hb.host().players.get('host').hp = 1; window.__hb.view().game.players.get('host').hp = 1; });
    await waitChoices(C); await click(C, false);
    await waitRes(C); await sleep(1900);
  }
  const ko = await C.evaluate(() => ({ alive: window.__hb.host().players.get('host').alive, ov: !document.getElementById('ko').hidden, by: document.getElementById('ko-by').textContent }));
  ok('自分がKO → 大きなK.O.画面（だれの一撃かも出る）', !ko.alive && ko.ov && ko.by.length > 0, ko);
  await shot(C, '04_myko');
  await sleep(2200);
  const gh = await C.evaluate(() => ({ shown: !document.getElementById('g-ghost').hidden, txt: document.getElementById('g-ghost').textContent, guessBtns: document.querySelectorAll('#g-ghost .gh-p.guess').length }));
  ok('KOのあと観戦パネル（優勝予想・おじゃま）が出る', gh.shown && gh.txt.includes('優勝予想') && gh.txt.includes('おじゃま') && gh.guessBtns > 0, gh);
  await C.click('#g-ghost .gh-p.guess'); await sleep(500);
  const gs = await C.evaluate(() => ({ host: window.__hb.host().players.get('host').guess, txt: document.getElementById('g-ghost').textContent }));
  ok('優勝予想をえらぶとホストに記録される', !!gs.host && gs.txt.includes('予想：'), gs);
  // 次のジャンル発表中に、おじゃまを使う
  let jammed = null;
  for(let i = 0; i < 3 && !jammed; i++){
    await waitCountdown(C); await sleep(300);
    const can = await C.evaluate(() => [...document.querySelectorAll('#g-ghost .gh-p.jam')].filter(b => !b.disabled).length);
    if(!can){ await sleep(4000); continue; }
    await shot(C, '05_ghost');
    await C.click('#g-ghost .gh-p.jam:not([disabled])'); await sleep(600);
    jammed = await C.evaluate(() => { const g = window.__hb.host().game; return g && g.jams ? [...g.jams.entries()] : null; });
  }
  ok('おじゃまを使うと、ホストが受けつける', jammed && jammed.some(x => x[1] === 'host'), jammed);
  const used = await C.evaluate(() => ({ used: window.__hb.host().players.get('host').jamUsed, txt: document.getElementById('g-ghost').textContent, icon: !!document.querySelector('.rs.jammed .ghosticon') }));
  ok('使ったあとは「使いました」・おじゃま中のキャラに👻', used.used && used.txt.includes('使いました') && used.icon, used);
  const again = await C.evaluate(() => { const g = window.__hb.host().game, H = window.__hb.host(); const t = [...H.players.values()].find(p => p.alive && !g.jams.has(p.id)); if(!t) return 'skip'; window.__hb.hh('host', { t:'jam', g: g.id, r: g.r, to: t.id }); return g.jams.size; });
  ok('おじゃまは1試合に1回だけ', again === 'skip' || again === 1, again);
  // おじゃまされたCPUの回答は2秒より速くならない
  await waitRes(C).catch(() => {});
  const jt = jammed && (jammed.find(x => x[1] === 'host') || [])[0];
  const cpuMs = await C.evaluate(id => { const g = window.__hb.host().game; const a = g && g.ans.get(id); return a ? a.ms : 'noanswer'; }, jt);
  ok('おじゃまされたCPUの回答も2秒以上あつかい', cpuMs === 'noanswer' || cpuMs >= 2000, cpuMs);
  // 最後まで進めて、結果画面に優勝予想が出る
  await C.waitForSelector('#s-end:not([hidden])', { timeout: 120000 });
  await sleep(800);
  const end = await C.evaluate(() => ({ shown: !document.getElementById('e-guess').hidden, txt: document.getElementById('e-guess').textContent }));
  ok('結果画面に優勝予想（的中・はずれ）が出る', end.shown && end.txt.includes('優勝予想') && /的中|はずれ/.test(end.txt), end);
  await shot(C, '06_end');

  // ===== 5) おじゃまされた側の画面（CPUのKOから自分へ） =====
  await C.click('#b-again'); await C.waitForSelector('#s-lobby:not([hidden])'); await sleep(400);
  await C.click('#b-start'); await C.waitForSelector('#s-game:not([hidden])');
  await waitCountdown(C);
  // cpu1 をKOしたことにして、自分におじゃまさせる
  const r5 = await C.evaluate(() => { const H = window.__hb.host(), g = H.game, c = H.players.get('cpu1'); c.hp = 0; c.alive = false; c.outR = g.r - 1; window.__hb.hh('cpu1', { t:'jam', g: g.id, r: g.r, to: 'host' }); return { jams: [...g.jams.entries()] }; });
  ok('KOされたCPUのおじゃまを自分が受ける', r5.jams.length === 1 && r5.jams[0][0] === 'host', r5);
  await waitChoices(C).catch(() => {});
  await C.waitForSelector('#g-jam', { timeout: 8000 }).catch(() => {});
  await sleep(200);
  const j1 = await C.evaluate(() => ({ cover: !!document.getElementById('g-jam'), cls: document.getElementById('g-choices').className, txt: (document.getElementById('g-jam') || {}).textContent || '' }));
  ok('おじゃま中は選択肢がかくれる', j1.cover && j1.cls.includes('jammed') && j1.txt.includes('おじゃま'), j1);
  await shot(C, '07_jammed');
  await C.evaluate(() => { const bs = document.querySelectorAll('#g-choices button'); bs[0].click(); });
  await sleep(150);
  const j2 = await C.evaluate(() => window.__hb.host().game.ans.has('host'));
  ok('おじゃま中は押せない', !j2, j2);
  await sleep(2300);
  const j3 = await C.evaluate(() => ({ cover: !!document.getElementById('g-jam'), cls: document.getElementById('g-choices').className }));
  ok('2秒たつと選択肢が見える', !j3.cover && !j3.cls.includes('jammed'), j3);
  await click(C, true); await sleep(300);
  const j4 = await C.evaluate(() => { const a = window.__hb.host().game.ans.get('host'); return a ? a.ms : null; });
  ok('ホストでも、おじゃまされた人の回答は2秒以上あつかい', j4 != null && j4 >= 2000, j4);

  // ===== 6) 「なし」の部屋では、おじゃまできない =====
  await C.evaluate(() => { window.__hb.host().jam = false; });
  await waitRes(C); await waitCountdown(C);
  const off = await C.evaluate(() => { const H = window.__hb.host(), g = H.game, c = H.players.get('cpu1'); c.jamUsed = false; const before = g.jams.size; window.__hb.hh('cpu1', { t:'jam', g: g.id, r: g.r, to: 'host' }); return { before, after: g.jams.size }; });
  ok('おじゃま「なし」ならホストが受けつけない', off.after === off.before, off);

  ok('ページのエラーなし', C.errs.length === 0, C.errs.slice(0, 3));
  console.log(F ? F + ' FAILED' : 'ALL PASS');
  await b.close();
  process.exit(F ? 1 : 0);
})();
