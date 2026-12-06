// 新しい敗者復活：HP1でもどる → ダメージはふつうに受ける → 攻撃する側（1位、人数で2・3位）なら攻撃と同時に+10（20まで）
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let F = 0;
const ok = (n, c, x) => { if(!c) F++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for(const N of [10, 4]){
    const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE); await p.evaluate(() => window.__hb.quickLogin('ホスト')); await p.goto(BASE); await sleep(600);
    await p.$eval('#b-friend', x => x.click()); await sleep(200); await p.click('#b-create'); await p.waitForSelector('#s-lobby:not([hidden])');
    await p.evaluate(N => { const H = window.__hb; const base = JSON.parse(JSON.stringify(H.host().players.get('host').fighter));
      for(let i = 1; i < N; i++) H.hh('g' + i, { t:'hello', name: 'P' + i, deviceId: 'd' + i, fighter: Object.assign({}, base, { cid: '004_mogu', st: 1 }), myG: [] });
      const ps = [...H.host().players.values()]; for(const pl of ps) for(const q of ps) if(q !== pl) pl.bumps.add(q.id);
      for(const pl of ps) pl.fighter = Object.assign({}, pl.fighter, { cid: '004_mogu' }); }, N);
    await sleep(600); await p.evaluate(() => document.querySelector('#l-count-seg button[data-n="0"]').click());
    await p.evaluate(() => { const b = document.getElementById('b-start'); b.hidden = false; b.disabled = false; b.click(); });
    await p.waitForSelector('#s-game:not([hidden])');
    // 能力の影響をなくす（このテストは敗者復活のルールだけを見る）
    await p.evaluate(() => { for(const pl of window.__hb.host().players.values()) if(pl.ab) pl.ab.off = true; });
    let lastR = -1;
    const round = async (spec, before) => {   // spec: id -> [正解?, ms]、before: 答える前に host 側でする事
      await p.waitForFunction(lr => { const H = window.__hb.host(), g = H.game; if(g && g.picks){ for(const x of g.picks.list) if(x.who !== 'host') window.__hb.hh(x.who, { t:'pickans', r: g.picks.r, k: x.kind, v: x.opts[0] }); } return g && g.q && g.r !== lr && performance.now() > g.qAt; }, lastR, { timeout: 40000, polling: 150 });
      if(before) await p.evaluate(before);
      const r = await p.evaluate(spec => { const H = window.__hb, g = H.host().game; for(const [id, [okk, ms]] of Object.entries(spec)){ const cc = okk ? g.q.answer : (g.q.answer + 1) % g.q.choices.length; if(id === 'host') H.toHost({ t:'ans', r: g.r, c: cc, ms, k: 1 }); else H.hh(id, { t:'ans', r: g.r, c: cc, ms, k: 1 }); } return g.r; }, spec);
      const res = await p.waitForFunction(r => { const g = window.__hb.host().game; return g && g.lastRes && g.lastRes.r === r ? g.lastRes : false; }, r, { timeout: 40000, polling: 100 }).then(h => h.jsonValue());
      lastR = r; await sleep(100);
      return { res, me: await p.evaluate(() => { const x = window.__hb.host().players.get('g1'); return { hp: x.hp, alive: x.alive, rev: x.revived, max: x.max }; }) };
    };
    const all = (ok_, msBase, extra) => { const s = {}; for(let i = 0; i < N; i++){ const id = i ? 'g' + i : 'host'; s[id] = [ok_, msBase + i * 300]; } return Object.assign(s, extra || {}); };
    // 1) P1 を KO
    let x = await round(all(true, 1000, { g1: [false, 900] }), () => { window.__hb.host().players.get('g1').hp = 1; });
    ok(`${N}人：P1 が KO`, !x.me.alive, x.me);
    // 2) P1 が生きているだれよりも早く正解 → HP1 で復活
    x = await round(all(true, 2000, { g1: [true, 800] }));
    ok(`${N}人：敗者復活は HP1・最大20`, x.res.revive === 'g1' && x.me.alive && x.me.hp === 1 && x.me.max === 20, x.me);
    if(N === 10){
      // 3) 10人：P1 が3位で正解（3位まで攻撃）→ 攻撃と同時に +10 → 11
      x = await round(all(true, 2000, { host: [true, 900], g2: [true, 1000], g1: [true, 1100] }));
      const atk = x.res.atk.map(a => a.id);
      ok('10人：3位でも攻撃する側 → HP+10（1→11）・ダメージなし', atk.includes('g1') && x.res.heal.g1 === 10 && !x.res.taken.g1 && x.me.hp === 11, { atk, heal: x.res.heal.g1, hp: x.me.hp });
      // 4) もう一度1位 → +10 だけど 20 まで（11→20 で +9）
      x = await round(all(true, 2000, { g1: [true, 800] }));
      ok('10人：1位 → 回復は20まで（11→20）', x.res.heal.g1 === 9 && x.me.hp === 20, { heal: x.res.heal.g1, hp: x.me.hp });
      // 5) 4位で正解（攻撃しない）→ 半分のダメージを受ける・回復なし
      x = await round(all(true, 2000, { host: [true, 900], g2: [true, 1000], g3: [true, 1100], g1: [true, 1200] }));
      ok('10人：4位（攻撃しない）→ ダメージを受ける・回復なし', x.res.taken.g1 > 0 && !x.res.heal.g1 && x.me.hp === 20 - x.res.taken.g1, { taken: x.res.taken.g1, hp: x.me.hp });
      // 6) まちがえる → ふつうにダメージ（守りはない）
      const h0 = x.me.hp;
      x = await round(all(true, 2000, { g1: [false, 900] }));
      ok('10人：まちがえたら、まちがえた人のふつうのダメージ（正解でおそい人の2倍）', x.res.taken.g1 > 0 && Math.abs(x.res.taken.g1 - 2 * x.res.taken.g4) <= 1 && (x.me.alive ? x.me.hp === h0 - x.res.taken.g1 : x.me.hp === 0), { wrong: x.res.taken.g1, slowCorrect: x.res.taken.g4, before: h0, after: x.me.hp });
    }else{
      // 4人：2位は攻撃しない → 復活した人が2位で正解 → 半分ダメージで KO もありうる（守りはない）・回復なし
      x = await round(all(true, 2000, { host: [true, 900], g1: [true, 1000] }));
      ok('4人：2位（攻撃しない）→ 守りなしでダメージ・回復なし', x.res.atk.length === 1 && x.res.taken.g1 > 0 && !x.res.heal.g1, { atk: x.res.atk, taken: x.res.taken.g1, me: x.me });
      ok('4人：HP1 で半分のダメージ → KO', !x.me.alive && x.me.hp === 0, x.me);
      // 2回目の KO のあとは、もう復活しない
      x = await round(all(true, 2000, { g1: [true, 700] }));
      ok('4人：2回目の敗者復活はない', !x.res.revive && !x.me.alive, { rev: x.res.revive });
    }
    ok(`${N}人：エラーなし`, !errs.length, errs.slice(0, 3));
    await c.close();
  }
  console.log(F ? F + ' FAILED' : 'ALL PASS'); await b.close();
})();
