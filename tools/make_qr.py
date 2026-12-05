#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera el QR de la carpeta digital, en SVG (vectorial, ideal para imprimir)
y en PNG de alta resolución.

Uso:
    python tools/make_qr.py https://TU-URL.vercel.app
    python tools/make_qr.py https://TU-URL.vercel.app --out qr --name ccp-qr

Requiere:  pip install "qrcode[pil]"
Corrección de errores ALTA (H): el QR aguanta hasta un 30% de daño,
así que se puede imprimir chico o ponerle un logo encima.
"""
import sys
import argparse
from pathlib import Path

try:
    import qrcode
    import qrcode.image.svg
except ImportError:
    sys.exit('Falta la librería. Instalá:  pip install "qrcode[pil]"')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url", help="URL de producción que codifica el QR")
    ap.add_argument("--out", default="qr", help="carpeta de salida")
    ap.add_argument("--name", default="ccp-qr", help="nombre base de archivo")
    ap.add_argument("--fg", default="#1d1d1b", help="color del QR")
    ap.add_argument("--bg", default="#ffffff", help="color de fondo")
    ap.add_argument("--px", type=int, default=2400, help="lado del PNG en px")
    args = ap.parse_args()

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    # --- PNG alta resolución ---
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=10,
        border=4,
    )
    qr.add_data(args.url)
    qr.make(fit=True)
    img = qr.make_image(fill_color=args.fg, back_color=args.bg).convert("RGB")
    img = img.resize((args.px, args.px), resample=0)  # NEAREST: bordes nítidos
    png_path = out / f"{args.name}.png"
    img.save(png_path, dpi=(600, 600))

    # --- SVG vectorial ---
    factory = qrcode.image.svg.SvgPathImage
    qr2 = qrcode.QRCode(
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=10, border=4,
    )
    qr2.add_data(args.url)
    qr2.make(fit=True)
    svg = qr2.make_image(image_factory=factory)
    svg_path = out / f"{args.name}.svg"
    svg.save(str(svg_path))

    # recolorear el SVG (la lib lo deja en negro por defecto)
    txt = svg_path.read_text(encoding="utf-8")
    txt = txt.replace('fill:#000000', f'fill:{args.fg}').replace('#000000', args.fg)
    svg_path.write_text(txt, encoding="utf-8")

    print("QR generado para:", args.url)
    print(" -", png_path.resolve())
    print(" -", svg_path.resolve())


if __name__ == "__main__":
    main()
