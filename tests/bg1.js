// ホストが部屋をつくってから LINE などに切りかえた（通信が止まった）あいだに、家族がコードで入ろうとする
//   → 「部屋がありません」にならず、ホストがもどったらそのまま入れる
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8082/index.html?debug=1&notitle=1&broker=ws://127.0.0.1:9001/mqtt';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let F = 0;
const ok = (n, c, x) => { if(!c) F++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const mk = async name => { const c = await b.newContext({ ...devices['iPhone 13'] });
    // つないだ通信を記録しておく（ホストの「通信が止まる」を起こすため）
    await c.addInitScript(() => { let real; window.__cls = []; Object.defineProperty(window, 'mqtt', { configurable: true, get(){ return real; }, set(v){ real = Object.assign({}, v, { connect: (...a) => { const cl = v.connect(...a); window.__cls.push(cl); return cl; } }); } }); });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.goto(BASE); await p.evaluate(n => window.__hb.quickLogin(n), name); await p.goto(BASE); await sleep(700); return p; };
  const A = await mk('おとうさん'), B = await mk('むすこ');
  await A.$eval('#b-friend', x => x.click()); await sleep(200); await A.click('#b-create'); await A.waitForSelector('#s-lobby:not([hidden])');
  const code = await A.evaluate(() => document.getElementById('iv-code').textContent.trim());
  await sleep(800);
  // ホストがアプリを切りかえる：通信が急に切れて、つなぎ直しもしない（iPhoneが止めている状態）
  await A.evaluate(() => { for(const c of window.__cls){ c.options.reconnectPeriod = 0; try{ c.stream.destroy(); }catch(e){} } });
  await sleep(3000);
  // 家族がコードを入れる
  await B.$eval('#b-friend', x => x.click()); await sleep(300);
  await B.fill('#code', code); await B.evaluate(() => document.getElementById('b-join').click());
  await sleep(9000);
  const st = await B.evaluate(() => ({ scr: document.body.dataset.scr, msg: document.getElementById('home-status').textContent }));
  console.log('ホストが裏のとき', JSON.stringify(st));
  ok('「部屋が見つかりません」にならず、ホストを待つ', !/見つかりません/.test(st.msg) && /待っています/.test(st.msg), st);
  // ホストがコツンズにもどる
  await A.evaluate(() => { for(const c of window.__cls){ if(!c.connected && !c.disconnecting){ c.options.reconnectPeriod = 1500; try{ c.reconnect(); }catch(e){} } } });
  const joined = await B.waitForSelector('#s-lobby:not([hidden])', { timeout: 20000 }).then(() => true).catch(() => false);
  ok('ホストがもどったら、そのままロビーに入れる', joined);
  if(joined) ok('ロビーに2人', await A.waitForFunction(() => document.getElementById('l-count').textContent.startsWith('2'), null, { timeout: 10000 }).then(() => true).catch(() => false));
  // ホストが部屋を出たら、目印は消える（あとから同じコードで入ろうとしても入れない）
  await A.evaluate(() => { const x = document.getElementById('b-leave'); if(x) x.click(); }); await sleep(1500);
  const C = await mk('むすめ');
  await C.$eval('#b-friend', x => x.click()); await sleep(300); await C.fill('#code', code); await C.evaluate(() => document.getElementById('b-join').click());
  await sleep(8000);
  const st2 = await C.evaluate(() => document.getElementById('home-status').textContent);
  ok('部屋を閉じたあとは「見つかりません」', /見つかりません/.test(st2), st2);
  for(const p of [A, B, C]) ok('エラーなし', !p.errs.length, p.errs);
  await b.close(); console.log(F ? F + ' FAILED' : 'ALL PASS'); process.exit(F ? 1 : 0);
})();
