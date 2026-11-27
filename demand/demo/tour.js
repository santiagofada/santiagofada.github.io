/* Recorrido comercial de demand; no altera datos ni modelos. */
(function(){
  "use strict";
  const kind="demand";
  const $=s=>document.querySelector(s);
  const steps={
  "es": [
    [
      "Producí lo necesario",
      "Reducí desperdicios y evitá perder ventas por falta de productos.",
      "Ver calendario"
    ],
    [
      "Anticipate a la demanda",
      "Prevé cuánto podrías vender según el historial, el clima y las promociones.",
      "Ver elaboración"
    ],
    [
      "Sabé cuánto preparar",
      "Obtené recomendaciones de producción para cada producto y sucursal.",
      "Probar cobertura"
    ],
    [
      "Encontrá el equilibrio",
      "Ajustá la cantidad de este producto según el riesgo de desperdicios y ventas perdidas.",
      "Ver seguimiento"
    ],
    [
      "Evaluá los resultados",
      "Compará las predicciones con las ventas reales y revisá sus diferencias.",
      "Ver datos"
    ],
    [
      "Conocé qué información necesitás",
      "El historial de ventas y los datos de productos permiten construir estas recomendaciones.",
      "Continuar"
    ],
    [
      "Planificá con tus propios datos",
      "Transformá tu historial de ventas en mejores decisiones de producción y abastecimiento.",
      "Finalizar"
    ]
  ],
  "en": [
    [
      "Prepare what you need",
      "Reduce waste and avoid losing sales when products run out.",
      "View calendar"
    ],
    [
      "Anticipate demand",
      "Estimate sales using history, weather and promotions.",
      "View preparation"
    ],
    [
      "Know how much to prepare",
      "Get preparation recommendations for each product and branch.",
      "Test coverage"
    ],
    [
      "Find the balance",
      "Adjust this product's quantity to balance waste and lost sales.",
      "View tracking"
    ],
    [
      "Evaluate results",
      "Compare forecasts with actual sales and review their differences.",
      "View data"
    ],
    [
      "Know what information you need",
      "Sales history and product data help build these recommendations.",
      "Continue"
    ],
    [
      "Plan using your own data",
      "Turn sales history into better production and purchasing decisions.",
      "Finish"
    ]
  ]
};
  const texts={es:{skip:"Omitir recorrido",prev:"Anterior",close:"Cerrar recorrido",contact:"Hablemos de tu negocio",coverage:"Ejemplo: cambiamos la cobertura para comparar los resultados.",progress:n=>"Paso "+n+" de 7"},en:{skip:"Skip tour",prev:"Back",close:"Close tour",contact:"Let's talk about your business",coverage:"Example: we change coverage to compare results.",progress:n=>"Step "+n+" of 7"}};
  let app, step=-1, target, overlay, shade, card, focusBefore, serial=0, manual=null, manualChanged=false, restock=false;
  let moving=false, selectedProduct=null;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pause = ms => new Promise(resolve=>setTimeout(resolve,reduced()?0:ms));
  const frame = () => new Promise(resolve=>requestAnimationFrame(resolve));
  async function reveal(el, ticket) {
    if(!el || ticket!==serial) return;
    el.scrollIntoView({block:"center",inline:"nearest",behavior:reduced()?"instant":"smooth"});
    // Wait until the target actually settles, including scroll inside the product sheet.
    let prev=el.getBoundingClientRect(), stable=0, start=performance.now();
    while(ticket===serial && performance.now()-start<1050) {
      await frame();
      const now=el.getBoundingClientRect();
      stable=Math.abs(now.top-prev.top)<0.5&&Math.abs(now.left-prev.left)<0.5?stable+1:0;
      prev=now;
      if(stable>=6 && (reduced() || performance.now()-start>180)) break;
    }
  }
  function removeOverlay() {
    if (!overlay) return;
    if (overlay.matches(":popover-open")) overlay.hidePopover();
    overlay.remove(); overlay = null;
  }
  function cleanup() {
    if(manualChanged){app.restoreManual(manual);manualChanged=false;}
    if(restock){app.clearTourRestock();restock=false;}
  }
  function stop() {
    ++serial; step=-1;moving=false;removeOverlay();cleanup();app.setTourActive(false);
    if(focusBefore && focusBefore.isConnected)focusBefore.focus({preventScroll:true});
  }
  function el(tag, cls, value) {
    const e=document.createElement(tag); if(cls)e.className=cls; if(value)e.textContent=value; return e;
  }
  function button(label,cls,fn) {const b=el("button",cls,label);b.type="button";b.onclick=fn;return b;}
  function position() {
    if (!overlay || !card) return;
    const w=overlay.clientWidth, h=overlay.clientHeight, gap=12, pad=7;
    let r=target && target.isConnected ? target.getBoundingClientRect() : null;
    if (r && (r.bottom<=0 || r.top>=h || r.right<=0 || r.left>=w)) r=null;
    const cw=card.offsetWidth, ch=card.offsetHeight;
    let x=(w-cw)/2, y=(h-ch)/2;
    if(r) {
      const l=Math.max(0,r.left-pad), t=Math.max(0,r.top-pad), right=Math.min(w,r.right+pad), bottom=Math.min(h,r.bottom+pad);
      Object.assign(shade.style,{left:l+"px",top:t+"px",width:(right-l)+"px",height:(bottom-t)+"px"});
      shade.classList.remove("full");
      const candidates=[
        [Math.max(gap,Math.min(w-cw-gap,(l+right-cw)/2)),bottom+gap],
        [Math.max(gap,Math.min(w-cw-gap,(l+right-cw)/2)),t-ch-gap],
        [l-cw-gap,Math.max(gap,Math.min(h-ch-gap,t))],
        [right+gap,Math.max(gap,Math.min(h-ch-gap,t))]
      ];
      const fit=candidates.find(([a,b])=>a>=gap && a+cw<=w-gap && b>=gap && b+ch<=h-gap);
      if(fit) [x,y]=fit;
      else {x=Math.max(gap,Math.min(w-cw-gap,(l+right-cw)/2)); y=(t>h-bottom)?gap:Math.max(gap,h-ch-gap);}
    } else {shade.classList.add("full"); shade.removeAttribute("style");}
    card.style.left=Math.max(gap,x)+"px";card.style.top=Math.max(gap,y)+"px";
  }
  function mount(t) {
    const lang=app.state.lang, copy=texts[lang], entry=steps[lang][step];
    overlay=el("div","sf-tour");overlay.setAttribute("popover","manual");
    shade=el("div","sf-tour-shade");card=el("section","sf-tour-card");
    card.setAttribute("role","dialog");card.setAttribute("aria-modal","true");card.setAttribute("aria-labelledby","sf-tour-title");
    const top=el("div","sf-tour-top");
    top.append(el("span","sf-tour-count",copy.progress(step+1)),button("×","sf-tour-x",stop));
    top.lastChild.setAttribute("aria-label",copy.close);
    const title=el("h2","",entry[0]);title.id="sf-tour-title";
    const description=el("p","",entry[1]);
    card.append(top,title);
    if(kind==="demand" && (step===2||step===3) && app.state.sel) {
      const p=app.state.sel.prod;card.append(el("div","sf-tour-product",p[lang]||p.es));
    }
    card.append(description);
    if(kind==="demand" && step===3 && manualChanged)card.append(el("p","sf-tour-note",copy.coverage));
    if(step===6) {
      const a=el("a","sf-tour-contact",copy.contact+" →");
      a.href=new URL($(".portfolio-return").getAttribute("href"),location.href).href.replace(/#.*$/,"")+"#contacto";
      card.append(a);
    }
    const foot=el("div","sf-tour-foot");
    foot.append(button(copy.skip,"sf-tour-skip",stop));
    const nav=el("div","sf-tour-nav");
    if(step>0) nav.append(button(copy.prev,"btn",()=>show(step-1)));
    const nextLabel=entry[2];
    const next=button(nextLabel+(step===6?"":" →"),"btn primary",()=>step===6?stop():show(step+1));
    nav.append(next);foot.append(nav);card.append(foot);overlay.append(shade,card);
    document.body.append(overlay);
    overlay.showPopover();
    target=t; position(); next.focus({preventScroll:true});
    moving=false;
  }
  function show(n) {
    if(moving)return;
    moving=true;
    const pending=showStep(n), ticket=serial;
    return pending.catch(error => {
      if(ticket!==serial)return;
      console.error("[SF tour] Could not open step", n+1, error);
      stop();
    });
  }
  async function navigate(view,ticket) {
    if(app.state.view===view)return;
    const tab=$('.tabs button[data-view="'+view+'"]');
    if(tab) {
      tab.classList.add("sf-tour-trigger");await reveal(tab,ticket);await pause(180);
      tab.classList.remove("sf-tour-trigger");if(ticket!==serial)return;tab.click();
    } else app.setView(view);
    await pause(160);
  }
  async function waitOps(ticket) {
    const begin=performance.now();
    while(ticket===serial && performance.now()-begin<20000) {
      if(app.current() && $("#opsContent") && !$("#opsContent").hidden && $("#opsMetrics").textContent.trim())return true;
      await new Promise(r=>setTimeout(r,100));
    }
    return false;
  }
  async function flash(node,ticket,action) {
    if(!node)return;
    await reveal(node,ticket);if(ticket!==serial)return;
    node.classList.add("sf-tour-trigger");await pause(220);node.classList.remove("sf-tour-trigger");
    if(ticket===serial && action)action();
  }
  async function showStep(n) {
    const previous=step,ticket=++serial;
    if(overlay) {
      overlay.classList.add("leaving");card.querySelectorAll("button").forEach(b=>b.disabled=true);
      await pause(150);if(ticket!==serial)return;
    }
    removeOverlay();cleanup();step=n;
    let t=null;
    if(kind==="demand") {
      if(n<=3)await navigate("plan",ticket);
      if(n===4)await navigate("track",ticket);
      if(n===5)await navigate("data",ticket);
      if(ticket!==serial)return;
      if(n===0)t=$(".plan-overview");
      if(n===1)t=$("#days");
      if(n===2 || n===3) {
        if(!$("#orderTable tr.row")) {
          const d=$("#days .day:not(.closed)");if(d)d.click();
        }
        if(n===2 && previous===1) {
          const day=$("#days .day.on:not(.closed)")||$("#days .day:not(.closed)");
          await flash(day,ticket,()=>day.click());
          if(ticket!==serial)return;
        }
        const rows=[...document.querySelectorAll('#orderTable tr.row[data-prepared="true"]')];
        let chosen=rows.find(r=>r.dataset.product===selectedProduct)||rows.find(r=>r.classList.contains("sel"))||rows[0];
        if(chosen){
          selectedProduct=chosen.dataset.product;
          if(!chosen.classList.contains("sel")){
            await flash(chosen,ticket,()=>chosen.click());
            if(ticket!==serial)return;
            chosen=[...document.querySelectorAll("#orderTable tr.row")].find(r=>r.dataset.product===selectedProduct);
          }
        }
        if(n===2) t=chosen||$("#orderTable");
        if(n===3) {
          if(chosen)await flash(chosen,ticket);
          if(ticket!==serial)return;
          t=$("#distPanel");
          await reveal(t,ticket);if(ticket!==serial)return;
          const slider=$("#slRange");
          if(slider) {
            manual=app.state.slManual;manualChanged=true;
            const v=Number(slider.value);
            slider.value=v<90?Math.min(99,v+10):Math.max(50,v-10);
            slider.dispatchEvent(new Event("input",{bubbles:true}));
          }
        }
      }
      if(n===4)t=$("#trackChart");
      if(n===5)t=$("#sources");
    } else {
      if(n<=3) {
        await navigate("ops",ticket);if(ticket!==serial)return;
        if(!await waitOps(ticket)) {if(ticket!==serial)return;throw Error("Warehouse data not ready");}
      }
      if(n===4)await navigate("plan",ticket);
      if(n===5)await navigate("data",ticket);
      if(ticket!==serial)return;
      if(n===0)t=$("#opsFloor");
      if(n===1) {
        const rows=[...document.querySelectorAll("#tripList tr.row")];
        const row=rows.find(r=>Number(r.dataset.k)!==app.state.selTrip)||rows[0];
        if(row)await flash(row,ticket,()=>app.selectTourTrip(Number(row.dataset.k)));
        if(ticket!==serial)return;
        t=$("#opsFloor");
      }
      if(n===2)t=$("#opsMetrics");
      if(n===3) {
        const input=$("#skuInput");await flash(input,ticket,()=>{app.previewRestock();restock=true;});
        if(ticket!==serial)return;t=$("#reco .reco")||$(".rs-tools");
      }
      if(n===4)t=$("#planMetrics");
      if(n===5)t=$("#sources");
    }
    await reveal(t,ticket);if(ticket!==serial)return;
    if(n!==6 && (!t || !t.getBoundingClientRect().height))throw Error("Missing tour target: "+n);
    mount(t);
  }
  function start() {
    if(step>=0||moving)stop();
    if(!("showPopover" in HTMLElement.prototype)){app.setTourActive(false);alert(app.state.lang==="en"?"This browser does not support guided tours. You can still explore the demo.":"Este navegador no admite el recorrido guiado. Podés explorar la demo libremente.");return;}
    focusBefore=document.activeElement;
    document.querySelectorAll("dialog[open]").forEach(d=>{if(d.id!=="sheet")d.close();});
    selectedProduct=null;
    app.setTourActive(true);return show(0);
  }
  function init(instance) {
    if(app)return;app=instance;
    $("#tourBtn").addEventListener("click",start);
    window.addEventListener("resize",position);document.addEventListener("scroll",position,true);
    document.addEventListener("keydown",e=>{
      if(step<0&&!moving)return;
      if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();stop();}
      if(e.key==="Tab"&&overlay){
        const f=[...card.querySelectorAll("button:not(:disabled),a[href]")];if(!f.length){e.preventDefault();return;}
        const i=f.indexOf(document.activeElement);
        if(i===-1||(!e.shiftKey&&i===f.length-1)||(e.shiftKey&&i===0)){e.preventDefault();f[e.shiftKey?f.length-1:0].focus();}
      }
    },true);
    if(app.state.tour)start();
  }
  window.SF_TOUR={init,start,stop,get step(){return step;}};
})();