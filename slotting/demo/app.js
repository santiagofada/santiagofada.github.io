/* Warehouse Optimizer · aplicación */
(function(){
"use strict";
const SVGNS = "http://www.w3.org/2000/svg";
const el = (tag, attrs, parent) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const IN_PER_M = 39.3701;
const FAM_COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"];
const POLICY_COLOR = {family: "var(--s1)", demand: "var(--s2)", current: "var(--s3)"};
const POLICIES = ["current", "demand", "family"];
const VIEWS = ["ops", "plan", "data"];

/* ---------------- textos ---------------- */
const T = {
  es: {
    about_btn: "Cómo funciona", close: "Cerrar",
    nav_data: "Datos", nav_plan: "Estrategias", nav_ops: "Operación diaria", l_scenario: "Escenario",
    context: "<b>Depósito de e-commerce</b>: 8 pasillos y 1.125 pedidos por día recolectados a pie. Warehouse Optimizer decide dónde guardar cada producto y cuánto esperar para agrupar pedidos, de modo que el equipo camine menos, y arma las instrucciones de cada día.", ctx_link: "Cómo funciona →",
    l_wh: "Depósito", l_policy: "Dónde guardar cada producto", l_wait: "Cuánto esperar para agrupar pedidos", l_day: "Día",
    p_current: "Como hoy", p_demand: "Los más pedidos cerca del despacho", p_family: "Cada familia en un pasillo",
    h_current: "Cada producto se repone donde haya lugar libre. Es la operación actual.", no_wait: "Sin agrupar",
    h_demand: "Lo más pedido, cerca del despacho. La regla clásica, que mira cada producto por separado.",
    h_family: "Cada familia de productos en un mismo pasillo, porque un pedido nunca mezcla familias.",
    wait_hint: w => `Tiempo medio que un pedido espera hasta salir en un viaje. Sin agrupar (${w}) los pedidos salen por orden de llegada; esperar más junta pedidos que van a los mismos pasillos: menos caminata, despacho más tarde.`,
    family: "Familia", others: n => `Otras ${n} familias`, target_layer: "Ver el pasillo asignado a cada familia", no_target: "esta estrategia no asigna pasillos", route: "Recorrido del viaje", dock: "muelle",
    /* planificación */
    plan_title: "Estrategias", plan_sub: "Qué pasa si cambiamos dónde guardamos los productos y cuánto esperamos para agrupar pedidos, simulado semana a semana.",
    map_title: w => `Semana ${w} · dónde está cada familia`,
    trip: (k, n, a, m) => `Viaje ${k} de ${n} · ${a} pasillos · ${m} m`,
    week: w => `Semana ${w}`, of10: "de 10 · el plan entra de a poco, con cada reposición",
    bay: (id, a) => `Pasillo ${a} · ${id}`, slots: "ubicaciones ocupadas", other_fam: "otras familias", target_of: "objetivo del plan",
    k_m: "Metros caminados por viaje", k_aisles: "Pasillos visitados por viaje", k_km: "Km caminados por día", k_km_s: "todo el equipo",
    k_wait: "Espera de cada pedido", k_wait_s: "hasta salir en un viaje", k_inplan: "Productos ya en el pasillo que les toca", k_inplan_s: "según la estrategia elegida",
    k_reloc: "Productos que cambiaron de lugar", k_reloc_s: "acumulado en 10 semanas",
    col_ind: "Indicador", col_strategy: "Estrategia elegida", col_base: "Como hoy", col_delta: "Diferencia", na: "no aplica",
    i_m: "Promedio de la semana. El operario entra a un pasillo y lo recorre entero, así que la caminata depende de cuántos pasillos visita.",
    i_aisles: q => `Pasillos distintos que visita un viaje de ${q} pedidos.`,
    i_km: n => `Metros por viaje multiplicados por los ${n} viajes diarios de este depósito.`,
    i_wait: "Tiempo medio que un pedido espera a que salga su viaje. Agrupar pedidos por pasillo exige esperar más: es la decisión a tomar.",
    i_inplan: "Parte de la demanda cuyos productos ya están en el pasillo que les asigna el plan. Entra sola, con las reposiciones.",
    i_reloc: "Reposiciones que cambiaron un producto de lugar en lo que va del período. Reponer en el pasillo del plan muda menos que reponer donde haya lugar.",
    cap: "Como hoy: productos donde están y pedidos recolectados por orden de llegada, en la misma semana.",
    summary: s => {
      const place = {current: "los productos como están hoy", demand: "los productos ubicados por rotación", family: "cada familia en un pasillo"}[s.policy];
      const group = s.window === 1 ? "los pedidos por orden de llegada" : `los pedidos agrupados por pasillo con ${s.wait} de espera`;
      if (s.policy === "current" && s.window === 1) return `<b>Operación actual.</b> En la semana ${s.week} un viaje camina <b>${s.m} m</b> y entra a ${s.aisles} de los ${s.n_aisles} pasillos.`;
      const gain = s.pct > 0 ? `<b>${s.pct} % menos</b> que la operación actual` : s.pct < 0 ? `<b>${-s.pct} % más</b> que la operación actual` : `lo mismo que la operación actual`;
      const cost = s.dwait > 0 ? `, a cambio de <b>${s.dwait} min más</b> de espera por pedido` : ", sin esperar más";
      return `Con ${place} y ${group}, en la semana ${s.week} un viaje camina <b>${s.m} m</b> y entra a ${s.aisles} pasillos: ${gain}${cost}.`;
    },
    table: "Ver como tabla",
    evo_title: "Metros por viaje, semana a semana", evo_sub: "Con la espera elegida, para cada forma de guardar los productos. La mejora llega de a poco porque nada se reordena de golpe.",
    trade_title: "Cuánto esperar y cuánto caminar", trade_sub: "Cada punto es una espera posible: cuanto más se espera para agrupar, menos se camina. Elegí un punto para cargar ese escenario.",
    s_base: "Como hoy, sin agrupar", s_current: "Como hoy, agrupando", s_demand: "Los más pedidos cerca del despacho", s_family: "Cada familia en un pasillo",
    x_week: w => `sem. ${w}`, x_wait: "espera media por pedido", y_m: "metros por viaje",
    /* operación */
    ops_title: "Operación diaria", ops_trips_h: "Viajes de recolección del día", ops_invite: "Elegí un viaje para ver su recorrido en el plano. Cada viaje junta 25 pedidos.", sim_h: "Cómo se armaron los viajes de este día",
    ops_lead: s => `<b>${s.date}</b>: ${s.n} pedidos en <b>${s.trips} viajes</b> y <b>${s.km} km</b> caminados, ${s.cmp}. Cada viaje entra a ${s.aisles} pasillos en lugar de ${s.aislesBase}.`,
    ops_cmp: (d, p, sign) => sign > 0 ? `${d} km menos (${p} %) que recolectando por orden de llegada` : sign < 0 ? `${d.replace("−", "")} km más (${p} %) que recolectando por orden de llegada` : "lo mismo que recolectando por orden de llegada",
    g_arrival: "pedidos por orden de llegada", g_group: w => `pedidos agrupados por pasillo, ${w} de espera`,
    ops_pools: (n, w, q) => w === 1 ? `Llegaron ${n} pedidos; cada ${q} forman un viaje, en orden de llegada.` : `Llegaron ${n} pedidos; se esperan ${q * w} y se reparten en ${w} viajes que entran a los mismos pasillos.`,
    ops_trips_hint: h => `Los pasillos de cada viaje salen de los productos de cada pedido y de dónde está cada uno según el ${h}.`,
    k_trips: "viajes", k_per_trip: q => `${q} pedidos por viaje`, k_orders: "pedidos", k_walk: "caminata del día", k_aisles_trip: "pasillos por viaje",
    aisles_w: "pasillos", slots_w: "ubicaciones", ref_week: k => `semana ${k}`, loading_day: "Cargando el día…", load_error: "No se pudo cargar el día.",
    th_trip: "Viaje", th_time: "Hora", th_orders: "Pedidos", th_lines: "Ítems", th_aisles: "Pasillos", th_m: "Metros", th_order: "Pedido", th_fam: "Familia",
    f_new: "Llega mercadería: ¿dónde guardarla?", f_product: "Producto", f_qty: "Unidades", f_placeholder: "número de producto", f_eg: n => `p. ej. ${n}`, f_random: "probar con un producto cualquiera", rule_h: "Cómo se decide cada reposición",
    f_hint: "Escribí el número del producto que llega. La cantidad va a la instrucción; el destino depende del stock del producto, de la estrategia y de los huecos libres.",
    match_line: (num, fam, loc, u) => `${num} · fam. ${fam} · ${loc} · ${u} unid.`, match_short: (num, fam) => `producto ${num} · familia ${fam}`, no_match: "Sin coincidencias",
    reco_title: "Recomendación", reco_add: "Agregar a la lista", reco_discard: "Descartar", reco_stock: "stock ahora", reco_now: "ubicación actual", reco_plan: "pasillo del plan",
    reco_selected: (num, loc) => `Producto ${num}: destino recomendado ${loc}`, manual_tag: "manual",
    why_units: "Todavía tiene unidades: se repone en su ubicación actual.", why_fits: "Se agotó, pero ya está en el pasillo que le asigna el plan: se repone ahí.",
    why_planned: "Se agotó y está fuera de su pasillo del plan: va al hueco libre de ese pasillo más cercano a su lugar del plan.",
    why_nearest: "Se agotó y su pasillo del plan no tiene lugar: va al pasillo más cercano con hueco libre.",
    why_random: "Se agotó: con la política actual va a una ubicación libre al azar.", why_chance: "Se agotó; con la política actual, una de cada diez veces se repone en el lugar.",
    why_nofree: "No hay huecos libres: se repone en el lugar.",
    a_move_full: (a, n) => `Mover al pasillo ${a} · estantería ${n}`, a_place_full: (a, n) => `Ubicar en pasillo ${a} · estantería ${n}`, a_random_full: (a, n) => `Mover a hueco libre, pasillo ${a} · estantería ${n}`,
    restock_note: h => `Cada instrucción se decide con el stock conocido en ese momento: el ${h}, menos lo recolectado hasta entonces, más las reposiciones anteriores, en el mismo orden en que se procesan. Las reposiciones agregadas a mano usan el estado al cierre del día y se encadenan entre sí.`,
    vs_arrival: "vs. orden de llegada", same_arrival: "igual que por orden de llegada",
    trip_row: (k, a, m) => `Viaje ${k} · ${a} pasillos · ${m} m`, trip_meta: (t1, t2, n, l) => `${t1}–${t2} · ${n} pedidos · ${l} líneas`,
    aisles_list: a => `pasillos ${a}`,
    ops_selected: (k, a, m) => `Viaje ${k} · pasillos ${a} · ${m} m`,
    ops_sim: (m, mv, mb, mvb) => `Simulación del día completo: ${m} m por viaje y ${mv} productos cambiados de lugar. Con la operación actual, el mismo día: ${mb} m y ${mvb}.`,
    csv_trips: "Exportar viajes (CSV)", csv_restock: "Exportar reposiciones (CSV)",
    ops_restock_h: "Reposiciones de hoy",
    restock_summary: (n, mv, mvb, h) => `${n} reposiciones desde las ${h}. Sólo ${mv} productos cambian de lugar; con la operación actual serían ${mvb}.`,
    state_at: h => `estado del depósito a las ${h}`,
    rule_current: "Política actual: si al producto le quedan unidades se repone en el lugar; si se agotó, va a una ubicación libre al azar.",
    rule_plan: "Regla: si al producto le quedan unidades se repone en el lugar; si se agotó, va a una ubicación libre de su pasillo del plan. Nunca se mueve un producto que no se agotó.",
    r_time: "Hora", r_sku: "Producto", r_fam: "Familia", r_units: "Unid.", r_from: "Ubicación actual", r_to: "Destino", r_act: "Instrucción",
    a_inplace: "Reponer en el lugar", a_move: a => `Mover al pasillo ${a}`, a_place: a => `Ubicar en pasillo ${a}`, a_random: a => `Mover a hueco libre, pasillo ${a}`,
    loc: (a, n) => `Pasillo ${a} · estantería ${n}`,
    /* datos */
    data_title: "Datos", data_period: (a, b) => `Historial de pedidos del ${a} al ${b}`, data_lead: "Lo que se midió en seis meses de pedidos antes de proponer una estrategia.", fields_h: "campos",
    src_h: "Fuentes", src_source: "Fuente", src_volume: "Volumen", src_fields: "Campos",
    src_orders: "Pedidos", src_layout: "Plano del depósito", src_restocks: "Reposiciones",
    src_orders_v: (l, o) => `${o} pedidos · ${l} ítems`, src_layout_v: (a, l) => `${l} ubicaciones · ${a} pasillos`,
    src_restocks_v: (n, m) => `${n} reposiciones · ${m} cambios de lugar`,
    src_trips: n => `${n} viajes de recolección`, src_pairs: n => `${n} distancias a pie entre estanterías`, src_period: (a, b) => `del ${a} al ${b}`,
    q_h: "Calidad y alcance",
    f_located: "Ítems con ubicación conocida", f_products: "Productos activos", f_products_s: n => `de ${n} en stock`, f_families: "Familias de productos",
    f_free: "Ubicaciones libres", f_free_s: p => `${p} % del total`, f_perday: "Pedidos por día", f_split: "Período de estimación y de prueba",
    f_split_v: (a, b, c) => `${a} → ${b} → ${c}`, f_split_p: (o1, o2) => `Las estrategias se estiman con ${o1} pedidos y se evalúan sobre ${o2} posteriores.`,
    f_quality_p: "Todos los ítems se asocian a una ubicación y un producto conocidos.",
    i1h: "Demanda concentrada", i1s: (p, h) => `El 20 % de los productos explica el <b>${p} % de los ítems pedidos</b>; ${h} productos hacen la mitad.`,
    i1x: "productos, del más pedido al menos pedido", i1y: "ítems acumulados",
    i2h: "Pedidos chicos", i2s: (m, q) => `Entre 2 y 5 ítems por pedido, <b>${m} en promedio</b>. Un viaje de ${q} pedidos reúne unos ${Math.round(+String(m).replace(",", ".") * q)} ítems.`,
    i2l: k => `${k} ítems`,
    i3h: "Una familia por pedido", i3s: p => `El <b>${p} % de los pedidos</b> piden productos de una sola familia. Es la señal que permite agrupar por pasillo.`,
    i4h: "Afinidad entre productos", i4s: (mx, n) => `Ningún par de productos se pide junto más de lo esperable por azar, así que no conviene acercar productos entre sí (lift máximo <b>${mx}</b> entre ${n} pares frecuentes).`,
    i5h: "Organización actual", i5s: (fa, ao, na) => `Cada familia está repartida en <b>${fa} pasillos</b> de ${na}; un pedido toca ${ao} pasillos y un viaje entra a casi todos.`,
    i6h: "Qué se mide", i6s: "Distancia caminada con recorrido en S: el operario entra a un pasillo y lo recorre entero. No se modela congestión ni tiempo de manipulación.",
    /* cómo funciona */
    about_title: "Cómo funciona", about_lead: "Una herramienta para decidir cómo organizar un depósito que recolecta pedidos a pie: dónde guardar cada producto, cuánto esperar para agrupar pedidos y dónde reponer la mercadería que llega.",
    solve_h: "Qué resuelve", solve_items: ["Mide cuánto camina el equipo con la organización actual y cuánto caminaría con cada alternativa, simulando semana a semana.", "Arma las instrucciones de cada día: qué pedidos van juntos en cada viaje y dónde se repone cada producto que llega.", "Muestra el precio de cada mejora: agrupar pedidos exige esperar más antes de despachar; la operación elige el punto."], m_h: "Cómo se calcula",
    not_h: "Qué no hace", not_p: "No reordena el depósito de golpe: el cambio entra sólo cuando un producto se agota y se repone. No modela congestión entre operarios ni el tiempo de manipular cada producto: sólo la distancia caminada.",
    c1h: "Medir antes de optimizar", c1p: "Antes de usar un patrón se verifica que exista. En estos pedidos los productos no se compran juntos más que por azar; lo único real es que un pedido nunca mezcla familias. La estrategia usa eso y nada más.",
    c2h: "Partir de cómo está", c2p: "Nada se reordena de golpe. La simulación arranca con el depósito como está y el plan entra solo cuando un producto se agota y se repone.",
    c3h: "Sin movimientos adicionales", c3p: "Un producto que ya está en su pasillo se repone en el lugar. Resultado: menos productos cambian de lugar que hoy.",
    c4h: "Caminata contra espera", c4p: "Caminar menos exige esperar más para agrupar pedidos. La herramienta muestra la curva completa; la operación elige el punto.",
    need_h: "Qué hace falta para aplicarlo", need_p: "Historial de pedidos con sus líneas, plano del depósito con distancias y registro de reposiciones. Con eso se calibra el simulador y se evalúan políticas antes de mover nada.",
    else_h: "Dónde más sirve", else_p: "Armado de estaciones en una cocina o un local, ubicación en góndola, agrupación de pedidos para reparto: cualquier operación donde el orden físico define el tiempo.",
    arch_h: "Cómo está construido", arch1h: "Motor", arch1p: "Modelos, simulador y reglas, en Python. Corre por lotes sobre el historial y produce los escenarios.",
    arch2h: "Contrato de datos", arch2p: "Escenarios, estados y días de referencia en un formato fijo. Hoy archivos estáticos; mañana una API, sin tocar las pantallas.",
    arch3h: "Pantallas y lógica en vivo", arch3p: "Interfaz estática. Las reglas del día (recorridos, agrupación) corren en el navegador, validadas contra el motor.",
    data_h: "Sobre los datos",
    data_note: d => `Los datos son un conjunto de demostración: un depósito de e-commerce de ${d.n_aisles} pasillos, ${d.n_locations} ubicaciones, ${d.n_skus} productos y ${d.n_families} familias, con seis meses de pedidos, generado para reproducir la forma de una operación de este tipo. Cada escenario es una simulación propia, precalculada: indicadores, plano, viajes y reposiciones de un escenario salen de la misma corrida. Ninguna cifra proviene de una operación real.`,
    foot: "Warehouse Optimizer · conjunto de datos de demostración. El origen de los datos y el alcance de esta versión se explican en «Cómo funciona».",
    loading: "Cargando el depósito grande…",
  },
  en: {
    about_btn: "How it works", close: "Close",
    nav_data: "Data", nav_plan: "Strategies", nav_ops: "Daily operations", l_scenario: "Scenario",
    context: "<b>E-commerce warehouse</b>: 8 aisles and 1,125 orders a day picked on foot. Warehouse Optimizer decides where to store each product and how long to wait to group orders so the team walks less, and produces each day's instructions.", ctx_link: "How it works →",
    l_wh: "Warehouse", l_policy: "Where to store each product", l_wait: "How long to wait to group orders", l_day: "Day",
    p_current: "As today", p_demand: "Best sellers near dispatch", p_family: "Each family in one aisle",
    h_current: "Every product is restocked wherever there is a free slot. The current operation.", no_wait: "No grouping",
    h_demand: "Best sellers closest to dispatch. The classic rule, product by product.",
    h_family: "Each product family in one aisle, because an order never mixes families.",
    wait_hint: w => `Average time an order waits before leaving in a trip. With no grouping (${w}) orders leave in arrival order; waiting longer groups orders headed to the same aisles: less walking, later dispatch.`,
    family: "Family", others: n => `Other ${n} families`, target_layer: "Show the aisle assigned to each family", no_target: "this strategy assigns no aisles", route: "Trip route", dock: "dock",
    plan_title: "Strategies", plan_sub: "What happens if we change where products are stored and how long we wait to group orders, simulated week by week.",
    map_title: w => `Week ${w} · where each family sits`,
    trip: (k, n, a, m) => `Trip ${k} of ${n} · ${a} aisles · ${m} m`,
    week: w => `Week ${w}`, of10: "of 10 · the plan enters gradually, restock by restock",
    bay: (id, a) => `Aisle ${a} · ${id}`, slots: "occupied slots", other_fam: "other families", target_of: "plan target",
    k_m: "Meters walked per trip", k_aisles: "Aisles visited per trip", k_km: "Km walked per day", k_km_s: "whole team",
    k_wait: "Wait per order", k_wait_s: "until it leaves in a trip", k_inplan: "Products already in their assigned aisle", k_inplan_s: "under the chosen strategy",
    k_reloc: "Products moved to a new slot", k_reloc_s: "cumulative over 10 weeks",
    col_ind: "Indicator", col_strategy: "Chosen strategy", col_base: "As today", col_delta: "Difference", na: "not applicable",
    i_m: "Weekly average. A picker enters an aisle and walks it end to end, so the walk depends on how many aisles a trip visits.",
    i_aisles: q => `Distinct aisles visited by a ${q}-order trip.`,
    i_km: n => `Meters per trip times the ${n} daily trips of this warehouse.`,
    i_wait: "Average time an order waits for its trip to leave. Grouping orders by aisle requires waiting longer: that is the decision.",
    i_inplan: "Share of demand whose products already sit in the aisle the plan assigns them. It comes in on its own, through restocks.",
    i_reloc: "Restocks that moved a product somewhere new so far. Restocking into the planned aisle moves less than restocking wherever there is room.",
    cap: "As today: products where they are and orders picked in arrival order, in the same week.",
    summary: s => {
      const place = {current: "products as they are today", demand: "products placed by turnover", family: "each family in one aisle"}[s.policy];
      const group = s.window === 1 ? "orders in arrival order" : `orders grouped by aisle with a ${s.wait} wait`;
      if (s.policy === "current" && s.window === 1) return `<b>Current operation.</b> In week ${s.week} a trip walks <b>${s.m} m</b> and enters ${s.aisles} of the ${s.n_aisles} aisles.`;
      const gain = s.pct > 0 ? `<b>${s.pct}% less</b> than the current operation` : s.pct < 0 ? `<b>${-s.pct}% more</b> than the current operation` : `the same as the current operation`;
      const cost = s.dwait > 0 ? `, in exchange for <b>${s.dwait} more minutes</b> of wait per order` : ", with no extra wait";
      return `With ${place} and ${group}, in week ${s.week} a trip walks <b>${s.m} m</b> and enters ${s.aisles} aisles: ${gain}${cost}.`;
    },
    table: "Show as a table",
    evo_title: "Meters per trip, week by week", evo_sub: "With the chosen wait, for each way of storing products. The gain builds up gradually because nothing is reshuffled overnight.",
    trade_title: "How long to wait, how far to walk", trade_sub: "Each point is a possible wait: the longer the wait to group, the shorter the walk. Select a point to load that scenario.",
    s_base: "As today, no grouping", s_current: "As today, grouping", s_demand: "Best sellers near dispatch", s_family: "Each family in one aisle",
    x_week: w => `wk ${w}`, x_wait: "average wait per order", y_m: "meters per trip",
    ops_title: "Daily operations", ops_trips_h: "Today's picking trips", ops_invite: "Select a trip to see its route on the map. Each trip bundles 25 orders.", sim_h: "How this day's trips were built",
    ops_lead: s => `<b>${s.date}</b>: ${s.n} orders in <b>${s.trips} trips</b> and <b>${s.km} km</b> walked, ${s.cmp}. Each trip enters ${s.aisles} aisles instead of ${s.aislesBase}.`,
    ops_cmp: (d, p, sign) => sign > 0 ? `${d} km less (${p}%) than picking in arrival order` : sign < 0 ? `${d.replace("−", "")} km more (${p}%) than picking in arrival order` : "the same as picking in arrival order",
    g_arrival: "orders in arrival order", g_group: w => `orders grouped by aisle, ${w} wait`,
    ops_pools: (n, w, q) => w === 1 ? `${n} orders arrived; every ${q} form a trip, in arrival order.` : `${n} orders arrived; batches of ${q * w} are split into ${w} trips that enter the same aisles.`,
    ops_trips_hint: h => `The aisles of each trip come from the products of each order and from where each one sits in the ${h}.`,
    k_trips: "trips", k_per_trip: q => `${q} orders per trip`, k_orders: "orders", k_walk: "distance walked today", k_aisles_trip: "aisles per trip",
    aisles_w: "aisles", slots_w: "slots", ref_week: k => `week ${k}`, loading_day: "Loading the day…", load_error: "The day could not be loaded.",
    th_trip: "Trip", th_time: "Time", th_orders: "Orders", th_lines: "Items", th_aisles: "Aisles", th_m: "Meters", th_order: "Order", th_fam: "Family",
    f_new: "Goods arriving: where to store them?", f_product: "Product", f_qty: "Units", f_placeholder: "product number", f_eg: n => `e.g. ${n}`, f_random: "try any product", rule_h: "How each restock is decided",
    f_hint: "Type the number of the product arriving. The quantity goes into the instruction; the destination depends on the product's stock, the strategy and the free slots.",
    match_line: (num, fam, loc, u) => `${num} · fam. ${fam} · ${loc} · ${u} units`, match_short: (num, fam) => `product ${num} · family ${fam}`, no_match: "No matches",
    reco_title: "Recommendation", reco_add: "Add to the list", reco_discard: "Discard", reco_stock: "stock now", reco_now: "current location", reco_plan: "planned aisle",
    reco_selected: (num, loc) => `Product ${num}: recommended destination ${loc}`, manual_tag: "manual",
    why_units: "It still has units: it is refilled in its current location.", why_fits: "It ran out, but it already sits in the aisle the plan assigns it: refilled there.",
    why_planned: "It ran out and sits outside its planned aisle: it goes to the free slot of that aisle closest to its planned place.",
    why_nearest: "It ran out and its planned aisle has no room: it goes to the nearest aisle with a free slot.",
    why_random: "It ran out: under the current policy it goes to a random free slot.", why_chance: "It ran out; under the current policy, one time in ten it is refilled in place.",
    why_nofree: "No free slots: refilled in place.",
    a_move_full: (a, n) => `Move to aisle ${a} · bay ${n}`, a_place_full: (a, n) => `Place in aisle ${a} · bay ${n}`, a_random_full: (a, n) => `Move to free slot, aisle ${a} · bay ${n}`,
    restock_note: h => `Each instruction is decided with the stock known at that moment: the ${h}, minus what was picked so far, plus the earlier restocks, in the same order they are processed. Restocks added by hand use the end-of-day state and chain on each other.`,
    vs_arrival: "vs. arrival order", same_arrival: "same as arrival order",
    trip_row: (k, a, m) => `Trip ${k} · ${a} aisles · ${m} m`, trip_meta: (t1, t2, n, l) => `${t1}–${t2} · ${n} orders · ${l} lines`,
    aisles_list: a => `aisles ${a}`,
    ops_selected: (k, a, m) => `Trip ${k} · aisles ${a} · ${m} m`,
    ops_sim: (m, mv, mb, mvb) => `Full-day simulation: ${m} m per trip and ${mv} products moved to a new slot. Under the current operation, same day: ${mb} m and ${mvb}.`,
    csv_trips: "Export trips (CSV)", csv_restock: "Export restocks (CSV)",
    ops_restock_h: "Today's restocks",
    restock_summary: (n, mv, mvb, h) => `${n} restocks from ${h} on. Only ${mv} products move to a new slot; under the current operation it would be ${mvb}.`,
    state_at: h => `warehouse state as of ${h}`,
    rule_current: "Current policy: a product with units left is refilled in place; one that ran out goes to a random free slot.",
    rule_plan: "Rule: a product with units left is refilled in place; one that ran out goes to a free slot in its planned aisle. A product that did not run out is never moved.",
    r_time: "Time", r_sku: "Product", r_fam: "Family", r_units: "Units", r_from: "Current location", r_to: "Destination", r_act: "Instruction",
    a_inplace: "Refill in place", a_move: a => `Move to aisle ${a}`, a_place: a => `Place in aisle ${a}`, a_random: a => `Move to free slot, aisle ${a}`,
    loc: (a, n) => `Aisle ${a} · bay ${n}`,
    data_title: "Data", data_period: (a, b) => `Order history from ${a} to ${b}`, data_lead: "What was measured over six months of orders before proposing a strategy.", fields_h: "fields",
    src_h: "Sources", src_source: "Source", src_volume: "Volume", src_fields: "Fields",
    src_orders: "Orders", src_layout: "Warehouse map", src_restocks: "Restocks",
    src_orders_v: (l, o) => `${o} orders · ${l} items`, src_layout_v: (a, l) => `${l} slots · ${a} aisles`,
    src_restocks_v: (n, m) => `${n} restocks · ${m} relocations`,
    src_trips: n => `${n} picking trips`, src_pairs: n => `${n} walking distances between bays`, src_period: (a, b) => `from ${a} to ${b}`,
    q_h: "Quality and scope",
    f_located: "Items with a known location", f_products: "Active products", f_products_s: n => `of ${n} in stock`, f_families: "Product families",
    f_free: "Free slots", f_free_s: p => `${p}% of the total`, f_perday: "Orders per day", f_split: "Estimation and test periods",
    f_split_v: (a, b, c) => `${a} → ${b} → ${c}`, f_split_p: (o1, o2) => `Strategies are estimated on ${o1} orders and evaluated on ${o2} later ones.`,
    f_quality_p: "Every item maps to a known slot and product.",
    i1h: "Concentrated demand", i1s: (p, h) => `20% of the products account for <b>${p}% of the items ordered</b>; ${h} products make half of them.`,
    i1x: "products, from most to least ordered", i1y: "cumulative items",
    i2h: "Small orders", i2s: (m, q) => `Between 2 and 5 items per order, <b>${m} on average</b>. A ${q}-order trip collects about ${Math.round(+String(m).replace(",", ".") * q)} items.`,
    i2l: k => `${k} items`,
    i3h: "One family per order", i3s: p => `<b>${p}% of orders</b> contain products of a single family. That is the signal that allows grouping by aisle.`,
    i4h: "Affinity between products", i4s: (mx, n) => `No pair of products is ordered together more than chance would predict, so there is no point in placing products next to each other (maximum lift <b>${mx}</b> over ${n} frequent pairs).`,
    i5h: "Current organization", i5s: (fa, ao, na) => `Each family is spread over <b>${fa} aisles</b> of ${na}; an order touches ${ao} aisles and a trip enters almost all of them.`,
    i6h: "What is measured", i6s: "Walking distance with an S-shaped route: a picker enters an aisle and walks it end to end. Congestion and handling time are not modeled.",
    about_title: "How it works", about_lead: "A tool for deciding how to organize a warehouse where orders are picked on foot: where to store each product, how long to wait to group orders and where to restock incoming goods.",
    solve_h: "What it solves", solve_items: ["It measures how far the team walks with the current layout and how far it would walk with each alternative, simulated week by week.", "It produces each day's instructions: which orders go together in each trip and where each incoming product is restocked.", "It shows the price of every gain: grouping orders means waiting longer before dispatch; the operation picks the point."], m_h: "How it is calculated",
    not_h: "What it does not do", not_p: "It does not reshuffle the warehouse overnight: the change enters only when a product runs out and is restocked. It does not model congestion between pickers or the time to handle each product: only the distance walked.",
    c1h: "Measure before optimizing", c1p: "A pattern is verified before it is used. In these orders, products do not show up together more than chance predicts; the only real pattern is that an order never mixes families. The plan uses that and nothing else.",
    c2h: "Start from where you are", c2p: "Nothing is reshuffled overnight. The simulation starts with the warehouse as it is and the plan enters only when a product runs out and is restocked.",
    c3h: "No extra moves", c3p: "A product already in its aisle is refilled in place. Result: fewer products change slot than today.",
    c4h: "Walking against waiting", c4p: "Walking less requires waiting longer to group orders. The tool shows the whole curve; the operation picks the point.",
    need_h: "What it takes to apply it", need_p: "Order history with its lines, a warehouse map with distances and a restocking log. With that the simulator is calibrated and policies are evaluated before anything moves.",
    else_h: "Where else it applies", else_p: "Station layout in a kitchen or a store, shelf placement, grouping orders for delivery: any operation where physical order drives time.",
    arch_h: "How it is built", arch1h: "Engine", arch1p: "Models, simulator and rules, in Python. Runs in batch over the history and produces the scenarios.",
    arch2h: "Data contract", arch2p: "Scenarios, states and reference days in a fixed format. Static files today; an API tomorrow, without touching the screens.",
    arch3h: "Screens and live logic", arch3p: "Static interface. The day's rules (routes, grouping) run in the browser, validated against the engine.",
    data_h: "About the data",
    data_note: d => `The data is a demonstration set: an e-commerce warehouse with ${d.n_aisles} aisles, ${d.n_locations} slots, ${d.n_skus} products and ${d.n_families} families and six months of orders, generated to reproduce the shape of this kind of operation. Every scenario is its own precomputed simulation: the indicators, the map, the trips and the restocks of a scenario come from the same run. No figure comes from a real operation.`,
    foot: "Warehouse Optimizer · demonstration dataset. The origin of the data and the scope of this version are explained in “How it works”.",
    loading: "Loading the large warehouse…",
  },
};

/* ---------------- estado ---------------- */
const Q = new URLSearchParams(location.search);
const pref = k => { try { return localStorage.getItem("sf-portfolio-"+k); } catch (_) { return null; } };
document.documentElement.dataset.theme = (Q.get("theme") || pref("theme")) === "dark" ? "dark" : "light";
const WHS = window.WH_INDEX.warehouses;
const S = {
  wh: WHS.some(w => w.id === Q.get("wh")) ? Q.get("wh") : window.WH_INDEX.default,
  policy: POLICIES.includes(Q.get("policy")) ? Q.get("policy") : "family",
  window: Number.isFinite(+Q.get("wait")) && +Q.get("wait")>=1 ? Math.round(+Q.get("wait")) : 4,
  week: Math.min(10, Math.max(1, Math.round(Number(Q.get("week")) || 10))),
  day: Math.min(9, Math.max(0, Q.get("day") == null || !Number.isFinite(Number(Q.get("day"))) ? 9 : Math.round(Number(Q.get("day"))))),
  view: VIEWS.includes(Q.get("view")) ? Q.get("view") : "ops",
  lang: (Q.get("lang") || pref("lang")) === "en" ? "en" : "es",
  target: Q.get("target") !== "0",
  tour: Q.get("tour") === "1",
  trip: 0, playing: false, selTrip: Math.max(0,Math.min(100000,Math.floor(Number(Q.get("trip"))||0))),
};
let D = null, L = null, G = null, COST = null, SKU_NUM = null, SKU_FAM = null, AISLE_OF_BAY = null;
let F = Base.fmt(S.lang);
const t = (k, ...a) => { const v = T[S.lang][k]; return typeof v === "function" ? v(...a) : v; };
const fmt = (n, d = 0) => F.fix(n, d);
const waitLabel = min => F.duration(min);
const hhmm = min => F.hhmm(min);
const dateLong = iso => F.date.long(iso);
const dateShort = iso => F.date.day(iso);
const decode = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const run = () => D.runs[`${S.policy}:${S.window}`];
const baseRun = () => D.runs["current:1"];
const windowsOf = policy => Object.values(D.runs).filter(r => r.policy === policy).map(r => r.window).sort((a, b) => a - b);
const famName = rank => `${t("family")} ${rank + 1}`;
const FIELD_EN = {"pedido": "order", "viaje": "trip", "fecha y hora": "date and time", "producto": "product", "familia": "family", "ubicación": "slot", "cantidad": "quantity",
  "pasillo": "aisle", "estantería": "bay", "coordenadas": "coordinates", "distancia a pie entre estanterías": "walking distance between bays",
  "ubicación de origen": "source slot", "ubicación de destino": "destination slot"};
const fieldName = f => S.lang === "en" ? (FIELD_EN[f] || f) : f;
const famColor = rank => { const i = D.families.findIndex(f => f.rank === rank); return i >= 0 ? FAM_COLORS[i] : "var(--bay)"; };
const delta = (v, b, lowGood, label, baseTxt) => { // flecha + porcentaje, nunca solo color
  if (Math.abs(v - b) < 1e-9) return `<span class="dim">= ${label}</span>`;
  const p = Math.round(Math.abs(v / b - 1) * 100), down = v < b, good = lowGood ? down : !down;
  return `<span class="${good ? "pos" : "neg"}">${down ? "↓" : "↑"} ${p} %</span> <span class="dim">${label}${baseTxt ? ` (${baseTxt})` : ""}</span>`;
};
function syncURL() {
  const p = new URLSearchParams({view: S.view, wh: S.wh, policy: S.policy, wait: S.window, week: S.week, day: S.day, lang: S.lang});
  if(S.tour)p.set("tour","1");
  if (!S.target) p.set("target", "0"); if(S.selTrip>0)p.set("trip",S.selTrip);
  if (document.documentElement.dataset.theme) p.set("theme", document.documentElement.dataset.theme);
  history.replaceState(null, "", "?" + p.toString());
}

/* ---------------- geometría (rotada: muelle abajo a la izquierda, pasillos de izquierda a derecha) ---------------- */
function setupGeometry() {
  L = D.layout;
  const xs = L.bays.map(b => b.x);
  const xMin = Math.min(...xs) - 130, xMax = Math.max(...xs) + 70;
  const yMin = L.dock[1] - 110, yMax = L.back_y + 160;
  G = { w: yMax - yMin, h: xMax - xMin, T: (x, y) => [y - yMin, xMax - x], bayW: 46, bayH: L.pitch - 18,
        front: L.front_y - 70, back: L.back_y + 70, perBay: Math.round(D.meta.n_locations / L.bays.length) };
  COST = Engine.maskCosts(D.geo.n_aisles, D.geo);
  SKU_NUM = Engine.decode16(D.sku_number); SKU_FAM = Engine.decode(D.sku_family); AISLE_OF_BAY = L.bays.map(b => b.aisle - 1);
}
const T2 = (x, y) => G.T(x, y);
const aislesOf = mask => { const a = []; for (let i = 0; i < D.geo.n_aisles; i++) if (mask & (1 << i)) a.push(i); return a; };

function makeFloor(svg, prefix) {
  svg.setAttribute("viewBox", `0 0 ${G.w} ${G.h}`);
  svg.innerHTML = "";
  const wash = el("g", {class: "wash"}, svg);
  const lanes = el("g", {}, svg);
  const line = (x1, y1, x2, y2) => { const [a, b] = T2(x1, y1), [c, d] = T2(x2, y2); el("line", {class: "lane", x1: a, y1: b, x2: c, y2: d}, lanes); };
  line(L.dock[0], G.front, L.aisle_x[L.aisle_x.length - 1], G.front);
  line(L.aisle_x[0], G.back, L.aisle_x[L.aisle_x.length - 1], G.back);
  L.aisle_x.forEach(x => line(x, G.front, x, G.back));
  line(L.dock[0], L.dock[1], L.dock[0], G.front);
  const bays = el("g", {}, svg);
  L.bays.forEach(b => { const [X, Y] = T2(b.x, b.y); el("rect", {class: "bay", x: X - G.bayH / 2, y: Y - G.bayW / 2, width: G.bayH, height: G.bayW}, bays); });
  L.aisle_x.forEach((x, i) => { const [X, Y] = T2(x, L.front_y - 160); const tx = el("text", {class: "lbl", x: X, y: Y + 15, "text-anchor": "middle"}, svg); tx.textContent = i + 1; });
  const [dX, dY] = T2(L.dock[0], L.dock[1]);
  el("rect", {class: "dock", x: dX - 16, y: dY - 16, width: 32, height: 32}, svg);
  const d = el("text", {class: "lbl dock", x: dX, y: dY + 58, "text-anchor": "middle"}, svg); d.textContent = t("dock");
  const F = {svg, prefix, wash, fam: el("g", {class: "layer"}, svg), ghost: el("g", {class: "ghost"}, svg), trip: el("g", {}, svg), mark: el("g", {class: "mark"}, svg), hits: el("g", {}, svg), dockLabel: d};
  L.bays.forEach((b, i) => { const [X, Y] = T2(b.x, b.y); el("rect", {class: "hit", "data-i": i, x: X - G.bayH / 2 - 4, y: Y - G.bayW / 2 - 6, width: G.bayH + 8, height: G.bayW + 12}, F.hits); });
  return F;
}
function sPath(aisles) {
  const a = [...aisles].sort((p, q) => p - q);
  const dx = L.dock[0], dy = L.dock[1];
  const pts = [[dx, dy], [dx, G.front]];
  let atBack = false;
  a.forEach(i => { const x = L.aisle_x[i]; pts.push([x, atBack ? G.back : G.front]); pts.push([x, atBack ? G.front : G.back]); atBack = !atBack; });
  if (atBack) pts.push([L.aisle_x[a[a.length - 1]], G.front]);
  pts.push([dx, G.front], [dx, dy]);
  return pts.map(([x, y], k) => { const [X, Y] = T2(x, y); return (k ? "L" : "M") + X.toFixed(1) + " " + Y.toFixed(1); }).join(" ");
}
function drawRoute(F, aisles, m, animate) {
  F.trip.innerHTML = "";
  if (!aisles.length) return;
  const id = F.prefix + "Path";
  const p = el("path", {class: "trip", d: sPath(aisles), id}, F.trip);
  const len = p.getTotalLength();
  if (animate && !reduced) { p.style.strokeDasharray = len; p.style.strokeDashoffset = len; requestAnimationFrame(() => requestAnimationFrame(() => { p.style.strokeDashoffset = 0; })); }
  const c = el("circle", {class: "picker", r: 17}, F.trip);
  if (!reduced) { const am = el("animateMotion", {dur: Math.max(3, m / 60).toFixed(1) + "s", repeatCount: "indefinite", rotate: "0"}, c); el("mpath", {href: "#" + id}, am); }
  else { const [dX, dY] = T2(L.dock[0], L.dock[1]); c.setAttribute("cx", dX); c.setAttribute("cy", dY); }
}
function drawWash(F, aisles) {
  F.wash.innerHTML = "";
  aisles.forEach(a => { const [X1, Y1] = T2(L.aisle_x[a] - 90, G.front - 10), [X2, Y2] = T2(L.aisle_x[a] + 90, G.back + 10); el("rect", {x: Math.min(X1, X2), y: Math.min(Y1, Y2), width: Math.abs(X2 - X1), height: Math.abs(Y2 - Y1)}, F.wash); });
}

/* ---------------- planificación: capas del plano ---------------- */
let FP = null, FO = null, currentSnap = null;
function renderFamilies() {
  const r = run(), bytes = decode(r.snapshots[S.week]); currentSnap = bytes;
  const old = FP.fam, fresh = el("g", {class: "layer"});
  fresh.style.opacity = 0;
  L.bays.forEach((b, i) => {
    const [X, Y] = T2(b.x, b.y); let off = 0;
    for (let f = 0; f < 6; f++) {
      const n = bytes[i * 7 + f]; if (!n) continue;
      const w = G.bayH * n / G.perBay;
      el("rect", {x: X - G.bayH / 2 + G.bayH * off / G.perBay, y: Y - G.bayW / 2, width: Math.max(w, 3), height: G.bayW, fill: FAM_COLORS[f]}, fresh);
      off += n;
    }
  });
  old.parentNode.insertBefore(fresh, old.nextSibling);
  FP.fam = fresh;
  requestAnimationFrame(() => { fresh.style.opacity = 1; old.style.opacity = 0; });
  setTimeout(() => { if (old.parentNode) old.remove(); }, reduced ? 0 : 500);
}
function renderGhost() {
  FP.ghost.innerHTML = "";
  const r = run();
  if (!S.target || !r.target) return;
  const tb = decode(r.target);
  L.bays.forEach((b, i) => {
    let best = -1, bn = 0;
    for (let f = 0; f < 6; f++) if (tb[i * 7 + f] > bn) { bn = tb[i * 7 + f]; best = f; }
    if (best < 0) return;
    const [X, Y] = T2(b.x, b.y);
    el("rect", {x: X - G.bayH / 2 - 6, y: Y - G.bayW / 2 - 6, width: G.bayH + 12, height: G.bayW + 12, stroke: FAM_COLORS[best]}, FP.ghost);
  });
}
function renderPlanTrip(animate = true) {
  const trips = run().trips[S.week]; if (!trips || !trips.length) { $("tripPill").style.display = "none"; FP.trip.innerHTML = ""; return; }
  $("tripPill").style.display = "";
  S.trip = ((S.trip % trips.length) + trips.length) % trips.length;
  const tr = trips[S.trip];
  drawRoute(FP, tr.aisles, tr.m, animate);
  $("tripText").textContent = t("trip", S.trip + 1, trips.length, tr.aisles.length, fmt(tr.m));
}
function renderLegend() {
  const n = D.meta.n_families - 6;
  $("legend").innerHTML = D.families.map((f, i) => `<span><i style="background:${FAM_COLORS[i]}"></i>${famName(f.rank)}</span>`).join("") +
    `<span><i style="background:var(--bay);border:1px solid var(--bay-line)"></i>${t("others", n)}</span><span><i class="line" style="background:var(--ink)"></i>${t("route")}</span>`;
  $("layers").innerHTML = `<label><input type="checkbox" id="ghostToggle" ${S.target ? "checked" : ""} ${run().target ? "" : "disabled"}> ${t("target_layer")}${run().target ? "" : " · " + t("no_target")}</label>`;
  $("ghostToggle").addEventListener("change", e => { S.target = e.target.checked; renderGhost(); syncURL(); });
}
function bayTooltip(ev) {
  const i = +ev.currentTarget.dataset.i, b = L.bays[i], tip = $("bayTip"), bytes = currentSnap;
  if (!bytes) return;
  const rows = []; let shown = 0;
  for (let f = 0; f < 6; f++) { const n = bytes[i * 7 + f]; if (n) { rows.push(`<div><span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${FAM_COLORS[f]};margin-right:6px"></span>${famName(D.families[f].rank)}</span><span class="num">${n}</span></div>`); shown += n; } }
  const total = bytes[i * 7 + 6];
  rows.push(`<div><span>${t("other_fam")}</span><span class="num">${total - shown}</span></div>`);
  const r = run();
  if (S.target && r.target) { const tb = decode(r.target); const tg = []; for (let f = 0; f < 6; f++) if (tb[i * 7 + f]) tg.push(`${famName(D.families[f].rank)} ${tb[i * 7 + f]}`); if (tg.length) rows.push(`<div><span>${t("target_of")}</span><span class="num">${tg.join(", ")}</span></div>`); }
  tip.innerHTML = `<b>${t("bay", b.id, b.aisle)}</b><div><span>${t("slots")}</span><span class="num">${total} / ${G.perBay}</span></div>` + rows.join("");
  tip.style.display = "block";
  const card = tip.offsetParent.getBoundingClientRect();
  let x = ev.clientX - card.left + 14, y = ev.clientY - card.top + 14;
  if (x + tip.offsetWidth > card.width - 8) x = ev.clientX - card.left - tip.offsetWidth - 14;
  tip.style.left = x + "px"; tip.style.top = y + "px";
}

/* ---------------- planificación: tabla de comparación ---------------- */
const KPIS = [
  {k: "m", l: "k_m", unit: "m", info: "i_m", val: (r, w) => r.weeks[w - 1].m, base: (b, w) => b.weeks[w - 1].m, lowGood: true, pct: true, d: 0},
  {k: "aisles", l: "k_aisles", unit: "", info: "i_aisles", val: (r, w) => r.weeks[w - 1].aisles, base: (b, w) => b.weeks[w - 1].aisles, lowGood: true, pct: true, d: 1},
  {k: "km", l: "k_km", sub: "k_km_s", unit: "km", info: "i_km", val: (r, w) => r.weeks[w - 1].m * D.meta.trips_per_day / 1000, base: (b, w) => b.weeks[w - 1].m * D.meta.trips_per_day / 1000, lowGood: true, pct: true, d: 1},
  {k: "wait", l: "k_wait", sub: "k_wait_s", unit: "min", info: "i_wait", val: r => r.wait_min, base: b => b.wait_min, lowGood: true, pct: false, d: 0},
  {k: "inplan", l: "k_inplan", sub: "k_inplan_s", unit: "%", info: "i_inplan", val: (r, w) => r.target ? r.in_plan[w] * 100 : null, base: () => null, lowGood: false, pct: false, d: 0},
  {k: "reloc", l: "k_reloc", sub: "k_reloc_s", unit: "", info: "i_reloc", val: (r, w) => r.relocations_at[w], base: (b, w) => b.relocations_at[w], lowGood: true, pct: true, d: 0},
];
const kpiCur = {}, anims = {};
function buildKPIs() {
  $("kpis").innerHTML = `<p class="sum" id="summary"></p>
    <div class="tablewrap"><table class="data cmp"><thead><tr><th>${t("col_ind")}</th><th class="r">${t("col_strategy")}</th><th class="r">${t("col_base")}</th><th class="r">${t("col_delta")}</th></tr></thead><tbody>` +
    KPIS.map(k => `<tr data-k="${k.k}"><td class="lbl2">${t(k.l)}<button class="q" id="q-${k.k}" aria-label="${t(k.l)}">?</button>${k.sub ? `<small>${t(k.sub)}</small>` : ""}</td><td class="r num"><span id="v-${k.k}">–</span>${k.unit ? ` <span class="dim">${k.unit}</span>` : ""}</td><td class="r num dim" id="b-${k.k}">–</td><td class="r" id="d-${k.k}"></td></tr>`).join("") +
    `</tbody></table></div><p class="cmp-cap">${t("cap")}</p>`;
}
function renderSummary() {
  const r = run(), b = baseRun(), w = S.week, wk = r.weeks[w - 1], bk = b.weeks[w - 1];
  $("summary").innerHTML = t("summary", {policy: S.policy, window: S.window, week: w, m: fmt(wk.m), aisles: fmt(wk.aisles, 1), n_aisles: D.meta.n_aisles,
    pct: Math.round((1 - wk.m / bk.m) * 100), dwait: Math.round(r.wait_min - b.wait_min), wait: waitLabel(r.wait_min)});
}
function animateNumber(node, key, target, d) {
  const from = kpiCur[key] == null ? target : kpiCur[key], dur = reduced ? 0 : 450;
  cancelAnimationFrame(anims[key]); let start = null;
  const step = now => { if (start === null) start = now; const k = dur ? Math.max(0, Math.min(1, (now - start) / dur)) : 1, e = 1 - Math.pow(1 - k, 3);
    const v = from + (target - from) * e; node.textContent = fmt(v, d); if (k < 1) anims[key] = requestAnimationFrame(step); else { kpiCur[key] = target; node.textContent = fmt(target, d); } };
  anims[key] = requestAnimationFrame(step);
  clearTimeout(anims[key + "_t"]); anims[key + "_t"] = setTimeout(() => { cancelAnimationFrame(anims[key]); kpiCur[key] = target; node.textContent = fmt(target, d); }, dur + 60);
}
function renderKPIs() {
  renderSummary();
  const r = run(), b = baseRun(), w = S.week;
  const en=S.lang==="en", wk=r.weeks[w-1], bk=b.weeks[w-1];
  const p=bk.m>0?100*(1-wk.m/bk.m):null;
  const item=(label,value,detail,cls="")=>`<div class="warehouse-metric"><span>${label}</span><strong class="${cls}">${value}</strong><small>${detail}</small></div>`;
  $("planMetrics").innerHTML=item(en?"Distance per trip":"Distancia por recorrido",fmt(wk.m)+" m",(en?"Baseline: ":"Base: ")+fmt(bk.m)+" m")
    +item(en?"Distance reduction":"Reducción de distancia",p===null?"—":fmt(p,1)+" %",en?"Against baseline · same week":"Respecto de la base · misma semana",p>0?"pos":p<0?"neg":"")
    +item(en?"Aisles per trip":"Pasillos por recorrido",fmt(wk.aisles,1),(en?"Baseline: ":"Base: ")+fmt(bk.aisles,1))
    +item(en?"Average waiting time":"Espera promedio",waitLabel(r.wait_min),(en?"Baseline: ":"Base: ")+waitLabel(b.wait_min));
  KPIS.forEach(k => {
    const v = k.val(r, w), bv = k.base(b, w), vEl = $("v-" + k.k), dEl = $("d-" + k.k), bEl = $("b-" + k.k);
    $("q-" + k.k).setAttribute("data-tip", k.info === "i_km" ? t("i_km", Math.round(D.meta.trips_per_day)) : k.info === "i_aisles" ? t("i_aisles", D.meta.batch_size) : t(k.info));
    if (v == null) { vEl.textContent = "–"; bEl.textContent = "–"; dEl.innerHTML = `<span class="dim">${t("na")}</span>`; return; }
    animateNumber(vEl, k.k, v, k.d);
    bEl.textContent = bv == null ? "–" : fmt(bv, k.d);
    if (bv == null || S.policy === "current" && S.window === 1) { dEl.innerHTML = ""; return; }
    if (k.pct) { const p = Math.round((v / bv - 1) * 100); if (p === 0) { dEl.innerHTML = `<span class="dim">=</span>`; return; } const good = k.lowGood ? p < 0 : p > 0; dEl.innerHTML = `<span class="${good ? "pos" : "neg"}">${p < 0 ? "↓" : "↑"} ${Math.abs(p)} %</span>`; }
    else { const dlt = Math.round(v - bv); if (dlt === 0) { dEl.innerHTML = `<span class="dim">=</span>`; return; } const good = k.lowGood ? dlt < 0 : dlt > 0; dEl.innerHTML = `<span class="${good ? "pos" : "neg"}">${dlt < 0 ? "↓" : "↑"} ${fmt(Math.abs(dlt))} ${k.unit}</span>`; }
  });
}

/* ---------------- gráficos ---------------- */
function lineChart(container, cfg) {
  container.innerHTML = "";
  const W = Math.max(280, container.clientWidth), H = cfg.height || 280;
  const m = {t: cfg.yLabel ? 30 : 14, r: W < 480 ? 64 : (cfg.rightPad == null ? 100 : cfg.rightPad), b: 36, l: 44};
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const xs = cfg.xs, n = xs.length;
  const x = cfg.log ? v => m.l + (Math.log(v) - Math.log(cfg.xMin)) / (Math.log(cfg.xMax) - Math.log(cfg.xMin)) * iw : v => m.l + (v - cfg.xMin) / (cfg.xMax - cfg.xMin) * iw;
  const y = v => m.t + (cfg.yMax - v) / (cfg.yMax - cfg.yMin) * ih;
  const svg = el("svg", {viewBox: `0 0 ${W} ${H}`, width: W, height: H}, container);
  const grid = el("g", {class: "grid"}, svg);
  cfg.yTicks.forEach(v => { el("line", {x1: m.l, x2: m.l + iw, y1: y(v), y2: y(v)}, grid); const tx = el("text", {class: "tick num", x: m.l - 8, y: y(v) + 4, "text-anchor": "end"}, svg); tx.textContent = cfg.yTick ? cfg.yTick(v) : fmt(v); });
  el("line", {x1: m.l, x2: m.l + iw, y1: m.t + ih, y2: m.t + ih}, el("g", {class: "axis"}, svg));
  cfg.xTicks.forEach(tk => { const tx = el("text", {class: "tick", x: x(tk.v), y: m.t + ih + 20, "text-anchor": "middle"}, svg); tx.textContent = tk.label; });
  if (cfg.xLabel) { const tx = el("text", {x: m.l + iw / 2, y: H - 2, "text-anchor": "middle"}, svg); tx.textContent = cfg.xLabel; }
  if (cfg.yLabel) { const tx = el("text", {x: m.l - 8, y: 12, "text-anchor": "start"}, svg); tx.textContent = cfg.yLabel; }
  if (cfg.cursor != null) el("line", {class: "cursor", x1: x(cfg.cursor), x2: x(cfg.cursor), y1: m.t, y2: m.t + ih}, svg);
  const cross = el("line", {class: "cross", x1: 0, x2: 0, y1: m.t, y2: m.t + ih, style: "display:none"}, svg);
  const tip = document.createElement("div"); tip.className = "tipbox"; container.appendChild(tip);
  const showAt = i => {
    cross.setAttribute("x1", x(xs[i])); cross.setAttribute("x2", x(xs[i])); cross.style.display = "";
    tip.innerHTML = `<b>${cfg.tipTitle(xs[i], i)}</b>` + cfg.series.map(s => `<div><span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${s.ref ? "var(--ref)" : s.color};margin-right:6px"></span>${s.name}</span><span class="num">${s.values[i] == null ? "–" : cfg.yFormat(s.values[i])}</span></div>`).join("");
    tip.style.display = "block";
    const px = x(xs[i]) / W * container.clientWidth, left = px + 14 + tip.offsetWidth > container.clientWidth ? px - tip.offsetWidth - 14 : px + 14;
    tip.style.left = left + "px"; tip.style.top = (m.t + 6) + "px";
  };
  const hide = () => { cross.style.display = "none"; tip.style.display = "none"; };
  const sg = el("g", {class: "series"}, svg);
  const placed = [], labelOK = new Set();
  const order = cfg.series.map((s, i) => i).sort((a, b) => (cfg.series[b].hi ? 1 : 0) - (cfg.series[a].hi ? 1 : 0));
  order.forEach(i => { const s = cfg.series[i]; if (s.endLabel === false) return; const v = s.values[n - 1]; if (v == null) return; const yy = y(v); if (placed.every(p => Math.abs(p - yy) >= 15)) { placed.push(yy); labelOK.add(i); } });
  cfg.series.forEach((s, si) => {
    const pts = s.values.map((v, i) => [x(xs[i]), v == null ? NaN : y(v)]);
    const p = el("path", {d: pts.filter(pt => !isNaN(pt[1])).map((pt, i) => (i ? "L" : "M") + pt[0].toFixed(1) + " " + pt[1].toFixed(1)).join(" "), class: (s.ref ? "ref " : "") + (s.hi ? "hi" : "")}, sg);
    if (!s.ref) p.style.stroke = s.color;
    const col = s.ref ? "var(--ref)" : s.color;
    if (s.markers) pts.forEach((pt, i) => { if (isNaN(pt[1])) return; const c = el("circle", {cx: pt[0], cy: pt[1], r: cfg.onPoint ? 7 : 5, class: cfg.onPoint ? "pt" : "", tabindex: cfg.onPoint ? "0" : null}, sg); c.style.fill = col; if (cfg.onPoint) { c.addEventListener("click", () => cfg.onPoint(si, i)); c.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); cfg.onPoint(si, i); } }); c.addEventListener("mouseenter", () => showAt(i)); c.addEventListener("mouseleave", hide); } });
    else if (s.endDot !== false) { const last = pts[n - 1]; if (!isNaN(last[1])) { const c = el("circle", {cx: last[0], cy: last[1], r: 4.5}, sg); c.style.fill = col; } }
    if (labelOK.has(si)) { const last = pts[n - 1]; const tx = el("text", {class: "end", x: last[0] + 9, y: last[1] + 4}, svg); tx.textContent = cfg.yFormat(s.values[n - 1]); if (s.ref) tx.style.fill = "var(--ink-3)"; }
    if (s.mark != null && s.mark >= 0 && !isNaN(pts[s.mark][1])) { const c2 = el("circle", {cx: pts[s.mark][0], cy: pts[s.mark][1], r: 10, fill: "none"}, sg); c2.style.stroke = col; c2.style.strokeWidth = 2.5; }
  });
  const hover = el("rect", {class: "hover", x: m.l, y: m.t, width: iw, height: ih, tabindex: "0"}, svg);
  const nearest = ev => { const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width; let best = 0, bd = Infinity; xs.forEach((v, i) => { const d = Math.abs(x(v) - px); if (d < bd) { bd = d; best = i; } }); return best; };
  hover.addEventListener("mousemove", ev => showAt(nearest(ev)));
  hover.addEventListener("touchstart", ev => showAt(nearest(ev.touches[0])), {passive: true});
  hover.addEventListener("mouseleave", hide);
  let fi = n - 1;
  hover.addEventListener("focus", () => showAt(fi)); hover.addEventListener("blur", hide);
  hover.addEventListener("keydown", ev => { if (ev.key === "ArrowLeft") fi = Math.max(0, fi - 1); else if (ev.key === "ArrowRight") fi = Math.min(n - 1, fi + 1); else return; ev.preventDefault(); showAt(fi); });
  if (cfg.onPoint) hover.style.pointerEvents = "none";
}
const legendHTML = series => series.map(s => `<span><i class="${s.ref ? "dash" : "line"}" style="${s.ref ? "color:var(--ref)" : "background:" + s.color};${s.hi ? "height:3px" : ""}"></i>${s.name}</span>`).join("");
function tableHTML(details, head, xs, series, xFormat, yFormat) {
  details.querySelectorAll(".tablewrap").forEach(x => x.remove());
  details.insertAdjacentHTML("beforeend", `<div class="tablewrap"><table><thead><tr><th>${head}</th>${series.map(s => `<th>${s.name}</th>`).join("")}</tr></thead><tbody>${xs.map((v, i) => `<tr><td>${xFormat(v, i)}</td>${series.map(s => `<td>${yFormat(s.values[i])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
}
const seriesName = p => p === "current" ? t("s_current") : t("s_" + p);
function yRange(values) {
  const v = values.filter(x => x != null); let lo = Math.min(...v), hi = Math.max(...v);
  if (hi - lo < 160) { const mid = (hi + lo) / 2; lo = mid - 80; hi = mid + 80; }
  lo = Math.floor((lo - 20) / 50) * 50; hi = Math.ceil((hi + 20) / 50) * 50;
  const step = hi - lo > 600 ? 200 : hi - lo > 250 ? 100 : 50, ticks = [];
  for (let x = Math.ceil(lo / step) * step; x <= hi; x += step) ticks.push(x);
  return [lo, hi, ticks];
}
function renderEvo() {
  const w = S.window, weeks = [1,2,3,4,5,6,7,8,9,10];
  const series = [{name: t("s_base"), values: baseRun().weeks.map(x => x.m), ref: true}];
  POLICIES.forEach(p => { const r = D.runs[`${p}:${w}`]; if (!r || (p === "current" && w === 1)) return; series.push({name: seriesName(p), values: r.weeks.map(x => x.m), color: POLICY_COLOR[p], hi: p === S.policy}); });
  const [lo, hi, yTicks] = yRange(series.flatMap(s => s.values));
  $("evoLegend").innerHTML = legendHTML(series);
  lineChart($("evoChart"), {xs: weeks, xMin: 1, xMax: 10, yMin: lo, yMax: hi, yTicks, xTicks: weeks.map(v => ({v, label: v === 1 ? t("x_week", 1) : String(v)})),
    yLabel: t("y_m"), height: 260, series, cursor: S.week, tipTitle: v => t("week", v), yFormat: v => fmt(v) + " m"});
  tableHTML($("evoTable"), t("week", "").trim(), weeks, series, v => t("week", v), v => fmt(v) + " m");
}
function renderTrade() {
  const wins = windowsOf("family"), waits = wins.map(w => D.runs[`family:${w}`].wait_min);
  const series = POLICIES.map(p => ({name: seriesName(p), values: wins.map(w => D.runs[`${p}:${w}`] ? D.runs[`${p}:${w}`].last14_m : null), color: POLICY_COLOR[p], markers: true, hi: p === S.policy, mark: p === S.policy ? wins.indexOf(S.window) : null, policy: p}));
  const [lo, hi, yTicks] = yRange(series.flatMap(s => s.values));
  const xTicks = [15, 30, 60, 120, 240, 480].map(v => ({v, label: waitLabel(v)}));
  $("tradeLegend").innerHTML = legendHTML(series);
  lineChart($("tradeChart"), {xs: waits, log: true, xMin: 6, xMax: 600, yMin: lo, yMax: hi, yTicks, xTicks, xLabel: t("x_wait"), yLabel: t("y_m"), height: 260, series,
    tipTitle: v => waitLabel(v), yFormat: v => fmt(v) + " m", onPoint: (si, i) => { S.policy = series[si].policy; S.window = wins[i]; S.trip = 0; renderAll(); }});
  tableHTML($("tradeTable"), t("x_wait"), waits, series, v => waitLabel(v), v => v == null ? "–" : fmt(v) + " m");
}

/* ---------------- operación ---------------- */
const dayCache = new Map();
let opsToken = 0, RECO = null;
function loadScript(src) { return new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = src; sc.onload = res; sc.onerror = () => rej(new Error(src)); document.head.appendChild(sc); }); }
async function getDay(k) { const key = `${S.wh}|${k}`; if (!(window.WH_DAYS && window.WH_DAYS[key])) await loadScript(`days/${S.wh}-d${k}.js`); return window.WH_DAYS[key]; }
async function getState(policy, w, k) { const key = `${S.wh}|${policy}|${w}|${k}`; if (!(window.WH_STATE && window.WH_STATE[key])) await loadScript(`state/${S.wh}-${policy}-${w}-d${k}.js`); return window.WH_STATE[key]; }
function opsCtx(policy) { return {policy, planBay: policy === "current" ? null : Engine.decode16(D.plans[policy]), bays: L.bays, aisleOfBay: AISLE_OF_BAY, geo: D.geo, rng: Engine.mulberry32(S.day + 1)}; }
function computeDay(rawDay, rawState, rawBase) {
  const day = Engine.parseDay(rawDay), st = Engine.parseState(rawState), q = D.meta.batch_size;
  const masks = Engine.masksFromOrders(day, st, AISLE_OF_BAY);
  const res = Engine.groupOrders(Array.from(masks), COST, {batchSize: q, window: S.window, maxPasses: 20});
  const fam = new Int32Array(day.n), minute = new Int32Array(day.n);
  for (let o = 0, p = 0; o < day.n; o++) { fam[o] = SKU_FAM[day.lineSku[p]]; let mn = Infinity; for (let k = 0; k < day.orderLen[o]; k++) mn = Math.min(mn, day.lineMinute[p + k]); minute[o] = mn; p += day.orderLen[o]; }
  const trips = Array.from({length: res.nTrips}, () => ({orders: [], mask: 0, tmin: Infinity, tmax: -Infinity, lines: 0}));
  for (let i = 0; i < day.n; i++) { const tr = trips[res.trip[i]]; tr.orders.push(i); tr.mask |= masks[i]; tr.tmin = Math.min(tr.tmin, minute[i]); tr.tmax = Math.max(tr.tmax, minute[i]); tr.lines += day.orderLen[i]; }
  trips.forEach(tr => { tr.aisles = aislesOf(tr.mask); tr.m = COST[tr.mask] / IN_PER_M; });
  let fifoAisles = 0, nf = 0;
  for (let s = 0; s < day.n; s += q) { let u = 0; for (let i = s; i < Math.min(s + q, day.n); i++) u |= masks[i]; fifoAisles += Engine.popcount(u); nf++; }
  const sim = Engine.simulateDay(day, st, opsCtx(S.policy));
  const base = Engine.simulateDay(day, Engine.parseState(rawBase), opsCtx("current"));
  return {day, fam, minute, masks, trips, restocks: sim.rows, state: sim.state, baseMoved: base.rows.filter(r => r.action !== "inplace").length, manual: [], snapAt: hhmm(rawState.snapshot_minute || 0),
    grouped: {trips: trips.length, km: res.totals.local_search / IN_PER_M / 1000, aisles: trips.reduce((a, tr) => a + tr.aisles.length, 0) / trips.length},
    fifo: {trips: nf, km: res.totals.fifo / IN_PER_M / 1000, aisles: fifoAisles / nf}};
}
const currentC = () => dayCache.get(`${S.wh}|${S.policy}|${S.window}|${S.day}`);
const bayLabel = i => i < 0 ? "–" : t("loc", L.bays[i].aisle, L.bays[i].n);
function instruction(r) {
  if (r.to < 0) return "–";
  const b = L.bays[r.to];
  if (r.action === "inplace") return t("a_inplace");
  if (r.action === "place") return t("a_place_full", b.aisle, b.n);
  return S.policy === "current" ? t("a_random_full", b.aisle, b.n) : t("a_move_full", b.aisle, b.n);
}
async function renderOps() {
  const token = ++opsToken, key = `${S.wh}|${S.policy}|${S.window}|${S.day}`;
  if (!dayCache.has(key)) {
    $("opsStatus").hidden=false; $("opsStatus").textContent=t("loading_day"); $("opsContent").hidden=true;
    $("opsPools").textContent = t("loading_day"); $("restockSummary").textContent = "";
    try {
      const [rawDay, rawState, rawBase] = await Promise.all([getDay(S.day), getState(S.policy, S.window, S.day), getState("current", 1, S.day)]);
      if (token !== opsToken) return;
      dayCache.set(key, computeDay(rawDay, rawState, rawBase));
    } catch (e) { if(token!==opsToken)return; $("opsPools").textContent=t("load_error"); const status=$("opsStatus"); status.replaceChildren(document.createTextNode(t("load_error")+" "));const retry=document.createElement("button");retry.className="btn sm";retry.textContent=S.lang==="en"?"Retry":"Reintentar";retry.onclick=()=>renderOps();status.appendChild(retry);return; }
  }
  if (token !== opsToken) return;
  $("opsStatus").hidden=true; $("opsContent").hidden=false;
  RECO = null; $("reco").innerHTML = ""; $("skuInput").value = ""; $("skuMatches").style.display = "none";
  const C = currentC(), q = D.meta.batch_size, kpi = run().day_kpi[S.day], kb = baseRun().day_kpi[S.day];
  $("opsPools").textContent = t("ops_pools", fmt(C.day.n), S.window, q);
  const en=S.lang==="en", reduction=C.fifo.km>0?100*(1-C.grouped.km/C.fifo.km):null;
  const kpiItem=(label,value,detail,cls="")=>`<div class="warehouse-metric"><span>${label}</span><strong class="${cls}">${value}</strong><small>${detail}</small></div>`;
  $("opsMetrics").innerHTML=kpiItem(en?"Orders":"Pedidos",fmt(C.day.n),dateLong(C.day.date))
    +kpiItem(en?"Picking trips":"Recorridos",fmt(C.grouped.trips),en?"Selected grouping":"Agrupación seleccionada")
    +kpiItem(en?"Walking distance":"Distancia recorrida",fmt(C.grouped.km,1)+" km",(en?"FIFO: ":"FIFO: ")+fmt(C.fifo.km,1)+" km")
    +kpiItem(en?"Distance reduction":"Reducción de distancia",reduction===null?"—":fmt(reduction,1)+" %",en?"Against FIFO · same day":"Respecto de FIFO · mismo día",reduction>0?"pos":reduction<0?"neg":"");
  const dkm = Math.round((C.fifo.km - C.grouped.km) * 10) / 10, pkm = Math.abs(Math.round((C.grouped.km / C.fifo.km - 1) * 100));
  $("opsLead").textContent = (en?"Average aisles per trip: ":"Pasillos promedio por recorrido: ")+fmt(C.grouped.aisles,1)+(en?" · FIFO: ":" · FIFO: ")+fmt(C.fifo.aisles,1)+". "+(en?"Select a trip to inspect its route and orders.":"Seleccioná un recorrido para consultar su ruta y sus pedidos.");
  $("skuInput").placeholder = t("f_eg", SKU_NUM[C.restocks[0] ? C.restocks[0].sku : 0]);
  $("opsSim").textContent = t("ops_sim", fmt(kpi.m), fmt(kpi.moved), fmt(kb.m), fmt(kb.moved));
  $("opsTripsHint").textContent = t("ops_trips_hint", t("state_at", C.snapAt));
  S.selTrip = Math.max(0,Math.min(S.selTrip,C.trips.length-1)); syncURL();
  $("tripList").innerHTML = `<table class="data trips pick"><thead><tr><th>${t("th_trip")}</th><th class="mono">${t("th_time")}</th><th class="r">${t("th_orders")}</th><th class="r">${t("th_lines")}</th><th>${t("th_aisles")}</th><th class="r">${t("th_m")}</th></tr></thead><tbody>` +
    C.trips.map((tr, k) => `<tr class="row ${k === S.selTrip ? "on" : ""}" data-k="${k}" tabindex="0"><td class="k">${k + 1}</td><td class="mono">${hhmm(tr.tmin)}–${hhmm(tr.tmax)}</td><td class="r">${tr.orders.length}</td><td class="r">${tr.lines}</td><td class="mono">${tr.aisles.map(a => a + 1).join(" ")}</td><td class="r">${fmt(tr.m)}</td></tr>` +
      "").join("") + `</tbody></table>`;
  $("tripList").querySelectorAll("tr.row").forEach(r => { const go = () => { S.selTrip = +r.dataset.k; clearReco(false); renderOps(); syncURL(); }; r.addEventListener("click", go); r.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(); } }); });
  renderOpsTrip(true);
  renderRestocks(C);
  $("csvTrips").textContent = t("csv_trips"); $("csvRestock").textContent = t("csv_restock");
  if (Q.get("sku") && !renderOps.hooked) { renderOps.hooked = true; const i = Array.from(SKU_NUM).indexOf(+Q.get("sku")); if (i >= 0) { $("skuInput").value = Q.get("sku"); showReco(i); if (Q.get("apply") === "1") applyReco(); } }
}
function ordersRow(C, tr) {
  return `<table class="data sub"><thead><tr><th>${t("th_order")}</th><th>${t("th_fam")}</th><th class="r">${t("th_lines")}</th><th>${t("th_time")}</th></tr></thead><tbody>` +
    tr.orders.map(i => `<tr><td>${String(i + 1).padStart(4, "0")}</td><td><i style="background:${famColor(C.fam[i])}"></i>${C.fam[i] + 1}</td><td class="r">${C.day.orderLen[i]}</td><td>${hhmm(C.minute[i])}</td></tr>`).join("") + `</tbody></table>`;
}
function renderRestocks(C) {
  const rows = C.restocks.concat(C.manual), moved = C.restocks.filter(r => r.action !== "inplace").length;
  $("restockSummary").textContent = t("restock_summary", fmt(C.restocks.length), fmt(moved), fmt(C.baseMoved), C.snapAt);
  $("restockRule").textContent = S.policy === "current" ? t("rule_current") : t("rule_plan");
  const body = rows.map(r => `<tr class="${r.manual ? "manual" : ""}"><td class="mono">${r.manual ? `<span class="tag">${t("manual_tag")}</span>` : hhmm(r.minute)}</td><td class="mono">${SKU_NUM[r.sku]}</td><td><i class="fam" style="background:${famColor(SKU_FAM[r.sku])}"></i>${SKU_FAM[r.sku] + 1}</td><td class="r opt">${r.qty}</td><td class="opt mono">${bayLabel(r.from)}</td><td class="mono">${bayLabel(r.to)}</td><td class="act ${r.action === "inplace" ? "" : "move"}">${instruction(r)}</td></tr>`).join("");
  $("restockTable").innerHTML = `<thead><tr><th>${t("r_time")}</th><th>${t("r_sku")}</th><th>${t("r_fam")}</th><th class="r opt">${t("r_units")}</th><th class="opt">${t("r_from")}</th><th>${t("r_to")}</th><th>${t("r_act")}</th></tr></thead><tbody>${body}</tbody>`;
  $("restockNote").textContent = t("restock_note", t("state_at", C.snapAt));
}
function renderOpsTrip(animate) {
  const C = currentC(); if (!C) return;
  const tr = C.trips[S.selTrip];
  if(!tr){$("tripDetail").replaceChildren();return;}
  $("tripList").querySelectorAll("tr.row").forEach(r => {const active=+r.dataset.k===S.selTrip;r.classList.toggle("on",active);r.setAttribute("aria-selected",String(active));});
  $("tripDetail").innerHTML = `<h3>${S.lang==="en"?"Orders in selected trip":"Pedidos del recorrido seleccionado"} · ${S.selTrip+1}</h3><div class="tablewrap trip-orders">${ordersRow(C,tr)}</div>`;
  FO.mark.innerHTML = "";
  drawWash(FO, tr.aisles); drawRoute(FO, tr.aisles, tr.m, animate);
  $("opsSelected").innerHTML = `<b>${t("ops_selected", S.selTrip + 1, tr.aisles.map(a => a + 1).join(", "), fmt(tr.m))}</b>`;
}
function markBay(i, cls) { const bb = L.bays[i], [X, Y] = T2(bb.x, bb.y); el("rect", {class: cls, x: X - G.bayH / 2 - 8, y: Y - G.bayW / 2 - 8, width: G.bayH + 16, height: G.bayW + 16}, FO.mark); }
function showReco(sku) {
  const C = currentC(); if (!C) return;
  const qty = Math.max(1, Math.min(255, +$("qtyInput").value || 1));
  const rec = Engine.recommend(sku, C.state, opsCtx(S.policy)); RECO = {sku, qty, rec};
  const b = rec.to >= 0 ? L.bays[rec.to] : null, units = C.state.units[sku];
  $("reco").innerHTML = `<div class="reco"><div><div class="ttl">${t("reco_title")} · ${t("match_short", SKU_NUM[sku], SKU_FAM[sku] + 1)}</div><div class="big">${instruction(rec)}</div><div class="why">${t("why_" + rec.reason)}</div><div class="facts"><span>${t("reco_stock")} <b>${units}</b></span><span>${t("reco_now")} <b>${bayLabel(C.state.bay[sku])}</b></span>${rec.planned != null ? `<span>${t("reco_plan")} <b>${L.bays[rec.planned].aisle}</b></span>` : ""}<span>${t("f_qty").toLowerCase()} <b>${qty}</b></span></div></div><div class="actions"><button class="btn primary" id="recoAdd">${t("reco_add")}</button><button class="btn" id="recoDiscard">${t("reco_discard")}</button></div></div>`;
  $("recoAdd").addEventListener("click", applyReco); $("recoDiscard").addEventListener("click", () => clearReco(true));
  FO.trip.innerHTML = ""; $("tripList").querySelectorAll("tr.row").forEach(r => r.classList.remove("on"));
  FO.mark.innerHTML = ""; FO.wash.innerHTML = "";
  if (b) { drawWash(FO, [b.aisle - 1]); markBay(rec.to, "to"); }
  if (rec.from >= 0 && rec.from !== rec.to) markBay(rec.from, "from");
  $("opsSelected").innerHTML = `<b>${t("reco_selected", SKU_NUM[sku], b ? t("loc", b.aisle, b.n) : "–")}</b>`;
  $("skuMatches").style.display = "none";
}
function applyReco() {
  const C = currentC(); if (!RECO || !C) return;
  const {sku, qty, rec} = RECO;
  Engine.applyRestock(sku, rec, qty, C.state);
  C.manual.push({manual: true, sku, qty, from: rec.from, to: rec.to, action: rec.action, reason: rec.reason});
  renderRestocks(C);
  RECO = null; $("reco").innerHTML = ""; $("skuInput").value = ""; $("skuMatches").style.display = "none";
  $("restockTable").closest(".tablewrap").scrollTop = 1e9;
}
function clearReco(restoreTrip) { RECO = null; $("reco").innerHTML = ""; $("skuInput").value = ""; $("skuMatches").style.display = "none"; FO.mark.innerHTML = ""; if (restoreTrip) renderOpsTrip(false); }
function skuSearch() {
  const C = currentC(), q = $("skuInput").value.replace(/\D/g, ""), box = $("skuMatches");
  if (!C || !q) { box.style.display = "none"; return; }
  const hits = [];
  for (let i = 0; i < SKU_NUM.length && hits.length < 8; i++) if (String(SKU_NUM[i]).startsWith(q)) hits.push(i);
  box.innerHTML = hits.length ? hits.map(i => `<div data-i="${i}">${t("match_line", SKU_NUM[i], SKU_FAM[i] + 1, bayLabel(C.state.bay[i]), C.state.units[i])}</div>`).join("") : `<div class="meta">${t("no_match")}</div>`;
  box.style.display = "block";
  box.querySelectorAll("div[data-i]").forEach(d => d.addEventListener("click", () => showReco(+d.dataset.i)));
}
function download(name, text) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], {type: "text/csv;charset=utf-8"})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function csvTrips() {
  const C = currentC(); if (!C) return;
  const lines = [["trip", "order", "family", "lines", "first_line", "aisles", "metres"].join(",")];
  C.trips.forEach((tr, k) => tr.orders.forEach(i => lines.push([k + 1, String(i + 1).padStart(4, "0"), C.fam[i] + 1, C.day.orderLen[i], hhmm(C.minute[i]), '"' + tr.aisles.map(a => a + 1).join(" ") + '"', tr.m.toFixed(1)].join(","))));
  download(`trips_${C.day.date}.csv`, lines.join("\n"));
}
function csvRestocks() {
  const C = currentC(); if (!C) return;
  const bid = i => i < 0 ? "" : L.bays[i].id;
  const lines = [["time", "product", "family", "units", "current_location", "destination", "instruction", "source"].join(",")];
  C.restocks.concat(C.manual).forEach(r => lines.push([r.manual ? "" : hhmm(r.minute), SKU_NUM[r.sku], SKU_FAM[r.sku] + 1, r.qty, bid(r.from), bid(r.to), '"' + instruction(r) + '"', r.manual ? "manual" : "day"].join(",")));
  download(`restocks_${C.day.date}.csv`, lines.join("\n"));
}

/* ---------------- datos ---------------- */
function renderData() {
  const d = D.datos; if (!d) { $("sources").innerHTML = ""; return; }
  const q = d.quality, p = d.patterns, s = d.sources;
  $("dataPeriod").textContent = t("data_period", dateShort(s.orders.from), dateShort(s.orders.to));
  $("sources").innerHTML = `<table class="data src"><thead><tr><th>${t("src_source")}</th><th>${t("src_volume")}</th><th>${t("src_fields")}</th></tr></thead><tbody>` +
    `<tr><td><b>${t("src_orders")}</b><br><span class="dim small">${t("src_period", dateShort(s.orders.from), dateShort(s.orders.to))}</span></td><td>${t("src_orders_v", fmt(s.orders.rows), fmt(s.orders.orders))}<br><span class="dim small">${t("src_trips", fmt(s.orders.trips))}</span></td><td class="fields"><details class="how"><summary>${t("fields_h")}</summary>${s.orders.fields.map(fieldName).join(" · ")}</details></td></tr>` +
    `<tr><td><b>${t("src_layout")}</b></td><td>${t("src_layout_v", s.layout.aisles, fmt(s.layout.locations))}<br><span class="dim small">${t("src_pairs", fmt(s.layout.pairs))}</span></td><td class="fields"><details class="how"><summary>${t("fields_h")}</summary>${s.layout.fields.map(fieldName).join(" · ")}</details></td></tr>` +
    `<tr><td><b>${t("src_restocks")}</b><br><span class="dim small">${t("src_period", dateShort(s.restocks.from), dateShort(s.restocks.to))}</span></td><td>${t("src_restocks_v", fmt(s.restocks.rows), fmt(s.restocks.moves))}</td><td class="fields"><details class="how"><summary>${t("fields_h")}</summary>${s.restocks.fields.map(fieldName).join(" · ")}</details></td></tr></tbody></table>`;
  $("facts").innerHTML = `<div class="ledger">` +
    `<span class="k">${t("f_located")}</span><span class="v">${fmt(q.located_lines * 100)} %</span>` +
    `<span class="k">${t("f_products")} <span class="dim">· ${t("f_products_s", fmt(q.products))}</span></span><span class="v">${fmt(q.products_ordered)}</span>` +
    `<span class="k">${t("f_families")}</span><span class="v">${q.families}</span>` +
    `<span class="k">${t("f_free")} <span class="dim">· ${t("f_free_s", Math.round(q.free_locations / D.meta.n_locations * 100))}</span></span><span class="v">${fmt(q.free_locations)}</span>` +
    `<span class="k">${t("f_perday")}</span><span class="v">${fmt(q.orders_per_day)}</span>` +
    `<span class="k">${t("f_split")}</span><span class="v">${t("f_split_v", dateShort(d.split.train_from), dateShort(d.split.cutoff), dateShort(d.split.test_to))}</span>` +
    `</div><p class="hint">${t("f_split_p", fmt(d.split.train_orders), fmt(d.split.test_orders))} ${t("f_quality_p")}</p>`;
  const hist = Object.entries(p.lines_hist).sort((a, b) => +a[0] - +b[0]);
  $("insights").innerHTML =
    `<div class="panel insight"><h3>${t("i6h")}</h3><p class="so">${t("i6s")}</p></div>` +
    `<div class="panel insight"><h3>${t("i3h")}</h3><p class="so">${t("i3s", Math.round(p.single_family_share * 100))}</p><h3 style="margin-top:12px">${t("i4h")}</h3><p class="so">${t("i4s", fmt(p.lift_max, 2), fmt(p.lift_pairs))}</p></div>` +
    `<div class="panel insight"><h3>${t("i1h")}</h3><p class="so">${t("i1s", Math.round(p.top20_share * 100), fmt(p.products_for_half))}</p><div class="chart" id="paretoChart"></div></div>` +
    `<div class="panel insight"><h3>${t("i2h")}</h3><p class="so">${t("i2s", fmt(p.lines_mean, 1), D.meta.batch_size)}</p><div class="bars">${hist.map(([k, v]) => `<span>${t("i2l", k)}</span><div class="bar-track"><div class="bar-fill" style="width:${v * 100 / Math.max(...hist.map(h => h[1]))}%"></div></div><span class="num">${Math.round(v * 100)} %</span>`).join("")}</div></div>` +
    `<div class="panel insight"><h3>${t("i5h")}</h3><p class="so">${t("i5s", fmt(p.family_aisles_mean, 1), fmt(p.aisles_per_order_today, 1), D.meta.n_aisles)}</p></div>`;
  const xs = p.pareto_x.map(v => v * 100);
  lineChart($("paretoChart"), {xs, xMin: 0, xMax: 100, yMin: 0, yMax: 100, yTicks: [0, 50, 100], yTick: v => v + " %", xTicks: [0, 20, 50, 100].map(v => ({v, label: v + " %"})),
    xLabel: t("i1x"), yLabel: t("i1y"), height: 200, rightPad: 40, series: [{name: t("i1y"), values: p.pareto_y.map(v => v * 100), color: "var(--accent)", endLabel: false, endDot: false}],
    tipTitle: v => Math.round(v) + " % " + t("i1x").split(",")[0], yFormat: v => Math.round(v) + " %"});
}

/* ---------------- controles, vistas, arranque ---------------- */
function buildControls() {
  $("segWh").innerHTML = WHS.map(w => `<button data-wh="${w.id}" class="${S.wh === w.id ? "on" : ""}">${w.label[S.lang] || w.id}<small>${w.n_aisles} ${t("aisles_w")} · ${fmt(w.n_locations)} ${t("slots_w")}</small></button>`).join("");
  $("segWh").querySelectorAll("button").forEach(b => b.addEventListener("click", () => selectWarehouse(b.dataset.wh)));
  $("segPolicy").innerHTML = POLICIES.map(p => `<button data-p="${p}" class="${S.policy === p ? "on" : ""}" data-tip="${esc(t("h_" + p))}">${t("p_" + p)}</button>`).join("");
  $("segPolicy").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { S.policy = b.dataset.p; if (!run()) S.window = windowsOf(S.policy)[0]; S.trip = 0; S.selTrip = 0; renderAll(); }));
  const wins = windowsOf("family");
  $("segWait").innerHTML = wins.map(w => `<button data-w="${w}" class="${S.window === w ? "on" : ""}">${w === 1 ? t("no_wait") : waitLabel(D.runs[`family:${w}`].wait_min)}${w === 1 ? `<small>${waitLabel(D.runs[`family:${w}`].wait_min)}</small>` : ""}</button>`).join("");
  $("segWait").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { S.window = +b.dataset.w; S.trip = 0; S.selTrip = 0; renderAll(); }));
  $("daySel").innerHTML = D.days.map((d, k) => `<option value="${k}" ${k === S.day ? "selected" : ""}>${dateLong(d.date)} · ${t("ref_week", k + 1)}</option>`).join("");
}
function syncControls() {
  $("segWh").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.wh === S.wh));
  $("segPolicy").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.p === S.policy));
  $("segWait").querySelectorAll("button").forEach(b => { const w = +b.dataset.w; b.classList.toggle("on", w === S.window); b.disabled = !D.runs[`${S.policy}:${w}`]; });
  $("policyQ").setAttribute("data-tip", t("h_" + S.policy));
  $("waitQ").setAttribute("data-tip", t("wait_hint", waitLabel(D.runs["current:1"].wait_min)));
  $("week").value = S.week;
  $("weekLabel").innerHTML = `${t("week", S.week)}<small>${t("of10")}</small>`;
  $("mapTitle").textContent = t("map_title", S.week);
  $("daySel").value = S.day;
}
function applyText() {
  document.documentElement.lang = S.lang;
  $("opsPageTitle").textContent = S.lang === "en" ? "Daily operations" : "Operación diaria";
  $("tripListTitle").textContent = S.lang === "en" ? "Picking trips" : "Recorridos de preparación";
  $("opsWorkspaceTitle").textContent = S.lang === "en" ? "Picking operation" : "Preparación de pedidos";
  F = Base.fmt(S.lang);
  document.querySelectorAll("[data-t]").forEach(n => { n.innerHTML = t(n.dataset.t); });
  document.querySelectorAll(".tabs button").forEach(b => { b.textContent = t("nav_" + b.dataset.view); });
  $("skuInput").placeholder = t("f_placeholder");
  $("skuQ").setAttribute("data-tip", t("f_hint"));
  $("foot").textContent = t("foot");
  $("tourBtn").textContent=S.lang==="en"?"Guided tour":"Recorrido guiado";
  $("context").innerHTML = `<span>${t("context")}</span><button class="lnk" type="button" id="ctxAbout">${t("ctx_link")}</button>`;
  $("ctxAbout").addEventListener("click", () => $("about").showModal());
  $("solveList").innerHTML = t("solve_items").map(x => `<li>${x}</li>`).join("");
  $("dataNote").textContent = t("data_note", {n_aisles: D.meta.n_aisles, n_locations: fmt(D.meta.n_locations), n_skus: fmt(D.meta.n_skus), n_families: D.meta.n_families});
  if (FP) { FP.dockLabel.textContent = t("dock"); FO.dockLabel.textContent = t("dock"); }
}
function showView(v) {
  S.view = v;
  document.querySelectorAll(".tabs button").forEach(b => {const active=b.dataset.view===v;b.classList.toggle("on",active);b.setAttribute("aria-current",active?"page":"false");});
  VIEWS.forEach(x => $("view-" + x).classList.toggle("on", x === v));
  $("bar").classList.toggle("data-only", v === "data");
  $({ops: "barOps", plan: "barPlan", data: "barData"}[v]).appendChild($("bar"));
  $("bar").classList.toggle("view-ops", v === "ops");
  if (v === "plan") { renderEvo(); renderTrade(); }
  if (v === "data") renderData();
  syncURL();
  window.scrollTo({top: 0});
}
let warehouseRequest=0;
async function selectWarehouse(wh) {
  const request=++warehouseRequest;
  if (wh===S.wh) {renderOps();return;}
  if (!window.WH[wh]) {
    $("opsStatus").hidden=false;$("opsStatus").textContent=t("loading");$("opsContent").hidden=true;
    try {
      await loadScript((WHS.find(w=>w.id===wh)||{}).file||`wh-${wh}.js`);
      if(request!==warehouseRequest)return;
      if(!window.WH[wh])throw Error("Missing warehouse");
    } catch(e) {
      if(request!==warehouseRequest)return;
      const status=$("opsStatus");status.replaceChildren(document.createTextNode(t("load_error")+" "));
      const retry=document.createElement("button");retry.className="btn sm";retry.textContent=S.lang==="en"?"Retry":"Reintentar";retry.onclick=()=>selectWarehouse(wh);status.appendChild(retry);return;
    }
  }
  if(request!==warehouseRequest)return;
  ++opsToken;
  S.wh = wh; D = window.WH[wh];
  if (!run()) { const wins = windowsOf(S.policy); S.window = wins.reduce((best, w) => Math.abs(Math.log(w / S.window)) < Math.abs(Math.log(best / S.window)) ? w : best, wins[0] || 1); }
  S.trip = 0; S.selTrip = 0;
  mount();
}
function bindHits() {
  FP.hits.querySelectorAll(".hit").forEach(h => { h.addEventListener("mouseenter", bayTooltip); h.addEventListener("mousemove", bayTooltip); h.addEventListener("mouseleave", () => { $("bayTip").style.display = "none"; }); h.addEventListener("click", bayTooltip); });
}
function mount() {
  setupGeometry();
  FP = makeFloor($("floor"), "plan"); FO = makeFloor($("opsFloor"), "ops"); FO.hits.remove();
  bindHits(); applyText(); buildControls(); buildKPIs(); renderAll();
}
function renderAll() {
  syncControls(); renderFamilies(); renderGhost(); renderPlanTrip(); renderLegend(); renderKPIs(); renderEvo(); renderTrade(); renderOps(); renderData(); syncURL();
}
function renderWeek() { syncControls(); renderFamilies(); renderPlanTrip(false); renderKPIs(); renderEvo(); syncURL(); }

/* eventos */
$("week").addEventListener("input", e => { S.week = +e.target.value; S.trip = 0; renderWeek(); });
$("tripPrev").addEventListener("click", () => { S.trip--; renderPlanTrip(); });
$("tripNext").addEventListener("click", () => { S.trip++; renderPlanTrip(); });
$("daySel").addEventListener("change", e => { S.day = +e.target.value; S.selTrip = 0; renderOps(); syncURL(); });
$("skuInput").addEventListener("input", skuSearch);
$("skuInput").addEventListener("focus", skuSearch);
document.addEventListener("click", ev => { if (!ev.target.closest(".f.sku")) $("skuMatches").style.display = "none"; });
$("qtyInput").addEventListener("input", () => { if (RECO) showReco(RECO.sku); });
$("skuRandom").addEventListener("click", () => { const C = currentC(); if (!C) return; const i = Math.floor(Math.random() * SKU_NUM.length); $("skuInput").value = SKU_NUM[i]; showReco(i); });
$("csvTrips").addEventListener("click", csvTrips);
$("csvRestock").addEventListener("click", csvRestocks);
let timer = null;
function stopPlay() { S.playing = false; clearInterval(timer); timer = null; $("playIcon").innerHTML = '<path d="M3 2l9 5-9 5z" fill="currentColor"/>'; }
$("play").addEventListener("click", () => {
  if (S.playing) { stopPlay(); return; }
  S.playing = true; $("playIcon").innerHTML = '<rect x="2.5" y="2" width="3.5" height="10" fill="currentColor"/><rect x="8" y="2" width="3.5" height="10" fill="currentColor"/>';
  if (S.week >= 10) { S.week = 1; renderWeek(); }
  timer = setInterval(() => { if (S.week >= 10) { stopPlay(); return; } S.week++; S.trip = 0; renderWeek(); }, 1000);
});
document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => showView(b.dataset.view)));
$("aboutBtn").addEventListener("click", () => $("about").showModal());
$("aboutClose").addEventListener("click", () => $("about").close());
$("about").addEventListener("click", ev => { if (ev.target === $("about")) $("about").close(); });
const CFG = Base.settings({button: $("cfgBtn"), lang: S.lang, theme: document.documentElement.dataset.theme, onLang: l => { S.lang = l; applyText(); buildControls(); buildKPIs(); renderAll(); }, onTheme: () => syncURL()});
let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (S.view === "plan") { renderEvo(); renderTrade(); } if (S.view === "data") renderData(); }, 150); });
Base.tooltips();

/* arranque */
D = window.WH[window.WH_INDEX.default];
if (Q.get("about") === "1") window.addEventListener("load", () => $("about").showModal());
if (!run()) S.window = windowsOf(S.policy)[0] || 1;
showView(S.view);
if (S.wh !== window.WH_INDEX.default) { const want = S.wh; S.wh = window.WH_INDEX.default; D = window.WH[S.wh]; mount(); selectWarehouse(want); } else mount();
window.WO_APP = { state: S, data: () => D, current: currentC, setView: showView, setTourActive(active){S.tour=!!active;syncURL();},
  selectTourTrip(index){const C=currentC();if(!C||!C.trips.length)return;clearReco(false);S.selTrip=Math.min(index,C.trips.length-1);renderOpsTrip(true);syncURL();},
  previewRestock(){const C=currentC();if(!C)return;const sku=C.restocks.length?C.restocks[0].sku:0;$("skuInput").value=SKU_NUM[sku];showReco(sku);},
  clearTourRestock(){if(RECO)clearReco(true);}, stopPlay };
if(window.SF_TOUR)window.SF_TOUR.init(window.WO_APP);
})();
