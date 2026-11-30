/* コツンズ ワールド表示（?ui=world でオン、?ui=classic で元にもどす）
   見た目だけを変える。ゲームのルール・通信・保存にはさわらない。
   ボタンはすべて今までのボタン（b-friend など）を押すだけ。 */
(function(){
  "use strict";
  const root = document.documentElement;
  if(!root.classList.contains("world")) return;
  const $ = id => document.getElementById(id);
  const API = () => window.KZ_API || null;
  const IMG = "assets/world/art/", V = "?v=W1";
  const el = (t, c, x) => { const e = document.createElement(t); if(c) e.className = c; if(x != null) e.textContent = x; return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const reduce = (() => { try{ return matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){ return false; } })();

  // ---------------- アイコン（自作のSVG） ----------------
  const SVG = {
    sword: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 4l12 12-2 2L4 6V4zM26 4v2L14 18l-2-2L24 4z" fill="#fff3cf" stroke="#5a3a10" stroke-width="1.2" stroke-linejoin="round"/><path d="M9 19l4 4-3 3-1-1-3 3-2-2 3-3-1-1zM23 19l-4 4 3 3 1-1 3 3 2-2-3-3 1-1z" fill="#e8b74a" stroke="#5a3a10" stroke-width="1.2" stroke-linejoin="round"/></svg>',
    flask: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 4h8v2h-1v7l7 11a3 3 0 0 1-2.6 4.5H8.6A3 3 0 0 1 6 24l7-11V6h-1z" fill="#fff3cf" stroke="#5a3a10" stroke-width="1.2" stroke-linejoin="round"/><path d="M9 21h14l2 3.4a1.5 1.5 0 0 1-1.3 2.1H8.3A1.5 1.5 0 0 1 7 24.4z" fill="#5fb4ff"/><circle cx="15" cy="17" r="1.4" fill="#5fb4ff"/><circle cx="18" cy="14" r="1" fill="#5fb4ff"/></svg>',
    book: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 8c-3-2-7-2.5-11-2v18c4-.5 8 0 11 2 3-2 7-2.5 11-2V6c-4-.5-8 0-11 2z" fill="#fff3cf" stroke="#5a3a10" stroke-width="1.2" stroke-linejoin="round"/><path d="M16 8v18" stroke="#5a3a10" stroke-width="1.2"/><path d="M8 11c2-.3 4 0 6 .8M8 15c2-.3 4 0 6 .8M18 11.8c2-.8 4-1.1 6-.8M18 15.8c2-.8 4-1.1 6-.8" stroke="#c99a3c" stroke-width="1.2" fill="none"/></svg>',
    gem: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 6h14l5 7-12 14L4 13z" fill="#c9a8ff" stroke="#3b2378" stroke-width="1.2" stroke-linejoin="round"/><path d="M4 13h24M12 6l-3 7 7 14 7-14-3-7M9 13l7-7 7 7" stroke="#3b2378" stroke-width="1" fill="none"/><path d="M11 8l-2 4h4z" fill="#fff" opacity=".8"/></svg>',
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    friends: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm8 0a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7zM1 20c0-3.9 3.1-7 7-7s7 3.1 7 7v1H1zm15.5-6.9c3.6.3 6.5 2.9 6.5 6.4V21h-6v-1c0-2.6-1-5-2.6-6.6.7-.2 1.4-.3 2.1-.3z"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h4v3a5 5 0 0 1-4.6 5A5 5 0 0 1 13 16v2h3v3H8v-3h3v-2a5 5 0 0 1-3.4-3A5 5 0 0 1 3 8V5h4zm0 4H5v1a3 3 0 0 0 2 2.8zm10 0v3.8A3 3 0 0 0 19 8V7z"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l1.6 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.4zm3 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 2.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 2h3.4l.5 2.6 1.8.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.8 2.6.5v3.4l-2.6.5-.8 1.8 1.5 2.2-2.4 2.4-2.2-1.5-1.8.8-.5 2.6h-3.4l-.5-2.6-1.8-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.8L2 13.7v-3.4l2.6-.5.8-1.8-1.5-2.2 2.4-2.4 2.2 1.5 1.8-.8zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/></svg>'
  };

  // =====================================================================
  // ホーム（学園の広場）
  // =====================================================================
  const home = $("s-home");
  const hour = new Date().getHours();
  const dusk = hour >= 16 || hour < 5;           // 夕方からは夕やけの広場
  root.classList.toggle("w-dusk", dusk);

  const map = el("div", "wmap"); const cv = el("div", "wcanvas");
  const bg = el("img", "wbg"); bg.alt = ""; bg.decoding = "async"; bg.src = IMG + (dusk ? "home-dusk" : "home-day") + ".webp" + V;
  cv.append(bg);
  if(!reduce){
    const petals = el("div", "wpetals");
    for(let i = 0; i < 12; i++){ const p = el("i"); p.style.left = (Math.random() * 100).toFixed(1) + "%"; p.style.animationDelay = (-Math.random() * 14).toFixed(1) + "s"; p.style.animationDuration = (10 + Math.random() * 8).toFixed(1) + "s"; p.style.setProperty("--dx", ((Math.random() - .5) * 120).toFixed(0) + "px"); petals.append(p); }
    cv.append(petals);
    const glint = el("div", "wglint"); for(let i = 0; i < 5; i++){ const g = el("i"); g.style.animationDelay = (i * .7).toFixed(1) + "s"; glint.append(g); } cv.append(glint);
  }
  const walkLayer = el("div", "wwalkers"); cv.append(walkLayer);

  // 施設（左上 バトル、右上 研究所、左下 図鑑、右下 ガチャ）。位置は背景の建物にあわせた%
  const FAC = [
    { k: "arena", label: "バトル", icon: SVG.sword, x: 4, y: 26.5, w: 34, h: 16, px: 50, py: 74, go: () => openArena() },
    { k: "lab", label: "研究所", icon: SVG.flask, x: 66, y: 23, w: 32, h: 19.5, px: 50, py: 76, go: () => $("b-chars").click() },
    { k: "dex", label: "図鑑", icon: SVG.book, x: 0, y: 47, w: 31, h: 19.5, px: 50, py: 64, go: () => $("b-dex").click() },
    { k: "gacha", label: "ガチャ", icon: SVG.gem, x: 70, y: 47, w: 30, h: 20.5, px: 46, py: 64, go: () => $("b-gacha").click() }
  ];
  const facEl = {};
  for(const f of FAC){
    const b = el("button", "wfac wfac-" + f.k); b.type = "button"; b.setAttribute("aria-label", f.label);
    b.style.left = f.x + "%"; b.style.top = f.y + "%"; b.style.width = f.w + "%"; b.style.height = f.h + "%";
    const plq = el("span", "wplq"); plq.style.left = f.px + "%"; plq.style.top = f.py + "%";
    const ico = el("span", "wico"); ico.innerHTML = f.icon;
    const badge = el("span", "wbadge"); badge.hidden = true;
    plq.append(ico, el("b", null, f.label), el("small", "wsub"), badge);
    b.append(plq); b.addEventListener("click", f.go);
    cv.append(b); facEl[f.k] = b;
  }
  map.append(cv); home.prepend(map);

  // 上の右がわ：本当の戦績
  const rec = el("div", "wrec"); rec.innerHTML = '<span class="wrec-ico">' + SVG.trophy + '</span><span class="wrec-t"></span>';
  home.append(rec);

  // 下のナビ（ホーム / フレンド / ランク / コツンズカメラ / 設定）
  const nav = el("nav", "wnav"); nav.setAttribute("aria-label", "メニュー");
  const NAV = [
    { k: "home", label: "ホーム", icon: SVG.home, go: () => { closeArena(); window.scrollTo(0, 0); } },
    { k: "friend", label: "フレンド", icon: SVG.friends, go: () => $("b-friend").click() },
    { k: "rank", label: "ランク", icon: SVG.trophy, go: () => $("b-prof").click() },
    { k: "cam", label: "コツンズカメラ", icon: SVG.camera, go: () => { const a = $("b-selfie"); location.href = a ? a.href : "./selfie.html"; } },
    { k: "set", label: "設定", icon: SVG.gear, go: () => $("b-acct").click() }
  ];
  for(const n of NAV){
    const b = el("button", "wnb wnb-" + n.k + (n.k === "home" ? " on" : "")); b.type = "button";
    if(n.k === "home") b.setAttribute("aria-current", "page");
    const i = el("span", "wni"); i.innerHTML = n.icon; b.append(i, el("span", "wnl", n.label));
    b.addEventListener("click", n.go); nav.append(b);
  }
  home.append(nav);

  // 設定シートに「このアプリについて」を足す（元のボタンを押すだけ）
  (function(){
    const menu = document.querySelector("#sh-acct .menu"); if(!menu || !$("b-about")) return;
    const b = el("button", null, "このアプリについて"); b.type = "button"; b.id = "b-w-about";
    b.addEventListener("click", () => { const x = document.querySelector("#sh-acct [data-close]"); if(x) x.click(); setTimeout(() => $("b-about").click(), 60); });
    menu.append(b);
  })();

  // バトルをえらぶ窓
  const modal = el("div", "wmodal"); modal.hidden = true;
  modal.innerHTML = '<div class="wmbox" role="dialog" aria-modal="true" aria-labelledby="wm-t"><div class="wmh"><span class="wico">' + SVG.sword + '</span><b id="wm-t">バトル</b><button class="wx" type="button" aria-label="閉じる">×</button></div><div class="wmlist"></div></div>';
  document.body.append(modal);
  const mlist = modal.querySelector(".wmlist");
  for(const id of ["b-friend", "b-online", "b-demo"]){
    const src = $(id); if(!src) continue;
    const t = src.querySelector(".at b"), s = src.querySelector(".at small");
    const b = el("button", "wmb wmb-" + id.slice(2)); b.type = "button";
    const ic = el("span", "wmi"); const sv = src.querySelector(".ai svg"); if(sv) ic.append(sv.cloneNode(true));
    const tx = el("span", "wmt"); tx.append(el("b", null, t ? t.textContent : ""), el("small", null, s ? s.textContent : ""));
    b.append(ic, tx, el("span", "wmar", "›"));
    b.addEventListener("click", () => { closeArena(); src.click(); });
    mlist.append(b);
  }
  let lastFocus = null;
  function openArena(){ lastFocus = document.activeElement; modal.hidden = false; const f = modal.querySelector(".wmb"); if(f) f.focus(); }
  function closeArena(){ if(modal.hidden) return; modal.hidden = true; if(lastFocus && lastFocus.focus) lastFocus.focus(); }
  modal.addEventListener("click", e => { if(e.target === modal || e.target.closest(".wx")) closeArena(); });
  document.addEventListener("keydown", e => { if(e.key === "Escape") closeArena(); });

  // ---------------- 広場を歩くキャラ（持っているコツンズキャラと名前） ----------------
  const PATHS = [
    [[24, 47.5], [31, 53], [42, 56.5], [58, 56.5], [69, 53], [76, 47.5], [69, 53], [58, 56.5], [42, 56.5], [31, 53]],
    [[46, 59], [44, 66], [46.5, 74], [53, 79], [55.5, 72], [54, 64], [51, 59]],
    [[37, 63], [35, 70], [41, 77], [59, 77], [65, 70], [62, 63]],
    [[15, 45.5], [24, 43.5], [31, 46.5], [23, 49]],
    [[85, 45.5], [77, 43.5], [70, 46.5], [78, 49]],
    [[49, 82], [43, 86], [50, 90], [57, 86]]
  ];
  let walkers = [], lastKey = "", raf = 0, lastT = 0;
  function pickInsts(A){
    const all = A.insts(); if(!all.length) return [];
    const fid = A.fid(); const out = []; const seen = new Set();
    const me = all.find(i => i.iid === fid); if(me){ out.push(me); seen.add(me.cid); }
    const rest = all.filter(i => i !== me).sort((a, b) => (b.st || 1) - (a.st || 1) || (b.lv || 1) - (a.lv || 1));
    for(const i of rest){ if(out.length >= 6) break; if(seen.has(i.cid)) continue; seen.add(i.cid); out.push(i); }
    return out;
  }
  function buildWalkers(){
    const A = API(); if(!A) return;
    const list = pickInsts(A);
    const key = list.map(i => i.iid + ":" + i.st + ":" + (i.nick || "")).join(",");
    if(key === lastKey) return; lastKey = key;
    walkLayer.textContent = ""; walkers = [];
    const fid = A.fid();
    list.forEach((inst, n) => {
      const f = A.fighter(inst); if(!f) return;
      const nm = A.name(f) || "";
      const b = el("button", "wwk" + (inst.iid === fid ? " partner" : "")); b.type = "button"; b.setAttribute("aria-label", nm + "（くわしく見る）");
      const pic = el("span", "wpic"); pic.innerHTML = A.draw(f);
      const tag = el("span", "wnm", nm);
      b.append(el("span", "wsh"), pic, tag);
      b.addEventListener("click", () => { try{ A.detail(f); }catch(e){} });
      walkLayer.append(b);
      const path = PATHS[n % PATHS.length];
      const w = { el: b, path, i: Math.floor(Math.random() * path.length), s: Math.random(), v: 2.4 + Math.random() * 1.4, wait: Math.random() * 2 };
      walkers.push(w); place(w);
    });
    if(!raf && walkers.length && !reduce){ lastT = performance.now(); raf = requestAnimationFrame(tick); }
  }
  function pos(w){ const a = w.path[w.i], b = w.path[(w.i + 1) % w.path.length]; return [a[0] + (b[0] - a[0]) * w.s, a[1] + (b[1] - a[1]) * w.s]; }
  function place(w){
    const [x, y] = pos(w);
    w.el.style.left = x.toFixed(2) + "%"; w.el.style.top = y.toFixed(2) + "%";
    w.el.style.setProperty("--d", clamp(.72 + (y - 43) / 47 * .45, .7, 1.2).toFixed(3));
    w.el.style.zIndex = String(Math.round(y * 10));
  }
  function tick(t){
    raf = requestAnimationFrame(tick);
    const dt = Math.min(.06, (t - lastT) / 1000); lastT = t;
    if(root.dataset.scr !== "home" || document.hidden) return;
    for(const w of walkers){
      if(w.wait > 0){ w.wait -= dt; w.el.classList.add("idle"); continue; }
      w.el.classList.remove("idle");
      const a = w.path[w.i], b = w.path[(w.i + 1) % w.path.length];
      const len = Math.max(.5, Math.hypot(b[0] - a[0], (b[1] - a[1]) * 1.78));
      w.s += w.v * dt / len;
      if(w.s >= 1){ w.s = 0; w.i = (w.i + 1) % w.path.length; if(Math.random() < .3) w.wait = 1 + Math.random() * 2.5; }
      place(w);
    }
  }

  // ホームが描きなおされたら（renderHome のあと）施設の数字やバッジも合わせる
  function txt(id){ const e = $(id); return e ? e.textContent : ""; }
  function homeRefresh(){
    const sub = (k, s) => { const e = facEl[k].querySelector(".wsub"); e.textContent = s || ""; };
    const bad = (k, s) => { const e = facEl[k].querySelector(".wbadge"); e.hidden = !s; e.textContent = s || ""; };
    sub("arena", "対戦する"); sub("lab", "キャラ " + txt("t-chars")); sub("dex", txt("t-dex")); sub("gacha", txt("t-gacha"));
    bad("gacha", $("t-ticket") && !$("t-ticket").hidden ? "無料" : ""); bad("lab", $("t-evo") && !$("t-evo").hidden ? txt("t-evo") : "");
    rec.querySelector(".wrec-t").textContent = txt("home-rec").replace(/^通算\s*/, "");
    buildWalkers();
  }
  const hm = $("home-me"); if(hm) new MutationObserver(homeRefresh).observe(hm, { childList: true });
  homeRefresh();

  // =====================================================================
  // バトル（円形アリーナ）
  // =====================================================================
  const game = $("s-game"), roster = $("g-roster");
  const ARENAS = { "arena-day": "#71666c", "arena-night": "#56506b", "arena-lab": "#7a7079" };
  function arenaFor(id){ const k = Object.keys(ARENAS); let h = 7; for(const c of String(id || "x")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return k[h % k.length]; }
  let arenaKey = "";
  function setArena(){
    const A = API(); const G = A && A.game();
    const k = arenaFor(G && (G.id || G.code)); if(k === arenaKey) return; arenaKey = k;
    game.style.setProperty("--arena", 'url("' + new URL(IMG + k + ".webp" + V, location.href).href + '")');
    game.style.setProperty("--floor", ARENAS[k]);
    game.dataset.arena = k;
  }
  // 背景の円（画像の中の%）。幅 W の画像で中心は y=0.808W、半径はよこ0.40W・たて0.165W
  function stage(){
    const W = game.clientWidth || 390, H = window.innerHeight || 800;
    const topPad = clamp(64 + (H - 680) * .55, H < 620 ? 52 : 64, 180);
    const off = Math.max(0, .553 * W - topPad);
    const cy = .808 * W - off, rx = .395 * W, ry = (H < 620 ? .125 : H < 720 ? .145 : .165) * W;
    const stageH = Math.round(cy + ry * 1.12 + 58);
    game.style.setProperty("--off", (-off).toFixed(1) + "px");
    game.style.setProperty("--stageH", stageH + "px");
    game.style.setProperty("--imgB", (W * 1672 / 941 - off).toFixed(0) + "px");   // 背景の絵が終わる位置（そこをなめらかに床の色へ）
    return { W, cx: W / 2, cy, rx, ry };
  }
  function layoutRoster(){
    const kids = [...roster.children].filter(c => c.classList && c.classList.contains("rs"));
    const n = kids.length; if(!n) return;
    const g = stage(); const sc = clamp(Math.min(g.W / 390, (window.innerHeight || 800) / 720), .74, 1.2);
    const base = n <= 2 ? 80 : n <= 4 ? 70 : n <= 6 ? 58 : n <= 8 ? 50 : 45;
    const ry = g.ry * (n <= 3 ? 1.3 : n >= 5 ? 1.12 : 1);
    roster.classList.toggle("w-crowd", n >= 8);
    let me = kids.findIndex(k => k.classList.contains("me")); if(me < 0) me = 0;
    for(let j = 0; j < n; j++){
      const k = kids[(me + j) % n];
      const a = Math.PI / 2 + 2 * Math.PI * j / n;
      const x = g.cx + g.rx * Math.cos(a), y = g.cy + ry * Math.sin(a);
      const depth = (Math.sin(a) + 1) / 2;
      const s = (j === 0 ? 1.1 : .8 + .2 * depth) * sc;
      k.style.left = x.toFixed(1) + "px"; k.style.top = y.toFixed(1) + "px";
      k.style.setProperty("--sz", Math.round(base * s) + "px");
      // 名前とHPはいつも絵より手前（後ろの人の名前がかくれないように）。並びは奥から手前
      k.style.setProperty("--z", String(10 + Math.round(depth * 40) + (j === 0 ? 50 : 0)));
    }
  }
  if(roster) new MutationObserver(() => { setArena(); layoutRoster(); }).observe(roster, { childList: true });
  new MutationObserver(() => { if(root.dataset.scr === "game"){ setArena(); layoutRoster(); } else if(root.dataset.scr !== "end") arenaKey = ""; }).observe(root, { attributes: true, attributeFilter: ["data-scr"] });
  let rt = 0; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(layoutRoster, 80); });
})();
