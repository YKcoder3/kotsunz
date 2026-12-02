// キャラ v2 の12能力（ホストの判定と画面）を、答えを決めて確かめる
const { chromium, devices } = require('playwright'); const path = require('path'); const NM = path.join(__dirname, 'node_modules');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt' + (process.env.UI ? '&ui=' + process.env.UI : '');
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, v, x) => { if(!v) fails++; console.log((v ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
const pw = ms => 8 * 1.8 * (1 + .5 * Math.max(0, 1 - ms / 10000));   // いつもの1位の攻撃（今までと同じ式）
let b, ctx; const ONLY = +(process.env.ONLY || 0); const run = n => !ONLY || ONLY === n;
async function game(fighters, N){
  const c = await b.newContext({ ...devices['iPhone 13'] });
  await c.route('https://unpkg.com/**', r => r.fulfill({ path: path.join(NM, 'mqtt/dist/mqtt.min.js'), contentType:'application/javascript' }));
  await c.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: path.join(NM, 'qrcode-generator/qrcode.js'), contentType:'application/javascript' }));
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(BASE); await p.evaluate(() => window.__hb.quickLogin('ほすと')); await p.goto(BASE); await sleep(500);
  await p.$eval('#b-friend', x => x.click()); await sleep(200); await p.click('#b-create'); await p.waitForSelector('#s-lobby:not([hidden])');
  await p.evaluate(([F, N]) => { const H = window.__hb, h = H.host();
    for(let i = 1; i < N; i++){ const f = F['g' + i] || { cid: '004_mogu', st: 1 }; H.hh('g' + i, { t:'hello', name: 'ゲスト' + i, deviceId: 'd' + i, fighter: { kind: 'k', id: 'f' + i, cid: f.cid, st: f.st, lv: 1 } }); }
    const hf = F.host || { cid: '004_mogu', st: 1 }; h.players.get('host').fighter = { kind: 'k', id: 'hf', cid: hf.cid, st: hf.st, lv: 1 };
    const ps = [...h.players.values()]; for(const pl of ps) for(const q of ps) if(q !== pl) pl.bumps.add(q.id);
    h.count = 15; h.gmode = 'all';
  }, [fighters, N]);
  await p.evaluate(() => { const b = document.getElementById('b-start'); b.hidden = false; b.disabled = false; b.click(); });
  await p.waitForSelector('#s-game:not([hidden])');
  p.ctx = c; return p;
}
const H = (p, f, a) => p.evaluate(f, a);
async function play(p, plan, opt = {}){
  await p.waitForFunction(() => { const g = window.__hb.host().game; return g && g.q && performance.now() > g.qAt; }, null, { timeout: 30000 });
  const r = await H(p, () => window.__hb.host().game.r);
  if(opt.before) await opt.before(r);
  await p.evaluate(plan => { const Hb = window.__hb, g = Hb.host().game; for(const [id, [okk, ms]] of Object.entries(plan)){ const c = okk === 1 ? g.q.answer : okk === 0 ? (g.q.answer + 1) % 4 : okk; Hb.hh(id, { t:'ans', r: g.r, c, ms }); } }, plan);
  if(opt.after) await opt.after(r);
  await p.waitForFunction(r => { const g = window.__hb.host().game; return !g || (g.lastRes && g.lastRes.r === r); }, r, { timeout: 30000 });
  const R = await H(p, () => { const g = window.__hb.host().game; return g ? g.lastRes : null; }); if(process.env.V) console.log('  r', r, R && JSON.stringify({ tk: R.taken, hp: R.hp, ab: R.ab, rk: R.ranking }));
  // 最下位のジャンルえらびはすぐ答えて次へ
  await p.waitForFunction(r => { const g = window.__hb.host().game; return !g || g.picks || (g.q && g.r > r); }, r, { timeout: 15000 });
  await p.evaluate(() => { const Hb = window.__hb, g = Hb.host().game; if(g && g.picks) for(const x of g.picks.list) Hb.hh(x.who, { t:'pickans', r: g.picks.r, k: 'genre', v: x.opts[0] }); });
  return R;
}
const st = (p, id) => H(p, id => { const x = window.__hb.host().players.get(id); return { cs: x.cs, ts: x.ts, hp: x.hp, max: x.max, ab: x.ab && { chC: x.ab.chC, chT: x.ab.chT, used: x.ab.used, pend: x.ab.pend, shield: x.ab.shield, endured: x.ab.endured } }; }, id);
const setHp = (p, id, hp) => H(p, ([id, hp]) => { window.__hb.host().players.get(id).hp = hp; }, [id, hp]);
const evOf = (R, k, id) => (R.ab || []).find(e => e.k === k && (!id || e.id === id));

