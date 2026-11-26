/* Margin Radar · motor de cálculo en el navegador.
   Economía unitaria por canal, demanda y riesgo de faltante, reglas de oportunidades, simulador y plan de fabricación.
   Espejo de pipeline/econ.py en lo que se valida (pipeline/test_engine.html). Sin dependencias. */
(function (root) {
  "use strict";

  /* ------------------------------------------------------------ binomial negativa: media mu, var = mu + phi*mu^2 */
  const PHI_MIN = 1e-6;
  function nbTable(mu, phi, qmax, maxK) {
    mu = Math.max(mu, 1e-9); phi = Math.max(phi, PHI_MIN);
    qmax = qmax || 0.99995; maxK = maxK || 20000;
    const n = 1 / phi, p = n / (n + mu), q1 = 1 - p;
    let pk = Math.exp(n * Math.log(p));
    const pmf = [pk], cdf = [pk];
    let c = pk, k = 0;
    while (c < qmax && k < maxK) { pk = pk * (k + n) / (k + 1) * q1; k++; c += pk; pmf.push(pk); cdf.push(Math.min(c, 1)); }
    return { pmf: pmf, cdf: cdf, mu: mu, phi: phi };
  }
  function ppfFromTable(tab, q) {
    const cdf = tab.cdf; let lo = 0, hi = cdf.length - 1;
    if (cdf[hi] < q) return hi;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] >= q) hi = m; else lo = m + 1; }
    return lo;
  }
  function cdfAt(tab, k) { if (k < 0) return 0; return tab.cdf[Math.min(k, tab.cdf.length - 1)]; }
  function expectedShortage(tab, Q) {
    if (Q <= 0) return tab.mu;
    const pmf = tab.pmf; let sdp = 0, sp = 0; const top = Math.min(Q, pmf.length - 1);
    for (let d = 0; d <= top; d++) { sdp += d * pmf[d]; sp += pmf[d]; }
    return Math.max(0, tab.mu - sdp - Q * (1 - sp));
  }

  /* ------------------------------------------------------------ fechas y costos */
  function monthIndex(meta, iso) {
    const m = iso.slice(0, 7), months = meta.months;
    if (m < months[0]) return 0;
    if (m > months[months.length - 1]) return months.length - 1;
    const i = months.indexOf(m); return i < 0 ? months.length - 1 : i;
  }
  function costVector(meta, iso, shock) {
    const mi = monthIndex(meta, iso), mat = {};
    Object.keys(meta.materials).forEach(k => { mat[k] = meta.materials[k].hist[mi]; });
    const cv = { mat: mat, energy: meta.energy_kwh.hist[mi], labor: meta.labor_hour.hist[mi], month: mi };
    return shock ? applyShock(meta, cv, shock) : cv;
  }
  // shock: {filament: +0.2, components: +0.1, packaging: 0, energy: 0, labor: 0} (fracciones)
  function applyShock(meta, cv, shock) {
    const mat = {};
    Object.keys(cv.mat).forEach(k => { const kind = meta.materials[k].kind; const f = shock[kind === "filament" ? "filament" : kind === "component" ? "components" : "packaging"] || 0; mat[k] = cv.mat[k] * (1 + f); });
    return { mat: mat, energy: cv.energy * (1 + (shock.energy || 0)), labor: cv.labor * (1 + (shock.labor || 0)), month: cv.month };
  }
  function unitCost(meta, prod, cv, labor) {
    const fil = prod.grams / 1000 * cv.mat[prod.material];
    let comp = 0; Object.keys(prod.comps).forEach(k => { comp += prod.comps[k] * cv.mat[k]; });
    const pack = cv.mat[prod.pack];
    const energy = prod.hours * meta.printers.kw * cv.energy;
    const lab = labor ? prod.labor_min / 60 * cv.labor : 0;
    return { filament: fil, components: comp, packaging: pack, energy: energy, labor: lab, materials: fil + comp + pack, total: fil + comp + pack + energy + lab };
  }
  function priceAt(prod, iso) {
    let pr = prod.price_hist[0][1];
    for (let i = 0; i < prod.price_hist.length; i++) if (prod.price_hist[i][0] <= iso) pr = prod.price_hist[i][1];
    return pr;
  }
  function lastPriceChange(prod) { return prod.price_hist[prod.price_hist.length - 1][0]; }

  /* ------------------------------------------------------------ términos del canal y economía unitaria
     price: precio por pieza; pack: piezas por venta (1 = unidad suelta). Comisión fija y envío se pagan por venta. */
  function channelTerms(meta, ch, prod, price, pack, listing) {
    const c = meta.channels[ch]; pack = pack || 1; listing = listing || prod.listing;
    const pp = price * pack, feePct = c.fee_pct[listing];
    let fixed = 0;
    for (let i = 0; i < c.fixed_tiers.length; i++) { const t = c.fixed_tiers[i]; if (pp >= t[0] && (t[1] === null || pp < t[1])) { fixed = t[2]; break; } }
    const sellerShips = pp >= c.free_ship_threshold;
    const ship = sellerShips ? c.ship_cost[prod.weight] : 0;
    const ful = (prod.full && ch === "mkt") ? c.fulfillment_fee : 0;
    return { feePct: feePct, feePctAmt: feePct * price, fixed: fixed / pack, fixedSale: fixed, ship: ship / pack, shipSale: ship, sellerShips: sellerShips, fulfillment: ful, threshold: c.free_ship_threshold, tiers: c.fixed_tiers };
  }
  // o: {price, cv, labor, retRate, pack, listing}
  function unitEconomics(meta, prod, ch, o) {
    const price = o.price, pack = o.pack || 1;
    const t = channelTerms(meta, ch, prod, price, pack, o.listing);
    const uc = unitCost(meta, prod, o.cv, o.labor);
    const c = meta.channels[ch];
    const net = price - t.feePctAmt - t.fixed - t.ship - t.fulfillment;
    const gross = net - uc.total;
    const retCost = t.shipSale + c.ship_cost[prod.weight] + (1 - c.return_recovery) * uc.total;    // envío de ida pagado + vuelta + pieza perdida si no vuelve apta
    const r = o.retRate || 0;
    const returns = r * (gross + retCost);
    const contrib = gross - returns;
    return { ch: ch, price: price, pack: pack, feePct: t.feePct, feePctAmt: t.feePctAmt, fixed: t.fixed, ship: t.ship, sellerShips: t.sellerShips, fulfillment: t.fulfillment,
             channelCosts: t.feePctAmt + t.fixed + t.ship + t.fulfillment, net: net,
             filament: uc.filament, components: uc.components, packaging: uc.packaging, energy: uc.energy, labor: uc.labor, materials: uc.materials, cost: uc.total,
             retRate: r, returns: returns, retCost: retCost, gross: gross, contrib: contrib, contribPct: price ? contrib / price : 0,
             contribPerHour: prod.hours ? contrib / prod.hours : null, hours: prod.hours };
  }
  // precio que lleva la contribución al porcentaje objetivo; NaN si no se alcanza con menos de 6 veces el precio actual
  // precios por pieza donde cambia la economía del canal: tramos de costo fijo y umbral de envío gratis (según el pack)
  function priceBreakpoints(meta, ch, pack) {
    const c = meta.channels[ch]; pack = pack || 1; const b = [];
    c.fixed_tiers.forEach(t => { if (t[0] > 0) b.push(t[0] / pack); });
    b.push(c.free_ship_threshold / pack);
    return b.filter((v, i, a) => v > 0 && a.indexOf(v) === i).sort((x, y) => x - y);
  }
  // menor precio que alcanza el margen objetivo. Dentro de un tramo el margen crece con el precio; al cruzar un tramo aparece
  // un costo y el margen cae, así que se recorren los tramos de menor a mayor y se devuelve el primero factible. NaN si ninguno.
  function priceForMargin(meta, prod, ch, target, o) {
    const pct = p => unitEconomics(meta, prod, ch, Object.assign({}, o, { price: p })).contribPct;
    const top = Math.max(6 * (o.price || 1), 1000);
    const segs = []; let lo = 1;
    priceBreakpoints(meta, ch, o.pack).filter(b => b < top).forEach(b => { segs.push([lo, b]); lo = b; });
    segs.push([lo, top]);
    for (let k = 0; k < segs.length; k++) {
      const a = segs[k][0], hiP = Math.max(a, segs[k][1] - 1e-6);      // justo por debajo del límite del tramo
      if (pct(hiP) < target) continue;
      if (pct(a) >= target) return a;
      let l = a, h = hiP;
      for (let i = 0; i < 60; i++) { const mid = (l + h) / 2; if (pct(mid) >= target) h = mid; else l = mid; }
      return h;
    }
    return NaN;
  }
  function roundPrice(x) { return x >= 10000 ? Math.round(x / 100) * 100 : Math.round(x / 50) * 50; }
  function roundUp(x) { const u = x >= 10000 ? 100 : 50; return Math.ceil(x / u) * u; }
  // precio comercial sugerido: el menor precio redondeado (a 100 o 50) que mantiene el objetivo; si redondear cruza un tramo,
  // el precio "al límite" del tramo (p. ej. 29.999) es candidato
  function suggestPrice(meta, prod, ch, target, o) {
    const p = priceForMargin(meta, prod, ch, target, o);
    if (p !== p) return NaN;
    const pct = x => unitEconomics(meta, prod, ch, Object.assign({}, o, { price: x })).contribPct;
    const cands = [roundPrice(p), roundUp(p)];           // redondeo comercial; el entero exacto sólo como último recurso
    priceBreakpoints(meta, ch, o.pack).forEach(b => { const edge = Math.ceil(b) - 1; if (edge >= p) cands.push(edge); });
    const ok = cands.filter(x => x >= p - 1e-9 && pct(x) >= target - 1e-12).sort((x, y) => x - y);
    return ok.length ? ok[0] : Math.ceil(p);
  }

  /* ------------------------------------------------------------ demanda observada, disponibilidad y dispersión */
  function demandStats(sales, pi, ch, win, end) {
    const units = sales.units[pi][ch], avail = sales.avail[pi][ch], n = units.length;
    end = (end === undefined || end === null) ? n : end;
    const a = Math.max(0, end - win), b = end, days = b - a;
    let sold = 0, availDays = 0;
    for (let i = a; i < b; i++) { sold += units[i]; availDays += avail[i]; }
    const rate = availDays >= 7 ? sold / availDays : sold / Math.max(days, 1);
    const stockoutDays = days - availDays;
    const weeks = [];
    for (let k = b - 7; k >= a; k -= 7) {
      let av = 0, u = 0; for (let j = k; j < k + 7; j++) { av += avail[j]; u += units[j]; }
      if (av === 7) weeks.push(u);
    }
    let phi = 0;
    if (weeks.length >= 4) {
      const m = weeks.reduce((s, v) => s + v, 0) / weeks.length;
      const v = weeks.reduce((s, x) => s + (x - m) * (x - m), 0) / (weeks.length - 1);
      if (m > 0) phi = Math.max(0, (v - m) / (m * m));
    }
    return { units: sold, days: days, availDays: availDays, rate: rate, stockoutDays: stockoutDays, lostEst: rate * stockoutDays, phi: phi, weeks: weeks };
  }
  function sumRange(arr, a, b) { let s = 0; for (let i = Math.max(0, a); i < Math.min(arr.length, b); i++) s += arr[i]; return s; }

  /* ------------------------------------------------------------ contexto */
  function buildContext(meta, products, sales, stock, ops, params) {
    const P = Object.assign({}, meta.defaults, params || {});
    const n = sales.dates.length;
    const byId = {}; products.forEach((p, i) => { byId[p.id] = i; });
    const cv = costVector(meta, meta.ref_date);
    // utilización reciente (4 semanas completas)
    const uw = ops.util_week.slice(-4);
    const util4 = uw.length ? uw.reduce((s, w) => s + w.util, 0) / uw.length : 0;
    const hoursByProduct90 = new Float64Array(products.length);
    ops.batches.forEach(b => { if (b.start >= sales.dates[Math.max(0, n - 90)]) hoursByProduct90[byId[b.product]] += b.hours; });
    return { meta: meta, products: products, sales: sales, stock: stock, ops: ops, P: P, n: n, byId: byId, cv: cv, util4: util4, hoursByProduct90: hoursByProduct90, dates: sales.dates };
  }

  /* ------------------------------------------------------------ métricas por producto (lo que usan el radar, el mapa y la ficha) */
  function mainChannel(prod) { return prod.channels.indexOf("mkt") >= 0 ? "mkt" : "web"; }
  function chIdx(ch) { return ch === "mkt" ? 0 : 1; }
  // pools de stock: de dónde se sirve cada canal
  function pools(ctx, pi) {
    const prod = ctx.products[pi], st = ctx.stock.products[pi];
    const out = [];
    if (prod.full) {
      out.push({ id: "full", channels: ["mkt"], stock: st.full, incoming: st.transit, inbound: ctx.meta.channels.mkt.inbound_days });
      if (prod.channels.indexOf("web") >= 0) out.push({ id: "own", channels: ["web"], stock: st.own, incoming: st.wip, inbound: 0 });
    } else {
      out.push({ id: "own", channels: prod.channels.slice(), stock: st.own, incoming: st.wip, inbound: 0 });
    }
    return out;
  }
  function batchDays(ctx, prod, units) {
    const hrs = units * prod.hours;
    return ctx.P.prep_days + Math.ceil(hrs / (ctx.meta.cap_day * ctx.P.batch_share));
  }
  function productMetrics(ctx, pi) {
    const prod = ctx.products[pi], P = ctx.P, meta = ctx.meta, sales = ctx.sales, n = ctx.n;
    const dsCh = {}, ds90 = {}, g = {};
    let units90 = 0, units90net = 0, rev90est = 0, lost90 = 0, stockoutDays90 = 0, rate = 0, contrib90est = 0, ret90 = 0, phiMax = 0;
    let rateNow = 0, ratePrev = 0;
    const retRate = (function () { let u = 0, r = 0; prod.channels.forEach(ch => { const c = chIdx(ch); u += sumRange(sales.units[pi][c], n - 90, n); r += sumRange(sales.returns[pi][c], n - 90, n); }); return { u: u, r: r, rate: u ? r / u : 0 }; })();
    const econ = {};
    prod.channels.forEach(ch => {
      const c = chIdx(ch);
      dsCh[ch] = demandStats(sales, pi, c, P.window_days);
      ds90[ch] = demandStats(sales, pi, c, 90);
      const now = demandStats(sales, pi, c, P.growth_days), prev = demandStats(sales, pi, c, P.growth_days, n - P.growth_days);
      rateNow += now.rate; ratePrev += prev.rate;
      econ[ch] = unitEconomics(meta, prod, ch, { price: prod.price, cv: ctx.cv, labor: P.labor, retRate: retRate.rate, pack: 1 });
      const u = ds90[ch].units, r = sumRange(sales.returns[pi][c], n - 90, n);
      // estimación a precios y costos vigentes: unidades pedidas (brutas) × contribución por unidad pedida, que ya descuenta
      // las devoluciones esperadas a la tasa observada. Nunca se multiplican unidades netas por esa contribución.
      units90 += u; ret90 += r; units90net += u - r;
      rev90est += u * prod.price; contrib90est += u * econ[ch].contrib;
      lost90 += ds90[ch].lostEst; stockoutDays90 = Math.max(stockoutDays90, ds90[ch].stockoutDays);
      rate += dsCh[ch].rate; phiMax = Math.max(phiMax, dsCh[ch].phi);
    });
    const main = mainChannel(prod);
    const e = econ[main];
    const growth = ratePrev > 0 ? rateNow / ratePrev - 1 : (rateNow > 0 ? 1 : 0);
    // riesgo por pool
    const pl = pools(ctx, pi).map(pool => {
      let r = 0, phi = 0; pool.channels.forEach(ch => { r += dsCh[ch].rate; phi = Math.max(phi, dsCh[ch].phi); });
      const L = batchDays(ctx, prod, prod.lot) + pool.inbound;
      const avail = pool.stock + pool.incoming;
      const tabL = nbTable(Math.max(r * L, 1e-6), phi), tabX = nbTable(Math.max(r * P.exposure_days, 1e-6), phi);
      return { id: pool.id, channels: pool.channels, stock: pool.stock, incoming: pool.incoming, rate: r, phi: phi, L: L,
               coverDays: r > 0 ? avail / r : Infinity, pStockout: r > 0 ? 1 - cdfAt(tabL, avail) : 0,
               shortL: r > 0 ? expectedShortage(tabL, avail) : 0, shortX: r > 0 ? expectedShortage(tabX, avail) : 0 };
    });
    const worst = pl.reduce((w, p) => (w === null || p.pStockout > w.pStockout) ? p : w, null);
    const st = ctx.stock.products[pi];
    const stockTotal = st.own + st.full, incoming = st.transit + st.wip;
    const coverDays = rate > 0 ? (stockTotal + incoming) / rate : Infinity;
    const uc = unitCost(meta, prod, ctx.cv, false);
    const hist90 = historical(ctx, pi, 90), hist30 = historical(ctx, pi, 30);
    return { pi: pi, id: prod.id, prod: prod, main: main, econ: econ, e: e, ds: dsCh, ds90: ds90, rate: rate, rateNow: rateNow, ratePrev: ratePrev, growth: growth,
             units90: units90, units90gross: units90, units90net: units90net, rev90est: rev90est, contrib90est: contrib90est, contribPct: rev90est > 0 ? contrib90est / rev90est : e.contribPct,
             hist90: hist90, hist30: hist30,
             contribPerHour: e.contribPerHour, lost90: lost90, lostContrib90: lost90 * e.contrib, stockoutDays90: stockoutDays90, ret90: ret90, retRate: retRate.rate,
             pools: pl, risk: worst, stockTotal: stockTotal, incoming: incoming, coverDays: coverDays, capital: stockTotal * uc.total,
             hours90: ctx.hoursByProduct90[pi], phi: phiMax, priceAge: daysBetween(lastPriceChange(prod), meta.ref_date) };
  }
  /* resultado histórico de una ventana: cada venta valuada al precio del día (incluida la promoción) y a los costos del mes;
     las devoluciones reales anulan la venta y pagan envíos y pieza perdida. No usa devoluciones esperadas. La devolución se
     valúa al precio y costo del día en que vuelve (aproximación: la fecha de venta original no está en el contrato). */
  function historical(ctx, pi, days) {
    const meta = ctx.meta, prod = ctx.products[pi], sales = ctx.sales, n = ctx.n, P = ctx.P;
    const promo = {}; (sales.promo[pi] || []).forEach(x => { promo[x[0]] = x[1]; });
    const cache = {};
    let revenue = 0, contrib = 0, returnsCost = 0, units = 0, returns = 0;
    for (let i = Math.max(0, n - days); i < n; i++) {
      const iso = sales.dates[i];
      const price = promo[i] !== undefined ? promo[i] : priceAt(prod, iso);
      for (let k = 0; k < prod.channels.length; k++) {
        const ch = prod.channels[k], c = chIdx(ch), u = sales.units[pi][c][i], r = sales.returns[pi][c][i];
        if (!u && !r) continue;
        const key = iso.slice(0, 7) + "|" + price + "|" + ch;
        let e = cache[key]; if (!e) e = cache[key] = unitEconomics(meta, prod, ch, { price: price, cv: costVector(meta, iso), labor: P.labor, retRate: 0, pack: 1 });
        units += u; returns += r;
        revenue += (u - r) * price;
        contrib += u * e.contrib - r * (e.contrib + e.retCost);
        returnsCost += r * e.retCost;
      }
    }
    return { days: days, units: units, returns: returns, revenue: revenue, contrib: contrib, returnsCost: returnsCost };
  }
  function daysBetween(a, b) { return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000); }
  function allMetrics(ctx) { return ctx.products.map((p, i) => productMetrics(ctx, i)); }
  function median(arr) { const s = arr.filter(v => v === v && v !== null && isFinite(v)).sort((a, b) => a - b); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function quantile(arr, q) { const s = arr.filter(v => v === v && v !== null && isFinite(v)).sort((a, b) => a - b); if (!s.length) return NaN; const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos); return s[lo] + (s[hi] - s[lo]) * (pos - lo); }

  /* ------------------------------------------------------------ oportunidades
     Cada una: {rule, pi, amount, kind: 'estimated'|'observed'|'capital', ev: [{k, v}], action: {type, ...}, score} */
  function opportunities(ctx, M) {
    const P = ctx.P, meta = ctx.meta;
    const active = M.filter(m => m.units90gross >= P.min_units_90);
    const medPct = median(active.map(m => m.contribPct)), p25Pct = quantile(active.map(m => m.contribPct), 0.25);
    const medPH = median(active.map(m => m.contribPerHour)), p25PH = quantile(active.map(m => m.contribPerHour), 0.25);
    const medRet = median(active.map(m => m.retRate));
    const unitsQ75 = quantile(active.map(m => m.units90), 0.75);
    const hoursTotal90 = M.reduce((s, m) => s + m.hours90, 0);
    const out = [];
    M.forEach(m => {
      const prod = m.prod, e = m.e, ch = m.main;
      const ops = [];
      // 1. margen erosionado: precio sin cambios y costos que subieron
      if (m.priceAge >= P.th_price_age_days && m.units90gross >= P.min_units_90) {
        const d0 = lastPriceChange(prod), cv0 = costVector(meta, d0);
        const e0 = unitEconomics(meta, prod, ch, { price: prod.price, cv: cv0, labor: P.labor, retRate: m.retRate, pack: 1 });
        const drop = e0.contribPct - e.contribPct;
        if (drop >= P.th_erosion_pts) {
          const costUp = e.cost / e0.cost - 1;
          const pr = suggestPrice(meta, prod, ch, e0.contribPct, { cv: ctx.cv, labor: P.labor, retRate: m.retRate, pack: 1, price: prod.price });
          ops.push({ rule: "erosion", amount: drop * m.rev90est, kind: "estimated",
                     ev: { since: d0, days: m.priceAge, costUp: costUp, pctThen: e0.contribPct, pctNow: e.contribPct, contribThen: e0.contrib, contribNow: e.contrib, units90: m.units90, costThen: e0.cost, costNow: e.cost },
                     action: pr === pr ? { type: "sim", ch: ch, targetPct: e0.contribPct, price: pr } : { type: "sim", ch: ch } });
        }
      }
      // 2. comisión y envío se comen el producto: evaluar pack x2
      if (prod.channels.indexOf("mkt") >= 0 && m.units90gross >= P.min_units_90) {
        const em = m.econ.mkt, share = em.channelCosts / prod.price;
        if (share >= P.th_squeeze) {
          const e2 = unitEconomics(meta, prod, "mkt", { price: prod.price, cv: ctx.cv, labor: P.labor, retRate: m.retRate, pack: 2 });
          const gain = e2.contrib - em.contrib;
          const u = m.ds90.mkt.units;
          if (gain >= P.th_pack_gain * prod.price) {
            ops.push({ rule: "squeeze", amount: gain * u, kind: "estimated", ev: { share: share, fee: em.feePctAmt, fixed: em.fixed, ship: em.ship, contrib1: em.contrib, contrib2: e2.contrib, gain: gain, unitsMkt90: u, threshold: meta.channels.mkt.free_ship_threshold, sellerShips: em.sellerShips },
                       action: { type: "sim", ch: "mkt", pack: 2 } });
          }
        }
      }
      // 3. volumen sin plata: mucho volumen, margen bajo
      if (m.units90 >= unitsQ75 && m.contribPct < Math.min(P.th_low_margin, p25Pct) && !ops.some(o => o.rule === "erosion")) {
        const pr = suggestPrice(meta, prod, ch, medPct, { cv: ctx.cv, labor: P.labor, retRate: m.retRate, pack: 1, price: prod.price });
        ops.push({ rule: "volume", amount: Math.max(0, medPct - m.contribPct) * m.rev90est, kind: "estimated", ev: { units90: m.units90, pct: m.contribPct, medPct: medPct, perHour: m.contribPerHour, medPH: medPH, retRate: m.retRate },
                   action: pr === pr ? { type: "sim", ch: ch, targetPct: medPct, price: pr } : { type: "sim", ch: ch } });
      }
      // 4. disponibilidad: faltantes recientes o riesgo próximo
      if (m.risk && e.contrib > 0 && (m.stockoutDays90 >= P.th_stockout_days || m.risk.pStockout >= P.th_risk) && m.risk.shortX * e.contrib >= P.min_amount) {
        const exposure = m.risk.shortX * e.contrib;
        ops.push({ rule: "availability", amount: exposure, kind: "estimated", ev: { stockoutDays90: m.stockoutDays90, lost90: m.lost90, lostContrib90: m.lostContrib90, p: m.risk.pStockout, L: m.risk.L, stock: m.risk.stock, incoming: m.risk.incoming, pool: m.risk.id, coverDays: m.risk.coverDays, shortL: m.risk.shortL, shortX: m.risk.shortX, growth: m.growth },
                   action: { type: "plan" } });
      }
      // 5. capital dormido
      const rate90 = Object.keys(m.ds90).reduce((s, ch) => s + m.ds90[ch].rate, 0);
      const cover90 = rate90 > 0 ? (m.stockTotal + m.incoming) / rate90 : Infinity;
      if (m.stockTotal >= 5 && cover90 >= P.th_dead_cover && m.coverDays >= P.th_dead_cover) {
        const excess = Math.max(0, m.stockTotal - 90 * Math.max(m.rate, rate90));
        const uc = unitCost(meta, prod, ctx.cv, false);
        ops.push({ rule: "dead", amount: excess * uc.total, kind: "capital", ev: { stock: m.stockTotal, coverDays: m.coverDays, rate: m.rate, excess: excess, unitCost: uc.total, capital: m.capital }, action: { type: "pause" } });
      }
      // 6. devoluciones que cuestan
      if (m.ret90 >= 3 && m.retRate >= Math.max(P.th_return_rate, 2 * medRet)) {
        const cost = m.hist90.returnsCost;                 // observado: envíos y piezas perdidas de las devoluciones reales, a tarifas de cada día
        ops.push({ rule: "returns", amount: cost, kind: "observed", ev: { ret90: m.ret90, rate: m.retRate, medRet: medRet, retCost: e.retCost, units90: m.units90gross, perUnit: e.returns },
                   action: { type: "sim", ch: ch, retRate: medRet } });
      }
      // 7. horas de máquina mal usadas (sólo si la capacidad está exigida)
      if (ctx.util4 >= P.th_util && m.contribPerHour !== null && m.contribPerHour < p25PH && hoursTotal90 > 0 && m.hours90 / hoursTotal90 >= P.th_hours_share) {
        const gap = Math.max(0, p25PH - m.contribPerHour);
        // precio que llevaría la contribución por hora al cuartil inferior del catálogo (si es alcanzable sin más que duplicar el precio)
        const targetPct = (p25PH * prod.hours) / prod.price;
        const pr = targetPct < 0.85 ? suggestPrice(meta, prod, ch, Math.max(0.05, targetPct), { cv: ctx.cv, labor: P.labor, retRate: m.retRate, pack: 1, price: prod.price }) : NaN;
        const hours30 = m.hours90 / 3;
        ops.push({ rule: "machine", amount: null, score: gap * hours30, kind: "diagnostic", ev: { perHour: m.contribPerHour, medPH: medPH, p25PH: p25PH, hours90: m.hours90, share: m.hours90 / hoursTotal90, util4: ctx.util4, gap: gap, hours30: hours30 },
                   action: (pr === pr && pr <= 2 * prod.price) ? { type: "sim", ch: ch, price: pr, targetPH: p25PH } : { type: "review" } });
      }
      ops.forEach(o => { if (o.score === undefined) o.score = o.amount; });
      ops.sort((a, b) => b.score - a.score);
      ops.slice(0, P.max_per_product || 3).forEach(o => { if (o.amount !== null && o.amount < P.min_amount) return; o.pi = m.pi; o.m = m; out.push(o); });
    });
    out.sort((a, b) => b.score - a.score);
    out.forEach((o, i) => { o.idx = i; });
    return { list: out, medPct: medPct, medPH: medPH, p25PH: p25PH, medRet: medRet, unitsQ75: unitsQ75 };
  }
  // totales sin superposición: cada producto cuenta una vez por tipo de monto, por su mayor oportunidad de ese tipo
  function summary(ctx, M, opps) {
    const best = {};
    opps.list.forEach(o => { if (o.amount === null) return; const k = o.pi + "|" + o.kind; if (!best[k] || o.amount > best[k]) best[k] = o.amount; });
    const tot = { estimated: 0, observed: 0, capital: 0, diagnostic: 0, count: opps.list.length, products: new Set(opps.list.map(o => o.pi)).size };
    Object.keys(best).forEach(k => { tot[k.split("|")[1]] += best[k]; });
    const n = ctx.n, sales = ctx.sales;
    // últimos 30 días: resultado histórico (precios y costos de cada día, devoluciones reales), no una estimación a valores vigentes
    let contrib30 = 0, rev30 = 0, units30 = 0;
    M.forEach(m => { contrib30 += m.hist30.contrib; rev30 += m.hist30.revenue; units30 += m.hist30.units; });
    tot.contrib30 = contrib30; tot.rev30 = rev30; tot.units30 = units30; tot.fixed = ctx.P.fixed_costs_month || ctx.meta.fixed_costs_month; tot.util4 = ctx.util4;
    tot.stockoutProducts90 = M.filter(m => m.stockoutDays90 >= 1).length; tot.lostContrib90 = M.reduce((s, m) => s + m.lostContrib90, 0); tot.lost90 = M.reduce((s, m) => s + m.lost90, 0);
    tot.returns90 = M.reduce((s, m) => s + m.ret90, 0); tot.returnsCost90 = M.reduce((s, m) => s + m.hist90.returnsCost, 0);
    tot.hoursWeek = ctx.util4 * ctx.ops.cap_week; tot.capWeek = ctx.ops.cap_week;
    return tot;
  }

  /* ------------------------------------------------------------ simulador
     ov: {price, pack, labor, retRate, listing, shock:{filament, components, packaging, energy, labor}} */
  function simulate(ctx, pi, ch, ov) {
    const prod = ctx.products[pi], meta = ctx.meta, P = ctx.P;
    const m = productMetrics(ctx, pi);
    const base = unitEconomics(meta, prod, ch, { price: prod.price, cv: ctx.cv, labor: ov.labor !== undefined ? ov.labor : P.labor, retRate: m.retRate, pack: 1 });
    const cv = ov.shock ? applyShock(meta, ctx.cv, ov.shock) : ctx.cv;
    const after = unitEconomics(meta, prod, ch, { price: ov.price !== undefined ? ov.price : prod.price, cv: cv, labor: ov.labor !== undefined ? ov.labor : P.labor,
                                                   retRate: ov.retRate !== undefined ? ov.retRate : m.retRate, pack: ov.pack || 1, listing: ov.listing });
    const u = m.ds90[ch] ? m.ds90[ch].units : 0;          // unidades pedidas en 90 días por ese canal (la contribución por unidad ya descuenta devoluciones)
    // volumen de equilibrio: misma contribución total → q1/q0 = c0/c1
    let volumeRatio = null;
    if (base.contrib > 0 && after.contrib > 0) volumeRatio = base.contrib / after.contrib;
    return { base: base, after: after, units90: u, delta: after.contrib - base.contrib, deltaTotal90: (after.contrib - base.contrib) * u, volumeRatio: volumeRatio,
             breakEvenUnits: after.contrib > 0 ? base.contrib * u / after.contrib : null };
  }
  function sensitivity(ctx, M, shock) {
    const meta = ctx.meta, P = ctx.P, cv = applyShock(meta, ctx.cv, shock);
    const rows = M.map(m => {
      let dTot = 0, dUnit = null;
      m.prod.channels.forEach(ch => {
        const a = m.econ[ch], b = unitEconomics(meta, m.prod, ch, { price: m.prod.price, cv: cv, labor: P.labor, retRate: m.retRate, pack: 1 });
        const u = m.ds90[ch].units;
        dTot += (b.contrib - a.contrib) * u;
        if (ch === m.main) dUnit = { before: a, after: b };
      });
      return { pi: m.pi, m: m, delta90: dTot, before: dUnit.before, after: dUnit.after, pctBefore: dUnit.before.contribPct, pctAfter: dUnit.after.contribPct };
    });
    rows.sort((a, b) => a.delta90 - b.delta90);
    return { rows: rows, total90: rows.reduce((s, r) => s + r.delta90, 0) };
  }

  /* ------------------------------------------------------------ plan de fabricación (heurística de prioridad, no un óptimo)
     params: {horizon, service, printers, hoursPerDay, availability, includeIncoming} */
  function productionPlan(ctx, M, params) {
    const meta = ctx.meta, P = ctx.P;
    const H = params.horizon || P.horizon_days, sl = params.service || P.service;
    const capDay = (params.printers || meta.printers.count) * (params.hoursPerDay || meta.printers.hours_per_day) * (params.availability !== undefined ? params.availability : meta.printers.availability);
    const hoursAvail = capDay * H;
    // una fila = fabricar `need` unidades partiendo de `available`; todas las métricas salen de esos dos números
    const evalRow = (m, tab, available, need, L, target) => {
      const prod = m.prod, contrib = m.e.contrib, hours = need * prod.hours;
      const shortNow = expectedShortage(tab, available);               // faltante esperado en L+H si no se fabrica
      const shortAfter = expectedShortage(tab, available + need);
      const value = Math.max(0, shortNow - shortAfter) * Math.max(0, contrib);   // contribución que protege el lote
      return { pi: m.pi, m: m, tab: tab, need: need, hours: hours, available: available, target: target, L: L, shortNow: shortNow, shortAfter: shortAfter,
               value: value, valuePerHour: hours > 0 ? value / hours : 0, coverBefore: available / m.rate, coverAfter: (available + need) / m.rate,
               pStockoutBefore: 1 - cdfAt(tab, available), pStockoutAfter: 1 - cdfAt(tab, available + need), grams: need * prod.grams, contrib: contrib };
    };
    const rows = [];
    M.forEach(m => {
      const prod = m.prod, st = ctx.stock.products[m.pi];
      if (m.rate <= 0) return;
      const available = st.own + st.full + (params.includeIncoming === false ? 0 : st.transit + st.wip);
      const L = batchDays(ctx, prod, prod.lot);
      const tab = nbTable(Math.max(m.rate * (L + H), 1e-6), m.phi);
      const target = ppfFromTable(tab, sl);
      let need = Math.max(0, target - available);
      if (need > 0) need = Math.ceil(need / prod.lot) * prod.lot;
      rows.push(evalRow(m, tab, available, need, L, target));
    });
    const cand = rows.filter(r => r.need > 0).sort((a, b) => b.valuePerHour - a.valuePerHour);
    let used = 0; const plan = [], skipped = [];
    cand.forEach(r => {
      if (used + r.hours <= hoursAvail) { used += r.hours; r.scheduled = true; plan.push(r); return; }
      const p = r.m.prod, lots = Math.floor((hoursAvail - used) / (p.lot * p.hours));
      if (lots < 1) { r.scheduled = false; skipped.push(r); return; }
      // lote parcial: se programan `q` unidades y el remanente queda en riesgo partiendo del stock ya reforzado
      const q = lots * p.lot;
      const part = Object.assign(evalRow(r.m, r.tab, r.available, q, r.L, r.target), { partial: true, scheduled: true });
      const rest = Object.assign(evalRow(r.m, r.tab, r.available + q, r.need - q, r.L, r.target), { scheduled: false, partialOf: q });
      used += part.hours; plan.push(part); skipped.push(rest);
    });
    // materiales necesarios vs stock
    const mats = {};
    const add = (k, q) => { if (!mats[k]) mats[k] = { id: k, need: 0 }; mats[k].need += q; };
    plan.forEach(r => {
      const p = r.m.prod;
      add(p.material, r.need * p.grams / 1000); add(p.pack, r.need);
      Object.keys(p.comps).forEach(k => add(k, r.need * p.comps[k]));
    });
    let capital = 0, buyCost = 0;
    Object.keys(mats).forEach(k => {
      const mm = mats[k]; mm.stock = ctx.stock.materials[k] || 0; mm.price = ctx.cv.mat[k]; mm.kind = meta.materials[k].kind;
      mm.buy = Math.max(0, mm.need - mm.stock); mm.cost = mm.need * mm.price; mm.buyCost = mm.buy * mm.price; capital += mm.cost; buyCost += mm.buyCost;
    });
    const energy = plan.reduce((s, r) => s + r.hours * meta.printers.kw * ctx.cv.energy, 0);
    const labor = P.labor ? plan.reduce((s, r) => s + r.need * r.m.prod.labor_min / 60 * ctx.cv.labor, 0) : 0;
    const protectedValue = plan.reduce((s, r) => s + r.value, 0);
    const atRisk = skipped.reduce((s, r) => s + r.value, 0);          // contribución que protegerían los lotes que no entran
    return { rows: rows, plan: plan, skipped: skipped, hoursAvail: hoursAvail, hoursUsed: used, capDay: capDay, H: H, service: sl, materials: Object.values(mats).sort((a, b) => b.cost - a.cost),
             capital: capital, buyCost: buyCost, energy: energy, labor: labor, protectedValue: protectedValue, atRisk: atRisk, units: plan.reduce((s, r) => s + r.need, 0) };
  }

  root.MREngine = {
    nbTable: nbTable, ppfFromTable: ppfFromTable, cdfAt: cdfAt, expectedShortage: expectedShortage,
    monthIndex: monthIndex, costVector: costVector, applyShock: applyShock, unitCost: unitCost, priceAt: priceAt, lastPriceChange: lastPriceChange,
    channelTerms: channelTerms, unitEconomics: unitEconomics, priceForMargin: priceForMargin, suggestPrice: suggestPrice, priceBreakpoints: priceBreakpoints, roundPrice: roundPrice, historical: historical,
    demandStats: demandStats, sumRange: sumRange, buildContext: buildContext, pools: pools, batchDays: batchDays, productMetrics: productMetrics, allMetrics: allMetrics,
    median: median, quantile: quantile, opportunities: opportunities, summary: summary, simulate: simulate, sensitivity: sensitivity, productionPlan: productionPlan,
    mainChannel: mainChannel, chIdx: chIdx, daysBetween: daysBetween,
  };
})(typeof window !== "undefined" ? window : globalThis);
