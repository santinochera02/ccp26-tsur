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
  const spinner  = $('spinner');
  const counter  = $('counter');
  const totalEl  = $('total');
  const labelEl  = $('label');
  const progress = $('progressBar');
  const hint     = $('hint');

  const A2 = 594 / 420;
  const DUR = 1000;                    // ms de una vuelta completa (botón / tecla)

  let pages = [];
  let i = 0;                           // lámina abierta (0-based)
  let W = 0, H = 0;                    // tamaño de la revista abierta
  let aspect = A2;
  let touched = false;
  let DIG = 2;                         // cifras del contador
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
      tiers = !!data.tiers;
    }catch(err){
      console.error('No se pudo cargar pages/pages.json', err);
      labelEl.textContent = 'Error al cargar';
      return;
    }
    if(!pages.length){ labelEl.textContent = 'Sin páginas'; return; }

    DIG = Math.max(2, String(pages.length).length);
    totalEl.textContent = String(pages.length);
    // siempre arranca desde la tapa (y limpia restos de enlaces viejos #pN)
    // ?ir=N (desde la página de inicio) abre en esa página; la URL se limpia,
    // así al refrescar vuelve a la tapa
    const ir = parseInt(new URLSearchParams(location.search).get('ir'), 10);
    i = ir ? clamp(ir - 1, 0, pages.length - 1) : 0;
    if(location.hash || location.search) history.replaceState(null, '', location.pathname);
    buildSections();

    layout();
    render();
    bindUI();
    maybeHint();
  }

  /* ---------- imágenes ----------
     Con "tiers" en el manifiesto hay dos niveles por página:
     lo/ liviana para pasar hojas, hi/ nítida para la página quieta y el zoom. */
  let tiers = false;
  const url = (n, hi) => 'pages/' + (tiers ? (hi ? 'hi/' : 'lo/') : '') + encodeURIComponent(pages[n].file) + (pages[n].single ? '?v=2' : '');
  const ok = (im) => im && im.complete && im.naturalWidth > 0;
  const LIMIT = { l:12, h:3 };         // cuántas guardar decodificadas
  function load(n, hi){
    if(n<0 || n>=pages.length) return null;
    hi = hi && tiers;
    const key = (hi ? 'h' : 'l') + n;
    if(cache.has(key)) return cache.get(key);
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      if(!hi){
        const a = im.naturalWidth / im.naturalHeight * (pages[n].single ? 2 : 1);
        if(n===i && a && Math.abs(a-aspect) > 0.01){ aspect = a; layout(); }
        if(Math.abs(n-i) <= 1 && !flip) warm();
      } else if(n===i && !flip){
        paintStill();                  // cambia a la nítida sin saltos
        warm();
      }
      updateSpinner();
    };
    im.src = url(n, hi);
    cache.set(key, im);
    const t = hi ? 'h' : 'l';
    const mine = [...cache.keys()].filter(k => k[0]===t);
    if(mine.length > LIMIT[t]){
      mine.sort((a,b)=>Math.abs(+b.slice(1)-i)-Math.abs(+a.slice(1)-i))
        .slice(0, mine.length-LIMIT[t]).forEach(k => cache.delete(k));
    }
    return im;
  }
  // la mejor imagen ya disponible de la lámina n
  function best(n){
    return ok(cache.get('h'+n)) ? url(n, true) : url(n, false);
  }
  // pinta en `el` la mitad `side` ('l' | 'r') de la lámina n
  function paint(el, n, side){
    el.classList.remove('blank');
    if(n<0 || n>=pages.length){ el.style.backgroundImage = 'none'; return; }
    const pg = pages[n];
    if(pg.single && pg.single !== side){
      el.style.backgroundImage = 'none'; el.classList.add('blank'); return;
    }
    load(n);
    el.style.backgroundImage = 'url("' + best(n) + '")';
    if(pg.single){ el.style.backgroundSize = '100% 100%'; el.style.backgroundPosition = '0 0'; }
    else { el.style.backgroundSize = '200% 100%'; el.style.backgroundPosition = side==='l' ? '0 0' : '100% 0'; }
  }
  function paintStill(){
    paint(pgL, i, 'l');
    paint(pgR, i, 'r');
    book.classList.toggle('single', !!pages[i].single);
  }
  function updateSpinner(){
    spinner.classList.toggle('show', !ok(cache.get('l'+i)));
  }

  /* ---------- tamaño ---------- */
  function layout(){
    const r = stage.getBoundingClientRect();
    if(!r.width || !r.height) return;
    W = Math.floor(Math.min(r.width * 0.98, r.height * 0.98 * aspect));
    H = Math.round(W / aspect);
    book.style.width = W + 'px';
    book.style.height = H + 'px';
    book.style.perspective = Math.round(W * 1.9) + 'px';   // profundidad según tamaño
    if(flip) done(flip.p > 0.5);
    else setBookX(shiftFor(i));
    if(Z.scale>1.01){ clampPan(); applyZoom(true); }
  }

  /* ---------- hojas sueltas centradas ----------
     La tapa (sola a la derecha) y la contratapa (sola a la izquierda) quedan
     centradas; al pasar la hoja la revista se desliza hasta quedar abierta. */
  function shiftFor(n){
    const pg = pages[n];
    if(!pg || !pg.single) return 0;
    return pg.single === 'r' ? -W/4 : W/4;
  }
  function setBookX(x){ book.style.setProperty('--bx', x.toFixed(1) + 'px'); }

  /* ---------- estado quieto: la lámina i abierta ---------- */
  function render(){
    document.body.classList.toggle('at-end', i === pages.length - 1);
    paintStill();
    setBookX(shiftFor(i));
    load(i, true);                     // la nítida, para la página quieta
    warm();
    leaf.className = 'leaf';
    setShade(pgL, 0); setShade(pgR, 0);

    const p = pages[i];
    counter.textContent = String(i+1).padStart(DIG,'0');
    labelEl.textContent = p.label || ('Lámina ' + (i+1));
    progress.style.width = (((i+1)/pages.length)*100) + '%';
    $('btnPrev').disabled = $('btnFirst').disabled = (i===0);
    $('btnNext').disabled = $('btnLast').disabled = (i===pages.length-1);

    updateSpinner();
    [i+1, i-1, i+2].forEach(load);
  }

  /* ---------- la vuelta de hoja ----------
     dir +1: la hoja derecha (der. de i / dorso izq. de i+1) va a la izquierda.
     dir -1: la hoja izquierda (izq. de i / dorso der. de i-1) va a la derecha.
     La hoja se dibuja en un canvas, columna por columna (1–2 px): cada columna gira
     un poco más que la anterior y el papel se curva (el borde lidera, el lomo acompaña).
     Antes eran franjas 3D del navegador y sus uniones se veían como líneas verticales. */
  const BEND = 0.34;                   // cuánto se arquea la hoja a mitad de vuelta
  const cv = document.createElement('canvas');
  cv.className = 'leafc';
  book.appendChild(cv);
  const ctx = cv.getContext('2d');
  const PAPER = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() || '#fff';
  let LF = null;                       // datos de la hoja en curso

  function buildLeaf(dir, to){
    const w = W/2, dpr = Math.min(window.devicePixelRatio || 1, 2);
    // margen: la hoja levantada se ve más grande por la perspectiva
    const mX = Math.round(W*.02), mT = Math.round(H*.24);
    const cw = W + 2*mX, ch = H + 2*mT;
    cv.style.left = -mX + 'px'; cv.style.top = -mT + 'px';
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.width = Math.round(cw*dpr); cv.height = Math.round(ch*dpr);
    load(i); load(to);
    LF = { w, dpr, mX, mT,
      front:{ n:i,  side: dir>0 ? 'r' : 'l', c:null },
      back: { n:to, side: dir>0 ? 'l' : 'r', c:null } };
    prep(LF.front); prep(LF.back);
    cv.classList.add('on');
  }
  // la mejor imagen ya cargada de la lámina n (o null: se ve el papel)
  function pick(n){
    const h = cache.get('h'+n); if(ok(h)) return h;
    const l = cache.get('l'+n); return ok(l) ? l : null;
  }
  // cada cara se copia UNA vez, al tamaño de pantalla, a un canvas propio: en cada cuadro se
  // recortan columnas de esa copia chica, no de la lámina grande. Las copias se preparan con
  // la página quieta (warm), así la vuelta arranca sin tirones.
  const faces = new Map();
  const DPR = () => Math.min(window.devicePixelRatio || 1, 2);
  function faceCanvas(n, side){
    const pg = pages[n];
    if(!pg || (pg.single && pg.single !== side)) return null;
    const im = pick(n);
    if(!im) return null;
    const q = DPR(), w = W/2;
    const key = n + side + (im === cache.get('h'+n) ? 'h' : 'l') + '|' + W + 'x' + H + '|' + q;
    if(faces.has(key)) return faces.get(key);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w*q)); c.height = Math.max(1, Math.round(H*q));
    const g = c.getContext('2d');
    g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height);
    if(pg.single) g.drawImage(im, 0, 0, c.width, c.height);
    else {
      const hw = im.naturalWidth/2;
      g.drawImage(im, side==='r' ? hw : 0, 0, hw, im.naturalHeight, 0, 0, c.width, c.height);
    }
    faces.set(key, c);
    if(faces.size > 8) faces.delete(faces.keys().next().value);
    return c;
  }
  function prep(face){
    const pg = pages[face.n];
    if(pg.single && pg.single !== face.side){ face.empty = true; return; }
    face.c = faceCanvas(face.n, face.side);
  }
  // con la página quieta: deja listas las caras que puede levantar la próxima vuelta
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 600 }) : (f) => setTimeout(f, 120);
  let warmT = 0;
  function warm(){
    if(warmT) return;
    warmT = 1;
    idle(() => {
      warmT = 0;
      if(flip || !W) return;
      [[i,'r'], [i,'l'], [i+1,'l'], [i-1,'r']].forEach(([n, sd]) => { if(n >= 0 && n < pages.length) faceCanvas(n, sd); });
    });
  }
  // rectángulo de origen (px de la copia) para el tramo [a, b] (px de la A2 abierta); null = cara vacía
  function src(face, a, b){
    if(face.empty) return null;
    if(!face.c) return [];
    const off = face.side==='r' ? LF.w : 0, k = face.c.width / LF.w;
    return [(a-off)*k, (b-off)*k];
  }

  function beginFlip(dir){
    if(flip) finishNow();
    const to = i + dir;
    if(to<0 || to>=pages.length) return false;
    resetZoom(true);
    leaf.className = 'leaf on ' + (dir>0 ? 'fwd' : 'bwd');
    buildLeaf(dir, to);
    if(dir>0) paint(pgR, to, 'r');     // queda debajo
    else      paint(pgL, to, 'l');
    flip = { dir, to, p:0, target:0, tween:null, raf:0, dragging:false };
    draw(0);
    return true;
  }

  // dibuja la hoja para un avance p (0 → 1)
  function draw(p){
    if(!flip || !LF) return;
    flip.p = p;
    const w = LF.w, P = W*1.9, cx = W/2, cy = H/2;     // misma perspectiva que .book
    const sg = flip.dir>0 ? 1 : -1;                     // hacia dónde sale la hoja desde el lomo
    const bend = BEND * Math.sin(Math.PI * p);
    const ang = (s) => Math.PI * clamp(p + bend*(s - 0.5), 0, 1);   // ángulo del papel a distancia s del lomo
    // luz: más clara cuanto más mira de frente
    const dark = (a) => (1 - Math.abs(Math.cos(a))) * 0.42;
    for(const f of [LF.front, LF.back]) if(!f.c && !f.empty) prep(f);   // si la lámina cargó recién

    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(LF.dpr, 0, 0, LF.dpr, LF.mX*LF.dpr, LF.mT*LF.dpr);   // coordenadas de la revista

    const n = Math.max(1, Math.min(Math.round(w/2), 160)), cw = w / n;   // columnas de 2–5 px
    let u = 0, z = 0, s0 = 1, X0 = cx;
    for(let k=0; k<n; k++){
      const a = ang((k + .5) / n);
      const u1 = u + cw*Math.cos(a), z1 = z + cw*Math.sin(a);
      const s1 = P / (P - z1), X1 = cx + sg*u1*s1;
      const front = (X1 - X0)*sg > 0;
      const face = front ? LF.front : LF.back;
      const d0 = k*cw, d1 = d0 + cw;
      const r = face.side==='r' ? src(face, w+d0, w+d1) : src(face, w-d1, w-d0);
      if(r){
        // bordes al píxel exacto de pantalla: las columnas se tocan sin solaparse ni dejar rendijas
        const q = LF.dpr, m = LF.mX;
        const xl = Math.round((Math.min(X0, X1) + m)*q)/q - m, xr = Math.round((Math.max(X0, X1) + m)*q)/q - m;
        const left = xl, wd = xr - xl;
        const sc = (s0 + s1)/2, top = cy - cy*sc, hg = H*sc;
        if(wd <= 0){ /* columna más angosta que un píxel: la cubre la vecina */ }
        else if(r.length){
          const c = face.c;
          ctx.drawImage(c, r[0], 0, Math.max(.01, r[1]-r[0]), c.height, left, top, wd, hg);
        } else { ctx.fillStyle = PAPER; ctx.fillRect(left, top, wd, hg); }
        const dk = dark(a);
        if(wd > 0 && dk > .002){ ctx.fillStyle = 'rgba(0,0,0,' + dk.toFixed(3) + ')'; ctx.fillRect(left, top, wd, hg); }
      }
      u = u1; z = z1; s0 = s1; X0 = X1;
    }
    castShadow(p, u / w);                               // proyección del borde (en anchos de página)
    const x0 = shiftFor(i), x1 = shiftFor(flip.to);
    if(x0 !== x1) setBookX(x0 + (x1 - x0) * easeInOut(p));
  }

  // sombra que la hoja proyecta sobre la página que está debajo del borde
  function castShadow(p, xEdge){
    const lift = Math.sin(Math.PI * p);
    const fwd = flip.dir>0;
    const under = fwd ? pgR : pgL, landing = fwd ? pgL : pgR;
    const deg = (el) => (el===pgR ? 90 : 270);              // medido desde el lomo
    const grad = (el, X, spread, alpha) =>
      `linear-gradient(${deg(el)}deg, rgba(0,0,0,0) ${Math.max(0,X-0.4)}%, rgba(0,0,0,${alpha.toFixed(3)}) ${X}%, rgba(0,0,0,0) ${X+spread}%)`;
    const spread = 6 + 26*lift;
    if(xEdge >= 0){
      setCast(under, grad(under, xEdge*100, spread, 0.42*lift));
      setCast(landing, `linear-gradient(${deg(landing)}deg, rgba(0,0,0,${(0.18*lift).toFixed(3)}), rgba(0,0,0,0) 30%)`);
    } else {
      setCast(landing, grad(landing, -xEdge*100, spread, 0.42*lift));
      setCast(under, `linear-gradient(${deg(under)}deg, rgba(0,0,0,${(0.22*lift).toFixed(3)}), rgba(0,0,0,0) 35%)`);
    }
  }
  function setCast(el, bg){
    const sh = el.querySelector('.sh');
    sh.style.transition = 'none';
    sh.style.background = bg;
    sh.style.setProperty('--sh', '1');
  }
  function setShade(el, v){
    const sh = el.querySelector('.sh');
    sh.style.background = '';
    sh.style.setProperty('--sh', v.toFixed(3));
  }

  /* ---------- motor: un solo bucle de cuadros ---------- */
  const easeInOut = (t) => 0.5 - 0.5*Math.cos(Math.PI*t);                 // como papel: arranca y frena suave
  const easeOut   = (t) => 1 - Math.pow(1 - t, 3);
  function loop(now){
    const f = flip;
    if(!f) return;
    if(f.tween){
      const tw = f.tween;
      const t = clamp((now - tw.t0) / tw.dur, 0, 1);
      draw(tw.from + (tw.to - tw.from) * tw.ease(t));
      if(t >= 1){ done(tw.to === 1); return; }
    } else if(f.dragging){
      // la hoja sigue al dedo con un leve retardo: más orgánico
      const d = f.target - f.p;
      draw(Math.abs(d) < 0.0008 ? f.target : f.p + d*0.32);
    }
    f.raf = requestAnimationFrame(loop);
  }
  function run(){ if(flip && !flip.raf) flip.raf = requestAnimationFrame(loop); }

  // termina la vuelta: commit (llega al otro lado) o vuelve atrás.
  // vel: velocidad al soltar (avance por ms) para continuar el impulso
  function settle(commit, vel){
    if(!flip) return;
    const f = flip;
    f.dragging = false;
    f.commit = commit;
    const to = commit ? 1 : 0;
    const remaining = Math.abs(to - f.p);
    if(reduceMotion || remaining < 0.01){ done(commit); return; }
    let dur, ease;
    if(vel == null){                       // vuelta por botón / tecla
      dur = DUR; ease = easeInOut;
    } else {                               // al soltar: sale con el impulso que traía
      const v = Math.abs(vel) * (Math.sign(vel) === Math.sign(to - f.p) ? 1 : 0);
      dur = clamp(remaining / Math.max(v, 0.0012) * 3, 220, 200 + DUR*remaining);
      ease = easeOut;
    }
    f.tween = { from:f.p, to, t0:performance.now(), dur, ease };
    // seguro: si el navegador no da cuadros (pestaña en segundo plano), termina igual
    clearTimeout(f.safety);
    f.safety = setTimeout(() => { if(flip === f) done(commit); }, dur + 200);
    run();
  }
  function done(commit){
    if(!flip) return;
    cancelAnimationFrame(flip.raf);
    clearTimeout(flip.safety);
    if(commit) i = flip.to;
    flip = null;
    leaf.textContent = '';
    LF = null;
    cv.classList.remove('on');
    ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0, 0, cv.width, cv.height);
    render();
  }
  function finishNow(){ if(flip) done(flip.tween ? flip.commit : flip.p > 0.5); }

  function turn(dir){
    if(flip) finishNow();
    // pasar de la contratapa = cerrar la carpeta (lo maneja el libro 3D de carpeta.html)
    if(dir > 0 && i === pages.length - 1){ document.dispatchEvent(new CustomEvent('ccp:end')); return; }
    if(!beginFlip(dir)) return;
    if(reduceMotion){ done(true); return; }
    settle(true);
  }
  const next = () => turn(+1);
  const prev = () => turn(-1);
  function goTo(n){
    if(flip) done(false);
    n = clamp(n, 0, pages.length-1);
    if(n===i) return;
    if(Math.abs(n-i)===1){ turn(n>i ? 1 : -1); return; }
    jump(n);
  }
  // salto largo: fundido corto, cambio de lámina, aparece
  let jumpT = 0;
  function jump(n){
    resetZoom(true);
    load(n);
    clearTimeout(jumpT);
    if(reduceMotion){ i = n; render(); return; }
    book.classList.add('fade');
    jumpT = setTimeout(() => {
      i = n; render();
      void book.offsetWidth;
      book.classList.remove('fade');
    }, 180);
  }

  /* ---------- secciones ---------- */
  let sections = [];
  const secName = (n) => (pages[n].label || '').split(' · ')[0];
  function buildSections(){
    sections = [];
    pages.forEach((pg, n) => {
      const name = secName(n);
      if(!name || name==='Tapa' || name==='Contratapa') return;
      const last = sections[sections.length-1];
      if(last && last.name === name) last.end = n;
      else sections.push({ name, start:n, end:n });
    });
    const list = $('secList');
    list.textContent = '';
    sections.forEach((sc, k) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.innerHTML = '<span class="n"></span><span class="t"></span><span class="r"></span>';
      b.querySelector('.n').textContent = String(k+1).padStart(2,'0');
      b.querySelector('.t').textContent = sc.name;
      b.querySelector('.r').textContent = sc.start===sc.end ? String(sc.start+1) : (sc.start+1) + '–' + (sc.end+1);
      b.addEventListener('click', () => { closeSections(); goTo(sc.start); mark(); });
      sc.btn = b;
      li.appendChild(b); list.appendChild(li);
    });
    // marcas en la barra de progreso donde empieza cada sección
    const bar = $('progress');
    bar.querySelectorAll('.tick').forEach(t => t.remove());
    sections.slice(1).forEach(sc => {
      const t = document.createElement('i');
      t.className = 'tick';
      t.style.left = ((sc.start + 1) / pages.length * 100) + '%';
      bar.appendChild(t);
    });
  }
  const secPanel = $('sections');
  const secOpen = () => !secPanel.hidden;
  function openSections(){
    if(flip) done(flip.p > 0.5);
    sections.forEach(sc => sc.btn.parentNode.classList.toggle('cur', i>=sc.start && i<=sc.end));
    secPanel.hidden = false;
    $('btnSections').setAttribute('aria-expanded','true');
    void secPanel.offsetWidth;          // fija el estado inicial y anima la entrada
    secPanel.classList.add('show');
    const cur = sections.find(sc => i>=sc.start && i<=sc.end);
    (cur ? cur.btn : $('secClose')).focus({preventScroll:false});
    mark();
  }
  function closeSections(){
    secPanel.classList.remove('show');
    $('btnSections').setAttribute('aria-expanded','false');
    setTimeout(() => { secPanel.hidden = true; }, 200);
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
      if(start.dragFlip){ settle(false, 0); start.dragFlip = false; }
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
      if(start.dragFlip){ flip.dragging = true; start.hist = []; run(); }
    }
    if(start.dragFlip && flip){
      // el borde de la hoja queda bajo el dedo: proyección del giro (coseno)
      const u = 1 - (-dx * start.dir) / (W/2);
      const p = Math.acos(clamp(u, -1, 1)) / Math.PI;
      flip.target = p;
      const now = performance.now();
      start.hist.push({ t:now, p });
      while(start.hist.length > 2 && now - start.hist[0].t > 90) start.hist.shift();
    }
  }

  function onUp(e){
    const had = pts.has(e.pointerId);
    pts.delete(e.pointerId);
    if(!had || pts.size>=1 || !start) return;

    const dt = Date.now() - start.t;
    if(start.dragFlip && flip){
      const dx = e.clientX - start.x;
      const h = start.hist || [];
      const vel = h.length > 1 ? (h[h.length-1].p - h[0].p) / Math.max(1, h[h.length-1].t - h[0].t) : 0;
      const flick = vel > 0.0015, back = vel < -0.0015;     // avance por ms
      settle(!back && (flip.target > 0.35 || flick), vel);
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
    if(document.body.classList.contains('libro-on')) return;
    if(secOpen()){ if(e.key==='Escape') closeSections(); return; }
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
    $('btnFirst').addEventListener('click', ()=>{ goTo(0); mark(); });
    $('btnLast').addEventListener('click', ()=>{ goTo(pages.length-1); mark(); });
    $('btnSections').addEventListener('click', ()=> secOpen() ? closeSections() : openSections());
    $('btnMeta').addEventListener('click', openSections);
    $('secClose').addEventListener('click', closeSections);
    secPanel.addEventListener('click', (e)=>{ if(e.target === secPanel) closeSections(); });

    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('wheel', onWheel, {passive:false});
    window.addEventListener('keydown', onKey);

    let rz;
    window.addEventListener('resize', ()=>{ clearTimeout(rz); rz = setTimeout(layout, 80); });

  }

  // para el libro 3D de entrada / salida
  window.CCPViewer = { show(n){ if(flip) done(false); resetZoom(true); i = clamp(n, 0, pages.length-1); render(); }, get i(){ return i; } };

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
