// コツンズカメラ：動画モード（録画・カメラ切りかえ・保存・30秒で自動停止）
const { chromium, devices } = require('playwright');
const BASE = 'http://127.0.0.1:8082/selfie.html'; const O = (process.env.OUT || '/tmp/') + 'vid-';
const sleep = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, v, x) => { if(!v) fails++; console.log((v ? 'PASS ' : 'FAIL ') + n, x === undefined ? '' : JSON.stringify(x)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  for(const dev of (process.env.DEVS || 'iPhone 13,iPhone 13 landscape').split(',')){
    const c = await b.newContext({ ...devices[dev], permissions: ['camera', 'microphone'], acceptDownloads: true });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE); await p.waitForFunction(() => document.getElementById('video').videoWidth > 0, null, { timeout: 15000 }); await sleep(500);
    await p.click('#mdV'); await sleep(600);
    const st = await p.evaluate(() => ({ cv: !document.getElementById('vcv').classList.contains('hidden'), shots: document.getElementById('shotsT').classList.contains('hidden'), logoT: !document.getElementById('vlogoT').classList.contains('hidden'), pick: document.getElementById('pickBtn').classList.contains('hidden'), w: document.getElementById('vcv').width, h: document.getElementById('vcv').height }));
    ok(dev + '：動画モードに切りかわる（プレビュー・ロゴ切りかえ）', st.cv && st.shots && st.logoT && st.pick && st.w > 0 && st.w % 2 === 0 && st.h % 2 === 0, st);
    await p.screenshot({ path: O + dev.replace(/ /g, '_') + '-mode.png' });
    await p.click('#shutter'); await sleep(1500);
    const r1 = await p.evaluate(() => ({ rec: document.getElementById('shutter').classList.contains('rec'), pill: !document.getElementById('recPill').classList.contains('hidden'), t: document.getElementById('recT').textContent, md: document.getElementById('mdP').disabled }));
    ok(dev + '：録画中の表示（赤い時間・止めるボタン）', r1.rec && r1.pill && /^0:0[1-2]$/.test(r1.t) && r1.md, r1);
    await p.screenshot({ path: O + dev.replace(/ /g, '_') + '-rec.png' });
    await p.click('#flip'); await sleep(1200);   // 録画中にカメラ切りかえ
    ok(dev + '：録画中にカメラを切りかえても続く', await p.evaluate(() => document.getElementById('shutter').classList.contains('rec')));
    await p.click('#shutter'); await p.waitForSelector('#saved:not(.hidden)', { timeout: 8000 });
    await sleep(800);
    const sv = await p.evaluate(() => { const v = document.getElementById('savedVid'); return { vis: !v.classList.contains('hidden'), img: document.getElementById('savedImg').classList.contains('hidden'), src: v.src.startsWith('blob:'), dur: v.duration, vw: v.videoWidth, btn: document.getElementById('savedShare').textContent, tip: document.getElementById('savedTip').textContent }; });
    ok(dev + '：とった動画が見られる', sv.vis && sv.img && sv.src && sv.vw > 0, sv);
    await p.screenshot({ path: O + dev.replace(/ /g, '_') + '-saved.png' });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.click('#savedShare')]);
    let size = 0, name = ''; if(dl){ name = dl.suggestedFilename(); const f = await dl.path(); size = require('fs').statSync(f).size; require('fs').copyFileSync(f, O + 'out.' + name.split('.').pop()); }
    ok(dev + '：保存するとファイルになる', /^KOTSUNZ_.*\.(mp4|webm)$/.test(name) && size > 20000, { name, size });
    await p.click('#savedClose'); await sleep(300);
    // ロゴなしで、写真モードにもどれる
    await p.click('#vl0'); await p.click('#mdP'); await sleep(300);
    ok(dev + '：写真モードにもどる', await p.evaluate(() => document.getElementById('vcv').classList.contains('hidden') && !document.getElementById('shotsT').classList.contains('hidden') && !document.getElementById('shutter').classList.contains('vid')));
    if(dev === 'iPhone 13'){
      // 30秒で自動で止まる
      await p.click('#mdV'); await sleep(300); await p.click('#shutter');
      await p.waitForSelector('#saved:not(.hidden)', { timeout: 40000 }); await sleep(800);
      const d = await p.evaluate(() => ({ t: document.getElementById('recT').textContent, vw: document.getElementById('savedVid').videoWidth }));
      ok('30秒で自動で止まる', d.t === '0:30' && d.vw > 0, d);
      await p.click('#savedClose');
      // 写真はいつもどおり
      await p.click('#mdP'); await p.click('#m1'); await sleep(300); await p.click('#shutter'); await p.waitForSelector('#scrEdit:not(.hidden)', { timeout: 8000 });
      ok('写真モードの撮影はいつもどおり', true);
    }
    ok(dev + '：エラーなし', !errs.length, errs.slice(0, 3));
    await c.close();
  }
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); await b.close();
})();
