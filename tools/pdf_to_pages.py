#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Convierte las laminas (PDF vectoriales) a imagenes WEBP para el visor y
arma el pages.json. Renderiza la primera pagina de cada PDF.

Uso:
    python tools/pdf_to_pages.py --src "<carpeta con PDFs>" --dpi 200 --quality 90
    python tools/pdf_to_pages.py --src "...\\ESTRUCTURAS" --disc Estructuras

Requiere: PyMuPDF (pymupdf) y Pillow.
"""
import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

try:
    import pymupdf  # PyMuPDF >= 1.24
except ImportError:
    try:
        import fitz as pymupdf
    except ImportError:
        sys.exit("Falta PyMuPDF: pip install pymupdf")
from PIL import Image


def slugify(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return s or "lamina"


def nice_label(stem: str) -> str:
    # "CCP_ES 02_FUNDACION SUBSUELO" -> "02 · Fundación subsuelo"
    m = re.search(r"\b(\d{1,3})[_ ]+(.*)$", stem)
    if m:
        num, rest = m.group(1), m.group(2)
    else:
        num, rest = "", stem
    rest = rest.replace("_", " ").strip()
    rest = rest[:1].upper() + rest[1:].lower() if rest else rest
    return f"{num} · {rest}".strip(" ·")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="carpeta con los PDF")
    ap.add_argument("--out", default="pages", help="carpeta de salida (imagenes)")
    ap.add_argument("--manifest", default="pages/pages.json")
    ap.add_argument("--disc", default="", help="nombre de disciplina para el titulo")
    ap.add_argument("--dpi", type=int, default=200)
    ap.add_argument("--quality", type=int, default=90)
    ap.add_argument("--prefix", default="", help="prefijo de archivo, ej 'es-'")
    args = ap.parse_args()

    src = Path(args.src)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    pdfs = sorted(
        [p for p in src.glob("*.pdf")],
        key=lambda p: [int(t) if t.isdigit() else t.lower()
                       for t in re.split(r"(\d+)", p.stem)],
    )
    if not pdfs:
        sys.exit(f"No hay PDF en {src}")

    pages = []
    total_bytes = 0
    for i, pdf in enumerate(pdfs, 1):
        doc = pymupdf.open(pdf)
        page = doc[0]
        pix = page.get_pixmap(dpi=args.dpi, alpha=False)
        img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        name = f"{args.prefix}{i:02d}-{slugify(pdf.stem)}.webp"
        dest = out / name
        img.save(dest, "WEBP", quality=args.quality, method=6)
        doc.close()
        kb = dest.stat().st_size / 1024
        total_bytes += dest.stat().st_size
        pages.append({"file": name, "label": nice_label(pdf.stem)})
        print(f"  {i:02d}  {pix.width}x{pix.height}  {kb:6.0f} KB  {name}")

    manifest = {
        "title": (args.disc + " — Carpeta digital CCP").strip(" —"),
        "pages": pages,
    }
    Path(args.manifest).write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\n{len(pages)} laminas · {total_bytes/1048576:.1f} MB en total")
    print("manifiesto:", Path(args.manifest).resolve())


if __name__ == "__main__":
    main()
