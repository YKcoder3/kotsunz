/* コツン ソーシャル（ワールド表示のとき）
   ・コツンコール：House Party のような通話の部屋。フレンドに「コツン依頼」を送って呼ぶ
   ・コツンコンタクト：フレンドとのDM（文字・写真・結果）と、電話
   ・コツンSNS：フレンドの写真・バトル結果・学び。「みんな」には結果と称号だけ（本人が公開をえらんだときだけ）
   しくみ
   ・フレンドになるとき、たがいの公開かぎを交換し、メッセージ・写真・フレンド向けの投稿は暗号化してから送る（AES-GCM）
   ・送り先は対戦と同じ公開のMQTTサーバー。中身は暗号化されているので、ほかの人には読めない
   ・通話の音声・映像はスマホどうしで直接（WebRTC）。サーバーには流れない
   ・本物のお金・広告・個人情報（本名・連絡先）はあつかわない */
(function(){
  "use strict";
  const root = document.documentElement;
  if(!root.classList.contains("world")) return;
  const $ = id => document.getElementById(id);
  const API = () => window.KZ_API || null;
  const el = (t, c, x) => { const e = document.createElement(t); if(c) e.className = c; if(x != null) e.textContent = x; return e; };
  const TP = "kotsunz-soc/v1/";
  const A32 = "abcdefghijkmnpqrstuvwxyz23456789";
  const rid = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => A32[x % 32]).join("");
  const te = new TextEncoder(), td = new TextDecoder();
  const b64 = buf => { const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ""; for(let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const now = () => Date.now();
  const clean = v => String(v || "").replace(/[^a-z0-9]/g, "").slice(0, 16);
  const nm = v => String(v || "").replace(/[\u0000-\u001f]/g, "").slice(0, 10) || "ゲスト";
  const txt = v => String(v || "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").slice(0, 300);
  const toast = t => { const A = API(); if(A) A.toast(t); };
  const okImg = v => typeof v === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 400000 ? v : null;
  const time = t => { const d = new Date(t || 0), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" }); };

  // ---------------------------------------------------------------- 保存
  let uid = "", ST = null;
  const skey = () => "kz-soc:" + uid;
  function load(){
    try{ ST = JSON.parse(localStorage.getItem(skey()) || "null"); }catch(e){ ST = null; }
    if(!ST || typeof ST !== "object") ST = {};
    for(const k of ["friends", "reqIn", "reqOut", "msgs", "blocked", "seen", "likes"]) if(!ST[k] || typeof ST[k] !== "object" || Array.isArray(ST[k])) ST[k] = {};
    if(!Array.isArray(ST.feed)) ST.feed = [];
  }
  function save(){
    for(let i = 0; i < 8; i++){
      try{ localStorage.setItem(skey(), JSON.stringify(ST)); return true; }
      catch(e){ if(!dropOldPhoto()) return false; }
    }
    return false;
  }
  // いっぱいになったら、いちばん古い写真から消す（文字は残す）
  function dropOldPhoto(){
    let best = null;
    for(const list of [ST.feed, ...Object.values(ST.msgs)]) for(const m of list) if(m.img && (!best || m.at < best.at)) best = m;
    for(const c of Object.values(cacheFeed)) for(const m of c.posts || []) if(m.img && (!best || m.at < best.at)) best = m;
    if(!best) return false; delete best.img; best.gone = 1; return true;
  }

  // ---------------------------------------------------------------- かぎ
  let myPriv = null, myFk = null;
  const pairCache = new Map(), fkCache = new Map();
  async function ensureId(){
    if(ST.me && ST.me.priv && ST.me.pub && ST.me.id && ST.fk){
      myPriv = await crypto.subtle.importKey("jwk", ST.me.priv, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]);
    }else{
      const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
      const pub = b64(await crypto.subtle.exportKey("raw", kp.publicKey));
      const priv = await crypto.subtle.exportKey("jwk", kp.privateKey);
      const h = new Uint8Array(await crypto.subtle.digest("SHA-256", ub64(pub)));
      ST.me = { id: [...h.slice(0, 10)].map(x => A32[x % 32]).join(""), pub, priv };
      ST.fk = b64(crypto.getRandomValues(new Uint8Array(32)));
      save(); myPriv = kp.privateKey;
    }
    myFk = await crypto.subtle.importKey("raw", ub64(ST.fk), "AES-GCM", false, ["encrypt", "decrypt"]);
    window.KZ_SID = ST.me.id;
  }
  // 相手の公開かぎが、名のった番号と合っているか（なりすまし防止）
  async function idOf(pub){ const h = new Uint8Array(await crypto.subtle.digest("SHA-256", ub64(pub))); return [...h.slice(0, 10)].map(x => A32[x % 32]).join(""); }
  async function pairKey(fid, pub){
    if(pairCache.has(fid)) return pairCache.get(fid);
    const p = pub || (ST.friends[fid] && ST.friends[fid].pub); if(!p) return null;
    const k = await crypto.subtle.importKey("raw", ub64(p), { name: "ECDH", namedCurve: "P-256" }, false, []);
    const key = await crypto.subtle.deriveKey({ name: "ECDH", public: k }, myPriv, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    pairCache.set(fid, key); return key;
  }
  async function friendFk(fid){
    if(fkCache.has(fid)) return fkCache.get(fid);
    const f = ST.friends[fid]; if(!f || !f.fk) return null;
    const k = await crypto.subtle.importKey("raw", ub64(f.fk), "AES-GCM", false, ["decrypt"]); fkCache.set(fid, k); return k;
  }
  async function seal(key, obj){ const iv = crypto.getRandomValues(new Uint8Array(12)); const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, te.encode(JSON.stringify(obj))); return { iv: b64(iv), c: b64(c) }; }
  async function unseal(key, box){ if(!key || !box || !box.iv || !box.c) return null; try{ return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub64(box.iv) }, key, ub64(box.c)))); }catch(e){ return null; } }

  // ---------------------------------------------------------------- 通信
  let mq = null, ready = false;
  function pub(topic, obj, retain){ if(!mq) return; try{ mq.publish(topic, obj === "" ? "" : JSON.stringify(obj), { qos: 1, retain: !!retain }); }catch(e){} }
  function sub(t){ if(mq) try{ mq.subscribe(t, { qos: 1 }); }catch(e){} }
  function openMq(url){
    return new Promise(res => {
      let done = false, c;
      try{ c = mqtt.connect(url, { clientId: "kzs_" + rid(10), clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 6000, protocolVersion: 4 }); }catch(e){ return res(null); }
      const t = setTimeout(() => { if(done) return; done = true; try{ c.end(true); }catch(e){} res(null); }, 7000);
      c.once("connect", () => { if(done) return; done = true; clearTimeout(t); res(c); });
      c.on("error", () => {});
    });
  }
  async function connect(){
    const A = API(); if(!A || typeof mqtt === "undefined") return;
    for(const url of A.brokers()){ const c = await openMq(url); if(c){ mq = c; break; } }
    if(!mq){ setTimeout(connect, 15000); return; }
    mq.on("message", (t, b) => { onMsg(t, b).catch(() => {}); });
    mq.on("connect", subscribeAll);
    subscribeAll();
  }
  function subscribeAll(){
    const me = ST.me.id;
    for(const t of ["in/" + me, "rq/" + me + "/+", "ac/" + me + "/+", "mb/" + me + "/+"]) sub(TP + t);
    for(const fid of Object.keys(ST.friends)) sub(TP + "feed/" + fid);
    if(pubOn) sub(TP + "pub/+");
    ready = true;
    for(const id of Object.keys(ST.reqOut)) sendReq(id);
    publishFeed(); for(const fid of Object.keys(ST.friends)){ if(!ST.friends[fid].sentAc) sendAc(fid); publishMailbox(fid); }
    flushOutbox();
  }

  // ---------------------------------------------------------------- フレンド
  async function sendReq(to){
    to = clean(to); if(!to || to === ST.me.id || ST.friends[to]) return;
    ST.reqOut[to] = ST.reqOut[to] || { at: now(), name: "" }; save();
    pub(TP + "rq/" + to + "/" + ST.me.id, { t: "req", f: ST.me.id, n: myName(), pub: ST.me.pub, at: now() }, true);
  }
  async function sendAc(fid){
    const f = ST.friends[fid]; if(!f) return; const k = await pairKey(fid); if(!k) return;
    pub(TP + "ac/" + fid + "/" + ST.me.id, { t: "ac", f: ST.me.id, n: myName(), pub: ST.me.pub, fk: await seal(k, { fk: ST.fk }) }, true);
    f.sentAc = 1; save();
  }
  async function addFriend(id, name, pubk){
    if(ST.blocked[id] || id === ST.me.id) return false;
    if(await idOf(pubk) !== id) return false;
    const old = ST.friends[id];
    ST.friends[id] = Object.assign(old || { since: now() }, { name: nm(name), pub: pubk });
    delete ST.reqIn[id]; delete ST.reqOut[id]; pairCache.delete(id);
    save(); sub(TP + "feed/" + id);
    pub(TP + "rq/" + ST.me.id + "/" + id, "", true);    // 自分あての申請の取り消し
    return true;
  }
  async function accept(id){
    const r = ST.reqIn[id]; if(!r) return;
    if(await addFriend(id, r.name, r.pub)){ await sendAc(id); publishMailbox(id); toast(nm(r.name) + "とフレンドになりました"); }
    refresh();
  }
  function decline(id){ delete ST.reqIn[id]; save(); pub(TP + "rq/" + ST.me.id + "/" + id, "", true); refresh(); }
  function block(id){
    const f = ST.friends[id] || ST.reqIn[id] || {};
    ST.blocked[id] = { name: f.name || "", at: now() }; delete ST.friends[id]; delete ST.reqIn[id]; delete ST.msgs[id]; delete cacheFeed[id];
    save(); try{ mq && mq.unsubscribe(TP + "feed/" + id); }catch(e){}
    pub(TP + "rq/" + ST.me.id + "/" + id, "", true); toast("ブロックしました"); refresh();
  }
  const myName = () => { const A = API(); return nm(A ? A.myName() : ""); };
  const fname = id => (ST.friends[id] && ST.friends[id].name) || (party && party.names[id]) || "フレンド";

  // ---------------------------------------------------------------- 受信
  const cacheFeed = {}, cachePub = {};
  async function onMsg(topic, buf){
    const s = buf.toString(); if(!s) return;
    let m; try{ m = JSON.parse(s); }catch(e){ return; } if(!m || typeof m !== "object") return;
    const me = ST.me.id; const rest = topic.slice(TP.length).split("/");
    if(rest[0] === "rq" && rest[1] === me){
      const f = clean(m.f); if(!f || f !== rest[2] || ST.blocked[f] || ST.friends[f] || typeof m.pub !== "string") return;
      if(await idOf(m.pub) !== f) return;
      if(ST.reqOut[f]){ await addFriend(f, m.n, m.pub); await sendAc(f); toast(nm(m.n) + "とフレンドになりました"); refresh(); return; }
      ST.reqIn[f] = { name: nm(m.n), pub: m.pub, at: Number(m.at) || now() }; save(); refresh(); badge();
      return;
    }
    if(rest[0] === "ac" && rest[1] === me){
      const f = clean(m.f); if(!f || f !== rest[2] || ST.blocked[f] || typeof m.pub !== "string") return;
      if(!ST.friends[f] && !ST.reqOut[f]) return;
      if(!ST.friends[f]){ if(!await addFriend(f, m.n, m.pub)) return; toast(nm(m.n) + "とフレンドになりました"); }
      else ST.friends[f].name = nm(m.n);
      const inner = await unseal(await pairKey(f), m.fk);
      if(inner && typeof inner.fk === "string"){ ST.friends[f].fk = inner.fk; fkCache.delete(f); save(); sub(TP + "feed/" + f); }
      if(!ST.friends[f].sentAc) await sendAc(f);
      refresh(); return;
    }
    if(rest[0] === "mb" && rest[1] === me){
      const f = clean(rest[2]); if(!ST.friends[f]) return;
      const inner = await unseal(await pairKey(f), m); if(!inner || !Array.isArray(inner.msgs)) return;
      let got = 0; for(const x of inner.msgs) if(mergeMsg(f, x)) got++;
      if(got){ save(); refresh(); badge(); }
      return;
    }
    if(rest[0] === "feed"){
      const f = clean(rest[1]); if(!ST.friends[f]) return;
      const inner = await unseal(await friendFk(f), m); if(!inner) return;
      cacheFeed[f] = { name: nm(inner.name), at: Number(inner.at) || 0, party: inner.party && inner.party.id ? { id: clean(inner.party.id), at: Number(inner.party.at) || 0, n: Number(inner.party.n) || 1, mode: inner.party.mode === "video" ? "video" : "voice" } : null,
        posts: (Array.isArray(inner.posts) ? inner.posts : []).slice(0, 20).map(p => cleanPost(p, f)).filter(Boolean) };
      if(ST.friends[f]) ST.friends[f].name = cacheFeed[f].name;
      refresh(); return;
    }
    if(rest[0] === "pub"){
      const f = clean(rest[1]); if(!f || ST.blocked[f] || (ST.hide && ST.hide[f])) return;
      cachePub[f] = { name: nm(m.name), posts: (Array.isArray(m.posts) ? m.posts : []).slice(0, 10).map(p => cleanPost(p, f, true)).filter(Boolean) };
      refresh(); return;
    }
    if(rest[0] === "in" && rest[1] === me){
      const f = clean(m.f); if(!ST.friends[f] && !(party && party.names[f])) return;
      const k = ST.friends[f] ? await pairKey(f) : null; if(!k) return;
      const inner = await unseal(k, m.e); if(!inner) return;
      onLive(f, inner);
    }
  }
  function cleanCard(c){
    if(!c || typeof c !== "object") return null;
    const o = { kind: ["result", "title", "learn"].includes(c.kind) ? c.kind : "result" };
    for(const k of ["place", "n", "correct", "total", "delta"]) if(c[k] != null && isFinite(c[k])) o[k] = Math.round(Number(c[k]));
    if(c.avg != null && isFinite(c.avg)) o.avg = Math.round(Number(c.avg));
    for(const k of ["mode", "div", "title", "q", "a", "arena"]) if(c[k]) o[k] = txt(c[k]).slice(0, 120);
    if(Array.isArray(c.titles)) o.titles = c.titles.slice(0, 5).map(x => txt(x).slice(0, 30));
    return o;
  }
  function cleanPost(p, from, pubOnly){
    if(!p || typeof p !== "object" || !p.id) return null;
    const o = { id: clean(p.id), f: from, at: Number(p.at) || 0, card: cleanCard(p.card) };
    if(!pubOnly){ o.x = txt(p.x); o.img = okImg(p.img); }
    if(pubOnly && !o.card) return null;
    return o;
  }
  function mergeMsg(f, x){
    if(!x || !x.id) return false; const list = ST.msgs[f] = ST.msgs[f] || [];
    const id = clean(x.id); if(list.some(m => m.id === id)) return false;
    const m = { id, me: false, at: Number(x.at) || now(), x: txt(x.x), img: okImg(x.img), card: cleanCard(x.card), k: ["wave", "call", "like"].includes(x.k) ? x.k : null };
    list.push(m); list.sort((a, b) => a.at - b.at); if(list.length > 300) list.splice(0, list.length - 300);
    return true;
  }
  function onLive(f, m){
    if(m.t === "msg" && m.m){ if(mergeMsg(f, m.m)){ save(); refresh(); badge(); if(!(view && view.kind === "thread" && view.fid === f)) toast("💬 " + fname(f) + "：" + (m.m.x || (m.m.img ? "写真" : m.m.card ? "結果" : "")).slice(0, 20)); } return; }
    if(m.t === "like" && m.post){ const id = clean(m.post); ST.likes[id] = (ST.likes[id] || 0) + 1; save(); refresh(); return; }
    if(m.t === "wave" && m.party){ showWave(f, clean(m.party), m.mode === "video" ? "video" : "voice"); return; }
    if(m.t === "game" && m.code && party && party.host === f){ showGame(f, String(m.code).replace(/[^0-9a-z]/gi, "").slice(0, 8)); return; }
    callMsg(f, m);
  }

  // ---------------------------------------------------------------- 送信（DM・投稿）
  async function liveTo(fid, obj){ const k = await pairKey(fid); if(!k) return; pub(TP + "in/" + fid, { f: ST.me.id, e: await seal(k, obj) }); }
  async function publishMailbox(fid){
    const k = await pairKey(fid); if(!k) return;
    let mine = (ST.msgs[fid] || []).filter(m => m.me).slice(-40).map(m => ({ id: m.id, at: m.at, x: m.x || "", img: m.img || null, card: m.card || null, k: m.k || null }));
    // 大きすぎるときは古い写真から外す（だいたい 200KB まで）
    let size = JSON.stringify(mine).length;
    for(const m of mine){ if(size < 200000) break; if(m.img){ size -= m.img.length; m.img = null; } }
    pub(TP + "mb/" + fid + "/" + ST.me.id, await seal(k, { msgs: mine }), true);
  }
  async function sendDM(fid, data){
    if(!ST.friends[fid]) return;
    const m = Object.assign({ id: rid(10), me: true, at: now() }, data);
    (ST.msgs[fid] = ST.msgs[fid] || []).push(m); save(); refresh();
    await liveTo(fid, { t: "msg", m: { id: m.id, at: m.at, x: m.x || "", img: m.img || null, card: m.card || null, k: m.k || null } });
    publishMailbox(fid);
  }
  async function publishFeed(){
    if(!ST.me) return;
    let posts = ST.feed.slice(-15).reverse().map(p => ({ id: p.id, at: p.at, x: p.x || "", img: p.img || null, card: p.card || null }));
    let size = JSON.stringify(posts).length;
    for(let i = posts.length - 1; i >= 0 && size > 200000; i--) if(posts[i].img){ size -= posts[i].img.length; posts[i].img = null; }
    pub(TP + "feed/" + ST.me.id, await seal(myFk, { name: myName(), at: now(), posts, party: party && party.host === ST.me.id ? { id: party.id, at: party.at, n: party.members.length, mode: party.mode } : null }), true);
    const pubs = ST.feed.filter(p => p.pub && p.card).slice(-8).reverse().map(p => ({ id: p.id, at: p.at, card: p.card }));
    pub(TP + "pub/" + ST.me.id, pubs.length ? { name: myName(), posts: pubs } : "", true);
  }
  function post(data){
    const p = Object.assign({ id: rid(10), at: now() }, data);
    ST.feed.push(p); if(ST.feed.length > 40) ST.feed.splice(0, ST.feed.length - 40); save(); publishFeed(); refresh();
    toast(p.pub ? "コツンSNSに投稿しました（結果はみんなにも公開）" : "コツンSNSに投稿しました（フレンドに公開）");
  }
  // カメラなど、ほかの画面から来た送りもの
  function flushOutbox(){
    const k = "kz-soc-out:" + uid; let list; try{ list = JSON.parse(localStorage.getItem(k) || "[]"); }catch(e){ list = []; }
    if(!Array.isArray(list) || !list.length) return;
    localStorage.removeItem(k);
    for(const it of list){ const img = okImg(it.img); if(!img) continue; if(it.to === "feed") post({ img, x: txt(it.x) }); else if(ST.friends[clean(it.to)]) sendDM(clean(it.to), { img }); }
  }

  // ---------------------------------------------------------------- 写真を小さく
  function shrink(file, max){
    return new Promise(res => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, (max || 640) / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", .72)); };
      img.onerror = () => { URL.revokeObjectURL(url); res(null); };
      img.src = url;
    });
  }
  function pickPhoto(cb){ const i = el("input"); i.type = "file"; i.accept = "image/*"; i.onchange = async () => { const f = i.files && i.files[0]; if(f){ const d = await shrink(f, 640); if(d) cb(d); } }; i.click(); }

  // ---------------------------------------------------------------- 画面
  let view = null;     // { kind, fid?, P }
  function panel(title, cls){
    closePanel();
    const bg = el("div", "wpanel" + (cls ? " " + cls : "")); const box = el("div", "wpbox"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", title);
    const h = el("div", "wph"); const back = el("button", "wpback"); back.type = "button"; back.setAttribute("aria-label", "もどる"); back.textContent = "‹";
    const tt = el("b", null, title); const x = el("button", "wx"); x.type = "button"; x.setAttribute("aria-label", "閉じる"); x.textContent = "×"; x.addEventListener("click", closePanel);
    h.append(back, tt, x); const body = el("div", "wpbody"); box.append(h, body); bg.append(box); document.body.append(bg);
    bg.addEventListener("click", e => { if(e.target === bg) closePanel(); });
    const P = { bg, body, back, title: tt }; back.onclick = () => openHub(); return P;
  }
  function closePanel(){ const old = document.querySelector(".wpanel.wsoc"); if(old) old.remove(); view = null; dockShow(); }
  document.addEventListener("keydown", e => { if(e.key === "Escape" && view) closePanel(); });
  const note = t => el("p", "wnote", t);
  function avatar(name, big){ const a = el("span", "wfav" + (big ? " big" : ""), (name || "?").slice(0, 1)); return a; }
  function refresh(){ if(!view) return; if(view.kind === "hub") openHub(); else if(view.kind === "contact") openContact(); else if(view.kind === "thread") openThread(view.fid, true); else if(view.kind === "sns") openSNS(view.tab, true); else if(view.kind === "call") renderCall(); }
  function unread(){ let n = Object.keys(ST.reqIn).length; for(const [fid, list] of Object.entries(ST.msgs)){ const s = ST.seen[fid] || 0; n += list.filter(m => !m.me && m.at > s).length; } return n; }
  function badge(){ const b = document.querySelector(".wnb-friend"); if(!b) return; let d = b.querySelector(".wnbad"); const n = ST ? unread() : 0; if(!d){ d = el("span", "wnbad"); b.append(d); } d.textContent = n > 99 ? "99+" : String(n); d.hidden = !n; }

  // ---------- フレンドのトップ：3つの大きなえらぶもの ----------
  function openHub(){
    const P = panel("フレンド", "wsoc"); view = { kind: "hub", P }; P.back.hidden = true;
    if(!ST.me){ P.body.append(el("div", "wempty", "じゅんび中です。少しまってね。")); return; }
    const opts = [
      ["call", "コツンコール", "House Party のような通話の部屋。フレンドに「コツン依頼」を送って呼ぶ", () => openCall()],
      ["contact", "コツンコンタクト", "フレンドとDM・写真・電話", () => openContact()],
      ["sns", "コツンSNS", "フレンドやみんなのバトル結果・写真・学び", () => openSNS("friends")]
    ];
    const live = Object.entries(cacheFeed).filter(([, c]) => c.party && now() - c.party.at < 3 * 3600e3);
    for(const [k, t, d, go] of opts){
      const b = el("button", "wbig wbig-" + k); b.type = "button";
      const ic = el("span", "wbigi"); ic.innerHTML = ICON[k]; const tx = el("span", "wbigt"); tx.append(el("b", null, t), el("small", null, d));
      b.append(ic, tx);
      if(k === "contact"){ const n = unread(); if(n){ b.append(el("span", "wbigbad", String(n))); } }
      if(k === "call" && (live.length || party)){ b.append(el("span", "wbigbad live", party ? "通話中" : live.length + "つ開催中")); }
      b.addEventListener("click", go); P.body.append(b);
    }
    P.body.append(note("フレンドは、たがいにフレンドコードを入れるか、バトルの結果画面の「フレンド申請」でなれます。メッセージと写真は暗号化して送り、フレンドにしか読めません。"));
  }

  // ---------- コツンコンタクト（インスタのDMのような一覧） ----------
  function openContact(){
    const P = panel("コツンコンタクト", "wsoc"); view = { kind: "contact", P };
    const top = el("div", "wcodebox");
    const my = el("div", "wmycode"); my.append(el("small", null, "あなたのフレンドコード"), el("b", null, ST.me.id.replace(/(.{5})/, "$1-")));
    const cp = el("button", "btn ghost small", "コピー"); cp.type = "button"; cp.addEventListener("click", async () => { try{ await navigator.clipboard.writeText(ST.me.id); toast("コピーしました"); }catch(e){} });
    my.append(cp);
    const form = el("form", "waddf"); const inp = el("input"); inp.placeholder = "フレンドコードを入れる"; inp.setAttribute("aria-label", "フレンドコード"); inp.autocapitalize = "off"; inp.maxLength = 12;
    const go = el("button", "btn primary small", "申請"); go.type = "submit"; form.append(inp, go);
    form.addEventListener("submit", e => { e.preventDefault(); const v = clean(inp.value.toLowerCase().replace(/-/g, "")); if(v.length !== 10){ toast("10文字のコードを入れてね"); return; } if(v === ST.me.id){ toast("自分のコードです"); return; } sendReq(v); inp.value = ""; toast("フレンド申請を送りました"); refresh(); });
    top.append(my, form); P.body.append(top);
    const reqs = Object.entries(ST.reqIn);
    if(reqs.length){
      P.body.append(el("div", "wsech", "フレンド申請"));
      for(const [id, r] of reqs){ const row = el("div", "wfrow"); const tx = el("div", "wftx"); tx.append(el("b", null, r.name), el("small", null, "フレンド申請が来ています"));
        const ok = el("button", "btn primary small", "OK"); ok.type = "button"; ok.addEventListener("click", () => accept(id));
        const no = el("button", "btn ghost small", "ことわる"); no.type = "button"; no.addEventListener("click", () => decline(id));
        row.append(avatar(r.name), tx, ok, no); P.body.append(row); }
    }
    const outs = Object.keys(ST.reqOut); if(outs.length) P.body.append(el("div", "wsub2", "申請中 " + outs.length + "人（相手がOKするとフレンドになります）"));
    P.body.append(el("div", "wsech", "メッセージ"));
    const fids = Object.keys(ST.friends).sort((a, b) => lastAt(b) - lastAt(a));
    if(!fids.length) P.body.append(el("div", "wempty", "まだフレンドがいません。上のコードを友達と交換するか、バトルの結果画面から申請してね。"));
    for(const fid of fids){
      const f = ST.friends[fid]; const list = ST.msgs[fid] || []; const last = list[list.length - 1];
      const un = list.filter(m => !m.me && m.at > (ST.seen[fid] || 0)).length;
      const row = el("button", "wfrow wdm" + (un ? " un" : "")); row.type = "button";
      const tx = el("div", "wftx"); tx.append(el("b", null, f.name), el("small", null, last ? preview(last) : "メッセージを送ってみよう"));
      row.append(avatar(f.name), tx, el("span", "wtime", last ? time(last.at) : ""));
      if(un) row.append(el("span", "wdot", String(un)));
      row.addEventListener("click", () => openThread(fid)); P.body.append(row);
    }
  }
  const lastAt = fid => { const l = ST.msgs[fid] || []; return l.length ? l[l.length - 1].at : (ST.friends[fid] && ST.friends[fid].since) || 0; };
  const preview = m => (m.me ? "あなた：" : "") + (m.k === "wave" ? "👋 コツン依頼" : m.k === "call" ? "📞 電話" : m.k === "like" ? "❤ いいね" : m.x ? m.x.slice(0, 26) : m.img ? "📷 写真" : m.card ? "🏆 " + cardLine(m.card) : "");
  function cardLine(c){
    if(!c) return "";
    if(c.kind === "learn") return "学び：" + (c.q || "").slice(0, 30);
    if(c.kind === "title") return "称号「" + (c.titles && c.titles[0] || c.title || "") + "」をゲット";
    return (c.place ? c.place + "位 / " + c.n + "人" : "") + (c.correct != null ? "・正解 " + c.correct + (c.total ? "/" + c.total : "") : "") + (c.avg ? "・平均 " + (c.avg / 1000).toFixed(2) + "秒" : "");
  }
  function cardEl(c){
    const d = el("div", "wcard wcard-" + c.kind);
    if(c.kind === "learn"){ d.append(el("small", null, "おもしろい学び"), el("b", null, c.q || ""), el("span", "wca", "こたえ：" + (c.a || ""))); return d; }
    if(c.kind === "title"){ d.append(el("small", null, "称号ゲット！"), el("b", null, (c.titles || [c.title]).filter(Boolean).join("・"))); return d; }
    d.append(el("small", null, (c.mode || "バトル") + (c.arena ? "・" + c.arena : "")));
    d.append(el("b", null, c.place === 1 ? "🏆 優勝！" : c.place ? c.place + "位 / " + c.n + "人" : "バトル結果"));
    const st = el("div", "wcst");
    if(c.correct != null) st.append(el("span", null, "正解 " + c.correct + (c.total ? " / " + c.total : "")));
    if(c.avg) st.append(el("span", null, "平均 " + (c.avg / 1000).toFixed(2) + "秒"));
    if(c.div) st.append(el("span", null, c.div + (c.delta != null ? "（" + (c.delta >= 0 ? "+" : "") + c.delta + "pt）" : "")));
    if(c.title) st.append(el("span", null, "称号「" + c.title + "」"));
    if(c.titles && c.titles.length) st.append(el("span", "new", "NEW 称号 " + c.titles.join("・")));
    d.append(st); return d;
  }
  function openThread(fid, keep){
    const f = ST.friends[fid]; if(!f){ openContact(); return; }
    let P = keep && view && view.kind === "thread" && view.fid === fid ? view.P : null;
    const scrollBottom = !P || (P.log && P.log.scrollTop + P.log.clientHeight >= P.log.scrollHeight - 30);
    if(!P){ P = panel(f.name, "wsoc"); P.back.onclick = () => openContact();
      const acts = el("div", "wthacts");
      const c1 = el("button", "wfb"); c1.type = "button"; c1.setAttribute("aria-label", "音声で電話"); c1.innerHTML = ICON.phone; c1.addEventListener("click", () => startCall("voice", [fid]));
      const c2 = el("button", "wfb"); c2.type = "button"; c2.setAttribute("aria-label", "ビデオ通話"); c2.innerHTML = ICON.video; c2.addEventListener("click", () => startCall("video", [fid]));
      const mo = el("button", "wfb more"); mo.type = "button"; mo.setAttribute("aria-label", "ブロック"); mo.textContent = "…"; mo.addEventListener("click", () => { if(confirm(f.name + "をブロックしますか？（フレンドから外れ、メッセージも消えます）")) block(fid); });
      acts.append(c1, c2, mo); P.title.after(acts);
      P.log = el("div", "wchat");
      const form = el("form", "wcform"); const inp = el("input"); inp.type = "text"; inp.maxLength = 300; inp.placeholder = "メッセージ"; inp.setAttribute("aria-label", "メッセージ");
      const ph = el("button", "wfb"); ph.type = "button"; ph.setAttribute("aria-label", "写真を送る"); ph.innerHTML = ICON.camera; ph.addEventListener("click", () => pickPhoto(d => sendDM(fid, { img: d })));
      const send = el("button", "btn primary small", "送る"); send.type = "submit"; form.append(ph, inp, send);
      form.addEventListener("submit", e => { e.preventDefault(); const v = inp.value.trim(); if(!v) return; sendDM(fid, { x: v }); inp.value = ""; });
      const share = el("div", "wqshare");
      const s1 = el("button", "btn ghost small", "結果を送る"); s1.type = "button"; s1.addEventListener("click", () => { if(!lastCard){ toast("まだバトル結果がありません"); return; } sendDM(fid, { card: lastCard }); });
      const s2 = el("a", "btn ghost small", "カメラでとって送る"); s2.href = "./selfie.html?to=" + encodeURIComponent(fid);
      share.append(s1, s2);
      P.body.append(P.log, form, share);
      view = { kind: "thread", fid, P };
    }
    view = { kind: "thread", fid, P };
    const list = ST.msgs[fid] || []; P.log.textContent = "";
    if(!list.length) P.log.append(el("div", "wempty", "まだメッセージはありません。"));
    for(const m of list){
      const b = el("div", "wmsg" + (m.me ? " me" : "") + (m.k ? " sys" : ""));
      if(m.k === "wave") b.append(el("span", null, m.me ? "👋 コツン依頼を送りました" : "👋 コツン依頼が来ました"));
      else if(m.k === "call") b.append(el("span", null, m.me ? "📞 電話をかけました" : "📞 電話がありました"));
      if(m.img){ const im = el("img"); im.src = m.img; im.alt = "写真"; im.loading = "lazy"; b.append(im); } else if(m.gone) b.append(el("span", "wgone", "（古い写真は消えました）"));
      if(m.card) b.append(cardEl(m.card));
      if(m.x) b.append(el("span", null, m.x));
      b.append(el("small", null, time(m.at)));
      P.log.append(b);
    }
    ST.seen[fid] = now(); save(); badge();
    if(scrollBottom) requestAnimationFrame(() => { P.log.scrollTop = P.log.scrollHeight; });
  }

  // ---------- コツンSNS ----------
  let pubOn = false;
  function openSNS(tab, keep){
    tab = tab || "friends";
    if(tab === "all" && !pubOn){ pubOn = true; sub(TP + "pub/+"); }
    const P = keep && view && view.kind === "sns" ? view.P : panel("コツンSNS", "wsoc");
    view = { kind: "sns", tab, P }; P.body.textContent = "";
    const tabs = el("div", "seg small wtabs");
    for(const [k, l] of [["friends", "フレンド"], ["all", "みんな"]]){ const b = el("button", null, l); b.type = "button"; b.setAttribute("aria-pressed", k === tab ? "true" : "false"); b.addEventListener("click", () => openSNS(k, true)); tabs.append(b); }
    const comp = el("div", "wcomp");
    const ta = el("textarea"); ta.maxLength = 300; ta.rows = 2; ta.placeholder = "フレンドに一言（写真や結果もつけられる）"; ta.setAttribute("aria-label", "投稿の文");
    let img = null, card = null; const prev = el("div", "wcprev");
    const showPrev = () => { prev.textContent = ""; if(img){ const im = el("img"); im.src = img; im.alt = ""; prev.append(im); } if(card) prev.append(cardEl(card)); };
    const row = el("div", "wcrow");
    const ph = el("button", "btn ghost small", "写真"); ph.type = "button"; ph.addEventListener("click", () => pickPhoto(d => { img = d; showPrev(); }));
    const rs = el("button", "btn ghost small", "結果"); rs.type = "button"; rs.addEventListener("click", () => { if(!lastCard){ toast("まだバトル結果がありません"); return; } card = lastCard; showPrev(); });
    const lr = el("button", "btn ghost small", "学び"); lr.type = "button"; lr.addEventListener("click", () => { const L = learned[learned.length - 1]; if(!L){ toast("バトルで出た問題が、ここに入ります"); return; } card = { kind: "learn", q: L.q, a: L.a }; showPrev(); });
    const go = el("button", "btn primary small", "投稿"); go.type = "button";
    go.addEventListener("click", () => { const x = ta.value.trim(); if(!x && !img && !card){ ta.focus(); return; } post({ x, img, card }); ta.value = ""; img = null; card = null; showPrev(); openSNS(tab, true); });
    row.append(ph, rs, lr, go); comp.append(ta, prev, row);
    P.body.append(tabs);
    if(tab === "friends") P.body.append(comp);
    const list = el("div", "wfeed");
    const items = [];
    if(tab === "friends"){
      for(const p of ST.feed) items.push(Object.assign({ me: true, name: myName() }, p));
      for(const [fid, c] of Object.entries(cacheFeed)) for(const p of c.posts) items.push(Object.assign({ name: c.name, fid }, p));
    }else{
      for(const [fid, c] of Object.entries(cachePub)) if(fid !== ST.me.id) for(const p of c.posts) items.push(Object.assign({ name: c.name, fid, pubOnly: true }, p));
      for(const p of ST.feed) if(p.pub && p.card) items.push(Object.assign({ me: true, name: myName(), pubOnly: true }, p));
    }
    items.sort((a, b) => b.at - a.at);
    if(!items.length) list.append(el("div", "wempty", tab === "friends" ? "まだ投稿がありません。写真やバトル結果を投稿してみよう。" : "まだ公開された結果がありません。結果をシェアするとき「みんなにも公開」をえらぶと、ここに出ます。"));
    for(const p of items.slice(0, 60)){
      const c = el("article", "wpost");
      const h = el("div", "wph2"); h.append(avatar(p.name), el("b", null, p.name + (p.me ? "（あなた）" : "")), el("small", null, time(p.at)));
      c.append(h);
      if(p.img){ const im = el("img", "wpimg"); im.src = p.img; im.alt = p.name + "の写真"; im.loading = "lazy"; c.append(im); } else if(p.gone) c.append(el("span", "wgone", "（古い写真は消えました）"));
      if(p.card) c.append(cardEl(p.card));
      if(p.x && !p.pubOnly) c.append(el("p", "wptx", p.x));
      const ft = el("div", "wpft");
      if(p.me){ ft.append(el("span", "wlk", "❤ " + (ST.likes[p.id] || 0))); if(p.pub) ft.append(el("span", "wpubtag", "みんなに公開")); }
      else if(p.fid && ST.friends[p.fid]){ const lk = el("button", "wlkb"); lk.type = "button"; lk.textContent = "❤ いいね"; lk.addEventListener("click", () => { liveTo(p.fid, { t: "like", post: p.id }); lk.disabled = true; lk.textContent = "❤ いいねした"; }); ft.append(lk); }
      else if(p.fid){ const hd = el("button", "wlkb"); hd.type = "button"; hd.textContent = "この人を非表示"; hd.addEventListener("click", () => { ST.hide = ST.hide || {}; ST.hide[p.fid] = 1; delete cachePub[p.fid]; save(); openSNS(tab, true); }); ft.append(hd); }
      c.append(ft); list.append(c);
    }
    P.body.append(list, note(tab === "friends" ? "フレンド向けの投稿は暗号化され、フレンドにしか見えません。" : "「みんな」には、本人が公開をえらんだバトル結果と称号だけが出ます（写真や文は出ません）。"));
  }

  // ---------------------------------------------------------------- コツンコール（通話）
  const ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];
  let party = null;      // { id, host, members:[ids], names:{}, mode, at, pcs:Map, remote:Map(id→stream), local }
  const dock = el("div", "wcalldock"); dock.hidden = true; document.body.append(dock);
  const audios = el("div", "waudios"); audios.hidden = true; document.body.append(audios);
  function dockShow(){
    dock.textContent = ""; dock.hidden = !party || (view && view.kind === "call");
    if(!party) return;
    const b = el("button", "wdockb"); b.type = "button"; b.innerHTML = ICON.phone; b.append(el("span", null, "通話中 " + party.members.length + "人"));
    b.addEventListener("click", () => openCall());
    const x = el("button", "wdockx", "切る"); x.type = "button"; x.addEventListener("click", leaveCall);
    dock.append(b, x);
  }
  async function getMedia(mode){
    try{ return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: mode === "video" ? { facingMode: "user", width: { ideal: 480 }, height: { ideal: 640 } } : false }); }
    catch(e){ try{ return await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); }catch(e2){ return null; } }
  }
  async function startCall(mode, invite){
    if(party){ if(invite && invite.length) wave(invite); openCall(); return; }
    const local = await getMedia(mode);
    if(!local){ toast("マイクが使えませんでした（設定で許可してね）"); }
    party = { id: rid(8), host: ST.me.id, members: [ST.me.id], names: { [ST.me.id]: myName() }, mode, at: now(), pcs: new Map(), remote: new Map(), local, muted: false };
    publishFeed();
    if(invite && invite.length) wave(invite);
    openCall();
  }
  function wave(fids){
    if(!party) return;
    for(const fid of fids){ if(!ST.friends[fid]) continue; liveTo(fid, { t: "wave", party: party.id, mode: party.mode }); const m = { id: rid(10), me: true, at: now(), k: "wave" }; (ST.msgs[fid] = ST.msgs[fid] || []).push(m); publishMailbox(fid); }
    save(); toast("👋 コツン依頼を送りました");
  }
  async function joinCall(host, pid, mode){
    if(party){ if(party.id === pid){ openCall(); return; } leaveCall(); }
    if(!ST.friends[host]){ toast("フレンドの部屋にだけ入れます"); return; }
    const local = await getMedia(mode); if(!local) toast("マイクが使えませんでした");
    party = { id: pid, host, members: [host, ST.me.id], names: { [host]: fname(host), [ST.me.id]: myName() }, mode, at: now(), pcs: new Map(), remote: new Map(), local, muted: false };
    liveTo(host, { t: "join", party: pid, n: myName() });
    openCall();
  }
  function leaveCall(){
    if(!party) return; const p = party; party = null;
    if(p.host === ST.me.id){ for(const id of p.members) if(id !== ST.me.id) sendSig(id, { t: "end", party: p.id }, p); }
    else sendSig(p.host, { t: "leave", party: p.id }, p);
    for(const pc of p.pcs.values()) try{ pc.close(); }catch(e){}
    if(p.local) p.local.getTracks().forEach(t => t.stop());
    audios.textContent = ""; publishFeed(); dockShow(); if(view && view.kind === "call") openHub();
  }
  // 部屋の中の連絡。フレンドどうしは直接、そうでなければホストが中継する
  function sendSig(to, obj, p){
    p = p || party; if(!p) return;
    const msg = Object.assign({ party: p.id, from: ST.me.id, to }, obj);
    if(ST.friends[to]) liveTo(to, msg);
    else if(p.host !== ST.me.id && ST.friends[p.host]) liveTo(p.host, Object.assign({ relay: 1 }, msg));
  }
  async function callMsg(f, m){
    if(!party || m.party !== party.id){
      if(m.t === "join" && party == null) return;
      return;
    }
    // ホストの中継
    if(m.relay && party.host === ST.me.id && m.to !== ST.me.id){ if(party.members.includes(m.to) && party.members.includes(m.from)) liveTo(m.to, Object.assign({}, m, { relay: 0 })); return; }
    const from = m.relay === 0 || m.relay ? clean(m.from) : f;
    if(m.t === "join" && party.host === ST.me.id){
      if(party.members.length >= 4){ liveTo(f, { t: "full", party: party.id }); return; }
      if(!party.members.includes(f)) party.members.push(f); party.names[f] = nm(m.n || fname(f));
      const roster = { t: "roster", members: party.members, names: party.names, mode: party.mode };
      for(const id of party.members) if(id !== ST.me.id) sendSig(id, roster);
      publishFeed(); renderCall(); dockShow(); handleRoster(); return;
    }
    if(m.t === "full"){ toast("部屋がいっぱいです（4人まで）"); leaveCall(); return; }
    if(m.t === "roster" && from === party.host){
      party.members = (m.members || []).map(clean).filter(Boolean).slice(0, 4);
      party.names = {}; for(const [k, v] of Object.entries(m.names || {})) party.names[clean(k)] = nm(v);
      handleRoster(); renderCall(); dockShow(); return;
    }
    if(m.t === "leave"){ dropPeer(from); if(party && party.host === ST.me.id){ party.members = party.members.filter(x => x !== from); for(const id of party.members) if(id !== ST.me.id) sendSig(id, { t: "roster", members: party.members, names: party.names, mode: party.mode }); publishFeed(); } renderCall(); dockShow(); return; }
    if(m.t === "end" && from === party.host){ toast("通話が終わりました"); party.host = null; leaveCall(); return; }
    if(m.t === "sdp" || m.t === "ice"){ await onSignal(from, m, m.relay === 0 || from === party.host); return; }
  }
  function handleRoster(){
    for(const id of party.members){ if(id === ST.me.id || party.pcs.has(id)) continue; if(ST.me.id < id) makePeer(id, true); }
    for(const id of [...party.pcs.keys()]) if(!party.members.includes(id)) dropPeer(id);
  }
  function makePeer(id, offer){
    const pc = new RTCPeerConnection({ iceServers: ICE }); party.pcs.set(id, pc);
    if(party.local) party.local.getTracks().forEach(t => pc.addTrack(t, party.local));
    else{ pc.addTransceiver("audio", { direction: "recvonly" }); }
    if(party.mode === "video" && !(party.local && party.local.getVideoTracks().length)) pc.addTransceiver("video", { direction: "recvonly" });
    pc.onicecandidate = e => { if(e.candidate) sendSig(id, { t: "ice", c: e.candidate.toJSON() }); };
    pc.ontrack = e => { const s = e.streams[0] || new MediaStream([e.track]); party.remote.set(id, s); attachAudio(id, s); renderCall(); };
    pc.onconnectionstatechange = () => { if(pc.connectionState === "failed"){ toast(fname(id) + "とつながりませんでした（ネットワークの制限かも）"); } renderCall(); };
    if(offer) (async () => { const o = await pc.createOffer(); await pc.setLocalDescription(o); sendSig(id, { t: "sdp", d: { type: o.type, sdp: o.sdp } }); })().catch(() => {});
    return pc;
  }
  async function onSignal(from, m, vouched){
    if(!party.members.includes(from) && !vouched && party.host !== ST.me.id) return;
    if(!party.members.includes(from) && party.members.length < 4) party.members.push(from);
    let pc = party.pcs.get(from);
    if(m.t === "sdp" && m.d && (m.d.type === "offer" || m.d.type === "answer") && typeof m.d.sdp === "string"){
      if(!pc) pc = makePeer(from, false);
      await pc.setRemoteDescription({ type: m.d.type, sdp: m.d.sdp });
      if(m.d.type === "offer"){ const a = await pc.createAnswer(); await pc.setLocalDescription(a); sendSig(from, { t: "sdp", d: { type: a.type, sdp: a.sdp } }); }
    }else if(m.t === "ice" && pc && m.c){ try{ await pc.addIceCandidate(m.c); }catch(e){} }
  }
  function dropPeer(id){ const pc = party && party.pcs.get(id); if(pc){ try{ pc.close(); }catch(e){} party.pcs.delete(id); } if(party) party.remote.delete(id); const a = audios.querySelector('[data-id="' + id + '"]'); if(a) a.remove(); }
  function attachAudio(id, s){ let a = audios.querySelector('[data-id="' + id + '"]'); if(!a){ a = el("audio"); a.dataset.id = id; a.autoplay = true; audios.append(a); } a.srcObject = s; a.play && a.play().catch(() => {}); }

  function openCall(){
    const P = panel("コツンコール", "wsoc"); view = { kind: "call", P }; dockShow(); renderCall();
  }
  function renderCall(){
    if(!view || view.kind !== "call") return; const P = view.P; P.body.textContent = "";
    if(!party){
      const start = el("div", "wcstart");
      const v1 = el("button", "wcallb"); v1.type = "button"; v1.innerHTML = '<span class="wci">' + ICON.phone + '</span><span><b>音声で部屋をひらく</b><small>ひらいたら、フレンドにコツン依頼を送れます</small></span>'; v1.addEventListener("click", () => startCall("voice"));
      const v2 = el("button", "wcallb video"); v2.type = "button"; v2.innerHTML = '<span class="wci">' + ICON.video + '</span><span><b>ビデオで部屋をひらく</b><small>FaceTime のように顔を見ながら</small></span>'; v2.addEventListener("click", () => startCall("video"));
      start.append(v1, v2); P.body.append(start);
      const live = Object.entries(cacheFeed).filter(([, c]) => c.party && now() - c.party.at < 3 * 3600e3);
      P.body.append(el("div", "wsech", "フレンドがひらいている部屋"));
      if(!live.length) P.body.append(el("div", "wempty", "いまはありません。フレンドが部屋をひらくと、ここから入れます。"));
      for(const [fid, c] of live){ const r = el("div", "wfrow"); const tx = el("div", "wftx"); tx.append(el("b", null, c.name + "の部屋"), el("small", null, (c.party.mode === "video" ? "ビデオ" : "音声") + "・" + c.party.n + "人"));
        const j = el("button", "btn primary small", "入る"); j.type = "button"; j.addEventListener("click", () => joinCall(fid, c.party.id, c.party.mode)); r.append(avatar(c.name), tx, j); P.body.append(r); }
      P.body.append(note("音声と映像は、スマホどうしで直接つながります（サーバーには流れません）。学校や会社のWi-Fiなど、つながらない場所もあります。"));
      return;
    }
    const grid = el("div", "wparty n" + party.members.length);
    for(const id of party.members){
      const t = el("div", "wtile" + (id === ST.me.id ? " me" : ""));
      const s = id === ST.me.id ? party.local : party.remote.get(id);
      if(s && s.getVideoTracks().length){ const v = el("video"); v.autoplay = true; v.playsInline = true; v.muted = true; v.srcObject = s; t.append(v); }
      else{ t.append(avatar(party.names[id] || "?", true)); }
      const pc = party.pcs.get(id);
      const st = id === ST.me.id ? "あなた" : (party.names[id] || "フレンド") + (pc ? (pc.connectionState === "connected" ? "" : "・つないでいます…") : "・まっています…");
      t.append(el("span", null, st)); grid.append(t);
    }
    for(let i = party.members.length; i < 4; i++){ const t = el("div", "wtile empty"); t.append(el("span", null, "あき")); grid.append(t); }
    const acts = el("div", "wpacts");
    const wv = el("button", "btn primary small"); wv.type = "button"; wv.innerHTML = ICON.wave + " コツン依頼"; wv.addEventListener("click", pickWave);
    const mu = el("button", "btn ghost small", party.muted ? "ミュート中" : "ミュート"); mu.type = "button"; mu.addEventListener("click", () => { party.muted = !party.muted; if(party.local) party.local.getAudioTracks().forEach(t => { t.enabled = !party.muted; }); renderCall(); });
    acts.append(wv, mu);
    const acts2 = el("div", "wpacts");
    if(party.host === ST.me.id){ const gm = el("button", "btn hot small", "みんなでコツンズ対戦"); gm.type = "button"; gm.addEventListener("click", hostGame); acts2.append(gm); }
    const lv = el("button", "btn small wleave", "切る"); lv.type = "button"; lv.addEventListener("click", leaveCall); acts2.append(lv);
    P.body.append(grid, acts, acts2, note(party.host === ST.me.id ? "あなたの部屋です（4人まで）。「コツン依頼」でフレンドを呼べます。" : party.names[party.host] + "の部屋に入っています。"));
  }
  function pickWave(){
    const fids = Object.keys(ST.friends).filter(f => !party.members.includes(f));
    if(!fids.length){ toast("呼べるフレンドがいません"); return; }
    const box = el("div", "wpick"); box.append(el("b", null, "コツン依頼を送るフレンド"));
    const sel = new Set();
    for(const fid of fids){ const b = el("button", "wpickb"); b.type = "button"; b.append(avatar(fname(fid)), el("span", null, fname(fid))); b.addEventListener("click", () => { if(sel.has(fid)) sel.delete(fid); else sel.add(fid); b.classList.toggle("on", sel.has(fid)); }); box.append(b); }
    const go = el("button", "btn primary small", "送る"); go.type = "button"; go.addEventListener("click", () => { if(!sel.size) return; wave([...sel]); box.remove(); });
    const no = el("button", "btn ghost small", "やめる"); no.type = "button"; no.addEventListener("click", () => box.remove());
    const r = el("div", "wpacts"); r.append(no, go); box.append(r); view.P.body.prepend(box);
  }
  function hostGame(){
    const A = API(); if(!A || !party) return;
    closePanel(); $("b-friend").click();
    setTimeout(() => { const c = $("b-create"); if(c) c.click(); let tries = 0;
      const t = setInterval(() => { const code = ($("l-code") || {}).textContent || ""; if(code.trim() || ++tries > 40){ clearInterval(t); if(code.trim()) for(const id of party.members) if(id !== ST.me.id) sendSig(id, { t: "game", code: code.trim() }); } }, 250); }, 300);
  }
  // 呼ばれたとき・対戦にさそわれたときのお知らせ
  function banner(text, okLabel, ok){
    const old = document.querySelector(".wbanner"); if(old) old.remove();
    const b = el("div", "wbanner"); b.setAttribute("role", "alert");
    const y = el("button", "btn primary small", okLabel); y.type = "button"; y.addEventListener("click", () => { b.remove(); ok(); });
    const n = el("button", "btn ghost small", "あとで"); n.type = "button"; n.addEventListener("click", () => b.remove());
    b.append(el("span", null, text), y, n); document.body.append(b); setTimeout(() => b.remove(), 30000);
  }
  function showWave(f, pid, mode){ const m = { id: rid(10), me: false, at: now(), k: "wave" }; (ST.msgs[f] = ST.msgs[f] || []).push(m); save(); badge(); banner("👋 " + fname(f) + "からコツン依頼！", "入る", () => joinCall(f, pid, mode)); }
  function showGame(f, code){ banner("🎮 " + fname(f) + "が対戦の部屋をつくりました", "入る", () => { const A = API(); if(A) A.joinCode(code); }); }

  // ---------------------------------------------------------------- バトルの結果・学び・カメラ
  let lastCard = null; const learned = []; let titlesAtStart = null, titleGame = "";
  const newTitles = () => { const A = API(); return A && titlesAtStart ? A.titleNames(A.titleIds().filter(x => !titlesAtStart.includes(x))) : []; };
  window.KZ_HOOK = window.KZ_HOOK || {};
  window.KZ_HOOK.end = d => {
    try{
      const A = API(); const G = A && A.game(); const mine = d.mine; if(!mine) return;
      const mi = d.m.ranking.find(x => x.id === mine.id) || mine;
      const MODE = { cpu: "CPU対戦", ranked: "ランク戦", pvp: "フレンド対戦" };
      lastCard = { kind: "result", mode: (MODE[d.mode] || "バトル") + (G && G.br ? "・KOまで" : ""), place: mine.place, n: d.m.ranking.length, correct: mi.correct, total: G ? (G.r + 1) : null, avg: mi.avg,
        div: d.rank ? A.div() : null, delta: d.rank ? d.rank.delta : null, title: d.title || null, titles: newTitles(), arena: (document.getElementById("s-game") || {}).dataset ? ARENA_NAME[(document.getElementById("s-game").dataset.arena) || ""] || null : null };
      endUI(d);
    }catch(e){}
  };
  const ARENA_NAME = { "arena-day": "陽だまりの闘技場", "arena-night": "月夜の闘技場", "arena-lab": "星読みの研究所" };
  new MutationObserver(() => { if(root.dataset.scr !== "game") return; const A = API(); const G = A && A.game(); if(A && G && G.id !== titleGame){ titleGame = G.id; titlesAtStart = A.titleIds(); } }).observe(root, { attributes: true, attributeFilter: ["data-scr"] });
  // バトル中に出た問題と答え（「学び」としてシェアできる）
  { const card = $("g-card"); if(card) new MutationObserver(() => { const q = card.querySelector(".qsmall"), a = card.querySelector(".ansbox .at"); if(q && a){ const it = { q: q.textContent.trim().slice(0, 120), a: a.textContent.trim().slice(0, 60) }; if(it.q && !learned.some(x => x.q === it.q)){ learned.push(it); if(learned.length > 20) learned.shift(); } } }).observe(card, { childList: true, subtree: true }); }
  function endUI(d){
    const end = $("s-end"); if(!end) return;
    let box = end.querySelector(".wshare"); if(box) box.remove();
    box = el("div", "wshare");
    const s1 = el("button", "btn primary small", "コツンSNSに投稿"); s1.type = "button"; s1.addEventListener("click", () => shareSheet("sns"));
    const s2 = el("button", "btn ghost small", "フレンドに送る"); s2.type = "button"; s2.addEventListener("click", () => shareSheet("dm"));
    const row = el("div", "wpacts"); row.append(s1, s2); box.append(el("div", "wsech dark", "シェア"), row);
    // 一緒に戦った人にフレンド申請
    const A = API(); const G = A && A.game(); const others = G ? [...G.players.values()].filter(p => p.sid && p.sid !== ST.me.id && !p.cpu) : [];
    if(others.length){
      const fr = el("div", "wfreq"); fr.append(el("div", "wsech dark", "一緒に戦った人"));
      for(const p of others){
        const st = ST.friends[p.sid] ? "フレンド" : ST.reqOut[p.sid] ? "申請中" : ST.blocked[p.sid] ? "" : null;
        const b = el("button", "btn small " + (st ? "ghost" : "primary"), st || "フレンド申請"); b.type = "button"; b.disabled = !!st;
        b.addEventListener("click", () => { sendReq(p.sid); ST.reqOut[p.sid].name = p.name; save(); b.textContent = "申請中"; b.disabled = true; b.className = "btn small ghost"; });
        const r = el("div", "wfrrow"); r.append(el("span", null, p.name), b); fr.append(r);
      }
      box.append(fr);
    }
    const again = $("b-again"); end.insertBefore(box, again || null);
  }
  function shareSheet(kind){
    if(!lastCard){ toast("結果がありません"); return; }
    const old = document.querySelector(".wsheet2"); if(old) old.remove();
    const bg = el("div", "wsheet2"); const box = el("div", "wsbox"); bg.append(box); document.body.append(bg);
    bg.addEventListener("click", e => { if(e.target === bg) bg.remove(); });
    box.append(el("b", null, kind === "sns" ? "コツンSNSに投稿" : "フレンドに送る"));
    lastCard.titles = newTitles();
    let pick = "result"; const cards = el("div", "wspick");
    const opts = [["result", lastCard]];
    if(lastCard.titles && lastCard.titles.length) opts.push(["title", { kind: "title", titles: lastCard.titles }]);
    for(const L of learned.slice(-3).reverse()) opts.push(["learn:" + L.q, { kind: "learn", q: L.q, a: L.a }]);
    let chosen = opts[0][1];
    for(const [k, c] of opts){ const b = el("button", "wspb" + (k === pick ? " on" : "")); b.type = "button"; b.append(cardEl(c)); b.addEventListener("click", () => { pick = k; chosen = c; for(const x of cards.children) x.classList.toggle("on", x === b); pubRow.hidden = kind !== "sns" || c.kind === "learn"; }); cards.append(b); }
    box.append(el("small", null, "えらんでください"), cards);
    const ta = el("input"); ta.type = "text"; ta.maxLength = 120; ta.placeholder = "一言（なくてもOK・フレンドだけに見えます）"; ta.setAttribute("aria-label", "一言"); box.append(ta);
    const pubRow = el("label", "wpubrow"); const cb = el("input"); cb.type = "checkbox"; pubRow.append(cb, el("span", null, "みんなにも公開する（結果と称号だけ。写真や一言は出ません）")); pubRow.hidden = kind !== "sns";
    box.append(pubRow);
    if(kind === "sns"){
      const go = el("button", "btn primary", "投稿する"); go.type = "button"; go.addEventListener("click", () => { post({ x: ta.value.trim(), card: chosen, pub: cb.checked && chosen.kind !== "learn" }); bg.remove(); }); box.append(go);
    }else{
      const fids = Object.keys(ST.friends);
      if(!fids.length) box.append(el("div", "wempty", "まだフレンドがいません。"));
      for(const fid of fids){ const b = el("button", "wpickb"); b.type = "button"; b.append(avatar(fname(fid)), el("span", null, fname(fid))); b.addEventListener("click", () => { sendDM(fid, { card: chosen, x: ta.value.trim() }); toast(fname(fid) + "に送りました"); bg.remove(); }); box.append(b); }
    }
    const no = el("button", "btn ghost small", "やめる"); no.type = "button"; no.addEventListener("click", () => bg.remove()); box.append(no);
  }

  // ---------------------------------------------------------------- アイコン
  const ICON = {
    call: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/><path d="M15 3a6 6 0 0 1 6 6M15 6.5A2.5 2.5 0 0 1 17.5 9" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
    contact: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>',
    sns: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm1 2v9l4-4 4 4 2-2 4 4V5zm11 1.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h12a2 2 0 0 1 2 2v1.5l4-2.5v10l-4-2.5V16a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l1.6 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.4zm3 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 2.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z"/></svg>',
    wave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V5a1.5 1.5 0 0 1 3 0v5V3.5a1.5 1.5 0 0 1 3 0V10V4.5a1.5 1.5 0 0 1 3 0V11V7.5a1.5 1.5 0 0 1 3 0V14a8 8 0 0 1-14.6 4.5l-3-4.6a1.6 1.6 0 0 1 2.6-1.9z"/></svg>'
  };

  // ---------------------------------------------------------------- はじめる
  window.KZ_SOC = { open: () => openHub(), contact: () => openContact(), sns: () => openSNS("friends"), call: () => openCall(), thread: id => openThread(clean(id)), id: () => ST && ST.me ? ST.me.id : "" };
  async function boot(){
    const A = API(); if(!A || !A.uid()){ setTimeout(boot, 800); return; }
    if(!(window.crypto && crypto.subtle)){ return; }
    if(uid === A.uid() && ST) return;
    uid = A.uid(); load(); await ensureId(); badge();
    connect();
    const m = /^#(soc|thread)=?(.*)$/.exec(location.hash || "");
    if(m){ history.replaceState(null, "", location.pathname + location.search); if(m[1] === "thread" && m[2]) setTimeout(() => openThread(clean(m[2])), 600); }
  }
  boot();
  // アカウントを切りかえたとき
  setInterval(() => { const A = API(); if(A && A.uid() && A.uid() !== uid){ try{ if(mq) mq.end(true); }catch(e){} mq = null; ST = null; pairCache.clear(); fkCache.clear(); boot(); } }, 3000);
  document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible" && mq && !mq.connected){ try{ mq.reconnect(); }catch(e){} } });
})();
