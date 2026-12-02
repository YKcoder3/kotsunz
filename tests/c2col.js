// キャラ v2：移行・はじめての2体・ガチャ・被り・覚醒・図鑑と詳細
const { chromium, devices } = require('playwright'); const path = require('path'); const NM = path.join(__dirname, 'node_modules');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&broker=ws://127.0.0.1:9001/mqtt' + (process.env.UI ? '&ui=' + process.env.UI : '');
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, v, x) => { if(!v) fails++; console.log((v ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
const O = '/home/claude/report/c2-';
(async () => {
  const b = await chromium.launch();
  const ctx = async () => { const c = await b.newContext({ ...devices['iPhone 13'] });
    await c.route('https://unpkg.com/**', r => r.fulfill({ path: path.join(NM, 'mqtt/dist/mqtt.min.js'), contentType:'application/javascript' }));
    await c.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: path.join(NM, 'qrcode-generator/qrcode.js'), contentType:'application/javascript' }));
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.c = c; return p; };
  // 新しいアカウント（キャラなし）
  const fresh = async p => { await p.goto(BASE); await p.evaluate(() => { window.__hb.quickLogin('しんき'); const C = window.__hb.col(); C.inst = []; C.found = {}; window.__hb.state().fid = null; window.__hb.setCoins(0); }); await p.goto(BASE + '&notitle=1'); await sleep(600); };
  const col = p => p.evaluate(() => JSON.parse(JSON.stringify(window.__hb.col())));

  // ---------- 1) 移行：旧キャラは消え、コイン・1日の記録・プロフィールはそのまま。2回目はリセットしない ----------
  { const p = await ctx();
    await p.goto(BASE); await p.evaluate(() => window.__hb.quickLogin('いこう'));
    const uid = await p.evaluate(() => window.__hb.state().__uid || JSON.parse(localStorage.getItem('kotsunz-accts-v1')).cur);
    await p.evaluate(uid => { const key = 'kotsunz-hb-u-' + uid; const S = JSON.parse(localStorage.getItem(key));
      S.col = { schema: 'kotsunz_collection_v1', schemaVersion: 3, coins: 777, stones: 9, tickets: 1, inst: [{ iid: 'oldk1', cid: 'K001', st: 2, lv: 5 }, { iid: 'oldk2', cid: 'K123', st: 1, lv: 1 }], found: { 'K001-S1': 1, 'K001-S2': 2 },
                hist: [{ tx: 'x1', type: 'gacha', at: 1 }], tx: ['x1'], pity: { rare: 3, legend: 5, total: 9 }, daily: { d: '2026-12-03', coins: 40, exp: 0, bumps: ['devA'], login: true } };
      S.fid = 'oldk1'; S.prof = S.prof || {}; S.prof.titles = { t_first: 1 }; S.rec = { friend: { 'さくら': { g: 3, w: 2 } } }; S.games = 12; S.wins = 5;
      localStorage.setItem(key, JSON.stringify(S)); localStorage.removeItem('kotsunz-bak-c2-' + uid); }, uid);
    await p.goto(BASE + '&notitle=1'); await sleep(800);
    let C = await col(p);
    const S = await p.evaluate(() => { const s = window.__hb.state(); return { fid: s.fid, games: s.games, wins: s.wins, rec: s.rec, titles: s.prof && s.prof.titles }; });
    ok('移行：旧キャラ（K001など）はなくなる', C.inst.length === 0 && !Object.keys(C.found).length && S.fid === null, { n: C.inst.length, found: C.found, fid: S.fid });
    ok('移行：覚醒石は3個・初回特典はまだ', C.stones === 3 && !C.starter.kot && !C.starter.gacha && C.cmv === 2, { st: C.stones, starter: C.starter });
    ok('移行：コイン・1日のコツンの記録・戦績・称号はそのまま', C.coins === 777 && C.daily.bumps.includes('devA') && S.games === 12 && S.wins === 5 && S.rec.friend['さくら'].g === 3 && S.titles.t_first === 1, { coins: C.coins, daily: C.daily, S });
    ok('移行：旧ガチャのチケット・天井はなくなる', C.tickets === undefined && C.pity === undefined, { t: C.tickets, p: C.pity });
    const bak = await p.evaluate(uid => !!localStorage.getItem('kotsunz-bak-c2-' + uid), uid);
    ok('移行：変える前のデータを端末に控える', bak);
    await p.evaluate(() => { window.__hb.give('001_kotsu'); window.__hb.setStones(1); });
    await p.goto(BASE + '&notitle=1'); await sleep(600); await p.reload(); await sleep(600);
    C = await col(p);
    ok('移行は1回だけ（開きなおしても消えない）', C.inst.length === 1 && C.inst[0].cid === '001_kotsu' && C.stones === 1, { n: C.inst.length, st: C.stones });
    ok('エラーなし（移行）', !p.errs.length, p.errs);
    await p.c.close(); }

  // ---------- 2) はじめての2体：コツン → 無料ガチャ（ちがうキャラ）。無料は1回だけ ----------
  { let distinct = 0, N = 6;
    for(let k = 0; k < N; k++){
      const p = await ctx(); await fresh(p);
      if(k === 0){ await p.evaluate(() => { document.getElementById('b-gacha').click(); }); await sleep(400); await p.screenshot({ path: O + 'gacha-free.png' }); await p.evaluate(() => window.__hb && null); }
      // コツン：ホストが決めたキャラ（すでに無料ガチャで出たキャラと同じでも、はじめてなら引きなおし）
      const cid = await p.evaluate(() => window.__hb.drawOne());
      await p.evaluate(cid => window.__hb.onBornK({ cid, iid: 'bornA', partner: 'あいて', pdev: 'devP' }), cid); await sleep(300);
      await p.evaluate(() => { const ov = document.getElementById('birth'); ov.hidden = true; });
      await p.evaluate(() => { document.getElementById('b-gacha').click(); }); await sleep(300);
      const vis = await p.evaluate(() => !document.getElementById('b-gat').hidden);
      await p.evaluate(() => document.getElementById('b-gat').click()); await sleep(3600);
      if(k === 0) await p.screenshot({ path: O + 'gacha-free-res.png' });
      await p.evaluate(() => { const b = document.getElementById('b-go-ok'); if(b) b.click(); }); await sleep(300);
      const C = await col(p);
      if(C.inst.length === 2 && C.inst[0].cid !== C.inst[1].cid) distinct++;
      if(k === 0){
        ok('はじめて：無料ガチャのボタンが出る', vis);
        ok('はじめて：コツンとガチャで、どちらもS1・被り0', C.inst.every(i => i.st === 1 && i.dup === 0) && C.starter.kot && C.starter.gacha, C.inst.map(i => [i.cid, i.st, i.dup]));
        const again = await p.evaluate(() => { const before = window.__hb.col().inst.length; document.getElementById('b-gat').click(); return { hidden: document.getElementById('b-gat').hidden, before }; });
        await sleep(400);
        ok('無料ガチャは1回だけ（ボタンが消え、押しても何も起きない）', again.hidden && (await col(p)).inst.length === again.before);
        ok('覚醒石は3個', C.stones === 3);
        // 同じ相手と同じ日はもう生まれない（1日1人と1コツン）
        await p.evaluate(cid => window.__hb.onBornK({ cid, iid: 'bornB', partner: 'あいて', pdev: 'devP' }), cid); await sleep(300);
        ok('同じ相手とは1日1回（2回目は生まれない）', (await col(p)).inst.length === 2);
      }
      await p.c.close();
    }
    ok('はじめての2体はいつもちがうキャラ（' + N + '回中）', distinct === N, distinct); }
  // 無料ガチャが先 → はじめてのコツンが同じキャラでも引きなおす
  { let okN = 0;
    for(let k = 0; k < 4; k++){
      const p = await ctx(); await fresh(p);
      await p.evaluate(() => document.getElementById('b-gacha').click()); await sleep(200);
      await p.evaluate(() => document.getElementById('b-gat').click()); await sleep(3600); await p.evaluate(() => { const b = document.getElementById('b-go-ok'); if(b) b.click(); });
      const first = (await col(p)).starter.first;
      await p.evaluate(cid => window.__hb.onBornK({ cid, iid: 'bornC', partner: 'あいて', pdev: 'devQ' }), first); await sleep(300);
      const C = await col(p);
      if(C.inst.length === 2 && C.inst.every(i => i.dup === 0) && new Set(C.inst.map(i => i.cid)).size === 2) okN++;
      await p.c.close();
    }
    ok('無料ガチャが先でも、はじめてのコツンは別のキャラ（同じキャラが来ても引きなおす）', okN === 4, okN); }

  // ---------- 3) ガチャ：100コインで1回・1000コインで10回。S1だけ。被りは数がふえる ----------
  { const p = await ctx(); await fresh(p);
    await p.evaluate(() => { const C = window.__hb.col(); C.starter.gacha = true; C.starter.kot = true; window.__hb.setCoins(1099); });
    await p.evaluate(() => document.getElementById('b-gacha').click()); await sleep(300);
    const en = await p.evaluate(() => ({ one: !document.getElementById('b-ga1').disabled, ten: !document.getElementById('b-ga10').disabled, c1: document.getElementById('ga-cost1').textContent, c10: document.getElementById('ga-cost10').textContent }));
    ok('値段：1回100コイン・10回1,000コイン', en.c1.endsWith('100') && en.c10.endsWith('1,000') && en.one && en.ten, en);
    await p.evaluate(() => { document.getElementById('b-ga10').click(); document.getElementById('b-ga10').click(); }); await sleep(3800);
    await p.screenshot({ path: O + 'gacha10.png' });
    await p.evaluate(() => { const b = document.getElementById('b-go-ok'); if(b) b.click(); }); await sleep(300);
    let C = await col(p);
    const draws = C.inst.reduce((t, i) => t + 1 + i.dup, 0);
    ok('10回：1000コインへり、10体ぶん（2回押しても1回だけ）', C.coins === 99 && draws === 10, { coins: C.coins, draws });
    ok('出てくるのはS1だけ', C.inst.every(i => i.st === 1));
    await p.evaluate(() => document.getElementById('b-ga1').click()); await sleep(300);
    const dis = await p.evaluate(() => document.getElementById('b-ga1').disabled);
    ok('コイン不足のときは引けない', dis && (await col(p)).coins === 99);
    // 被り：進化していても段階はそのまま、被りだけふえる
    await p.evaluate(() => { const C = window.__hb.col(); C.inst = []; window.__hb.give('002_zuban'); const i = window.__hb.col().inst[0]; i.st = 3; window.__hb.give('002_zuban'); window.__hb.give('002_zuban'); });
    C = await col(p);
    ok('被り：同じキャラは1体のまま、被り+1ずつ。S3でも段階はそのまま', C.inst.length === 1 && C.inst[0].dup === 2 && C.inst[0].st === 3, C.inst);
    // 排出率：重み 9200/700/90/10、同じレア度は均等。はじめての2回目だけ、1体を外して割りなおす
    const T = await p.evaluate(() => { const H = window.__hb; const t = H.drawTable(); const by = {}; for(const [c, w] of t){ const r = c < '031' ? 'N' : c < '044' ? 'R' : c < '050' ? 'SR' : 'L'; by[r] = (by[r] || 0) + w; }
      const x = H.drawTable('050_sunprince'); return { by, n: t.length, sum: t.reduce((a, b) => a + b[1], 0), one: t[0][1], ex: x.length, exSum: x.reduce((a, b) => a + b[1], 0), exHasL: x.some(y => y[0] === '050_sunprince'), cfg: H.KCFG.gacha.weights }; });
    ok('排出率：92% / 7% / 0.9% / 0.1%、合計100%', Math.abs(T.by.N - .92) < 1e-9 && Math.abs(T.by.R - .07) < 1e-9 && Math.abs(T.by.SR - .009) < 1e-9 && Math.abs(T.by.L - .001) < 1e-9 && Math.abs(T.sum - 1) < 1e-9, T.by);
    ok('同じレア度は均等（ノーマル1体 約3.066667%）', Math.abs(T.one - .92 / 30) < 1e-12, T.one);
    ok('はじめての2回目：1体を外して割りなおす', T.ex === 49 && Math.abs(T.exSum - 1) < 1e-9 && !T.exHasL);
    const cnt = await p.evaluate(() => { const H = window.__hb, c = { N: 0, R: 0, SR: 0, L: 0 }; for(let i = 0; i < 200000; i++){ const x = H.drawOne(); c[x < '031' ? 'N' : x < '044' ? 'R' : x < '050' ? 'SR' : 'L']++; } return c; });
    ok('20万回引くと、だいたい設定どおり', Math.abs(cnt.N / 2e5 - .92) < .004 && Math.abs(cnt.R / 2e5 - .07) < .003 && Math.abs(cnt.SR / 2e5 - .009) < .0012 && Math.abs(cnt.L / 2e5 - .001) < .0004, cnt);
    await p.evaluate(() => document.getElementById('b-rates').click()); await sleep(400);
    const rt = await p.evaluate(() => document.getElementById('rates-body').textContent);
    ok('排出率の画面：レア度別・キャラ別・はじめての条件・被り・値段', /92%/.test(rt) && /7%/.test(rt) && /0\.9%/.test(rt) && /0\.1%/.test(rt) && /キャラ別/.test(rt) && /はじめて/.test(rt) && /被り/.test(rt) && /100コイン/.test(rt), rt.slice(0, 120));
    await p.screenshot({ path: O + 'rates.png' });
    ok('エラーなし（ガチャ）', !p.errs.length, p.errs);
    await p.c.close(); }

  // ---------- 4) 覚醒：石か被りのどちらか一方。まぜない・余りはそのまま・飛び級なし ----------
  { const p = await ctx(); await fresh(p);
    await p.evaluate(() => { const H = window.__hb; H.give('001_kotsu'); H.give('001_kotsu'); H.give('001_kotsu'); H.give('003_pikoru'); H.give('003_pikoru'); H.give('003_pikoru'); H.setStones(3); });
    let C = await col(p); const kid = C.inst.find(i => i.cid === '001_kotsu').iid, pid = C.inst.find(i => i.cid === '003_pikoru').iid;
    // 詳細画面
    await p.evaluate(() => { const C = window.__hb.col(); window.__hb.state().fid = C.inst[0].iid; }); await p.evaluate(() => document.getElementById('b-chars').click()); await sleep(300);
    await p.evaluate(() => document.querySelector('#ch-grid .kc').click()); await sleep(400);
    const dt = await p.evaluate(() => document.getElementById('kd-body').textContent);
    ok('詳細：名前・レア度・立場・科目・性格・段階・能力・発動条件・いまと次の効果・被り・素材', ['コツ', 'ノーマル', '生徒', '好きな科目', '雑学・一般教養', '好奇心旺盛', 'S1', '選択肢削減', '発動条件', '（いま）', '（次の進化）', '被り 2体', '覚醒石 2個', '被り 2体分'].every(w => dt.includes(w)) && !/口ぐせ|口癖|属性|必殺技/.test(dt), dt.slice(0, 200));
    await p.screenshot({ path: O + 'detail.png', fullPage: false });
    await p.evaluate(() => { const b = [...document.querySelectorAll('#kd-body .evobox .btn')].find(x => /覚醒する/.test(x.textContent)); b.click(); }); await sleep(400);
    await p.screenshot({ path: O + 'evo.png' });
    const ways = await p.evaluate(() => [...document.querySelectorAll('#evo-body .evoway .btn')].map(x => [x.textContent, x.disabled]));
    ok('覚醒：素材をえらべる（石2個／被り2体分）', ways.length === 2 && ways.every(w => !w[1]), ways);
    await p.evaluate(() => document.getElementById('b-evo-go').click()); await sleep(2600); await p.evaluate(() => document.getElementById('evo-ov').click()); await sleep(300);
    C = await col(p); let k1 = C.inst.find(i => i.iid === kid);
    ok('石で覚醒：S2・石は3→1・被りは2のまま', k1.st === 2 && C.stones === 1 && k1.dup === 2, { st: k1.st, stones: C.stones, dup: k1.dup });
    let r = await p.evaluate(pid => window.__hb.evolve(pid, 't' + Math.random(), 'dup'), pid);
    C = await col(p); let p1 = C.inst.find(i => i.iid === pid);
    ok('被りで覚醒：S2・被り2→0・石はそのまま', r.ok && p1.st === 2 && p1.dup === 0 && C.stones === 1, { st: p1.st, dup: p1.dup, stones: C.stones });
    // S2→S3：石3＋被り2（合計5）ではできない（まぜない）
    await p.evaluate(() => window.__hb.setStones(3));
    r = await p.evaluate(kid => [window.__hb.evolve(kid, 'a' + Math.random(), 'stone').ok, window.__hb.evolve(kid, 'b' + Math.random(), 'dup').ok], kid);
    ok('S2→S3：石3個と被り2体（合計5）では覚醒できない', !r[0] && !r[1] && (await col(p)).inst.find(i => i.iid === kid).st === 2, r);
    await p.evaluate(() => window.__hb.setStones(5));
    r = await p.evaluate(kid => window.__hb.evolve(kid, 'c' + Math.random(), 'stone').ok, kid);
    C = await col(p); k1 = C.inst.find(i => i.iid === kid);
    ok('S2→S3：石5個で覚醒（石は0、被り2はそのまま）', r && k1.st === 3 && C.stones === 0 && k1.dup === 2, { st: k1.st, stones: C.stones, dup: k1.dup });
    r = await p.evaluate(kid => window.__hb.evolve(kid, 'd' + Math.random(), 'stone').ok, kid);
    ok('S3より先はない', !r);
    r = await p.evaluate(() => { const H = window.__hb; H.give('006_fuwa'); H.setStones(99); const i = H.col().inst.find(x => x.cid === '006_fuwa'); const a = H.evolve(i.iid, 'e' + Math.random(), 'stone'); const j = H.col().inst.find(x => x.cid === '006_fuwa'); return [a.ok, j.st]; });
    ok('飛び級なし（1回で1段だけ）', r[0] && r[1] === 2, r);
    // 図鑑
    await p.evaluate(() => { window.__hb.closeSheets ? 0 : 0; document.querySelectorAll('.sheet.on [data-close]').forEach(b => b.click()); }); await sleep(300);
    await p.evaluate(() => { document.querySelector('[data-home]').click(); }); await sleep(200);
    await p.evaluate(() => document.getElementById('b-dex').click()); await sleep(800);
    const dx = await p.evaluate(() => ({ prog: document.getElementById('dx-prog').textContent, cells: document.querySelectorAll('#dx-grid .dxc').length, imgs: [...document.querySelectorAll('#dx-grid .dxc img')].filter(i => i.complete && i.naturalWidth > 0).length }));
    ok('図鑑：50系列・150形態', /\/ 150形態/.test(dx.prog) && /\/ 50系列/.test(dx.prog) && dx.cells === 50, dx);
    await p.screenshot({ path: O + 'dex.png' });
    ok('エラーなし（覚醒・図鑑）', !p.errs.length, p.errs);
    await p.c.close(); }

  // ---------- 5) 150枚の画像がすべて読める（縦横比はそのまま） ----------
  { const p = await ctx(); await p.goto(BASE); await sleep(300);
    const r = await p.evaluate(async () => { const ids = window.KZ_CHAR_MASTER.characters.map(c => c.id); const bad = []; let n = 0;
      await Promise.all(ids.flatMap(id => [1, 2, 3].flatMap(s => ['', '-s'].map(suf => new Promise(res => { const im = new Image(); im.onload = () => { n++; if(Math.abs(im.naturalWidth / im.naturalHeight - 1) > .06 && id !== '050_sunprince') bad.push(id + s); res(); }; im.onerror = () => { bad.push('ERR ' + id + ' S' + s + suf); res(); }; im.src = 'assets/characters/' + id + '/S' + s + suf + '.webp'; })))));
      return { n, bad }; });
    ok('150形態の画像（大・小で300枚）がすべて読める', r.n === 300 && !r.bad.length, r);
    await p.c.close(); }

  console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
  await b.close();
})();
