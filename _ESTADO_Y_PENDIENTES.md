# Carpeta digital CCP — ESTADO y PENDIENTES

> Nota de traspaso (no es parte del sitio). Última actualización: **2026-12-06** (ver sección al final).
> Para retomar desde otra cuenta/sesión: leé esto primero. Todo lo del proyecto
> está en esta carpeta.

---

## Qué es
Visor web de las láminas del TFC (Centro Cultural Prado), pensado para abrirse
con un **QR desde la entrega impresa**. Idea de referencia que le gustó a Santiago:
`del-nombre-al-plato.vercel.app` (un fanzine digital que se pasa página a página).

Sitio **estático**, sin build ni dependencias (HTML + CSS + JS vanilla).

## Links y accesos
- **Online (producción):** https://ccp26-tsur.vercel.app  ← el QR apunta acá (fijo).
- **GitHub:** https://github.com/santinochera02/ccp26-tsur (cuenta `santinochera02`, repo público).
- **Vercel:** proyecto `ccp26-tsur`, plan Hobby, **auto-deploy** del branch `main`.
- **Carpeta local (este repo):** `G:\Mi unidad\TFC 2026\CLAUDE INSUMOS\carpeta-digital`
  (git ya inicializado, `origin` configurado; el push ya quedó autorizado en este equipo).

