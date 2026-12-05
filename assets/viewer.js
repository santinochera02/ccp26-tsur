/* ============================================================
   Carpeta digital · Centro Cultural Prado · TFC 2026
   Visor REVISTA: se ve la A2 abierta (dos A3 = página izq. y der.).
   La hoja derecha se agarra y se dobla sobre el lomo hacia la
   izquierda; su dorso es la A3 izquierda de la lámina siguiente.
   Las imágenes son las A2 enteras: cada página muestra su mitad.
   Arrastre que acompaña al dedo, flechas, teclado, pinch, doble toque.
   Vanilla JS, sin dependencias.
   ============================================================ */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const stage    = $('stage');
  const zoomEl   = $('zoom');
  const book     = $('book');
  const pgL      = $('pgL');
  const pgR      = $('pgR');
  const leaf     = $('leaf');
  const leafF    = $('leafF');
  const leafB    = $('leafB');
  const spinner  = $('spinner');
  const counter  = $('counter');
  const totalEl  = $('total');
  const labelEl  = $('label');
  const progress = $('progressBar');
  const hint     = $('hint');

  const A2 = 594 / 420;
  const DUR = 700;                     // ms de una vuelta completa
  const EASE = 'cubic-bezier(.3,.1,.25,1)';

  let pages = [];
  let i = 0;                           // lámina abierta (0-based)
  let W = 0, H = 0;                    // tamaño de la revista abierta
  let aspect = A2;
  let touched = false;
  let flip = null;                     // {dir, p, timer}
  const cache = new Map();             // imágenes precargadas

  const Z = { scale:1, x:0, y:0, min:1, max:6 };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- carga del manifiesto ---------- */
  async function boot(){
    try{
      const res = await fetch('pages/pages.json', {cache:'no-cache'});
      if(!res.ok) throw new Error('pages.json ' + res.status);
      const data = await res.json();
      pages = (data.pages || data).filter(p => p && p.file);
    }catch(err){
      console.error('No se pudo cargar pages/pages.json', err);
      labelEl.textContent = 'Error al cargar';
      return;
    }
    if(!pages.length){ labelEl.textContent = 'Sin páginas'; return; }

    totalEl.textContent = String(pages.length).padStart(2,'0');
    i = clamp((parseInt((location.hash.match(/\d+/)||[])[0],10) || 1) - 1, 0, pages.length-1);

    layout();
    render();
    bindUI();
    maybeHint();
  }

  /* ---------- imágenes ---------- */
  const url = (n) => 'pages/' + encodeURIComponent(pages[n].file);
  function load(n){
    if(n<0 || n>=pages.length) return null;
    if(cache.has(n)) return cache.get(n);
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      const a = im.naturalWidth / im.naturalHeight;
      if(n===i && a && Math.abs(a-aspect) > 0.01){ aspect = a; layout(); }
      updateSpinner();
    };
    im.src = url(n);
    cache.set(n, im);
    // no guardar demasiadas láminas decodificadas en memoria
    if(cache.size > 9){
      [...cache.keys()].sort((a,b)=>Math.abs(b-i)-Math.abs(a-i)).slice(0, cache.size-9)
        .forEach(key => cache.delete(key));
    }
    return im;
  }
  // pinta en `el` la mitad `side` ('l' | 'r') de la lámina n
  function paint(el, n, side){
    if(n<0 || n>=pages.length){ el.style.backgroundImage = 'none'; return; }
    load(n);
    el.style.backgroundImage = 'url("' + url(n) + '")';
    el.style.backgroundPosition = side==='l' ? '0 0' : '100% 0';
  }
  function updateSpinner(){
    const im = cache.get(i);
    spinner.classList.toggle('show', !(im && im.complete && im.naturalWidth));
  }

  /* ---------- tamaño ---------- */
  function layout(){
    const r = stage.getBoundingClientRect();
    if(!r.width || !r.height) return;
    W = Math.floor(Math.min(r.width * 0.98, r.height * 0.98 * aspect));
    H = Math.round(W / aspect);
    book.style.width = W + 'px';
    book.style.height = H + 'px';
    if(Z.scale>1.01){ clampPan(); applyZoom(true); }
  }

  /* ---------- estado quieto: la lámina i abierta ---------- */
  function render(){
    paint(pgL, i, 'l');
    paint(pgR, i, 'r');
    leaf.className = 'leaf';
    setShade(pgL, 0); setShade(pgR, 0);

    const p = pages[i];
    counter.textContent = String(i+1).padStart(2,'0');
    labelEl.textContent = p.label || ('Lámina ' + (i+1));
    progress.style.width = (((i+1)/pages.length)*100) + '%';
    history.replaceState(null, '', '#p' + (i+1));
    $('btnPrev').disabled = (i===0);
    $('btnNext').disabled = (i===pages.length-1);

    updateSpinner();
    [i+1, i-1, i+2].forEach(load);
  }

  /* ---------- la vuelta de hoja ----------
     dir +1: la hoja derecha (der. de i / dorso izq. de i+1) va a la izquierda.
     dir -1: la hoja izquierda (izq. de i / dorso der. de i-1) va a la derecha. */
  function beginFlip(dir){
    if(flip) finishNow();
    const to = i + dir;
    if(to<0 || to>=pages.length) return false;
    resetZoom(true);

    leaf.className = 'leaf on ' + (dir>0 ? 'fwd' : 'bwd');
    if(dir>0){
      paint(leafF, i, 'r');  paint(leafB, to, 'l');
      paint(pgR, to, 'r');   // queda debajo
    } else {
      paint(leafF, i, 'l');  paint(leafB, to, 'r');
      paint(pgL, to, 'l');
    }
    flip = { dir, to, p:0, timer:null };
    setProgress(0, false);
    return true;
  }

  // p: 0 (hoja apoyada en su lado) → 1 (hoja del otro lado)
  function setProgress(p, animate){
    if(!flip) return;
    flip.p = p;
    const ang = (flip.dir>0 ? -180 : 180) * p;
    leaf.style.transition = animate ? `transform ${DUR*Math.max(.35, animate)}ms ${EASE}` : 'none';
    leaf.style.transform = `rotateY(${ang}deg)`;

    // sombras: la hoja se oscurece de canto; la página que se descubre, a la sombra de la hoja
    const lift = Math.sin(Math.PI * p);
    const t = animate ? `opacity ${DUR*Math.max(.35, animate)}ms ${EASE}` : 'none';
    [leafF, leafB].forEach(f => setShade(f, lift*0.9, t));
    const under = flip.dir>0 ? pgR : pgL;
    const landing = flip.dir>0 ? pgL : pgR;
    setShade(under, (1-p)*0.9, t);
    setShade(landing, p>0.5 ? lift*0.6 : 0, t);
  }
  function setShade(el, v, t){
    const sh = el.querySelector('.sh');
    sh.style.transition = t || 'none';
    sh.style.setProperty('--sh', v.toFixed(3));
  }

  // termina la vuelta: commit (llega al otro lado) o vuelve atrás
  function settle(commit){
    if(!flip) return;
    const f = flip;
    f.commit = commit;
    const remaining = commit ? (1 - f.p) : f.p;
    if(reduceMotion || remaining < 0.02){ done(commit); return; }
    setProgress(commit ? 1 : 0, remaining);
    f.timer = setTimeout(() => done(commit), DUR*Math.max(.35, remaining) + 20);
  }
  function done(commit){
    if(!flip) return;
    clearTimeout(flip.timer);
    if(commit) i = flip.to;
    flip = null;
    leaf.style.transition = 'none';
    leaf.style.transform = 'none';
    render();
  }
  function finishNow(){ if(flip) done(flip.timer ? flip.commit : flip.p > 0.5); }

  function turn(dir){
    if(flip) finishNow();
    if(!beginFlip(dir)) return;
    if(reduceMotion){ done(true); return; }
    // pequeño arranque para que la hoja "despegue" antes de animar
    void leaf.offsetWidth;            // fija el estado inicial antes de animar
    settle(true);
  }
  const next = () => turn(+1);
  const prev = () => turn(-1);
  function goTo(n){
    if(flip) done(false);
    n = clamp(n, 0, pages.length-1);
    if(n===i) return;
    if(Math.abs(n-i)===1){ turn(n>i ? 1 : -1); return; }
    i = n; render();
  }

  /* ---------- zoom ---------- */
  function applyZoom(instant){
    zoomEl.classList.toggle('instant', !!instant);
    zoomEl.style.transform = `translate(${Z.x}px, ${Z.y}px) scale(${Z.scale})`;
    const on = Z.scale > 1.01;
    stage.classList.toggle('zoomed', on);
    $('btnZoom').setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function resetZoom(instant){ Z.scale=1; Z.x=0; Z.y=0; applyZoom(instant); }
  function zoomTo(scale, cx, cy){
    if(flip) done(false);
    const r = stage.getBoundingClientRect();
    const ox = (cx==null? r.width/2 : cx) - r.width/2;
    const oy = (cy==null? r.height/2 : cy) - r.height/2;
    const prevScale = Z.scale;
    const s = clamp(scale, Z.min, Z.max);
    Z.x = ox - ((ox - Z.x) * (s/prevScale));
    Z.y = oy - ((oy - Z.y) * (s/prevScale));
    Z.scale = s;
    if(s<=1.001){ Z.x=0; Z.y=0; }
    clampPan();
    applyZoom(false);
  }
  function toggleZoom(cx,cy){
    if(Z.scale>1.01) resetZoom(false);
    else zoomTo(2.6, cx, cy);
    mark();
  }
  function clampPan(){
    const r = stage.getBoundingClientRect();
    const mx = Math.max(0, (W * Z.scale - r.width)/2);
    const my = Math.max(0, (H * Z.scale - r.height)/2);
    Z.x = clamp(Z.x, -mx, mx);
    Z.y = clamp(Z.y, -my, my);
  }

  /* ---------- gestos ---------- */
  const pts = new Map();
  let start = null;

  function onDown(e){
    pts.set(e.pointerId, {x:e.clientX, y:e.clientY});
    try{ stage.setPointerCapture(e.pointerId); }catch(_){}
    if(pts.size===1){
      start = { x:e.clientX, y:e.clientY, t:Date.now(), zx:Z.x, zy:Z.y, moved:false, dragFlip:false };
    } else if(pts.size===2 && start){
      const [a,b] = [...pts.values()];
      start.pinchDist = dist(a,b);
      start.pinchScale = Z.scale;
      start.pinch = true;
      if(start.dragFlip){ settle(false); start.dragFlip = false; }
    }
  }

  function onMove(e){
    if(!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if(!start) return;

    if(pts.size===2){
      const [a,b] = [...pts.values()];
      const r = stage.getBoundingClientRect();
      zoomTo(start.pinchScale * (dist(a,b) / start.pinchDist),
             (a.x+b.x)/2 - r.left, (a.y+b.y)/2 - r.top);
      start.moved = true;
      return;
    }

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if(Math.abs(dx)+Math.abs(dy) > 6) start.moved = true;

    if(Z.scale>1.01){
      Z.x = start.zx + dx; Z.y = start.zy + dy;
      clampPan(); applyZoom(true);
      return;
    }
    if(start.pinch) return;

    // agarrar la hoja: hacia la izquierda pasa adelante, hacia la derecha vuelve
    if(!start.dragFlip && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)){
      if(flip) finishNow();
      start.dragFlip = beginFlip(dx<0 ? +1 : -1);
      start.dir = dx<0 ? +1 : -1;
    }
    if(start.dragFlip){
      // el borde de la hoja sigue al dedo: recorrer el ancho de la revista = vuelta completa
      const p = clamp((-dx * start.dir) / (W * 0.85), 0, 1);
      setProgress(p, false);
      start.last = { x:e.clientX, t:Date.now() };
    }
  }

  function onUp(e){
    const had = pts.has(e.pointerId);
    pts.delete(e.pointerId);
    if(!had || pts.size>=1 || !start) return;

    const dt = Date.now() - start.t;
    if(start.dragFlip && flip){
      const dx = e.clientX - start.x;
      const v = start.last ? (e.clientX - start.last.x) / Math.max(1, Date.now() - start.last.t) : 0;
      const flick = (-v * start.dir) > 0.4;           // px/ms en el sentido de la vuelta
      const back  = (v * start.dir) > 0.4;
      settle(!back && (flip.p > 0.35 || flick));
      if(Math.abs(dx) > 20) mark();
    } else if(Z.scale>1.01){
      applyZoom(false);
      if(!start.moved && dt<260) handleTap(e);
    } else if(!start.moved && dt<260){
      handleTap(e);
    }
    start = null;
  }

  // toque simple en los bordes = pasar página; doble toque al centro = zoom
  let lastTap = 0;
  function handleTap(e){
    const now = Date.now();
    const r = stage.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    if(Z.scale<=1.01 && (fx < 0.22 || fx > 0.78)){
      (fx < 0.22 ? prev : next)(); mark(); lastTap = 0; return;
    }
    if(now - lastTap < 300){
      toggleZoom(e.clientX - r.left, e.clientY - r.top);
      lastTap = 0;
    } else lastTap = now;
  }

  /* ---------- teclado + rueda ---------- */
  function onKey(e){
    if(e.key==='ArrowRight' || e.key==='PageDown' || e.key===' '){ e.preventDefault(); next(); mark(); }
    else if(e.key==='ArrowLeft' || e.key==='PageUp'){ prev(); mark(); }
    else if(e.key==='Home'){ goTo(0); mark(); }
    else if(e.key==='End'){ goTo(pages.length-1); mark(); }
    else if(e.key==='+'||e.key==='='){ zoomTo(Z.scale*1.4); }
    else if(e.key==='-'){ zoomTo(Z.scale/1.4); }
    else if(e.key==='0'||e.key==='Escape'){ resetZoom(false); }
  }
  let wheelLock = 0;
  function onWheel(e){
    if(e.ctrlKey || Z.scale>1.01){
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      zoomTo(Z.scale * (e.deltaY<0 ? 1.12 : 0.89), e.clientX-r.left, e.clientY-r.top);
      return;
    }
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if(Math.abs(d) < 12) return;
    e.preventDefault();
    const now = Date.now();
    if(now < wheelLock) return;
    wheelLock = now + 650;
    (d>0 ? next : prev)(); mark();
  }

  /* ---------- helpers ---------- */
  function clamp(x,a,b){ return Math.max(a, Math.min(b, x)); }
  function dist(a,b){ return Math.hypot(a.x-b.x, a.y-b.y); }
  function mark(){ touched = true; hint.classList.remove('show'); }
  function maybeHint(){
    setTimeout(()=>{ if(!touched) hint.classList.add('show'); }, 900);
    setTimeout(()=>{ hint.classList.remove('show'); }, 6500);
  }

  function bindUI(){
    $('btnNext').addEventListener('click', ()=>{ next(); mark(); });
    $('btnPrev').addEventListener('click', ()=>{ prev(); mark(); });
    $('btnZoom').addEventListener('click', ()=>toggleZoom());

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('wheel', onWheel, {passive:false});
    window.addEventListener('keydown', onKey);

    let rz;
    window.addEventListener('resize', ()=>{ clearTimeout(rz); rz = setTimeout(layout, 80); });
    window.addEventListener('hashchange', ()=>{
      const n = parseInt((location.hash.match(/\d+/)||[])[0],10);
      if(n && (n-1)!==i) goTo(n-1);
    });
  }

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
