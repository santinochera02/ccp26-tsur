# Centro Cultural Prado — Carpeta digital

Visor web de las láminas del TFC, pensado para abrirse con un **QR desde la entrega impresa**.
Mobile-first, con swipe, zoom (pinch / doble toque) y navegación por teclado. Sitio **estático**,
sin build ni dependencias: se despliega tal cual en Vercel, GitHub Pages o cualquier hosting.

Nochera · Pérez — Taller Sur FADU · 2026.

## Estructura

```
carpeta-digital/
├─ index.html            # cáscara del visor
├─ assets/
│  ├─ styles.css         # estilo (fondo tinta, azul RGB de acento)
│  └─ viewer.js          # motor: navegación, swipe, zoom, teclado
├─ pages/
│  ├─ pages.json         # ORDEN y nombres de las páginas  ← se edita acá
│  └─ *.svg / *.png      # una imagen por página (láminas)
├─ tools/
│  └─ make_qr.py         # genera el QR (SVG + PNG) a la URL final
├─ qr/                   # salida del QR
└─ vercel.json           # config de Vercel
```

## Cómo cargar las láminas reales

1. Exportá cada lámina como **PNG** (300 dpi) o **SVG** y copiala en `pages/`.
2. Editá `pages/pages.json` con el orden y las etiquetas. Ejemplo:

   ```json
   {
     "pages": [
       { "file": "01-tapa.png",        "label": "Tapa" },
       { "file": "estructuras-01.png", "label": "Estructuras · montaje" }
     ]
   }
   ```

3. Listo. El visor toma el orden del JSON.

> Tip: SVG se ve perfecto en cualquier zoom y pesa poco; PNG a 300 dpi anda muy bien para el celu.

## Probar en local

```bash
python -m http.server 5173
# abrir http://localhost:5173
```

## Deploy (Vercel)

```bash
npx vercel          # primera vez: login + crear proyecto
npx vercel --prod   # publicar
```

## Regenerar el QR

```bash
pip install "qrcode[pil]"
python tools/make_qr.py https://TU-URL.vercel.app
# -> qr/ccp-qr.svg  y  qr/ccp-qr.png
```

El QR usa corrección de errores **alta (H)**: imprime chico sin problema.
