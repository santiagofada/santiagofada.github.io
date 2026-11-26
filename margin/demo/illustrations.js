/* Margin Radar · ilustraciones técnicas de producto en SVG.
   Render isométrico paramétrico: cada familia arma la pieza con primitivas (cajas, cilindros, placas) y la varía con
   los atributos del producto (variante, plataforma, tamaño, cantidad de teclas o faders), así cada SKU tiene su propia
   figura. Colores por clases CSS (.il-f1/.il-f2/.il-f3 caras, .il-ln líneas, .il-ac acento) para seguir el tema. */
(function (root) {
  "use strict";
  const CA = Math.cos(Math.PI / 6), SA = 0.5;               // proyección isométrica 30°
  function pr(x, y, z) { return [(x - y) * CA, (x + y) * SA - z]; }
  function pts(arr) { return arr.map(p => p[0].toFixed(2) + "," + p[1].toFixed(2)).join(" "); }
  function poly(points, cls, extra) { return `<polygon points="${pts(points)}" class="${cls}" ${extra || ""}/>`; }
  function path(d, cls, extra) { return `<path d="${d}" class="${cls}" ${extra || ""}/>`; }
  // caja: origen (x,y,z), dimensiones w (eje x), d (eje y), h (alto). Caras visibles: top, right (x+... frente derecho), left.
  function box(x, y, z, w, d, h, cls) {
    cls = cls || "";
    const t = [pr(x, y, z + h), pr(x + w, y, z + h), pr(x + w, y + d, z + h), pr(x, y + d, z + h)];
    const r = [pr(x + w, y, z), pr(x + w, y + d, z), pr(x + w, y + d, z + h), pr(x + w, y, z + h)];
    const l = [pr(x, y + d, z), pr(x + w, y + d, z), pr(x + w, y + d, z + h), pr(x, y + d, z + h)];
    return poly(l, "il-f3 " + cls) + poly(r, "il-f2 " + cls) + poly(t, "il-f1 " + cls);
  }
  // placa redondeada (top con esquinas): aproximación con octágono
  function rbox(x, y, z, w, d, h, r, cls) {
    cls = cls || "";
    const o = (xx, yy, zz) => pr(xx, yy, zz);
    const top = [o(x + r, y, z + h), o(x + w - r, y, z + h), o(x + w, y + r, z + h), o(x + w, y + d - r, z + h), o(x + w - r, y + d, z + h), o(x + r, y + d, z + h), o(x, y + d - r, z + h), o(x, y + r, z + h)];
    const right = [o(x + w, y + r, z), o(x + w, y + d - r, z), o(x + w - r, y + d, z), o(x + w - r, y + d, z + h), o(x + w, y + d - r, z + h), o(x + w, y + r, z + h)];
    const left = [o(x + r, y + d, z), o(x + w - r, y + d, z), o(x + w - r, y + d, z + h), o(x + r, y + d, z + h)];
    const lcorner = [o(x, y + d - r, z), o(x + r, y + d, z), o(x + r, y + d, z + h), o(x, y + d - r, z + h)];
    return poly(lcorner, "il-f3 " + cls) + poly(left, "il-f3 " + cls) + poly(right, "il-f2 " + cls) + poly(top, "il-f1 " + cls);
  }
  // cilindro vertical centrado en (cx,cy) base z, radio r, alto h
  function cyl(cx, cy, z, r, h, cls, inner) {
    cls = cls || "";
    const c0 = pr(cx, cy, z), c1 = pr(cx, cy, z + h);
    const rx = r * CA * 1.41, ry = r * SA * 1.41;
    let s = `<path d="M${(c0[0] - rx).toFixed(2)},${c0[1].toFixed(2)} a${rx.toFixed(2)},${ry.toFixed(2)} 0 0 0 ${(2 * rx).toFixed(2)},0 L${(c1[0] + rx).toFixed(2)},${c1[1].toFixed(2)} a${rx.toFixed(2)},${ry.toFixed(2)} 0 0 1 ${(-2 * rx).toFixed(2)},0 Z" class="il-f2 ${cls}"/>`;
    s += `<ellipse cx="${c1[0].toFixed(2)}" cy="${c1[1].toFixed(2)}" rx="${rx.toFixed(2)}" ry="${ry.toFixed(2)}" class="il-f1 ${cls}"/>`;
    if (inner) s += `<ellipse cx="${c1[0].toFixed(2)}" cy="${c1[1].toFixed(2)}" rx="${(rx * inner).toFixed(2)}" ry="${(ry * inner).toFixed(2)}" class="il-f3 ${cls}"/>`;
    return s;
  }
  function ring(cx, cy, z, r, k) { const c = pr(cx, cy, z); return `<ellipse cx="${c[0].toFixed(2)}" cy="${c[1].toFixed(2)}" rx="${(r * CA * 1.41).toFixed(2)}" ry="${(r * SA * 1.41).toFixed(2)}" class="${k || "il-ln"}"/>`; }
  function line(a, b, cls) { const p = pr(a[0], a[1], a[2]), q = pr(b[0], b[1], b[2]); return `<line x1="${p[0].toFixed(2)}" y1="${p[1].toFixed(2)}" x2="${q[0].toFixed(2)}" y2="${q[1].toFixed(2)}" class="${cls || "il-ln"}"/>`; }
  function hole(cx, cy, z, r) { return ring(cx, cy, z, r, "il-f3 il-hole"); }
  // sombra elíptica en el piso
  function shadow(cx, cy, rx, ry) { const c = pr(cx, cy, 0); return `<ellipse cx="${c[0].toFixed(2)}" cy="${(c[1] + 2).toFixed(2)}" rx="${rx}" ry="${ry}" class="il-sh"/>`; }
  function hashSeed(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

  /* ------------------------------------------------------------ familias Morfo Auto */
  const F = {};
  F.cupholder = function (p, v) {
    let s = shadow(40, 40, 46, 24);
    if (p.var === "double") {
      const hh = 7 + 4 * v;
      s += rbox(10, 22, 0, 62, 36, hh, 4 + 4 * v);
      s += cyl(26, 40, hh, 13, 3, "", 0.78) + hole(26, 40, hh + 3, 10.5);
      s += cyl(56, 40, hh, 13, 3, "", 0.78) + hole(56, 40, hh + 3, 10.5);
      if (v > 0.5) s += box(36, 28, hh, 8, 6, 2, "il-ac");
    } else if (p.var === "retract") {
      s += rbox(12, 24, 0, 56, 30, 14, 4);
      s += box(20, 10, 4, 36, 16, 6);                    // bandeja que sale
      s += cyl(38, 18, 10, 11, 2, "", 0.75) + hole(38, 18, 12, 9);
      s += line([24, 10, 8], [52, 10, 8], "il-ln il-ac");
    } else {
      const w = 44 + 10 * v, hh = 9 + 3 * v, cx = 36 + 8 * v;
      s += rbox(40 - w / 2, 22, 0, w, 36, hh, 6);
      s += cyl(cx, 40, hh, 14 + 2 * v, 4, "", 0.8) + hole(cx, 40, hh + 4, 12 + 2 * v);
      if (v > 0.5) s += line([40 - w / 2 + 6, 54, hh], [40 + w / 2 - 6, 54, hh]); else s += box(40 + w / 2 - 10, 26, hh, 6, 8, 2, "il-ac");
    }
    return s;
  };
  F.console = function (p, v) {
    let s = shadow(40, 40, 46, 24);
    if (p.var === "lid") {
      const n = 5 + Math.round(v * 3), w = 52 + 10 * v, sp = (w - 12) / (n - 1);
      s += rbox(40 - w / 2, 26, 0, w, 28, 5, 4);
      for (let i = 0; i < n; i++) s += line([40 - w / 2 + 6 + i * sp, 30, 5], [40 - w / 2 + 6 + i * sp, 50, 5], i === Math.floor(n / 2) ? "il-ln il-ac" : "il-ln");
      s += box(40 + w / 2 - 8, 30, 5, 6, 20, 2);
    } else if (p.var === "tray") {
      s += rbox(8, 20, 0, 64, 40, 12, 5);
      s += poly([pr(14, 26, 12), pr(66, 26, 12), pr(66, 54, 12), pr(14, 54, 12)], "il-f3");
      s += line([14, 40, 12], [66, 40, 12]);
      s += cyl(56, 46, 12, 7, 1, "", 0.7);
    } else {
      const w = 46 + 12 * v;
      s += rbox(40 - w / 2, 22, 0, w, 36, 6, 8 + 4 * v);
      s += rbox(40 - w / 2 + 12, 30, 6, w - 24, 20, 4 + 3 * v, 6);
      s += hole(40 - w / 2 + 8, 28, 6, 2.2) + hole(40 + w / 2 - 8, 28, 6, 2.2) + hole(40 - w / 2 + 8, 52, 6, 2.2) + hole(40 + w / 2 - 8, 52, 6, 2.2);
      if (v > 0.6) s += line([40 - w / 2 + 12, 40, 6], [40 + w / 2 - 12, 40, 6]);
    }
    return s;
  };
  F.duct = function (p, v) {
    let s = shadow(40, 42, 46, 22);
    if (p.var === "intake") {
      s += box(6, 28, 0, 26 + 10 * v, 24 + 6 * v, 18 + 8 * v);   // caja de admisión
      s += cyl(58, 41, 0, 10, 18, "", 0.7);                      // tubo de salida
      s += box(34, 36, 6, 16, 10, 10);                           // conexión
      for (let i = 0; i < 4; i++) s += line([10 + i * 6, 54, 4], [10 + i * 6, 54, 18]);
    } else if (p.var === "vent") {
      s += box(10, 30, 0, 18, 28, 20);                           // brida rectangular
      const tube = [pr(28, 34, 4), pr(48, 30, 8), pr(66, 36, 6), pr(66, 50, 6), pr(48, 54, 8), pr(28, 56, 4)];
      s += poly(tube, "il-f2");
      s += poly([pr(28, 34, 20), pr(48, 30, 20), pr(66, 36, 16), pr(66, 36, 6), pr(48, 30, 8), pr(28, 34, 4)], "il-f1");
      s += cyl(66, 43, 6, 7, 10, "", 0.7);
    } else {
      s += box(8, 30, 0, 12 + 6 * v, 26 + 8 * v, 14 + 6 * v);     // boca cuadrada
      const d = `M${pr(22, 34, 8).join(",")} C${pr(40, 30, 10).join(",")} ${pr(52, 40, 12).join(",")} ${pr(66, 44, 10).join(",")} L${pr(66, 52, 2).join(",")} C${pr(52, 48, 4).join(",")} ${pr(40, 44, 2).join(",")} ${pr(22, 52, 0).join(",")} Z`;
      s += path(d, "il-f2");
      const d2 = `M${pr(22, 34, 16).join(",")} C${pr(40, 30, 18).join(",")} ${pr(52, 40, 20).join(",")} ${pr(66, 44, 18).join(",")} L${pr(66, 44, 10).join(",")} C${pr(52, 40, 12).join(",")} ${pr(40, 30, 10).join(",")} ${pr(22, 34, 8).join(",")} Z`;
      s += path(d2, "il-f1");
      s += cyl(66, 48, 2, 8, 16, "", 0.7);
    }
    return s;
  };
  F.pod = function (p, v) {
    let s = shadow(40, 40, 44, 22);
    const n = p.var === "double" ? 2 : 1;
    s += rbox(14, 30, 0, 52, 22, 6, 5);
    for (let i = 0; i < n; i++) {
      const cx = n === 1 ? 40 : 28 + i * 24;
      s += cyl(cx, 41, 6, 10 + 2 * v, 12 + 6 * v, "", 0.85);
      s += ring(cx, 41, 18 + 6 * v, 8.5, "il-f3 il-hole");
      s += ring(cx, 41, 18.2 + 6 * v, 5, "il-ln il-ac");
    }
    return s;
  };
  F.mount = function (p, v) {
    let s = shadow(40, 40, 44, 22);
    if (p.var === "wireless") {
      s += rbox(26, 34, 0, 28, 14, 10, 4);                      // base
      s += box(32, 38, 10, 16, 6, 10);                          // brazo
      const pw = 20 + 6 * v;
      const pad = [pr(40 - pw, 26, 20), pr(40 + pw, 26, 20), pr(40 + pw, 56, 34), pr(40 - pw, 56, 34)];
      s += poly(pad, "il-f1");
      s += poly([pr(40 - pw, 56, 34), pr(40 + pw, 56, 34), pr(40 + pw, 56, 31), pr(40 - pw, 56, 31)], "il-f3");
      s += ring(40, 41, 27.5, 9, "il-ln il-ac");
      s += line([22, 30, 22], [58, 30, 22], "il-ln");
    } else {
      s += box(30, 36, 0, 20, 8, 8);                            // clip de rejilla
      s += box(28, 30, 8, 24, 20, 4);
      s += poly([pr(18, 28, 12), pr(62, 28, 12), pr(62, 54, 24), pr(18, 54, 24)], "il-f1");
      s += poly([pr(18, 54, 24), pr(62, 54, 24), pr(62, 54, 21), pr(18, 54, 21)], "il-f3");
      s += box(16, 26, 12, 6, 30, 6) + box(58, 26, 12, 6, 30, 6);
    }
    return s;
  };
  F.trim = function (p, v) {
    let s = shadow(40, 40, 46, 20);
    if (p.var === "bumper") {
      const d = `M${pr(6, 36, 0).join(",")} C${pr(30, 28, 0).join(",")} ${pr(50, 28, 0).join(",")} ${pr(74, 36, 0).join(",")} L${pr(74, 48, 0).join(",")} C${pr(50, 40, 0).join(",")} ${pr(30, 40, 0).join(",")} ${pr(6, 48, 0).join(",")} Z`;
      s += path(d, "il-f3");
      const d2 = `M${pr(6, 36, 6).join(",")} C${pr(30, 28, 6).join(",")} ${pr(50, 28, 6).join(",")} ${pr(74, 36, 6).join(",")} L${pr(74, 48, 6).join(",")} C${pr(50, 40, 6).join(",")} ${pr(30, 40, 6).join(",")} ${pr(6, 48, 6).join(",")} Z`;
      s += path(`M${pr(6, 48, 0).join(",")} C${pr(30, 40, 0).join(",")} ${pr(50, 40, 0).join(",")} ${pr(74, 48, 0).join(",")} L${pr(74, 48, 6).join(",")} C${pr(50, 40, 6).join(",")} ${pr(30, 40, 6).join(",")} ${pr(6, 48, 6).join(",")} Z`, "il-f2");
      s += path(d2, "il-f1");
      const nc = 2 + Math.round(v * 2);
      for (let i = 0; i < nc; i++) s += box(12 + (i + 0.5) * (56 / nc), 40, 6, 6, 4, 4);
    } else if (p.var === "mirror") {
      s += poly([pr(14, 30, 0), pr(66, 36, 0), pr(66, 52, 0), pr(14, 58, 0)], "il-f3");
      s += poly([pr(14, 30, 8), pr(66, 36, 8), pr(66, 52, 8), pr(14, 58, 8)], "il-f1");
      s += poly([pr(14, 58, 0), pr(66, 52, 0), pr(66, 52, 8), pr(14, 58, 8)], "il-f2");
      s += poly([pr(66, 36, 0), pr(66, 52, 0), pr(66, 52, 8), pr(66, 36, 8)], "il-f2");
      s += path(`M${pr(22, 36, 8).join(",")} L${pr(58, 40, 8).join(",")} L${pr(58, 48, 8).join(",")} L${pr(22, 52, 8).join(",")} Z`, "il-f3");
    } else {
      s += rbox(12, 32, 0, 56, 20, 4, 8);
      s += path(`M${pr(20, 36, 4).join(",")} L${pr(60, 36, 4).join(",")} L${pr(60, 48, 4).join(",")} L${pr(20, 48, 4).join(",")} Z`, "il-f3");
      s += box(40 - (12 + 6 * v), 39, 4, 24 + 12 * v, 6, 5, "il-ac");
    }
    return s;
  };
  F.grille = function (p, v) {
    let s = shadow(40, 40, 46, 22);
    if (p.var === "lower") {
      const n = 6 + Math.round(v * 3), sp = 56 / n;
      s += rbox(6, 30, 0, 68, 24, 7 + 3 * v, 5);
      for (let i = 0; i < n; i++) s += poly([pr(12 + i * sp, 34, 7 + 3 * v), pr(12 + i * sp + sp * 0.65, 34, 7 + 3 * v), pr(12 + i * sp + sp * 0.65, 50, 7 + 3 * v), pr(12 + i * sp, 50, 7 + 3 * v)], "il-f3 il-hole");
    } else {
      const n = 4 + Math.round(v * 3), w = 50 + 10 * v, sp = (w - 8) / n;
      s += rbox(40 - w / 2, 28, 0, w, 28, 6, 4);
      for (let i = 0; i < n; i++) s += box(40 - w / 2 + 4 + i * sp, 32, 6, Math.min(4, sp * 0.45), 20, 2);
      s += box(14, 42, 6, 52, 1.5, 2.5, "il-ac");
    }
    return s;
  };
  F.cap = function (p, v) {
    let s = shadow(40, 40, 36, 18);
    if (p.var === "ashtray") {
      const w = 38 + 12 * v;
      s += rbox(40 - w / 2, 30, 0, w, 24, 5, 6);
      s += rbox(40 - w / 2 + 4, 33, 5, w - 8, 18, 2, 4, "il-ac");
      s += line([40 - w / 2 + 8, 42, 7], [40 + w / 2 - 8, 42, 7]);
    } else if (p.var === "plug") {
      s += cyl(40, 40, 0, 16, 5, "", 0.0);
      s += cyl(40, 40, 5, 12, 4, "", 0.0);
      s += ring(40, 40, 9.2, 6, "il-ln il-ac");
    } else if (p.var === "latch") {
      s += rbox(24, 36, 0, 32, 10, 4, 3);
      s += box(28, 38, 4, 8, 6, 8);
      s += box(44, 38, 4, 8, 6, 8);
      s += poly([pr(36, 38, 10), pr(44, 38, 10), pr(44, 44, 10), pr(36, 44, 10)], "il-f1 il-ac");
    } else {
      s += cyl(30, 36, 0, 9, 7, "", 0.6) + cyl(52, 46, 0, 9, 7, "", 0.6);
      s += ring(30, 36, 7.2, 4, "il-ln il-ac") + ring(52, 46, 7.2, 4, "il-ln il-ac");
    }
    return s;
  };
  F.lip = function (p, v) {
    let s = shadow(40, 44, 50, 18);
    const w = p.var === "splitter" ? 8 : 5;
    const d = `M${pr(2, 40, 0).join(",")} C${pr(26, 30, 0).join(",")} ${pr(54, 30, 0).join(",")} ${pr(78, 40, 0).join(",")} L${pr(78, 40 + 14, 0).join(",")} C${pr(54, 44, 0).join(",")} ${pr(26, 44, 0).join(",")} ${pr(2, 54, 0).join(",")} Z`;
    s += path(d, "il-f3");
    s += path(`M${pr(2, 54, 0).join(",")} C${pr(26, 44, 0).join(",")} ${pr(54, 44, 0).join(",")} ${pr(78, 54, 0).join(",")} L${pr(78, 54, w).join(",")} C${pr(54, 44, w).join(",")} ${pr(26, 44, w).join(",")} ${pr(2, 54, w).join(",")} Z`, "il-f2");
    s += path(`M${pr(2, 40, w).join(",")} C${pr(26, 30, w).join(",")} ${pr(54, 30, w).join(",")} ${pr(78, 40, w).join(",")} L${pr(78, 54, w).join(",")} C${pr(54, 44, w).join(",")} ${pr(26, 44, w).join(",")} ${pr(2, 54, w).join(",")} Z`, "il-f1");
    if (p.var === "splitter") { s += box(14, 46, w, 8, 4, 3) + box(58, 46, w, 8, 4, 3); }
    else s += path(`M${pr(8, 44, w).join(",")} C${pr(26, 36, w).join(",")} ${pr(54, 36, w).join(",")} ${pr(72, 44, w).join(",")}`, "il-ln il-ac");
    return s;
  };
  F.handle = function (p, v) {
    let s = shadow(40, 40, 40, 20);
    if (p.var === "seat") {
      s += box(14, 38, 0, 22, 10, 8);
      s += path(`M${pr(36, 40, 6).join(",")} C${pr(50, 36, 10).join(",")} ${pr(60, 38, 14).join(",")} ${pr(70, 44, 16).join(",")} L${pr(70, 50, 16).join(",")} C${pr(60, 44, 14).join(",")} ${pr(50, 42, 10).join(",")} ${pr(36, 46, 6).join(",")} Z`, "il-f1");
      s += cyl(70, 47, 12, 5, 6, "", 0.6);
    } else {
      const hh = 10 + 6 * v;
      s += rbox(12, 32, 0, 56, 20, 4, 5);
      s += path(`M${pr(20, 36, 4).join(",")} C${pr(30, 30, hh).join(",")} ${pr(50, 30, hh).join(",")} ${pr(60, 36, 4).join(",")} L${pr(60, 42, 4).join(",")} C${pr(50, 36, hh).join(",")} ${pr(30, 36, hh).join(",")} ${pr(20, 42, 4).join(",")} Z`, "il-f1");
      s += path(`M${pr(20, 42, 4).join(",")} C${pr(30, 36, hh).join(",")} ${pr(50, 36, hh).join(",")} ${pr(60, 42, 4).join(",")} L${pr(60, 42, 0).join(",")} C${pr(50, 36, hh - 4).join(",")} ${pr(30, 36, hh - 4).join(",")} ${pr(20, 42, 0).join(",")} Z`, "il-f2");
    }
    return s;
  };

  /* ------------------------------------------------------------ familias Morfo Desk */
  function keys(x, y, z, rows, cols, size, gap, acc) {
    let s = "";
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const on = acc && (r * cols + c) === acc;
      s += rbox(x + c * (size + gap), y + r * (size + gap), z, size, size, 3, 1.2, on ? "il-ac" : "");
    }
    return s;
  }
  function knob(cx, cy, z, r) { return cyl(cx, cy, z, r, 6, "", 0.0) + ring(cx, cy, z + 6.2, r * 0.55, "il-ln il-ac") + line([cx, cy - r * 0.9, z + 6.3], [cx, cy - r * 0.3, z + 6.3], "il-ln il-ac"); }
  F.macropad = function (p, v) {
    const cfg = { pad6: [2, 3, 0], pad12: [3, 4, 0], pad24: [4, 6, 0], pad12k: [3, 4, 2] }[p.var] || [3, 4, 0];
    const rows = cfg[0], cols = cfg[1], knobs = cfg[2];
    const size = cols >= 6 ? 7 : 8.5, gap = 2.2;
    const w = cols * (size + gap) + 8 + (knobs ? 14 : 0), d = rows * (size + gap) + 8;
    const x0 = 40 - w / 2, y0 = 40 - d / 2;
    let s = shadow(40, 40, w * 0.9, d * 0.5);
    s += rbox(x0, y0, 0, w, d, 7, 3);
    s += keys(x0 + 4, y0 + 4, 7, rows, cols, size, gap, 5);
    for (let k = 0; k < knobs; k++) s += knob(x0 + w - 8, y0 + 8 + k * 14, 7, 4.5);
    s += box(x0 + w - 12, y0 - 2, 2, 8, 2, 3);                 // puerto USB
    return s;
  };
  F.faders = function (p, v) {
    const n = p.var === "fad4" ? 4 : 8, knobs = p.var === "fad8k" ? 2 : 0;
    const pitch = n === 4 ? 12 : 7.5, w = n * pitch + 10 + (knobs ? 12 : 0), d = 44;
    const x0 = 40 - w / 2, y0 = 18;
    let s = shadow(40, 40, w * 0.9, 22);
    s += rbox(x0, y0, 0, w, d, 7, 3);
    for (let i = 0; i < n; i++) {
      const x = x0 + 6 + i * pitch;
      s += poly([pr(x + 1.5, y0 + 6, 7), pr(x + 3.5, y0 + 6, 7), pr(x + 3.5, y0 + 36, 7), pr(x + 1.5, y0 + 36, 7)], "il-f3 il-hole");
      const pos = y0 + 10 + ((i * 7 + 3) % 22);
      s += rbox(x - 1, pos, 7, 7, 4, 4, 1, i === 2 ? "il-ac" : "");
    }
    for (let k = 0; k < knobs; k++) s += knob(x0 + w - 7, y0 + 10 + k * 16, 7, 4);
    s += box(x0 + 4, y0 - 2, 2, 8, 2, 3);
    return s;
  };
  F.knob = function (p, v) {
    const n = p.var === "dial2" ? 2 : 1;
    let s = shadow(40, 40, 40, 20);
    const w = n === 1 ? 34 : 56;
    s += rbox(40 - w / 2, 24, 0, w, 32, 8, 5);
    for (let i = 0; i < n; i++) { const cx = n === 1 ? 40 : 28 + i * 24; s += cyl(cx, 40, 8, 10, 8, "", 0.0); s += ring(cx, 40, 16.3, 6, "il-ln il-ac"); s += line([cx, 32.5, 16.4], [cx, 36, 16.4], "il-ln il-ac"); }
    s += box(40 - w / 2 + 4, 22, 2, 8, 2, 3);
    return s;
  };
  F.lever = function (p, v) {
    let s = shadow(40, 44, 44, 22);
    s += rbox(16, 36, 0, 48, 24, 6, 4);                        // base
    s += box(34, 42, 6, 12, 12, 10);                           // pivote
    const pro = p.var === "leverpro";
    s += path(`M${pr(40, 46, 16).join(",")} L${pr(46, 48, 16).join(",")} L${pr(70, 30, 44).join(",")} L${pr(64, 28, 44).join(",")} Z`, "il-f1");
    s += path(`M${pr(46, 48, 16).join(",")} L${pr(70, 30, 44).join(",")} L${pr(70, 30, 40).join(",")} L${pr(46, 48, 12).join(",")} Z`, "il-f2");
    s += cyl(69, 30, 42, 5, 10, pro ? "il-ac" : "", 0.0);
    if (pro) s += box(22, 40, 6, 8, 6, 3, "il-ac");
    s += box(18, 34, 2, 8, 2, 3);
    return s;
  };
  F.wheelbox = function (p, v) {
    const big = p.var === "box24";
    const w = big ? 62 : 52, d = 40;
    const x0 = 40 - w / 2, y0 = 20;
    let s = shadow(40, 40, w * 0.9, 22);
    s += rbox(x0, y0, 0, w, d, 10, 3);
    const cols = big ? 5 : 4;
    s += keys(x0 + 4, y0 + 4, 10, 3, cols, 7, 2.5, 4);
    for (let i = 0; i < 4; i++) { const x = x0 + 6 + i * 10; s += cyl(x + 2, y0 + 35, 10, 2, 7, "", 0.0); }
    if (big) { s += knob(x0 + w - 7, y0 + 8, 10, 4) + knob(x0 + w - 7, y0 + 22, 10, 4); }
    s += box(x0 + w - 12, y0 - 2, 2, 8, 2, 3);
    return s;
  };
  F.accessory = function (p, v) {
    let s = shadow(40, 40, 40, 20);
    if (p.var === "keycaps") {
      s += keys(16, 18, 0, 4, 6, 7, 2.3, 9);
    } else if (p.var === "stand") {
      s += poly([pr(16, 30, 0), pr(64, 30, 0), pr(64, 30, 18), pr(16, 30, 18)], "il-f2");
      s += poly([pr(16, 30, 18), pr(64, 30, 18), pr(64, 54, 4), pr(16, 54, 4)], "il-f1");
      s += poly([pr(16, 54, 0), pr(64, 54, 0), pr(64, 54, 4), pr(16, 54, 4)], "il-f3");
      s += box(18, 50, 4, 44, 3, 3, "il-ac");
    } else {
      s += poly([pr(12, 32, 0), pr(68, 32, 0), pr(68, 32, 12), pr(12, 32, 12)], "il-f2");
      s += poly([pr(12, 32, 12), pr(68, 32, 12), pr(68, 52, 2), pr(12, 52, 2)], "il-f1");
      s += poly([pr(12, 52, 0), pr(68, 52, 0), pr(68, 52, 2), pr(12, 52, 2)], "il-f3");
      s += box(14, 48, 2, 52, 3, 2.5, "il-ac");
    }
    return s;
  };

  function render(prod, opts) {
    opts = opts || {};
    const fn = F[prod.fam] || F.cap;
    const body = fn(prod, hashSeed(prod.id));
    const size = opts.size || 160;
    const cls = "il " + (opts.cls || "");
    // el centro isométrico (40,40,0) cae en (0, 40); viewBox centrado con margen
    return `<svg class="${cls}" viewBox="-66 -14 132 92" width="${size}" height="${Math.round(size * 92 / 132)}" role="img" aria-label="${opts.label || prod.id}" ${opts.attrs || ""}>` +
      (opts.plate === false ? "" : `<ellipse cx="0" cy="44" rx="58" ry="28" class="il-plate"/>`) + body + `</svg>`;
  }
  root.MRIllu = { render: render, families: Object.keys(F) };
})(typeof window !== "undefined" ? window : globalThis);
