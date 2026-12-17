// バトルのルールを1問ずつ確かめる（ホストの本物の処理 ＋ にせの参加者）
//   人数 N（10・8・5・3）で KO まで。毎問：問題がずれない・止まらない・攻撃する人数・ダメージ・HP の計算・敗者復活
//   実行: N=10 GAMES=2 node rules10.js
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const NS = (process.env.N || '10,8,5,3').split(',').map(Number), GAMES = +(process.env.GAMES || 2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let F = 0, P_ = 0; const fails = [];
const ok = (n, c, x) => { if(c){ P_++; return; } F++; fails.push(n); console.log('FAIL ' + n + (x !== undefined ? '  ' + JSON.stringify(x).slice(0, 400) : '')); };
const CAP = 35;   // 1回のダメージの上限
const atkK = n => n <= 4 ? 1 : n <= 7 ? 2 : 3;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  let totalRounds = 0, revives = 0, reviveHeals = 0, reviveHits = 0, kos = 0;
  for(const N of NS) for(let gi = 0; gi < GAMES; gi++){
    const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE); await p.evaluate(() => window.__hb.quickLogin('ホスト')); await p.goto(BASE); await sleep(600);
    await p.$eval('#b-friend', x => x.click()); await sleep(200); await p.click('#b-create'); await p.waitForSelector('#s-lobby:not([hidden])');
    await p.evaluate(N => { const H = window.__hb; const all = window.KZ_CHAR_MASTER.characters.map(c => c.id); const base = JSON.parse(JSON.stringify(H.host().players.get('host').fighter));
      for(let i = 1; i < N; i++){ const f = Object.assign({}, base, { cid: all[(i * 17 + Math.floor(Math.random() * 150)) % all.length], st: 1 + (i % 3) }); H.hh('g' + i, { t:'hello', name: 'P' + i, deviceId: 'd' + i + Math.random(), fighter: f, myG: [] }); }
      const ps = [...H.host().players.values()]; for(const pl of ps) for(const q of ps) if(q !== pl) pl.bumps.add(q.id); }, N);
    await sleep(800);
    await p.evaluate(() => document.querySelector('#l-count-seg button[data-n="0"]').click());
    await p.evaluate(() => { const b = document.getElementById('b-start'); b.hidden = false; b.disabled = false; b.click(); });
    await p.waitForSelector('#s-game:not([hidden])', { timeout: 20000 });
    const K = atkK(N); let lastR = -1, rounds = 0, ended = false;
    for(let guard = 0; guard < 80; guard++){
      // 次の問題を待つ（止まったら失敗）
      const got = await p.waitForFunction(lr => { const H = window.__hb.host(); if(H.phase !== 'game' || !H.game) return 'end'; const g = H.game; if(g.picks){ for(const x of g.picks.list) if(x.who !== 'host') window.__hb.hh(x.who, { t:'pickans', r: g.picks.r, k: x.kind, v: x.opts[Math.floor(Math.random() * x.opts.length)] }); } return g.q && g.r !== lr && performance.now() > g.qAt ? 'q' : false; }, lastR, { timeout: 45000, polling: 150 }).then(h => h.jsonValue()).catch(() => 'stuck');
      if(got === 'end'){ ended = true; break; }
      ok(`N${N} 問題が止まらない（${rounds + 1}問目）`, got === 'q', got);
      if(got !== 'q') break;
      // 答える前の状態
      const pre = await p.evaluate(() => { const H = window.__hb.host(), g = H.game; const ps = [...H.players.values()].filter(x => !x.gone);
        return { r: g.r, ans: g.q.answer, n: g.q.choices.length, ps: ps.map(x => ({ id: x.id, hp: x.hp, alive: x.alive, rev: x.revived, revs: x.revives || 0 })), start: g.startN || null }; });
      ok(`N${N} 問題番号が1つずつ進む`, lastR < 0 || pre.r === lastR + 1, { lastR, r: pre.r });
      // みんなの答え（正解6割・まちがい3割・答えない少し。KO中の人もときどき答える）
      const plan = {};
      for(const x of pre.ps){
        const u = Math.random();
        if(!x.alive && (x.revs >= 1 || Math.random() < .4)) continue;
        if(u < .04 && x.id !== 'host') continue;
        const okk = u < .64; plan[x.id] = { c: okk ? pre.ans : (pre.ans + 1 + Math.floor(Math.random() * (pre.n - 1))) % pre.n, ms: 700 + Math.floor(Math.random() * 7000) };
      }
      await p.evaluate(({ plan, r }) => { const H = window.__hb; for(const [id, a] of Object.entries(plan)){ if(id === 'host') H.toHost({ t:'ans', r, c: a.c, ms: a.ms, k: 1 }); else H.hh(id, { t:'ans', r, c: a.c, ms: a.ms, k: 1 }); } }, { plan, r: pre.r });
      // 結果
      const res = await p.waitForFunction(r => { const g = window.__hb.host().game; return g && g.lastRes && g.lastRes.r === r ? g.lastRes : (window.__hb.host().phase !== 'game' ? { ended: true } : false); }, pre.r, { timeout: 40000, polling: 100 }).then(h => h.jsonValue()).catch(() => null);
      ok(`N${N} 結果が出る（${pre.r}問目）`, !!res);
      if(!res) break;
      if(res.ended){ ended = true; break; }
      await sleep(150);
      const post = await p.evaluate(() => [...window.__hb.host().players.values()].map(x => ({ id: x.id, hp: x.hp, alive: x.alive, rev: x.revived })));
      const P0 = Object.fromEntries(pre.ps.map(x => [x.id, x])), P1 = Object.fromEntries(post.map(x => [x.id, x]));
      const aliveBefore = pre.ps.filter(x => x.alive).map(x => x.id);
      const atk = (res.atk || []).map(a => a.id), rankIds = res.ranking.map(x => x.id);
      // 攻撃する人：正解した人の早い順に、人数で決まった数まで
      ok(`N${N} 攻撃する人数（${pre.r}問目）`, atk.length === Math.min(K, rankIds.length) && atk.every((id, i) => id === rankIds[i]), { K, atk, rankIds });
      // ランキングは生きていた人の正解だけ・早い順
      const want = Object.entries(plan).filter(([id, a]) => P0[id] && P0[id].alive && a.c === pre.ans).sort((x, y) => x[1].ms - y[1].ms).map(x => x[0]);
      ok(`N${N} 順位（正解した人の早い順）`, JSON.stringify(rankIds) === JSON.stringify(want), { rankIds, want });
      const taken = res.taken || {}, heal = res.heal || {}, evs = res.ab || [];
      // 攻撃する人はダメージを受けない
      ok(`N${N} 攻撃する人はダメージなし`, atk.every(id => !taken[id]), { atk, taken });
      // ダメージが入る：攻撃があって、まちがい・答えなしの人（防御・食いしばり・狙い撃ちのとき以外）
      if(atk.length && !res.snipe){
        for(const id of aliveBefore){
          if(atk.includes(id) || rankIds.includes(id)) continue;
          const special = evs.some(e => (e.id === id && (e.k === 'defense' || e.k === 'endurance')));
          if(!special) ok(`N${N} まちがえた人にダメージ`, (taken[id] || 0) > 0, { id, taken });
        }
        // 正解だけど遅い人は、まちがえた人より少ない（半分）
        const wrong = aliveBefore.filter(id => !rankIds.includes(id) && !evs.some(e => e.id === id && (e.k === 'defense' || e.k === 'endurance')) && taken[id]);
        const slow = rankIds.filter(id => !atk.includes(id) && !evs.some(e => e.id === id && (e.k === 'defense' || e.k === 'endurance')));
        if(wrong.length && slow.length){ const w = taken[wrong[0]]; for(const id of slow) ok(`N${N} 正解だけど遅い人は半分`, taken[id] > 0 && Math.abs(taken[id] - Math.min(CAP, Math.round(w / 2))) <= 1 || (w >= CAP && taken[id] <= w), { id, slow: taken[id], wrong: w }); }
      }
      ok(`N${N} 1回のダメージは${CAP}まで`, Object.values(taken).every(d => d <= CAP), taken);
      // ひとりだけ正解でもダメージは上がらない（倍率に1.5がかからない）
      if(res.solo) ok(`N${N} ひとりだけ正解でも倍率はふえない`, res.mult <= 1.3 * (res.final ? 2 : 1) + .01, { mult: res.mult, final: res.final });
      if(!atk.length) ok(`N${N} だれも正解しなければダメージなし`, Object.keys(taken).length === 0, taken);
      // HP の計算：前 − ダメージ ＋ 回復 ＝ 後（KO なら 0）
      for(const id of aliveBefore){
        const a = P0[id], z = P1[id]; if(!z) continue;
        const calc = a.hp - (taken[id] || 0) + (heal[id] || 0);
        if(z.alive) ok(`N${N} HP の計算（${pre.r}問目 ${id}）`, z.hp === calc && z.hp > 0, { before: a.hp, taken: taken[id], heal: heal[id], after: z.hp });
        else { ok(`N${N} KO は HP0 で`, z.hp === 0 && a.hp - (taken[id] || 0) <= 0, { before: a.hp, taken: taken[id] }); kos++; }
        // 復活した人：ダメージはふつうに受ける。攻撃する側なら +10（20まで）
        if(a.rev){
          if(atk.includes(id)){ reviveHeals++; ok(`N${N} 復活した人が攻撃する側 → HP+10（20まで）`, (heal[id] || 0) === Math.min(10, 20 - a.hp), { before: a.hp, heal: heal[id] }); }
          else if(!rankIds.includes(id) && atk.length && !res.snipe && !evs.some(e => e.id === id)){ reviveHits++; ok(`N${N} 復活した人もダメージを受ける`, (taken[id] || 0) > 0, { id, taken: taken[id] }); }
        }
      }
      if(res.revive){ revives++; ok(`N${N} 敗者復活は HP1`, P1[res.revive] && P1[res.revive].alive && P1[res.revive].hp === 1 && !P0[res.revive].alive && P0[res.revive].revs === 0, { pre: P0[res.revive], post: P1[res.revive] }); }
      // 生きている人数とホストの表示
      lastR = pre.r; rounds++; totalRounds++;
    }
    const fin = await p.evaluate(() => ({ phase: window.__hb.host().phase, alive: [...window.__hb.host().players.values()].filter(x => x.alive).length }));
    const endScr = await p.waitForSelector('#s-end:not([hidden])', { timeout: 30000 }).then(() => true).catch(() => false);
    ok(`N${N} 最後の1人になって結果画面へ（${rounds}問）`, ended && endScr && fin.alive <= 1, { ended, endScr, fin, rounds });
    ok(`N${N} エラーなし`, !errs.length, errs.slice(0, 3));
    console.log(`N=${N} game${gi + 1}: ${rounds}問 で終了`);
    await c.close();
  }
  console.log(`合計 ${totalRounds}問 / 敗者復活 ${revives}回 / 復活後に攻撃して回復 ${reviveHeals}回 / 復活後にダメージ ${reviveHits}回 / KO ${kos}回`);
  console.log(F ? `${F} FAILED（${P_} pass）` : `ALL PASS（${P_} checks）`);
  await b.close();
})();
