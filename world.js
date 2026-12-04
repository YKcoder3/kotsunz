/* コツンズ ワールド表示（学園の表示。今はこの表示だけ）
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
    post: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm1 2v9l4-4 4 4 2-2 4 4V5zm11 1.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>',
    cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2zM5 9v10h14V9zm2 2h3v3H7zm5 0h3v3h-3z"/></svg>',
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
    const old = $("h-coin");
    if(old){ const nb = old.cloneNode(true); nb.classList.add("wplus"); nb.setAttribute("aria-label", "コツcoinストア"); old.replaceWith(nb); nb.addEventListener("click", () => openStore()); }
    // コインの横に小さなマップ（押すとコツンズマップ）
    const mb = el("button", "wmapbtn"); mb.type = "button"; mb.setAttribute("aria-label", "コツンズマップ"); mb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 1 7 7c0 5.2-7 13-7 13S5 14.2 5 9a7 7 0 0 1 7-7zm0 4.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z"/></svg>';
    mb.addEventListener("click", () => openMap()); hr.prepend(mb);
  })();

  // 下のナビ（ホーム / フレンド / コツンズポスト / コツンズカメラ / メモリー / 設定）。マップは上のコインの横
  const nav = el("nav", "wnav"); nav.setAttribute("aria-label", "メニュー");
  const NAV = [
    { k: "home", label: "ホーム", icon: SVG.home, go: () => { closeArena(); window.scrollTo(0, 0); } },
    { k: "friend", label: "フレンド", icon: SVG.friends, go: () => { if(window.KZ_SOC) window.KZ_SOC.open(); } },
    { k: "post", label: "ポスト", icon: SVG.post, go: () => { if(window.KZ_SOC) window.KZ_SOC.sns(); } },
    { k: "cam", label: "カメラ", icon: SVG.camera, go: () => { const a = $("b-selfie"); location.href = a ? a.href : "./selfie.html"; } },
    { k: "mem", label: "メモリー", icon: SVG.cal, go: () => openMemory() },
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
    if(isP){ wrap.append(el("span", null, "★ 相棒（いつも広場にいます）")); box.append(wrap); return; }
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
  // 説明の文は出しっぱなしにせず、ℹを押したときだけ出す
  const note = t => { const w = el("div", "wnoteI"); if(window.kzInfo) w.append(window.kzInfo.btn(t)); return w; };

  // ---------- レッスン/エンタメ（噴水）。公式アカウントができたら URL を入れる ----------
  // 公式のリンク（上から順に出す）。url が空なら「準備中」
  const LINKS = [
    { k: "youtube", name: "YouTube", sub: "@コツンズ学園", url: "https://www.youtube.com/@%E3%82%B3%E3%83%84%E3%83%B3%E3%82%BA%E5%AD%A6%E5%9C%92" },
    { k: "instagram", name: "Instagram", sub: "@kotunzinformation", url: "https://www.instagram.com/kotunzinformation/" },
    { k: "tiktok", name: "TikTok", sub: "@kotunz.battle", url: "https://www.tiktok.com/@kotunz.battle" },
    { k: "web", name: "Website", sub: "ykcoder3.github.io/kotsunz", url: "https://ykcoder3.github.io/kotsunz/" },
    { k: "x", name: "X", sub: "", url: "" },
    { k: "facebook", name: "Facebook", sub: "", url: "" }
  ];
  // YouTubeのおすすめ（ショート）。サムネイルは作者が用意した画像（assets/world/shorts/<動画ID>.webp）
  const SHORTS = [
    ["deWDeGkDbv8", "171 災害用伝言ダイヤル"], ["YpEjPYLBZKc", "0を数えるな！億・兆の計算"], ["LaFO3QW_3no", "決算書の3つの表"],
    ["c9CN-rEisec", "利益率の分母"], ["IrgcoEJoThQ", "円安？円高？"], ["TD_wgKNCSYI", "48×19 暗算"]
  ];
  const LICON = {
    youtube: '<svg viewBox="0 0 24 24"><path d="M9 7.5v9l7.5-4.5z" fill="#fff"/></svg>',
    instagram: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="4" fill="none" stroke="#fff" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16.3" cy="7.8" r="1.1" fill="#fff"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24"><path d="M14 4v10.2a2.8 2.8 0 1 1-2.8-2.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M14 4c.4 2.4 2 4 4.4 4.2" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
    web: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M4.5 12h15M12 4.5c2.4 2.2 2.4 12.8 0 15M12 4.5c-2.4 2.2-2.4 12.8 0 15" fill="none" stroke="#fff" stroke-width="1.6"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
    facebook: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3" fill="#fff"/><circle cx="16" cy="10" r="2.4" fill="#fff"/><path d="M3.5 19c.6-3.4 2.8-5 5.5-5s4.9 1.6 5.5 5zM13.5 15.2c.8-.7 1.6-1 2.5-1 2.2 0 3.8 1.4 4.3 4.3h-5.4" fill="#fff"/></svg>'
  };
  const openUrl = u => window.open(u, "_blank", "noopener");
  function openFun(){
    const P = panel("レッスン/エンタメ", SVG.fun);
    const list = el("div", "wlinks");
    for(const L of LINKS){
      const b = el("button", "wlink2 wl-" + L.k + (L.url ? "" : " soon")); b.type = "button";
      const ic = el("span", "wli"); ic.innerHTML = LICON[L.k];
      const tx = el("span", "wlx"); tx.append(el("b", null, L.name)); if(L.sub) tx.append(el("small", null, L.sub));
      b.append(ic, tx, el("span", "wlr", L.url ? "›" : "準備中"));
      if(!L.url) b.disabled = true;
      else b.addEventListener("click", () => L.k === "youtube" ? openYouTube(P) : openUrl(L.url));
      list.append(b);
    }
    P.body.append(list);
  }
  function openYouTube(P){
    const Y = LINKS[0];
    P.body.textContent = ""; P.title.textContent = "YouTube";
    P.back.hidden = false; P.back.onclick = () => { closePanel(); openFun(); };
    const ch = el("button", "wytch"); ch.type = "button";
    const ic = el("span", "wli"); ic.innerHTML = LICON.youtube;
    const tx = el("span", "wlx"); tx.append(el("b", null, "コツンズ学園"), el("small", null, Y.sub));
    ch.append(ic, tx, el("span", "wytgo", "チャンネルへ"));
    ch.addEventListener("click", () => openUrl(Y.url));
    const grid = el("div", "wshorts");
    for(const [id, label] of SHORTS){
      const a = el("button", "wshort"); a.type = "button"; a.setAttribute("aria-label", label + "（ショート動画を見る）");
      const im = el("img"); im.alt = ""; im.loading = "lazy"; im.decoding = "async"; im.src = "assets/world/shorts/" + id + ".webp?v=2";
      a.append(im, el("span", "wsplay"));
      a.addEventListener("click", () => openUrl("https://youtube.com/shorts/" + id));
      grid.append(a);
    }
    P.body.append(ch, el("div", "wsech", "おすすめ"), grid);
  }

  // ---------- コ＋（ストア）。開発版なので本当の購入はしない ----------
  function openStore(){
    const A = API(); const P = panel("コツcoinストア", SVG.gem);
    const bal = el("div", "wbal"); bal.append(el("span", null, "いまのコツcoin"), el("b", null, String(A ? A.coins() : 0)));
    const items = [["コツcoin 100", "ちょっとだけ"], ["コツcoin 550", "+50 おまけ"], ["コツcoin 1,200", "+200 おまけ"], ["覚醒石 5こ", "覚醒に使う"]];
    const list = el("div", "wstore");
    for(const [n, d] of items){ const r = el("div", "wsitem"); const t = el("div", "wst"); t.append(el("b", null, n), el("small", null, d)); const b = el("button", "wsbuy", "準備中"); b.type = "button"; b.disabled = true; r.append(el("span", "wsico"), t, b); list.append(r); }
    P.body.append(bal, list);
  }

  // ---------- コツンズメモリー（試合の記録・カメラの写真と動画をカレンダーで見返す） ----------
  // 中身はこのスマホの中（memory.js の IndexedDB）。サーバーには送らない
  const WD = ["月", "火", "水", "木", "金", "土", "日"];
  const MODE_L = { pvp: "フレンド対戦", ranked: "ランク戦", cpu: "CPU対戦" };
  const pad2 = n => String(n).padStart(2, "0");
  const dayKey = t => { const d = new Date(t); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); };
  const clk = t => { const d = new Date(t); return d.getHours() + ":" + pad2(d.getMinutes()); };
  const charImg = me => me && /^[0-9a-z_]+$/.test(me.cid || "") ? "assets/characters/" + me.cid + "/S" + (me.st >= 1 && me.st <= 3 ? me.st : 1) + "-s.webp" : "";
  const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  function openMemory(){
    const M = window.KZ_MEM;
    const P = panel("コツンズメモリー", SVG.cal);
    if(!M || !M.ok()){ P.body.append(el("p", "wmemempty", "このブラウザではメモリーを使えません")); return; }
    const now = new Date(); let ym = { y: now.getFullYear(), m: now.getMonth() }, items = [], urls = [];
    const freeUrls = () => { for(const u of urls) URL.revokeObjectURL(u); urls = []; };
    P.onClose = freeUrls;
    function calendar(){
      P.body.textContent = ""; P.title.textContent = "コツンズメモリー"; P.back.hidden = true; P.back.onclick = null;
      const head = el("div", "wmemh");
      const prev = el("button", "wmemnav", "‹"), next = el("button", "wmemnav", "›"), tt = el("b", "wmemym"), today = el("button", "wmemtoday", "今日");
      prev.type = next.type = today.type = "button"; prev.setAttribute("aria-label", "前の月"); next.setAttribute("aria-label", "次の月");
      head.append(prev, tt, next, today); if(window.kzInfo) head.append(window.kzInfo.btn("試合の記録と、コツンズカメラで撮った写真・動画が日にちごとに入ります。このスマホの中だけに残り、ほかの人には見えません。アプリのデータを消すと消えるので、大事なものは「保存」しておいてね。"));
      const wk = el("div", "wmemwk"); WD.forEach((w, i) => wk.append(el("span", i === 5 ? "sat" : i === 6 ? "sun" : null, w)));
      const grid = el("div", "wmemgrid"), sum = el("div", "wmemsum");
      P.body.append(head, wk, grid, sum);
      const go = d => { ym = { y: ym.y + Math.floor((ym.m + d) / 12), m: ((ym.m + d) % 12 + 12) % 12 }; draw(); };
      prev.addEventListener("click", () => go(-1)); next.addEventListener("click", () => go(1));
      today.addEventListener("click", () => { ym = { y: now.getFullYear(), m: now.getMonth() }; draw(); });
      // 左右にスワイプで月をかえる
      let sx = null, sy = 0;
      grid.addEventListener("touchstart", e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
      grid.addEventListener("touchend", e => { if(sx == null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null; if(Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1); }, { passive: true });
      let seq = 0;
      async function draw(){
        const my = seq += 1, first = new Date(ym.y, ym.m, 1), last = new Date(ym.y, ym.m + 1, 1);
        tt.textContent = ym.y + "年" + (ym.m + 1) + "月";
        const isNow = ym.y === now.getFullYear() && ym.m === now.getMonth(); today.hidden = isNow; next.disabled = isNow;
        let list = []; try{ list = await M.list(first.getTime(), last.getTime() - 1); }catch(e){ list = []; }
        if(my !== seq) return;
        items = list;
        const by = {}; for(const it of list){ (by[dayKey(it.at)] = by[dayKey(it.at)] || []).push(it); }
        grid.textContent = "";
        const lead = (first.getDay() + 6) % 7, days = new Date(ym.y, ym.m + 1, 0).getDate(), tk = dayKey(Date.now());
        for(let i = 0; i < lead; i++) grid.append(el("span", "wmemc blank"));
        for(let d = 1; d <= days; d++){
          const k = ym.y + "-" + pad2(ym.m + 1) + "-" + pad2(d), its = by[k] || [];
          const c = el("button", "wmemc" + (k === tk ? " today" : "") + (its.length ? " has" : "")); c.type = "button";
          const media = its.find(x => x.kind !== "game" && x.thumb), game = its.find(x => x.kind === "game");
          if(media){ c.style.backgroundImage = "url(" + JSON.stringify(media.thumb) + ")"; c.classList.add("pic"); }
          else if(game){ const src = charImg(game.me); if(src){ const im = el("img", "wmemch"); im.src = src; im.alt = ""; im.loading = "lazy"; c.append(im); } c.classList.add("game"); }
          c.append(el("b", null, String(d)));
          const mk = el("span", "wmemmk");
          if(its.some(x => x.kind === "game")) mk.append(el("i", "g" + (its.some(x => x.kind === "game" && x.place === 1) ? " win" : ""), its.some(x => x.kind === "game" && x.place === 1) ? "👑" : "⚔"));
          if(its.some(x => x.kind === "video")) mk.append(el("i", "v", "▶"));
          if(its.length > 1) mk.append(el("i", "n", String(its.length)));
          if(mk.childElementCount) c.append(mk);
          c.setAttribute("aria-label", (ym.m + 1) + "月" + d + "日" + (its.length ? "、記録" + its.length + "件" : ""));
          if(its.length) c.addEventListener("click", () => dayView(k, its)); else c.disabled = true;
          grid.append(c);
        }
        const g = list.filter(x => x.kind === "game"), w = g.filter(x => x.place === 1).length, ph = list.filter(x => x.kind === "photo").length, vd = list.filter(x => x.kind === "video").length;
        sum.textContent = "";
        if(!list.length){ sum.append(el("span", "wmemnone", "この月の記録はまだありません")); return; }
        const chip = (t, b) => { const s = el("span", "wmemchip"); s.append(el("b", null, b), document.createTextNode(t)); return s; };
        sum.append(chip("試合", String(g.length)), chip("1位", String(w)), chip("写真", String(ph)), chip("動画", String(vd)));
      }
      draw();
    }
    function dayView(k, its){
      freeUrls();
      const [y, mo, d] = k.split("-").map(Number), dt = new Date(y, mo - 1, d);
      P.body.textContent = ""; P.title.textContent = (mo) + "月" + d + "日（" + "日月火水木金土"[dt.getDay()] + "）";
      P.back.hidden = false; P.back.onclick = () => { freeUrls(); calendar(); };
      const media = its.filter(x => x.kind !== "game").sort((a, b) => a.at - b.at), games = its.filter(x => x.kind === "game").sort((a, b) => a.at - b.at);
      if(media.length){
        P.body.append(el("div", "wmemsec", "写真・動画"));
        const g = el("div", "wmemmedia");
        media.forEach((it, i) => {
          const b = el("button", "wmemth"); b.type = "button"; if(it.thumb) b.style.backgroundImage = "url(" + JSON.stringify(it.thumb) + ")";
          if(it.kind === "video") b.append(el("span", "vd", "▶ " + Math.round(it.dur || 0) + "秒"));
          b.append(el("small", null, clk(it.at)));
          b.setAttribute("aria-label", (it.kind === "video" ? "動画 " : "写真 ") + clk(it.at));
          b.addEventListener("click", () => viewer(media, i, k, its));
          g.append(b);
        });
        P.body.append(g);
      }
      if(games.length){
        P.body.append(el("div", "wmemsec", "試合"));
        for(const it of games){
          const c = el("div", "wmemgame" + (it.place === 1 ? " win" : ""));
          const pic = el("div", "pic"); const src = charImg(it.me); if(src){ const im = el("img"); im.src = src; im.alt = ""; pic.append(im); }
          const tx = el("div", "tx");
          const t1 = el("div", "t1"); t1.append(el("b", "wmpl", it.place + "位"), el("span", null, " / " + it.n + "人"), el("span", "md", (it.br ? "バトルロイヤル" : MODE_L[it.mode] || "対戦")));
          const t2 = el("div", "t2", (it.place === 1 ? "優勝！" : "優勝 " + (it.win || "")) + "・正解 " + (it.correct || 0) + "問" + (it.avg ? "・平均 " + (it.avg / 1000).toFixed(1) + "秒" : ""));
          const ppl = (it.others || []).filter(o => !o.cpu).map(o => o.n).filter(Boolean);
          tx.append(t1, t2); if(ppl.length) tx.append(el("div", "t3", "いっしょに：" + ppl.join("、")));
          c.append(pic, tx, el("small", "tm", clk(it.at)));
          P.body.append(c);
        }
      }
    }
    // 写真・動画を大きく見る（左右スワイプでとなり、保存、消す）
    function viewer(media, idx, k, its){
      const box = el("div", "wmv"); box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "写真・動画");
      const stage = el("div", "wmvs"), bar = el("div", "wmvb"), cnt = el("span", "wmvn");
      const bClose = el("button", "wmvbtn", "とじる"), bSave = el("button", "wmvbtn p", isIOS() ? "共有・保存" : "保存"), bDel = el("button", "wmvbtn del", "消す");
      [bClose, bSave, bDel].forEach(b => { b.type = "button"; });
      bar.append(bClose, bDel, bSave); box.append(stage, cnt, bar); P.bg.append(box);
      let cur = null, url = null, armed = 0;
      const close = () => { if(url) URL.revokeObjectURL(url); url = null; box.remove(); P.back.onclick = () => { freeUrls(); calendar(); }; };
      P.back.onclick = close;   // スマホの「戻る」でも閉じる
      bClose.addEventListener("click", close);
      async function show(i){
        idx = (i + media.length) % media.length; const it = media[idx]; armed = 0; bDel.textContent = "消す"; bDel.classList.remove("arm");
        cnt.textContent = (idx + 1) + " / " + media.length + "　" + clk(it.at);
        stage.textContent = ""; if(url){ URL.revokeObjectURL(url); url = null; }
        let b = null; try{ b = await M.blob(it.id); }catch(e){}
        if(media[idx] !== it) return;
        cur = { it, b };
        if(!b){ stage.append(el("p", "wmemempty", "読みこめませんでした")); return; }
        url = URL.createObjectURL(b);
        if(it.kind === "video"){ const v = el("video"); v.src = url; v.controls = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.loop = true; stage.append(v); v.play().catch(() => {}); }
        else { const im = el("img"); im.src = url; im.alt = "写真"; stage.append(im); }
      }
      let sx = null, sy = 0;
      stage.addEventListener("touchstart", e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
      stage.addEventListener("touchend", e => { if(sx == null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null; if(media.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) show(idx + (dx < 0 ? 1 : -1)); }, { passive: true });
      bSave.addEventListener("click", async () => {
        if(!cur || !cur.b) return;
        const d = new Date(cur.it.at), name = "KOTSUNZ_" + d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + "_" + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds()) + (cur.b.type.includes("mp4") ? ".mp4" : cur.b.type.includes("webm") ? ".webm" : ".jpg");
        const f = new File([cur.b], name, { type: cur.b.type });
        if(isIOS() && navigator.canShare && navigator.canShare({ files: [f] })){ try{ await navigator.share({ files: [f], title: "コツンズ" }); }catch(e){} return; }
        const a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
      });
      // 消す：もう一度押すと消える（まちがえて消さないように）
      bDel.addEventListener("click", async () => {
        if(!cur) return;
        if(!armed){ armed = 1; bDel.textContent = "もう一度で消す"; bDel.classList.add("arm"); setTimeout(() => { if(armed){ armed = 0; bDel.textContent = "消す"; bDel.classList.remove("arm"); } }, 3000); return; }
        try{ await M.remove(cur.it.id); }catch(e){ return; }
        const gone = cur.it; media.splice(idx, 1); const j = its.indexOf(gone); if(j >= 0) its.splice(j, 1);
        if(!media.length){ close(); if(its.length) dayView(k, its); else calendar(); return; }
        dayView(k, its); P.bg.append(box); P.back.onclick = close; show(idx);
      });
      show(idx);
    }
    calendar();
  }

  // ---------- マップ（位置情報 → コツンズの世界の地図に） ----------
  let geoWatch = null;
  function openMap(){
    const P = panel("コツンズマップ", SVG.map);
    const wrap = el("div", "wmapv kzm"); const host = el("div", "kzm-host");
    wrap.append(host);
    const ask = el("div", "wmapask");
    const go = el("button", "btn primary", "位置情報をつかって地図を出す"); go.type = "button";
    const msg = el("p", "wmapmsg", "");
    const hd = el("b", null, "いる場所が、コツンズの世界に");
    if(window.kzInfo) hd.append(window.kzInfo.btn("まわり約500mの道や公園の形を OpenStreetMap からもらって、コツンズの絵にして描きます。そのとき地図サーバーには、だいたいの範囲が伝わります。ほかのプレイヤーには送りません。"));
    ask.append(hd, go, msg);
    wrap.append(ask);
    const cards = el("div", "wmapcards");
    for(const [t, d] of [["場所でコツン", "決まった場所でコツンして、その地の限定キャラゲット"], ["出会いコツン", "近くにいるコツンプレーヤーとコツンしてマッチング"]]){ const c = el("div", "wmc"); c.append(el("b", null, t), el("small", null, d), el("span", "soon", "準備中")); cards.append(c); }
    P.body.append(wrap, cards);
    let alive = true;
    const draw = async (lat, lon) => {
      ask.classList.add("loading"); go.disabled = true; go.textContent = "世界をつくっています…";
      try{
        if(!window.KZMAP) throw new Error("nomap");
        const data = await window.KZMAP.fetchData(lat, lon);
        if(!alive) return;
        const A = API(); const f = A && A.partner();
        window.KZMAP.render(host, { lat, lon, data, partnerHtml: f ? A.draw(f) : "" });
        ask.remove(); wrap.classList.add("ready");
      }catch(e){
        if(!alive) return;
        ask.classList.remove("loading"); go.disabled = false; go.textContent = "もう一度ためす";
        msg.textContent = "地図のデータをもらえませんでした。電波のいい場所で、少しあとにもう一度ためしてください。";
        wrap.classList.add("notile");
      }
    };
    const start = () => {
      if(!navigator.geolocation){ msg.textContent = "このブラウザでは位置情報が使えません。"; return; }
      go.disabled = true; go.textContent = "さがしています…";
      navigator.geolocation.getCurrentPosition(pos => draw(pos.coords.latitude, pos.coords.longitude), err => {
        go.disabled = false; go.textContent = "もう一度ためす";
        msg.textContent = err && err.code === 1 ? "位置情報が許可されませんでした。設定で許可すると地図が出ます。" : "いまの場所がわかりませんでした。";
      }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
    };
    go.addEventListener("click", start);
    P.onClose = () => { alive = false; if(geoWatch != null){ navigator.geolocation.clearWatch(geoWatch); geoWatch = null; } };
  }

  // ---------- パソコンの左右の広告（サンプル） ----------
  (function(){
    for(const side of ["l", "r"]){
      const ad = el("aside", "wad wad-" + side); ad.setAttribute("aria-label", "広告（サンプル）");
      ad.innerHTML = '<span class="wadtag">広告（サンプル）</span><div class="wadbox"><b>ここに広告が入ります</b><small>300 × 600</small><span class="wadcta">くわしく見る</span></div>' +
        '<span class="wadtag">広告（サンプル）</span><div class="wadbox sm"><b>ここに広告が入ります</b><small>300 × 250</small><span class="wadcta">くわしく見る</span></div>';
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
  // 円（画像の外がわの石の輪）の上に立たせる。問題・選択肢・自分のHPがスクロールなしで入る大きさに合わせる
  function stage(n){
    const W = game.clientWidth || 390, H = window.innerHeight || 800;
    const hud = $("g-me"); const hb = hud && hud.offsetHeight ? Math.max(0, H - hud.getBoundingClientRect().top) : 0;
    const gt = game.querySelector(".gtop"); const gtB = gt ? gt.offsetTop + gt.offsetHeight : 48;
    const avail = H - hb - 8 - lowerNeed();
    const minS = H < 620 ? 140 : 176;
    const base = n <= 2 ? 86 : n <= 4 ? 74 : n <= 6 ? 64 : n <= 8 ? 54 : 47;
    let sc0 = clamp(Math.min(W / 390, H / 740), .74, 1.15);
    const ryMax = .228 * W, ryMin = .1 * W, LB = 40;          // LB = 名前とHPの高さ
    // 下があいているときは、キャラを少し大きくして円も広く使う
    const room = avail - (gtB + base * sc0 * .9 + 6 + 2 * ryMax + LB);
    if(room > 0) sc0 = Math.min(sc0 * (1 + Math.min(.22, room / 400)), 1.3);
    const T = gtB + base * sc0 * .9 + 6;                       // 奥の列の足もと
    const maxS = T + 2 * ryMax + LB;
    const stageH = Math.round(clamp(avail, minS, Math.max(minS, maxS)));
    const B = stageH - LB;
    const ry = clamp((B - T) / 2, ryMin, ryMax);
    let cy = B - ry; if(cy > .808 * W) cy = .808 * W;          // 絵は下にずらせないので、円の中心はここまで
    const off = Math.max(0, .808 * W - cy);
    const shrink = clamp(ry / ryMax * 1.3, .62, 1);
    game.style.setProperty("--off", (-off).toFixed(1) + "px");
    game.style.setProperty("--stageH", stageH + "px");
    game.style.setProperty("--padB", Math.round(hb + 6) + "px");
    game.style.setProperty("--imgB", (W * 1672 / 941 - off).toFixed(0) + "px");
    const half = base * sc0 * shrink / 2 + 18;
    return { W, cx: W / 2, cy, rx: Math.min((n >= 8 ? .43 : .41) * W, W / 2 - half), ry, sc: sc0 * shrink, base };
  }
  function layoutRoster(){
    const kids = [...roster.children].filter(c => c.classList && c.classList.contains("rs"));
    const n = kids.length; if(!n) return;
    roster.classList.toggle("w-crowd", n >= 8);
    const g = stage(n);
    let me = kids.findIndex(k => k.classList.contains("me")); if(me < 0) me = 0;
    for(let j = 0; j < n; j++){
      const k = kids[(me + j) % n];
      // 人数が多いときは、左右のはし（たてに重なりやすい）をあけて、上と下に広げる
      const a0 = Math.PI / 2 + 2 * Math.PI * j / n, a = a0 + (n >= 7 ? .2 : n >= 5 ? .1 : 0) * Math.sin(2 * a0);
      const x = g.cx + g.rx * Math.cos(a), y = g.cy + g.ry * Math.sin(a);
      const depth = (Math.sin(a) + 1) / 2;
      const s = (j === 0 ? 1.12 : .86 + .14 * depth) * g.sc;
      k.style.left = x.toFixed(1) + "px"; k.style.top = y.toFixed(1) + "px";
      k.style.setProperty("--sz", Math.round(g.base * s) + "px");
      k.style.setProperty("--i", String(j));
      // 名前とHPはいつも絵より手前（後ろの人の名前がかくれないように）。並びは奥から手前
      k.style.setProperty("--z", String(10 + Math.round(depth * 40) + (j === 0 ? 50 : 0)));
      k.classList.remove("atkr"); delete k.dataset.rank;
    }
    // 攻撃のとき：攻撃する人（1位〜3位）が真ん中に出て、ほかの人へ線をのばす
    if(atkState && performance.now() < atkState.until){
      const A = atkState.list.filter(a => kids.some(k => k.dataset.id === a.id)); const nA = A.length;
      const gap = Math.min(g.W * .26, 110);
      A.forEach((a, i) => {
        const k = kids.find(x => x.dataset.id === a.id); if(!k) return;
        k.style.left = (g.cx + (i - (nA - 1) / 2) * gap).toFixed(1) + "px";
        k.style.top = (g.cy + g.ry * .25 - (a.rank === 1 ? 8 : 0)).toFixed(1) + "px";
        k.style.setProperty("--z", "190"); k.classList.add("atkr"); k.dataset.rank = String(a.rank);
      });
      requestAnimationFrame(() => setTimeout(drawLines, 380));
    }else clearLines();
  }
  let atkState = null;
  const lineSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); lineSvg.setAttribute("class", "watklines"); lineSvg.setAttribute("aria-hidden", "true");
  function clearLines(){ lineSvg.textContent = ""; if(lineSvg.parentNode) lineSvg.remove(); }
  function drawLines(){
    if(!atkState || performance.now() > atkState.until) return clearLines();
    if(lineSvg.parentNode !== roster) roster.append(lineSvg);
    lineSvg.textContent = "";
    const pos = id => { const k = [...roster.children].find(x => x.dataset && x.dataset.id === id); if(!k) return null; return [parseFloat(k.style.left), parseFloat(k.style.top) - (parseFloat(getComputedStyle(k).getPropertyValue("--sz")) || 60) * .45]; };
    const COL = ["#ffd24a", "#dfe6ff", "#ff9f5a"];
    for(const a of atkState.list){
      const p0 = pos(a.id); if(!p0) continue;
      for(const t of atkState.targets){
        const p1 = pos(t); if(!p1) continue;
        const ln = document.createElementNS("http://www.w3.org/2000/svg", "line");
        ln.setAttribute("x1", p0[0]); ln.setAttribute("y1", p0[1]); ln.setAttribute("x2", p1[0]); ln.setAttribute("y2", p1[1]);
        ln.setAttribute("stroke", COL[(a.rank || 1) - 1] || COL[0]); ln.setAttribute("class", "wline r" + a.rank);
        lineSvg.append(ln);
      }
    }
  }
  window.KZ_HOOK = window.KZ_HOOK || {};
  window.KZ_HOOK.atk = m => {
    const list = (m.atk || []).slice(0, 3); if(!list.length) return;
    atkState = { list, targets: Object.keys(m.taken || {}), until: performance.now() + 2600 };
    layoutRoster();
    setTimeout(() => { atkState = null; clearLines(); layoutRoster(); }, 2650);
  };
  let lq = 0; const relayout = () => { if(lq) return; lq = requestAnimationFrame(() => { lq = 0; if(root.dataset.scr === "game") layoutRoster(); }); };
  if(roster) new MutationObserver(() => { setArena(); layoutRoster(); }).observe(roster, { childList: true });
  for(const id of ["g-card", "g-choices", "g-res", "g-ghost"]){ const e = $(id); if(e) new MutationObserver(relayout).observe(e, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); }
  { const sp = $("g-sp"); if(sp) new MutationObserver(relayout).observe(sp, { attributes: true, attributeFilter: ["hidden"], childList: true }); }
  new MutationObserver(() => { if(root.dataset.scr === "game"){ setArena(); entrance(); layoutRoster(); } else if(root.dataset.scr !== "end") arenaKey = ""; }).observe(root, { attributes: true, attributeFilter: ["data-scr"] });
  let rt = 0; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(layoutRoster, 80); });

  // ---------- 「出る」「部屋を出る」は、カメラと同じ「ホーム」ボタンに ----------
  for(const id of ["b-leave", "b-leave2"]){ const b = $(id); if(!b) continue; b.classList.add("whome"); b.innerHTML = '<span class="whi">' + SVG.home + '</span><span>ホーム</span>'; b.setAttribute("aria-label", "部屋を出てホームにもどる"); }
})();
