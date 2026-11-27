/* Recorrido comercial de Radar. No modifica los datos ni los modelos. */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const texts = {
    es: {
      steps: [
        ["Detectá oportunidades para ganar más", "Identificá dónde podés mejorar tus ingresos, reducir costos y evitar pérdidas."],
        ["Vender más no siempre es ganar más", "Descubrí qué productos venden bien, pero dejan poca ganancia."],
        ["Entendé tus costos", "Conocé cuánto dinero te queda de cada venta después de descontar sus costos asociados."],
        ["Probá antes de decidir", "Evaluá cómo cambiaría tu rentabilidad al modificar precios, costos o condiciones de venta."],
        ["Descubrí qué productos aportan más a tu negocio", "Cada figura representa un producto. Compará cuánto vendés y cuánto ganás para decidir cuáles potenciar y cuáles revisar."],
        ["Priorizá tu producción", "Aprovechá mejor tus recursos fabricando los productos que más conviene reponer."],
        ["Llevemos esta solución a tu negocio", "Podemos desarrollar una herramienta adaptada a tus productos, datos y necesidades."]
      ],
      alternative: ["Detectá productos para revisar", "Identificá qué productos tienen oportunidades de mejora y qué decisiones conviene evaluar."],
      product:"Producto", viewProduct:"Ver ficha", simulate:"Simular precio", viewCatalog:"Ver productos", viewPlan:"Ver producción", skip:"Omitir recorrido", prev:"Anterior", next:"Siguiente", done:"Finalizar", contact:"Hablemos de tu negocio", close:"Cerrar recorrido",
      example:"Ejemplo: se simula un cambio de precio. El impacto total supone el mismo volumen de ventas.", progress:(n)=>"Paso "+n+" de 7"
    },
    en: {
      steps: [
        ["Find opportunities to earn more", "Identify where you can improve revenue, reduce costs and avoid losses."],
        ["Selling more does not always mean earning more", "Find products that sell well but leave little contribution."],
        ["Understand your costs", "See how much money remains from each sale after its associated costs."],
        ["Test before deciding", "Evaluate how changes in prices, costs or sales conditions affect profitability."],
        ["Find which products contribute most to your business", "Each marker represents a product. Compare sales volume and contribution to decide which products to promote or review."],
        ["Prioritize production", "Make better use of your resources by producing the items that most need replenishment."],
        ["Bring this solution to your business", "We can build a tool tailored to your products, data and needs."]
      ],
      alternative:["Find products worth reviewing", "Identify products with opportunities for improvement and decisions worth evaluating."],
      product:"Product", viewProduct:"View product", simulate:"Test price", viewCatalog:"View products", viewPlan:"View production", skip:"Skip tour", prev:"Back", next:"Next", done:"Finish", contact:"Let's talk about your business", close:"Close tour",
      example:"Example: a price change is simulated. Total impact assumes unchanged sales volume.", progress:(n)=>"Step "+n+" of 7"
    }
  };
  let app, step = -1, example, target, overlay, shade, card, focusBefore, serial=0;
  let originalPrice = null, moving = false;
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
  const sheet = () => $("#sheet");
  function removeOverlay() {
    document.querySelectorAll(".sf-tour-map-example").forEach(e=>e.classList.remove("sf-tour-map-example"));
    if (!overlay) return;
    if (overlay.matches(":popover-open")) overlay.hidePopover();
    overlay.remove(); overlay = null;
  }
  function closeSheet() { if (sheet().open) $("#sheetClose").click(); }
  function restorePrice() {
    if (originalPrice !== null && sheet().open) {
      const input = $(".sim-price input[type=number]");
      if (input) { input.value = originalPrice; input.dispatchEvent(new Event("input",{bubbles:true})); }
    }
    originalPrice = null;
  }
  function stop() {
    ++serial; step = -1; moving=false; removeOverlay(); restorePrice();
    app.setTourActive(false);
    const f = sheet().open ? $("#sheetClose") : focusBefore;
    if (f && f.isConnected) f.focus({preventScroll:true});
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
    const lang=app.state.lang, copy=texts[lang], entry=(step===1 && (!example || example.rule!=="volume")) ? copy.alternative : copy.steps[step];
    overlay=el("div","sf-tour");overlay.setAttribute("popover","manual");
    shade=el("div","sf-tour-shade");card=el("section","sf-tour-card");
    card.setAttribute("role","dialog");card.setAttribute("aria-modal","true");card.setAttribute("aria-labelledby","sf-tour-title");
    const top=el("div","sf-tour-top");
    top.append(el("span","sf-tour-count",copy.progress(step+1)),button("×","sf-tour-x",stop));
    top.lastChild.setAttribute("aria-label",copy.close);
    const title=el("h2","",entry[0]);title.id="sf-tour-title";
    const description=el("p","",entry[1]);
    card.append(top,title);
    if(step>=1 && step<=3 && example) {
      const product=example.m.prod.name;
      card.append(el("div","sf-tour-product",copy.product+": "+(product[lang]||product.es)));
    }
    card.append(description);
    if(step===3 && originalPrice!==null) card.append(el("p","sf-tour-note",copy.example));
    if(step===6) {
      const a=el("a","sf-tour-contact",copy.contact+" →");
      a.href=new URL($(".portfolio-return").getAttribute("href"),location.href).href.replace(/#.*$/,"")+"#contacto";
      card.append(a);
    }
    const foot=el("div","sf-tour-foot");
    foot.append(button(copy.skip,"sf-tour-skip",stop));
    const nav=el("div","sf-tour-nav");
    if(step>0) nav.append(button(copy.prev,"btn",()=>show(step-1)));
    const nextLabel=[copy.next,copy.viewProduct,copy.simulate,copy.viewCatalog,copy.viewPlan,copy.next,copy.done][step];
    const next=button(nextLabel+(step===6?"":" →"),"btn primary",()=>step===6?stop():show(step+1));
    nav.append(next);foot.append(nav);card.append(foot);overlay.append(shade,card);
    (sheet().open?sheet():document.body).append(overlay);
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
      console.error("[MR tour] Could not open step", n+1, error);
      stop();
    });
  }
  async function showStep(n) {
    const previous=step, ticket=++serial;
    // Briefly release the spotlight before moving so the visitor can follow the interface.
    if(overlay) {
      overlay.classList.add("leaving");
      card.querySelectorAll("button").forEach(b=>b.disabled=true);
      await pause(150);
      if(ticket!==serial)return;
    }
    removeOverlay(); restorePrice(); step=n;
    if(n<=1 || n>=4) {
      const wasOpen=sheet().open;
      closeSheet();
      if(wasOpen) {await pause(210);if(ticket!==serial)return;}
    }
    if(n<=1) {
      if(app.state.view!=="radar")app.setView("radar");
      if(app.state.line!=="all") $("#chipsLine button").click();
      if(app.state.rule!=="all") $("#chipsRule button").click();
    }
    if(n===2 || n===3) {
      if(!sheet().open || app.state.product!==example.m.prod.id) {
        // Open the same product using its real "Ficha del producto" button.
        const source=previous===1?$('.op[data-idx="'+example.idx+'"] .acts .ghost2'):null;
        if(source) {
          source.classList.add("sf-tour-trigger");
          source.focus({preventScroll:true});
          await pause(260);
          source.classList.remove("sf-tour-trigger");
          if(ticket!==serial)return;
          source.click();
        } else app.openSheet(example.m.prod.id,{sim:{ch:example.m.main}});
        // Show the product header before scrolling to its economics.
        await pause(340);
        if(ticket!==serial)return;
      }
    }
    if(n===4 || n===5) {
      const view=n===4?"catalog":"plan";
      if(app.state.view!==view) {
        const tab=$('.tabs button[data-view="'+view+'"]');
        if(tab){await reveal(tab,ticket);if(ticket!==serial)return;tab.classList.add("sf-tour-trigger");await pause(180);tab.classList.remove("sf-tour-trigger");if(ticket!==serial)return;tab.click();}
        else app.setView(view);
      }
      if(n===4) {
        // Use the sales-volume vs. unit-margin perspective described in this step.
        if(app.state.persp!=="margin") $("#segPersp button").click();
        if(app.state.line!=="all") $("#chipsLine2 button").click();
      }
    }
    const selector=["#rBook .book-est",example?'.op[data-idx="'+example.idx+'"]':"#ops","#sec-econ","#simSummary","#map","#pTiles",null][n];
    const t=selector?($(selector)||(n===1?$("#ops"):null)):null;
    await reveal(t,ticket);
    if(ticket!==serial)return;
    if(n===3) {
      const input=$(".sim-price input[type=number]");
      if(input) {
        originalPrice=+input.value;
        const price=example.action && example.action.price;
        input.value=(Number.isFinite(price)&&price>originalPrice)?price:Math.round(originalPrice*1.1/100)*100;
        input.dispatchEvent(new Event("input",{bubbles:true}));
      }
    }
    if(n===4 && example && Number.isInteger(example.m.pi)) {
      const mark=$('.bub[data-pi="'+example.m.pi+'"]');
      if(mark)mark.classList.add("sf-tour-map-example");
    }
    if(n!==6 && (!t || !t.getBoundingClientRect().height))throw Error("Missing tour target: "+n);
    mount(t);
  }
  function start() {
    if(step>=0||moving) stop();
    focusBefore=document.activeElement;
    document.querySelectorAll("dialog[open]").forEach(d=>{if(d.id!=="sheet")d.close();});
    const list=app.opps().list;
    example=list.find(o=>o.rule==="volume") || list.find(o=>o.rule==="erosion") || list[0];
    if(!example) {
      const m=app.metrics()[0];
      if(!m)return;
      example={m,idx:"none",rule:"",action:{}};
    }
    if(!("showPopover" in HTMLElement.prototype)) {app.setTourActive(false);app.setView("radar");alert(app.state.lang==="en"?"This browser does not support guided tours. You can still explore the demo.":"Este navegador no admite el recorrido guiado. Podés explorar la demo libremente.");return;}
    app.setTourActive(true);
    return show(0);
  }
  function init(instance) {
    if (app) return;
    app=instance;
    const auto=app.state.tour;
    $("#tourBtn").addEventListener("click",start);
    window.addEventListener("resize",position);
    document.addEventListener("scroll",position,true);
    document.addEventListener("keydown",e=>{
      if(step<0 && !moving)return;
      if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();stop();}
      if(e.key==="Tab" && overlay){
        const focusable=[...card.querySelectorAll("button:not(:disabled),a[href]")];
        if(!focusable.length){e.preventDefault();return;}
        const idx=focusable.indexOf(document.activeElement);
        if(idx===-1||(!e.shiftKey&&idx===focusable.length-1)||(e.shiftKey&&idx===0)){
          e.preventDefault();focusable[e.shiftKey?focusable.length-1:0].focus();
        }
      }
    },true);
    sheet().addEventListener("cancel",e=>{if(step>=0){e.preventDefault();stop();}});
    if(auto)start();
  }
  window.MR_TOUR={init,start,stop,get step(){return step;}};
})();