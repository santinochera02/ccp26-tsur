/* Nube de puntos del Prado · crudo real (WebGL sin librerías), fondo TRANSPARENTE.
   Maqueta centrada que gira; primero el sitio, luego aparecen las capas (verde, arroyo, instituciones).
   Datos: inicio/nube/nube_data.js (window.NUBE). Motor adaptado de la defensa. */
(function(){
  const cv = document.getElementById('nubeCv');
  const stage = cv && cv.closest('.terr-stage');
  const marcaFoto = () => { if(stage) stage.classList.add('nofx'); };   // CSS muestra el .webp de respaldo
  if(!cv || !window.NUBE){ marcaFoto(); return; }
  let gl;
  try{ gl = cv.getContext('webgl', {antialias:false, alpha:true, premultipliedAlpha:true, powerPreference:'high-performance'}); }catch(e){}
  if(!gl || !window.DecompressionStream){ marcaFoto(); return; }

  const tan = Math.tan(17*Math.PI/180);
  const ss = (a,b,x) => { x = Math.min(1, Math.max(0, (x-a)/(b-a))); return x*x*(3-2*x); };
  /* pose del home: maqueta CENTRADA (ox=0), girando lento */
  const POSE = {R:540, d:1320, el:33, az:-92, ox:0, oy:0.075, P:.72, cx:0, cy:0};
  const WSPIN = 7;                 // grados por segundo
  const T3 = [1.4, 5.6, 10, 14.6]; // segundos en que entra cada capa (verde, arroyo, instituciones, proyecto)
  const SMAX = 17;                 // al llegar acá las capas quedan completas y solo sigue girando

  function mat(d,el,az,cx,cy,asp){const f=1/tan,nr=5,fr=5000,e=el*Math.PI/180,a=az*Math.PI/180,D=[Math.cos(e)*Math.cos(a),Math.cos(e)*Math.sin(a),Math.sin(e)],E=[D[0]*d+cx,D[1]*d+cy,D[2]*d],Q=[-Math.sin(a),Math.cos(a),0],U=[-Math.sin(e)*Math.cos(a),-Math.sin(e)*Math.sin(a),Math.cos(e)],dt=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2],A=(fr+nr)/(fr-nr),B=-2*fr*nr/(fr-nr),g=f/asp,k=dt(D,E);
    const r=[[Q[0]*g,Q[1]*g,0,-dt(Q,E)*g],[U[0]*f,U[1]*f,U[2]*f,-dt(U,E)*f],[-D[0]*A,-D[1]*A,-D[2]*A,k*A+B],[-D[0],-D[1],-D[2],k]],o=new Float32Array(16);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)o[j*4+i]=r[i][j];return o;}

  const VS=`attribute vec3 p; attribute float c; uniform mat4 M; uniform vec2 O; uniform float q,F,uV,uE,uA,uR,uP,uD,uS; uniform vec4 uL; uniform float uW; varying vec2 ln; varying vec3 col;
    float h(vec3 v){return fract(sin(dot(v,vec3(12.9898,78.233,37.719)))*43758.5453);}
    void main(){ vec3 w=p*q; float r=h(p); gl_Position=M*vec4(w,1.); float d=gl_Position.w; gl_Position.xy+=O*d;
      float l=mod(c,16.),lu=floor(c/16.)/15.; bool ed=l>4.5&&l<5.5,ins=l>5.5&&l<6.5,ps=l>6.5&&l<7.5,pv=l>7.5&&l<8.5,ag=l>8.5&&l<9.5,ap=l>9.5,cal=l>.5&&l<1.5,su=l<.5; float z=1.;
      vec3 k=vec3(.70,.70,.69)*(.20+.80*lu);
      if(l>1.5&&l<3.5||ins) z=.74;
      if(su||ps) k=vec3(.235)*(.45+.55*lu);
      if(cal||pv||ap){ vec3 gr=vec3(.50)*(.35+.75*lu), ve=mix(vec3(.10,.30,.17),vec3(.52,.86,.56),lu); k=mix(gr,ve,uV);
        if(cal) k=mix(k,mix(vec3(.09,.21,.13),vec3(.36,.60,.39),lu),uS); else k=mix(k,mix(vec3(.09,.36,.19),vec3(.47,.93,.55),lu),uS*(ap?1.:uL.x)); }
      if(ps) k=mix(k,vec3(.11,.23,.14)*(.5+.6*lu),uS*uL.x);
      if(ins){ k=mix(k,mix(vec3(.05,.08,.62),vec3(.36,.45,1.),lu),uS*uL.z); }
      if(ag) k=vec3(.13,.19,1.)*(.45+.6*lu);
      k=mix(vec3(.1137,.1137,.1059),k,uD);
      if(ed) k=mix(vec3(.10,.14,1.),vec3(.72,.77,1.),r*r*r);
      bool vis=ed?(w.z/9.2*.7+r*.3<uE):(r<uA&&length(w.xy)<uR); if((su||ps)&&uE>.3&&abs(w.x)<35.&&w.y>-12.5&&w.y<15.5)vis=false; if(ap)vis=vis&&w.z/14.*.6+r*.4<uE; if(ag)vis=vis&&(.5+w.x/1000.)<uL.y;
      ln=vec2(uW,length(w.xy)/uR);
      if(uW>.5){ vis=true; float b=l<2.5?1.:l<3.5?.34:l<4.5?.62:1.; vec3 q=vec3(.97,.98,1.)*b; if(ins)q=mix(q,vec3(.46,.55,1.),uS*uL.z);
        k=mix(vec3(.1137,.1137,.1059),q,mix(uD,1.,.6)*min(uA,1.)); gl_Position.z-=.0006*d; }
      if(!vis) gl_Position=vec4(2.,2.,2.,1.);
      gl_PointSize=clamp((ed?mix(.10,.22,uS):uP*z)*F/d,1.,9.); col=k; }`;
  const FS=`precision mediump float; varying vec3 col; varying vec2 ln; void main(){if(ln.x>.5){if(ln.y>1.)discard;}else{vec2 u=gl_PointCoord-.5; if(dot(u,u)>.27)discard;} gl_FragColor=vec4(col,1.);}`;

  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(o);return o;};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
  const u={};['M','O','q','F','uV','uE','uA','uR','uP','uD','uS','uL','uW'].forEach(x=>u[x]=gl.getUniformLocation(pr,x));
  const aP=gl.getAttribLocation(pr,'p'), aC=gl.getAttribLocation(pr,'c');
  gl.enable(gl.DEPTH_TEST);

  let ok=false, b1,bc,b2, n=NUBE.n, m=NUBE.m;
  (async()=>{
    const s=atob(NUBE.b), a=new Uint8Array(s.length); for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i); NUBE.b=null;
    const r=await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mk=d=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);return b;};
    const X=new Int16Array(r,0,n),Y=new Int16Array(r,n*2,n),Z=new Int16Array(r,n*4,n),p1=new Int16Array(n*3),c1=new Uint8Array(r,n*6,n),p2=new Int16Array(r.slice(n*7,n*7+m*6));
    for(let i=0,j=0;i<n;i++){p1[j++]=X[i];p1[j++]=Y[i];p1[j++]=Z[i];}
    b1=mk(p1); bc=mk(c1); b2=mk(p2);
    ok=true;
  })().catch(e=>{console.warn('nube:',e); marcaFoto();});
  cv.addEventListener('webglcontextlost',()=>marcaFoto());

  /* calidad adaptable: [fracción de puntos, resolución] */
  const Q=[[1,1.8],[.6,1.4],[.34,1.1],[.16,.85]];
  let niv=1, ac=0, nc=0, tp=0, t0=0, raf=0;

  function dib(s, az){
    const f=Q[niv][0], o=POSE, dpr=devicePixelRatio||1;
    const cw=cv.clientWidth||16, ch=cv.clientHeight||9;
    const W=Math.round(Math.max(700, Math.min(2600, cw*dpr*Q[niv][1])));
    const H=Math.max(1, Math.round(W*ch/cw));
    if(cv.width!==W || cv.height!==H){ cv.width=W; cv.height=H; }
    const asp=W/H;
    /* en pantallas angostas (celu) aleja un poco para no cortar de más; muestra el mismo territorio (R fijo) */
    const dEff = o.d * Math.min(1.22, Math.max(1, 1.08/asp));
    gl.viewport(0,0,cv.width,cv.height);
    gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(u.M,false,mat(dEff,o.el,az,o.cx,o.cy,asp));
    gl.uniform2f(u.O,o.ox,o.oy);
    gl.uniform1f(u.F, cv.height/2/tan*Math.pow(f,-.42));
    gl.uniform1f(u.uR,o.R); gl.uniform1f(u.uP,o.P);
    gl.uniform1f(u.uS,1); gl.uniform1f(u.uD,1); gl.uniform1f(u.uW,0);
    gl.uniform4f(u.uL, ss(T3[0],T3[0]+1.2,s), ss(T3[1],T3[1]+1.8,s)*1.6, ss(T3[2],T3[2]+1,s), 0);
    gl.uniform1f(u.uA, ss(0,1.3,s)*1.01);
    gl.uniform1f(u.uV, ss(1.4,2.8,s));
    const E=ss(T3[3],T3[3]+1.6,s);
    gl.uniform1f(u.uE, E*1.02);
    gl.bindBuffer(gl.ARRAY_BUFFER,b1); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP,3,gl.SHORT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,bc); gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC,1,gl.UNSIGNED_BYTE,false,0,0);
    gl.uniform1f(u.q,.04); gl.drawArrays(gl.POINTS,0,n*f|0);
    if(E>.001){ gl.bindBuffer(gl.ARRAY_BUFFER,b2); gl.vertexAttribPointer(aP,3,gl.SHORT,false,0,0); gl.disableVertexAttribArray(aC); gl.vertexAttrib1f(aC,5); gl.uniform1f(u.q,.003); gl.drawArrays(gl.POINTS,0,m*f|0); }
  }

  let activo=false;
  function cuadro(t){
    if(!activo) return;
    raf=requestAnimationFrame(cuadro);
    if(!ok){ t0=t; tp=0; return; }
    /* adaptación: si va lento baja calidad, si sobra sube */
    if(tp && t-tp<900){ ac+=t-tp; if(++nc>=20){ const ms=ac/nc; ac=nc=0; if(ms>32 && niv<3) niv++; else if(ms<17 && niv>0) niv--; } }
    tp=t;
    const e=(t-t0)/1000;
    dib(Math.min(e, SMAX), POSE.az + WSPIN*e);
  }
  function arranca(){ if(activo) return; activo=true; tp=0; raf=requestAnimationFrame(t=>{t0=t; cuadro(t);}); }
  function frena(){ activo=false; cancelAnimationFrame(raf); }

  /* corre solo cuando la sección está en pantalla */
  const io=new IntersectionObserver(es=>{ es[0].isIntersecting ? arranca() : frena(); }, {threshold:.05});
  io.observe(stage);
})();
