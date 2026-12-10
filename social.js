/* コツン ソーシャル（ワールド表示のとき）
   ・コツンズコール：みんなで集まれる通話の部屋（10人まで）。フレンドに「コツン依頼」を送って呼ぶ
   ・コツンズコンタクト：フレンドとのDM（文字・写真・結果）と、電話
   ・コツンズポスト：フレンドの写真・バトル結果・学び。「友達の友達」には、本人が「フレンドの友達にも見せる」をえらんだ投稿だけ（フレンドのスマホが、そのフレンドの暗号でもう一度とどける）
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
    // フレンドコードを10文字から8文字にしたので、前の8文字にそろえる
    if(ST.me && ST.me.id && ST.me.id.length > 8){
      ST.me.id = ST.me.id.slice(0, 8);
      for(const k of ["friends", "reqIn", "reqOut", "msgs", "blocked", "seen", "hide"]){ if(!ST[k]) continue; const o = {}; for(const [id, v] of Object.entries(ST[k])) o[id.slice(0, 8)] = v; ST[k] = o; }
      for(const f of Object.values(ST.friends)) delete f.sentAc;
      save();
    }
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
      ST.me = { id: [...h.slice(0, 8)].map(x => A32[x % 32]).join(""), pub, priv };
      ST.fk = b64(crypto.getRandomValues(new Uint8Array(32)));
      save(); myPriv = kp.privateKey;
    }
    myFk = await crypto.subtle.importKey("raw", ub64(ST.fk), "AES-GCM", false, ["encrypt", "decrypt"]);
    window.KZ_SID = ST.me.id;
  }
  // 相手の公開かぎが、名のった番号と合っているか（なりすまし防止）
  async function idOf(pub){ const h = new Uint8Array(await crypto.subtle.digest("SHA-256", ub64(pub))); return [...h.slice(0, 8)].map(x => A32[x % 32]).join(""); }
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
  let mq = null, ready = false, booted = 0;
  function pub(topic, obj, retain){ if(!mq) return; try{ mq.publish(topic, obj === "" ? "" : JSON.stringify(obj), { qos: 1, retain: !!retain }); }catch(e){} }
  function sub(t){ if(mq) try{ mq.subscribe(t, { qos: 1 }); }catch(e){} }
  function openMq(url, will){
    return new Promise(res => {
      let done = false, c;
      try{ c = mqtt.connect(url, { clientId: "kzs_" + rid(10), clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 6000, protocolVersion: 4, will }); }catch(e){ return res(null); }
      const t = setTimeout(() => { if(done) return; done = true; try{ c.end(true); }catch(e){} res(null); }, 7000);
      c.once("connect", () => { if(done) return; done = true; clearTimeout(t); res(c); });
      c.on("error", () => {});
    });
  }
  async function connect(){
    const A = API(); if(!A || typeof mqtt === "undefined") return;
    const will = { topic: TP + "on/" + ST.me.id, payload: JSON.stringify(await seal(myFk, { on: 0, at: now() })), qos: 1, retain: true };
    for(const url of A.brokers()){ const c = await openMq(url, will); if(c){ mq = c; break; } }
    if(!mq){ setTimeout(connect, 15000); return; }
    mq.on("message", (t, b) => { onMsg(t, b).catch(() => {}); });
    mq.on("connect", subscribeAll);
    subscribeAll();
  }
  function subscribeAll(){
    const me = ST.me.id;
    for(const t of ["in/" + me, "rq/" + me + "/+", "ac/" + me + "/+", "mb/" + me + "/+"]) sub(TP + t);
    for(const fid of Object.keys(ST.friends)){ sub(TP + "feed/" + fid); sub(TP + "on/" + fid); sub(TP + "fof/" + fid); }
    ready = true;
    for(const id of Object.keys(ST.reqOut)) sendReq(id);
    publishOnline(document.visibilityState !== "hidden"); publishFeed(); for(const fid of Object.keys(ST.friends)){ if(!ST.friends[fid].sentAc) sendAc(fid); publishMailbox(fid); }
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
    save(); sub(TP + "feed/" + id); sub(TP + "on/" + id); sub(TP + "fof/" + id);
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
    save(); try{ mq && mq.unsubscribe(TP + "feed/" + id); mq && mq.unsubscribe(TP + "fof/" + id); }catch(e){} delete cacheFof[id];
    pub(TP + "rq/" + ST.me.id + "/" + id, "", true); toast("ブロックしました"); refresh();
  }
  const myName = () => { const A = API(); return nm(A ? A.myName() : ""); };
  const fname = id => (ST.friends[id] && ST.friends[id].name) || (party && party.names[id]) || "フレンド";

  // ---------------------------------------------------------------- 受信
  const cacheFeed = {}, cacheFof = {};   // cacheFof：フレンドがとどけてくれた「そのフレンドの友達」の投稿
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
      if(inner && typeof inner.fk === "string"){ ST.friends[f].fk = inner.fk; fkCache.delete(f); save(); sub(TP + "feed/" + f); sub(TP + "fof/" + f); }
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
      const prevP = cacheFeed[f] && cacheFeed[f].party;
      cacheFeed[f] = { name: nm(inner.name), at: Number(inner.at) || 0, ch: okCh(inner.ch), party: inner.party && inner.party.id ? { id: clean(inner.party.id), host: clean(inner.party.host) || f, at: Number(inner.party.at) || 0, n: Math.min(MAXP, Number(inner.party.n) || 1) } : null,
        posts: (Array.isArray(inner.posts) ? inner.posts : []).slice(0, 20).map(p => cleanPost(p, f)).filter(Boolean) };
      if(ST.friends[f]) ST.friends[f].name = cacheFeed[f].name;
      // フレンドがコツンズコールをはじめた・部屋に集まっている、をお知らせ
      if(prevP || cacheFeed[f].party) roomCheck();
      fofSoon(); refresh(); return;
    }
    if(rest[0] === "on"){
      const f = clean(rest[1]); if(!ST.friends[f]) return;
      const inner = await unseal(await friendFk(f), m); if(!inner) return;
      const was = isOn(f); online[f] = { on: !!inner.on, at: Number(inner.at) || 0 };
      if(was !== isOn(f)){ refresh(); }
      return;
    }
    if(rest[0] === "fof"){
      const f = clean(rest[1]); if(!ST.friends[f]) return;
      const inner = await unseal(await friendFk(f), m); if(!inner){ delete cacheFof[f]; return; }
      const items = [];
      for(const it of (Array.isArray(inner.items) ? inner.items : []).slice(0, 12)){
        const a = clean(it && it.a); if(!a || a === ST.me.id) continue;
        const posts = (Array.isArray(it.posts) ? it.posts : []).slice(0, 4).map(p => cleanPost(p, a)).filter(p => p && p.fof);
        if(posts.length) items.push({ a, name: nm(it.n), ch: okCh(it.ch), posts });
      }
      cacheFof[f] = items; refresh(); return;
    }
    if(rest[0] === "in" && rest[1] === me){
      const f = clean(m.f); if(!ST.friends[f]) return;
      const k = await pairKey(f); if(!k) return;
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
  function cleanPost(p, from){
    if(!p || typeof p !== "object" || !p.id) return null;
    return { id: clean(p.id), f: from, at: Number(p.at) || 0, card: cleanCard(p.card), x: txt(p.x), img: okImg(p.img), fof: !!p.fof };
  }
  function mergeMsg(f, x){
    if(!x || !x.id) return false; const list = ST.msgs[f] = ST.msgs[f] || [];
    const id = clean(x.id); if(list.some(m => m.id === id)) return false;
    const m = { id, me: false, at: Number(x.at) || now(), x: txt(x.x), img: okImg(x.img), card: cleanCard(x.card), k: ["wave", "call", "like", "game"].includes(x.k) ? x.k : null };
    if(m.k === "game" && /^\d{6}$/.test(String(x.code || ""))) m.code = String(x.code);
    list.push(m); list.sort((a, b) => a.at - b.at); if(list.length > 300) list.splice(0, list.length - 300);
    return true;
  }
  function onLive(f, m){
    if(m.t === "msg" && m.m){ if(mergeMsg(f, m.m)){ save(); refresh(); badge(); if(!(view && view.kind === "thread" && view.fid === f)) toast("💬 " + fname(f) + "：" + (m.m.x || (m.m.img ? "写真" : m.m.card ? "結果" : "")).slice(0, 20)); } return; }
    if(m.t === "like" && m.post){ const id = clean(m.post); ST.likes[id] = (ST.likes[id] || 0) + 1; save(); refresh(); return; }
    if(m.t === "wave" && m.party){ showWave(f, clean(m.party), clean(m.host), m.mid); return; }
    if(m.t === "duel"){ gotDuel(f, m); return; }
    if(m.t === "game" && m.code && party && party.id === clean(m.party) && (m.relay ? clean(m.from) : f) === party.host){ showGame(party.host, String(m.code).replace(/[^0-9a-z]/gi, "").slice(0, 8)); return; }
    callMsg(f, m);
  }

  // ---------------------------------------------------------------- 送信（DM・投稿）
  async function liveTo(fid, obj){ const k = await pairKey(fid); if(!k) return; pub(TP + "in/" + fid, { f: ST.me.id, e: await seal(k, obj) }); }
  async function publishMailbox(fid){
    const k = await pairKey(fid); if(!k) return;
    let mine = (ST.msgs[fid] || []).filter(m => m.me).slice(-40).map(m => ({ id: m.id, at: m.at, x: m.x || "", img: m.img || null, card: m.card || null, k: m.k || null, code: m.code || null }));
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
    let posts = ST.feed.slice(-15).reverse().map(p => ({ id: p.id, at: p.at, x: p.x || "", img: p.img || null, card: p.card || null, fof: p.fof ? 1 : 0 }));
    let size = JSON.stringify(posts).length;
    for(let i = posts.length - 1; i >= 0 && size > 200000; i--) if(posts[i].img){ size -= posts[i].img.length; posts[i].img = null; }
    pub(TP + "feed/" + ST.me.id, await seal(myFk, { name: myName(), at: now(), posts, ch: myCh(), party: party && party.host && party.members.length >= 1 ? { id: party.id, host: party.host, at: now(), n: party.members.length } : null }), true);
    if(!pubCleared){ pubCleared = true; pub(TP + "pub/" + ST.me.id, "", true); }   // 以前の「みんな」への公開は消す（もう出さない）
  }
  let pubCleared = false;
  // 友達の友達へ：フレンドが「フレンドの友達にも見せる」にした投稿を、自分の暗号でもう一度とどける（自分のフレンドだけが読める）
  let fofT = 0, fofLast = "";
  function fofSoon(){ clearTimeout(fofT); fofT = setTimeout(publishFof, 3000); }
  async function publishFof(){
    if(!ST.me || !myFk) return;
    const items = [];
    for(const [f, c] of Object.entries(cacheFeed)){
      if(!ST.friends[f] || ST.blocked[f]) continue;
      const posts = c.posts.filter(p => p.fof).slice(0, 4).map(p => ({ id: p.id, at: p.at, x: p.x || "", img: p.img || null, card: p.card || null, fof: 1 }));
      if(posts.length) items.push({ a: f, n: c.name, ch: c.ch, posts });
    }
    items.sort((x, y) => (y.posts[0].at || 0) - (x.posts[0].at || 0)); items.splice(12);
    let size = JSON.stringify(items).length;
    for(const it of items.slice().reverse()) for(const p of it.posts.slice().reverse()) if(size > 220000 && p.img){ size -= p.img.length; p.img = null; }
    const key = JSON.stringify(items.map(it => [it.a, it.posts.map(p => p.id + (p.img ? 1 : 0))]));
    if(key === fofLast) return; fofLast = key;
    pub(TP + "fof/" + ST.me.id, items.length ? await seal(myFk, { at: now(), items }) : "", true);
  }
  function post(data){
    const p = Object.assign({ id: rid(10), at: now() }, data);
    ST.feed.push(p); if(ST.feed.length > 40) ST.feed.splice(0, ST.feed.length - 40); save(); publishFeed(); refresh();
    toast(p.fof ? "コツンズポストに投稿しました（フレンドの友達にも見えます）" : "コツンズポストに投稿しました（フレンドだけ）");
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
  const note = t => { const w = el("div", "wnoteI"); if(window.kzInfo) w.append(window.kzInfo.btn(t)); return w; };   // 説明はℹの中
  function avatar(name, big){ const a = el("span", "wfav" + (big ? " big" : ""), (name || "?").slice(0, 1)); return a; }
  function refresh(){ if(!view) return; if(view.kind === "hub") openHub(); else if(view.kind === "friends") openFriends(); else if(view.kind === "contact") openContact(); else if(view.kind === "thread") openThread(view.fid, true); else if(view.kind === "sns") openSNS(view.tab, true); else if(view.kind === "call") renderCall(); }
  function unreadMsgs(){ let n = 0; for(const [fid, list] of Object.entries(ST.msgs)){ const s = ST.seen[fid] || 0; n += list.filter(m => !m.me && m.at > s).length; } return n; }
  function unread(){ return Object.keys(ST.reqIn).length + unreadMsgs(); }
  function badge(){ const b = document.querySelector(".wnb-friend"); if(!b) return; let d = b.querySelector(".wnbad"); const n = ST ? unread() : 0; if(!d){ d = el("span", "wnbad"); b.append(d); } d.textContent = n > 99 ? "99+" : String(n); d.hidden = !n; }

  // ---------- フレンドのトップ：3つの大きなえらぶもの ----------
  function openHub(){
    const P = panel("フレンド", "wsoc"); view = { kind: "hub", P }; P.back.hidden = true; P.body.classList.add("whub");
    if(!ST.me){ P.body.append(el("div", "wempty", "じゅんび中です。少しまってね。")); return; }
    const opts = [
      ["list", "コツンズフレンドリスト", "フレンドの追加・申請・一覧", () => openFriends()],
      ["call", "コツンズコール", "コツン依頼で友達をさそう", () => openCall()],
      ["contact", "コツンズコンタクト", "DM・写真・電話", () => openContact()]
    ];
    const live = liveParties(), nf = Object.keys(ST.friends).length, nq = Object.keys(ST.reqIn).length, on = Object.keys(ST.friends).filter(isOn).length;
    for(const [k, t, d, go] of opts){
      const b = el("button", "wbig wbig-" + k); b.type = "button";
      const ic = el("span", "wbigi"); ic.innerHTML = ICON[k]; const tx = el("span", "wbigt"); tx.append(el("b", null, t), el("small", null, d));
      b.append(ic, tx);
      if(k === "list"){ if(nq) b.append(el("span", "wbigbad", "申請 " + nq)); if(nf) tx.append(el("small", "wonline", "フレンド " + nf + "人" + (on ? "・🟢 オンライン " + on + "人" : ""))); }
      if(k === "contact"){ const n = unreadMsgs(); if(n) b.append(el("span", "wbigbad", String(n))); }
      if(k === "call" && (live.length || party)){ b.append(el("span", "wbigbad live", party ? "通話中" : live.length + "つのルームに友達")); }
      b.addEventListener("click", go); P.body.append(b);
    }
  }

  // ---------- コツンズフレンドリスト（コード・申請・フレンドの一覧） ----------
  function openFriends(){
    const P = panel("コツンズフレンドリスト", "wsoc"); view = { kind: "friends", P };
    const top = el("div", "wcodebox");
    const my = el("div", "wmycode"); my.append(el("small", null, "あなたのフレンドコード"), el("b", null, ST.me.id.replace(/(.{4})/, "$1-")));
    const cp = el("button", "btn ghost small", "コピー"); cp.type = "button"; cp.addEventListener("click", async () => { try{ await navigator.clipboard.writeText(ST.me.id); toast("コピーしました"); }catch(e){} });
    my.append(cp);
    const form = el("form", "waddf"); const inp = el("input"); inp.placeholder = "フレンドコードを入れる"; inp.setAttribute("aria-label", "フレンドコード"); inp.autocapitalize = "off"; inp.maxLength = 9;
    const go = el("button", "btn primary small", "申請"); go.type = "submit"; form.append(inp, go);
    form.addEventListener("submit", e => { e.preventDefault(); const v = clean(inp.value.toLowerCase().replace(/-/g, "")); if(v.length !== 8){ toast("8文字のコードを入れてね"); return; } if(v === ST.me.id){ toast("自分のコードです"); return; } sendReq(v); inp.value = ""; toast("申請しました"); });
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
    const fids = Object.keys(ST.friends).sort((a, b) => (isOn(b) - isOn(a)) || fname(a).localeCompare(fname(b), "ja"));
    P.body.append(el("div", "wsech", "フレンド " + fids.length + "人"));
    if(!fids.length) P.body.append(el("div", "wempty", "まだフレンドがいません。上のコードを友達と交換するか、バトルの結果画面から申請してね。"));
    for(const fid of fids){
      const r = friendRow(fid, false);
      const dm = el("button", "btn ghost small wfi", ""); dm.type = "button"; dm.innerHTML = ICON.contact; dm.setAttribute("aria-label", fname(fid) + "にメッセージ"); dm.addEventListener("click", () => openThread(fid));
      const kc = el("button", "btn primary small wfi", ""); kc.type = "button"; kc.innerHTML = ICON.wave; kc.setAttribute("aria-label", fname(fid) + "にコツン依頼"); kc.addEventListener("click", async () => { if(!party) await startCall(false, [fid]); else { wave([fid]); openCall(); } });
      r.append(dm, kc, duelBtn(fid)); P.body.append(r);
    }
    P.body.append(note("フレンドは、たがいにフレンドコードを入れるか、バトルの結果画面の「フレンド申請」でなれます。メッセージと写真は暗号化して送り、フレンドにしか読めません。"));
  }

  // ---------- コツンズコンタクト（インスタのDMのような一覧） ----------
  function openContact(){
    const P = panel("コツンズコンタクト", "wsoc"); view = { kind: "contact", P };
    const nq = Object.keys(ST.reqIn).length;
    if(nq){ const r = el("button", "wreqlink"); r.type = "button"; r.textContent = "フレンド申請が " + nq + "件 来ています ›"; r.addEventListener("click", () => openFriends()); P.body.append(r); }
    P.body.append(el("div", "wsech", "メッセージ"));
    const fids = Object.keys(ST.friends).sort((a, b) => lastAt(b) - lastAt(a));
    if(!fids.length){ P.body.append(el("div", "wempty", "まだフレンドがいません。")); const g = el("button", "btn primary small", "コツンズフレンドリストでフレンドを追加"); g.type = "button"; g.addEventListener("click", () => openFriends()); P.body.append(g); }
    for(const fid of fids){
      const f = ST.friends[fid]; const list = ST.msgs[fid] || []; const last = list[list.length - 1];
      const un = list.filter(m => !m.me && m.at > (ST.seen[fid] || 0)).length;
      const row = el("button", "wfrow wdm" + (un ? " un" : "")); row.type = "button";
      const tx = el("div", "wftx"); const nmRow = el("div", "wnmrow"); nmRow.append(el("b", null, f.name), onTag(fid)); tx.append(nmRow, el("small", null, last ? preview(last) : "メッセージを送ってみよう"));
      const av = el("span", "wavw"); av.append(charArt(cacheFeed[fid] && cacheFeed[fid].ch, f.name)); if(isOn(fid)) av.append(el("i", "wondot"));
      row.append(av, tx, el("span", "wtime", last ? time(last.at) : ""));
      if(un) row.append(el("span", "wdot", String(un)));
      row.addEventListener("click", () => openThread(fid));
      const w = el("div", "wdmw"); w.append(row, duelBtn(fid)); P.body.append(w);
    }
  }
  const lastAt = fid => { const l = ST.msgs[fid] || []; return l.length ? l[l.length - 1].at : (ST.friends[fid] && ST.friends[fid].since) || 0; };
  const preview = m => (m.me ? "あなた：" : "") + (m.k === "wave" ? "💥 コツン依頼" : m.k === "game" ? "🎮 対戦のさそい" : m.k === "call" ? "📞 電話" : m.k === "like" ? "❤ いいね" : m.x ? m.x.slice(0, 26) : m.img ? "📷 写真" : m.card ? "🏆 " + cardLine(m.card) : "");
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
      const c1 = el("button", "wfb"); c1.type = "button"; c1.setAttribute("aria-label", "音声で電話"); c1.innerHTML = ICON.phone; c1.addEventListener("click", () => startCall(false, [fid]));
      const c2 = el("button", "wfb"); c2.type = "button"; c2.setAttribute("aria-label", "ビデオ通話"); c2.innerHTML = ICON.video; c2.addEventListener("click", () => startCall(true, [fid]));
      const mo = el("button", "wfb more"); mo.type = "button"; mo.setAttribute("aria-label", "ブロック"); mo.textContent = "…"; mo.addEventListener("click", () => { if(confirm(f.name + "をブロックしますか？（フレンドから外れ、メッセージも消えます）")) block(fid); });
      acts.append(c1, c2, mo); P.title.after(acts); P.onl = el("div", "wthon"); P.title.append(P.onl);
      P.log = el("div", "wchat");
      const form = el("form", "wcform"); const inp = el("input"); inp.type = "text"; inp.maxLength = 300; inp.placeholder = "メッセージ"; inp.setAttribute("aria-label", "メッセージ");
      const ph = el("button", "wfb"); ph.type = "button"; ph.setAttribute("aria-label", "写真を送る"); ph.innerHTML = ICON.camera; ph.addEventListener("click", () => pickPhoto(d => sendDM(fid, { img: d })));
      const send = el("button", "btn primary small", "送る"); send.type = "submit"; form.append(ph, inp, send);
      form.addEventListener("submit", e => { e.preventDefault(); const v = inp.value.trim(); if(!v) return; sendDM(fid, { x: v }); inp.value = ""; });
      const share = el("div", "wqshare");
      const s1 = el("button", "btn ghost small", "結果を送る"); s1.type = "button"; s1.addEventListener("click", () => { if(!lastCard){ toast("まだバトル結果がありません"); return; } sendDM(fid, { card: lastCard }); });
      const s2 = el("a", "btn ghost small", "カメラでとって送る"); s2.href = "./selfie.html?to=" + encodeURIComponent(fid);
      const s3 = el("button", "btn small wduel wduelbar"); s3.type = "button"; s3.innerHTML = ICON.duel + "<span>" + "すぐ対戦にさそう" + "</span>"; s3.addEventListener("click", () => duel(fid));
      share.append(s3, s1, s2);
      P.body.append(P.log, form, share);
      view = { kind: "thread", fid, P };
    }
    view = { kind: "thread", fid, P };
    if(P.onl){ P.onl.textContent = ""; P.onl.append(onTag(fid)); }
    const list = ST.msgs[fid] || []; P.log.textContent = "";
    if(!list.length) P.log.append(el("div", "wempty", "まだメッセージはありません。"));
    for(const m of list){
      const b = el("div", "wmsg" + (m.me ? " me" : "") + (m.k ? " sys" : ""));
      if(m.k === "wave") b.append(el("span", null, m.me ? "💥 コツン依頼を送りました" : "💥 コツン依頼が来ました"));
      else if(m.k === "call") b.append(el("span", null, m.me ? "📞 電話をかけました" : "📞 電話がありました"));
      else if(m.k === "game"){ b.append(el("span", null, m.me ? "🎮 対戦にさそいました" : "🎮 対戦にさそわれました"));
        if(!m.me && m.code && now() - m.at < DUEL_TTL){ const j = el("button", "btn primary small", "入る"); j.type = "button"; j.addEventListener("click", () => joinDuel(m.code)); b.append(j); } }
      if(m.img){ const im = el("img"); im.src = m.img; im.alt = "写真"; im.loading = "lazy"; b.append(im); } else if(m.gone) b.append(el("span", "wgone", "（古い写真は消えました）"));
      if(m.card) b.append(cardEl(m.card));
      if(m.x) b.append(el("span", null, m.x));
      b.append(el("small", null, time(m.at)));
      P.log.append(b);
    }
    ST.seen[fid] = now(); save(); badge();
    if(scrollBottom) requestAnimationFrame(() => { P.log.scrollTop = P.log.scrollHeight; });
  }

  // ---------- コツンズポスト ----------
  function openSNS(tab, keep){
    tab = tab === "fof" ? "fof" : "friends";
    const P = keep && view && view.kind === "sns" ? view.P : panel("コツンズポスト", "wsoc"); P.back.hidden = true;   // 下のメニューから開く
    view = { kind: "sns", tab, P }; P.body.textContent = "";
    const tabs = el("div", "seg small wtabs");
    for(const [k, l] of [["friends", "友達"], ["fof", "友達の友達"]]){ const b = el("button", null, l); b.type = "button"; b.setAttribute("aria-pressed", k === tab ? "true" : "false"); b.addEventListener("click", () => openSNS(k, true)); tabs.append(b); }
    const comp = el("div", "wcomp");
    const ta = el("textarea"); ta.maxLength = 300; ta.rows = 2; ta.placeholder = "フレンドに一言（写真や結果もつけられる）"; ta.setAttribute("aria-label", "投稿の文");
    let img = null, card = null, fofTouched = false; const prev = el("div", "wcprev");
    // フレンドの友達にも見せるか（写真があるときは、はじめはオフ。自分で切りかえたらそのまま）
    const fofRow = el("label", "wpubrow"); const fofCb = el("input"); fofCb.type = "checkbox"; fofCb.checked = true; fofRow.append(fofCb, el("span", null, "フレンドの友達にも見せる"));
    fofCb.addEventListener("change", () => { fofTouched = true; });
    const showPrev = () => { prev.textContent = ""; if(img){ const im = el("img"); im.src = img; im.alt = ""; prev.append(im); } if(card) prev.append(cardEl(card)); if(!fofTouched) fofCb.checked = !img; };
    const row = el("div", "wcrow");
    const ph = el("button", "btn ghost small", "写真"); ph.type = "button"; ph.addEventListener("click", () => pickPhoto(d => { img = d; showPrev(); }));
    const rs = el("button", "btn ghost small", "結果"); rs.type = "button"; rs.addEventListener("click", () => { if(!lastCard){ toast("まだバトル結果がありません"); return; } card = lastCard; showPrev(); });
    const lr = el("button", "btn ghost small", "学び"); lr.type = "button"; lr.addEventListener("click", () => { const L = learned[learned.length - 1]; if(!L){ toast("バトルで出た問題が、ここに入ります"); return; } card = { kind: "learn", q: L.q, a: L.a }; showPrev(); });
    const go = el("button", "btn primary small", "投稿"); go.type = "button";
    go.addEventListener("click", () => { const x = ta.value.trim(); if(!x && !img && !card){ ta.focus(); return; } post({ x, img, card, fof: fofCb.checked }); ta.value = ""; img = null; card = null; showPrev(); openSNS(tab, true); });
    row.append(ph, rs, lr, go); comp.append(ta, prev, fofRow, row);
    P.body.append(tabs);
    if(tab === "friends") P.body.append(comp);
    const list = el("div", "wfeed");
    const items = [];
    if(tab === "friends"){
      for(const p of ST.feed) items.push(Object.assign({ me: true, name: myName() }, p));
      for(const [fid, c] of Object.entries(cacheFeed)) for(const p of c.posts) items.push(Object.assign({ name: c.name, fid }, p));
    }else{
      // フレンドがとどけてくれた投稿。同じ投稿は1つに（だれの友達かはまとめて出す）。自分のフレンド・ブロック・非表示の人はのぞく
      const seen = new Map();
      for(const [via, its] of Object.entries(cacheFof)){
        if(!ST.friends[via]) continue;
        for(const it of its){
          if(it.a === ST.me.id || ST.friends[it.a] || ST.blocked[it.a] || (ST.hide && ST.hide[it.a])) continue;
          for(const p of it.posts){ const k = it.a + ":" + p.id; const o = seen.get(k); if(o){ if(!o.via.includes(via)) o.via.push(via); continue; } seen.set(k, Object.assign({ name: it.name, fid: it.a, ch: it.ch, via: [via], fofItem: true }, p)); }
        }
      }
      items.push(...seen.values());
    }
    items.sort((a, b) => b.at - a.at);
    if(!items.length) list.append(el("div", "wempty", tab === "friends" ? "まだ投稿がありません。写真やバトル結果を投稿してみよう。" : "まだありません。フレンドの友達が「フレンドの友達にも見せる」で投稿すると、ここに出ます。"));
    for(const p of items.slice(0, 60)){
      const c = el("article", "wpost");
      const h = el("div", "wph2"); const nmEl = el("b", null, p.name + (p.me ? "（あなた）" : ""));
      h.append(charArt(p.me ? myCh() : p.fofItem ? p.ch : p.fid && cacheFeed[p.fid] ? cacheFeed[p.fid].ch : null, p.name), nmEl, el("small", null, time(p.at)));
      c.append(h);
      if(p.fofItem) c.append(el("div", "wviatag", p.via.slice(0, 2).map(v => fname(v) + "さん").join("・") + (p.via.length > 2 ? "ほか" : "") + "の友達"));
      if(p.img){ const im = el("img", "wpimg"); im.src = p.img; im.alt = p.name + "の写真"; im.loading = "lazy"; c.append(im); } else if(p.gone) c.append(el("span", "wgone", "（古い写真は消えました）"));
      if(p.card) c.append(cardEl(p.card));
      if(p.x) c.append(el("p", "wptx", p.x));
      const ft = el("div", "wpft");
      if(p.me){ ft.append(el("span", "wlk", "❤ " + (ST.likes[p.id] || 0))); if(p.fof) ft.append(el("span", "wpubtag", "フレンドの友達にも公開")); }
      else if(p.fid && ST.friends[p.fid]){ const lk = el("button", "wlkb"); lk.type = "button"; lk.textContent = "❤ いいね"; lk.addEventListener("click", () => { liveTo(p.fid, { t: "like", post: p.id }); lk.disabled = true; lk.textContent = "❤ いいねした"; }); ft.append(lk); }
      else if(p.fofItem){
        const rq = el("button", "wlkb", ST.reqOut[p.fid] ? "申請中" : "フレンド申請"); rq.type = "button"; rq.disabled = !!ST.reqOut[p.fid];
        rq.addEventListener("click", () => { sendReq(p.fid); rq.disabled = true; rq.textContent = "申請中"; toast(p.name + "さんにフレンド申請しました"); });
        const hd = el("button", "wlkb", "この人を非表示"); hd.type = "button"; hd.addEventListener("click", () => { ST.hide = ST.hide || {}; ST.hide[p.fid] = 1; save(); openSNS(tab, true); });
        ft.append(rq, hd);
      }
      c.append(ft); list.append(c);
    }
    P.body.append(list, note(tab === "friends" ? "投稿は暗号化され、フレンドにしか見えません。「フレンドの友達にも見せる」をオンにした投稿だけ、フレンドのフレンドにもとどきます（写真つきは、はじめはオフ）。" : "フレンドの友達が「フレンドの友達にも見せる」で投稿したものです。あなたのフレンドのスマホが、暗号をかけ直してとどけています。"));
  }

  // ---------------------------------------------------------------- コツンズコール（通話）
  // ・部屋は10人まで。フレンドが1人でもいる部屋には入れる（知らない人がいてもOK。まったく知らない人だけの部屋には入れない）
  // ・連絡は暗号化して送る。フレンドでない人どうしは、部屋の中のフレンドが中継する
  // ・音声と映像はスマホどうしで直接（WebRTC）。ビデオはいつでもオン・オフできる（オフのときは相棒キャラが出る）
  const ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];
  const MAXP = 10;
  let party = null;
  const dock = el("div", "wcalldock"); dock.hidden = true; document.body.append(dock);
  const audios = el("div", "waudios"); audios.hidden = true; document.body.append(audios);
  const myCh = () => { const A = API(); const f = A && A.partner(); return f && f.cid ? { cid: String(f.cid), st: f.st || 1 } : null; };
  const okCh = c => c && /^\d{3}_[a-z]+$/.test(String(c.cid)) && [1, 2, 3].includes(Number(c.st)) ? { cid: String(c.cid), st: Number(c.st) } : null;
  function charArt(ch, name, big){
    const A = API(); const c = okCh(ch); const w = el("span", "wchar" + (big ? " big" : ""));
    if(A && c){ try{ w.innerHTML = A.draw({ kind: "k", id: "w" + c.cid, cid: c.cid, st: c.st, lv: 1 }); }catch(e){} }
    if(!w.firstChild) w.append(avatar(name, big));
    return w;
  }
  function dockShow(){
    dock.textContent = ""; dock.hidden = !party || (view && view.kind === "call");
    if(!party) return;
    const b = el("button", "wdockb"); b.type = "button"; b.innerHTML = ICON.phone; b.append(el("span", null, "通話中 " + party.members.length + "人"));
    b.addEventListener("click", () => openCall());
    const x = el("button", "wdockx", "切る"); x.type = "button"; x.addEventListener("click", leaveCall);
    dock.append(b, x);
  }
  async function getMedia(video){
    const big = !party || party.members.length <= 4;
    const vc = video ? { facingMode: "user", width: { ideal: big ? 480 : 320 }, height: { ideal: big ? 640 : 240 }, frameRate: { ideal: big ? 24 : 15 } } : false;
    try{ return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: vc }); }
    catch(e){ try{ return await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); }catch(e2){ return null; } }
  }
  function newParty(id, host, video){
    return { id, host, members: [], names: {}, ch: {}, via: {}, dev: {}, today: {}, kot: new Set(), video: !!video, vOn: {}, at: now(), pcs: new Map(), remote: new Map(), local: null, muted: false, early: new Map(), ice: new Map() };
  }
  async function startCall(video, invite){
    dropBanners();
    if(party){ if(invite && invite.length) wave(invite); openCall(); return; }
    party = newParty(rid(8), ST.me.id, video);
    party.members = [ST.me.id]; party.names[ST.me.id] = myName(); party.ch[ST.me.id] = myCh(); party.dev[ST.me.id] = myDev(); party.today[ST.me.id] = myToday();
    party.local = await getMedia(video); if(!party.local) toast("マイクが使えませんでした（設定で許可してね）");
    party.video = !!(party.local && party.local.getVideoTracks().length);
    publishFeed(); if(invite && invite.length) wave(invite); openCall();
  }
  function wave(fids){
    if(!party) return;
    for(const fid of fids){ if(!ST.friends[fid]) continue; const m = { id: rid(10), me: true, at: now(), k: "wave" }; liveTo(fid, { t: "wave", party: party.id, host: party.host, mid: m.id }); (ST.msgs[fid] = ST.msgs[fid] || []).push(m); publishMailbox(fid); }
    save(); toast("💥 コツン依頼を送りました");
  }
  // sponsor：入るときに橋わたしをしてくれるフレンド（ホストがフレンドなら直接）
  async function joinCall(sponsor, pid, host){
    dropBanners();
    if(party){ if(party.id === pid){ openCall(); return; } leaveCall(); }
    if(!ST.friends[sponsor]){ toast("フレンドがいる部屋にだけ入れます"); return; }
    party = newParty(pid, host || sponsor, false);
    party.members = [ST.me.id]; party.names[ST.me.id] = myName(); party.ch[ST.me.id] = myCh();
    if(!ST.friends[party.host]) party.via[ST.me.id] = sponsor;
    party.local = await getMedia(false); if(!party.local) toast("マイクが使えませんでした");
    route(party.host, { t: "join", n: myName(), ch: myCh(), dev: myDev(), today: myToday() });
    openCall();
    setTimeout(() => { if(party && party.id === pid && party.members.length <= 1){ toast("部屋に入れませんでした（もう終わっているかも）"); leaveCall(); } }, 15000);
  }
  function leaveCall(){
    if(!party) return; const p = party;
    if(p.host === ST.me.id){ for(const id of p.members) if(id !== ST.me.id) route(id, { t: "end" }, p); }
    else route(p.host, { t: "leave" }, p);
    party = null;
    for(const pc of p.pcs.values()) try{ pc.close(); }catch(e){}
    if(p.local) p.local.getTracks().forEach(t => t.stop());
    audios.textContent = ""; publishFeed(); dockShow(); if(view && view.kind === "call") renderCall();
  }
  // 部屋の中で送る。フレンドなら直接、そうでなければホスト（または入れてくれたフレンド）が中継
  function uplink(p){ p = p || party; if(!p || p.host === ST.me.id) return null; return ST.friends[p.host] ? p.host : p.via[ST.me.id] || null; }
  function route(to, obj, p, hop){
    p = p || party; if(!p || !to || to === ST.me.id) return;
    const msg = Object.assign({ party: p.id, host: p.host, from: ST.me.id, to }, obj, hop ? { hop } : {});
    if(ST.friends[to]){ liveTo(to, msg); return; }
    let next = null;
    if(p.host === ST.me.id) next = p.via[to] || null; else next = uplink(p);
    if(next && ST.friends[next]) liveTo(next, Object.assign({}, msg, { relay: 1 }));
  }
  function members(){ return party ? party.members.map(id => ({ id, n: party.names[id] || "", ch: party.ch[id] || null, via: party.via[id] || null })) : []; }
  function sendRoster(){ if(!party || party.host !== ST.me.id) return; const r = { t: "roster", list: members(), video: party.video }; for(const id of party.members) if(id !== ST.me.id) route(id, r); }
  async function callMsg(f, m){
    if(!m || !m.party) return;
    const pid = clean(m.party), to = clean(m.to), from = m.relay || m.hop ? clean(m.from) : f;
    // 中継
    if(m.relay && to && to !== ST.me.id){
      const hop = (Number(m.hop) || 0) + 1; if(hop > 4 || !party || party.id !== pid) return;
      if(m.t === "join" && !m.via) m.via = ST.me.id;              // 入れてあげるフレンド
      const fw = Object.assign({}, m); delete fw.relay; fw.from = from;
      route(to, fw, party, hop); return;
    }
    if(!party || party.id !== pid) return;
    if(m.t === "join" && party.host === ST.me.id){
      if(party.members.includes(from)){ sendRoster(); return; }
      if(party.members.length >= MAXP){ route(from, { t: "full" }); return; }
      const sponsor = ST.friends[from] ? null : clean(m.via) || f;
      if(!ST.friends[from] && !(sponsor && party.members.includes(sponsor))) return;   // フレンドのいない人は入れない
      party.members.push(from); party.names[from] = nm(m.n); party.ch[from] = okCh(m.ch); if(sponsor) party.via[from] = sponsor;
      party.dev[from] = cleanDev(m.dev); party.today[from] = (Array.isArray(m.today) ? m.today : []).slice(0, 60).map(cleanDev).filter(Boolean);
      sendRoster(); publishFeed(); handleRoster(); renderCall(); dockShow();
      kotsunJoin(from); return;
    }
    if(m.t === "full"){ toast("部屋がいっぱいです（" + MAXP + "人まで）"); party.members = [ST.me.id]; leaveCall(); return; }
    if(m.t === "roster" && from === party.host){
      const list = (Array.isArray(m.list) ? m.list : []).slice(0, MAXP);
      const before = new Set(party.members);
      party.members = []; for(const x of list){ const id = clean(x.id); if(!id) continue; party.members.push(id); party.names[id] = nm(x.n); party.ch[id] = okCh(x.ch); if(x.via) party.via[id] = clean(x.via); }
      if(!party.members.includes(ST.me.id)){ toast("部屋から出ました"); party.members = [ST.me.id]; leaveCall(); return; }
      for(const id of party.members) if(!before.has(id) && id !== ST.me.id && before.size > 1 && ST.friends[id]) toast(nm(party.names[id]) + "が入りました");
      publishFeed(); handleRoster(); renderCall(); dockShow();
      route(party.host, { t: "av", v: party.video }); return;
    }
    if(m.t === "leave"){ dropPeer(from); if(party.host === ST.me.id){ party.members = party.members.filter(x => x !== from); sendRoster(); publishFeed(); } renderCall(); dockShow(); return; }
    if(m.t === "end" && from === party.host){ toast("通話が終わりました"); party.host = null; const p = party; party = null; for(const pc of p.pcs.values()) try{ pc.close(); }catch(e){} if(p.local) p.local.getTracks().forEach(t => t.stop()); audios.textContent = ""; publishFeed(); dockShow(); if(view && view.kind === "call") renderCall(); return; }
    if(m.t === "kot" && from === party.host){ kotGot(m); return; }
    if(m.t === "kotdone" && from === party.host){ kotDone(nm(m.partner)); return; }
    if(m.t === "av"){ party.vOn[from] = !!m.v; renderCall(); if(party.host === ST.me.id && m.to === ST.me.id){ /* ホストあて：ほかの人にも知らせる */ for(const id of party.members) if(id !== ST.me.id && id !== from) route(id, { t: "av2", who: from, v: !!m.v }); } return; }
    if(m.t === "av2" && from === party.host){ party.vOn[clean(m.who)] = !!m.v; renderCall(); return; }
    if(m.t === "sdp" || m.t === "ice"){
      // 部屋の名簿より先にとどいた連絡は、とっておいて名簿がきてから使う
      if(!party.members.includes(from)){ const q = party.early.get(from) || []; if(q.length < 80) q.push(m); party.early.set(from, q); return; }
      await onSignal(from, m); return;
    }
  }
  // ---------- 部屋に入ると、そのままコツン ----------
  // 入った人と、部屋にいる1人ずつがコツンする。今日はじめての2人には、同じキャラ（S1）が1体ずつ生まれる
  // 今までのコツンと同じく、同じ相手とは1日1回（バトルでコツンした相手もふくむ）。2回目は「また明日」で、通話はそのまま続く
  const myDev = () => { const A = API(); return cleanDev(A && A.dev ? A.dev() : ""); };
  const myToday = () => { const A = API(); try{ return A && A.kot ? A.kot.today().map(cleanDev).filter(Boolean).slice(0, 60) : []; }catch(e){ return []; } };
  function cleanDev(v){ return String(v || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 16); }
  function kotsunJoin(id){
    const A = API(); if(!A || !A.kot || !party || party.host !== ST.me.id) return;
    const dj = party.dev[id]; if(!dj) return;
    party.today[ST.me.id] = [...new Set([...(party.today[ST.me.id] || []), ...myToday()])];   // 自分の今日のコツン（バトルの分もふくむ）
    for(const x of party.members){
      if(x === id) continue;
      const dx = party.dev[x]; if(!dx || dx === dj) continue;
      const key = [id, x].sort().join(":"), again = party.kot.has(key); party.kot.add(key);
      const tj = party.today[id] || (party.today[id] = []), tx = party.today[x] || (party.today[x] = []);
      if(again || tj.includes(dx) || tx.includes(dj)){
        // 今日はもうコツンした2人：キャラは生まれない（まちがえないように、2人ともにお知らせ）
        for(const [to, other] of [[id, x], [x, id]]){ const m = { t: "kotdone", partner: nm(party.names[other]) }; if(to === ST.me.id) kotDone(m.partner); else route(to, m); }
        continue;
      }
      let cid = null; try{ cid = A.kot.draw(); }catch(e){} if(!cid) continue;
      tj.push(dx); tx.push(dj);
      for(const [to, other, od] of [[id, x, dx], [x, id, dj]]){
        const m = { t: "kot", cid, iid: rid(10), partner: nm(party.names[other]), pdev: od };
        if(to === ST.me.id) kotGot(m); else route(to, m);
      }
    }
  }
  // 生まれる演出は1体ずつ（前の画面を閉じてから次）
  const kotQ = []; let kotBusy = false;
  function kotGot(m){
    const cid = String(m.cid || ""); if(!/^\d{3}_[a-z]+$/.test(cid)) return;
    kotQ.push({ cid, iid: clean(m.iid) || rid(10), partner: nm(m.partner), pdev: cleanDev(m.pdev) }); kotRun();
  }
  function kotRun(){
    if(kotBusy || !kotQ.length) return;
    const bo = document.getElementById("birth");
    if(bo && !bo.hidden){ setTimeout(kotRun, 600); return; }
    const A = API(); if(!A || !A.kot){ kotQ.length = 0; return; }
    kotBusy = true; const m = kotQ.shift();
    try{ A.kot.born(m); }catch(e){}
    setTimeout(() => { kotBusy = false; kotRun(); }, 900);
  }
  let kotDoneNames = [], kotDoneT = 0;
  function kotDone(name){
    if(!kotDoneNames.includes(name)) kotDoneNames.push(name);
    clearTimeout(kotDoneT);
    kotDoneT = setTimeout(() => { toast(kotDoneNames.slice(0, 3).join("・") + (kotDoneNames.length > 3 ? "ほか" : "") + "とは今日もうコツン済み。キャラはまた明日！"); kotDoneNames = []; }, 1200);
  }
  function handleRoster(){
    for(const id of party.members){ if(id === ST.me.id || party.pcs.has(id)) continue; if(ST.me.id < id) makePeer(id, true); }
    for(const id of [...party.pcs.keys()]) if(!party.members.includes(id)) dropPeer(id);
    for(const [id, q] of [...party.early]) if(party.members.includes(id)){ party.early.delete(id); (async () => { for(const m of q) await onSignal(id, m).catch(() => {}); })(); }
  }
  function localTrack(kind){ const s = party && party.local; if(!s) return null; const t = kind === "audio" ? s.getAudioTracks()[0] : s.getVideoTracks()[0]; return t && t.readyState === "live" ? t : null; }
  function makePeer(id, offer){
    const pc = new RTCPeerConnection({ iceServers: ICE }); party.pcs.set(id, pc);
    pc.onicecandidate = e => { if(e.candidate && pc.__sent) route(id, { t: "ice", c: e.candidate.toJSON() }); };
    pc.ontrack = e => { let s = party && party.remote.get(id); if(!s){ s = new MediaStream(); party.remote.set(id, s); } if(!s.getTracks().includes(e.track)) s.addTrack(e.track); if(e.track.kind === "audio") attachAudio(id, s); renderCall(); };
    pc.onconnectionstatechange = () => {
      if(!party) return;
      if(pc.connectionState === "connected"){ pc.__tries = 0; route(id, { t: "av", v: party.video }); }
      if(pc.connectionState === "failed") retry(id, pc);
      renderCall();
    };
    // 20秒たってもつながらないときは、つなぎ直す
    setTimeout(function watch(){ if(!party || party.pcs.get(id) !== pc) return; if(pc.connectionState !== "connected"){ retry(id, pc); setTimeout(watch, 20000); } }, 20000);
    if(offer){
      // 音声と映像の通り道を最初から用意（ビデオはあとからオン・オフ。つなぎ直しはいらない）
      const ta = pc.addTransceiver("audio", { direction: "sendrecv" }), tv = pc.addTransceiver("video", { direction: "sendrecv" });
      ta.sender.replaceTrack(localTrack("audio")).catch(() => {}); tv.sender.replaceTrack(party.video ? localTrack("video") : null).catch(() => {});
      (async () => { const o = await pc.createOffer(); await pc.setLocalDescription(o); await gathered(pc); const d = pc.localDescription; pc.__sent = true; route(id, { t: "sdp", d: { type: d.type, sdp: d.sdp } }); })().catch(() => {});
    }
    return pc;
  }
  async function onSignal(from, m){
    let pc = party.pcs.get(from);
    if(m.t === "sdp" && m.d && (m.d.type === "offer" || m.d.type === "answer") && typeof m.d.sdp === "string"){
      if(m.d.type === "offer"){
        if(!pc) pc = makePeer(from, false);
        await pc.setRemoteDescription({ type: "offer", sdp: m.d.sdp }); await flushIce(from, pc);
        for(const t of pc.getTransceivers()){ const k = t.receiver && t.receiver.track && t.receiver.track.kind; if(!k) continue; t.direction = "sendrecv"; t.sender.replaceTrack(k === "video" ? (party.video ? localTrack("video") : null) : localTrack("audio")).catch(() => {}); }
        const a = await pc.createAnswer(); await pc.setLocalDescription(a); await gathered(pc); const d = pc.localDescription; pc.__sent = true; route(from, { t: "sdp", d: { type: d.type, sdp: d.sdp } });
      }else if(pc && pc.signalingState === "have-local-offer"){ await pc.setRemoteDescription({ type: "answer", sdp: m.d.sdp }); await flushIce(from, pc); }
    }else if(m.t === "ice" && m.c){
      // 相手の説明（SDP）より先にとどいた候補は、とっておく
      if(!pc || !pc.remoteDescription){ const q = party.ice.get(from) || []; if(q.length < 60) q.push(m.c); party.ice.set(from, q); return; }
      try{ await pc.addIceCandidate(m.c); }catch(e){}
    }
  }
  // つながらないとき：申しこむ側（番号が小さい方）が、経路をさがし直す（3回まで）
  async function retry(id, pc){
    if(!party || ST.me.id > id) return;
    pc.__tries = (pc.__tries || 0) + 1;
    if(pc.__tries > 3){ toast(nm(party.names[id]) + "とつながりませんでした（ネットワークの制限かも）"); return; }
    try{ pc.__sent = false; const o = await pc.createOffer({ iceRestart: true }); await pc.setLocalDescription(o); await gathered(pc); const d = pc.localDescription; pc.__sent = true; route(id, { t: "sdp", d: { type: d.type, sdp: d.sdp } }); }catch(e){}
  }
  // 候補が集まるまで少しまつ（最大2.5秒）
  function gathered(pc){ return new Promise(res => { if(pc.iceGatheringState === "complete") return res(); const t = setTimeout(res, 2500); pc.addEventListener("icegatheringstatechange", () => { if(pc.iceGatheringState === "complete"){ clearTimeout(t); res(); } }); }); }
  async function flushIce(id, pc){ const q = party && party.ice.get(id); if(!q) return; party.ice.delete(id); for(const c of q){ try{ await pc.addIceCandidate(c); }catch(e){} } }
  function dropPeer(id){ const pc = party && party.pcs.get(id); if(pc){ try{ pc.close(); }catch(e){} party.pcs.delete(id); } if(party){ party.remote.delete(id); delete party.vOn[id]; party.ice.delete(id); party.early.delete(id); } const a = audios.querySelector('[data-id="' + id + '"]'); if(a) a.remove(); }
  function attachAudio(id, s){ let a = audios.querySelector('[data-id="' + id + '"]'); if(!a){ a = el("audio"); a.dataset.id = id; a.autoplay = true; audios.append(a); } if(a.srcObject !== s) a.srcObject = s; a.play && a.play().catch(() => {}); }
  async function setVideo(on){
    if(!party) return;
    if(on && !localTrack("video")){
      const vs = await getMedia(true); const vt = vs && vs.getVideoTracks()[0];
      if(!vt){ toast("カメラが使えませんでした"); return; }
      vs.getAudioTracks().forEach(t => t.stop());
      if(!party.local) party.local = new MediaStream(); party.local.addTrack(vt);
    }
    party.video = !!on;
    const vt = localTrack("video");
    if(vt) vt.enabled = !!on;
    for(const pc of party.pcs.values()) for(const t of pc.getTransceivers()) if(t.receiver && t.receiver.track && t.receiver.track.kind === "video") t.sender.replaceTrack(on ? vt : null).catch(() => {});
    if(!on && vt){ vt.stop(); party.local.removeTrack(vt); }
    for(const id of party.members) if(id !== ST.me.id) route(id, { t: "av", v: party.video });
    renderCall();
  }
  function openCall(){ const P = panel("コツンズコール", "wsoc"); view = { kind: "call", P }; dockShow(); renderCall(); }
  // フレンドがいる部屋（フレンドのだれかが入っている部屋）
  function liveParties(){
    const out = new Map();
    for(const [fid, c] of Object.entries(cacheFeed)){
      const p = c.party; if(!p || !p.id || now() - p.at > 3 * 3600e3 || !isOn(fid)) continue;
      const o = out.get(p.id) || { id: p.id, host: p.host, n: p.n, friends: [], mode: p.mode };
      o.friends.push(fid); o.n = Math.max(o.n, p.n); out.set(p.id, o);
    }
    return [...out.values()];
  }
  function renderCall(){
    if(!view || view.kind !== "call") return; const P = view.P; P.body.textContent = "";
    if(!party){
      const start = el("div", "wcstart");
      const v1 = el("button", "wcallb"); v1.type = "button"; v1.innerHTML = '<span class="wci">' + ICON.phone + '</span><span><b>コツンルームをつくる</b><small>つくったら、コツン依頼で友達をさそおう</small></span>'; v1.addEventListener("click", () => startCall(false));
      const v2 = el("button", "wcallb video"); v2.type = "button"; v2.innerHTML = '<span class="wci">' + ICON.video + '</span><span><b>ビデオでコツンルームをつくる</b><small>顔を見ながら話せます</small></span>'; v2.addEventListener("click", () => startCall(true));
      start.append(v1, v2); P.body.append(start);
      const live = liveParties();
      if("Notification" in window && Notification.permission === "default"){
        const nb = el("button", "wnotif"); nb.type = "button"; nb.textContent = "🔔 コツン依頼やお知らせを、スマホの通知でも受け取る";
        nb.addEventListener("click", async () => { try{ await Notification.requestPermission(); }catch(e){} renderCall(); });
        start.after(nb);
      }
      P.body.append(el("div", "wsech", "友達がいるコツンルーム"));
      if(!live.length) P.body.append(el("div", "wempty", "いまはありません。友達がコツンルームにいると、ここから入れます。"));
      for(const p of live){
        const r = el("div", "wfrow wroom"); const fs = p.friends.map(fname);
        const av = el("div", "wravs"); for(const fid of p.friends.slice(0, 3)) av.append(charArt(cacheFeed[fid] && cacheFeed[fid].ch, fname(fid)));
        const tx = el("div", "wftx"); tx.append(el("b", null, fs.slice(0, 3).join("・") + (fs.length > 3 ? " ほか" : "") + "が参加中"), el("small", null, p.n + "人" + (p.n > p.friends.length ? "（まだ知らない人も" + (p.n - p.friends.length) + "人）" : "")));
        const j = el("button", "btn primary small", "入る"); j.type = "button"; j.disabled = p.n >= MAXP; if(p.n >= MAXP) j.textContent = "満員";
        j.addEventListener("click", () => joinCall(sponsorOf(p), p.id, p.host));
        r.append(av, tx, j); P.body.append(r);
      }
      P.body.append(el("div", "wsech", "フレンド"));
      const fids = Object.keys(ST.friends).sort((a, b) => (isOn(b) - isOn(a)) || fname(a).localeCompare(fname(b), "ja"));
      if(!fids.length) P.body.append(el("div", "wempty", "まだフレンドがいません。コツンズコンタクトでフレンドになろう。"));
      for(const fid of fids) P.body.append(friendRow(fid, true));
      P.body.append(note("コツンルームに入ると、そこにいる人とコツンになり、今日はじめての相手とならキャラが生まれます（同じ相手とは1日1回。バトルでコツンした相手もふくむ）。友達のいる部屋なら、まだ知らない人がいても入れます。音声と映像はスマホどうしで直接つながります（サーバーには流れません）。10人まで。学校や会社のWi-Fiなど、つながらない場所もあります。"));
      return;
    }
    const n = party.members.length;
    const grid = el("div", "wparty n" + Math.min(n, 10) + (n > 4 ? " many" : ""));
    for(const id of party.members){
      const me = id === ST.me.id; const t = el("div", "wtile" + (me ? " me" : ""));
      const s = me ? party.local : party.remote.get(id);
      const vOn = me ? party.video : !!party.vOn[id];
      const vt = s && s.getVideoTracks().find(x => x.readyState === "live");
      if(vOn && vt){ const v = el("video"); v.autoplay = true; v.playsInline = true; v.muted = true; v.srcObject = s; if(!me) v.classList.add("nomirror"); t.append(v); }
      else t.append(charArt(party.ch[id], party.names[id], true));
      const pc = party.pcs.get(id);
      const tag = el("span", "wtname", me ? "あなた" : (party.names[id] || "") + (ST.friends[id] ? "" : "（フレンドのフレンド）"));
      t.append(tag);
      if(!me && !(pc && pc.connectionState === "connected")) t.append(el("span", "wtwait", "つないでいます…"));
      if(id === party.host) t.append(el("span", "wthost", "部屋の主"));
      grid.append(t);
    }
    const acts = el("div", "wpacts");
    const wv = el("button", "btn primary small"); wv.type = "button"; wv.innerHTML = ICON.wave + " コツン依頼"; wv.addEventListener("click", pickWave);
    const vb = el("button", "btn ghost small", party.video ? "ビデオをオフ" : "ビデオをオン"); vb.type = "button"; vb.addEventListener("click", () => setVideo(!party.video));
    const mu = el("button", "btn ghost small", party.muted ? "ミュート中" : "ミュート"); mu.type = "button"; mu.addEventListener("click", () => { party.muted = !party.muted; if(party.local) party.local.getAudioTracks().forEach(t => { t.enabled = !party.muted; }); renderCall(); });
    acts.append(wv, vb, mu);
    const acts2 = el("div", "wpacts");
    if(party.host === ST.me.id){ const gm = el("button", "btn hot small", "みんなでコツンズ対戦"); gm.type = "button"; gm.addEventListener("click", hostGame); acts2.append(gm); }
    const lv = el("button", "btn small wleave", "切る"); lv.type = "button"; lv.addEventListener("click", leaveCall); acts2.append(lv);
    const st = el("div", "wroomst", (party.host === ST.me.id ? "あなたのコツンルーム" : nm(party.names[party.host]) + "さんのコツンルーム") + "　" + n + " / " + MAXP + "人");
    if(window.kzInfo) st.append(window.kzInfo.btn("入ってきた人とはコツンになり、今日はじめての相手ならキャラが生まれます。友達の友達も入れます。ずっと話していなくても大丈夫。ビデオがオフのときは相棒キャラが出ます。"));
    P.body.append(grid, acts, acts2, st);
  }
  function pickWave(){
    const fids = Object.keys(ST.friends).filter(f => !party.members.includes(f));
    if(!fids.length){ toast("呼べるフレンドがいません"); return; }
    const old = view.P.body.querySelector(".wpick"); if(old) old.remove();
    const box = el("div", "wpick"); box.append(el("b", null, "コツン依頼を送るフレンド"));
    const sel = new Set();
    for(const fid of fids.sort((a, b) => isOn(b) - isOn(a))){ const b = el("button", "wpickb"); b.type = "button"; b.append(charArt(cacheFeed[fid] && cacheFeed[fid].ch, fname(fid)), el("span", null, fname(fid)), onTag(fid)); b.addEventListener("click", () => { if(sel.has(fid)) sel.delete(fid); else sel.add(fid); b.classList.toggle("on", sel.has(fid)); }); box.append(b); }
    const go = el("button", "btn primary small", "送る"); go.type = "button"; go.addEventListener("click", () => { if(!sel.size) return; wave([...sel]); box.remove(); });
    const no = el("button", "btn ghost small", "やめる"); no.type = "button"; no.addEventListener("click", () => box.remove());
    const r = el("div", "wpacts"); r.append(no, go); box.append(r); view.P.body.prepend(box);
  }
  function hostGame(){
    if(!party) return;
    closePanel(); $("b-friend").click();
    setTimeout(() => { const c = $("b-create"); if(c) c.click(); let tries = 0;
      const t = setInterval(() => { const code = ($("l-code") || {}).textContent || ""; if(code.trim() || ++tries > 40){ clearInterval(t); if(code.trim() && party) for(const id of party.members) if(id !== ST.me.id) route(id, { t: "game", code: code.trim() }); } }, 250); }, 300);
  }
  // ---------- すぐ対戦：フレンドリスト・コンタクト・トークから、その友達と対戦の部屋をつくってさそう ----------
  const DUEL_TTL = 10 * 60e3;   // さそいの「入る」は10分まで
  function duelBtn(fid){
    const b = el("button", "btn hot small wfi wduel", ""); b.type = "button"; b.innerHTML = ICON.duel;
    b.setAttribute("aria-label", fname(fid) + "とすぐ対戦"); b.title = "すぐ対戦";
    b.addEventListener("click", e => { e.stopPropagation(); duel(fid); }); return b;
  }
  let duelBusy = false;
  async function duel(fid){
    if(!ST.friends[fid] || duelBusy) return;
    const A = API(); if(!A || !A.duelRoom) return;
    duelBusy = true;
    try{
      const code = await A.duelRoom(); if(!code) return;
      closePanel();
      const m = { id: rid(10), me: true, at: now(), k: "game", code };
      (ST.msgs[fid] = ST.msgs[fid] || []).push(m); save();
      await liveTo(fid, { t: "duel", code, mid: m.id }); publishMailbox(fid);
      toast(isOn(fid) ? "🎮 " + fname(fid) + "さんを対戦にさそいました" : "🎮 " + fname(fid) + "さんにさそいを送りました（いまはオフラインです）");
    }finally{ duelBusy = false; }
  }
  function gotDuel(f, m){
    const code = String(m.code || ""); if(!/^\d{6}$/.test(code)) return;
    if(mergeMsg(f, { id: m.mid ? clean(String(m.mid)) : rid(10), at: now(), k: "game", code })){ save(); badge(); refresh(); }
    banner("🎮 " + fname(f) + "さんが対戦にさそっています！", "入る", () => joinDuel(code), "duel");
  }
  function joinDuel(code){
    const A = API(); if(!A) return;
    if(A.busyGame && A.busyGame()){ toast("いまの対戦が終わってから入ってね"); return; }
    closePanel(); A.joinCode(code);
  }
  // お知らせ
  function banner(text, okLabel, ok, kind){
    const old = document.querySelector(".wbanner");
    if(old && old.dataset.kind === "wave" && kind === "room") return;   // コツン依頼のお知らせを、部屋のお知らせで消さない
    if(old) old.remove();
    const b = el("div", "wbanner" + (kind ? " k-" + kind : "")); b.setAttribute("role", "alert"); b.dataset.kind = kind || "";
    const y = el("button", "btn primary small", okLabel); y.type = "button"; y.addEventListener("click", () => { b.remove(); ok(); });
    const n = el("button", "btn ghost small", "あとで"); n.type = "button"; n.addEventListener("click", () => b.remove());
    b.append(el("span", null, text), y, n); document.body.append(b); setTimeout(() => b.remove(), kind === "wave" ? 60000 : 30000);
    try{ if(navigator.vibrate) navigator.vibrate(kind === "wave" ? [30, 70, 30, 70, 30] : [30, 60, 30]); }catch(e){}
    notifyOS(text);
  }
  // アプリを開いていないとき（ほかのタブ・画面）は、スマホの通知でも知らせる（「通知を受け取る」をオンにした人だけ）
  function notifyOS(text){
    try{
      if(!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
      const n = new Notification("コツンズ", { body: text.replace(/^[^\p{L}\p{N}]+/u, ""), tag: "kz-call", icon: "apple-touch-icon.png" });
      n.onclick = () => { try{ window.focus(); }catch(e){} n.close(); };
    }catch(e){}
  }
  // 部屋に入ったら、部屋のお知らせ（とコツン依頼）は閉じる
  function dropBanners(){ const b = document.querySelector(".wbanner"); if(b && ["room", "wave", "duel"].includes(b.dataset.kind)) b.remove(); }
  const waveFor = new Map();   // コツン依頼が来ている部屋（その部屋の「集まっています」は出さない）
  function showWave(f, pid, host, mid){
    if(mergeMsg(f, { id: mid ? clean(String(mid)) : rid(10), at: now(), k: "wave" })){ save(); badge(); }   // 同じidは、あとで届くメールボックスと二重にならない
    if(party && party.id === pid) return;
    waveFor.set(pid, now());
    banner("💥 " + fname(f) + "さんがコツン依頼をしてきている！", "入る", () => joinCall(f, pid, host || f), "wave");
  }
  // ---------- 部屋のお知らせ：「〇〇さんがコツンズコールをはじめた！」「〇〇さんと〇〇さんがコツンルームにいます！」 ----------
  // フレンドのフィードが変わったら、少し待ってまとめて見る（2人の更新が続けて来るので）。同じ部屋は、人がふえたときだけ。1分に1回まで
  const roomNote = new Map(); let roomT = 0;
  function roomCheck(){ clearTimeout(roomT); roomT = setTimeout(roomNotify, 1200); }
  function roomText(p){
    const names = p.friends.map(f => fname(f) + "さん"), others = Math.max(0, p.n - p.friends.length);
    if(p.n <= 1) return "📞 " + names[0] + "がコツンズコールをはじめた！";
    if(names.length >= 2){ const extra = names.length - 2 + others; return "📞 " + names.slice(0, 2).join("と") + (extra ? "、ほか" + extra + "人" : "") + "がコツンルームにいます！"; }
    return "📞 " + names[0] + "たち" + p.n + "人がコツンルームにいます！";
  }
  function roomNotify(){
    const quiet = booted + 8000 > now();   // 開いたときに残っていた部屋は、お知らせしない（一覧には出る）
    for(const p of liveParties()){
      const was = roomNote.get(p.id), size = p.n, fc = p.friends.length;
      if(was && size <= was.n && fc <= was.f) continue;             // ふえたときだけ
      const rec = { n: Math.max(size, was ? was.n : 0), f: Math.max(fc, was ? was.f : 0), at: was ? was.at : 0 };
      if(quiet || (party && party.id === p.id)){ roomNote.set(p.id, rec); continue; }
      const w = waveFor.get(p.id); if(w && now() - w < 5 * 60e3){ roomNote.set(p.id, rec); continue; }
      if(rec.at && now() - rec.at < 20e3){ clearTimeout(roomT); roomT = setTimeout(roomNotify, 20e3 - (now() - rec.at) + 50); continue; }   // つづけて出しすぎない（あとでまとめて）
      rec.at = now(); roomNote.set(p.id, rec);
      banner(roomText(p), "入る", () => joinCall(sponsorOf(p), p.id, p.host), "room");
    }
  }
  const sponsorOf = p => p.friends.includes(p.host) ? p.host : p.friends[0];
  function showGame(f, code){ banner("🎮 " + fname(f) + "が対戦の部屋をつくりました", "入る", () => { const A = API(); if(A) A.joinCode(code); }); }

  // ---------------------------------------------------------------- オンライン（フレンドにだけ見える）
  const online = {};
  const isOn = fid => { const o = online[fid]; return !!(o && o.on && now() - o.at < 4 * 60e3); };
  function onTag(fid){
    const inCall = cacheFeed[fid] && cacheFeed[fid].party && isOn(fid);
    const t = el("span", "wontag" + (isOn(fid) ? " on" : "") + (inCall ? " call" : ""), inCall ? "通話中" : isOn(fid) ? "オンライン" : lastSeen(fid));
    return t;
  }
  const lastSeen = fid => { const o = online[fid]; if(!o || !o.at) return "オフライン"; const m = Math.round((now() - o.at) / 60e3); return m < 60 ? m + "分前" : m < 1440 ? Math.round(m / 60) + "時間前" : Math.round(m / 1440) + "日前"; };
  function friendRow(fid, forCall){
    const f = ST.friends[fid]; const r = el("div", "wfrow");
    const av = el("span", "wavw"); av.append(charArt(cacheFeed[fid] && cacheFeed[fid].ch, f.name)); if(isOn(fid)) av.append(el("i", "wondot"));
    const tx = el("div", "wftx"); tx.append(el("b", null, f.name)); tx.append(onTag(fid));
    r.append(av, tx);
    if(forCall){
      const b = el("button", "btn primary small"); b.type = "button"; b.innerHTML = ICON.wave + " 呼ぶ";
      b.addEventListener("click", async () => { if(!party) await startCall(false, [fid]); else wave([fid]); });
      r.append(b);
    }
    return r;
  }
  async function publishOnline(on){
    if(!mq || !ST.me) return;
    pub(TP + "on/" + ST.me.id, await seal(myFk, { on: on ? 1 : 0, at: now() }), true);
  }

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
    const s1 = el("button", "btn primary small", "コツンズポストに投稿"); s1.type = "button"; s1.addEventListener("click", () => shareSheet("sns"));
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
    box.append(el("b", null, kind === "sns" ? "コツンズポストに投稿" : "フレンドに送る"));
    lastCard.titles = newTitles();
    let pick = "result"; const cards = el("div", "wspick");
    const opts = [["result", lastCard]];
    if(lastCard.titles && lastCard.titles.length) opts.push(["title", { kind: "title", titles: lastCard.titles }]);
    for(const L of learned.slice(-3).reverse()) opts.push(["learn:" + L.q, { kind: "learn", q: L.q, a: L.a }]);
    let chosen = opts[0][1];
    for(const [k, c] of opts){ const b = el("button", "wspb" + (k === pick ? " on" : "")); b.type = "button"; b.append(cardEl(c)); b.addEventListener("click", () => { pick = k; chosen = c; for(const x of cards.children) x.classList.toggle("on", x === b); pubRow.hidden = kind !== "sns"; }); cards.append(b); }
    box.append(el("small", null, "えらんでください"), cards);
    const ta = el("input"); ta.type = "text"; ta.maxLength = 120; ta.placeholder = "一言（なくてもOK・フレンドだけに見えます）"; ta.setAttribute("aria-label", "一言"); box.append(ta);
    const pubRow = el("label", "wpubrow"); const cb = el("input"); cb.type = "checkbox"; cb.checked = true; pubRow.append(cb, el("span", null, "フレンドの友達にも見せる")); pubRow.hidden = kind !== "sns";
    box.append(pubRow);
    if(kind === "sns"){
      const go = el("button", "btn primary", "投稿する"); go.type = "button"; go.addEventListener("click", () => { post({ x: ta.value.trim(), card: chosen, fof: cb.checked }); bg.remove(); }); box.append(go);
    }else{
      const fids = Object.keys(ST.friends);
      if(!fids.length) box.append(el("div", "wempty", "まだフレンドがいません。"));
      for(const fid of fids){ const b = el("button", "wpickb"); b.type = "button"; b.append(avatar(fname(fid)), el("span", null, fname(fid))); b.addEventListener("click", () => { sendDM(fid, { card: chosen, x: ta.value.trim() }); toast(fname(fid) + "に送りました"); bg.remove(); }); box.append(b); }
    }
    const no = el("button", "btn ghost small", "やめる"); no.type = "button"; no.addEventListener("click", () => bg.remove()); box.append(no);
  }

  // ---------------------------------------------------------------- アイコン
  const ICON = {
    duel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 5 13.2h5.6L9.4 22 19 10h-5.8z"/></svg>',
    call: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/><path d="M15 3a6 6 0 0 1 6 6M15 6.5A2.5 2.5 0 0 1 17.5 9" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
    contact: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>',
    sns: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm1 2v9l4-4 4 4 2-2 4 4V5zm11 1.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>',
    video: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h12a2 2 0 0 1 2 2v1.5l4-2.5v10l-4-2.5V16a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/></svg>',
    camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l1.6 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.4zm3 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 2.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z"/></svg>',
    wave: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.2" cy="14" r="4.6"/><circle cx="16.8" cy="14" r="4.6"/><path d="M12 2.6l1 3.2-2 0zM6.4 4.6l2.6 2.4-1.6 1.1zM17.6 4.6l-2.6 2.4 1.6 1.1z"/></svg>',
    list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm-6 15.5C3 16 5.7 13 9 13s6 3 6 6.5V20H3zM16.5 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm.5 7.2c2.6.3 4.5 2.8 4.5 5.8V20h-4.8v-.5c0-2.4-.8-4.6-2.1-6.1.7-.2 1.6-.3 2.4-.2z"/></svg>',
  };

  // ---------------------------------------------------------------- はじめる
  window.KZ_SOC = { open: () => openHub(), friends: () => openFriends(), contact: () => openContact(), sns: () => openSNS("friends"), call: () => openCall(), thread: id => openThread(clean(id)), id: () => ST && ST.me ? ST.me.id : "" };
  async function boot(){
    const A = API(); if(!A || !A.uid()){ setTimeout(boot, 800); return; }
    if(!(window.crypto && crypto.subtle)){ return; }
    if(uid === A.uid() && ST) return;
    uid = A.uid(); load(); await ensureId(); badge(); booted = now();
    connect();
    const m = /^#(soc|thread)=?(.*)$/.exec(location.hash || "");
    if(m){ history.replaceState(null, "", location.pathname + location.search); if(m[1] === "thread" && m[2]) setTimeout(() => openThread(clean(m[2])), 600); }
  }
  boot();
  // アカウントを切りかえたとき
  setInterval(() => { const A = API(); if(A && A.uid() && A.uid() !== uid){ try{ if(mq) mq.end(true); }catch(e){} mq = null; ST = null; pairCache.clear(); fkCache.clear(); boot(); } }, 3000);
  document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible" && mq && !mq.connected){ try{ mq.reconnect(); }catch(e){} } publishOnline(document.visibilityState === "visible" || !!party); });
  window.addEventListener("pagehide", () => { publishOnline(false); });
  setInterval(() => { if(mq && mq.connected) publishOnline(document.visibilityState === "visible" || !!party); }, 60e3);
})();
