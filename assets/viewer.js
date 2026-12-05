/* ============================================================
   Carpeta digital · Centro Cultural Prado · TFC 2026
   Visor de láminas: navegación + swipe + pinch/doble-toque zoom.
   Vanilla JS, sin dependencias.
   ============================================================ */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const stage    = $('stage');
  const pageWrap = $('pageWrap');
  const img      = $('pageImg');
  const spinner  = $('spinner');
  const counter  = $('counter');
  const totalEl  = $('total');
  const labelEl  = $('label');
  const progress = $('progressBar');
  const hint     = $('hint');

  let pages = [];
  let i = 0;                 // índice actual (0-based)
  let touched = false;       // ¿ya interactuó?

  // ---- estado de zoom / pan ----
  const Z = { scale:1, x:0, y:0, min:1, max:6 };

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

    // página inicial desde el hash (#p3) o 1
    const fromHash = parseInt((location.hash.match(/\d+/)||[])[0], 10);
    i = clamp((fromHash||1) - 1, 0, pages.length - 1);

    bindUI();
    show(i, true);
    maybeHint();
  }

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- mostrar una página ----------
     dir: +1 pasa hacia adelante, -1 hacia atrás, 0/undefined sin deslizar */
  function show(n, instant, dir){
    i = clamp(n, 0, pages.length - 1);
    resetZoom(true);

    const p = pages[i];
    const animate = !instant && !!dir && !reduceMotion;

    // metadatos
    counter.textContent = String(i+1).padStart(2,'0');
    labelEl.textContent = p.label || ('Página ' + (i+1));
    progress.style.width = (((i+1)/pages.length)*100) + '%';
    history.replaceState(null,'', '#p' + (i+1));
    $('btnPrev').disabled = $('tapPrev').disabled = (i===0);
    $('btnNext').disabled = $('tapNext').disabled = (i===pages.length-1);

    spinner.classList.add('show');
    img.classList.remove('ready');
    $('gutter').classList.remove('show');

    const loader = new Image();
    loader.onload = () => {
      img.src = loader.src;
      img.alt = p.label ? ('Lámina: ' + p.label) : ('Página ' + (i+1));

      if(animate){
        // la lámina entra deslizándose desde el lado del avance
        img.style.transition = 'none';
        img.style.transform = 'translateX(' + (dir*30) + 'px)';
        void img.offsetWidth;                       // fuerza reflow
        img.style.transition =
          'transform .36s cubic-bezier(.22,.61,.36,1), opacity .3s ease';
        img.style.transform = 'translateX(0)';
      } else {
        img.style.transition = instant ? 'none' : '';
        img.style.transform = 'translateX(0)';
      }

      requestAnimationFrame(() => {
        img.classList.add('ready');
        spinner.classList.remove('show');
      });
      setTimeout(updateGutter, animate ? 300 : 0);
    };
    loader.onerror = () => {
      spinner.classList.remove('show');
      labelEl.textContent = 'No se encontró ' + p.file;
    };
    loader.src = 'pages/' + encodeURIComponent(p.file);

    preload(i+1); preload(i-1);
  }

  function preload(n){
    if(n<0 || n>=pages.length) return;
    const im = new Image();
    im.src = 'pages/' + encodeURIComponent(pages[n].file);
  }

  const next = () => { if(i<pages.length-1) show(i+1, false, +1); };
  const prev = () => { if(i>0) show(i-1, false, -1); };

  /* ---------- zoom ---------- */
  function applyZoom(instant){
    pageWrap.style.transition = instant ? 'none' : '';
    pageWrap.style.transform = `translate(${Z.x}px, ${Z.y}px) scale(${Z.scale})`;
    const on = Z.scale > 1.01;
    stage.classList.toggle('zoomed', on);
    const zb = $('btnZoom');
    zb.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function resetZoom(instant){ Z.scale=1; Z.x=0; Z.y=0; applyZoom(instant); }

  function zoomTo(scale, cx, cy){
    const r = stage.getBoundingClientRect();
    const ox = (cx==null? r.width/2 : cx) - r.width/2;
    const oy = (cy==null? r.height/2 : cy) - r.height/2;
    const prevScale = Z.scale;
    const s = clamp(scale, Z.min, Z.max);
    // mantener el punto bajo el dedo/cursor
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
    const w = img.clientWidth  * Z.scale;
    const h = img.clientHeight * Z.scale;
    const mx = Math.max(0, (w - r.width)/2);
    const my = Math.max(0, (h - r.height)/2);
    Z.x = clamp(Z.x, -mx, mx);
    Z.y = clamp(Z.y, -my, my);
  }

  /* ---------- gestos (pointer events) ---------- */
  const pts = new Map();
  let start = null;

  function onDown(e){
    if(e.target.classList && e.target.classList.contains('tap-zone')) return;
    pts.set(e.pointerId, {x:e.clientX, y:e.clientY});
    stage.setPointerCapture?.(e.pointerId);
    if(pts.size===1){
      start = {
        x:e.clientX, y:e.clientY, t:Date.now(),
        zx:Z.x, zy:Z.y, scale:Z.scale, moved:false
      };
      pageWrap.classList.add('dragging');
    } else if(pts.size===2){
      const [a,b] = [...pts.values()];
      start.pinchDist = dist(a,b);
      start.pinchScale = Z.scale;
      start.cx = (a.x+b.x)/2; start.cy = (b.y+b.y)/2;
    }
  }

  function onMove(e){
    if(!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, {x:e.clientX, y:e.clientY});

    if(pts.size===2 && start){
      const [a,b] = [...pts.values()];
      const d = dist(a,b);
      const ns = start.pinchScale * (d / start.pinchDist);
      const r = stage.getBoundingClientRect();
      zoomTo(ns, (a.x+b.x)/2 - r.left, (a.y+b.y)/2 - r.top);
      start.moved = true;
      return;
    }

    if(pts.size===1 && start){
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if(Math.abs(dx)+Math.abs(dy) > 6) start.moved = true;

      if(Z.scale>1.01){
        // pan
        Z.x = start.zx + dx;
        Z.y = start.zy + dy;
        clampPan();
        applyZoom(true);
      } else {
        // arrastre horizontal para "preparar" cambio de página
        const damp = (Math.abs(dx) > Math.abs(dy)) ? dx : 0;
        pageWrap.style.transition='none';
        pageWrap.style.transform = `translate(${damp*0.25}px,0) scale(1)`;
      }
    }
  }

  function onUp(e){
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    pageWrap.classList.remove('dragging');

    if(pts.size>=1){ return; } // seguía otro dedo (fin de pinch)
    if(!start) return;

    const dt = Date.now() - start.t;
    const dx = (p? p.x : start.x) - start.x;
    const dy = (p? p.y : start.y) - start.y;

    if(Z.scale<=1.01){
      // ¿swipe de página?
      if(Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)*1.3){
        (dx<0 ? next : prev)();
        mark();
      } else {
        pageWrap.style.transition='';
        pageWrap.style.transform='translate(0,0) scale(1)';
        // ¿doble toque?
        if(!start.moved && dt<260) handleTap(e);
      }
    } else {
      applyZoom(false);
      if(!start.moved && dt<260) handleTap(e);
    }
    start = null;
  }

  // doble toque -> zoom
  let lastTap = 0;
  function handleTap(e){
    const now = Date.now();
    const r = stage.getBoundingClientRect();
    if(now - lastTap < 300){
      toggleZoom(e.clientX - r.left, e.clientY - r.top);
      lastTap = 0;
    } else {
      lastTap = now;
    }
  }

  /* ---------- teclado + rueda ---------- */
  function onKey(e){
    if(e.key==='ArrowRight' || e.key==='PageDown'){ next(); mark(); }
    else if(e.key==='ArrowLeft' || e.key==='PageUp'){ prev(); mark(); }
    else if(e.key==='Home'){ show(0); mark(); }
    else if(e.key==='End'){ show(pages.length-1); mark(); }
    else if(e.key==='+'||e.key==='='){ zoomTo(Z.scale*1.4); }
    else if(e.key==='-'){ zoomTo(Z.scale/1.4); }
    else if(e.key==='0'||e.key==='Escape'){ resetZoom(false); }
  }
  function onWheel(e){
    if(e.ctrlKey || Z.scale>1.01){
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      zoomTo(Z.scale * (e.deltaY<0 ? 1.12 : 0.89), e.clientX-r.left, e.clientY-r.top);
    }
  }

  /* ---------- helpers ---------- */
  // dimensiona el pliegue central para que coincida con la lámina
  function updateGutter(){
    const g = $('gutter');
    if(!img.clientWidth || !img.clientHeight){ return; }
    g.style.width  = Math.round(img.clientWidth * 0.09) + 'px';
    g.style.height = img.clientHeight + 'px';
    g.classList.add('show');
  }

  function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
  function dist(a,b){ return Math.hypot(a.x-b.x, a.y-b.y); }
  function mark(){ touched = true; hint.classList.remove('show'); }
  function maybeHint(){
    setTimeout(()=>{ if(!touched) hint.classList.add('show'); }, 900);
    setTimeout(()=>{ hint.classList.remove('show'); }, 6500);
  }

  /* ---------- enlaces de UI ---------- */
  function bindUI(){
    $('btnNext').addEventListener('click', ()=>{ next(); mark(); });
    $('btnPrev').addEventListener('click', ()=>{ prev(); mark(); });
    $('tapNext').addEventListener('click', ()=>{ next(); mark(); });
    $('tapPrev').addEventListener('click', ()=>{ prev(); mark(); });
    $('btnZoom').addEventListener('click', ()=>toggleZoom());

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('wheel', onWheel, {passive:false});
    window.addEventListener('keydown', onKey);
    // el zoom por doble toque/clic lo maneja handleTap (pointer events),
    // así funciona igual en touch y con mouse sin doble disparo.
    window.addEventListener('resize', ()=>{ updateGutter(); if(Z.scale>1.01){ clampPan(); applyZoom(true);} });
    window.addEventListener('hashchange', ()=>{
      const n = parseInt((location.hash.match(/\d+/)||[])[0],10);
      if(n && (n-1)!==i) show(n-1);
    });
  }

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
