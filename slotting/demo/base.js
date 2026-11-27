/* base.js · utilidades compartidas del portfolio (fuente de verdad: design/base/base.js)
   Formato de cifras y fechas, tooltips por atributo data-tip. Sin dependencias. */
window.Base = (function () {
  "use strict";
  const MINUS = "−", NNBSP = " "; // espacio normal: los textos viajan a CSV y portapapeles; el no-corte lo da el CSS

  /* ---------- formato: un solo criterio para las tres apps */
  function fmt(lang) {
    const es = lang !== "en", loc = es ? "es-AR" : "en-US";
    const nf = {};
    const NF = (min, max) => { const k = min + "|" + max; return nf[k] || (nf[k] = new Intl.NumberFormat(loc, { minimumFractionDigits: min, maximumFractionDigits: max })); };
    const sign = s => s.replace(/^-/, MINUS);
    const int = v => sign(NF(0, 0).format(Math.round(v)));
    const dec = (v, d) => sign(NF(0, d === undefined ? 1 : d).format(v));
    const fix = (v, d) => sign(NF(d, d).format(v));
    const pct = (v, d) => sign(NF(0, d === undefined ? 0 : d).format(v * 100)) + (es ? NNBSP + "%" : "%");
    const pts = (v, d) => sign(NF(0, d === undefined ? 1 : d).format(v)) + (es ? " pts" : " pts");
    // dinero en pesos: tres cifras significativas en millones, entero en miles
    const money = v => {
      const a = Math.abs(v), s = v < 0 ? MINUS : "";
      if (a >= 1e9) return s + "$" + NNBSP + dec(a / 1e9, a >= 1e11 ? 0 : a >= 1e10 ? 1 : 2) + (es ? NNBSP + "mil M" : "B");
      if (a >= 1e6) return s + "$" + NNBSP + dec(a / 1e6, a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2) + NNBSP + "M";
      if (a >= 1e4) return s + "$" + NNBSP + int(a / 1e3) + (es ? NNBSP + "mil" : "k");
      return s + "$" + NNBSP + int(a);
    };
    const price = v => (v < 0 ? MINUS : "") + "$" + NNBSP + int(Math.abs(v));
    const signed = (v, f) => (v > 0 ? "+" : "") + f(v);
    const units = (v, u) => v + NNBSP + u;
    const D = {};
    const DF = opts => { const k = JSON.stringify(opts); return D[k] || (D[k] = new Intl.DateTimeFormat(loc, Object.assign({ timeZone: "UTC" }, opts))); };
    const asDate = iso => iso instanceof Date ? iso : new Date(iso + "T00:00:00Z");
    const clean = s => s.replace(/\./g, "").replace(/,\s*$/, "");
    const date = {
      short: iso => clean(DF({ weekday: "short", day: "numeric", month: "short" }).format(asDate(iso))),       // lun 16 nov · Mon, Nov 16
      wd: iso => clean(DF({ weekday: "short", day: "numeric" }).format(asDate(iso))),                            // lun 16 · Mon 16
      day: iso => clean(DF({ day: "numeric", month: "short" }).format(asDate(iso))),                               // 16 nov · Nov 16
      medium: iso => clean(DF({ day: "numeric", month: "short", year: "numeric" }).format(asDate(iso))),           // 16 nov 2026 · Nov 16, 2026
      long: iso => DF({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(asDate(iso)),   // lunes, 16 de noviembre de 2026
      longNoYear: iso => DF({ weekday: "long", day: "numeric", month: "long" }).format(asDate(iso)),
      month: ym => clean(DF({ month: "short", year: "2-digit" }).format(asDate(ym + "-01"))),                      // nov 26 · Nov 26
      range: (a, b) => { const A = asDate(a), B = asDate(b); const same = A.getUTCMonth() === B.getUTCMonth() && A.getUTCFullYear() === B.getUTCFullYear();
        if (es) return same ? `${A.getUTCDate()}–${B.getUTCDate()} ${clean(DF({ month: "short" }).format(B))} ${B.getUTCFullYear()}` : `${date.day(a)} – ${date.medium(b)}`;
        return same ? `${clean(DF({ month: "short" }).format(A))} ${A.getUTCDate()}–${B.getUTCDate()}, ${B.getUTCFullYear()}` : `${date.day(a)} – ${date.medium(b)}`; },
    };
    const hhmm = min => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
    const duration = min => { if (min < 60) return `${Math.round(min)}${NNBSP}min`; const h = Math.floor(min / 60), m = Math.round(min - 60 * h); return m ? `${h}${NNBSP}h${NNBSP}${String(m).padStart(2, "0")}` : `${h}${NNBSP}h`; };
    return { lang, loc, es, MINUS, NNBSP, int, dec, fix, pct, pts, money, price, signed, units, date, hhmm, duration };
  }

  /* ---------- tooltips: cualquier elemento con data-tip (texto) o data-tip-html */
  let tipEl = null, tipFor = null, tipTimer = null;
  function showTip(el) {
    const txt = el.getAttribute("data-tip"), html = el.getAttribute("data-tip-html");
    if (!txt && !html) return;
    if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "tip"; tipEl.setAttribute("role", "tooltip"); document.body.appendChild(tipEl); }
    if (html) tipEl.innerHTML = html; else tipEl.textContent = txt;
    tipEl.style.display = "block"; tipFor = el;
    const r = el.getBoundingClientRect(), tw = tipEl.offsetWidth, th = tipEl.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.bottom + 8;
    if (y + th > vh - 8) y = r.top - th - 8;
    x = Math.max(8, Math.min(vw - tw - 8, x));
    tipEl.style.left = x + "px"; tipEl.style.top = y + "px";
  }
  function hideTip() { clearTimeout(tipTimer); if (tipEl) tipEl.style.display = "none"; tipFor = null; }
  function tooltips(root) {
    root = root || document;
    root.addEventListener("mouseover", ev => { const el = ev.target.closest && ev.target.closest("[data-tip],[data-tip-html]"); if (!el || el === tipFor) return; clearTimeout(tipTimer); tipTimer = setTimeout(() => showTip(el), 140); });
    root.addEventListener("mouseout", ev => { const el = ev.target.closest && ev.target.closest("[data-tip],[data-tip-html]"); if (el && (!ev.relatedTarget || !el.contains(ev.relatedTarget))) hideTip(); });
    root.addEventListener("focusin", ev => { const el = ev.target.closest && ev.target.closest("[data-tip],[data-tip-html]"); if (el) showTip(el); });
    root.addEventListener("focusout", hideTip);
    document.addEventListener("keydown", ev => { if (ev.key === "Escape") hideTip(); });
    window.addEventListener("scroll", hideTip, { passive: true });
  }

  /* ---------- descarga de texto (CSV) */
  function download(name, text, type) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type || "text/csv;charset=utf-8" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }


  /* ---------- configuración: idioma y tema (claro por defecto; el oscuro sólo si se elige o viene en la URL) */
  const CFG_T = { es: { btn: "Configuración", lang: "Idioma", theme: "Tema", light: "Claro", dark: "Oscuro" }, en: { btn: "Settings", lang: "Language", theme: "Theme", light: "Light", dark: "Dark" } };
  const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  function applyTheme(t) { if (t === "dark") document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme; }
  function settings(opts) {
    const btn = opts.button; let pop = document.getElementById("cfgPop");
    if (!pop) { pop = document.createElement("div"); pop.id = "cfgPop"; pop.className = "cfg-pop"; pop.setAttribute("role", "dialog"); btn.parentNode.appendChild(pop); }
    const state = { lang: opts.lang || "es", theme: opts.theme === "dark" ? "dark" : "light" };
    function render() {
      const T = CFG_T[state.lang] || CFG_T.es;
      document.documentElement.lang = state.lang;
      const title = document.querySelector("[data-app-title]");
      if (title) {
        const name = title.getAttribute("data-title-" + state.lang);
        if (name) { title.textContent = name; document.title = name; }
      }
      const back = document.querySelector(".portfolio-return");
      if (back) {
        const u = new URL(back.getAttribute("data-home"), location.href);
        u.searchParams.set("lang", state.lang); u.searchParams.set("theme", state.theme);
        u.hash = "proyectos"; back.href = u.href;
        back.textContent = state.lang === "en" ? "← Back to website" : "← Volver al sitio";
      }
      try { localStorage.setItem("sf-portfolio-lang", state.lang); localStorage.setItem("sf-portfolio-theme", state.theme); } catch (_) {}

      btn.innerHTML = GEAR + `<span>${T.btn}</span>`; btn.setAttribute("aria-label", T.btn); btn.setAttribute("aria-haspopup", "dialog"); btn.setAttribute("aria-expanded", String(pop.classList.contains("open")));
      pop.setAttribute("aria-label", T.btn);
      pop.innerHTML = `<div class="cfg-row"><span class="lbl">${T.lang}</span><div class="tog sm"><button type="button" data-lang="es" class="${state.lang === "es" ? "on" : ""}">Español</button><button type="button" data-lang="en" class="${state.lang === "en" ? "on" : ""}">English</button></div></div>` +
        `<div class="cfg-row"><span class="lbl">${T.theme}</span><div class="tog sm"><button type="button" data-theme="light" class="${state.theme !== "dark" ? "on" : ""}">${T.light}</button><button type="button" data-theme="dark" class="${state.theme === "dark" ? "on" : ""}">${T.dark}</button></div></div>`;
      pop.querySelectorAll("[data-lang]").forEach(b => { b.onclick = () => { if (b.dataset.lang === state.lang) return; state.lang = b.dataset.lang; render(); if (opts.onLang) opts.onLang(state.lang); }; });
      pop.querySelectorAll("[data-theme]").forEach(b => { b.onclick = () => { if (b.dataset.theme === state.theme) return; state.theme = b.dataset.theme; applyTheme(state.theme); render(); if (opts.onTheme) opts.onTheme(state.theme); }; });
    }
    function open() { pop.classList.add("open"); render(); const f = pop.querySelector("button.on") || pop.querySelector("button"); if (f) f.focus(); }
    function close(refocus) { if (!pop.classList.contains("open")) return; pop.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); if (refocus) btn.focus(); }
    btn.addEventListener("click", ev => { ev.stopPropagation(); pop.classList.contains("open") ? close() : open(); });
    pop.addEventListener("click", ev => ev.stopPropagation()); // al re-renderizar, el botón pulsado ya no está en el DOM y el cierre por clic afuera lo confundiría
    document.addEventListener("click", ev => { if (!pop.contains(ev.target) && !btn.contains(ev.target)) close(); });
    document.addEventListener("keydown", ev => { if (ev.key === "Escape") close(true); });
    applyTheme(state.theme); render();
    return { set(s) { Object.assign(state, s); applyTheme(state.theme); render(); }, close, state };
  }

  return { fmt, tooltips, hideTip, download, settings, applyTheme, MINUS, NNBSP };
})();
