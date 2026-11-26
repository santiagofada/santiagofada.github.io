/* Margin Radar · aplicación */
(function () {
  "use strict";
  const E = window.MREngine, META = window.MR_META, PRODS = window.MR_PRODUCTS, SALES = window.MR_SALES, STOCK = window.MR_STOCK, OPS = window.MR_OPS, IL = window.MRIllu;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const RULES = ["erosion", "squeeze", "volume", "availability", "dead", "returns", "machine"];
  const KINDS = ["estimated", "observed", "capital", "diagnostic"];
  const PERSPS = ["margin", "total", "hour", "cover"];
  const SORTS = ["total", "units", "pct", "hour", "growth", "cover"];
  const ASSUME_KEYS = ["window_days", "growth_days", "exposure_days", "labor", "fixed_costs_month", "prep_days", "batch_share", "th_erosion_pts", "th_price_age_days", "th_squeeze", "th_risk", "th_dead_cover", "th_return_rate", "th_util", "min_amount"];

  /* ------------------------------------------------------------ estado */
  const S = { view: "radar", lang: "es", rule: "all", line: "all", persp: "margin", sort: "total", q: "", product: null, sim: null, planFocus: null,
              plan: { H: META.defaults.horizon_days, sl: META.defaults.service, printers: META.printers.count, hpd: META.printers.hours_per_day, avail: META.printers.availability, incoming: true },
              assume: {}, unfolded: {} };
  (function fromUrl() {
    const q = new URLSearchParams(location.search);
    if (q.get("lang") === "en") S.lang = "en";
    if (["radar", "catalog", "plan"].includes(q.get("view"))) S.view = q.get("view");
    if (q.get("theme") === "dark") document.documentElement.dataset.theme = "dark";
    if (RULES.includes(q.get("rule"))) S.rule = q.get("rule");
    if (["auto", "desk"].includes(q.get("line"))) S.line = q.get("line");
    if (PERSPS.includes(q.get("persp"))) S.persp = q.get("persp");
    if (SORTS.includes(q.get("sort"))) S.sort = q.get("sort");
    if (q.get("q")) S.q = q.get("q").slice(0, 40);
    if (q.get("product") && PRODS.some(p => p.id === q.get("product"))) S.product = q.get("product");
    const pl = (q.get("plan") || "").split(":");
    if (pl.length === 6) { const H = +pl[0], sl = +pl[1], pr = +pl[2], hpd = +pl[3], av = +pl[4]; if ([7, 14, 28].includes(H)) S.plan.H = H; if ([0.8, 0.9, 0.95].includes(sl)) S.plan.sl = sl; if (pr >= 1 && pr <= 20) S.plan.printers = pr; if (hpd >= 1 && hpd <= 24) S.plan.hpd = hpd; if (av >= 0.5 && av <= 1) S.plan.avail = av; S.plan.incoming = pl[5] !== "0"; }
    (q.get("a") || "").split(",").forEach(tok => { const m = tok.match(/^([a-z_]+):(-?\d*\.?\d+)$/); if (!m || !ASSUME_KEYS.includes(m[1])) return; S.assume[m[1]] = m[1] === "labor" ? +m[2] === 1 : +m[2]; });
    S.about = q.get("about") === "1";
  })();
  function syncUrl() {
    const q = new URLSearchParams();
    q.set("view", S.view);
    if (S.view === "radar") { if (S.rule !== "all") q.set("rule", S.rule); if (S.line !== "all") q.set("line", S.line); }
    if (S.view === "catalog") { q.set("persp", S.persp); if (S.sort !== "total") q.set("sort", S.sort); if (S.line !== "all") q.set("line", S.line); if (S.q) q.set("q", S.q); }
    if (S.view === "plan") q.set("plan", [S.plan.H, S.plan.sl, S.plan.printers, S.plan.hpd, S.plan.avail, S.plan.incoming ? 1 : 0].join(":"));
    if (S.product && $("sheet").open) q.set("product", S.product);
    const a = Object.keys(S.assume).map(k => k + ":" + (k === "labor" ? (S.assume[k] ? 1 : 0) : S.assume[k]));
    if (a.length) q.set("a", a.join(","));
    if (document.documentElement.dataset.theme) q.set("theme", document.documentElement.dataset.theme);
    q.set("lang", S.lang);
    try { history.replaceState(null, "", "?" + q.toString()); } catch (err) { /* sin historial */ }
  }

  /* ------------------------------------------------------------ textos y formato */
  let T = window.MR_T[S.lang], F = Base.fmt(S.lang);
  const fmtInt = v => F.int(v);
  const fmt1 = v => F.dec(v, 1);
  const fmt2 = v => F.dec(v, 2);
  const fmtPct = (v, d) => F.pct(v, d);
  const fmtSigned = (v, f) => F.signed(v, f);
  const fmtMoney = v => F.money(v);
  const fmtPrice = v => F.price(v);
  const fmtDM = iso => F.date.day(iso);
  const fmtDMY = iso => F.date.medium(iso);
  const fmtMon = ym => F.date.month(ym);
  const name = o => o[S.lang];
  const lineName = l => T["line_" + l];
  const chName = ch => T["ch_" + ch];
  const prodMeta = p => [p.sku, p.platform ? META.platforms[p.platform][S.lang] + " " + META.platforms[p.platform].years : lineName(p.line), name(META.families[p.fam])].join(" · ");
  const prodSub = p => p.platform ? META.platforms[p.platform][S.lang] + " " + META.platforms[p.platform].years : name(META.families[p.fam]);

  function applyTexts() {
    T = window.MR_T[S.lang]; F = Base.fmt(S.lang);
    document.documentElement.lang = S.lang;
    document.querySelectorAll("[data-t]").forEach(e => { const v = T[e.dataset.t]; if (typeof v === "string") e.textContent = v; });
    document.querySelectorAll(".tabs button").forEach(b => b.textContent = T["nav_" + b.dataset.view]);
    $("foot").textContent = T.foot;
    $("brandSub").textContent = T.company_sub(fmtDMY(META.ref_date));
    $("search").placeholder = T.search;
    $("methodList").innerHTML = T.m_items.map(x => `<li>${x}</li>`).join("");
    $("dataNote").textContent = T.data_note({ n: PRODS.length, days: SALES.dates.length });
    $("context").innerHTML = `<span>${T.context}</span><button class="lnk" type="button" id="ctxAbout">${T.ctx_link}</button>`;
    $("ctxAbout").onclick = () => $("about").showModal();
    $("solveList").innerHTML = T.solve_items.map(x => `<li>${x}</li>`).join("");
    $("rDef").innerHTML = T.def_margin;
  }

  /* ------------------------------------------------------------ cálculo */
  let ctx, M, O, SUM, oppsByPi = {};
  function compute() {
    ctx = E.buildContext(META, PRODS, SALES, STOCK, OPS, S.assume);
    M = E.allMetrics(ctx);
    O = E.opportunities(ctx, M);
    SUM = E.summary(ctx, M, O);
    oppsByPi = {}; O.list.forEach(o => { (oppsByPi[o.pi] = oppsByPi[o.pi] || []).push(o); });
  }
  const P = () => ctx.P;

  /* ------------------------------------------------------------ evidencia formateada por regla */
  function evFmt(o) {
    const v = o.ev, prod = o.m.prod;
    switch (o.rule) {
      case "erosion": return { days: fmtInt(v.days), since: fmtDMY(v.since), costUp: fmtPct(v.costUp), pctThen: fmtPct(v.pctThen), pctNow: fmtPct(v.pctNow), contribThen: fmtPrice(v.contribThen), contribNow: fmtPrice(v.contribNow), units90: fmtInt(v.units90), costThen: fmtPrice(v.costThen), costNow: fmtPrice(v.costNow), price: o.action.price ? fmtPrice(o.action.price) : "", pct: fmtPct(v.pctThen) };
      case "squeeze": return { share: fmtPct(v.share), fee: fmtPrice(v.fee), fixed: fmtPrice(v.fixed), ship: fmtPrice(v.ship), contrib1: fmtPrice(v.contrib1), contrib2: fmtPrice(v.contrib2), gain: fmtPrice(v.gain), unitsMkt90: fmtInt(v.unitsMkt90) };
      case "volume": return { units90: fmtInt(v.units90), pct: fmtPct(v.pct), medPct: fmtPct(v.medPct), perHour: fmtPrice(v.perHour), medPH: fmtPrice(v.medPH), retRate: fmtPct(v.retRate, 1), price: o.action.price ? fmtPrice(o.action.price) : "" };
      case "availability": return { p: fmtPct(v.p), pRaw: v.p, pool: T["pool_" + v.pool], L: fmtInt(v.L), stock: fmtInt(v.stock), incoming: fmtInt(v.incoming), coverDays: isFinite(v.coverDays) ? fmtInt(v.coverDays) : "∞", stockoutDays90: fmtInt(v.stockoutDays90), lost90: fmtInt(v.lost90), shortX: fmt1(v.shortX), growth: fmtSigned(v.growth, x => fmtPct(x)) };
      case "dead": return { stock: fmtInt(v.stock), coverDays: isFinite(v.coverDays) ? fmtInt(v.coverDays) : "∞", excess: fmtInt(v.excess), rate: fmt2(v.rate), unitCost: fmtPrice(v.unitCost), capital: fmtMoney(v.capital), amount: fmtMoney(o.amount) };
      case "returns": return { ret90: fmtInt(v.ret90), rate: fmtPct(v.rate, 1), medRet: fmtPct(v.medRet, 1), retCost: fmtPrice(v.retCost), units90: fmtInt(v.units90), perUnit: fmtPrice(v.perUnit) };
      case "machine": return { share: fmtPct(v.share), perHour: fmtPrice(v.perHour), p25PH: fmtPrice(v.p25PH), medPH: fmtPrice(v.medPH), util4: fmtPct(v.util4), hours90: fmtInt(v.hours90), price: o.action.price ? fmtPrice(o.action.price) : "" };
    }
    return {};
  }
  function headlineText(o) {
    const v = evFmt(o);
    if (o.rule === "availability") { const vv = Object.assign({}, v, { p: v.pRaw }); const txt = T.h_availability(vv); return txt.replace(String(v.pRaw), fmtPct(v.pRaw)); }
    return T["h_" + o.rule](v);
  }
  function evidence(o) { return T["e_" + o.rule](evFmt(o)); }
  function actionLabel(o) {
    const v = evFmt(o);
    switch (o.rule) {
      case "erosion": return o.action.price ? T.a_erosion(v) : T.a_erosion_na;
      case "squeeze": return T.a_squeeze;
      case "volume": return o.action.price ? T.a_volume(v) : T.a_volume_na;
      case "availability": return T.a_availability;
      case "dead": return T.a_dead;
      case "returns": return T.a_returns;
      case "machine": return o.action.type === "sim" ? T.a_machine_sim(v) : T.a_machine_review;
    }
    return "";
  }
  function runAction(o) {
    const id = o.m.prod.id, a = o.action;
    if (a.type === "sim") openSheet(id, { sim: { price: a.price, pack: a.pack, retRate: a.retRate, ch: a.ch }, scroll: "sim" });
    else if (a.type === "plan") { S.planFocus = id; setView("plan"); setTimeout(() => { const r = document.querySelector(`tr[data-id="${id}"]`); if (r) r.scrollIntoView({ behavior: "smooth", block: "center" }); }, 50); }
    else if (a.type === "review") openSheet(id, { scroll: "econ" });
    else if (a.type === "pause") openSheet(id, { scroll: "risk" });
    else openSheet(id);
  }
  function amountCell(o) {
    if (o.rule === "machine") return `<div class="money"><span class="amt diag">${fmtPrice(o.ev.perHour)} <span class="kind">${T.per_hour}</span></span><small>${T.kind_hint_diagnostic}</small></div>`;
    return `<div class="money"><span class="amt">${fmtMoney(o.amount)}</span><small>${T["kind_" + o.kind].toLowerCase()} · ${T["kind_hint_" + o.kind]}</small></div>`;
  }

  /* ------------------------------------------------------------ radar */
  function renderRadar() {
    $("rEyebrow").textContent = T.r_eyebrow(fmtDMY(META.ref_date));
    const list = O.list.filter(o => (S.rule === "all" || o.rule === S.rule) && (S.line === "all" || o.m.prod.line === S.line));
    $("rTitle").textContent = T.r_title(O.list.length, SUM.products);
    $("rBook").innerHTML = [["est", SUM.estimated], ["obs", SUM.observed], ["cap", SUM.capital]].map(([k, v]) => `<span class="amt">${fmtMoney(v)}</span><span class="k">${T["book_" + k]}<small>${T["book_" + k + "_s"]}</small></span>`).join("");
    const flags = $("rFlags"); flags.innerHTML = "";
    const utilHi = SUM.util4 >= P().th_util;
    flags.appendChild(h("span", "", utilHi ? T.r_flag_util(fmtPct(SUM.util4)) : T.r_flag_util_ok(fmtPct(SUM.util4))));
    if (SUM.lost90 > 0) flags.appendChild(h("span", "", T.r_flag_lost(fmtInt(SUM.lost90))));
    flags.appendChild(h("span", "", T.r_flag_returns(fmtInt(SUM.returns90))));
    const tiles = $("rTiles"); tiles.innerHTML = "";
    const cov = SUM.contrib30 / SUM.fixed;
    const tile = (k, v, s, extra) => tiles.appendChild(h("div", "tile", `<span class="k">${k}<small>${s}</small></span><span class="v">${v}</span>${extra || ""}`));
    tile(T.t_contrib, fmtMoney(SUM.contrib30), T.t_contrib_s(fmtPct(SUM.contrib30 / SUM.rev30)));
    tile(T.t_fixed, `${fmt1(cov)}×`, T.t_fixed_s(fmtMoney(SUM.fixed)));
    tile(T.t_hours, fmtPct(SUM.util4), T.t_hours_s(fmtInt(SUM.hoursWeek), fmtInt(SUM.capWeek)), `<span class="meter"><i class="${utilHi ? "warn" : ""}" style="width:${Math.min(100, SUM.util4 * 100)}%"></i></span>`);
    tile(T.t_lost, fmtMoney(SUM.lostContrib90), T.t_lost_s(fmtInt(SUM.stockoutProducts90)));
    const cr = $("chipsRule"); cr.innerHTML = "";
    const counts = {}; O.list.forEach(o => { counts[o.rule] = (counts[o.rule] || 0) + 1; });
    [["all", O.list.length]].concat(RULES.filter(r => counts[r]).map(r => [r, counts[r]])).forEach(([r, n]) => {
      const b = h("button", "chip" + (S.rule === r ? " on" : ""), `${T["rule_" + r]} <span class="n">${n}</span>`);
      b.onclick = () => { S.rule = r; renderRadar(); syncUrl(); }; cr.appendChild(b);
    });
    const cl = $("chipsLine"); cl.innerHTML = "";
    [["all", T.all], ["auto", lineName("auto")], ["desk", lineName("desk")]].forEach(([l, lab]) => { const b = h("button", "chip" + (S.line === l ? " on" : ""), lab); b.onclick = () => { S.line = l; renderRadar(); renderCatalog(); syncUrl(); }; cl.appendChild(b); });
    const ops = $("ops"); ops.innerHTML = "";
    if (!list.length) { ops.appendChild(h("div", "empty", T.empty_radar)); return; }
    // una sección por tipo de monto: estimado, observado, capital y diagnóstico no se comparan entre sí
    KINDS.forEach(kind => {
      const items = list.filter(o => o.kind === kind); if (!items.length) return;
      ops.appendChild(h("div", "kind-h", `<h2>${T["sec_" + kind]}</h2><span class="sub">${T["sec_" + kind + "_s"]} · ${items.length}</span>`));
      items.forEach((o, i) => ops.appendChild(opRow(o, i + 1, i < 3)));
    });
  }
  function opRow(o, rank, open) {
    const p = o.m.prod, folded = !(open || S.unfolded[o.idx]);
    const el = h("article", "op" + (folded ? " folded" : "")); el.dataset.idx = o.idx; el.dataset.rule = o.rule;
    el.innerHTML = `<div class="rank">${rank}</div><div class="thumb">${IL.render(p, { size: 88 })}</div>
      <div class="body">
        <div class="who"><span class="rule">${T["rule_" + o.rule]}</span><span>${esc(prodSub(p))} · ${fmtPrice(p.price)}</span></div>
        <div class="name"><button type="button" class="namebtn">${esc(name(p.name))}</button></div>
        <p class="head">${esc(headlineText(o))}</p>
        <ul class="ev">${evidence(o).map(x => `<li>${esc(x)}</li>`).join("")}</ul>
        <div class="acts"></div>
      </div>${amountCell(o)}`;
    const acts = el.querySelector(".acts");
    const b1 = h("button", "btn primary", `${esc(actionLabel(o))} →`); b1.onclick = () => runAction(o); acts.appendChild(b1);
    const b2 = h("button", "btn ghost2", T.act_view); b2.onclick = () => openSheet(p.id); acts.appendChild(b2);
    el.querySelector(".namebtn").onclick = () => openSheet(p.id);
    if (!open) { const m = h("button", "more", folded ? T.more_ev : T.less_ev); m.type = "button"; m.setAttribute("aria-expanded", String(!folded)); m.onclick = () => { S.unfolded[o.idx] = !S.unfolded[o.idx]; const f = !S.unfolded[o.idx]; el.classList.toggle("folded", f); m.textContent = f ? T.more_ev : T.less_ev; m.setAttribute("aria-expanded", String(!f)); }; acts.appendChild(m); }
    return el;
  }

  /* ------------------------------------------------------------ catálogo */
  function axes() {
    return {
      margin: { x: m => Math.max(1, m.units90), xlog: true, xl: T.ax_units, y: m => m.contribPct, ylog: false, yl: T.ax_pct, yfmt: v => fmtPct(v), xfmt: v => fmtInt(v), q: T.q_margin, ymin: 0 },
      total: { x: m => m.growth, xlog: false, xl: T.ax_growth, y: m => m.contrib90est, ylog: false, yl: T.ax_total, yfmt: v => fmtMoney(v), xfmt: v => fmtSigned(v, x => fmtPct(x)), q: T.q_total, ymin: 0, xmed: 0 },
      hour: { x: m => Math.max(1, m.units90), xlog: true, xl: T.ax_units, y: m => Math.max(200, m.contribPerHour || 200), ylog: true, yl: T.ax_hour, yfmt: v => fmtMoney(v), xfmt: v => fmtInt(v), q: T.q_hour },
      cover: { x: m => Math.min(400, Math.max(1, isFinite(m.coverDays) ? m.coverDays : 400)), xlog: true, xl: T.ax_cover, y: m => m.contrib90est, ylog: false, yl: T.ax_total, yfmt: v => fmtMoney(v), xfmt: v => fmtInt(v), q: T.q_cover, ymin: 0, xmed: 60 },
    }[S.persp];
  }
  function renderCatalog() {
    const sp = $("segPersp"); sp.innerHTML = "";
    PERSPS.forEach(k => { const b = h("button", S.persp === k ? "on" : "", T["persp_" + k]); b.onclick = () => { S.persp = k; renderCatalog(); syncUrl(); }; sp.appendChild(b); });
    $("perspDesc").textContent = T["persp_" + S.persp + "_d"];
    const cl = $("chipsLine2"); cl.innerHTML = "";
    [["all", T.all], ["auto", lineName("auto")], ["desk", lineName("desk")]].forEach(([l, lab]) => { const b = h("button", "chip" + (S.line === l ? " on" : ""), lab); b.onclick = () => { S.line = l; renderCatalog(); renderRadar(); syncUrl(); }; cl.appendChild(b); });
    renderMap(visibleM());
    $("mapLegend").innerHTML = `<span><i class="auto"></i>${lineName("auto")}</span><span><i class="desk"></i>${lineName("desk")}</span><span><i class="flag"></i>${T.with_opps}</span><span>${T.bubble_size}</span>`;
    const ss = $("segSort"); ss.innerHTML = "";
    SORTS.forEach(k => { const b = h("button", S.sort === k ? "on" : "", T["s_" + k]); b.onclick = () => { S.sort = k; renderGrid(); syncUrl(); }; ss.appendChild(b); });
    $("search").value = S.q;
    renderGrid();
  }
  function sortKey(m) { return { total: m.contrib90est, units: m.units90, pct: m.contribPct, hour: m.contribPerHour || 0, growth: m.growth, cover: isFinite(m.coverDays) ? m.coverDays : 1e9 }[S.sort]; }
  function renderGrid() {
    const q = S.q.trim().toLowerCase();
    const list = M.filter(m => (S.line === "all" || m.prod.line === S.line) && (!q || name(m.prod.name).toLowerCase().includes(q) || m.prod.sku.toLowerCase().includes(q) || prodSub(m.prod).toLowerCase().includes(q)))
      .sort((a, b) => sortKey(b) - sortKey(a));
    const g = $("pgrid"); g.innerHTML = "";
    list.forEach(m => {
      const p = m.prod, st = STOCK.products[m.pi];
      const stats = {
        margin: [[T.s_units, fmtInt(m.units90)], [T.k_pct, fmtPct(m.contribPct)], [T.k_contrib, fmtPrice(m.e.contrib)]],
        total: [[T.s_total, fmtMoney(m.contrib90est)], [T.s_growth, fmtSigned(m.growth, x => fmtPct(x))], [T.s_units, fmtInt(m.units90)]],
        hour: [[T.s_hour, fmtPrice(m.contribPerHour || 0)], [T.hours, fmt1(p.hours)], [T.k_pct, fmtPct(m.contribPct)]],
        cover: [[T.cover_lbl, isFinite(m.coverDays) ? fmtInt(m.coverDays) + " " + T.days : "∞"], [T.stock_lbl, fmtInt(st.own + st.full)], [T.th_risk, fmtPct(m.risk ? m.risk.pStockout : 0)]],
      }[S.persp];
      const card = h("button", "pcard");
      card.innerHTML = `<div class="fig">${IL.render(p, { size: 150 })}</div><div class="nm">${esc(name(p.name))}</div><div class="pm"><span class="ln ${p.line}">${lineName(p.line)}</span> · ${esc(prodSub(p))} · ${fmtPrice(p.price)}</div>
        <div class="st">${stats.map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join("")}</div>
        <div class="bd">${(oppsByPi[m.pi] || []).map(o => `<span class="rb">${T["rule_short_" + o.rule]}</span>`).join("")}</div>`;
      card.onclick = () => openSheet(p.id);
      g.appendChild(card);
    });
  }
  function visibleM() { return M.filter(m => (S.line === "all" || m.prod.line === S.line) && m.units90gross > 0); }
  function renderMap(vis) {
    const A = axes(), W = Math.max(340, $("map").clientWidth || 860), narrow = W < 620, H = narrow ? 380 : 460, L = narrow ? 46 : 64, R = narrow ? 12 : 20, Tp = 28, B = 46;
    const xs = vis.map(A.x), ys = vis.map(A.y);
    const tx = v => A.xlog ? Math.log10(v) : v, ty = v => A.ylog ? Math.log10(v) : v;
    let x0 = Math.min(...xs.map(tx)), x1 = Math.max(...xs.map(tx)), y0 = A.ymin !== undefined ? ty(Math.max(A.ymin, A.ylog ? 1 : 0)) : Math.min(...ys.map(ty)), y1 = Math.max(...ys.map(ty));
    if (A.ylog) y0 = Math.min(...ys.map(ty));
    const padx = (x1 - x0) * 0.08 || 1, pady = (y1 - y0) * 0.1 || 1; x0 -= padx; x1 += padx; y1 += pady; if (A.ymin === undefined || A.ylog) y0 -= pady;
    const X = v => L + (tx(v) - x0) / (x1 - x0) * (W - L - R), Y = v => Tp + (1 - (ty(v) - y0) / (y1 - y0)) * (H - Tp - B);
    const maxC = Math.max(...vis.map(m => m.contrib90est), 1);
    const medX = A.xmed !== undefined ? A.xmed : E.median(xs), medY = E.median(ys);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">`;
    const xt = A.xlog ? [1, 2, 5, 10, 20, 50, 100, 200, 400].filter(v => tx(v) > x0 && tx(v) < x1) : niceTicks(A.xlog ? 0 : x0, x1, 6);
    const yt = A.ylog ? [200, 500, 1000, 2000, 5000, 10000, 20000, 50000].filter(v => ty(v) > y0 && ty(v) < y1) : niceTicks(y0, y1, 5);
    s += `<g class="grid">${yt.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>`).join("")}${xt.map(v => `<line y1="${Tp}" y2="${H - B}" x1="${X(v).toFixed(1)}" x2="${X(v).toFixed(1)}"/>`).join("")}</g>`;
    s += `<g class="axis">${yt.map(v => `<text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${A.yfmt(v)}</text>`).join("")}${xt.map(v => `<text x="${X(v).toFixed(1)}" y="${H - B + 16}" text-anchor="middle">${A.xfmt(v)}</text>`).join("")}`;
    s += `<text class="t" x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${esc(A.xl)}</text><text class="t" transform="translate(14 ${(Tp + H - B) / 2}) rotate(-90)" text-anchor="middle">${esc(A.yl)}</text></g>`;
    const mx = X(medX), my = Y(medY);
    s += `<line class="med" x1="${mx.toFixed(1)}" x2="${mx.toFixed(1)}" y1="${Tp}" y2="${H - B}"/><line class="med" x1="${L}" x2="${W - R}" y1="${my.toFixed(1)}" y2="${my.toFixed(1)}"/>`;
    s += `<text class="q" x="${W - R - 6}" y="${Tp + 14}" text-anchor="end">${esc(A.q[0])}</text><text class="q" x="${L + 6}" y="${Tp + 14}">${esc(A.q[1])}</text><text class="q" x="${W - R - 6}" y="${H - B - 8}" text-anchor="end">${esc(A.q[2])}</text><text class="q" x="${L + 6}" y="${H - B - 8}">${esc(A.q[3])}</text>`;
    const order = vis.slice().sort((a, b) => b.contrib90est - a.contrib90est);
    const labeled = narrow ? [] : order.slice(0, 10);
    order.forEach(m => {
      const r = 4 + 22 * Math.sqrt(Math.max(0, m.contrib90est) / maxC);
      const flag = oppsByPi[m.pi] ? " flag" : "", sel = S.product === m.prod.id ? " sel" : "";
      s += `<circle class="bub ${m.prod.line}${flag}${sel}" data-pi="${m.pi}" cx="${X(A.x(m)).toFixed(1)}" cy="${Y(A.y(m)).toFixed(1)}" r="${r.toFixed(1)}" tabindex="0" role="button" aria-label="${esc(name(m.prod.name))}"/>`;
    });
    labeled.forEach(m => { const r = 4 + 22 * Math.sqrt(m.contrib90est / maxC); s += `<text class="bl" x="${(X(A.x(m)) + r + 3).toFixed(1)}" y="${(Y(A.y(m)) + 4).toFixed(1)}">${esc(m.prod.sku)}</text>`; });
    s += `</svg>`;
    const map = $("map"); map.innerHTML = s + `<div class="tip" id="mapTip"></div>`;
    const tip = $("mapTip");
    map.querySelectorAll(".bub").forEach(c => {
      const m = M[+c.dataset.pi];
      c.addEventListener("mousemove", ev => {
        const rect = map.getBoundingClientRect();
        tip.style.display = "block"; tip.style.left = (ev.clientX - rect.left) + "px"; tip.style.top = (ev.clientY - rect.top - 8) + "px";
        tip.innerHTML = `<b>${esc(name(m.prod.name))}</b>${esc(m.prod.sku)} · ${fmtInt(m.units90)} ${T.units} · ${fmtPct(m.contribPct)} · ${fmtPrice(m.contribPerHour || 0)}/h<br>${T.s_total}: ${fmtMoney(m.contrib90est)} · ${T.cover_lbl}: ${isFinite(m.coverDays) ? fmtInt(m.coverDays) + " " + T.days : "∞"}`;
      });
      c.addEventListener("mouseleave", () => { tip.style.display = "none"; });
      c.addEventListener("click", () => openSheet(m.prod.id));
      c.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openSheet(m.prod.id); } });
    });
  }
  function niceTicks(a, b, n) {
    const span = b - a; if (!(span > 0)) return [a];
    const step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), r = step0 / mag;
    const step = (r >= 5 ? 5 : r >= 2 ? 2 : 1) * mag;
    const out = []; for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }

  /* ------------------------------------------------------------ ficha de producto */
  let sheetCh = "mkt", sim = null;
  function openSheet(id, opts) {
    opts = opts || {};
    S.product = id;
    const pi = ctx.byId[id], m = M[pi], p = m.prod;
    sheetCh = (opts.sim && opts.sim.ch && p.channels.includes(opts.sim.ch)) ? opts.sim.ch : (p.channels.includes(sheetCh) ? sheetCh : p.channels[0]);
    sim = { price: p.price, pack: 1, ch: sheetCh, listing: p.listing, fil: 0, comp: 0, energy: 0, labor: P().labor, ret: m.retRate };
    if (opts.sim) { if (opts.sim.price) sim.price = opts.sim.price; if (opts.sim.pack) sim.pack = opts.sim.pack; if (opts.sim.retRate !== undefined) sim.ret = opts.sim.retRate; }
    renderSheet();
    const d = $("sheet"); if (!d.open) d.showModal();
    renderSheetCharts();
    $("sheetBody").scrollTop = 0;
    if (opts.scroll) setTimeout(() => { const el = document.getElementById("sec-" + opts.scroll); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
    syncUrl();
    document.querySelectorAll(".bub").forEach(c => c.classList.toggle("sel", +c.dataset.pi === pi));
  }
  function renderSheet() {
    const pi = ctx.byId[S.product], m = M[pi], p = m.prod, st = STOCK.products[pi], e = m.econ[sheetCh];
    const body = $("sheetBody");
    body.innerHTML = `
      <div class="top2">
        <div class="fig">${IL.render(p, { size: 168 })}</div>
        <div>
          <h2 class="nm">${esc(name(p.name))}</h2>
          <div class="meta">${esc(prodMeta(p))} · <b>${lineName(p.line)}</b></div>
          <div class="kv"><span>${T.sh_price} <b>${fmtPrice(p.price)}</b></span><span>${T.sh_stock} <b>${fmtInt(st.own)}</b> ${T.sh_own} · <b>${fmtInt(st.full)}</b> ${T.sh_full} · <b>${fmtInt(st.transit)}</b> ${T.sh_transit} · <b>${fmtInt(st.wip)}</b> ${T.sh_wip}</span><span>${p.channels.map(chName).join(" + ")}${p.full ? " · Full" : ""}</span><span>${fmt1(p.grams)} g · ${fmt1(p.hours)} ${T.hours} · ${name(META.materials[p.material])}</span></div>
          <div class="bd">${(oppsByPi[pi] || []).map(o => `<span class="rb">${T["rule_" + o.rule]}</span>`).join("")}</div>
        </div>
        <button class="btn sm" id="sheetClose">${T.close}</button>
      </div>
      <section id="sec-econ"><div class="head"><h3>${T.sh_econ}</h3><div class="tog sm" id="segCh"></div></div><div class="sub">${T.sh_econ_s(chName(sheetCh))}</div><div class="wf" id="wf"></div><div class="kpis" id="kpis"></div></section>
      <section id="sec-demand"><div class="head"><h3>${T.sh_demand}</h3></div><div class="sub">${T.sh_demand_s}</div>
        <div class="twocol"><div class="chart" id="wk"></div><div><div class="stats" id="dstats"></div><h3 style="margin-top:14px;font-size:15px" id="sec-risk">${T.sh_risk}</h3><div class="risk tablewrap" id="risk"></div><details class="how"><summary>${T.how_h}</summary><p>${T.risk_note}</p></details></div></div></section>
      <section id="sec-price"><div class="head"><h3>${T.sh_price_hist}</h3><div class="legend"><span><i class="line" style="background:var(--ink)"></i>${T.lg_price}</span><span><i class="line" style="background:var(--ink-3)"></i>${T.lg_cost}</span><span><i class="dash" style="color:var(--accent)"></i>${T.lg_pct}</span></div></div><div class="sub">${T.sh_price_hist_s}</div><div class="chart" id="pc"></div></section>
      <section id="sec-opps"><div class="head"><h3>${T.sh_opps}</h3></div><div class="oplist" id="opl"></div></section>
      <section id="sec-sim"><div class="head"><h3>${T.sh_sim}</h3><button class="btn sm" id="simReset">${T.reset}</button></div><div class="sub">${T.sh_sim_s}</div><div class="simgrid"><div class="ctl" id="simCtl"></div><div id="simOut"></div></div><details class="how"><summary>${T.how_h}</summary><p>${T.sim_hint}</p></details></section>
      <div class="foot"><button class="btn" id="sheetClose2">${T.close}</button></div>`;
    $("sheetClose").onclick = closeSheet; $("sheetClose2").onclick = closeSheet;
    const seg = $("segCh"); p.channels.forEach(ch => { const b = h("button", ch === sheetCh ? "on" : "", chName(ch)); b.onclick = () => { sheetCh = ch; sim.ch = ch; renderSheet(); }; seg.appendChild(b); });
    $("wf").innerHTML = waterfall(e);
    const k = $("kpis");
    [[T.k_hour, fmtPrice(e.contribPerHour || 0), "", ""], [T.k_cost, fmtPrice(e.cost), "", ""], [T.k_channel, fmtPrice(e.channelCosts + e.returns), fmtPct((e.channelCosts + e.returns) / e.price), ""]]
      .forEach(([kk, v, s2, cls]) => k.appendChild(h("div", "kpi " + cls, `<div class="k">${kk}</div><div class="v">${v}${s2 ? ` <small>${s2}</small>` : ""}</div>`)));
    const ds = $("dstats");
    [[T.d_rate, fmt2(m.rate), T.d_rate_s], [T.d_growth, fmtSigned(m.growth, x => fmtPct(x)), T.d_growth_s], [T.d_stockout, fmtInt(m.stockoutDays90), T.d_stockout_s], [T.d_lost, fmtInt(m.lost90) + " " + T.units, T.d_lost_s]]
      .forEach(([kk, v, s2]) => ds.appendChild(h("div", "kpi", `<div class="k">${kk}</div><div class="v">${v}</div><div class="tiny">${s2}</div>`)));
    const rk = $("risk");
    rk.innerHTML = `<table class="data risk-t"><thead><tr><th>${T.rk_pool}</th><th class="r">${T.rk_stock}</th><th class="r">${T.rk_incoming}</th><th class="r">${T.rk_cover}</th><th class="r">${T.rk_lead}</th><th class="r">${T.th_risk}</th></tr></thead><tbody>` +
      m.pools.map(pl => { const cls = pl.pStockout >= 0.5 ? "neg" : pl.pStockout >= 0.2 ? "warn" : ""; return `<tr><td>${esc(T["pool_" + pl.id])}<br><span class="tiny">${pl.channels.map(chName).join(" + ")}</span></td><td class="r">${fmtInt(pl.stock)}</td><td class="r">${fmtInt(pl.incoming)}</td><td class="r">${isFinite(pl.coverDays) ? fmtInt(pl.coverDays) + " " + T.days : "∞"}</td><td class="r">${fmtInt(pl.L)} ${T.days}</td><td class="r p ${cls}">${fmtPct(pl.pStockout)}</td></tr>`; }).join("") + `</tbody></table>`;
    renderSheetCharts();
    const opl = $("opl"); const ol = oppsByPi[pi] || [];
    if (!ol.length) opl.innerHTML = `<p class="small dim">${T.sh_no_opps}</p>`;
    ol.forEach(o => { const row = h("div", "opmini", `<span class="rl">${T["rule_" + o.rule]}</span><span>${esc(headlineText(o))}</span><span class="a">${o.amount === null ? "" : fmtMoney(o.amount)}</span>`); row.tabIndex = 0; row.onclick = () => runAction(o); row.onkeydown = ev => { if (ev.key === "Enter") runAction(o); }; opl.appendChild(row); });
    renderSim();
    $("simReset").onclick = () => { sim = { price: p.price, pack: 1, ch: sheetCh, listing: p.listing, fil: 0, comp: 0, energy: 0, labor: P().labor, ret: m.retRate }; renderSim(); };
  }
  function closeSheet() { $("sheet").close(); S.product = null; syncUrl(); document.querySelectorAll(".bub.sel").forEach(c => c.classList.remove("sel")); }

  // cascada por unidad: filas HTML (legible en cualquier ancho); las barras se posicionan en % del precio
  function waterfall(e) {
    const rows = [["w_price", e.price, "price"], ["w_fee", -e.feePctAmt, "chan"], ["w_fixed", -e.fixed, "chan"], ["w_ship", -e.ship, "chan"], ["w_ful", -e.fulfillment, "chan"], ["w_returns", -e.returns, "ret"],
                  ["w_filament", -e.filament, "mat"], ["w_components", -e.components, "mat"], ["w_packaging", -e.packaging, "mat"], ["w_energy", -e.energy, "ops"], ["w_labor", -e.labor, "ops"]].filter(r => Math.abs(r[1]) > 0.5);
    const pc = v => (100 * v / e.price).toFixed(2);
    let run = 0, html = `<div class="wfl">`;
    rows.forEach((r, i) => {
      const v = r[1];
      if (i === 0) { html += `<div class="wrow"><span class="lb">${esc(T[r[0]])}</span><span class="tr"><i class="bar price" style="left:0;width:${pc(v)}%"></i></span><span class="vl">${fmtPrice(v)}</span></div>`; run = v; }
      else { const a = run + v; html += `<div class="wrow"><span class="lb">${esc(T[r[0]])}</span><span class="tr"><i class="bar ${r[2]}" style="left:${pc(Math.max(0, a))}%;width:${pc(Math.abs(v))}%"></i></span><span class="vl neg">−${fmtPrice(Math.abs(v))}</span></div>`; run = a; }
    });
    const c = e.contrib;
    html += `<div class="wrow tot"><span class="lb">${esc(T.w_contrib)}</span><span class="tr"><i class="bar contrib${c < 0 ? " neg" : ""}" style="left:0;width:${Math.min(100, +pc(Math.abs(c)))}%"></i></span><span class="vl">${fmtPrice(c)} · ${fmtPct(e.contribPct)}</span></div></div>`;
    return html;
  }
  function renderSheetCharts() {
    if (!S.product || !$("wk")) return;
    const m = M[ctx.byId[S.product]];
    $("wk").innerHTML = weeklyChart(m, Math.max(300, $("wk").clientWidth || 600));
    $("pc").innerHTML = priceCostChart(m, Math.max(300, $("pc").clientWidth || 600));
  }
  function weeklyChart(m, W) {
    const n = ctx.n, H = 200, L = 36, R = 8, Tp = 10, B = 30, weeks = 26;
    const data = [];
    for (let w = weeks - 1; w >= 0; w--) {
      const b = n - w * 7, a = b - 7; if (a < 0) continue;
      let mk = 0, wb = 0, so = 0;
      m.prod.channels.forEach(ch => { const c = E.chIdx(ch); for (let i = a; i < b; i++) { if (ch === "mkt") mk += SALES.units[m.pi][c][i]; else wb += SALES.units[m.pi][c][i]; if (!SALES.avail[m.pi][c][i]) so = 1; } });
      data.push({ a: a, mk: mk, wb: wb, so: so });
    }
    const max = Math.max(1, ...data.map(d => d.mk + d.wb));
    const bw = (W - L - R) / data.length, yt = niceTicks(0, max, 4);
    const Y = v => Tp + (1 - v / (yt[yt.length - 1] || max)) * (H - Tp - B);
    let s = `<svg viewBox="0 0 ${W} ${H}"><g class="grid">${yt.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>`).join("")}</g><g class="axis">${yt.map(v => `<text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${fmtInt(v)}</text>`).join("")}`;
    data.forEach((d, i) => { if (i % 4 === 0) s += `<text x="${(L + i * bw + bw / 2).toFixed(1)}" y="${H - B + 16}" text-anchor="middle">${fmtDM(SALES.dates[d.a])}</text>`; });
    s += `</g>`;
    data.forEach((d, i) => {
      const x = L + i * bw + 2, w = Math.max(2, bw - 4);
      s += `<rect class="bar mkt" x="${x.toFixed(1)}" y="${Y(d.mk).toFixed(1)}" width="${w.toFixed(1)}" height="${(Y(0) - Y(d.mk)).toFixed(1)}"/>`;
      s += `<rect class="bar web" x="${x.toFixed(1)}" y="${Y(d.mk + d.wb).toFixed(1)}" width="${w.toFixed(1)}" height="${(Y(d.mk) - Y(d.mk + d.wb)).toFixed(1)}"/>`;
      if (d.so) s += `<circle class="so" cx="${(x + w / 2).toFixed(1)}" cy="${H - B + 4}" r="3"/>`;
    });
    s += `</svg><div class="legend" style="margin-top:6px"><span><i style="background:var(--mkt)"></i>${chName("mkt")}</span><span><i style="background:var(--web)"></i>${chName("web")}</span><span><i style="background:var(--neg);border-radius:50%"></i>${T.d_stockout.toLowerCase()}</span></div>`;
    return s;
  }
  function priceCostChart(m, W) {
    const p = m.prod, months = META.months, H = 220, L = 54, R = 50, Tp = 22, B = 28;
    const pts = months.map(ym => { const iso = ym + "-28"; if (iso < META.history_start.slice(0, 7) + "-01") return null; const cv = E.costVector(META, iso); const price = E.priceAt(p, iso); const e = E.unitEconomics(META, p, m.main, { price: price, cv: cv, labor: P().labor, retRate: m.retRate, pack: 1 }); return { ym: ym, price: price, cost: e.cost, pct: e.contribPct }; }).filter(x => x && (p.launch ? x.ym >= p.launch.slice(0, 7) : true));
    const max = Math.max(...pts.map(x => x.price)) * 1.08, yt = niceTicks(0, max, 4);
    const X = i => L + i / Math.max(1, pts.length - 1) * (W - L - R), Y = v => Tp + (1 - v / (yt[yt.length - 1] || max)) * (H - Tp - B), Yp = v => Tp + (1 - Math.min(1, Math.max(0, v)) / 1) * (H - Tp - B);
    let s = `<svg viewBox="0 0 ${W} ${H}"><g class="grid">${yt.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>`).join("")}</g><g class="axis">${yt.map(v => `<text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${fmtMoney(v)}</text>`).join("")}`;
    pts.forEach((x, i) => { if (i % 3 === 0 || i === pts.length - 1) s += `<text x="${X(i).toFixed(1)}" y="${H - B + 16}" text-anchor="middle">${fmtMon(x.ym)}</text>`; });
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { s += `<text x="${W - R + 6}" y="${(Yp(v) + 4).toFixed(1)}">${fmtPct(v)}</text>`; });
    s += `</g>`;
    const line = (f, cls) => `<path class="ln ${cls}" d="${pts.map((x, i) => (i ? "L" : "M") + X(i).toFixed(1) + "," + f(x).toFixed(1)).join(" ")}"/>`;
    s += line(x => Yp(x.pct), "pct") + line(x => Y(x.cost), "cost") + line(x => Y(x.price), "price");
    const last = pts[pts.length - 1];
    s += `<text class="lbl" x="${(X(pts.length - 1) - 4).toFixed(1)}" y="${(Y(last.price) - 6).toFixed(1)}" text-anchor="end">${fmtPrice(last.price)}</text><text class="lbl" x="${(X(pts.length - 1) - 4).toFixed(1)}" y="${(Y(last.cost) - 6).toFixed(1)}" text-anchor="end">${fmtPrice(last.cost)}</text>`;
    return s + `</svg>`;
  }

  /* ------------------------------------------------------------ simulador */
  function renderSim() {
    const pi = ctx.byId[S.product], m = M[pi], p = m.prod;
    const c = $("simCtl"); c.innerHTML = "";
    const f = (label, inner) => { const d = h("div", "f", `<span class="lbl">${label}</span>`); d.appendChild(inner); c.appendChild(d); return d; };
    const pr = h("div", "row"); const pn = h("input"); pn.type = "number"; pn.min = 100; pn.step = 100; pn.value = Math.round(sim.price); pn.setAttribute("aria-label", T.sim_price);
    const ps = h("input"); ps.type = "range"; ps.min = Math.round(p.price * 0.5); ps.max = Math.round(p.price * 2); ps.step = 100; ps.value = Math.round(sim.price); ps.setAttribute("aria-label", T.sim_price);
    const pv = h("span", "val", fmtSigned(sim.price / p.price - 1, x => fmtPct(x)));
    pn.oninput = () => { sim.price = Math.max(100, +pn.value || p.price); ps.value = sim.price; pv.textContent = fmtSigned(sim.price / p.price - 1, x => fmtPct(x)); renderSimOut(); };
    ps.oninput = () => { sim.price = +ps.value; pn.value = sim.price; pv.textContent = fmtSigned(sim.price / p.price - 1, x => fmtPct(x)); renderSimOut(); };
    pr.appendChild(pn); pr.appendChild(ps); pr.appendChild(pv); f(T.sim_price, pr);
    const segs = h("div", "row");
    const sp = h("div", "tog sm"); [1, 2, 3].forEach(k => { const b = h("button", sim.pack === k ? "on" : "", "×" + k); b.onclick = () => { sim.pack = k; renderSim(); }; sp.appendChild(b); });
    segs.appendChild(sp);
    const sc = h("div", "tog sm"); p.channels.forEach(ch => { const b = h("button", sim.ch === ch ? "on" : "", chName(ch)); b.onclick = () => { sim.ch = ch; renderSim(); }; sc.appendChild(b); });
    segs.appendChild(sc);
    const sl = h("div", "tog sm"); ["classic", "premium"].forEach(k => { const b = h("button", sim.listing === k ? "on" : "", T["listing_" + k]); b.onclick = () => { sim.listing = k; renderSim(); }; sl.appendChild(b); });
    segs.appendChild(sl);
    f(`${T.sim_pack} · ${T.sim_channel} · ${T.sim_listing}`, segs);
    const slider = (label, key, min, max, step, fmt) => {
      const row = h("div", "row"); const r = h("input"); r.type = "range"; r.min = min; r.max = max; r.step = step; r.value = sim[key]; r.setAttribute("aria-label", label);
      const v = h("span", "val", fmt(sim[key])); r.oninput = () => { sim[key] = +r.value; v.textContent = fmt(sim[key]); renderSimOut(); }; row.appendChild(r); row.appendChild(v); f(label, row);
    };
    slider(T.sim_fil, "fil", -30, 60, 5, x => fmtSigned(x / 100, y => fmtPct(y)));
    if (Object.keys(p.comps).length) slider(T.sim_comp, "comp", -30, 60, 5, x => fmtSigned(x / 100, y => fmtPct(y)));
    slider(T.sim_energy, "energy", -30, 100, 10, x => fmtSigned(x / 100, y => fmtPct(y)));
    slider(T.sim_ret, "ret", 0, 0.3, 0.005, x => fmtPct(x, 1));
    const lw = h("div", "swrow"); const sw = h("button", "switch" + (sim.labor ? " on" : ""), "<i></i>"); sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", T.sim_labor); sw.setAttribute("aria-checked", String(sim.labor)); sw.onclick = () => { sim.labor = !sim.labor; sw.classList.toggle("on", sim.labor); sw.setAttribute("aria-checked", String(sim.labor)); renderSimOut(); }; lw.appendChild(sw); lw.appendChild(h("span", "", T.sim_labor)); f("", lw);
    renderSimOut();
  }
  function renderSimOut() {
    const pi = ctx.byId[S.product], m = M[pi], p = m.prod;
    const r = E.simulate(ctx, pi, sim.ch, { price: sim.price, pack: sim.pack, listing: sim.listing, labor: sim.labor, retRate: sim.ret, shock: { filament: sim.fil / 100, components: sim.comp / 100, energy: sim.energy / 100 } });
    const a = r.base, b = r.after;
    const rows = [[T.w_price, a.price, b.price], [T.k_channel, -a.channelCosts, -b.channelCosts], [T.w_returns, -a.returns, -b.returns], [T.w_filament + " + " + T.w_components.toLowerCase() + " + " + T.w_packaging.toLowerCase(), -a.materials, -b.materials], [T.w_energy, -a.energy, -b.energy], [T.w_labor, -a.labor, -b.labor]];
    const cell = (x, y) => { const d = y - x; const cls = Math.abs(d) < 0.5 ? "" : (d > 0 ? "up" : "dn"); return `<td class="${cls}">${fmtSigned(d, fmtPrice)}</td>`; };
    let html = `<div class="cmp"><table><thead><tr><th></th><th>${T.sim_before}</th><th>${T.sim_after}</th><th>Δ</th></tr></thead><tbody>`;
    rows.forEach(([k, x, y]) => { html += `<tr><td>${esc(k)}</td><td>${fmtPrice(x)}</td><td>${fmtPrice(y)}</td>${cell(x, y)}</tr>`; });
    html += `<tr class="tot"><td>${T.w_contrib} · ${T.per_unit}</td><td>${fmtPrice(a.contrib)}</td><td>${fmtPrice(b.contrib)}</td>${cell(a.contrib, b.contrib)}</tr>`;
    html += `<tr><td>${T.k_pct}</td><td>${fmtPct(a.contribPct)}</td><td>${fmtPct(b.contribPct)}</td><td>${fmtSigned((b.contribPct - a.contribPct) * 100, x => fmt1(x) + " pts")}</td></tr>`;
    html += `<tr><td>${T.k_hour}</td><td>${fmtPrice(a.contribPerHour || 0)}</td><td>${fmtPrice(b.contribPerHour || 0)}</td>${cell(a.contribPerHour || 0, b.contribPerHour || 0)}</tr></tbody></table></div>`;
    let beq;
    const q0 = r.units90;
    if (b.contrib <= 0) beq = T.sim_be_neg;
    else if (Math.abs(b.contrib - a.contrib) < 0.5) beq = T.sim_be_same;
    else if (b.contrib > a.contrib) { const drop = 1 - r.volumeRatio; beq = T.sim_be_up(fmtPct(drop), { q0: fmtInt(q0), q1: fmtInt(Math.ceil(r.breakEvenUnits)) }); }
    else { const need = r.volumeRatio - 1; beq = T.sim_be_down(fmtPct(need), { q0: fmtInt(q0), q1: fmtInt(Math.ceil(r.breakEvenUnits)) }); }
    html += `<div class="beq"><span class="big">${fmtSigned(r.delta, fmtPrice)} ${T.per_unit}</span>${T.sim_delta90(fmtSigned(r.deltaTotal90, fmtMoney))}<br>${beq}</div>`;
    const cv = E.applyShock(META, ctx.cv, { filament: sim.fil / 100, components: sim.comp / 100, energy: sim.energy / 100 });
    html += `<div class="beq" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span>${T.sim_target}</span><input type="number" id="tgtPct" min="5" max="90" step="1" value="${Math.round((P().targetPct || Math.max(0.1, Math.min(0.9, a.contribPct + 0.05))) * 100)}" aria-label="%"><span>%</span><span id="tgtOut" style="flex:1"></span></div>`;
    $("simOut").innerHTML = html;
    const upd = () => { const t = Math.min(0.9, Math.max(0.05, (+$("tgtPct").value || 0) / 100)); const pr = E.suggestPrice(META, p, sim.ch, t, { cv: cv, labor: sim.labor, retRate: sim.ret, pack: sim.pack, price: p.price, listing: sim.listing }); $("tgtOut").innerHTML = pr === pr ? T.sim_target_r(fmtPct(t), `<b>${fmtPrice(pr)}</b>`) : T.sim_target_na; };
    $("tgtPct").oninput = upd; upd();
  }

  /* ------------------------------------------------------------ plan */
  let plan = null;
  function renderPlan() {
    const sh = $("segH"); sh.innerHTML = ""; [7, 14, 28].forEach(v => { const b = h("button", S.plan.H === v ? "on" : "", T.p_h(v)); b.onclick = () => { S.plan.H = v; renderPlan(); syncUrl(); }; sh.appendChild(b); });
    const ss = $("segSL"); ss.innerHTML = ""; [0.8, 0.9, 0.95].forEach(v => { const b = h("button", S.plan.sl === v ? "on" : "", fmtPct(v)); b.onclick = () => { S.plan.sl = v; renderPlan(); syncUrl(); }; ss.appendChild(b); });
    $("inPrinters").value = S.plan.printers; $("inHpd").value = S.plan.hpd; $("inAvail").value = Math.round(S.plan.avail * 100); $("availVal").textContent = fmtPct(S.plan.avail);
    $("swIncoming").classList.toggle("on", S.plan.incoming);
    plan = E.productionPlan(ctx, M, { horizon: S.plan.H, service: S.plan.sl, printers: S.plan.printers, hoursPerDay: S.plan.hpd, availability: S.plan.avail, includeIncoming: S.plan.incoming });
    const t = $("pTiles"); t.innerHTML = "";
    const u = plan.hoursUsed / plan.hoursAvail;
    t.appendChild(h("div", "tile " + (u > 0.95 ? "warn" : ""), `<div class="k">${T.pt_hours}</div><div class="v">${fmtInt(plan.hoursUsed)} <small>${T.hours}</small></div><div class="s">${T.pt_hours_s(fmtInt(plan.hoursUsed), fmtInt(plan.hoursAvail))}</div>`));
    t.appendChild(h("div", "tile", `<div class="k">${T.pt_units}</div><div class="v">${fmtInt(plan.units)}</div><div class="s">${T.pt_units_s(plan.plan.length)}</div>`));
    t.appendChild(h("div", "tile", `<div class="k">${T.pt_capital}</div><div class="v">${fmtMoney(plan.capital)}</div><div class="s">${T.pt_capital_s(fmtMoney(plan.buyCost))}</div>`));
    t.appendChild(h("div", "tile", `<div class="k">${T.pt_protected}</div><div class="v">${fmtMoney(plan.protectedValue)}</div><div class="s">${T.pt_protected_s}</div>`));
    t.appendChild(h("div", "tile " + (plan.atRisk > 0 ? "bad" : ""), `<div class="k">${T.pt_risk}</div><div class="v">${fmtMoney(plan.atRisk)}</div><div class="s">${T.pt_risk_s}</div>`));
    $("pLead").innerHTML = T.p_lead({ printers: S.plan.printers, hpd: S.plan.hpd, H: S.plan.H, units: fmtInt(plan.units), n: plan.plan.length, prot: fmtMoney(plan.protectedValue), buy: fmtMoney(plan.buyCost), fit: plan.skipped.length ? T.p_lead_nofit(plan.skipped.length, fmtMoney(plan.atRisk)) : T.p_lead_fit(fmtPct(u)) });
    $("capTitle").textContent = `${T.pt_hours}: ${fmtInt(plan.hoursUsed)} / ${fmtInt(plan.hoursAvail)} ${T.hours} · ${fmtPct(u)}`;
    $("capNote").textContent = plan.skipped.length ? T.p_nofit(plan.skipped.length) : T.p_fits;
    const bar = $("capBar"); bar.style.width = Math.min(100, u * 100) + "%"; bar.className = u > 0.98 ? "over" : "";
    const tb = $("planTable");
    const hdr = `<thead><tr><th>${T.th_product}</th><th class="r">${T.th_units}</th><th class="r">${T.th_hours}</th><th class="r">${T.th_cover}</th><th class="r">${T.th_risk}</th><th class="r">${T.th_value}</th></tr></thead>`;
    const riskCls = v => v >= 0.5 ? "neg" : v >= 0.2 ? "warn" : "";
    const row = r => { const p = r.m.prod; const lots = r.need / p.lot; const after = r.scheduled === false ? r.pStockoutBefore : r.pStockoutAfter; return `<tr class="row" data-id="${p.id}" tabindex="0" ${S.planFocus === p.id ? 'style="box-shadow:inset 3px 0 0 var(--accent)"' : ""}>
      <td class="c1"><div class="pname"><span class="mini">${IL.render(p, { size: 40, plate: false })}</span><span>${esc(name(p.name))}<small>${esc(prodSub(p))}${r.partial ? ` · <span class="tag warn">${T.p_partial}</span>` : ""}</small></span></div></td>
      <td class="r c2"><span class="qty">${fmtInt(r.need)}</span> <span class="tiny">${fmt1(lots)} ${T.th_lots}</span></td>
      <td class="r c3" data-l="${T.th_hours}">${fmtInt(r.hours)} ${T.hours}</td>
      <td class="r c4" data-l="${T.th_cover}">${T.p_before_after(fmtInt(r.coverBefore), fmtInt(r.coverAfter))} ${T.days}</td>
      <td class="r c5" data-l="${T.th_risk}"><span class="${riskCls(r.pStockoutBefore)}">${fmtPct(r.pStockoutBefore)}</span> <span class="arrow">→</span> <span class="${r.scheduled === false ? riskCls(after) : "pos"}">${fmtPct(after)}</span></td>
      <td class="r c6">${fmtMoney(r.value)} <span class="tiny">${fmtPrice(r.valuePerHour)}/h</span></td></tr>`; };
    let html = hdr + "<tbody>";
    plan.plan.forEach(r => { html += row(r); });
    if (plan.skipped.length) { html += `<tr class="grp"><td colspan="6">${T.p_skipped}</td></tr>`; plan.skipped.forEach(r => { html += row(r); }); }
    tb.innerHTML = html + "</tbody>";
    tb.querySelectorAll("tr.row").forEach(tr => { tr.onclick = () => openSheet(tr.dataset.id, { scroll: "risk" }); tr.onkeydown = ev => { if (ev.key === "Enter") openSheet(tr.dataset.id, { scroll: "risk" }); }; });
    const mats = $("mats"); mats.innerHTML = "";
    plan.materials.forEach(mm => {
      const mat = META.materials[mm.id], unit = mat.unit === "kg" ? T.kg : "u";
      const maxv = Math.max(mm.need, mm.stock, 1e-9);
      mats.appendChild(h("div", "mat", `<div class="k">${esc(name(mat))}<small>${esc(name({ es: { filament: "filamento", component: "componente", packaging: "packaging" }[mat.kind], en: mat.kind }))}</small></div>
        <div class="bar2"><i class="need" style="width:${(mm.need / maxv * 100).toFixed(1)}%"></i><i style="width:${(Math.min(mm.stock, mm.need) / maxv * 100).toFixed(1)}%"></i></div>
        <div class="s"><span>${T.m_need} <b>${fmt1(mm.need)} ${unit}</b></span><span>${T.m_stock} <b>${fmt1(mm.stock)} ${unit}</b></span><span class="${mm.buy > 0 ? "buy" : ""}">${T.m_buy} <b>${fmt1(mm.buy)} ${unit}</b></span><span>${T.m_cost} <b>${fmtMoney(mm.cost)}</b></span></div>`));
    });
  }

  /* ------------------------------------------------------------ supuestos */
  function renderAssume() {
    const g = $("asGrid"); g.innerHTML = "";
    const D = META.defaults;
    const val = k => S.assume[k] !== undefined ? S.assume[k] : (k === "fixed_costs_month" ? META.fixed_costs_month : D[k]);
    const gh = h("div", "f th"); gh.style.gridColumn = "1 / -1"; gh.innerHTML = `<label>${T.as_win_h}</label><span class="tiny">${T.as_win_s}</span>`; g.appendChild(gh);
    const num = (k, label, unit, scale, step, min, max) => {
      const d = h("div", "f"); d.innerHTML = `<label>${label}</label>`; const row = h("div", "row"); const i = h("input"); i.type = "number"; i.step = step; i.min = min; i.max = max; i.value = Math.round(val(k) * scale * 1000) / 1000; i.setAttribute("aria-label", label);
      i.onchange = () => { const v = (+i.value) / scale; if (!(v >= min / scale) || !(v <= max / scale)) { i.value = Math.round(val(k) * scale * 1000) / 1000; return; } S.assume[k] = v; afterAssume(); }; row.appendChild(i); row.appendChild(h("span", "", unit)); d.appendChild(row); g.appendChild(d);
    };
    num("window_days", T.as_window, T.as_days, 1, 7, 14, 180);
    num("growth_days", T.as_growth, T.as_days, 1, 7, 14, 90);
    num("exposure_days", T.as_exposure, T.as_days, 1, 1, 7, 90);
    const lw = h("div", "f"); lw.innerHTML = `<label>${T.as_labor}</label>`; const row = h("div", "swrow"); const sw = h("button", "switch" + (val("labor") ? " on" : ""), "<i></i>"); sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", T.as_labor); sw.setAttribute("aria-checked", String(!!val("labor"))); sw.onclick = () => { S.assume.labor = !val("labor"); afterAssume(); }; row.appendChild(sw); lw.appendChild(row); g.appendChild(lw);
    num("fixed_costs_month", T.as_fixed, "$", 1, 10000, 0, 1e9);
    num("prep_days", T.as_prep, T.as_days, 1, 1, 0, 30);
    num("batch_share", T.as_share, T.as_pct, 100, 5, 5, 100);
    const th = h("div", "f th"); th.style.gridColumn = "1 / -1"; th.innerHTML = `<label>${T.as_th}</label><span class="tiny">${T.as_th_s}</span>`; g.appendChild(th);
    num("th_erosion_pts", T.as_th_erosion, T.as_pct, 100, 1, 1, 50);
    num("th_price_age_days", T.as_th_age, T.as_days, 1, 10, 30, 400);
    num("th_squeeze", T.as_th_squeeze, T.as_pct, 100, 5, 10, 90);
    num("th_risk", T.as_th_risk, T.as_pct, 100, 5, 5, 95);
    num("th_dead_cover", T.as_th_dead, T.as_days, 1, 10, 60, 720);
    num("th_return_rate", T.as_th_ret, T.as_pct, 100, 1, 1, 50);
    num("th_util", T.as_th_util, T.as_pct, 100, 5, 30, 100);
    num("min_amount", T.as_min, "$", 1, 5000, 0, 1e8);
  }
  function afterAssume() { compute(); renderAssume(); renderRadar(); renderCatalog(); renderPlan(); if ($("sheet").open && S.product) renderSheet(); syncUrl(); }

  /* ------------------------------------------------------------ csv */
  function downloadCsv(c) {
    const q = v => { const s = v === null || v === undefined ? "" : String(v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const txt = "﻿" + [c.header].concat(c.rows).map(r => r.map(q).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" })); a.download = c.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }
  const CSV = {
    opps: () => ({ name: "margin-radar-oportunidades.csv", header: T.csv_cols_opps, rows: O.list.map(o => [o.rule, name(o.m.prod.name), o.m.prod.sku, o.m.prod.line, o.kind, o.amount === null ? "" : Math.round(o.amount), actionLabel(o), o.action.price || "", evidence(o).join(" | ")]) }),
    catalog: () => ({ name: "margin-radar-catalogo.csv", header: ["sku", "producto", "linea", "familia", "precio", "canal_principal", "unidades_pedidas_90d", "unidades_netas_90d", "facturacion_90d_est_precios_vigentes", "contribucion_unitaria", "margen_pct", "contribucion_por_hora", "contribucion_90d_est_precios_vigentes", "contribucion_90d_historica", "facturacion_neta_90d_historica", "crecimiento", "stock_total", "cobertura_dias", "p_faltante", "dias_sin_stock_90d", "tasa_devoluciones"],
      rows: M.map(m => [m.prod.sku, name(m.prod.name), m.prod.line, m.prod.fam, m.prod.price, m.main, m.units90, m.units90net, Math.round(m.rev90est), Math.round(m.e.contrib), +(m.contribPct).toFixed(4), Math.round(m.contribPerHour || 0), Math.round(m.contrib90est), Math.round(m.hist90.contrib), Math.round(m.hist90.revenue), +(m.growth).toFixed(4), m.stockTotal, isFinite(m.coverDays) ? Math.round(m.coverDays) : "", +(m.risk ? m.risk.pStockout : 0).toFixed(4), m.stockoutDays90, +(m.retRate).toFixed(4)]) }),
    plan: () => ({ name: "margin-radar-plan.csv", header: ["sku", "producto", "programado", "unidades", "lotes", "horas", "gramos", "material", "stock_disponible", "cobertura_antes", "cobertura_despues", "p_faltante_antes", "p_faltante_despues", "contribucion_protegida"],
      rows: plan.plan.concat(plan.skipped).map(r => [r.m.prod.sku, name(r.m.prod.name), r.scheduled === false ? 0 : 1, r.need, +(r.need / r.m.prod.lot).toFixed(2), +r.hours.toFixed(1), Math.round(r.grams), r.m.prod.material, r.available, Math.round(r.coverBefore), Math.round(r.coverAfter), +r.pStockoutBefore.toFixed(4), +r.pStockoutAfter.toFixed(4), Math.round(r.value)]) }),
    mat: () => ({ name: "margin-radar-materiales.csv", header: ["material", "tipo", "unidad", "necesidad", "stock", "comprar", "precio_unitario", "costo"],
      rows: plan.materials.map(mm => [name(META.materials[mm.id]), mm.kind, META.materials[mm.id].unit, +mm.need.toFixed(2), +mm.stock.toFixed(2), +mm.buy.toFixed(2), mm.price, Math.round(mm.cost)]) }),
  };
  const csvOpps = () => downloadCsv(CSV.opps()), csvCatalog = () => downloadCsv(CSV.catalog()), csvPlan = () => downloadCsv(CSV.plan()), csvMat = () => downloadCsv(CSV.mat());

  /* ------------------------------------------------------------ navegación y eventos */
  function setView(v) {
    S.view = v;
    document.querySelectorAll(".view").forEach(e => e.classList.toggle("on", e.id === "view-" + v));
    document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.view === v));
    if (v === "plan") renderPlan();
    if (v === "catalog") renderCatalog();
    syncUrl();
    window.scrollTo({ top: 0 });
  }
  function renderAll() { applyTexts(); renderRadar(); renderCatalog(); renderPlan(); renderAssume(); if ($("sheet").open && S.product) renderSheet(); }

  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => setView(b.dataset.view));
  const CFG = Base.settings({ button: $("cfgBtn"), lang: S.lang, theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light", onLang: l => { S.lang = l; renderAll(); syncUrl(); }, onTheme: () => syncUrl() });
  $("aboutBtn").onclick = () => $("about").showModal();
  $("aboutClose").onclick = () => $("about").close();
  $("assumeBtn").onclick = () => $("assume").showModal();
  $("asClose").onclick = () => $("assume").close();
  $("asReset").onclick = () => { S.assume = {}; afterAssume(); };
  $("csvOpps").onclick = csvOpps; $("csvCatalog").onclick = csvCatalog; $("csvPlan").onclick = csvPlan; $("csvMat").onclick = csvMat;
  $("search").oninput = () => { S.q = $("search").value; renderGrid(); syncUrl(); };
  $("inPrinters").onchange = () => { const v = Math.max(1, Math.min(20, Math.round(+$("inPrinters").value || 1))); S.plan.printers = v; renderPlan(); syncUrl(); };
  $("inHpd").onchange = () => { const v = Math.max(1, Math.min(24, Math.round(+$("inHpd").value || 1))); S.plan.hpd = v; renderPlan(); syncUrl(); };
  $("inAvail").oninput = () => { S.plan.avail = (+$("inAvail").value) / 100; renderPlan(); syncUrl(); };
  $("swIncoming").onclick = () => { S.plan.incoming = !S.plan.incoming; renderPlan(); syncUrl(); };
  $("sheet").addEventListener("close", () => { if (S.product) { S.product = null; syncUrl(); document.querySelectorAll(".bub.sel").forEach(c => c.classList.remove("sel")); } });
  $("sheet").addEventListener("click", ev => { if (ev.target === $("sheet")) closeSheet(); });
  $("about").addEventListener("click", ev => { if (ev.target === $("about")) $("about").close(); });
  $("assume").addEventListener("click", ev => { if (ev.target === $("assume")) $("assume").close(); });
  let resizeT; window.addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (S.view === "catalog") renderMap(visibleM()); if ($("sheet").open) renderSheetCharts(); }, 150); });
  Base.tooltips();

  /* ------------------------------------------------------------ arranque */
  compute();
  renderAll();
  setView(S.view);
  if (S.product) openSheet(S.product);
  if (S.about) $("about").showModal();
  window.MR_APP = { state: S, ctx: () => ctx, metrics: () => M, opps: () => O, summary: () => SUM, plan: () => plan, openSheet: openSheet, setView: setView, compute: compute, csv: CSV };
})();
