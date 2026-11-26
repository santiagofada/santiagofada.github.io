/* Warehouse Optimizer · live logic
 *
 * The operational rules that run in the browser, ported from the engine's reference implementation
 * and validated against it on the same inputs:
 *   - sShapeCost / maskCosts: length of a picking trip that enters a set of aisles (strict S-shape);
 *   - walkDist: walking distance between two bays through the aisles and cross lanes;
 *   - groupOrders: group consecutive orders into trips of fixed size entering as few aisles as possible;
 *   - masksFromOrders: the aisles each order touches, from its products and where they sit;
 *   - recommend: where a restock goes under the active placement policy;
 *   - simulateDay: the day's restock instructions, each decided with the stock known at that moment.
 * Deterministic; ties break on the first candidate, as in the reference. Nothing here knows the dataset.
 */
(function (root) {
  "use strict";

  const decode = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const decode16 = s => { const b = decode(s); return new Uint16Array(b.buffer, 0, b.length / 2); };

  /* ---------- routes ---------- */
  function sShapeCost(aisles, geo) {
    const v = Array.from(new Set(aisles)).sort((a, b) => a - b);
    const m = v.length;
    if (m === 0) return 0;
    const toFront = a => Math.abs(geo.aisle_x[a] - geo.dock_xy[0]) + (geo.front_y - geo.dock_xy[1]);
    let lateral = 0;
    for (let i = 1; i < m; i++) lateral += Math.abs(geo.aisle_x[v[i]] - geo.aisle_x[v[i - 1]]);
    return toFront(v[0]) + m * geo.aisle_length + lateral + (m % 2 === 1 ? geo.aisle_length : 0) + toFront(v[m - 1]);
  }
  function maskCosts(nAisles, geo) {
    const cost = new Float64Array(1 << nAisles);
    const toFront = new Float64Array(nAisles);
    for (let a = 0; a < nAisles; a++) toFront[a] = Math.abs(geo.aisle_x[a] - geo.dock_xy[0]) + (geo.front_y - geo.dock_xy[1]);
    for (let mask = 1; mask < cost.length; mask++) {
      let m = 0, first = -1, last = -1;
      for (let a = 0; a < nAisles; a++) if (mask & (1 << a)) { m++; if (first < 0) first = a; last = a; }
      cost[mask] = toFront[first] + m * geo.aisle_length + (geo.aisle_x[last] - geo.aisle_x[first]) + (m % 2 === 1 ? geo.aisle_length : 0) + toFront[last];
    }
    return cost;
  }
  const popcount = x => { let c = 0; while (x) { x &= x - 1; c++; } return c; };

  /* walking distance between two bays (layout objects with aisle, 1-based, and y) */
  function walkDist(a, b, geo) {
    if (a.aisle === b.aisle) return Math.abs(a.y - b.y);
    const dx = Math.abs(geo.aisle_x[a.aisle - 1] - geo.aisle_x[b.aisle - 1]);
    let best = Infinity;
    for (const c of geo.cross_y) { const d = Math.abs(a.y - c) + dx + Math.abs(b.y - c); if (d < best) best = d; }
    return best;
  }

  /* ---------- grouping ---------- */
  function construct(masks, cost, q) {
    const n = masks.length, batch = new Int32Array(n).fill(-1);
    for (let k = 0; k < Math.ceil(n / q); k++) {
      let seed = -1, best = -Infinity;
      for (let o = 0; o < n; o++) if (batch[o] < 0 && cost[masks[o]] > best) { best = cost[masks[o]]; seed = o; }
      if (seed < 0) break;
      batch[seed] = k;
      let union = masks[seed], size = 1;
      while (size < q) {
        let pick = -1, bestInc = Infinity;
        for (let o = 0; o < n; o++) { if (batch[o] >= 0) continue; const inc = cost[union | masks[o]] - cost[union]; if (inc < bestInc) { bestInc = inc; pick = o; } }
        if (pick < 0) break;
        batch[pick] = k; union |= masks[pick]; size++;
      }
    }
    return batch;
  }
  function improve(masks, batch, cost, nAisles, maxPasses) {
    const n = masks.length;
    let nBatches = 0;
    for (let o = 0; o < n; o++) if (batch[o] + 1 > nBatches) nBatches = batch[o] + 1;
    if (nBatches < 2) return 0;
    const count = Array.from({length: nBatches}, () => new Int32Array(nAisles));
    for (let o = 0; o < n; o++) for (let a = 0; a < nAisles; a++) if (masks[o] & (1 << a)) count[batch[o]][a]++;
    const unionOf = k => { let u = 0; for (let a = 0; a < nAisles; a++) if (count[k][a] > 0) u |= 1 << a; return u; };
    const withoutOf = o => { const c = count[batch[o]]; let u = 0; for (let a = 0; a < nAisles; a++) if (c[a] - ((masks[o] >> a) & 1) > 0) u |= 1 << a; return u; };
    const union = new Int32Array(nBatches), without = new Int32Array(n);
    for (let k = 0; k < nBatches; k++) union[k] = unionOf(k);
    for (let o = 0; o < n; o++) without[o] = withoutOf(o);
    let swaps = 0;
    for (let pass = 0; pass < maxPasses; pass++) {
      let passSwaps = 0;
      for (let o = 0; o < n; o++) {
        const k1 = batch[o];
        let j = -1, bestDelta = Infinity;
        for (let c = 0; c < n; c++) {
          if (batch[c] === k1) continue;
          const delta = cost[without[o] | masks[c]] + cost[without[c] | masks[o]] - cost[union[k1]] - cost[union[batch[c]]];
          if (delta < bestDelta) { bestDelta = delta; j = c; }
        }
        if (j < 0 || bestDelta >= -1e-9) continue;
        const k2 = batch[j];
        for (let a = 0; a < nAisles; a++) { const bo = (masks[o] >> a) & 1, bj = (masks[j] >> a) & 1; count[k1][a] += bj - bo; count[k2][a] += bo - bj; }
        batch[o] = k2; batch[j] = k1;
        union[k1] = unionOf(k1); union[k2] = unionOf(k2);
        for (let c = 0; c < n; c++) if (batch[c] === k1 || batch[c] === k2) without[c] = withoutOf(c);
        passSwaps++;
      }
      swaps += passSwaps;
      if (passSwaps === 0) break;
    }
    return swaps;
  }
  function poolCost(masks, batch, cost) {
    const unions = new Map();
    for (let o = 0; o < masks.length; o++) unions.set(batch[o], (unions.get(batch[o]) || 0) | masks[o]);
    let total = 0; for (const u of unions.values()) total += cost[u];
    return total;
  }
  function fifoCost(masks, cost, q) {
    let total = 0;
    for (let s = 0; s < masks.length; s += q) { let u = 0; for (let o = s; o < Math.min(s + q, masks.length); o++) u |= masks[o]; total += cost[u]; }
    return total;
  }
  function groupOrders(masks, cost, opts) {
    const q = opts.batchSize || 25, window = opts.window || 1, maxPasses = opts.maxPasses == null ? 20 : opts.maxPasses;
    const nAisles = Math.round(Math.log2(cost.length));
    const poolSize = window * q, n = masks.length;
    const labels = new Array(n), trip = new Int32Array(n);
    const totals = {fifo: 0, construction: 0, local_search: 0, swaps: 0, pools: 0};
    let tripBase = 0;
    for (let p = 0, start = 0; start < n; p++, start += poolSize) {
      const m = Array.from(masks.slice(start, start + poolSize));
      const built = construct(m, cost, q);
      totals.fifo += fifoCost(m, cost, q);
      totals.construction += poolCost(m, built, cost);
      const batch = Int32Array.from(built);
      totals.swaps += improve(m, batch, cost, nAisles, maxPasses);
      totals.local_search += poolCost(m, batch, cost);
      totals.pools++;
      let nb = 0;
      for (let i = 0; i < m.length; i++) { labels[start + i] = "AC-" + String(p).padStart(5, "0") + "-" + String(batch[i]).padStart(3, "0"); trip[start + i] = tripBase + batch[i]; if (batch[i] + 1 > nb) nb = batch[i] + 1; }
      tripBase += nb;
    }
    return {labels, trip, nTrips: tripBase, totals};
  }

  /* ---------- the day's data ---------- */
  function parseDay(raw) {
    return {date: raw.date, n: raw.n, orderLen: decode(raw.order_len), lineSku: decode16(raw.line_sku), lineQty: decode(raw.line_qty),
            lineMinute: decode16(raw.line_minute), restockMinute: decode16(raw.restock_minute), restockSku: decode16(raw.restock_sku), restockQty: decode(raw.restock_qty)};
  }
  function parseState(raw) {
    const st = {bay: Int32Array.from(decode16(raw.bay)), units: Int32Array.from(decode(raw.units)), free: Int32Array.from(decode(raw.free)), extra: new Map(),
                lineRank: raw.line_rank ? decode16(raw.line_rank) : null, restockRank: raw.restock_rank ? decode16(raw.restock_rank) : null, carry: raw.carry || []};
    for (const [s, b, u] of raw.extra) { if (!st.extra.has(s)) st.extra.set(s, []); st.extra.get(s).push({bay: b, units: u}); }
    for (let i = 0; i < st.bay.length; i++) if (st.bay[i] === 65535) st.bay[i] = -1;
    return st;
  }
  function cloneState(st) {
    const c = {bay: Int32Array.from(st.bay), units: Int32Array.from(st.units), free: Int32Array.from(st.free), extra: new Map()};
    for (const [s, v] of st.extra) c.extra.set(s, v.map(x => ({bay: x.bay, units: x.units})));
    return c;
  }
  /* aisles each order touches (bit masks), from its products and where they sit now */
  function masksFromOrders(day, st, aisleOfBay) {
    const masks = new Int32Array(day.n);
    let p = 0;
    for (let o = 0; o < day.n; o++) {
      let m = 0;
      for (let k = 0; k < day.orderLen[o]; k++, p++) { const b = st.bay[day.lineSku[p]]; if (b < 0) throw new Error("product without a location: " + day.lineSku[p]); m |= 1 << aisleOfBay[b]; }
      masks[o] = m;
    }
    return masks;
  }

  /* ---------- restocks ---------- */
  function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ctx: {policy, planBay (Uint16Array or null), bays (layout), aisleOfBay (0-based per bay), geo, rng} */
  function recommend(sku, st, ctx) {
    const own = [];
    if (st.bay[sku] >= 0) own.push({bay: st.bay[sku], units: st.units[sku]});
    for (const x of st.extra.get(sku) || []) own.push(x);
    const total = own.reduce((a, x) => a + x.units, 0);
    const lowest = () => own.reduce((best, x) => (x.units < best.units || (x.units === best.units && x.bay < best.bay)) ? x : best, own[0]);
    if (ctx.policy === "current") {
      if (own.length && total > 0) return {to: lowest().bay, from: st.bay[sku], action: "inplace", reason: "units"};
      if (own.length && ctx.rng() >= 0.9) return {to: own[0].bay, from: st.bay[sku], action: "inplace", reason: "chance"};
      let n = 0; for (let b = 0; b < st.free.length; b++) n += st.free[b];
      if (n === 0) return {to: own.length ? own[0].bay : -1, from: st.bay[sku], action: "inplace", reason: "nofree"};
      let r = Math.floor(ctx.rng() * n);
      for (let b = 0; b < st.free.length; b++) { if (r < st.free[b]) return {to: b, from: st.bay[sku], action: own.length ? "move" : "place", reason: "random"}; r -= st.free[b]; }
    }
    const planned = ctx.planBay[sku], pa = ctx.aisleOfBay[planned];
    if (own.length && total > 0) return {to: lowest().bay, from: st.bay[sku], action: "inplace", reason: "units", planned};
    const fitting = own.filter(x => ctx.aisleOfBay[x.bay] === pa);
    if (fitting.length) return {to: Math.min(...fitting.map(x => x.bay)), from: st.bay[sku], action: "inplace", reason: "fits", planned};
    let best = -1, bk = null;
    const pb = ctx.bays[planned];
    for (let b = 0; b < st.free.length; b++) {
      if (st.free[b] <= 0) continue;
      const key = [Math.abs(ctx.aisleOfBay[b] - pa), walkDist(ctx.bays[b], pb, ctx.geo), b];
      if (bk === null || key[0] < bk[0] || (key[0] === bk[0] && (key[1] < bk[1] - 1e-9 || (Math.abs(key[1] - bk[1]) <= 1e-9 && key[2] < bk[2])))) { bk = key; best = b; }
    }
    if (best < 0) return {to: own.length ? Math.min(...own.map(x => x.bay)) : -1, from: st.bay[sku], action: "inplace", reason: "nofree", planned};
    return {to: best, from: st.bay[sku], action: own.length ? "move" : "place", reason: bk[0] === 0 ? "planned" : "nearest", planned};
  }
  /* apply a restock to the state: the delivered units land at rec.to; a drained old location is released */
  function applyRestock(sku, rec, qty, st) {
    if (rec.to < 0) return;
    if (rec.action !== "inplace") {
      st.free[rec.to] = Math.max(0, st.free[rec.to] - 1);
      if (st.units[sku] === 0) {
        if (st.bay[sku] >= 0) st.free[st.bay[sku]]++;
        for (const x of st.extra.get(sku) || []) st.free[x.bay]++;
        st.extra.delete(sku);
      } else {
        const keep = []; if (st.bay[sku] >= 0) keep.push({bay: st.bay[sku], units: st.units[sku]});
        for (const x of st.extra.get(sku) || []) keep.push(x);
        st.extra.set(sku, keep);
      }
      st.bay[sku] = rec.to; st.units[sku] = Math.min(255, qty);
    } else {
      st.units[sku] = Math.min(255, st.units[sku] + qty);
    }
  }
  /* The day's events in the order the engine processes them (each line's rank in that order; a restock
     is applied right before a given line). Events already reflected in the morning state are skipped;
     restocks from before midnight still pending (carry) are applied but not reported. Without rank
     information everything is processed by time, restocks before the picks of the same minute. */
  function simulateDay(day, st0, ctx) {
    const st = cloneState(st0);
    const ev = [];
    const ls = st0.lineRank, rs = st0.restockRank, NONE = 65535;
    for (let i = 0; i < day.restockSku.length; i++) { const k = rs ? rs[i] : day.restockMinute[i]; if (k !== NONE) ev.push({k, t: day.restockMinute[i], kind: 0, i, carry: false}); }
    for (let p = 0; p < day.lineSku.length; p++) { const k = ls ? ls[p] : day.lineMinute[p]; if (k !== NONE) ev.push({k, t: day.lineMinute[p], kind: 1, i: p}); }
    (st0.carry || []).forEach(([sku, qty, k, minute], j) => { if (k !== NONE) ev.push({k, t: minute, kind: 0, i: -1 - j, carry: {sku, qty}}); });
    // a restock's rank is the line before which it is applied; among equal ranks restocks go first, then by time
    ev.sort((a, b) => a.k - b.k || a.kind - b.kind || a.t - b.t || a.i - b.i);
    const out = [];
    for (const e of ev) {
      if (e.kind === 1) { const s = day.lineSku[e.i]; st.units[s] = Math.max(0, st.units[s] - day.lineQty[e.i]); continue; }
      const s = e.carry ? e.carry.sku : day.restockSku[e.i], qty = e.carry ? e.carry.qty : day.restockQty[e.i], unitsBefore = st.units[s];
      const rec = recommend(s, st, ctx);
      applyRestock(s, rec, qty, st);
      if (!e.carry) out.push({i: e.i, minute: day.restockMinute[e.i], sku: s, qty, unitsBefore, from: rec.from, to: rec.to, action: rec.action, reason: rec.reason, planned: rec.planned});
    }
    out.sort((a, b) => a.minute - b.minute || a.i - b.i);
    return {rows: out, state: st, skipped: rs ? Array.from(rs).filter(k => k === 65535).length : 0};
  }

  root.Engine = {decode, decode16, sShapeCost, maskCosts, walkDist, groupOrders, popcount, parseDay, parseState, cloneState, masksFromOrders, mulberry32, recommend, applyRestock, simulateDay};
})(window);
