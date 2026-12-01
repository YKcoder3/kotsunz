/* コツンズマップ：いる場所のまわりの本物の地図（OpenStreetMap）を、コツンズの世界の絵にして描く
   ・道は石だたみ、公園は桜と木の森、川や池はきらきらの水、建物は青や赤の屋根の家
   ・地図データは Overpass API（OpenStreetMap）から、まわり約500mだけを取る。位置はほかのプレイヤーには送らない
   ・データ © OpenStreetMap contributors（ODbL） */
(function(){
  "use strict";
  const ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
  const R = 520;                                      // 半径（メートル）
  const PX = 1.05;                                     // 1メートル = 何px（CSS）
  const M_LAT = 111320;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let seed = 1; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

  function query(b){
    const bb = b.s + "," + b.w + "," + b.n + "," + b.e;
    return "[out:json][timeout:25];(" +
      'way["highway"](' + bb + ");" +
      'way["building"](' + bb + ");" +
      'way["natural"~"water|wood|scrub|grassland|beach|sand"](' + bb + ");" +
      'way["waterway"](' + bb + ");" +
      'relation["natural"="water"](' + bb + ");" +
      'relation["leisure"="park"](' + bb + ");" +
      'way["leisure"~"park|garden|playground|pitch|nature_reserve|common"](' + bb + ");" +
      'way["landuse"~"grass|forest|meadow|recreation_ground|village_green|cemetery|reservoir|basin|orchard|farmland"](' + bb + ");" +
      'way["railway"~"rail|light_rail|tram|narrow_gauge"](' + bb + ");" +
      'way["amenity"~"school|university|college|library|place_of_worship|hospital"](' + bb + ");" +
      'node["railway"="station"]["name"](' + bb + ");" +
      'node["amenity"~"school|library|university"]["name"](' + bb + ");" +
      ");out geom qt;";
  }
  async function fetchData(lat, lon){
    const dLat = R / M_LAT, dLon = R / (M_LAT * Math.cos(lat * Math.PI / 180));
    const b = { s: +(lat - dLat).toFixed(5), n: +(lat + dLat).toFixed(5), w: +(lon - dLon).toFixed(5), e: +(lon + dLon).toFixed(5) };
    const key = "kz-map:" + lat.toFixed(3) + "," + lon.toFixed(3);
    try{ const c = sessionStorage.getItem(key); if(c) return JSON.parse(c); }catch(e){}
    let last = null;
    for(const url of ENDPOINTS){
      try{
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
        const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query(b)), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: ctl.signal });
        clearTimeout(t);
        if(!r.ok){ last = new Error("HTTP " + r.status); continue; }
        const j = await r.json();
        if(!j || !Array.isArray(j.elements)) { last = new Error("bad"); continue; }
        try{ sessionStorage.setItem(key, JSON.stringify(j)); }catch(e){}
        return j;
      }catch(e){ last = e; }
    }
    throw last || new Error("no data");
  }

  // ---------------- 分類 ----------------
  const ROAD = { motorway: 15, trunk: 14, primary: 12, secondary: 11, tertiary: 9.5, unclassified: 7.5, residential: 7.5, living_street: 6.5, service: 5, pedestrian: 6, track: 4, footway: 3.2, path: 3.2, cycleway: 3.2, steps: 2.6, motorway_link: 9, trunk_link: 9, primary_link: 8, secondary_link: 8, tertiary_link: 7 };
  const isWater = t => t.natural === "water" || t.waterway === "riverbank" || t.landuse === "reservoir" || t.landuse === "basin" || t.natural === "beach" && false;
  const isGreen = t => /^(park|garden|playground|pitch|nature_reserve|common)$/.test(t.leisure || "") || /^(grass|meadow|recreation_ground|village_green|cemetery|orchard)$/.test(t.landuse || "") || /^(grassland|scrub)$/.test(t.natural || "");
  const isWood = t => t.natural === "wood" || t.landuse === "forest";
  const isSand = t => t.natural === "beach" || t.natural === "sand";
  const isFarm = t => t.landuse === "farmland";

  function render(host, opts){
    const lat = opts.lat, lon = opts.lon;
    const cosLat = Math.cos(lat * Math.PI / 180);
    const W = Math.round(2 * R * PX), Hh = W;               // 絵の大きさ（CSS px）
    const dpr = Math.min(clamp((window.devicePixelRatio || 1) * 1.4, 1.5, 3), Math.sqrt(15e6) / W);
    const toXY = (la, lo) => [W / 2 + (lo - lon) * M_LAT * cosLat * PX, Hh / 2 - (la - lat) * M_LAT * PX];
    const data = opts.data;
    seed = Math.floor(Math.abs(lat * 1e4) + Math.abs(lon * 1e4)) % 2147483647 || 7;
    // 図形を集める
    const L = { water: [], river: [], green: [], wood: [], sand: [], farm: [], road: [], rail: [], bld: [], poi: [] };
    const ring = g => g.map(p => toXY(p.lat, p.lon));
    for(const e of data.elements || []){
      const t = e.tags || {};
      if(e.type === "node"){ if(t.name && (t.railway === "station" || t.amenity)) L.poi.push({ xy: toXY(e.lat, e.lon), name: String(t["name:ja"] || t.name).slice(0, 14), kind: t.railway === "station" ? "station" : t.amenity }); continue; }
      if(e.type === "relation" && Array.isArray(e.members)){
        const outers = e.members.filter(m => m.type === "way" && m.role !== "inner" && Array.isArray(m.geometry)).map(m => ring(m.geometry));
        if(isWater(t)) L.water.push(...outers); else if(isGreen(t)) L.green.push(...outers); else if(isWood(t)) L.wood.push(...outers);
        if(t.name && isGreen(t) && outers[0]) L.poi.push({ xy: centroid(outers[0]), name: String(t["name:ja"] || t.name).slice(0, 14), kind: "park", area: area(outers[0]) });
        continue;
      }
      if(e.type !== "way" || !Array.isArray(e.geometry)) continue;
      const pts = ring(e.geometry);
      if(t.building){ L.bld.push({ pts, id: e.id, lv: +t["building:levels"] || 0 }); continue; }
      if(isWater(t)){ L.water.push(pts); continue; }
      if(t.waterway && /river|stream|canal|drain|ditch/.test(t.waterway)){ L.river.push({ pts, w: t.waterway === "river" ? 18 : t.waterway === "canal" ? 12 : 5 }); continue; }
      if(t.highway && ROAD[t.highway] && t.area !== "yes" && t.tunnel !== "yes"){ L.road.push({ pts, w: ROAD[t.highway], k: t.highway, br: t.bridge === "yes" }); continue; }
      if(t.railway && t.tunnel !== "yes"){ L.rail.push(pts); continue; }
      if(isWood(t)){ L.wood.push(pts); continue; }
      if(isGreen(t)){ L.green.push(pts); if(t.name) L.poi.push({ xy: centroid(pts), name: String(t["name:ja"] || t.name).slice(0, 14), kind: "park", area: area(pts) }); continue; }
      if(isSand(t)){ L.sand.push(pts); continue; }
      if(isFarm(t)){ L.farm.push(pts); continue; }
      if(t.amenity && t.name){ L.poi.push({ xy: centroid(pts), name: String(t["name:ja"] || t.name).slice(0, 14), kind: t.amenity, area: area(pts) }); }
    }
    // ---------------- 描く ----------------
    const cv = document.createElement("canvas"); cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); cv.className = "kzm-cv";
    cv.style.width = W + "px"; cv.style.height = Hh + "px";
    const g = cv.getContext("2d"); g.scale(dpr, dpr); g.lineJoin = "round"; g.lineCap = "round";
    // 地面：やわらかい草原
    const bg = g.createRadialGradient(W / 2, Hh / 2, 40, W / 2, Hh / 2, W * .75); bg.addColorStop(0, "#eef3d6"); bg.addColorStop(1, "#dbe7bd"); g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
    for(let i = 0; i < 2600; i++){ g.fillStyle = rnd() < .5 ? "rgba(255,255,255,.35)" : "rgba(120,160,80,.16)"; g.beginPath(); g.arc(rnd() * W, rnd() * Hh, .6 + rnd() * 1.4, 0, 7); g.fill(); }
    for(let i = 0; i < 220; i++){ flower(g, rnd() * W, rnd() * Hh); }
    const poly = (pts, fill, stroke, lw) => { if(pts.length < 3) return; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for(let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); if(fill){ g.fillStyle = fill; g.fill(); } if(stroke){ g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); } };
    const line = (pts, col, w, dash) => { if(pts.length < 2) return; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for(let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
    for(const p of L.farm) poly(p, "#e7dfa6", "rgba(170,150,80,.35)", 1.2);
    for(const p of L.sand) poly(p, "#f6e6b8", "rgba(200,170,110,.5)", 1.2);
    for(const p of L.green){ poly(p, "#bfe08f", "#93c46b", 2.2); }
    for(const p of L.wood){ poly(p, "#a7d27e", "#7fb35f", 2.2); }
    // 水
    for(const p of L.water){ poly(p, "#8fd3ff", null); }
    for(const r of L.river){ line(r.pts, "#7cc8fb", r.w * PX + 4); line(r.pts, "#a9e0ff", r.w * PX * .55); }
    for(const p of L.water){ g.save(); g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.clip();
      const b = bounds(p); const wg = g.createLinearGradient(b[0], b[1], b[2], b[3]); wg.addColorStop(0, "#9edcff"); wg.addColorStop(1, "#4d9be8"); g.fillStyle = wg; g.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
      for(let i = 0; i < (b[2] - b[0]) * (b[3] - b[1]) / 900; i++){ g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1.2; const x = b[0] + rnd() * (b[2] - b[0]), y = b[1] + rnd() * (b[3] - b[1]); g.beginPath(); g.moveTo(x - 4, y); g.quadraticCurveTo(x, y - 2, x + 4, y); g.stroke(); }
      g.restore(); poly(p, null, "rgba(255,255,255,.85)", 2.5); }
    // 線路
    for(const p of L.rail){ line(p, "#7a6a88", 5.5); line(p, "#f4eadb", 2.2, [5, 6]); }
    // 道（ふち → 石だたみ → 大きい道は金の線）
    const roads = L.road.slice().sort((a, b) => a.w - b.w);
    for(const r of roads) if(r.w >= 5) line(r.pts, r.br ? "#8a7a9c" : "#bba27c", r.w * PX + 3);
    for(const r of roads){ if(r.w < 5) line(r.pts, "#efe1c4", r.w * PX, [2.5, 3]); else line(r.pts, "#f8ecd4", r.w * PX); }
    for(const r of roads) if(r.w >= 9.5) line(r.pts, "rgba(232,196,108,.9)", 1.4, [8, 7]);
    // 木（公園と森）
    const trees = [];
    for(const p of L.green.concat(L.wood)){ const dense = L.wood.includes(p); const b = bounds(p); const step = dense ? 11 : 17;
      for(let x = b[0] + step / 2; x < b[2]; x += step) for(let y = b[1] + step / 2; y < b[3]; y += step){ const jx = x + (rnd() - .5) * step * .8, jy = y + (rnd() - .5) * step * .8; if(rnd() < (dense ? .85 : .42) && inside([jx, jy], p) && !nearRoad(jx, jy)) trees.push([jx, jy, dense ? 0 : rnd()]); } }
    for(const r of roads){ if(r.w < 9.5) continue; for(let i = 1; i < r.pts.length; i++){ const a = r.pts[i - 1], c = r.pts[i]; const len = Math.hypot(c[0] - a[0], c[1] - a[1]); if(len < 1) continue; const ux = (c[0] - a[0]) / len, uy = (c[1] - a[1]) / len; const off = r.w * PX / 2 + 5;
      for(let d = 12; d < len; d += 26){ for(const sd of [-1, 1]){ const x = a[0] + ux * d - uy * off * sd, y = a[1] + uy * d + ux * off * sd; if(!L.bld.some(bd => { const q = bounds(bd.pts); return x > q[0] - 3 && x < q[2] + 3 && y > q[1] - 3 && y < q[3] + 3; })) trees.push([x, y, .2 + (d % 3) * .3, 1]); } } } }
    function nearRoad(x, y){ for(const r of roads) if(r.w >= 4) for(let i = 1; i < r.pts.length; i++) if(segDist(x, y, r.pts[i - 1], r.pts[i]) < r.w * PX / 2 + 4) return true; return false; }
    // 建物（影 → 壁 → 屋根）
    const ROOF = ["#4d6fc9", "#3e57a8", "#5a7fd6", "#c96a8a", "#8a63d2", "#d98b5f", "#4d6fc9"];
    const items = L.bld.map(b => ({ y: bounds(b.pts)[3], b })).concat(trees.map(t => ({ y: t[1], t })));
    items.sort((a, b) => a.y - b.y);
    for(const it of items){
      if(it.t){ tree(g, it.t[0], it.t[1], it.t[2]); continue; }
      const b = it.b, p = b.pts; if(p.length < 3) continue;
      const bb = bounds(p), small = (bb[2] - bb[0]) * (bb[3] - bb[1]) < 60;
      const h = clamp(2.5 + (b.lv || 2) * 1.3, 3, small ? 4 : 10);
      const roofC = ROOF[Math.abs(b.id || 0) % ROOF.length];
      // かげ
      poly(p.map(q => [q[0] + 3, q[1] + 3]), "rgba(60,40,90,.2)");
      // 壁（下にのびる面）：辺ごとに、手前を向いた面だけ
      for(let i = 0; i < p.length - 1; i++){ const a = p[i], c = p[i + 1]; if(c[0] === a[0] && c[1] === a[1]) continue;
        const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2; if(inside([mx, my + 1.2], p) || !inside([mx, my - 1.2], p)) continue; // 手前（下）を向いた壁だけ
        g.beginPath(); g.moveTo(a[0], a[1] - h); g.lineTo(c[0], c[1] - h); g.lineTo(c[0], c[1]); g.lineTo(a[0], a[1]); g.closePath();
        g.fillStyle = "#f1dcb6"; g.fill(); g.strokeStyle = "rgba(140,100,60,.4)"; g.lineWidth = .7; g.stroke();
        const len = Math.hypot(c[0] - a[0], c[1] - a[1]); if(!small && h > 4 && len > 9){ g.fillStyle = "rgba(90,130,200,.75)"; for(let d = 4; d < len - 3; d += 6){ const t = d / len; const x = a[0] + (c[0] - a[0]) * t, y = a[1] + (c[1] - a[1]) * t; g.fillRect(x - 1.2, y - h * .72, 2.4, Math.max(1.6, h * .38)); } }
      }
      const roof = p.map(q => [q[0], q[1] - h]);
      const rb = bounds(roof); const rg = g.createLinearGradient(rb[0], rb[1], rb[2], rb[3]); rg.addColorStop(0, shade(roofC, 28)); rg.addColorStop(1, shade(roofC, -12));
      poly(roof, rg, "rgba(40,30,70,.45)", .9);
      if(!small){ // 棟（屋根のてっぺんの線）
        const wide = rb[2] - rb[0] >= rb[3] - rb[1]; g.strokeStyle = "rgba(255,240,200,.55)"; g.lineWidth = 1.1; g.beginPath();
        if(wide){ const y = (rb[1] + rb[3]) / 2; g.moveTo(rb[0] + 3, y); g.lineTo(rb[2] - 3, y); } else { const x = (rb[0] + rb[2]) / 2; g.moveTo(x, rb[1] + 3); g.lineTo(x, rb[3] - 3); }
        g.stroke(); }
    }
    // まわりを少し暗く（絵の外を自然に）
    const vg = g.createRadialGradient(W / 2, Hh / 2, W * .3, W / 2, Hh / 2, W * .72); vg.addColorStop(0, "rgba(30,20,60,0)"); vg.addColorStop(1, "rgba(30,20,60,.35)"); g.fillStyle = vg; g.fillRect(0, 0, W, Hh);

    // ---------------- 表示（ドラッグで動かす・ボタンで大きさ） ----------------
    host.textContent = "";
    const stage = document.createElement("div"); stage.className = "kzm-stage";
    const layer = document.createElement("div"); layer.className = "kzm-layer"; layer.style.width = W + "px"; layer.style.height = Hh + "px";
    layer.append(cv);
    // 名前の札（公園・学校・駅）。重ならないものだけ
    const placed = [];
    const pois = L.poi.filter(x => x.name).sort((a, b) => (b.kind === "station") - (a.kind === "station") || (b.area || 0) - (a.area || 0)).slice(0, 14);
    for(const x of pois){ const [px, py] = x.xy; if(px < 20 || py < 20 || px > W - 20 || py > Hh - 20) continue; if(placed.some(q => Math.abs(q[0] - px) < 90 && Math.abs(q[1] - py) < 26)) continue; placed.push([px, py]);
      const tag = document.createElement("div"); tag.className = "kzm-tag k-" + (x.kind === "station" ? "st" : x.kind === "park" ? "pk" : "sc"); tag.style.left = px + "px"; tag.style.top = py + "px";
      tag.innerHTML = '<i></i>'; tag.append(document.createTextNode(x.name)); layer.append(tag); }
    // コツンスポット（お試しの飾り）：公園や広い道のそば
    const spots = []; const SN = ["コツンの泉", "はやおしの塔", "ひらめき広場", "クイズの森", "ナゾの門"];
    const cand = L.poi.filter(x => x.kind === "park").map(x => x.xy).concat(trees.filter((_, i) => i % 37 === 0).map(t => [t[0], t[1]]));
    for(let i = 0; spots.length < 5 && i < 60; i++){ const c = cand.length ? cand[Math.floor(rnd() * cand.length)] : [W * (.2 + rnd() * .6), Hh * (.2 + rnd() * .6)]; if(spots.some(s => Math.hypot(s[0] - c[0], s[1] - c[1]) < 140)) continue; if(Math.hypot(c[0] - W / 2, c[1] - Hh / 2) < 60) continue; spots.push(c); }
    if(spots.length < 3) for(let i = 0; spots.length < 4 && i < 40; i++){ const c = [W * (.18 + rnd() * .64), Hh * (.18 + rnd() * .64)]; if(!spots.some(s => Math.hypot(s[0] - c[0], s[1] - c[1]) < 140)) spots.push(c); }
    spots.forEach((c, i) => { const sp = document.createElement("div"); sp.className = "kzm-spot"; sp.style.left = c[0] + "px"; sp.style.top = c[1] + "px"; sp.style.animationDelay = (i * .4) + "s"; sp.innerHTML = "<i></i><b>" + SN[i % SN.length] + "</b>"; layer.append(sp); });
    // 自分
    const me = document.createElement("div"); me.className = "kzm-me"; me.style.left = W / 2 + "px"; me.style.top = Hh / 2 + "px";
    me.innerHTML = '<span class="ring"></span><span class="pic">' + (opts.partnerHtml || "") + '</span><b>あなた</b>';
    layer.append(me);
    stage.append(layer);
    const fx = document.createElement("div"); fx.className = "kzm-fx"; stage.append(fx);
    const ui = document.createElement("div"); ui.className = "kzm-ui";
    const bPlus = document.createElement("button"), bMinus = document.createElement("button"), bHere = document.createElement("button");
    bPlus.textContent = "＋"; bMinus.textContent = "−"; bHere.textContent = "◎"; bPlus.setAttribute("aria-label", "大きく"); bMinus.setAttribute("aria-label", "小さく"); bHere.setAttribute("aria-label", "いる場所へもどる");
    ui.append(bPlus, bMinus, bHere); stage.append(ui);
    const attr = document.createElement("div"); attr.className = "kzm-attr"; attr.innerHTML = '地図データ © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
    stage.append(attr);
    host.append(stage);
    let z = .8, ox = 0, oy = 0;
    const apply = () => {
      const sw = stage.clientWidth, sh = stage.clientHeight;
      const maxX = Math.max(0, (W * z - sw) / 2), maxY = Math.max(0, (Hh * z - sh) / 2);
      ox = clamp(ox, -maxX, maxX); oy = clamp(oy, -maxY, maxY);
      layer.style.transform = "translate(" + (sw / 2 - W / 2 + ox) + "px," + (sh / 2 - Hh / 2 + oy) + "px) scale(" + z + ")";
    };
    layer.style.transformOrigin = "50% 50%";
    let drag = null;
    stage.addEventListener("pointerdown", e => { if(e.target.closest(".kzm-ui")) return; drag = { x: e.clientX, y: e.clientY, ox, oy }; stage.setPointerCapture(e.pointerId); stage.classList.add("drag"); });
    stage.addEventListener("pointermove", e => { if(!drag) return; ox = drag.ox + (e.clientX - drag.x); oy = drag.oy + (e.clientY - drag.y); apply(); });
    const end = () => { drag = null; stage.classList.remove("drag"); };
    stage.addEventListener("pointerup", end); stage.addEventListener("pointercancel", end);
    const zoom = k => { const nz = clamp(z * k, .55, 2.2); ox *= nz / z; oy *= nz / z; z = nz; apply(); };
    bPlus.addEventListener("click", () => zoom(1.25));
    bMinus.addEventListener("click", () => zoom(1 / 1.25));
    stage.addEventListener("wheel", e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    bHere.addEventListener("click", () => { ox = 0; oy = 0; apply(); });
    requestAnimationFrame(apply); window.addEventListener("resize", apply);
    return { counts: { roads: L.road.length, buildings: L.bld.length, green: L.green.length + L.wood.length, water: L.water.length + L.river.length, poi: pois.length } };
  }
  // ---------------- 小さな絵 ----------------
  function tree(g, x, y, k){
    const sak = k > .55;          // 桜
    g.fillStyle = "rgba(60,80,40,.22)"; g.beginPath(); g.ellipse(x + 2, y + 3, 6.5, 3, 0, 0, 7); g.fill();
    g.fillStyle = "#8a6240"; g.fillRect(x - 1, y - 2.5, 2, 4.5);
    const r = sak ? 6.2 : 5.6;
    const gr = g.createRadialGradient(x - 2, y - 7, 1, x, y - 4, r + 2);
    if(sak){ gr.addColorStop(0, "#fff0f6"); gr.addColorStop(.55, "#ffb3cf"); gr.addColorStop(1, "#e7799f"); }
    else{ gr.addColorStop(0, "#d7f2a6"); gr.addColorStop(.6, "#87c35d"); gr.addColorStop(1, "#4f9640"); }
    g.fillStyle = gr; g.beginPath(); g.arc(x, y - 5, r, 0, 7); g.arc(x - r * .55, y - 3, r * .65, 0, 7); g.arc(x + r * .55, y - 3, r * .65, 0, 7); g.fill();
    g.fillStyle = sak ? "rgba(255,255,255,.7)" : "rgba(255,255,255,.4)"; g.beginPath(); g.arc(x - 2, y - 6.5, 1.6, 0, 7); g.fill();
  }
  function flower(g, x, y){ const c = ["#ffc2d8", "#ffffff", "#c9b6ff", "#ffe48a"][Math.floor(rnd() * 4)]; g.fillStyle = c; for(let i = 0; i < 3; i++){ g.beginPath(); g.arc(x + (rnd() - .5) * 5, y + (rnd() - .5) * 5, 1.1, 0, 7); g.fill(); } }
  function bounds(p){ let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for(const q of p){ if(q[0] < a) a = q[0]; if(q[1] < b) b = q[1]; if(q[0] > c) c = q[0]; if(q[1] > d) d = q[1]; } return [a, b, c, d]; }
  function centroid(p){ let x = 0, y = 0; for(const q of p){ x += q[0]; y += q[1]; } return [x / p.length, y / p.length]; }
  function area2(p){ let s = 0; for(let i = 0; i < p.length; i++){ const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  function shade(hex, amt){ const n = parseInt(hex.slice(1), 16); const f = v => clamp(v + amt, 0, 255); return "rgb(" + f(n >> 16) + "," + f((n >> 8) & 255) + "," + f(n & 255) + ")"; }
  function area(p){ let s = 0; for(let i = 0; i < p.length; i++){ const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); }
  function inside(pt, p){ let c = false; for(let i = 0, j = p.length - 1; i < p.length; j = i++){ const a = p[i], b = p[j]; if((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function segDist(x, y, a, b){ const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; let t = l ? ((x - a[0]) * dx + (y - a[1]) * dy) / l : 0; t = clamp(t, 0, 1); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); }

  window.KZMAP = { fetchData, render };
})();