(async () => {
  b = await chromium.launch();
  // 0) マスター
  if(run(0)) { const p = await game({}, 2);
    const m = await H(p, () => window.__hb.master()); ok('マスター：50系列・150形態・検査OK', m.kids === 50 && m.forms === 150 && !m.bad.length, m);
    await p.ctx.close(); }

  // 1) 連続正解と連続上位正解（6人：1位→2位→4位→1位→2位→まちがい）
  if(run(1)) { const p = await game({}, 6); const out = [];
    const order = [[1, 2, 4], [2, 1, 4], [4, 1, 2], [1, 2, 4], [2, 1, 4]];   // g1 の順位
    for(let k = 0; k < 6; k++){
      const plan = {}; const ids = ['host', 'g1', 'g2', 'g3', 'g4', 'g5'];
      if(k < 5){ const rk = order[k][0]; const others = ['host', 'g2', 'g3', 'g4', 'g5']; let t = 1000;
        const seq = []; for(let i = 1; i <= 6; i++) seq.push(i === rk ? 'g1' : others.shift());
        seq.forEach((id, i) => { plan[id] = [i < 4 ? 1 : 0, 1000 + i * 300]; }); }
      else ids.forEach((id, i) => { plan[id] = [id === 'g1' ? 0 : 1, 1000 + i * 300]; });
      await play(p, plan); const s = await st(p, 'g1'); out.push([s.cs, s.ts]);
    }
    ok('6人の例：連続正解 1,2,3,4,5,0／連続上位 1,2,0,1,2,0', JSON.stringify(out.map(x => x[0])) === '[1,2,3,4,5,0]' && JSON.stringify(out.map(x => x[1])) === '[1,2,0,1,2,0]', out);
    ok('エラーなし（6人）', !p.errs.length, p.errs.slice(0, 2));
    await p.ctx.close(); }

  // 2) 連続上位正解ダメージアップ S3：2連続+6%・3連続+12%。順位外の正解で解除
  if(run(2)) { const p = await game({ host: { cid: '002_zuban', st: 3 } }, 2);
    const plan = { host: [1, 1000], g1: [0, 1000] };
    let R = await play(p, plan); ok('streak_damage：1問目は能力なし', R.taken.g1 === Math.round(pw(1000)) && !evOf(R, 'streak_damage'), R.taken);
    R = await play(p, plan); ok('streak_damage S3：2連続で+6%', R.taken.g1 === Math.min(60, Math.round(pw(1000) * 1.15 * 1.06)) && !!evOf(R, 'streak_damage'), { t: R.taken.g1, want: Math.round(pw(1000) * 1.15 * 1.06) });
    R = await play(p, plan); ok('streak_damage S3：3連続で+12%', R.taken.g1 === Math.min(60, Math.round(pw(1000) * 1.3 * 1.12)), { t: R.taken.g1, want: Math.round(pw(1000) * 1.3 * 1.12) });
    R = await play(p, { host: [1, 3000], g1: [1, 1000] }); ok('上位をのがすと解除（g1が1位）', !evOf(R, 'streak_damage') && (await st(p, 'host')).ts === 0);
    await p.ctx.close(); }

  // 3) 基礎攻撃力アップ S3（2連続正解から+5%。攻撃権がない正解でも続く）
  if(run(3)) { const p = await game({ host: { cid: '003_pikoru', st: 3 } }, 2);
    let R = await play(p, { host: [1, 1000], g1: [0, 1000] }); ok('attack_boost：1問目は能力なし', !evOf(R, 'attack_boost'));
    R = await play(p, { host: [1, 3000], g1: [1, 1000] }); ok('attack_boost：2問目は2位の正解（攻撃しない）', !R.taken.g1 && (await st(p, 'host')).cs === 2);
    R = await play(p, { host: [1, 1000], g1: [0, 1000] }); ok('attack_boost S3：3連続正解で攻撃+5%（順位外の正解でも続いた）', R.taken.g1 === Math.round(pw(1000) * 1.05) && !!evOf(R, 'attack_boost'), { t: R.taken.g1, want: Math.round(pw(1000) * 1.05) });
    await p.ctx.close(); }

  // 4) 火事場の底力 S3（HP20%以下で+10%）
  if(run(4)) { const p = await game({ host: { cid: '012_tafuru', st: 3 } }, 2);
    let R = await play(p, { host: [1, 1000], g1: [0, 1000] }); ok('last_stand：HPが多いときはなし', !evOf(R, 'last_stand'));
    await setHp(p, 'host', 20);
    R = await play(p, { host: [1, 1000], g1: [0, 1000] }); ok('last_stand S3：HP20以下で+10%', R.taken.g1 === Math.round(pw(1000) * 1.15 * 1.1) && !!evOf(R, 'last_stand'), { t: R.taken.g1, want: Math.round(pw(1000) * 1.15 * 1.1) });
    await setHp(p, 'host', 21);
    R = await play(p, { host: [1, 1000], g1: [0, 1000] }); ok('last_stand：HP20%をこえると解除', !evOf(R, 'last_stand'));
    await p.ctx.close(); }

  // 5) 連続正解回復 S3（3連続で最大HPの5%。最大HPはこえない）
  if(run(5)) { const p = await game({ host: { cid: '004_mogu', st: 3 } }, 2);
    await setHp(p, 'host', 50);
    for(let i = 0; i < 2; i++) await play(p, { host: [1, 3000], g1: [1, 1000] });
    let hpb = (await st(p, 'host')).hp;
    let R = await play(p, { host: [1, 3000], g1: [1, 1000] });
    ok('streak_heal S3：3連続正解で5回復', R.heal.host === 5 && R.hp.host === hpb - (R.taken.host || 0) + 5, { heal: R.heal, hp: R.hp.host, hpb, tk: R.taken.host });
    await setHp(p, 'host', 98);
    for(let i = 0; i < 2; i++) await play(p, { host: [1, 1000], g1: [0, 1000] });
    R = await play(p, { host: [1, 1000], g1: [0, 1000] }); ok('streak_heal：最大HPをこえない', R.hp.host === 100 && R.heal.host === 2, { hp: R.hp.host, heal: R.heal });
    await p.ctx.close(); }

  // 6) 防御 S3（3連続正解のあと、次の問題からの最初の攻撃を20%へらす。1回で消える・重ならない）
  if(run(6)) { const p = await game({ g1: { cid: '015_bibiru', st: 3 } }, 2);
    for(let i = 0; i < 3; i++) await play(p, { host: [1, 1000], g1: [1, 3000] });
    const s = await st(p, 'g1'); ok('defense：3連続正解で防御の準備', !!s.ab.shield && s.ab.shield.rate === 0.2, s.ab);
    let R = await play(p, { host: [1, 1000], g1: [0, 1000] });
    const full = Math.min(60, Math.round(pw(1000) * 1.3));
    ok('defense S3：次の攻撃を20%へらす', R.taken.g1 === Math.round(full * 0.8) && !!evOf(R, 'defense', 'g1'), { t: R.taken.g1, want: Math.round(full * 0.8) });
    R = await play(p, { host: [1, 1000], g1: [0, 1000] }); ok('defense：1回使うと消える', R.taken.g1 === Math.min(60, Math.round(pw(1000) * 1.3)), R.taken.g1);
    await p.ctx.close(); }

  // 7) 食いしばり（S1はHP1、S2は最大HPの2%。1試合1回）
  if(run(7)) for(const [stg, keep] of [[1, 1], [2, 2]]){
    const p = await game({ g1: { cid: '009_nemurii', st: stg } }, 2);
    await setHp(p, 'g1', 5);
    let R = await play(p, { host: [1, 1000], g1: [0, 1000] }); ok('endurance S' + stg + '：KOされる攻撃をHP' + keep + 'で耐える', R.hp.g1 === keep && !R.out.includes('g1') && !!evOf(R, 'endurance', 'g1'), { hp: R.hp.g1, out: R.out });
    R = await play(p, { host: [1, 1000], g1: [0, 1000] }); ok('endurance：2回目は耐えない（1試合1回）', R.out.includes('g1'), R.out);
    await p.ctx.close();
  }

  // 8) 選択肢削減 S3（2連続上位で、次の1問のまちがいが1つ消える。正解は残る）
  if(run(8)) { const p = await game({ host: { cid: '001_kotsu', st: 3 } }, 2);
    for(let i = 0; i < 2; i++) await play(p, { host: [1, 1000], g1: [0, 1000] });
    await p.waitForFunction(() => { const g = window.__hb.host().game; return g && g.q && performance.now() > g.qAt + 300; }, null, { timeout: 30000 });
    const cut = await H(p, () => { const g = window.__hb.host().game; return { cut: g.cut.host, ans: g.q.answer, ui: window.__hb.view().game.cutI, hidden: [...document.querySelectorAll('#g-choices button')].map(x => x.classList.contains('cut')) }; });
    ok('reduce_choices：自分にだけ消す選択肢がとどき、正解は消えない', cut.cut != null && cut.cut !== cut.ans && cut.ui === cut.cut && cut.hidden[cut.cut] && !cut.hidden[cut.ans], cut);
    await p.screenshot({ path: '/home/claude/report/c2-cut.png' });
    await p.ctx.close(); }

  // 9) カンニング S3（答えた相手1人の答えを見る。正誤は出ない）
  if(run(9)) { const p = await game({ host: { cid: '005_shiburi', st: 3 } }, 3);
    for(let i = 0; i < 2; i++) await play(p, { host: [1, 1000], g1: [0, 1000], g2: [0, 1000] });
    for(const id of ['g1', 'g2']) await setHp(p, id, 100);
    const R = await play(p, { g1: [2, 900] }, { after: async () => {
      await sleep(400);
      const before = await H(p, () => { const b = document.querySelector('#g-card .abbtn'); return b ? { dis: b.disabled } : null; });
      await p.evaluate(() => document.querySelector('#g-card .abbtn').click()); await sleep(500);
      const pk = await H(p, () => { const m = document.querySelector('#g-choices .peekmark'); const bs = [...document.querySelectorAll('#g-choices button')]; return m ? { idx: bs.findIndex(x => x.contains(m)), text: m.textContent, ok: bs.some(x => x.classList.contains('correct')) } : null; });
      ok('peek_answer：答えた人がいるとボタンが押せる', before && !before.dis, before);
      ok('peek_answer：ゲスト1の答え（3番目）に印。正誤は出ない', pk && pk.idx === 2 && pk.text.includes('ゲスト1') && !pk.ok, pk);
      await p.screenshot({ path: '/home/claude/report/c2-peek.png' });
      await p.evaluate(() => { const Hb = window.__hb, g = Hb.host().game; Hb.hh('host', { t:'ans', r: g.r, c: g.q.answer, ms: 2000 }); Hb.hh('g2', { t:'ans', r: g.r, c: (g.q.answer + 1) % 4, ms: 2000 }); });
    } });
    await p.waitForFunction(() => { const g = window.__hb.host().game; return !g || g.q; }, null, { timeout: 15000 });
    const nx = await H(p, () => { const g = window.__hb.host().game; return g ? { peek: g.lastQ.peek, r: g.r } : { ended: true, end: window.__hb.host().lastEnd && window.__hb.host().lastEnd.ranking.map(x => [x.id, x.hp]) }; });
    ok('peek_answer：次の問題へ持ちこさない', nx.peek && !nx.peek.includes('host'), nx);
    await p.ctx.close(); }

  // 10) セカンドチャンス S3（2連続正解で、次の1問はまちがえても1回答えなおせる。答えなおしの正解は先に正解した人より下）
  if(run(10)) { const p = await game({ host: { cid: '007_pippii', st: 3 } }, 2);
    for(let i = 0; i < 2; i++) await play(p, { host: [1, 1000], g1: [0, 1000] });
    const R = await play(p, {}, { after: async () => {
      await p.evaluate(() => { const Hb = window.__hb, g = Hb.host().game; Hb.hh('host', { t:'ans', r: g.r, c: (g.q.answer + 1) % 4, ms: 500 }); });
      await sleep(400);
      const ui = await H(p, () => ({ stat: document.getElementById('g-stat').textContent, en: [...document.querySelectorAll('#g-choices button')].filter(x => !x.disabled).length, correctShown: !!document.querySelector('#g-choices .correct') }));
      ok('second_chance：まちがえると正解は出さずに、もう1回押せる', /セカンドチャンス/.test(ui.stat) && ui.en === 3 && !ui.correctShown, ui);
      await p.evaluate(() => { const Hb = window.__hb, g = Hb.host().game; Hb.hh('g1', { t:'ans', r: g.r, c: g.q.answer, ms: 3000 }); Hb.hh('host', { t:'ans', r: g.r, c: g.q.answer, ms: 1200, k: 2 }); });
    } });
    ok('second_chance：答えなおしの正解は、先に正解した人より下の順位', R.ranking[0].id === 'g1' && R.ranking[1].id === 'host' && R.ranking[1].re === 1, R.ranking);
    await p.ctx.close(); }

  // 11) 狙い撃ち S1（3連続上位で、その問題で1位なら相手を1人えらぶ。合計はふやさない）
  if(run(11)) { const p = await game({ host: { cid: '044_arcano', st: 1 } }, 4);
    const plan = { host: [1, 1000], g1: [0, 1000], g2: [0, 1000], g3: [0, 1000] };
    for(let i = 0; i < 2; i++) await play(p, plan);
    for(const id of ['g1', 'g2', 'g3']) await setHp(p, id, 100);
    let t0 = 0;
    const R = await play(p, plan, { after: async () => {
      await p.waitForFunction(() => document.querySelectorAll('#g-roster .rs.tpick').length === 3, null, { timeout: 8000 });
      t0 = Date.now();
      await p.screenshot({ path: '/home/claude/report/c2-tsel.png' });
      await p.evaluate(() => [...document.querySelectorAll('#g-roster .rs.tpick')].find(x => x.dataset.id === 'g2').click());
      await p.waitForFunction(() => { const g = window.__hb.host().game; return g && g.lastRes && g.lastRes.snipe; }, null, { timeout: 8000 }); t0 = Date.now() - t0;
    } });
    const each = Math.min(60, Math.round(pw(1000) * 1.3));
    ok('target_attack：えらんだ1人だけにダメージ（合計は同じ・上限60）', Object.keys(R.taken).join() === 'g2' && R.taken.g2 === Math.min(60, each * 3) && R.snipe === 'g2', { taken: R.taken, each });
    ok('target_attack：えらんだらすぐ答え合わせへ（3秒待たない）', t0 < 1200, t0);
    ok('target_attack：1試合1回だけ（使ったしるし）', (await st(p, 'host')).ab.used === true);
    await p.ctx.close(); }

  // 12) 選択肢増加 S3（2連続上位で、えらんだ相手の次の問題が5択）・時間切れは妨害なし
  if(run(12)) { const p = await game({ host: { cid: '045_luminoa', st: 3 } }, 3);
    const plan = { host: [1, 1000], g1: [0, 1000], g2: [0, 1000] };
    await play(p, plan);
    let t0 = Date.now();
    let el = 0;
    let R = await play(p, plan, { after: async () => { await p.waitForFunction(() => document.querySelectorAll('#g-roster .rs.tpick').length === 2, null, { timeout: 8000 }); t0 = Date.now(); await p.waitForFunction(() => { const g = window.__hb.host().game; return g && !g.tsel && g.lastRes && g.lastRes.r === g.r; }, null, { timeout: 8000 }); el = Date.now() - t0; } });
    ok('increase_choices：だれもえらばないと3秒でしめきり・妨害なし', el >= 2800 && el < 4800 && !(R.ab || []).some(e => e.k === 'increase_choices'), el);
    await p.waitForFunction(() => { const g = window.__hb.host().game; return g && g.q; }, null, { timeout: 15000 });
    ok('increase_choices：時間切れでも使ったことになる（1試合1回）', (await st(p, 'host')).ab.used === true);
    await p.ctx.close(); }
  if(run(12)) { const p = await game({ host: { cid: '045_luminoa', st: 3 } }, 3);
    const plan = { host: [1, 1000], g1: [0, 1000], g2: [0, 1000] };
    await play(p, plan);
    await play(p, plan, { after: async () => { await p.waitForFunction(() => document.querySelectorAll('#g-roster .rs.tpick').length === 2, null, { timeout: 8000 }); await p.evaluate(() => [...document.querySelectorAll('#g-roster .rs.tpick')].find(x => x.dataset.id === 'g1').click()); } });
    await p.waitForFunction(() => { const g = window.__hb.host().game; return g && g.q && g.r >= 2; }, null, { timeout: 15000 });
    const q = await H(p, () => { const L = window.__hb.host().game.lastQ; return { ex: L.extra, n: L.choices.length }; });
    ok('increase_choices：えらんだ相手（ゲスト1）だけ次の問題が5択', !!q.ex.g1 && !q.ex.g2 && !q.ex.host && q.n === 4, q);
    await p.ctx.close(); }

  // 13) 回答封印（校長だけ）S1 0.5秒・S3 1.0秒。読めるが押せない。制限時間はのびない
  if(run(13)) for(const [stg, want] of [[1, 500], [3, 1000]]){
    const p = await game({ host: { cid: '050_sunprince', st: stg } }, 3);
    const plan = { host: [1, 1000], g1: [0, 1000], g2: [0, 1000] };
    for(let i = 0; i < 2; i++) await play(p, plan);
    for(const id of ['g1', 'g2']) await setHp(p, id, 100);
    await play(p, plan, { after: async () => { await p.waitForFunction(() => document.querySelectorAll('#g-roster .rs.tpick').length === 2, null, { timeout: 8000 }); await p.evaluate(() => [...document.querySelectorAll('#g-roster .rs.tpick')].find(x => x.dataset.id === 'g2').click()); } });
    await p.waitForFunction(() => { const g = window.__hb.host().game; return g && g.q && g.r >= 3; }, null, { timeout: 15000 });
    const q = await H(p, () => { const L = window.__hb.host().game.lastQ; return { lock: L.lock, lim: L.limit.g2 }; });
    ok('answer_seal S' + stg + '：えらんだ相手を' + want / 1000 + '秒封印（制限時間はそのまま）', q.lock.g2 === want && !q.lock.g1 && q.lim === 10000, q);
    await p.ctx.close();
  }

  // 14) 1対1：対象えらびの画面を出さずに自動で相手
  if(run(14)) { const p = await game({ host: { cid: '045_luminoa', st: 3 } }, 2);
    const plan = { host: [1, 1000], g1: [0, 1000] };
    await play(p, plan);
    let saw = false;
    const R = await play(p, plan, { after: async () => { for(let i = 0; i < 10; i++){ if(await H(p, () => !!document.querySelector('#g-roster .rs.tpick') || !!window.__hb.host().game.tsel)) saw = true; await sleep(100); } } });
    const ne = await H(p, () => JSON.stringify(window.__hb.host().game.nextExtra));
    await p.waitForFunction(r => { const g = window.__hb.host().game; return g && g.q && g.r > r; }, R.r, { timeout: 15000 });
    const q = await H(p, () => window.__hb.host().game.lastQ.extra);
    ok('1対1：選択画面なしで相手に効く', saw === false && !!q.g1, { saw, q, ne, ev: R.ab });
    await p.ctx.close(); }

  // 15) 複数人が同時に対象選択 → 並行（5人で1位・2位が選択肢増加）
  if(run(15)) { const p = await game({ host: { cid: '045_luminoa', st: 3 }, g1: { cid: '047_mealne', st: 3 } }, 5);
    const plan = { host: [1, 1000], g1: [1, 1500], g2: [0, 1000], g3: [0, 1000], g4: [0, 1000] };
    await play(p, plan);
    let n = 0, t0 = Date.now();
    let el = 0;
    await play(p, plan, { after: async () => { await p.waitForFunction(() => { const g = window.__hb.host().game; return g && g.tsel; }, null, { timeout: 8000 }); n = await H(p, () => window.__hb.host().game.tsel.list.length); t0 = Date.now(); await p.waitForFunction(() => { const g = window.__hb.host().game; return g && !g.tsel; }, null, { timeout: 8000 }); el = Date.now() - t0; } });
    ok('2人の対象選択はいっしょに（合わせて最大3秒ちょっと）', n === 2 && el < 3700, { n, el });
    await p.ctx.close(); }

  console.log(fails ? 'FAILS ' + fails : 'ALL PASS');
  await b.close();
})();
