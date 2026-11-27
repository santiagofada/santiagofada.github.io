/* Demand Planner · aplicación */
(function () {
  "use strict";
  const E = window.DPEngine, META = window.DP_META, HIST = window.DP_HISTORY, FUT = window.DP_FUTURE, MODEL = window.DP_MODEL,
        BT = window.DP_BACKTEST, PAT = window.DP_PATTERNS;
  const $ = id => document.getElementById(id);
  const SVGNS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent, text) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; };
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const ico = id => `<svg class="ic"><use href="#${id}"/></svg>`;
  const CAT_ORDER = ["pasteleria", "tortas", "salados", "helado", "cafe", "frio"];
  const CAT_ICON = { cafe: "i-cafe", frio: "i-frio", pasteleria: "i-pasteleria", tortas: "i-tortas", salados: "i-salados", helado: "i-helado" };
  const NSAMP = 300;
  // Small café scenario: two neighbourhood branches, smaller daily demand and batches.
  // Source model/features remain unchanged; output exposure is a scenario assumption.
  const BRANCHES = META.stores.filter(s=>["centro","costanera"].includes(s.id)).map(s=>({...s,es:s.id==="centro"?"Centro":"Güemes",en:s.id==="centro"?"Centro":"Güemes"}));
  const BRANCH_IDS = new Set(BRANCHES.map(s=>s.id));
  const MENU = {"espresso":[3900,1,0.24],"cafe_leche":[4600,1,0.25],"cappuccino":[5200,1,0.25],"te":[3500,1,0.12],"submarino":[5300,1,0.08],"limonada":[4900,1,0.12],"jugo":[5400,1,0.15],"gaseosa":[3200,1,0.07],"coldbrew":[5200,1,0.1],"medialuna":[1800,4,0.13],"chipa":[1900,4,0.1],"scon":[2400,2,0.06],"budin":[3100,1,0.08],"alfajor":[2600,1,0.07],"cookie":[2900,2,0.09],"rogel":[6200,1,0.06],"cheesecake":[6500,1,0.09],"chocotorta":[5900,1,0.06],"tostado":[8000,1,0.16],"miga":[3000,2,0.085],"tarta":[6800,1,0.08]};
  const active = id => Object.prototype.hasOwnProperty.call(MENU,id);
  const SERIES = META.series.map((s,si)=>({...s,si})).filter(s=>BRANCH_IDS.has(s.store)&&active(s.product));
  const scaled = (n,id)=>n==null?n:n*MENU[id][2];
  const count = (n,id)=>n==null?n:Math.round(scaled(n,id));
  const prepared = p=>catById[p.cat].produced&&p.id!=="tostado";
  const promoList = HIST.promos.filter(p=>active(p.product));
  
  /* ------------------------------------------------------------ estado */
  const S = { view: "plan", lang: "es", h: 7, sl: "cost", dest: "all", day: null, scope: "day", sel: null, slManual: null,
              overrides: { weather: {}, promosOff: {} }, week: BT.origins.length - 1, dest2: "all", wxOpen: null };
  (function fromUrl() {
    const q = new URLSearchParams(location.search);
    const pref = k => { try { return localStorage.getItem("sf-portfolio-"+k); } catch (_) { return null; } };
    S.lang = (q.get("lang") || pref("lang")) === "en" ? "en" : "es";
    if (["data", "plan", "track"].includes(q.get("view"))) S.view = q.get("view");
    if ([7, 14, 28].includes(+q.get("h"))) S.h = +q.get("h");
    const sl = q.get("sl"); if (sl === "cost") S.sl = "cost"; else if (/^\d+$/.test(sl || "") && +sl >= 50 && +sl <= 99) S.sl = +sl / 100;
    if (q.get("scope") === "all") S.scope = "all";
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.get("day") || "")) S.dayIso = q.get("day");
    const di = iso => META.calendar.dates.indexOf(iso);
    (q.get("wx") || "").split(";").forEach(tok => {
      const m = tok.match(/^(\d{4}-\d{2}-\d{2}):(-?\d+(?:\.\d+)?)?:(\d*\.?\d+)?$/); if (!m) return;
      const ti = di(m[1]); if (ti < 0) return;
      const o = {}; if (m[2] !== undefined) o.tmax = +m[2]; if (m[3] !== undefined) o.rain_p = Math.min(0.98, Math.max(0.02, +m[3]));
      if (Object.keys(o).length) S.overrides.weather[ti] = o;
    });
    (q.get("promooff") || "").split(",").forEach(id => { if (/^\d+$/.test(id) && HIST.promos.some(p => p.id === +id)) S.overrides.promosOff[+id] = true; });
    const validDest=d=>d==="all"||BRANCH_IDS.has(d);
    const d=q.get("dest"), d2=q.get("dest2");
    if(validDest(d)){S.dest=d;S.dest2=d;} if(validDest(d2))S.dest2=d2;
    const selected=q.get("selected"); if(selected)S.selId=selected;
    const manual=q.get("manual"); if(manual!==null&&/^\d+(?:\.\d+)?$/.test(manual)&&+manual>=50&&+manual<=99)S.slManual=+manual/100;
    const w = q.get("week"); if (w !== null && BT.origins[+w]) S.week = +w;
    document.documentElement.dataset.theme = (q.get("theme") || pref("theme")) === "dark" ? "dark" : "light";
    S.about = q.get("about") === "1";
    S.tour = q.get("tour") === "1";
  })();
  function syncUrl() {
    const q = new URLSearchParams();
    if (S.tour) q.set("tour", "1");
    q.set("view", S.view); q.set("h", S.h); q.set("dest", S.dest); q.set("dest2",S.dest2); q.set("sl", S.sl === "cost" ? "cost" : Math.round(S.sl * 100));
    q.set("week", S.week); if(S.sel)q.set("selected",String(S.sel.prod.id));else if(S.selId)q.set("selected",S.selId); if(S.slManual!==null)q.set("manual",Math.round(S.slManual*100));
    if (S.scope === "all") q.set("scope", "all");
    if (ctx && S.day !== null && S.day !== ctx.refI) q.set("day", ctx.cal.dates[S.day]);
    const wx = Object.keys(S.overrides.weather).map(ti => { const o = S.overrides.weather[ti]; return META.calendar.dates[+ti] + ":" + (o.tmax !== undefined ? o.tmax : "") + ":" + (o.rain_p !== undefined ? o.rain_p : ""); });
    if (wx.length) q.set("wx", wx.join(";"));
    const po = Object.keys(S.overrides.promosOff); if (po.length) q.set("promooff", po.join(","));
    if (document.documentElement.dataset.theme) q.set("theme", document.documentElement.dataset.theme);
    q.set("lang", S.lang);
    try { history.replaceState(null, "", "?" + q.toString()); } catch (err) { /* iframe o entorno sin historial */ }
  }

  /* ------------------------------------------------------------ textos y formato */
  let T = window.DP_T[S.lang], F = Base.fmt(S.lang);
  const fmtInt = v => F.int(v);
  const fmt1 = v => F.dec(v, 1);
  const fmtPct = (v, d) => F.pct(v, d);
  const fmtMoney = v => F.money(v);
  const fmtDay = ti => F.date.wd(ctx.cal.dates[ti]);
  const fmtDayMon = ti => F.date.short(ctx.cal.dates[ti]);
  const fmtDM = iso => F.date.day(iso);
  const fmtDMY = iso => F.date.medium(iso);
  const name = o => o[S.lang];
  const storeById = {}; BRANCHES.forEach(s => storeById[s.id] = s);
  const prodById = {}; META.products.filter(p=>active(p.id)).forEach(p => prodById[p.id] = {...p,price:MENU[p.id][0],lot:MENU[p.id][1]});
  prodById.miga.es="Sándwich de miga · unidad"; prodById.miga.en="Crustless sandwich · unit";
  prodById.budin.es="Budín de limón · porción"; prodById.budin.en="Lemon loaf · slice";
  const catById = {}; META.categories.forEach(c => catById[c.id] = c);
  const destName = d => d === "all" ? T.dest_all : name(storeById[d]);
  const destLong = d => destName(d) + (d === "all" && T.dest_all_s ? " · " + T.dest_all_s : "");
  const slLabel = () => S.sl === "cost" ? T.sl_cost.toLowerCase() : fmtPct(S.sl);

  function applyTexts() {
    T = window.DP_T[S.lang]; F = Base.fmt(S.lang);
    document.documentElement.lang = S.lang;
    document.querySelectorAll("[data-t]").forEach(e => { const v = T[e.dataset.t]; if (typeof v === "string") e.textContent = v; });
    document.querySelectorAll(".tabs button").forEach(b => b.textContent = T["nav_" + b.dataset.view]);
    $("planPageTitle").textContent = S.lang === "en" ? "Preparation plan" : "Plan de elaboración";
    $("productionLabel").textContent = S.lang === "en" ? "Recommended availability" : "Disponibilidad recomendada";
    $("scenarioEditorTitle").textContent = S.lang === "en" ? "Edit demand scenario · promotions and weather" : "Modificar escenario de demanda · promociones y clima";
    $("slQ").setAttribute("data-tip", T.sl_q);
    $("foot").textContent = T.foot;
    $("tourBtn").textContent = S.lang==="en"?"Guided tour":"Recorrido guiado";
    $("context").innerHTML = `<span>${T.context}</span><button class="lnk" type="button" id="ctxAbout">${T.ctx_link}</button>`;
    $("ctxAbout").onclick = () => $("about").showModal();
    $("solveList").innerHTML = T.solve_items.map(x => `<li>${x}</li>`).join("");
  }

  /* ------------------------------------------------------------ contexto, pronóstico y muestras */
  let ctx, fc, byTi, samples, tabs, confirmedMap = {}, baseMu = {}, typical = {}, prevLead = null;
  FUT.wholesale_confirmed.forEach(c => { confirmedMap[c.product + "|" + c.date] = c.qty; });

  function recompute() {
    ctx = E.buildContext(META, HIST, FUT, S.overrides);
    const adjust = (c,rows)=>rows.filter(e=>BRANCH_IDS.has(c.series[e.si].store_id)&&active(c.series[e.si].product_id)).map(e=>{const id=c.series[e.si].product_id;return {...e,mu:scaled(e.mu,id),fixed:count(e.fixed,id)};});
    fc = adjust(ctx,E.forecastAll(ctx,MODEL,META.horizon,confirmedMap));
    tabs = new Array(fc.length);
    byTi = {};
    fc.forEach((e, i) => { e.idx = i; e.sr = ctx.series[e.si]; e.prod = prodById[e.sr.product_id]; e.store = storeById[e.sr.store_id];
      e.price = e.sr.is_wholesale ? e.prod.wholesale_price : e.prod.price; e.d = e.fixed !== null ? e.fixed : e.mu; (byTi[e.ti] = byTi[e.ti] || []).push(e); });
    fc.forEach((e, i) => { tabs[i] = e.fixed === null ? E.nbTable(e.mu, e.phi) : null; });
    const items = fc.map((e, i) => ({ tab: tabs[i], ti: e.ti, storeKey: e.sr.store_id, seriesKey: e.si, fixed: e.fixed }));
    samples = E.sampleItems(items, MODEL.corr, NSAMP, 20261116);
    planCache = {};
    if (!Object.keys(baseMu).length) {
      const edited=Object.keys(S.overrides.weather).length||Object.keys(S.overrides.promosOff).length;
      const clean=edited?E.buildContext(META,HIST,FUT,{weather:{},promosOff:{}}):ctx;
      const base=edited?adjust(clean,E.forecastAll(clean,MODEL,META.horizon,confirmedMap)):fc;
      base.forEach(e=>baseMu[e.si+"|"+e.ti]=e.fixed===null?e.mu:e.fixed);
    }
  }
  // demanda típica del mismo día de semana (últimas 4 semanas, demanda estimada), por sucursal y día de semana
  function computeTypical() {
    const n = HIST.recent.dates.length;
    BRANCHES.forEach(st => {
      const tot = new Float64Array(n), any = new Uint8Array(n);
      SERIES.forEach(s=>{if(s.store!==st.id)return; HIST.recent.series[s.si].demand_est.forEach((v,k)=>{if(v!==null){tot[k]+=scaled(v,s.product);any[k]=1;}});});
      typical[st.id] = [];
      for (let w = 0; w < 7; w++) { let s = 0, c = 0; for (let k = n - 1; k >= 0 && c < 4; k--) { if (META.calendar.dow[k] !== w || !any[k]) continue; s += tot[k]; c++; } typical[st.id].push(c ? s / c : 0); }
    });
  }
  const inDest = (e, dest) => dest === "all" || e.sr.store_id === dest;
  let planCache = {};
  function slFor(e) {
    if (S.sl === "cost") return Math.min(0.98, Math.max(0.02, E.criticalRatio(e.price, e.prod.cost)));
    return S.sl;
  }
  function plan(e, slOverride) {
    const sl = slOverride !== undefined ? slOverride : slFor(e);
    const key = e.idx + "|" + sl + "|" + (S.sl === "cost" && slOverride === undefined ? "cost" : "coverage");
    if (planCache[key]) return planCache[key];
    let r;
    if (e.fixed !== null) r = { Q: e.fixed, es: 0, eo: 0, lo: e.fixed, hi: e.fixed, sl: 1, cov: 1, conf: true };
    else {
      const tab = tabs[e.idx], produced = prepared(e.prod);
      const costs = S.sl === "cost" && slOverride === undefined ? { cu: e.price * (1 - e.prod.cost), co: e.price * e.prod.cost } : null;
      const Q = E.planQuantity(tab, sl, produced ? e.prod.lot : 1, costs);
      r = { Q: Q, es: E.expectedShortage(tab, Q), eo: E.expectedOverage(tab, Q), lo: E.ppfFromTable(tab, 0.1), hi: E.ppfFromTable(tab, 0.9), sl: sl, cov: E.coverageAt(tab, Q), conf: false };
    }
    planCache[key] = r; return r;
  }
  function aggQ(idxs) { return E.aggregateQuantiles(samples, idxs, [0.1, 0.9]); }
  function aggRevenue(entries) {
    const tot = new Float64Array(NSAMP);
    for (let s = 0; s < NSAMP; s++) { const row = samples[s]; let t = 0; for (const e of entries) t += row[e.idx] * e.price; tot[s] = t; }
    const sorted = Array.from(tot).sort((a, b) => a - b);
    return { q10: E.quantile(sorted, 0.1), q90: E.quantile(sorted, 0.9) };
  }

  /* ------------------------------------------------------------ vista planificación */
  function horizonEntries() { return fc.filter(e => e.h <= S.h && inDest(e, S.dest)); }
  function renderControls() {
    const segH = $("segH"); segH.innerHTML = "";
    [[7, T.h_week], [14, T.h_2weeks], [28, T.h_4weeks]].forEach(([v, s]) => {
      const b = h("button", S.h === v ? "on" : "", `${T.h_days(v)}<small>${s}</small>`); b.onclick = () => { S.h = v; if (S.day >= ctx.refI + v) S.day = ctx.refI; renderPlan(); }; segH.appendChild(b);
    });
    const segSL = $("segSL"); segSL.innerHTML = "";
    [[0.75, T.sl_75, ""], [0.85, T.sl_85, ""], [0.95, T.sl_95, ""], ["cost", T.sl_cost, T.sl_cost_s]].forEach(([v, l, s]) => {
      const b = h("button", S.sl === v ? "on" : "", `${l}${s ? `<small>${s}</small>` : ""}`); b.onclick = () => { S.sl = v; S.slManual = null; renderPlan(); }; segSL.appendChild(b);
    });
    $("slHint").textContent = S.sl === "cost" ? T.sl_hint_cost : T.sl_hint_fixed(Math.round(S.sl * 100));
    renderDestChips($("chipsDest"), S.dest, d => { S.dest = d; S.sel = null; S.selId=null; S.slManual=null; renderPlan(); });
  }
  function renderDestChips(container, cur, onpick) {
    container.innerHTML = "";
    const mk = (id, label) => { const b = h("button", "chip" + (cur === id ? " on" : ""), label); b.onclick = () => onpick(id); container.appendChild(b); };
    mk("all", T.dest_all);
    BRANCHES.forEach(s => mk(s.id, name(s)));
  }
  function dayFlags(ti, dest) {
    const c = ctx.cal, f = [];
    if (c.is_holiday[ti]) f.push({ cls: "hol", icon: "i-flag", t: T.d_hol });
    else if (c.is_long_weekend[ti]) f.push({ cls: "hol", icon: "i-flag", t: T.d_lw });
    if (c.special[ti]) f.push({ cls: "hol", icon: "i-gift", t: name(META.special_labels[c.special[ti]]) });
    if (c.is_winter_break[ti] && !c.is_holiday[ti]) f.push({ cls: "", icon: "", t: T.d_wb });
    const prom = META.products.some(p => active(p.id)&&ctx.promoM[p.code][ti]);
    if (prom) f.push({ cls: "promo", icon: "i-tag", t: T.d_promo });
    const lead = ti - ctx.origI;
    if (lead > 7) { // más allá del pronóstico: clima típico, solo extremos
      if (ctx.weather.tmax_fc[ti] >= 30) f.push({ cls: "wx", icon: "i-sun", t: T.d_hot });
      if (ctx.weather.tmax_fc[ti] <= 14) f.push({ cls: "wx", icon: "", t: T.d_cold });
    }
    if ((dest === "all" || dest === "mayorista") && (byTi[ti] || []).some(e => e.fixed !== null)) f.push({ cls: "conf", icon: "i-lock", t: T.d_conf });
    return f;
  }
  function dayStats(ti, dest) {
    const es = (byTi[ti] || []).filter(e => inDest(e, dest));
    if (!es.length) return null;
    const mu = es.reduce((a, e) => a + e.d, 0);
    const q = aggQ(es.map(e => e.idx));
    let typ = 0; const w = ctx.cal.dow[ti];
    BRANCHES.forEach(s => { if ((dest === "all" || dest === s.id) && ctx.open[s.id][ti]) typ += typical[s.id][w]; });
    return { mu: mu, lo: q.q[0], hi: q.q[1], typ: typ, entries: es };
  }
  function renderDays() {
    const cont = $("days"); cont.innerHTML = "";
    $("calSub").textContent = T.cal_sub(S.h, destLong(S.dest));
    $("calLegend").innerHTML = `<span><i style="background:var(--fc)"></i>${T.cal_legend_bar}</span><span>% ${T.cal_legend_pct}</span>`;
    let maxHi = 1;
    const stats = [];
    for (let k = 1; k <= S.h; k++) { const ti = ctx.origI + k; const st = dayStats(ti, S.dest); stats.push(st); if (st) maxHi = Math.max(maxHi, st.hi); }
    if (S.day === null && S.dayIso) { const i = META.calendar.dates.indexOf(S.dayIso); if (i >= ctx.refI && i < ctx.refI + S.h) S.day = i; S.dayIso = null; }
    if (S.day === null || !stats[S.day - ctx.refI]) { S.day = ctx.refI; for (let k = 0; k < stats.length; k++) if (stats[k]) { S.day = ctx.refI + k; break; } }
    stats.forEach((st, k) => {
      const ti = ctx.refI + k, lead = ti - ctx.origI;
      const d = h("div", "day" + (st ? "" : " closed") + (ti === S.day ? " on" : ""));
      d.dataset.ti = ti; d.setAttribute("role", "button"); d.setAttribute("aria-pressed",String(ti===S.day)); d.tabIndex = st ? 0 : -1; if (!st) d.setAttribute("aria-disabled", "true");
      const dateLbl = fmtDay(ti).split(" ");
      d.innerHTML = `<div class="d"><span>${dateLbl[0]}</span><b>${dateLbl.slice(1).join(" ")}</b></div>`;
      if (!st) { d.innerHTML += `<div class="u" style="font-size:13px;color:var(--ink-3)">${T.d_closed}</div>`; cont.appendChild(d); return; }
      const pct = st.typ > 0 ? (st.mu / st.typ - 1) : 0;
      const cls = Math.abs(pct) < 0.04 ? "flat" : pct > 0 ? "up" : "down";
      const ov = S.overrides.weather[ti] || {}, edited = ov.tmax !== undefined || ov.rain_p !== undefined, rainP = ctx.weather.rain_p[ti];
      d.innerHTML += `<div class="u">${fmtInt(st.mu)}<small>${T.units}</small></div>
        <div class="bar2"><i class="band" style="left:${100 * st.lo / maxHi}%;width:${100 * (st.hi - st.lo) / maxHi}%"></i><i style="width:${100 * st.mu / maxHi}%;opacity:.9"></i></div>
        <div class="dv ${cls}">${st.typ > 0 ? (pct > 0 ? "+" : "") + fmtPct(pct) : ""}</div>
        <div class="ev">${dayFlags(ti, S.dest).map(f => `<span class="${f.cls}">${f.icon ? ico(f.icon) : ""}${f.t}</span>`).join("")}</div>` +
        (lead <= 7 ? `<button class="wxbtn${edited ? " edited" : ""}${S.wxOpen === ti ? " open" : ""}" type="button" data-ti="${ti}" aria-haspopup="dialog">${rainP >= 0.35 ? ico("i-rain") : ""}${T.wx_btn(Math.round(ctx.weather.tmax_fc[ti]), fmtPct(rainP))}</button>` : "");
      const pick = () => { S.day = ti; S.sel = null; S.selId=null; S.slManual=null; renderOrder(); renderDist(); document.querySelectorAll("#days .day").forEach(x => {x.classList.remove("on");x.setAttribute("aria-pressed","false");}); d.classList.add("on");d.setAttribute("aria-pressed","true"); syncUrl(); };
      d.addEventListener("click", ev => { if (ev.target.closest(".wxbtn")) { toggleWx(ti); return; } pick(); });
      d.addEventListener("keydown", ev => { if (ev.target !== d) return; if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(); } });
      cont.appendChild(d);
    });
    return stats;
  }
  function renderLead(stats) {
    const entries = horizonEntries();
    const producedEntries = entries.filter(e => prepared(e.prod));
    let Q = 0, es = 0, eo = 0, muP = 0, mu = 0, rev = 0;
    entries.forEach(e => { mu += e.d; rev += e.d * e.price; });
    producedEntries.forEach(e => { const p = plan(e); Q += p.Q; es += p.es; eo += p.eo; muP += e.d; });
    const q = aggQ(entries.map(e => e.idx)), rq = aggRevenue(entries);
    const a = ctx.cal.dates[ctx.refI], b = ctx.cal.dates[ctx.refI + S.h - 1];
    $("leadEyebrow").textContent = T.lead_eye(destLong(S.dest), F.date.range(a, b), slLabel());
    const leadKey = S.dest + "|" + S.h;
    $("leadTitle").innerHTML = `<strong>${fmtInt(Q)}</strong> <span class="production-unit">${T.units}</span>` + (prevLead && prevLead.key === leadKey && prevLead.Q !== Q ? `<span class="was">${T.was(fmtInt(prevLead.Q))}</span>` : "");
    prevLead = { key: leadKey, Q: Q };
    $("productionDetail").textContent = S.lang==="en" ? "Items to have ready for sale" : "Productos a tener disponibles";
    $("leadText").textContent = S.lang==="en" ? "Preparation targets exclude drinks and toasted sandwiches. Subtract usable stock before making more." : "El plan excluye bebidas y tostados al momento. Descontá el stock aprovechable antes de elaborar.";
    const flags = [];
    let best = null, worst = null;
    stats.forEach((st, k) => { if (!st || st.typ <= 0) return; const p = st.mu / st.typ - 1; if (!best || p > best.p) best = { p, ti: ctx.refI + k }; if (!worst || p < worst.p) worst = { p, ti: ctx.refI + k }; });
    if (best && best.p > 0.05) flags.push(`<span>${T.flag_peak(fmtDayMon(best.ti), fmtInt(best.p * 100))}</span>`);
    if (worst && worst.p < -0.05) flags.push(`<span>${T.flag_low(fmtDayMon(worst.ti), fmtInt(-worst.p * 100))}</span>`);
    let nh = 0, nr = 0; const promos = new Set();
    for (let k = 1; k <= S.h; k++) { const ti = ctx.origI + k; if (ctx.cal.is_holiday[ti]) nh++; if (k <= 7 && ctx.weather.rain_p[ti] >= 0.5) nr++; META.products.forEach(p => { if(active(p.id)&&ctx.promoM[p.code][ti])promos.add(p.code); }); }
    if (nh) flags.push(`<span>${T.flag_hol(nh)}</span>`);
    if (promos.size) flags.push(`<span>${T.flag_promo(promos.size)}</span>`);
    if (nr) flags.push(`<span>${T.flag_rain(nr)}</span>`);
    const nconf = new Set(entries.filter(e => e.fixed !== null).map(e => e.ti)).size;
    if (nconf) flags.push(`<span>${T.flag_conf(nconf)}</span>`);
    $("leadFlags").innerHTML = flags.join(" "); // oculto: el calendario ya muestra estas marcas
    const tiles = $("planTiles"); tiles.innerHTML = "";
    const tile = (k, v, s, cls) => { const d = h("div", "tile" + (cls ? " " + cls : ""), `<span class="k">${k}</span><span class="v">${v}</span><span class="s">${s}</span>`); tiles.appendChild(d); };
    tile(T.t_demand, fmtInt(mu)+" <small>"+T.units+"</small>", `${fmtInt(q.q[0])}–${fmtInt(q.q[1])} · 80 %`);
    tile(S.lang==="en"?"Potential sales":"Ventas potenciales",fmtMoney(rev),`${fmtMoney(rq.q10)} – ${fmtMoney(rq.q90)} · 80 %`);
    tile(T.t_short, `${fmtInt(es)} <small>${T.units}</small>`, T.t_short_s(fmtPct(muP > 0 ? es / muP : 0, 1)));
    tile(T.t_over, `${fmtInt(eo)} <small>${T.units}</small>`, T.t_over_s(fmtPct(Q > 0 ? eo / Q : 0, 1)));
  }
  function orderRows() {
    const entries = (S.scope === "day" ? (byTi[S.day] || []) : fc.filter(e => e.h <= S.h)).filter(e => inDest(e, S.dest));
    const byProd = {};
    entries.forEach(e => {
      const p = plan(e), r = byProd[e.prod.id] || (byProd[e.prod.id] = { prod: e.prod, mu: 0, Q: 0, es: 0, eo: 0, idxs: [], entries: [], conf: true, covSum: 0, n: 0, kg: 0 });
      r.mu += e.d; r.Q += p.Q; r.es += p.es; r.eo += p.eo; r.idxs.push(e.idx); r.entries.push(e); r.conf = r.conf && p.conf; r.covSum += p.cov; r.n++; r.kg += p.Q * (e.prod.kg || 0);
    });
    const rows = Object.values(byProd).map(r => { const q = r.conf ? { q: [r.Q, r.Q] } : aggQ(r.idxs); r.lo = q.q[0]; r.hi = q.q[1]; r.cov = r.covSum / r.n; return r; });
    rows.sort((a,b)=>Number(prepared(b.prod))-Number(prepared(a.prod))||CAT_ORDER.indexOf(a.prod.cat)-CAT_ORDER.indexOf(b.prod.cat)||b.mu-a.mu);
    return rows;
  }
  function renderOrder() {
    const segScope = $("segScope"); segScope.innerHTML = "";
    [["day", T.scope_day], ["all", T.scope_all]].forEach(([v, l]) => { const b = h("button", S.scope === v ? "on" : "", l); b.onclick = () => { S.scope = v; renderOrder(); renderDist(); syncUrl(); }; segScope.appendChild(b); });
    $("orderTitle").textContent = S.scope === "day" ? T.order_title_day(fmtDayMon(S.day)) : T.order_title_all(S.h);
    $("orderSub").textContent = (S.scope === "day" ? T.order_sub_day : T.order_sub_all)(destLong(S.dest), slLabel());
    const rows = orderRows();
    const tb = $("orderTable"), detail = $("distPanel"); if (tb.contains(detail)) document.querySelector("#view-plan aside.side").appendChild(detail); tb.innerHTML = "";
    const showSl = S.sl === "cost";
    const thead = h("thead", "", `<tr><th>${T.c_product}</th><th class="r">${T.c_mu}</th><th class="r">${T.c_range}</th><th class="r">${T.c_qty}</th><th class="r">${T.c_short}</th><th class="r">${T.c_over}</th>${showSl ? `<th class="r">${T.c_sl}</th>` : ""}</tr>`);
    tb.appendChild(thead);
    const tbody = h("tbody");
    let lastGroup = null, kg = 0;
    const requested=S.selId || (S.sel && String(S.sel.prod.id));
    const selectedRow=rows.find(r=>String(r.prod.id)===requested);
    S.sel=selectedRow?pickEntry(selectedRow):rows.length?pickEntry(rows[0]):null;
    if(requested&&!selectedRow)S.slManual=null;
    S.selId=null;
    rows.forEach(r => {
      const produced = prepared(r.prod);
      const grp = r.conf && r.prod.wholesale && S.dest === "mayorista" ? T.g_wholesale_conf : produced ? T.g_produced : T.g_local;
      if (grp !== lastGroup) { tbody.appendChild(h("tr", "grp", `<td colspan="${showSl ? 7 : 6}">${grp}</td>`)); lastGroup = grp; }
      const tr = h("tr", "row" + (S.sel && S.sel.prod.id === r.prod.id ? " sel" : "")); tr.tabIndex = 0;
      tr.dataset.product=String(r.prod.id);tr.dataset.prepared=String(produced && !r.conf);
      const tags = (r.conf ? ` <span class="tag est fc">${T.conf_tag}</span>` : "") + (produced && r.prod.lot > 1 && S.dest !== "all" ? ` <span class="tag">${T.lot_tag(r.prod.lot)}</span>` : "");
      tr.innerHTML = `<td class="c1"><div class="pname"><span class="cdot c-${r.prod.cat}"></span>${name(r.prod)}${tags}</div></td>
        <td class="r c2 num" data-l="${T.c_mu}">${fmtInt(r.mu)}</td><td class="r c4 rng">${r.conf ? "—" : fmtInt(r.lo) + "–" + fmtInt(r.hi)}</td>
        <td class="r c3 num"><span class="qty">${produced || r.conf ? fmtInt(r.Q) : "—"}</span></td>
        <td class="r c5 num">${produced && !r.conf ? fmt1(r.es) : "—"}</td><td class="r c5 num">${produced && !r.conf ? fmt1(r.eo) : "—"}</td>
        ${showSl ? `<td class="r c5 num">${r.conf || !produced ? "—" : fmtPct(r.cov)}</td>` : ""}`;
      const pick = () => { S.sel = pickEntry(r); S.selId=null; S.slManual = null; renderOrder(); renderDist(); syncUrl(); };
      tr.onclick = pick; tr.onkeydown = ev => { if (ev.target !== tr) return; if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(); } };
      tbody.appendChild(tr);
      kg += r.kg;
    });
    tb.appendChild(tbody);
    $("orderNote").textContent = (kg > 0 ? T.kg_line(fmt1(kg)) + " " : "") + T.order_note;
    placeDist();
  }
  // en pantallas angostas el panel de decisión va debajo de la fila elegida; en escritorio, en la columna lateral
  function placeDist() {
    const panel = $("distPanel"), tb = $("orderTable"), narrow = window.matchMedia("(max-width:900px)").matches;
    const sel = tb.querySelector("tr.row.sel"), existing = tb.querySelector("tr.detail");
    if (narrow && sel) {
      let tr = existing;
      if (!tr || tr.previousElementSibling !== sel) { if (tr) tr.remove(); tr = h("tr", "detail"); const td = document.createElement("td"); td.colSpan = 7; tr.appendChild(td); sel.after(tr); }
      if (panel.parentNode !== tr.firstChild) tr.firstChild.appendChild(panel);
    } else {
      if (existing) existing.remove();
      const aside = document.querySelector("#view-plan aside.side");
      if (panel.parentNode !== aside) aside.appendChild(panel);
    }
  }
  function pickEntry(r) {
    let best = null; r.entries.forEach(e => { if (!best || (best.fixed !== null && e.fixed === null) || (e.fixed === null && e.mu > best.mu)) best = e; });
    return best;
  }
  function renderDist() {
    const e = S.sel; const cont = $("distChart"), side = $("distSide");
    $("distTitle").textContent = T.dist_h;
    if (!e) { cont.innerHTML = ""; side.innerHTML = ""; $("distSub").textContent = T.dist_pick; $("distLot").textContent = ""; return; }
    let dist = S.scope === "day" ? e : (byTi[S.day] || []).find(x => x.prod.id === e.prod.id && x.sr.store_id === e.sr.store_id) || e;
    if (S.scope !== "day" && dist.fixed !== null) {
      const alt = (byTi[S.day] || []).filter(x => x.prod.id === e.prod.id && x.fixed === null && inDest(x, S.dest)).sort((a, b) => b.mu - a.mu)[0];
      if (alt) dist = alt;
    }
    $("distSub").textContent = T.dist_sub(name(dist.prod), fmtDayMon(dist.ti), name(dist.store));
    if (dist.fixed !== null) { cont.innerHTML = `<p class="note">${T.conf_dist}</p>`; side.innerHTML = `<div class="big">${fmtInt(dist.fixed)}<small> ${T.units}</small></div>`; $("distLot").textContent = ""; return; }
    const sl = S.slManual !== null ? S.slManual : slFor(dist);
    const produced = prepared(dist.prod);
    const tab = tabs[dist.idx];
    if(!produced){$("distTitle").textContent=name(dist.prod); cont.innerHTML=`<p class="note">${S.lang==="en"?"Made to order; not included in the preparation plan.":"Preparación al momento; no se incluye en el plan de elaboración."}</p>`;side.innerHTML=`<div class="kv"><span>${T.exp_lbl}</span><b>${fmt1(dist.mu)}</b></div><div class="kv"><span>${T.c_range} · 80 %</span><b>${fmtInt(E.ppfFromTable(tab,.1))}–${fmtInt(E.ppfFromTable(tab,.9))}</b></div>`;$("distLot").textContent="";return;}
    const cu = dist.price * (1 - dist.prod.cost), co = dist.price * dist.prod.cost;
    const Q = E.planQuantity(tab, sl, produced ? dist.prod.lot : 1, (S.slManual === null && S.sl === "cost") ? { cu: cu, co: co } : null);
    const cov = E.coverageAt(tab, Q);
    const es = E.expectedShortage(tab, Q), eo = E.expectedOverage(tab, Q);
    const cost = es * cu + eo * co;
    
    $("distTitle").textContent = T.dist_title(fmtInt(Q), fmt1(dist.mu));
    $("distLot").textContent = (S.slManual===null && S.sl==="cost") ? (S.lang==="en"?"Quantity with lowest expected cost.": "Cantidad de menor costo esperado.") : (S.lang==="en"?"Quantity at the selected coverage.":"Cantidad según la cobertura seleccionada.");
    const x0 = Math.max(0, E.ppfFromTable(tab, 0.001) - 1), x1 = Math.max(E.ppfFromTable(tab, 0.999) + 1, Q + 1);
    const W = 600, H = 220, pl = 40, pr = 12, pt = 18, pb = 30, cw = W - pl - pr, ch = H - pt - pb;
    let pmax = 0; for (let d = x0; d <= x1; d++) pmax = Math.max(pmax, tab.pmf[d] || 0);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
    const bw = cw / (x1 - x0 + 1);
    const xOf = d => pl + (d - x0) * bw;
    for (let d = x0; d <= x1; d++) {
      const p = tab.pmf[d] || 0, bh = p / pmax * ch;
      el("rect", { x: xOf(d) + bw * 0.08, y: pt + ch - bh, width: Math.max(bw * 0.84, 0.8), height: bh, fill: d <= Q ? "var(--fc)" : "var(--neg)", opacity: d <= Q ? .45 : .55 }, svg);
    }
    const qx = xOf(Q) + bw;
    el("line", { x1: qx, x2: qx, y1: pt - 6, y2: pt + ch, stroke: "var(--ink)", "stroke-width": 2 }, svg);
    el("text", { x: qx + 6, y: pt + 4, class: "lbl" }, svg, `${T.q_lbl}: ${fmtInt(Q)}`);
    const mx = xOf(dist.mu) + bw / 2;
    el("line", { x1: mx, x2: mx, y1: pt + ch, y2: pt + ch + 6, stroke: "var(--fc)", "stroke-width": 2 }, svg);
    el("text", { x: mx, y: H - 4, "text-anchor": "middle", class: "lbl", fill: "var(--fc)" }, svg, `${T.exp_lbl} ${fmt1(dist.mu)}`);
    const ticks = 6; for (let k = 0; k <= ticks; k++) { const d = Math.round(x0 + (x1 - x0) * k / ticks); el("text", { x: xOf(d) + bw / 2, y: pt + ch + 14, "text-anchor": "middle", class: "lbl", fill: "var(--ink-3)", "font-weight": 400 }, svg, fmtInt(d)); }
    el("line", { x1: pl, x2: W - pr, y1: pt + ch, y2: pt + ch, stroke: "var(--line-strong)" }, svg);
    el("text", { x: pl, y: pt - 4, class: "lbl", fill: "var(--ink-3)" }, svg, `← ${T.z_over}`);
    el("text", { x: W - pr, y: pt - 4, "text-anchor": "end", class: "lbl", fill: "var(--neg)" }, svg, `${T.z_short} →`);
    cont.innerHTML = ""; cont.appendChild(svg);
    side.innerHTML = `<div><div class="lbl">${T.sl_label}</div><div class="big" id="slBig">${fmtPct(sl)}</div></div>
      <input type="range" id="slRange" min="50" max="99" step="1" value="${Math.round(sl * 100)}" aria-label="${T.sl_label}">
      <div class="kv"><span>${T.exp_lbl}</span><b>${fmt1(dist.mu)}</b></div>
      <div class="kv"><span>${T.q_lbl}</span><b>${fmtInt(Q)}</b></div>
      <div class="kv"><span>${T.cov_real}</span><b>${fmtPct(cov)}</b></div>
      <div class="kv sh"><span>${T.short_lbl}</span><b>${fmt1(es)}</b></div>
      <div class="kv ex"><span>${T.over_lbl}</span><b>${fmt1(eo)}</b></div>
      <div class="kv"><span>${T.cost_lbl}</span><b>${fmtMoney(cost)}</b></div>
      <button class="btn sm" id="useSl" style="margin-top:8px;align-self:flex-start">${T.use_sl}</button>`;
    $("slRange").oninput = ev => { S.slManual = (+ev.target.value) / 100; renderDist(); syncUrl(); };
    $("useSl").onclick = () => { S.sl = S.slManual !== null ? S.slManual : sl; S.slManual = null; renderPlan(); };
  }
  /* escenario: editores de clima (popover por día) y promociones */
  function renderScenario() {
    const row = $("wxRow"); row.innerHTML = "";
    for (let k = 1; k <= 7; k++) {
      const ti = ctx.origI + k, ov = S.overrides.weather[ti] || {}, edited = ov.tmax !== undefined || ov.rain_p !== undefined;
      const d = h("div", "wx" + (edited ? " edited" : "")); d.dataset.ti = ti; d.setAttribute("role", "dialog");
      const rain = ctx.weather.rain_p[ti] >= 0.5;
      d.innerHTML = `<div class="d">${fmtDayMon(ti)}</div>
        <label>${T.wx_temp}<input type="number" step="1" min="-5" max="45" value="${Math.round(ctx.weather.tmax_fc[ti])}" aria-label="°C"></label>
        <button class="rain${rain ? " on" : ""}" type="button" aria-pressed="${rain}"><span>${ico("i-rain")} ${T.wx_rain}</span><span>${rain ? T.rain : T.dry}</span></button>
        <div class="dim small">${T.wx_rain_p("")}<span class="t">${fmtPct(ctx.weather.rain_p[ti])}</span></div>`;
      d.querySelector("input").onchange = ev => { S.overrides.weather[ti] = Object.assign({}, S.overrides.weather[ti], { tmax: +ev.target.value }); recompute(); renderPlan(); };
      d.querySelector("button").onclick = () => { S.overrides.weather[ti] = Object.assign({}, S.overrides.weather[ti], { rain_p: rain ? 0.1 : 0.9 }); recompute(); renderPlan(); };
      row.appendChild(d);
    }
    const pl = $("promoList"); pl.innerHTML = "";
    promoList.filter(p => p.planned).forEach(p => {
      const on = !S.overrides.promosOff[p.id];
      const d = h("div", "promo", `<svg class="ic" style="color:var(--c-${prodById[p.product].cat})"><use href="#${CAT_ICON[prodById[p.product].cat]}"/></svg><div class="t"><b>${name(prodById[p.product])} · ${T.promo_kind[p.kind] || p.kind}</b><span>${T.promo_dates(fmtDM(p.start), fmtDM(p.end))}</span></div><button class="switch${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${name(prodById[p.product])}"><i></i></button>`);
      d.querySelector("button").onclick = () => { if (on) S.overrides.promosOff[p.id] = true; else delete S.overrides.promosOff[p.id]; recompute(); renderPlan(); };
      pl.appendChild(d);
    });
    $("promoHint").textContent = S.lang==="en"?"Enable or disable planned promotions to compare demand.":"Activá o desactivá las promociones previstas para comparar la demanda.";
    let cur = 0, base = 0;
    fc.forEach(e => { if (e.h <= S.h && inDest(e, S.dest)) { cur += e.d; base += baseMu[e.si + "|" + e.ti] !== undefined ? baseMu[e.si + "|" + e.ti] : e.d; } });
    const edited = Object.keys(S.overrides.weather).length || Object.keys(S.overrides.promosOff).length;
    $("scNote").innerHTML = edited && base>0 ? T.sc_note_delta(fmt1(Math.round((cur / base - 1) * 1000) / 10), (cur - base >= 0 ? "+" : "") + fmtInt(cur - base), S.h) : T.sc_note_base;
    $("scReset").onclick = () => { S.overrides = { weather: {}, promosOff: {} }; S.wxOpen = null; recompute(); renderPlan(); };
    if (S.wxOpen !== null) openWx(S.wxOpen);
  }
  function openWx(ti) {
    closeWx(false);
    const wx = $("wxRow").querySelector(`.wx[data-ti="${ti}"]`), cell = $("days").querySelector(`.day[data-ti="${ti}"]`);
    if (!wx || !cell) { S.wxOpen = null; return; }
    const card = $("days").closest(".calcard"), cr = card.getBoundingClientRect(), r = cell.getBoundingClientRect();
    wx.style.left = Math.max(0, Math.min(r.left - cr.left, card.clientWidth - 236)) + "px";
    wx.style.top = (r.bottom - cr.top + 4) + "px";
    wx.classList.add("open"); S.wxOpen = ti;
    const b = cell.querySelector(".wxbtn"); if (b) b.classList.add("open");
  }
  function closeWx(forget) {
    document.querySelectorAll("#wxRow .wx.open").forEach(x => x.classList.remove("open"));
    document.querySelectorAll("#days .wxbtn.open").forEach(x => x.classList.remove("open"));
    if (forget !== false) S.wxOpen = null;
  }
  function toggleWx(ti) { if (S.wxOpen === ti) closeWx(); else openWx(ti); }
  document.addEventListener("click", ev => { if (S.wxOpen === null) return; if (ev.target.closest("#wxRow .wx") || ev.target.closest(".wxbtn")) return; closeWx(); });
  document.addEventListener("keydown", ev => { if (ev.key === "Escape" && S.wxOpen !== null) closeWx(); });
  function buildCsv() {
    const sep = ",", lines = [["destination", "date", "product", "category", "expected_demand", "p10", "p90", "produce", "exp_shortage", "exp_surplus", "coverage_at_qty", "confirmed"].join(sep)];
    fc.filter(e => e.h <= S.h && inDest(e, S.dest)).sort((a, b) => a.ti - b.ti || a.sr.store_code - b.sr.store_code || CAT_ORDER.indexOf(a.prod.cat) - CAT_ORDER.indexOf(b.prod.cat)).forEach(e => {
      const p = plan(e), produced = prepared(e.prod);
      lines.push([`"${name(e.store)}"`, ctx.cal.dates[e.ti], `"${e.prod[S.lang]}"`, e.prod.cat, e.d.toFixed(2), p.lo, p.hi, produced || p.conf ? p.Q : "", produced && !p.conf ? p.es.toFixed(2) : "", produced && !p.conf ? p.eo.toFixed(2) : "", produced && !p.conf ? p.cov.toFixed(3) : "", p.conf ? 1 : 0].join(sep));
    });
    return lines.join("\n");
  }
  function exportCsv() {
    const blob = new Blob(["﻿" + buildCsv()], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `demand_planner_${S.dest}_${ctx.cal.dates[ctx.refI]}_${S.h}d.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function renderPlan() {
    renderControls();
    const stats = renderDays();
    renderLead(stats);
    renderOrder();
    renderDist();
    renderScenario();
    syncUrl();
  }

  /* ------------------------------------------------------------ vista seguimiento */
  let trackCache = {};
  function trackRows(oi) {
    if (trackCache[oi]) return trackCache[oi];
    const o = BT.origins[oi], r = o.rows, out = [];
    const originIdx = META.calendar.dates.indexOf(o.origin);
    for (let k = 0; k < r.s.length; k++) {
      const si = r.s[k], s = META.series[si];
      if(!BRANCH_IDS.has(s.store)||!active(s.product))continue;
      const row = { si: si, h: r.h[k], mu: scaled(r.mu[k],s.product), phi: r.phi[k], sn: scaled(r.sn[k],s.product), a4: scaled(r.a4[k],s.product), y: Math.max(count(r.sales[k],s.product),scaled(r.y[k],s.product)), sales: count(r.sales[k],s.product), so: r.so[k], store: s.store, prod: prodById[s.product],
                    date: isoAdd(o.origin, r.h[k]), ti: originIdx >= 0 ? originIdx + r.h[k] : null };
      row.price = s.is_wholesale ? row.prod.wholesale_price : row.prod.price;
      out.push(row);
    }
    trackCache[oi] = out; return out;
  }
  function isoAdd(iso, d) { const t = new Date(iso + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); }
  function renderTrack() {
    const sel = $("weekSel");
    if (!sel.options.length || sel.dataset.lang !== S.lang) {
      sel.innerHTML = ""; sel.dataset.lang = S.lang;
      BT.origins.forEach((o, i) => { const op = document.createElement("option"); op.value = i; op.textContent = T.week_opt(fmtDM(o.monday), fmtDMY(isoAdd(o.monday, 6))); sel.appendChild(op); });
      sel.onchange = () => { S.week = +sel.value; renderTrack(); };
    }
    sel.value = S.week;
    renderDestChips($("chipsDest2"), S.dest2, d => { S.dest2 = d; renderTrack(); });
    const rows = trackRows(S.week).filter(r => r.h <= 7 && (S.dest2 === "all" || r.store === S.dest2));
    rows.forEach(r => { if (r.q10 === undefined) { const tab = E.nbTable(r.mu, r.phi); r.q10 = E.ppfFromTable(tab, 0.1); r.q90 = E.ppfFromTable(tab, 0.9); r.tab = tab; } });
    const unc = rows.filter(r => !r.so);
    const sumAbs = (a, f) => a.reduce((s, r) => s + Math.abs(f(r)), 0), sum = (a, f) => a.reduce((s, r) => s + f(r), 0);
    const ysum = sum(unc, r => r.sales);
    const wapeM = sumAbs(unc, r => r.mu - r.sales) / ysum, wapeA = sumAbs(unc, r => r.a4 - r.sales) / ysum;
    const bias = sum(unc, r => r.mu - r.sales) / ysum;
    const cov = unc.filter(r => r.sales >= r.q10 && r.sales <= r.q90).length / unc.length;
    const so = rows.filter(r => r.so), lost = sum(so, r => r.y - r.sales), lostRev = sum(so, r => (r.y - r.sales) * r.price);
    const tiles = $("trackTiles"); tiles.innerHTML = "";
    const tile = (k, v, s) => tiles.appendChild(h("div", "tile", `<span class="k">${k}</span><span class="v">${v}</span><span class="s">${s}</span>`));
    tile(T.tk_wape, fmtPct(wapeM, 1), T.tk_wape_s(fmtPct(wapeA, 1)));
    tile(T.tk_bias, fmtPct(Math.abs(bias), 1), T.tk_bias_s(bias));
    tile(T.tk_cov, fmtPct(cov), T.tk_cov_s);
    tile(T.tk_so, fmtInt(so.length), T.tk_so_s(fmtInt(lost), fmtMoney(lostRev)));
    $("trackChartTitle").textContent = T.track_chart(destName(S.dest2));
    $("trackLegend").innerHTML = `<span><i style="background:var(--actual)"></i>${T.lg_act}</span><span><i style="background:var(--neg)"></i>${T.lg_lost}</span><span><i class="line" style="background:var(--fc)"></i>${T.lg_fc}</span><span><i style="background:var(--fc-band)"></i>${T.lg_band}</span>`;
    const days = [...new Set(rows.map(r => r.h))].sort((a, b) => a - b);
    const items = rows.map(r => ({ tab: r.tab, ti: r.h, storeKey: r.store, seriesKey: r.si, fixed: null }));
    const smp = E.sampleItems(items, MODEL.corr, NSAMP, 7);
    const pts = days.map(hh => { const idx = []; rows.forEach((r, i) => { if (r.h === hh) idx.push(i); }); const q = E.aggregateQuantiles(smp, idx, [0.1, 0.9]);
      const rs = idx.map(i => rows[i]);
      return { label: F.date.wd(rs[0].date), sold: sum(rs, r => r.sales), lost: sum(rs.filter(r => r.so), r => r.y - r.sales), mu: sum(rs, r => r.mu), lo: q.q[0], hi: q.q[1], so: rs.some(r => r.so) }; });
    drawTrackChart($("trackChart"), pts);
    const byP = {};
    rows.forEach(r => { const p = byP[r.prod.id] || (byP[r.prod.id] = { prod: r.prod, fc: 0, sold: 0, fcU: 0, soldU: 0, n: 0, inr: 0, so: 0 }); p.fc += r.mu; p.sold += r.sales; p.n++; if (!r.so) { p.fcU += r.mu; p.soldU += r.sales; if (r.sales >= r.q10 && r.sales <= r.q90) p.inr++; } else p.so++; });
    const prows = Object.values(byP).map(p => { p.dev = p.soldU > 0 ? (p.soldU - p.fcU) / p.fcU : 0; return p; }).sort((a, b) => Math.abs(b.dev) * b.fcU - Math.abs(a.dev) * a.fcU).slice(0, 8);
    const dt = $("devTable"); dt.innerHTML = `<thead><tr><th>${T.c_product}</th><th class="r">${T.c_fc}</th><th class="r">${T.c_sold}</th><th class="r">${T.c_dev}</th><th class="r">${T.c_in}</th><th class="r">${T.c_so}</th></tr></thead>`;
    const tb = h("tbody");
    prows.forEach(p => { const dcls = Math.abs(p.dev) < 0.1 ? "" : Math.abs(p.dev) < 0.25 ? "warn" : "neg"; tb.appendChild(h("tr", "", `<td><div class="pname"><span class="cdot c-${p.prod.cat}"></span>${name(p.prod)}</div></td><td class="r num">${fmtInt(p.fcU)}</td><td class="r num">${fmtInt(p.soldU)}</td><td class="r num ${dcls}">${p.dev > 0 ? "+" : ""}${fmtPct(p.dev)}</td><td class="r num">${p.n - p.so ? fmtInt(p.inr) + "/" + fmtInt(p.n - p.so) : "—"}</td><td class="r">${p.so ? `<span class="neg">${T.so_days(p.so)}</span>` : "—"}</td>`)); });
    dt.appendChild(tb);
    const sm=MODEL.summary;
    $("scoreSub").textContent=T.score_sub(BT.origins.length,fmtDM(sm.test[0]),fmtDMY(sm.test[1]));
    const review=BT.origins.flatMap((_,idx)=>trackRows(idx)).filter(r=>!r.so&&(S.dest2==="all"||r.store===S.dest2));
    const score=rr=>{const y=sum(rr,r=>r.sales);return y?[sumAbs(rr,r=>r.mu-r.sales)/y,sumAbs(rr,r=>r.a4-r.sales)/y,sumAbs(rr,r=>r.sn-r.sales)/y]:[null,null,null];};
    const st=$("scoreTable");st.innerHTML=`<thead><tr><th>${T.c_hz}</th><th class="r">${T.c_model}</th><th class="r">${T.c_manual}</th><th class="r">${T.c_naive}</th></tr></thead>`;
    const tbody=h("tbody");
    const srow=(label,rr)=>tbody.appendChild(h("tr","",`<td>${label}</td>${score(rr).map(v=>`<td class="r num">${v===null?"—":fmtPct(v,1)}</td>`).join("")}`));
    srow(T.row_all,review);
    [[1,3],[4,7],[8,14],[15,28]].forEach(([lo,hi],idx)=>srow(T.hz_lbl[idx],review.filter(r=>r.h>=lo&&r.h<=hi)));
    st.appendChild(tbody);
    $("covTable").innerHTML=`<thead><tr><th>${S.lang==="en"?"Selected week":"Semana seleccionada"}</th><th class="r">${T.c_cov}</th></tr></thead><tbody><tr><td>${S.lang==="en"?"Product · branch · day":"Producto · sucursal · día"}</td><td class="r num">${Number.isFinite(cov)?fmtPct(cov):"—"}</td></tr></tbody>`;
    $("trackNote").textContent = T.track_note;
    syncUrl();
  }
  function drawTrackChart(cont, pts) {
    const W = 640, H = 240, pl = 44, pr = 12, pt = 14, pb = 28, cw = W - pl - pr, ch = H - pt - pb;
    const maxV = Math.max(1, ...pts.map(p => Math.max(p.hi, p.sold + p.lost, p.mu))) * 1.08;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
    const g = el("g", { class: "grid" }, svg);
    for (let k = 0; k <= 4; k++) { const y = pt + ch - ch * k / 4; el("line", { x1: pl, x2: W - pr, y1: y, y2: y }, g); el("text", { x: pl - 6, y: y + 4, "text-anchor": "end", class: "lbl", fill: "var(--ink-3)", "font-weight": 400 }, svg, fmtInt(maxV * k / 4)); }
    const n = pts.length, slot = cw / n, bw = slot * 0.5;
    const yOf = v => pt + ch - v / maxV * ch;
    let path = "";
    pts.forEach((p, i) => { path += (i ? "L" : "M") + (pl + slot * (i + 0.5)) + " " + yOf(p.hi) + " "; });
    for (let i = n - 1; i >= 0; i--) path += "L" + (pl + slot * (i + 0.5)) + " " + yOf(pts[i].lo) + " ";
    el("path", { d: path + "Z", class: "band" }, svg);
    pts.forEach((p, i) => {
      const x = pl + slot * (i + 0.5);
      el("rect", { x: x - bw / 2, y: yOf(p.sold), width: bw, height: Math.max(0, pt + ch - yOf(p.sold)), fill: "var(--actual)", opacity: .9 }, svg);
      if (p.lost > 0) el("rect", { x: x - bw / 2, y: yOf(p.sold + p.lost), width: bw, height: Math.max(0, yOf(p.sold) - yOf(p.sold + p.lost)), class: "lost" }, svg);
      el("text", { x: x, y: H - 8, "text-anchor": "middle", class: "lbl", fill: "var(--ink-2)", "font-weight": 400 }, svg, p.label);
    });
    let lp = ""; pts.forEach((p, i) => { lp += (i ? "L" : "M") + (pl + slot * (i + 0.5)) + " " + yOf(p.mu) + " "; });
    el("path", { d: lp, class: "fc" }, svg);
    pts.forEach((p, i) => el("circle", { cx: pl + slot * (i + 0.5), cy: yOf(p.mu), r: 4, fill: "var(--fc)", stroke: "var(--surface)", "stroke-width": 2 }, svg));
    cont.innerHTML = ""; cont.appendChild(svg);
  }

  /* ------------------------------------------------------------ vista datos */
  function renderData() {
    const dates=HIST.recent.dates, en=S.lang==="en", src=$("sources");
    const daily=Object.fromEntries(BRANCHES.map(st=>[st.id,dates.map(()=>null)]));
    let rows=0;
    SERIES.forEach(s=>HIST.recent.series[s.si].sales.forEach((v,k)=>{
      if(v===null)return; rows++;daily[s.store][k]=(daily[s.store][k]??0)+count(v,s.product);
    }));
    $("dataPeriod").textContent=T.data_period(fmtDMY(dates[0]),fmtDMY(dates.at(-1)));
    src.innerHTML="";
    const card=(k,v,sub)=>src.appendChild(h("div","src",`<div class="k">${k}</div><div class="v">${v}</div><div class="s">${sub}</div>`));
    card(T.s_sales,T.s_sales_v(fmtInt(rows),SERIES.length),T.s_sales_s(fmtInt(dates.length),BRANCHES.length));
    card(T.s_cat,T.s_cat_v(Object.keys(MENU).length,new Set(Object.values(prodById).map(p=>p.cat)).size),en?"Current menu and indicative prices":"Carta y precios de referencia");
    card(T.s_promo,T.s_promo_v(promoList.filter(p=>p.start<=dates.at(-1)&&p.end>=dates[0]).length,promoList.filter(p=>p.planned).length),T.s_promo_s);
    const weeks=[];let cur;
    dates.forEach((d,k)=>{
      const wk=Math.floor((new Date(d+"T00:00:00Z").getTime()/86400000+3)/7);
      if(!cur||cur.wk!==wk){cur={wk,start:d,units:0,byStore:{}};weeks.push(cur);}
      BRANCHES.forEach(st=>{const u=daily[st.id][k];if(u!==null){cur.units+=u;cur.byStore[st.id]=(cur.byStore[st.id]||0)+u;}});
    });
    $("histLegend").innerHTML=BRANCHES.map((st,k)=>`<span><i style="background:${STORE_COLORS[k]}"></i>${name(st)}</span>`).join("")+`<span><i class="dash" style="color:var(--ink-3)"></i>${T.lg_price}</span>`;
    drawHistChart($("histChart"),weeks);
    const ins=$("insights");ins.replaceChildren();
    const box=(title,sub,body)=>{const d=h("section","panel insight",`<h3>${title}</h3><p class="s">${sub}</p>`);d.appendChild(body);ins.appendChild(d);};
    const wd=h("div","");wd.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px 18px";
    const mean=vs=>vs.length?vs.reduce((a,b)=>a+b,0)/vs.length:0;
    BRANCHES.forEach(st=>{
      const values=daily[st.id],avg=mean(values.filter(v=>v!==null)),byDay=Array.from({length:7},(_,d)=>values.filter((v,k)=>v!==null&&META.calendar.dow[k]===d));
      const profile=byDay.map(v=>v.length?mean(v)/Math.max(1,avg):null),mx=Math.max(1,...profile.filter(v=>v!==null));
      const b=h("div","",`<div class="small" style="font-weight:500;margin-bottom:4px">${name(st)} <span class="tiny">${fmtInt(avg)} ${T.units}/${en?"day":"día"}</span></div>`);
      const bars=h("div","minibars");profile.forEach((v,k)=>{const x=h("div",v===null?"off":"");x.style.height=(v===null?6:Math.max(6,100*v/mx))+"%";x.title=v===null?T.d_closed:fmtPct(v-1);x.innerHTML=`<span>${T.dows[k].slice(0,1)}</span>`;bars.appendChild(x);});b.appendChild(bars);b.style.paddingBottom="16px";wd.appendChild(b);
    });
    box(T.i_wd_h,T.i_wd_s,wd);
    const categories=Object.values(prodById).reduce((acc,p)=>(acc[p.cat]=0,acc),{});
    SERIES.forEach(s=>{const cat=prodById[s.product].cat;HIST.recent.series[s.si].sales.forEach(v=>{if(v!==null)categories[cat]+=count(v,s.product);});});
    const total=Object.values(categories).reduce((a,b)=>a+b,0);
    box(en?"Sales mix":"Composición de ventas",en?"Share of items sold over the displayed period.":"Participación en unidades vendidas durante el período.",ratioBars(Object.entries(categories).sort((a,b)=>b[1]-a[1]).map(([c,v])=>({label:name(catById[c]),v:total?v/total:0})),null,true));
  }
  const STORE_COLORS = ["var(--c-cafe)", "var(--c-tortas)", "var(--c-helado)", "var(--c-frio)", "var(--c-salados)"];
  function drawHistChart(cont, weeks) {
    const W = 900, H = 260, pl = 48, pr = 10, pt = 12, pb = 26, cw = W - pl - pr, ch = H - pt - pb;
    const maxV = Math.max(...weeks.map(w => w.units)) * 1.05;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
    const g = el("g", { class: "grid" }, svg);
    for (let k = 0; k <= 4; k++) { const y = pt + ch - ch * k / 4; el("line", { x1: pl, x2: W - pr, y1: y, y2: y }, g); el("text", { x: pl - 6, y: y + 4, "text-anchor": "end", class: "lbl", fill: "var(--ink-3)", "font-weight": 400 }, svg, fmtInt(maxV*k/4)); }
    const n = weeks.length, xOf = i => pl + cw * i / (n - 1), yOf = v => pt + ch - v / maxV * ch;
    const order = BRANCHES.map(s => s.id);
    const cum = weeks.map(() => 0);
    order.forEach((sid, si) => {
      let top = "", bottom = "";
      weeks.forEach((w, i) => { const v = (w.byStore[sid] || 0); const y0 = cum[i], y1 = cum[i] + v; cum[i] = y1; top += (i ? "L" : "M") + xOf(i) + " " + yOf(y1) + " "; bottom = "L" + xOf(i) + " " + yOf(y0) + " " + bottom; });
      el("path", { d: top + bottom + "Z", fill: STORE_COLORS[si], opacity: .8 }, svg);
    });
    HIST.price_changes.forEach(d => { if (d <= weeks[0].start || d > weeks[n - 1].start) return; let i = weeks.findIndex(w => w.start > d); if (i < 1) return; const x = xOf(i - 1); el("line", { x1: x, x2: x, y1: pt, y2: pt + ch, stroke: "var(--ink-3)", "stroke-dasharray": "3 4", opacity: .7 }, svg); });
    weeks.forEach((w,i)=>{if(i%4===0||i===weeks.length-1)el("text",{x:xOf(i),y:H-8,class:"lbl",fill:"var(--ink-2)","text-anchor":i===0?"start":i===weeks.length-1?"end":"middle","font-weight":400},svg,fmtDM(w.start));});
    cont.innerHTML = ""; cont.appendChild(svg);
  }
  function seasonChart() {
    const W = 520, H = 220, pl = 36, pr = 34, pt = 12, pb = 26, cw = W - pl - pr, ch = H - pt - pb;
    const cats = ["helado", "frio", "cafe", "pasteleria"], colors = { helado: "var(--c-helado)", frio: "var(--c-frio)", cafe: "var(--c-cafe)", pasteleria: "var(--c-pasteleria)", tortas: "var(--c-tortas)", salados: "var(--c-salados)" };
    const all = cats.flatMap(c => PAT.category_month[c]); const lo = Math.min(0.5, ...all), hi = Math.max(1.5, ...all);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
    const xOf = m => pl + cw * m / 11, yOf = v => pt + ch - (v - lo) / (hi - lo) * ch;
    el("line", { x1: pl, x2: W - pr, y1: yOf(1), y2: yOf(1), stroke: "var(--line-strong)" }, svg);
    el("text", { x: pl - 4, y: yOf(1) + 4, "text-anchor": "end", class: "lbl", fill: "var(--ink-3)", "font-weight": 400 }, svg, "100");
    const t = PAT.tmax_month, tlo = Math.min(...t) - 2, thi = Math.max(...t) + 2, yT = v => pt + ch - (v - tlo) / (thi - tlo) * ch;
    let tp = ""; t.forEach((v, m) => { tp += (m ? "L" : "M") + xOf(m) + " " + yT(v) + " "; });
    el("path", { d: tp, fill: "none", stroke: "var(--ink-3)", "stroke-width": 2, "stroke-dasharray": "4 4" }, svg);
    el("text", { x: W - pr + 4, y: yT(t[0]) + 4, class: "lbl", fill: "var(--ink-3)" }, svg, Math.round(t[0]) + "°");
    el("text", { x: W - pr + 4, y: yT(t[6]) + 4, class: "lbl", fill: "var(--ink-3)" }, svg, Math.round(t[6]) + "°");
    cats.forEach(c => { let p = ""; PAT.category_month[c].forEach((v, m) => { p += (m ? "L" : "M") + xOf(m) + " " + yOf(v) + " "; }); el("path", { d: p, fill: "none", stroke: colors[c], "stroke-width": 2.5 }, svg); });
    T.months.forEach((m, i) => el("text", { x: xOf(i), y: H - 8, "text-anchor": "middle", class: "lbl", fill: "var(--ink-3)", "font-weight": 400 }, svg, m.slice(0, 1)));
    const d = h("div", "chart"); d.appendChild(svg);
    d.appendChild(h("div", "legend", cats.map(c => `<span><i class="line" style="background:${colors[c]}"></i>${name(catById[c])}</span>`).join("") + `<span><i class="dash" style="color:var(--ink-3)"></i>${T.lg_temp}</span>`));
    return d;
  }
  function ratioBars(items, legend, isRate) {
    const d = h("div", "");
    const mx = Math.max(...items.flatMap(i => [i.v || 0, i.v2 || 0]), isRate ? 0.2 : 1.2);
    items.forEach(it => {
      const row = h("div", "bulletrow"); row.style.gridTemplateColumns = "130px 1fr 70px";
      const bar = h("div", "", ""); bar.style.cssText = "position:relative;height:" + (it.v2 !== undefined ? 22 : 12) + "px";
      const mk = (v, top, col) => { const b = h("div", "", ""); b.style.cssText = `position:absolute;left:0;top:${top}px;height:10px;background:${col};width:${100 * v / mx}%`; bar.appendChild(b); };
      mk(it.v || 0, 0, "var(--fc)"); if (it.v2 !== undefined && it.v2 !== null) mk(it.v2, 12, "var(--fc-band)");
      if (!isRate) { const one = h("div", "", ""); one.style.cssText = `position:absolute;left:${100 / mx}%;top:-3px;bottom:-3px;width:2px;background:var(--ink-3)`; bar.appendChild(one); }
      row.appendChild(h("div", "small", it.label)); row.appendChild(bar);
      row.appendChild(h("div", "num small", `<b style="font-weight:500">${isRate ? fmtPct(it.v, 1) : "×" + fmt1(Math.round(it.v * 100) / 100)}</b>${it.v2 !== undefined && it.v2 !== null ? `<br><span class="tiny">×${fmt1(Math.round(it.v2 * 100) / 100)}</span>` : ""}`));
      d.appendChild(row);
    });
    if (legend) d.appendChild(h("div", "legend", `<span><i style="background:var(--fc)"></i>${legend[0]}</span><span><i style="background:var(--fc-band)"></i>${legend[1]}</span>` + (isRate ? "" : `<span><i class="line" style="background:var(--ink-3)"></i>×1</span>`)));
    return d;
  }
  function inflationChart() {
    const inf = PAT.inflation, W = 520, H = 200, pl = 40, pr = 10, pt = 12, pb = 26, cw = W - pl - pr, ch = H - pt - pb;
    const n = inf.months.length, mx = Math.max(...inf.revenue_idx) * 1.05;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" });
    const xOf = i => pl + cw * i / (n - 1), yOf = v => pt + ch - v / mx * ch;
    for (let k = 0; k <= 3; k++) { const v = mx * k / 3; el("line", { x1: pl, x2: W - pr, y1: yOf(v), y2: yOf(v), stroke: "var(--line)" }, svg); el("text", { x: pl - 6, y: yOf(v) + 4, "text-anchor": "end", class: "lbl", fill: "var(--ink-3)", "font-weight": 400 }, svg, fmtInt(v * 100)); }
    const line = (arr, col) => { let p = ""; arr.forEach((v, i) => { p += (i ? "L" : "M") + xOf(i) + " " + yOf(v) + " "; }); el("path", { d: p, fill: "none", stroke: col, "stroke-width": 2.5 }, svg); };
    line(inf.revenue_idx, "var(--accent)"); line(inf.units_idx, "var(--fc)");
    inf.months.forEach((m, i) => { if (m.endsWith("-01")) el("text", { x: xOf(i), y: H - 8, class: "lbl", fill: "var(--ink-3)", "text-anchor": "middle", "font-weight": 400 }, svg, m.slice(0, 4)); });
    const d = h("div", "chart"); d.appendChild(svg);
    d.appendChild(h("div", "legend", `<span><i class="line" style="background:var(--accent)"></i>${T.lg_rev}</span><span><i class="line" style="background:var(--fc)"></i>${T.lg_units}</span>`));
    return d;
  }

  /* ------------------------------------------------------------ cómo funciona */
  function renderAbout() {
    const en=S.lang==="en";
    const items=en?[
      "Forecasts use the fitted LightGBM model with a reduced menu and product-specific demand factors.",
      "Prediction intervals and preparation quantities are recalculated from the adjusted negative-binomial distribution.",
      "Historical comparisons are recalculated on the adjusted sales and forecasts; this is not independent model validation."
    ]:[
      "El pronóstico utiliza el modelo LightGBM de origen con una carta reducida y factores de demanda específicos por producto.",
      "Los intervalos y las cantidades de elaboración se recalculan a partir de la distribución binomial negativa ajustada.",
      "El seguimiento se recalcula sobre las ventas y pronósticos ajustados; no constituye una validación independiente del modelo."
    ];
    $("methodList").innerHTML=items.map(x=>`<li>${x}</li>`).join("");
    $("dataNote").textContent=T.data_note({stores:BRANCHES.length,products:Object.keys(MENU).length,days:fmtInt(HIST.recent.dates.length)});
  }

  /* ------------------------------------------------------------ navegación */
  function showView(v) {
    S.view = v; closeWx();
    document.querySelectorAll(".view").forEach(x => x.classList.toggle("on", x.id === "view-" + v));
    document.querySelectorAll(".tabs button").forEach(b => {const active=b.dataset.view===v;b.classList.toggle("on",active);b.setAttribute("aria-current",active?"page":"false");});
    if (v === "plan") renderPlan(); else if (v === "track") renderTrack(); else renderData();
    syncUrl();
    window.scrollTo({ top: 0 });
  }
  function renderAll() { applyTexts(); renderAbout(); showView(S.view); }
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => showView(b.dataset.view));
  const CFG = Base.settings({ button: $("cfgBtn"), lang: S.lang, theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light", onLang: l => { S.lang = l; planCache = {}; $("weekSel").innerHTML = ""; renderAll(); }, onTheme: () => syncUrl() });
  $("aboutBtn").onclick = () => $("about").showModal();
  $("aboutClose").onclick = () => $("about").close();
  $("about").addEventListener("click", ev => { if (ev.target === $("about")) $("about").close(); });
  $("csvBtn").onclick = exportCsv;
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (S.view === "plan") { placeDist(); if (S.wxOpen !== null) openWx(S.wxOpen); } }, 120); });
  Base.tooltips();

  /* ------------------------------------------------------------ inicio */
  recompute();
  computeTypical();
  renderAll();
  if (S.about) $("about").showModal();
  window.DP_APP = { state: S, ctx: () => ctx, fc: () => fc, recompute: recompute, plan: plan, buildCsv: buildCsv, setView: showView, setTourActive(active){S.tour=!!active;syncUrl();}, restoreManual(value){S.slManual=value;renderDist();syncUrl();} };
  if(window.SF_TOUR)window.SF_TOUR.init(window.DP_APP);
})();
