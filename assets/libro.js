/* Libro 3D de la carpeta (tapa dura). Uso:
     const b = Libro3D(elemento, { spin: .12, float: true });
     b.toggle()  → abre / cierra la tapa
   Arrastrar = girar (con inercia) · doble clic = abrir / cerrar. */
(function(){
  const TPL = `
  <div class="bk-floor"></div>
  <div class="bk-pivot"><div class="bk-book">
    <div class="bk-fc bk-back" style="background-image:url(pages/hi/159.webp?v=3)"><div class="bk-sh"></div></div>
    <div class="bk-fc bk-ed bk-r bk-back-r"></div><div class="bk-fc bk-ed bk-t bk-back-t"></div><div class="bk-fc bk-ed bk-bt bk-back-b"></div>
    <div class="bk-fc bk-back-in"></div>
    <div class="bk-fc bk-spine"><span class="bk-lg">TFC</span><span class="bk-t">centro cultural prado</span>
      <span class="bk-a">santiago nochera<br/>florencia pérez</span><span class="bk-m">CCP—26<sup>TFC</sup></span><div class="bk-sh"></div></div>
    <div class="bk-fc bk-pg-r"></div><div class="bk-fc bk-pg-t"></div><div class="bk-fc bk-pg-b"></div>
    <div class="bk-fc bk-first" style="background-image:url(pages/lo/002.webp)"></div>
    <div class="bk-cover">
      <div class="bk-fc bk-f" style="background-image:url(pages/hi/001.webp?v=3)"><div class="bk-sh"></div></div>
      <div class="bk-fc bk-ed bk-r bk-cv-r"></div><div class="bk-fc bk-ed bk-t bk-cv-t"></div><div class="bk-fc bk-ed bk-bt bk-cv-b"></div>
      <div class="bk-fc bk-in"><i style="background-image:url(pages/lo/002.webp)"></i><div class="bk-sh"></div></div>
    </div>
  </div></div>`;

  window.Libro3D = function(root, opts){
    opts = Object.assign({ spin: 0, float: false, dbl: true, rest: { ry: 34, rx: 9 }, onToggle: null, onTap: null }, opts || {});
    root.classList.add('bk3d');
    root.innerHTML = TPL;
    const pivot = root.querySelector('.bk-pivot'), book = root.querySelector('.bk-book'), cover = root.querySelector('.bk-cover');
    const floor = root.querySelector('.bk-floor');
    const inner = root.querySelector('.bk-cover .bk-in');
    const [shBack, shSpine, shF, shI] = ['.bk-back .bk-sh', '.bk-spine .bk-sh', '.bk-cover .bk-f .bk-sh', '.bk-cover .bk-in .bk-sh'].map(s => root.querySelector(s));

    const R = opts.rest;
    const cur = { ry: R.ry - 70, rx: R.rx + 8, op: 0 }, tgt = { ry: R.ry, rx: R.rx, op: 0 };
    let vel = 0, drag = null, open = false, last = performance.now(), visible = true, raf = 0, t0 = performance.now();

    function setOpen(v){
      open = v; tgt.op = v ? 1 : 0;
      if(v){ tgt.ry = Math.round(tgt.ry / 360) * 360; tgt.rx = 12; vel = 0; }
      else { tgt.rx = R.rx; tgt.ry += R.ry; }
      opts.onToggle && opts.onToggle(v);
    }

    root.addEventListener('pointerdown', e => {
      if(e.button > 0) return;
      drag = { x: e.clientX, y: e.clientY, ry: tgt.ry, rx: tgt.rx, t: performance.now(), lx: e.clientX, moved: false, touch: e.pointerType === 'touch' };
      vel = 0;
    });
    root.addEventListener('pointermove', e => {
      if(!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if(!drag.moved){
        if(Math.hypot(dx, dy) < 4) return;
        if(drag.touch && Math.abs(dy) > Math.abs(dx)){ drag = null; return; }   // en celu, lo vertical es scroll
        drag.moved = true; root.classList.add('drag'); try{ root.setPointerCapture(e.pointerId); }catch(_){}
      }
      const now = performance.now(), dt = Math.max(1, now - drag.t);
      vel = (e.clientX - drag.lx) / dt * 0.45 * 16;
      drag.t = now; drag.lx = e.clientX;
      tgt.ry = drag.ry + dx * 0.45;
      if(!drag.touch) tgt.rx = Math.max(-35, Math.min(45, drag.rx - dy * 0.25));
    });
    const up = () => { if(!drag) return; const tap = !drag.moved; drag = null; root.classList.remove('drag'); if(tap && opts.onTap) opts.onTap(); };
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', () => { drag = null; root.classList.remove('drag'); });
    if(opts.dbl) root.addEventListener('dblclick', () => setOpen(!open));

    function frame(now){
      const dt = Math.min(48, now - last) / 16.67; last = now;
      if(!drag){
        if(Math.abs(vel) > .02){ tgt.ry += vel * dt; vel *= Math.pow(.94, dt); }
        else if(opts.spin && !open) tgt.ry += opts.spin * dt;
      }
      const k = 1 - Math.pow(1 - .1, dt);
      cur.ry += (tgt.ry - cur.ry) * k; cur.rx += (tgt.rx - cur.rx) * k;
      cur.op += (tgt.op - cur.op) * (1 - Math.pow(1 - .07, dt));
      const o = cur.op, e = o < .5 ? 4*o*o*o : 1 - Math.pow(-2*o + 2, 3) / 2;
      const W = book.clientWidth, shift = W / 2 * e;
      const fy = opts.float ? Math.sin((now - t0) / 1400) * Math.min(10, book.clientHeight * .05) * (1 - e) : 0;
      // abierto ocupa el doble de ancho: en pantallas angostas se achica para entrar entero
      const fit = Math.min(1, root.clientWidth * .94 / (2 * W)), sc = 1 + (fit - 1) * e;
      pivot.style.transform = `translateY(${fy.toFixed(2)}px) scale(${sc.toFixed(4)})`;
      book.style.transform = `translateX(${shift}px) rotateX(${cur.rx}deg) rotateY(${cur.ry}deg)`;
      cover.style.setProperty('--open', (-178 * e) + 'deg');
      // con la tapa cerrada, su interior no se dibuja (Chrome lo ponía delante de la contratapa al girar)
      const iv = e > .01 ? 'visible' : 'hidden'; if(inner.style.visibility !== iv) inner.style.visibility = iv;
      // luz de frente: cuanto más de canto, más oscuro
      const ry = cur.ry * Math.PI / 180, a = (cur.ry - 178 * e) * Math.PI / 180;
      shF.style.opacity = (Math.max(0, 1 - Math.cos(a)) * .35).toFixed(3);
      shI.style.opacity = (Math.max(0, 1 + Math.cos(a)) * .22).toFixed(3);
      shBack.style.opacity = (Math.max(0, 1 + Math.cos(ry)) * .3).toFixed(3);
      shSpine.style.opacity = (Math.max(0, 1 - Math.sin(ry)) * .3).toFixed(3);
      floor.style.transform = `translateX(${shift * .6}px) translateY(${(-fy * .4).toFixed(2)}px) scaleX(${(1 + e * .9 - fy * .004).toFixed(3)})`;
      raf = visible ? requestAnimationFrame(frame) : 0;
    }
    if('IntersectionObserver' in window){
      new IntersectionObserver(es => {
        visible = es[0].isIntersecting;
        if(visible && !raf){ last = performance.now(); raf = requestAnimationFrame(frame); }
      }).observe(root);
    }
    raf = requestAnimationFrame(frame);
    // snap: deja el libro abierto o cerrado sin animar · face: lleva el giro a un ángulo
    function snap(v){ open = v; tgt.op = cur.op = v ? 1 : 0; if(v){ tgt.ry = cur.ry = 0; tgt.rx = cur.rx = 12; } }
    function face(ry, rx){ vel = 0; tgt.ry = ry; if(rx != null) tgt.rx = rx; }
    return { toggle: () => setOpen(!open), setOpen, snap, face, setSpin: v => { opts.spin = v; }, get open(){ return open; } };
  };
})();