## Flujo de trabajo (IMPORTANTE)
Cada cambio se publica solo:
```
git add -A
git commit -m "..."
git push origin main      # Vercel redeploya en ~30 s; la URL y el QR NO cambian
```
Commits terminan con: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`

## Estructura (desde 05/12: inicio + carpeta)
```
carpeta-digital/
├─ index.html            # PÁGINA DE INICIO (portada, proyecto, imágenes, A3, programa, botón CARPETA)
├─ carpeta.html          # visor revista (se sirve en /carpeta); acepta ?ir=N para abrir en la página N
├─ inicio/
│  ├─ img/               # renders (de D:\ARQUITECTURA\2026\TFC\2do SEM\IMAGENES\FINALES)
│  └─ a3/                # las 6 A3 presentadas (de 00_ENTREGA FINAL\A3\CCP_A3_Nochera Perez DIGITAL.pdf)
├─ assets/               # styles.css + viewer.js del visor
├─ pages/                # pages.json + lo/ y hi/ (las 168 páginas)
├─ tools/                # book_to_pages.py (PDF entrega → páginas), pdf_to_pages.py (viejo), make_qr.py
├─ qr/                   # QR → ccp26-tsur.vercel.app (ahora abre el INICIO)
└─ vercel.json
```
**Volver a la carpeta sola en la raíz:** revertir el commit "Pagina de inicio..." (o renombrar
`carpeta.html` → `index.html` y sacar el inicio).

## Cómo cargar láminas (conversor)
**Flujo actual (desde 05/12): el PDF único de la entrega.**
```
python tools/book_to_pages.py --pdf "G:\Mi unidad\TFC 2026\02_2DO SEM\00_ENTREGA FINAL\VINCULOS IN DESIGN\ENTREGA FINALL.pdf"
```
- Cada página (una A2) sale en dos niveles: `pages/lo/NNN.webp` (~1800 px, para pasar hojas)
  y `pages/hi/NNN.webp` (180 dpi, WebP q82, se carga con la página quieta y para el zoom).
- Arma `pages/pages.json` con `"tiers": true`, nombres desde el encabezado de la lámina
  ("Construcción · .82–.83") y marca las A3 sueltas: tapa a la derecha, contratapa a la izquierda.
- Para cambiar de PDF (ej. `ENTREGA FINALv2.pdf`), volver a correrlo: borra y regenera `lo/` y `hi/`.

Conversor viejo (un PDF por lámina, carpeta por disciplina): `tools/pdf_to_pages.py` (sin niveles).

## Estado actual (lo que está PUBLICADO)
- **Entrega completa** cargada desde `ENTREGA FINALL.pdf` (168 páginas: tapa, 166 A2, contratapa).
- Existe un `ENTREGA FINALv2.pdf` más nuevo (05/12); falta que Santiago diga cuál es el definitivo.

## Qué tiene el visor hoy
- Navegación: swipe, flechas ← →, botones, toque en los bordes.
- Zoom: pinch y doble toque (los WebP a 200 dpi se dejan leer las cotas).
- **Pliegue central:** sombra sutil al centro de cada A2 marcando la separación de las dos A3.
- **Vuelta de página tipo revista** (ver abajo).
- **Tapa y contratapa centradas:** al abrir/cerrar, la revista se desliza hasta quedar abierta.
- **Botones inicio / fin** (⇤ ⇥) con salto por fundido.
- **Secciones:** botón ☰ (o tocar el nombre de la página) abre el índice de secciones con su rango
  de páginas; salta directo. Marcas finas en la barra de progreso donde empieza cada sección.
- **Siempre arranca en la tapa** al abrir/refrescar (ya no se usa #pN en la URL).

---

## ✅ Navegación tipo REVISTA (resuelto 05/12, falta OK de Santiago y publicar)
Lo que quería Santiago: *"que corra como una revista: ves la A2 abierta y agarrás la
página derecha y la corrés a la izquierda"*.
- Se ve siempre la **A2 entera abierta** (izq. = A3 izquierda, der. = A3 derecha, lomo al centro).
- La **hoja derecha se agarra y se dobla en 3D sobre el lomo** hacia la izquierda; su dorso
  es la A3 izquierda de la lámina siguiente, y debajo aparece la A3 derecha. Hacia atrás, igual al revés.
- La hoja sigue al dedo/mouse; al soltar termina la vuelta (o vuelve si no se pasó del ~35 %).
  Toque en los bordes, flechas, teclado, rueda: vuelta animada.
- Las imágenes siguen siendo la A2 entera: cada página muestra su mitad por CSS (no se parten archivos).
- **Pulido (05/12):** la hoja se arma con 24 franjas (14 en celu) que se curvan como papel
  (el borde lidera, el lomo acompaña), con luz continua según el ángulo y sombra proyectada
  que sigue al borde. El borde queda bajo el dedo; al soltar sigue con la inercia que traía.
  Botón/tecla: 1 s con aceleración y frenado suaves.
- **Descartado:** (1) partir en dos imágenes; (2) "cinta continua" que corre de A3 en A3 (probada y rechazada).

## Pendientes menores / ideas sueltas
- **Etiquetas sin tilde:** salen del nombre de archivo ("Fundacion", "Caratula").
  Se pueden corregir a mano o con una tabla de nombres lindos por lámina.
- **Aviso "girá el teléfono":** opcional, para ver las A2 apaisadas más grandes en el celu.
- **DPI final:** 200 dpi está bien (equilibrio peso/nitidez); 300 = más nítido pero ~el doble de peso.
- **Láminas enteras vs partidas:** definir qué va entero (caratula, axo) cuando se arme lo de A3.
- **Orden de disciplinas** para la carpeta completa.

## Actualización 06/12 (todo PUBLICADO; último commit "Programa: fuera la Sala de tableros")
**Inicio (`index.html`)**
- Fondo en grilla cuadrada muy suave (12 columnas del ancho de contenido; 4 en celu).
- **Encabezado** en un solo renglón: círculo **TFC azul con aura** · **tira LED** · botón CARPETA
  (sin los links Proyecto/Imágenes/Láminas/Programa: la página se recorre con scroll).
  Velo translúcido que se desvanece hacia abajo; sobre secciones oscuras se vuelve oscuro.
- **Tira LED** "CCP — 26 TFC" corriendo hacia la derecha: es UNA imagen repetida
  (`assets/led/ccp26-a.png` sobre foto/oscuro, `ccp26-b.png` sobre blanco), animada con
  `background-position`. Se regenera con `python tools/led_tile.py`.
  Historia: máscaras CSS (no salía en iPhone) → texto con puntos (Safari tardaba ~5 min) → imagen.
  **Falta confirmar que ya se ve en el iPhone de Santiago** (si no, pedir versión de iOS).
- Todo "CCP—26" lleva el superíndice **TFC** (`sup.tm`), como en el logo.
- Créditos: autores más grandes; asesores con "Arq. Alejandro Cristini" antes de "Ing. Santiago García".
- **Libro 3D chiquito flotante** arriba a la derecha (gira, se rota arrastrando, al tocarlo baja a #carpeta).
- Programa: se quitó "24 · Sala de tableros" del subsuelo.

**Carpeta (`carpeta.html`)**
- Se entra y se sale por un **libro 3D de tapa dura**: cerrado girando → "ENTRAR A LA CARPETA" lo abre
  y pasa al visor; en la contratapa, "CERRAR LA CARPETA" lo cierra. Con `?ir=N` se saltea el libro.
- Componente: `assets/libro.js` (`Libro3D(el, opts)`) + `assets/libro.css`.
  **Clases con prefijo `bk-`** (sin él, `.spine/.book` de styles.css aplanaban el 3D).

**Archivos sueltos (no se publican, ver `.vercelignore`)**
- `logo-led/`: PNG del logo CCP26 TFC neón (transparente y fondo negro, 4972 × 1792).
- `libro.html`: primera prueba del libro 3D (referencia).

**Descartado / decidido**
- Sistema LED grande ("mescolanza") → se volvió a la tira sutil.
- Flipbook externo (Issuu, Heyzine…) o efecto de hoja: evaluado 06/12, **se deja como está**.

## Qué NO hacer
- **No partir los PDF** en dos imágenes (rechazado).
- **No cambiar el slug/URL** `ccp26-tsur` → rompería el QR ya generado.
- No tocar contraseñas ni logins (los hace Santiago).
- Mantener la línea gráfica: minimalista, fondo tinta #1d1d1b, blanco de lámina, azul RGB de acento, Helvetica Neue.
