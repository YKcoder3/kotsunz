/* コツンズメモリー：試合の記録と、コツンズカメラで撮った写真・動画を、このスマホの中（IndexedDB）にためる。
   サーバーには送らない。アカウントごとに分けて保存する（ログインしていないときは "" のなかま）。
   items … 一覧用の小さな記録（日時・種類・小さな絵）。blobs … 写真・動画の本体（見るときだけ読む） */
(function(){
  "use strict";
  const NAME = "kotsunz-memory", VER = 1;
  let dbp = null;
  function db(){
    if(dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if(!window.indexedDB) return rej(new Error("no indexedDB"));
      let r; try{ r = indexedDB.open(NAME, VER); }catch(e){ return rej(e); }
      r.onupgradeneeded = () => {
        const d = r.result;
        if(!d.objectStoreNames.contains("items")){ const s = d.createObjectStore("items", { keyPath: "id" }); s.createIndex("uid_at", ["uid", "at"]); }
        if(!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs");
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error("blocked"));
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  // ひとまとまりの読み書き。fn の中で store に命令し、終わったら out を返す
  function run(stores, mode, fn){
    return db().then(d => new Promise((res, rej) => {
      const t = d.transaction(stores, mode), box = { out: undefined };
      t.oncomplete = () => res(box.out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("abort"));
      try{ fn(t, box); }catch(e){ try{ t.abort(); }catch(e2){} rej(e); }
    }));
  }
  function uid(){ try{ const a = JSON.parse(localStorage.getItem("kotsunz-accts-v1") || "{}"); return a && a.cur ? String(a.cur) : ""; }catch(e){ return ""; } }
  const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  let persisted = false;
  function persist(){ if(persisted) return; persisted = true; try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }catch(e){} }

  // 記録を入れる（同じ id なら上書き）。blob があれば本体も
  function put(item, blob){
    const it = Object.assign({ id: rid(), uid: uid(), at: Date.now() }, item);
    if(blob){ it.size = blob.size; it.type = blob.type; }
    persist();
    return run(["items", "blobs"], "readwrite", t => {
      t.objectStore("items").put(it);
      if(blob) t.objectStore("blobs").put(blob, it.id);
    }).then(() => it);
  }
  // その人の、ある期間の記録（新しい順）
  function list(from, to, who){
    const u = who == null ? uid() : who;
    return run(["items"], "readonly", (t, box) => {
      const out = []; box.out = out;
      const rg = IDBKeyRange.bound([u, from || 0], [u, to || 8.64e15]);
      t.objectStore("items").index("uid_at").openCursor(rg, "prev").onsuccess = e => { const c = e.target.result; if(c){ out.push(c.value); c.continue(); } };
    });
  }
  function blob(id){ return run(["blobs"], "readonly", (t, box) => { t.objectStore("blobs").get(id).onsuccess = e => { box.out = e.target.result || null; }; }); }
  function remove(id){ return run(["items", "blobs"], "readwrite", t => { t.objectStore("items").delete(id); t.objectStore("blobs").delete(id); }); }
  // 小さな絵（カレンダー用）。長い辺 max px の JPEG
  function thumb(src, max){
    max = max || 240;
    const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height; if(!w || !h) return "";
    const k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    try{ c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", .72); }catch(e){ return ""; }
  }
  function usage(){ try{ return navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : Promise.resolve(null); }catch(e){ return Promise.resolve(null); } }
  window.KZ_MEM = { put, list, blob, remove, thumb, uid, usage, id: rid, ok: () => !!window.indexedDB };
})();
