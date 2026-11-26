/* Demand Planner · motor de inferencia en el navegador.
   Espejo de pipeline/features.py, nbdist.py y del muestreo de train.py. Sin dependencias. */
(function (root) {
  "use strict";

  /* ------------------------------------------------------------ modelo (LightGBM, objetivo poisson) */
  function predictRaw(model, x) {
    let s = 0;
    const trees = model.trees;
    for (let k = 0; k < trees.length; k++) {
      const t = trees[k];
      const f = t.f, th = t.t, l = t.l, r = t.r, d = t.d;
      let i = 0;
      while (f[i] >= 0) {
        const v = x[f[i]];
        if (v !== v) i = d[i] ? l[i] : r[i];          // NaN: rama por defecto
        else i = (v <= th[i]) ? l[i] : r[i];
      }
      s += th[i];                                       // hoja: valor en th
    }
    return s;
  }
  function predictMu(model, x) { return Math.exp(predictRaw(model, x)); }

  /* ------------------------------------------------------------ binomial negativa: media mu, var = mu + phi*mu^2 */
  const PHI_MIN = 1e-6;
  // tabla pmf/cdf hasta cubrir qmax de probabilidad (o maxK). Devuelve {pmf, cdf, k: largo}.
  function nbTable(mu, phi, qmax, maxK) {
    mu = Math.max(mu, 1e-9); phi = Math.max(phi, PHI_MIN);
    qmax = qmax || 0.99995; maxK = maxK || 20000;
    const n = 1 / phi, p = n / (n + mu), q1 = 1 - p;
    let pk = Math.exp(n * Math.log(p));
    const pmf = [pk], cdf = [pk];
    let c = pk, k = 0;
    while (c < qmax && k < maxK) {
      pk = pk * (k + n) / (k + 1) * q1;
      k++;
      c += pk;
      pmf.push(pk); cdf.push(Math.min(c, 1));
    }
    return { pmf: pmf, cdf: cdf, mu: mu, phi: phi };
  }
  function ppfFromTable(tab, q) {
    const cdf = tab.cdf;
    let lo = 0, hi = cdf.length - 1;
    if (cdf[hi] < q) return hi;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] >= q) hi = m; else lo = m + 1; }
    return lo;
  }
  function nbPpf(q, mu, phi) { return ppfFromTable(nbTable(mu, phi, Math.max(0.99995, q)), q); }
  // E[(D-Q)+] = mu - sum_{d<=Q} d p(d) - Q (1 - F(Q))
  function expectedShortage(tab, Q) {
    if (Q <= 0) return tab.mu;
    const pmf = tab.pmf; let sdp = 0, sp = 0;
    const top = Math.min(Q, pmf.length - 1);
    for (let d = 0; d <= top; d++) { sdp += d * pmf[d]; sp += pmf[d]; }
    return Math.max(0, tab.mu - sdp - Q * (1 - sp));
  }
  function expectedOverage(tab, Q) { return Math.max(0, Q - tab.mu + expectedShortage(tab, Q)); }
  // E[D | D >= s]
  function truncatedMean(tab, s) {
    if (s <= 0) return tab.mu;
    let sdp = 0, F = 0;
    for (let d = 0; d < s && d < tab.pmf.length; d++) { sdp += d * tab.pmf[d]; F += tab.pmf[d]; }
    const tail = 1 - F;
    if (tail < 1e-12) return s;
    return (tab.mu - sdp) / tail;
  }

  /* ------------------------------------------------------------ normal estandar y PRNG */
  function erf(x) { // Abramowitz-Stegun 7.1.26 (|err| < 1.5e-7)
    const s = x < 0 ? -1 : 1; x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  function normCdf(z) { return 0.5 * (1 + erf(z / Math.SQRT2)); }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normalGen(rand) {
    let spare = null;
    return function () {
      if (spare !== null) { const v = spare; spare = null; return v; }
      let u, v, s;
      do { u = 2 * rand() - 1; v = 2 * rand() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
      const m = Math.sqrt(-2 * Math.log(s) / s);
      spare = v * m; return u * m;
    };
  }

  /* ------------------------------------------------------------ niveles en el origen (espejo de features.level_features + fill_levels)
     hist: {dates:[...], series:[{store, demand_est:[...] (null cerrado)}], storeOpen: {store:[0/1...]}}
     origen = ultimo indice de hist.dates. Devuelve por serie {lvl7, lvl28, dow4:[7]} y por sucursal store_lvl28. */
  function computeLevels(hist, dowOf) {
    const n = hist.dates.length, o = n - 1;
    const out = { series: [], store: {} };
    const meanLast = function (arr, win) {
      let s = 0, c = 0;
      for (let i = Math.max(0, n - win); i < n; i++) { const v = arr[i]; if (v !== null && v === v) { s += v; c++; } }
      return c ? s / c : NaN;
    };
    const storeTot = {}, storeAny = {};
    hist.series.forEach(function (sr) {
      const y = sr.demand_est;
      const lvl28 = meanLast(y, 28);
      let lvl7 = meanLast(y, 7);
      if (lvl7 !== lvl7) lvl7 = lvl28;
      const dow4 = [];
      for (let wd = 0; wd < 7; wd++) {
        let s = 0, c = 0;
        for (let i = o; i >= 0 && c < 4; i--) {
          if (dowOf(i) !== wd) continue;
          const v = y[i]; if (v !== null && v === v) { s += v; c++; }
        }
        let m = c ? s / c : lvl28;
        dow4.push(m === m ? m : 0);
      }
      out.series.push({ lvl7: lvl7 === lvl7 ? lvl7 : 0, lvl28: lvl28 === lvl28 ? lvl28 : 0, dow4: dow4 });
      if (!storeTot[sr.store]) { storeTot[sr.store] = new Float64Array(n); storeAny[sr.store] = new Uint8Array(n); }
      for (let i = 0; i < n; i++) { const v = y[i]; if (v !== null && v === v) { storeTot[sr.store][i] += v; storeAny[sr.store][i] = 1; } }
    });
    Object.keys(storeTot).forEach(function (st) {
      let s = 0, c = 0;
      for (let i = Math.max(0, n - 28); i < n; i++) if (storeAny[st][i]) { s += storeTot[st][i]; c++; }
      out.store[st] = c ? s / c : 0;
    });
    return out;
  }

  /* ------------------------------------------------------------ vector de features (orden = model.features)
     ctx: {meta, cal (arrays por fecha del calendario del contrato), weather: {tmax_fc[], rain_p[], tnorm[]}, promo(pcode, ti), promoOther(pcode, ti), levels}
     sr: serie {store_code, product_code, cat_code, is_wholesale, store_id, open_from_ms}; ti: indice de fecha objetivo; oi: indice origen */
  function featureVector(ctx, sr, si, ti, oi) {
    const cal = ctx.cal, h = ti - oi, dow = cal.dow[ti];
    const lv = ctx.levels.series[si];
    const age = Math.min(Math.round((cal.ms[ti] - sr.open_from_ms) / 86400000) / 365.25, 0.35);
    const tmax = ctx.weather.tmax_fc[ti], rain = ctx.weather.rain_p[ti];
    const x = [
      sr.store_code, sr.product_code, sr.cat_code, sr.is_wholesale, dow, cal.doy_sin[ti], cal.doy_cos[ti], age,
      cal.is_holiday[ti], cal.is_pre_holiday[ti], cal.is_long_weekend[ti], cal.is_winter_break[ti], cal.special[ti],
      tmax, rain, tmax - ctx.weather.tnorm[ti], h, ctx.promo(sr.product_code, ti), ctx.promoOther(sr.product_code, ti),
      lv.lvl7, lv.lvl28, lv.dow4[dow], ctx.levels.store[sr.store_id],
    ];
    for (let i = 0; i < x.length; i++) x[i] = Math.fround(x[i]);   // el entrenamiento uso float32
    return x;
  }

  function hbucket(h) { return h <= 3 ? 0 : h <= 7 ? 1 : h <= 14 ? 2 : 3; }
  function phiFor(model, cat_code, is_wholesale, h) {
    const v = model.phi[cat_code + "|" + is_wholesale + "|" + hbucket(h)];
    return v === undefined ? model.phi_default : v;
  }

  /* ------------------------------------------------------------ cantidad a producir
     tab: tabla NB; sl: nivel de servicio (prob. de cubrir la demanda); lot: lote. */
  function planQuantity(tab, sl, lot, costs) {
    const Q = ppfFromTable(tab, sl);
    lot = lot || 1;
    if (lot <= 1) return Q;                      // demanda discreta: el cuantil ya es el optimo del newsvendor
    const up = Math.ceil(Q / lot) * lot;
    if (!costs) return up;                       // cobertura fija: el multiplo que garantiza la cobertura
    const down = Math.max(0, Math.floor(Q / lot) * lot);
    if (down === up) return up;
    const cost = function (q) { return expectedShortage(tab, q) * costs.cu + expectedOverage(tab, q) * costs.co; };
    return cost(down) <= cost(up) ? down : up;   // costo esperado convexo: el optimo en multiplos es uno de los dos vecinos
  }
  function coverageAt(tab, Q) { if (Q < 0) return 0; return tab.cdf[Math.min(Q, tab.cdf.length - 1)]; }
  function criticalRatio(price, costRatio) { // cu/(cu+co): margen perdido vs costo del excedente
    const cu = price * (1 - costRatio), co = price * costRatio;
    return cu / (cu + co);
  }

  /* ------------------------------------------------------------ muestreo de agregados (copula factorial)
     items: [{tab, ti, storeKey, seriesKey, fixed}] ; corr: {rho_prod, rho_cross, rho_time}; N muestras.
     Devuelve matriz N x items (Int32Array por muestra) */
  function sampleItems(items, corr, N, seed) {
    const a = Math.sqrt(Math.max(corr.rho_cross, 0));
    const b = Math.sqrt(Math.max(corr.rho_prod - corr.rho_cross, 0));
    const c = Math.sqrt(Math.max(corr.rho_time, 0));
    const d = Math.sqrt(Math.max(1 - corr.rho_prod - corr.rho_time, 0.05));
    const rand = mulberry32(seed || 12345), gauss = normalGen(rand);
    const dayKeys = {}, sdKeys = {}, serKeys = {};
    let nd = 0, nsd = 0, nser = 0;
    const di = new Int32Array(items.length), sdi = new Int32Array(items.length), sei = new Int32Array(items.length);
    items.forEach(function (it, i) {
      const kd = it.ti, ksd = it.storeKey + "|" + it.ti, ks = it.seriesKey;
      if (dayKeys[kd] === undefined) dayKeys[kd] = nd++;
      if (sdKeys[ksd] === undefined) sdKeys[ksd] = nsd++;
      if (serKeys[ks] === undefined) serKeys[ks] = nser++;
      di[i] = dayKeys[kd]; sdi[i] = sdKeys[ksd]; sei[i] = serKeys[ks];
    });
    const out = new Array(N);
    const gd = new Float64Array(nd), gsd = new Float64Array(nsd), gs = new Float64Array(nser);
    for (let s = 0; s < N; s++) {
      for (let i = 0; i < nd; i++) gd[i] = gauss();
      for (let i = 0; i < nsd; i++) gsd[i] = gauss();
      for (let i = 0; i < nser; i++) gs[i] = gauss();
      const row = new Int32Array(items.length);
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.fixed !== undefined && it.fixed !== null) { row[i] = it.fixed; continue; }
        const z = a * gd[di[i]] + b * gsd[sdi[i]] + c * gs[sei[i]] + d * gauss();
        row[i] = ppfFromTable(it.tab, normCdf(z));
      }
      out[s] = row;
    }
    return out;
  }
  function quantile(sortedArr, q) {
    const n = sortedArr.length; if (!n) return NaN;
    const pos = (n - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sortedArr[lo] + (sortedArr[hi] - sortedArr[lo]) * (pos - lo);
  }
  // suma de un subconjunto de items por muestra -> cuantiles
  function aggregateQuantiles(samples, idx, qs) {
    const tot = new Float64Array(samples.length);
    for (let s = 0; s < samples.length; s++) { const row = samples[s]; let t = 0; for (let k = 0; k < idx.length; k++) t += row[idx[k]]; tot[s] = t; }
    const sorted = Array.from(tot).sort(function (x, y) { return x - y; });
    const mean = tot.reduce(function (p, v) { return p + v; }, 0) / tot.length;
    return { mean: mean, q: qs.map(function (q) { return quantile(sorted, q); }) };
  }


  /* ------------------------------------------------------------ contexto a partir del contrato de datos
     meta: DP_META, history: DP_HISTORY, future: DP_FUTURE. overrides: {weather:{ti:{tmax,rain_p}}, promosOff:{id:true},
     promosExtra:[{product_code, start_ti, end_ti}], open:{store_id:{ti:0/1}}} */
  function buildContext(meta, history, future, overrides) {
    overrides = overrides || {};
    const cal = meta.calendar, n = cal.dates.length;
    const ms = cal.dates.map(function (d) { return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); });
    const refI = cal.ref_index, origI = cal.origin_index;
    const tmax_fc = new Array(n).fill(NaN), rain_p = new Array(n).fill(NaN), tnorm = new Array(n).fill(NaN);
    for (let k = 0; k < future.dates.length; k++) {
      const ti = refI + k;
      tmax_fc[ti] = future.tmax_fc[k]; rain_p[ti] = future.rain_p[k]; tnorm[ti] = future.tnorm[k];
    }
    for (let k = 0; k < future.tnorm_recent.length; k++) tnorm[k] = future.tnorm_recent[k];
    const wo = overrides.weather || {};
    Object.keys(wo).forEach(function (ti) {
      if (wo[ti].tmax !== undefined && wo[ti].tmax !== null) tmax_fc[+ti] = wo[ti].tmax;
      if (wo[ti].rain_p !== undefined && wo[ti].rain_p !== null) rain_p[+ti] = wo[ti].rain_p;
    });
    // promos por producto y fecha
    const prodByCode = {}; meta.products.forEach(function (p) { prodByCode[p.code] = p; });
    const prodById = {}; meta.products.forEach(function (p) { prodById[p.id] = p; });
    const promoM = []; for (let p = 0; p < meta.products.length; p++) promoM.push(new Uint8Array(n));
    const dateIdx = {}; cal.dates.forEach(function (d, i) { dateIdx[d] = i; });
    const off = overrides.promosOff || {};
    const idxOf = function (d) { if (dateIdx[d] !== undefined) return dateIdx[d]; return d < cal.dates[0] ? -1 : n; };
    history.promos.forEach(function (pr) {
      if (off[pr.id]) return;
      const a = idxOf(pr.start), b = idxOf(pr.end);
      for (let i = Math.max(a, 0); i <= Math.min(b, n - 1); i++) promoM[prodById[pr.product].code][i] = 1;
    });
    (overrides.promosExtra || []).forEach(function (pr) {
      for (let i = Math.max(pr.start_ti, 0); i <= Math.min(pr.end_ti, n - 1); i++) promoM[pr.product_code][i] = 1;
    });
    const catOf = meta.products.map(function (p) { return p.cat; });
    const promo = function (pc, ti) { return promoM[pc][ti]; };
    const promoOther = function (pc, ti) {
      const c = catOf[pc];
      for (let q = 0; q < meta.products.length; q++) if (q !== pc && catOf[q] === c && promoM[q][ti]) return 1;
      return 0;
    };
    // niveles a partir de la historia reciente (ventana = primeros 126 indices del calendario)
    const dowOf = function (i) { return cal.dow[i]; };
    const hist = { dates: history.recent.dates, series: meta.series.map(function (s, i) { return { store: s.store, demand_est: history.recent.series[i].demand_est }; }) };
    const levels = computeLevels(hist, dowOf);
    // apertura por sucursal con overrides
    const open = {};
    meta.stores.forEach(function (s) {
      open[s.id] = cal.open[s.id].slice();
      const o = (overrides.open || {})[s.id] || {};
      Object.keys(o).forEach(function (ti) { open[s.id][+ti] = o[ti] ? 1 : 0; });
    });
    const storeById = {}; meta.stores.forEach(function (s) { storeById[s.id] = s; });
    const series = meta.series.map(function (s) {
      const st = storeById[s.store];
      return { store_code: s.store_code, product_code: s.product_code, cat_code: s.cat_code, is_wholesale: s.is_wholesale, store_id: s.store,
               product_id: s.product, open_from_ms: Date.UTC(+st.open_from.slice(0, 4), +st.open_from.slice(5, 7) - 1, +st.open_from.slice(8, 10)) };
    });
    return { meta: meta, cal: { dates: cal.dates, ms: ms, dow: cal.dow, doy_sin: cal.doy_sin, doy_cos: cal.doy_cos, is_holiday: cal.is_holiday,
             is_pre_holiday: cal.is_pre_holiday, is_long_weekend: cal.is_long_weekend, is_winter_break: cal.is_winter_break, special: cal.special },
             weather: { tmax_fc: tmax_fc, rain_p: rain_p, tnorm: tnorm }, promo: promo, promoOther: promoOther, promoM: promoM, levels: levels,
             open: open, series: series, refI: refI, origI: origI, n: n, prodById: prodById, prodByCode: prodByCode };
  }

  /* pronostico completo: una entrada por serie y dia abierto del horizonte. confirmed: {product_id|date: qty} */
  function forecastAll(ctx, model, horizon, confirmed) {
    const out = [];
    confirmed = confirmed || {};
    for (let si = 0; si < ctx.series.length; si++) {
      const sr = ctx.series[si];
      for (let h = 1; h <= horizon; h++) {
        const ti = ctx.origI + h;
        if (ti >= ctx.n || !ctx.open[sr.store_id][ti]) continue;
        const x = featureVector(ctx, sr, si, ti, ctx.origI);
        const mu = predictMu(model, x);
        const phi = phiFor(model, sr.cat_code, sr.is_wholesale, h);
        const key = sr.product_id + "|" + ctx.cal.dates[ti];
        const fixed = (sr.is_wholesale && confirmed[key] !== undefined) ? confirmed[key] : null;
        out.push({ si: si, ti: ti, h: h, mu: mu, phi: phi, fixed: fixed, x: x });
      }
    }
    return out;
  }

  root.DPEngine = {
    predictRaw: predictRaw, predictMu: predictMu, nbTable: nbTable, nbPpf: nbPpf, ppfFromTable: ppfFromTable,
    expectedShortage: expectedShortage, expectedOverage: expectedOverage, truncatedMean: truncatedMean,
    normCdf: normCdf, computeLevels: computeLevels, featureVector: featureVector, hbucket: hbucket, phiFor: phiFor,
    planQuantity: planQuantity, coverageAt: coverageAt, criticalRatio: criticalRatio, sampleItems: sampleItems, aggregateQuantiles: aggregateQuantiles,
    quantile: quantile, buildContext: buildContext, forecastAll: forecastAll,
  };
})(typeof window !== "undefined" ? window : globalThis);
