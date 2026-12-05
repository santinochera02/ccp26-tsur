#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Convierte un PDF multipágina de la entrega (una A2 por página) en imágenes
para el visor revista, en dos niveles:
  pages/lo/NNN.webp  liviana (para pasar las hojas)
  pages/hi/NNN.webp  nítida  (se carga con la página quieta y para el zoom)
y arma pages/pages.json. Las páginas A3 sueltas (tapa / contratapa) se marcan
como "single": la tapa va a la derecha, la contratapa a la izquierda.

Uso:
    python tools/book_to_pages.py --pdf "<ENTREGA.pdf>" --dpi 180 --quality 82

Requiere: PyMuPDF y Pillow.
"""
import argparse
import json
import re
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import pymupdf
from PIL import Image

LO_WIDTH = 1800      # ancho de la A2 liviana (px)


def label_for(n, total, text):
    if n == 1:
        return "Tapa"
    if n == total:
        return "Contratapa"
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    disc, folios = "", []
    for k, l in enumerate(lines[:12]):
        if l.startswith("CCP - 26") and not disc and k + 1 < len(lines):
            disc = lines[k + 1]
        if re.fullmatch(r"\.\d{1,3}", l) and l not in folios:
            folios.append(l)
    disc = disc[:1].upper() + disc[1:].lower() if disc else ""
    disc = TILDES.get(disc, disc)
    if "INDICE" in text.upper().replace("Í", "I")[:400] or re.search(r"01 - APROXIMACIONES", text):
        return "Índice"
    fol = "–".join(folios[:2])
    return " · ".join([x for x in (disc, fol) if x]) or ""


TILDES = {"Electrica": "Eléctrica", "Luminico": "Lumínico", "Termico": "Térmico",
          "Construccion": "Construcción"}


def render(job):
    pdf, n, dpi, q, out = job
    doc = pymupdf.open(pdf)
    page = doc[n - 1]
    pix = page.get_pixmap(dpi=dpi, alpha=False)
    img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    name = f"{n:03d}.webp"
    img.save(Path(out) / "hi" / name, "WEBP", quality=q, method=6)
    single = page.rect.width < page.rect.height
    lw = LO_WIDTH // 2 if single else LO_WIDTH
    lo = img.resize((lw, round(img.height * lw / img.width)), Image.LANCZOS)
    lo.save(Path(out) / "lo" / name, "WEBP", quality=80, method=6)
    text = page.get_text()
    doc.close()
    return n, name, single, text


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", required=True)
    ap.add_argument("--out", default="pages")
    ap.add_argument("--dpi", type=int, default=180)
    ap.add_argument("--quality", type=int, default=82)
    ap.add_argument("--title", default="Entrega final — Carpeta digital CCP")
    ap.add_argument("--workers", type=int, default=6)
    args = ap.parse_args()

    out = Path(args.out)
    for tier in ("hi", "lo"):
        d = out / tier
        if d.exists():
            shutil.rmtree(d)
        d.mkdir(parents=True)

    total = pymupdf.open(args.pdf).page_count
    jobs = [(args.pdf, n, args.dpi, args.quality, str(out)) for n in range(1, total + 1)]
    results = {}
    with ProcessPoolExecutor(args.workers) as ex:
        for n, name, single, text in ex.map(render, jobs):
            results[n] = (name, single, text)
            print(f"  {n:03d}/{total}", flush=True)

    pages = []
    for n in range(1, total + 1):
        name, single, text = results[n]
        lab = label_for(n, total, text)
        if not lab or lab.lower().startswith("santiago"):
            # sin encabezado: hereda la sección vecina (presentación al principio)
            prev = pages[-1]["label"].split(" · ")[0] if pages else ""
            lab = "Presentación" if prev in ("Tapa", "Presentación", "") else prev
        e = {"file": name, "label": lab}
        if single:
            e["single"] = "r" if n == 1 else "l"
        pages.append(e)

    (out / "pages.json").write_text(
        json.dumps({"title": args.title, "tiers": True, "pages": pages}, ensure_ascii=False, indent=1),
        encoding="utf-8")
    size = lambda t: sum(f.stat().st_size for f in (out / t).glob("*.webp")) / 1048576
    print(f"\n{total} páginas · hi {size('hi'):.1f} MB · lo {size('lo'):.1f} MB")


if __name__ == "__main__":
    main()
