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
    map: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3l6 2 6-2v16l-6 2-6-2-6 2V5zm0 2.2v13.6l6 2V7.2z"/></svg>',
    fun: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 8h22v16H5z" fill="#fff3cf" stroke="#5a3a10" stroke-width="1.2" stroke-linejoin="round"/><path d="M13 12l7 4-7 4z" fill="#e2245a"/><path d="M9 4l4 4M23 4l-4 4" stroke="#5a3a10" stroke-width="1.4" stroke-linecap="round"/></svg>',
    msg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>',
    wave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V5a1.5 1.5 0 0 1 3 0v5V3.5a1.5 1.5 0 0 1 3 0V10V4.5a1.5 1.5 0 0 1 3 0V11V7.5a1.5 1.5 0 0 1 3 0V14a8 8 0 0 1-14.6 4.5l-3-4.6a1.6 1.6 0 0 1 2.6-1.9z"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h12a2 2 0 0 1 2 2v1.5l4-2.5v10l-4-2.5V16a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/></svg>',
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
    { k: "gacha", label: "ガチャ", icon: SVG.gem, x: 70, y: 47, w: 30, h: 20.5, px: 46, py: 64, go: () => $("b-gacha").click() },
    { k: "fun", label: "レッスン/エンタメ", icon: SVG.fun, x: 34, y: 41, w: 32, h: 12, px: 50, py: 84, go: () => openFun() }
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

  // 上の右がわ：称号と division（押すとランク＝プロフィール）
  const rec = el("button", "wrec"); rec.type = "button"; rec.setAttribute("aria-label", "称号とdivision（くわしく見る）");
  rec.innerHTML = '<span class="wrec-ico">' + SVG.trophy + '</span><span class="wrec-tx"><b class="wrec-t"></b><span class="wrec-d"></span></span>';
  rec.addEventListener("click", () => { const A = API(); if(A) A.profile(); });
  home.append(rec);

  // 上の帯：マップ と コ＋（ストア）
  (function(){
    const hr = home.querySelector(".hright"); if(!hr) return;
    const mb = el("button", "wmapbtn"); mb.type = "button"; mb.innerHTML = SVG.map + "<span>マップ</span>"; mb.addEventListener("click", () => openMap());
    const old = $("h-coin");
    if(old){ const nb = old.cloneNode(true); nb.classList.add("wplus"); nb.setAttribute("aria-label", "コツcoinストア"); old.replaceWith(nb); nb.addEventListener("click", () => openStore()); hr.insertBefore(mb, nb); }
    else hr.prepend(mb);
  })();

  // 下のナビ（ホーム / フレンド / ランク / コツンズカメラ / 設定）
  const nav = el("nav", "wnav"); nav.setAttribute("aria-label", "メニュー");
  const NAV = [
    { k: "home", label: "ホーム", icon: SVG.home, go: () => { closeArena(); window.scrollTo(0, 0); } },
    { k: "friend", label: "フレンド", icon: SVG.friends, go: () => openFriends() },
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
  const WALK_MAX = 8;
  const walkKey = () => { const A = API(); return "kz-walk:" + (A ? A.uid() : ""); };
  function walkSel(){ try{ const v = JSON.parse(localStorage.getItem(walkKey()) || "[]"); return Array.isArray(v) ? v.filter(x => typeof x === "string").slice(0, WALK_MAX) : []; }catch(e){ return []; } }
  function setWalkSel(v){ try{ localStorage.setItem(walkKey(), JSON.stringify(v.slice(0, WALK_MAX))); }catch(e){} lastKey = ""; buildWalkers(); }
  function pickInsts(A){
    const all = A.insts(); if(!all.length) return [];
    const fid = A.fid(); const out = []; const seen = new Set();
    const me = all.find(i => i.iid === fid); if(me){ out.push(me); seen.add(me.cid); }
    for(const cid of walkSel()){
      if(seen.has(cid)) continue;
      const best = all.filter(i => i.cid === cid).sort((a, b) => (b.st || 1) - (a.st || 1) || (b.lv || 1) - (a.lv || 1))[0];
      if(best){ out.push(best); seen.add(cid); }
    }
    return out;
  }
  // 図鑑・キャラの画面に「広場に出す」ボタン
  window.KZ_HOOK = window.KZ_HOOK || {};
  window.KZ_HOOK.dex = (box, cid, owned) => {
    const A = API(); if(!A || !cid) return;
    const wrap = el("div", "wdexwalk");
    const partner = A.partner(); const isP = partner && A.cid(partner) === cid;
    if(isP){ wrap.append(el("span", null, "★ 相棒なので、いつもホームの広場を歩いています")); box.append(wrap); return; }
    if(!owned){ wrap.append(el("span", null, "持っているキャラだけ、ホームの広場に出せます")); box.append(wrap); return; }
    const sel = walkSel(); const on = sel.includes(cid);
    const b = el("button", "btn small " + (on ? "ghost" : "primary"), on ? "広場からもどす" : "ホームの広場に出す");
    b.addEventListener("click", () => {
      let v = walkSel();
      if(v.includes(cid)) v = v.filter(x => x !== cid);
      else{ if(v.length >= WALK_MAX){ A.toast("広場に出せるのは相棒と" + WALK_MAX + "体までです"); return; } v.push(cid); }
      setWalkSel(v); const now = v.includes(cid);
      b.textContent = now ? "広場からもどす" : "ホームの広場に出す"; b.className = "btn small " + (now ? "ghost" : "primary");
      A.toast(now ? "ホームの広場に出しました" : "広場からもどしました");
    });
    wrap.append(b, el("small", null, "広場に出ているキャラ：相棒 + " + sel.length + " / " + WALK_MAX));
    box.append(wrap);
  };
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
    sub("arena", "対戦する"); sub("lab", "キャラ " + txt("t-chars")); sub("dex", txt("t-dex")); sub("gacha", txt("t-gacha")); sub("fun", "");
    bad("gacha", $("t-ticket") && !$("t-ticket").hidden ? "無料" : ""); bad("lab", $("t-evo") && !$("t-evo").hidden ? txt("t-evo") : "");
    const A = API();
    if(A){ rec.querySelector(".wrec-t").textContent = A.title() || "称号なし"; const d = rec.querySelector(".wrec-d"); d.textContent = A.div(); d.style.setProperty("--dc", A.divColor()); }
    buildWalkers();
  }
  const hm = $("home-me"); if(hm) new MutationObserver(homeRefresh).observe(hm, { childList: true });
  homeRefresh();

  // =====================================================================
  // 大きなパネル（レッスン/エンタメ・ストア・マップ・フレンド）
  // =====================================================================
  let panelOpen = null;
  function panel(title, icon){
    closePanel();
    const bg = el("div", "wpanel"); const box = el("div", "wpbox"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", title);
    const h = el("div", "wph"); const ic = el("span", "wico"); ic.innerHTML = icon || ""; const back = el("button", "wpback"); back.type = "button"; back.setAttribute("aria-label", "もどる"); back.textContent = "‹"; back.hidden = true;
    const x = el("button", "wx"); x.type = "button"; x.setAttribute("aria-label", "閉じる"); x.textContent = "×"; x.addEventListener("click", closePanel);
    const tt = el("b", null, title); h.append(back, ic, tt, x);
    const body = el("div", "wpbody"); box.append(h, body); bg.append(box); document.body.append(bg);
    bg.addEventListener("click", e => { if(e.target === bg) closePanel(); });
    panelOpen = { bg, body, back, title: tt, onClose: null };
    setTimeout(() => x.focus(), 30);
    return panelOpen;
  }
  function closePanel(){ if(!panelOpen) return; const p = panelOpen; panelOpen = null; if(p.onClose) try{ p.onClose(); }catch(e){} p.bg.remove(); }
  document.addEventListener("keydown", e => { if(e.key === "Escape") closePanel(); });
  const note = t => el("p", "wnote", t);

  // ---------- レッスン/エンタメ（噴水）。公式アカウントができたら URL を入れる ----------
  const LINKS = {
    instagram: "",   // 例 https://www.instagram.com/（コツンズのアカウント）
    tiktok: "",      // 例 https://www.tiktok.com/@（コツンズのアカウント）
    youtube: ""      // 例 https://www.youtube.com/@（コツンズのチャンネル）
  };
  function openFun(){
    const P = panel("レッスン/エンタメ", SVG.fun);
    const sec = (cap, items) => { const w = el("div", "wsec"); w.append(el("div", "wsech", cap)); for(const [k, name, sub] of items){ const b = el("button", "wlink wl-" + k); b.type = "button";
      b.append(el("span", "wlt", name), el("small", null, LINKS[k] ? sub : sub + "（準備中）")); b.addEventListener("click", () => { if(LINKS[k]) window.open(LINKS[k], "_blank", "noopener"); else { const A = API(); if(A) A.toast("公式アカウントができたら、ここから開けます"); } }); w.append(b); } return w; };
    P.body.append(
      sec("エンターテインメント", [["instagram", "Instagram", "コツンズの写真・お知らせ"], ["tiktok", "TikTok", "コツンズのショート動画"]]),
      sec("レッスン", [["youtube", "YouTube", "コツンズのクイズレッスン動画"]]),
      note("いまは仮の設定です。公式アカウントのURLが決まったら world.js の LINKS に入れると、ここから開けるようになります。"));
  }

  // ---------- コ＋（ストア）。開発版なので本当の購入はしない ----------
  function openStore(){
    const A = API(); const P = panel("コツcoinストア", SVG.gem);
    const bal = el("div", "wbal"); bal.append(el("span", null, "いまのコツcoin"), el("b", null, String(A ? A.coins() : 0)));
    const items = [["コツcoin 100", "ちょっとだけ"], ["コツcoin 550", "+50 おまけ"], ["コツcoin 1,200", "+200 おまけ"], ["覚醒石 5こ", "進化に使う"]];
    const list = el("div", "wstore");
    for(const [n, d] of items){ const r = el("div", "wsitem"); const t = el("div", "wst"); t.append(el("b", null, n), el("small", null, d)); const b = el("button", "wsbuy", "準備中"); b.type = "button"; b.disabled = true; r.append(el("span", "wsico"), t, b); list.append(r); }
    P.body.append(bal, list, note("ストアはまだ準備中です。開発版では本当のお金での購入はできません（ボタンは押せません）。コツcoinは今までどおり、対戦の順位でもらえます。"));
  }

  // ---------- マップ（位置情報 → コツンズの世界の地図に） ----------
  let geoWatch = null;
  function openMap(){
    const P = panel("コツンズマップ", SVG.map);
    const wrap = el("div", "wmapv"); const tiles = el("div", "wtiles"); const fx = el("div", "wmapfx"); const pins = el("div", "wpins");
    wrap.append(tiles, fx, pins);
    const attr = el("div", "wattr"); attr.innerHTML = '地図 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
    const ask = el("div", "wmapask");
    const go = el("button", "btn primary", "位置情報をつかって地図を出す"); go.type = "button";
    ask.append(el("b", null, "いる場所が、コツンズの世界になる"), el("p", null, "位置情報はこのスマホの中だけで地図を出すのに使います。ほかの人や外のサーバーには送りません。"), go);
    wrap.append(ask, attr);
    const cards = el("div", "wmapcards");
    for(const [t, d] of [["場所でコツン", "決まった場所に行くとコツンできる"], ["出会いコツン", "近くにいた人とあとでコツン"], ["近くのプレイヤー", "近くのコツンズプレイヤーと対戦"]]){ const c = el("div", "wmc"); c.append(el("b", null, t), el("small", null, d), el("span", "soon", "準備中")); cards.append(c); }
    P.body.append(wrap, cards, note("試作です。地図の上のコツンスポットはお試しの飾りで、本物の場所や人ではありません。"));
    const draw = (lat, lon) => {
      ask.remove(); tiles.textContent = ""; pins.textContent = "";
      const z = 16, n = Math.pow(2, z);
      const xt = (lon + 180) / 360 * n, yt = (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n;
      const tx = Math.floor(xt), ty = Math.floor(yt), fxp = (xt - tx) * 256, fyp = (yt - ty) * 256;
      const W = wrap.clientWidth || 360, Hh = wrap.clientHeight || 420;
      const ox = W / 2 - fxp, oy = Hh / 2 - fyp;
      for(let dx = -2; dx <= 2; dx++) for(let dy = -2; dy <= 2; dy++){
        const im = el("img"); im.alt = ""; im.decoding = "async"; im.referrerPolicy = "strict-origin-when-cross-origin";
        im.src = "https://tile.openstreetmap.org/" + z + "/" + (tx + dx) + "/" + (ty + dy) + ".png";
        im.style.left = (ox + dx * 256) + "px"; im.style.top = (oy + dy * 256) + "px";
        im.onerror = () => { im.remove(); wrap.classList.add("notile"); };
        tiles.append(im);
      }
      const A = API(); const me = el("div", "wme"); const f = A && A.partner(); if(f) me.innerHTML = A.draw(f); me.append(el("span", null, "あなた"));
      me.style.left = (W / 2) + "px"; me.style.top = (Hh / 2) + "px"; pins.append(me);
      // お試しのコツンスポット（位置から決まる飾り。外には何も送らない）
      let h = Math.floor(Math.abs(lat * 1000) * 7 + Math.abs(lon * 1000) * 13);
      const rnd = () => { h = (h * 1103515245 + 12345) & 0x7fffffff; return h / 0x7fffffff; };
      const names = ["コツンの泉", "はやおしの塔", "ひらめき広場", "クイズの森", "ナゾの門"];
      for(let i = 0; i < 5; i++){ const sp = el("div", "wspot"); sp.style.left = (W * (.12 + rnd() * .76)) + "px"; sp.style.top = (Hh * (.12 + rnd() * .76)) + "px"; sp.append(el("i"), el("span", null, names[i])); pins.append(sp); }
    };
    const start = () => {
      if(!navigator.geolocation){ ask.querySelector("p").textContent = "このブラウザでは位置情報が使えません。"; return; }
      go.disabled = true; go.textContent = "さがしています…";
      navigator.geolocation.getCurrentPosition(pos => draw(pos.coords.latitude, pos.coords.longitude), err => {
        go.disabled = false; go.textContent = "もう一度ためす";
        ask.querySelector("p").textContent = err && err.code === 1 ? "位置情報が許可されませんでした。設定で許可すると地図が出ます。" : "いまの場所がわかりませんでした。";
      }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
    };
    go.addEventListener("click", start);
    P.onClose = () => { if(geoWatch != null){ navigator.geolocation.clearWatch(geoWatch); geoWatch = null; } };
  }

  // ---------- フレンド（コツンズ電話・コツンメッセージ） ----------
  const chatKey = () => { const A = API(); return "kz-chat:" + (A ? A.uid() : ""); };
  function chatLoad(){ try{ const v = JSON.parse(localStorage.getItem(chatKey()) || "{}"); return v && typeof v === "object" && v.t && typeof v.t === "object" ? v : { t: {} }; }catch(e){ return { t: {} }; } }
  function chatSave(v){ try{ localStorage.setItem(chatKey(), JSON.stringify(v)); return true; }catch(e){ return false; } }
  function friendList(){
    const A = API(); const R = A ? A.rec() : null; const set = new Map();
    if(R && R.friend) for(const [k, v] of Object.entries(R.friend)) set.set(k, { name: k, g: v.g || 0, w: v.w || 0, last: v.last || 0 });
    const c = chatLoad(); for(const k of Object.keys(c.t)) if(!set.has(k)) set.set(k, { name: k, g: 0, w: 0, last: 0 });
    return [...set.values()].sort((a, b) => b.last - a.last || a.name.localeCompare(b.name, "ja"));
  }
  function openFriends(thread){
    const P = panel("フレンド", SVG.friends);
    const showList = () => {
      P.back.hidden = true; P.title.textContent = "フレンド"; P.body.textContent = ""; stopVideo();
      const call = el("div", "wcall");
      const cb = el("button", "wcallb"); cb.type = "button"; cb.innerHTML = '<span class="wci">' + SVG.phone + '</span><span><b>コツンズ電話をひらく</b><small>ウェーブで友達をよんで、通話や対戦</small></span>';
      cb.addEventListener("click", showParty);
      const live = el("div", "wlive"); live.append(el("b", null, "ひらいている電話"), el("span", null, "いまはありません（友達がひらくと、ここから入れます）"));
      call.append(cb, live);
      const list = el("div", "wflist"); const fs = friendList();
      if(!fs.length) list.append(el("div", "wempty", "まだフレンドがいません。友達とスマホをコツンして対戦すると、ここに出ます。"));
      for(const f of fs){
        const r = el("div", "wfrow"); const av = el("span", "wfav", f.name.slice(0, 1));
        const tx = el("div", "wftx"); tx.append(el("b", null, f.name), el("small", null, f.g ? f.g + "戦 " + f.w + "勝（あなたが上）" : "メッセージだけ"));
        const m = el("button", "wfb"); m.type = "button"; m.setAttribute("aria-label", f.name + "にメッセージ"); m.innerHTML = SVG.msg; m.addEventListener("click", () => showThread(f.name));
        const w = el("button", "wfb wave"); w.type = "button"; w.setAttribute("aria-label", f.name + "にウェーブ"); w.innerHTML = SVG.wave; w.addEventListener("click", () => wave([f.name]));
        r.append(av, tx, m, w); list.append(r);
      }
      const room = el("button", "btn ghost small wroombtn", "対戦の部屋を作る・コードで入る"); room.type = "button"; room.addEventListener("click", () => { closePanel(); $("b-friend").click(); });
      P.body.append(call, el("div", "wsech", "フレンド"), list, room, note("試作です。コツンズ電話とメッセージは、まだ相手には届きません（このスマホの中だけ）。本当に届けるには、ログインつきのサーバーが必要です。"));
    };
    const wave = names => { const A = API(); if(A) A.toast("👋 " + names.join("、") + " にウェーブ（試作：まだ届きません）"); };
    let vstream = null;
    function stopVideo(){ if(vstream){ vstream.getTracks().forEach(t => t.stop()); vstream = null; } }
    const showParty = () => {
      P.back.hidden = false; P.title.textContent = "コツンズ電話"; P.body.textContent = "";
      const A = API(); const room = el("div", "wparty");
      const me = el("div", "wtile me"); const f = A && A.partner(); const pic = el("div", "wtpic"); if(f) pic.innerHTML = A.draw(f); me.append(pic, el("span", null, "あなた"));
      const vid = el("video"); vid.muted = true; vid.playsInline = true; vid.autoplay = true; vid.hidden = true; me.prepend(vid);
      room.append(me); for(let i = 0; i < 3; i++){ const t = el("div", "wtile empty"); t.append(el("span", null, "あき")); room.append(t); }
      const modes = el("div", "seg small wmode"); let mode = "voice";
      for(const [k, l] of [["voice", "音声"], ["video", "ビデオ"]]){ const b = el("button", null, l); b.type = "button"; b.setAttribute("aria-pressed", k === mode ? "true" : "false");
        b.addEventListener("click", async () => { mode = k; for(const x of modes.children) x.setAttribute("aria-pressed", x === b ? "true" : "false");
          if(k === "video"){ try{ vstream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false }); vid.srcObject = vstream; vid.hidden = false; pic.hidden = true; }catch(e){ if(A) A.toast("カメラが使えませんでした"); } }
          else{ stopVideo(); vid.hidden = true; pic.hidden = false; } }); modes.append(b); }
      const acts = el("div", "wpacts");
      const wv = el("button", "btn primary small"); wv.type = "button"; wv.innerHTML = SVG.wave + " フレンドにウェーブ"; wv.addEventListener("click", () => { const fs = friendList().map(x => x.name); if(!fs.length){ if(A) A.toast("まだフレンドがいません"); return; } wave(fs.slice(0, 8)); });
      const gm = el("button", "btn hot small", "みんなでコツンズ対戦"); gm.type = "button"; gm.addEventListener("click", () => { closePanel(); $("b-friend").click(); });
      acts.append(wv, gm);
      P.body.append(room, modes, acts, note("「ウェーブ」で友達に「入ってね」とお知らせする形です（House Party のような部屋）。友達がもうひらいていたら、上の一覧から入れるようにします。いまは試作なので、映像や音声は外に送っていません。"));
    };
    const showThread = name => {
      stopVideo(); P.back.hidden = false; P.title.textContent = name; P.body.textContent = "";
      const log = el("div", "wchat"); const c = chatLoad(); const msgs = c.t[name] || [];
      const draw = () => { log.textContent = ""; const cc = chatLoad(); const ms = cc.t[name] || [];
        if(!ms.length) log.append(el("div", "wempty", "まだメッセージはありません。"));
        for(const m of ms){ const b = el("div", "wmsg" + (m.me ? " me" : "")); if(m.img){ const im = el("img"); im.src = m.img; im.alt = "送った写真"; b.append(im); } if(m.x) b.append(el("span", null, m.x)); b.append(el("small", null, new Date(m.at || 0).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) + (m.me ? "・送信待ち（試作）" : ""))); log.append(b); }
        log.scrollTop = log.scrollHeight; };
      const form = el("form", "wcform"); const inp = el("input"); inp.type = "text"; inp.maxLength = 200; inp.placeholder = "メッセージ"; inp.setAttribute("aria-label", "メッセージ");
      const send = el("button", "btn primary small", "送る"); send.type = "submit"; form.append(inp, send);
      form.addEventListener("submit", e => { e.preventDefault(); const v = inp.value.trim(); if(!v) return; const cc = chatLoad(); (cc.t[name] = cc.t[name] || []).push({ me: true, x: v.slice(0, 200), at: Date.now() }); cc.t[name] = cc.t[name].slice(-200); chatSave(cc); inp.value = ""; draw(); });
      const cam = el("a", "btn ghost small wcam"); cam.href = "./selfie.html?to=" + encodeURIComponent(name); cam.innerHTML = SVG.camera + " カメラでとって送る";
      P.body.append(log, form, cam, note("試作です。メッセージと写真はこのスマホの中だけに保存され、まだ相手には届きません。"));
      draw(); void msgs;
    };
    P.back.addEventListener("click", showList);
    P.onClose = stopVideo;
    if(thread) showThread(thread); else showList();
  }
  // カメラから「チャットを見る」で来たとき
  (function(){ const m = /^#chat=(.+)$/.exec(location.hash || ""); if(!m) return; const nm = decodeURIComponent(m[1]).slice(0, 10); history.replaceState(null, "", location.pathname + location.search);
    const t = setInterval(() => { if(root.dataset.scr === "home" && API()){ clearInterval(t); openFriends(nm); } }, 300); setTimeout(() => clearInterval(t), 15000); })();

  // ---------- パソコンの左右の広告（サンプル） ----------
  (function(){
    for(const side of ["l", "r"]){
      const ad = el("aside", "wad wad-" + side); ad.setAttribute("aria-label", "広告（サンプル）");
      ad.innerHTML = '<span class="wadtag">広告（サンプル）</span><div class="wadbox"><b>ここに広告が入ります</b><small>160 × 600</small><span class="wadcta">くわしく見る</span></div>' +
        '<div class="wadbox sm"><b>' + (side === "l" ? "コツンズ公式グッズ" : "クイズ大会のお知らせ") + '</b><small>（サンプル表示）</small></div>';
      document.body.append(ad);
    }
  })();

  // =====================================================================
  // バトル（円形アリーナ）
  // =====================================================================
  const game = $("s-game"), roster = $("g-roster");
  const ARENAS = { "arena-day": ["#71666c", "陽だまりの闘技場"], "arena-night": ["#56506b", "月夜の闘技場"], "arena-lab": ["#7a7079", "星読みの研究所"] };
  function arenaFor(id){ const k = Object.keys(ARENAS); let h = 7; for(const c of String(id || "x")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return k[h % k.length]; }
  let arenaKey = "", enteredId = "";
  function setArena(){
    const A = API(); const G = A && A.game();
    const k = arenaFor(G && (G.id || G.code)); if(k === arenaKey) return k; arenaKey = k;
    game.style.setProperty("--arena", 'url("' + new URL(IMG + k + ".webp" + V, location.href).href + '")');
    game.style.setProperty("--floor", ARENAS[k][0]);
    game.dataset.arena = k;
    return k;
  }
  // 試合が始まったときの「闘技場へ」演出（見た目だけ。押せるものはさえぎらない）
  function entrance(){
    const A = API(); const G = A && A.game(); if(!G || !G.id || G.id === enteredId) return; enteredId = G.id;
    const k = setArena(); const ov = el("div", "wenter"); ov.setAttribute("aria-hidden", "true");
    ov.style.backgroundImage = 'url("' + new URL(IMG + k + ".webp" + V, location.href).href + '")';
    const t = el("div", "wentx"); t.append(el("small", null, (G.order ? G.order.length : 0) + "人バトル" + (G.br ? "・KOまで" : "")), el("b", null, ARENAS[k][1] + "へ！"));
    ov.append(t); document.body.append(ov);
    roster.classList.add("wdrop"); setTimeout(() => roster.classList.remove("wdrop"), 1700);
    setTimeout(() => ov.classList.add("out"), reduce ? 400 : 1250); setTimeout(() => ov.remove(), reduce ? 700 : 1750);
  }
  // 問題・選択肢・必殺技・自分のHPが、スクロールしないで1画面に入るように、円の大きさを決める
  let lastChoicesH = 0;
  function lowerNeed(){
    let sum = 0, cnt = 0; const ch = $("g-choices"), sp = $("g-sp");
    for(const c of game.children){
      if(c === roster || c === ch || c === sp || c.classList.contains("gtop") || c.hidden) continue;
      const cs = getComputedStyle(c); if(cs.position === "absolute" || cs.position === "fixed" || cs.display === "none") continue;
      if(c.offsetHeight){ sum += c.offsetHeight; cnt++; }
    }
    const btns = ch ? ch.children.length : 0;
    if(btns){ lastChoicesH = ch.offsetHeight; }
    const chH = btns ? ch.offsetHeight : (lastChoicesH || 124);
    const spH = sp && !sp.hidden ? sp.offsetHeight : 0;
    return sum + Math.max(chH, spH) + (cnt + 1) * 6;
  }
  function stage(n){
    const W = game.clientWidth || 390, H = window.innerHeight || 800;
    const hud = $("g-me"); const hb = hud && hud.offsetHeight ? Math.max(0, H - hud.getBoundingClientRect().top) : 0;
    const gt = game.querySelector(".gtop"); const gtB = gt ? gt.offsetTop + gt.offsetHeight : 48;
    const ryN = (n <= 3 ? 1.3 : n >= 5 ? 1.12 : 1) * .165 * W;
    const natural = Math.round(.808 * W - Math.max(0, .553 * W - clamp(64 + (H - 680) * .55, 64, 180)) + ryN + 58);
    const avail = H - hb - 8 - lowerNeed();
    const minS = H < 620 ? 136 : 170;
    const stageH = Math.round(clamp(avail, minS, Math.max(minS, natural)));
    const base = n <= 2 ? 80 : n <= 4 ? 70 : n <= 6 ? 58 : n <= 8 ? 50 : 45;
    const sc0 = clamp(Math.min(W / 390, H / 720), .74, 1.2);
    const T = gtB + base * sc0 * .8 + 4, B = stageH - 50;
    let ry = Math.min(ryN, Math.max(.09 * W, (B - T) / 2));
    let cy = B - ry; if(cy > .808 * W) cy = .808 * W;
    const off = Math.max(0, .808 * W - cy);
    const shrink = clamp(ry / ryN * 1.15, .62, 1);
    game.style.setProperty("--off", (-off).toFixed(1) + "px");
    game.style.setProperty("--stageH", stageH + "px");
    game.style.setProperty("--padB", Math.round(hb + 6) + "px");
    game.style.setProperty("--imgB", (W * 1672 / 941 - off).toFixed(0) + "px");
    return { W, cx: W / 2, cy, rx: .395 * W, ry, sc: sc0 * shrink, base };
  }
  function layoutRoster(){
    const kids = [...roster.children].filter(c => c.classList && c.classList.contains("rs"));
    const n = kids.length; if(!n) return;
    roster.classList.toggle("w-crowd", n >= 8);
    const g = stage(n);
    let me = kids.findIndex(k => k.classList.contains("me")); if(me < 0) me = 0;
    for(let j = 0; j < n; j++){
      const k = kids[(me + j) % n];
      const a = Math.PI / 2 + 2 * Math.PI * j / n;
      const x = g.cx + g.rx * Math.cos(a), y = g.cy + g.ry * Math.sin(a);
      const depth = (Math.sin(a) + 1) / 2;
      const s = (j === 0 ? 1.1 : .8 + .2 * depth) * g.sc;
      k.style.left = x.toFixed(1) + "px"; k.style.top = y.toFixed(1) + "px";
      k.style.setProperty("--sz", Math.round(g.base * s) + "px");
      k.style.setProperty("--i", String(j));
      // 名前とHPはいつも絵より手前（後ろの人の名前がかくれないように）。並びは奥から手前
      k.style.setProperty("--z", String(10 + Math.round(depth * 40) + (j === 0 ? 50 : 0)));
    }
  }
  let lq = 0; const relayout = () => { if(lq) return; lq = requestAnimationFrame(() => { lq = 0; if(root.dataset.scr === "game") layoutRoster(); }); };
  if(roster) new MutationObserver(() => { setArena(); layoutRoster(); }).observe(roster, { childList: true });
  for(const id of ["g-card", "g-choices", "g-res", "g-ghost"]){ const e = $(id); if(e) new MutationObserver(relayout).observe(e, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); }
  { const sp = $("g-sp"); if(sp) new MutationObserver(relayout).observe(sp, { attributes: true, attributeFilter: ["hidden"], childList: true }); }
  new MutationObserver(() => { if(root.dataset.scr === "game"){ setArena(); entrance(); layoutRoster(); } else if(root.dataset.scr !== "end") arenaKey = ""; }).observe(root, { attributes: true, attributeFilter: ["data-scr"] });
  let rt = 0; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(layoutRoster, 80); });

  // ---------- 「出る」「部屋を出る」は、カメラと同じ「ホーム」ボタンに ----------
  for(const id of ["b-leave", "b-leave2"]){ const b = $(id); if(!b) continue; b.classList.add("whome"); b.innerHTML = '<span class="whi">' + SVG.home + '</span><span>ホーム</span>'; b.setAttribute("aria-label", "部屋を出てホームにもどる"); }
})();
