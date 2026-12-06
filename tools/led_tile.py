#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera el módulo de la tira LED del encabezado ("CCP — 26 TFC" en puntos con brillo)
como imagen, para que se vea al instante en todos los navegadores (Safari tardaba
minutos en pintar la versión hecha con CSS).

Salida: assets/led/ccp26-a.png (azul con brillo, sobre foto / fondo oscuro)
        assets/led/ccp26-b.png (azul puro, brillo suave, sobre el encabezado blanco)
Medidas a 3x: alto 108 px (= 36 px en pantalla). El ancho es múltiplo del paso de puntos
para que los módulos encadenados mantengan la trama.

Uso: python tools/led_tile.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

S = 3                                   # escala (retina)
FS = 24 * S                             # cuerpo de letra (24 px en pantalla)
H = 36 * S                              # alto del módulo
P = 3 * S                               # paso de los puntos
R = 1.05 * S                            # radio del punto
BOLD = "C:/Windows/Fonts/HelveticaNeue-Bold.ttf"
MED = "C:/Windows/Fonts/HelveticaNeue-Medium.ttf"
OUT = Path(__file__).resolve().parent.parent / "assets" / "led"

VARIANTES = {
    "a": ((51, 71, 255), ((60, 80, 255), .90), ((40, 60, 255), .55)),
    "b": ((0, 0, 255), ((0, 0, 255), .50), ((0, 0, 255), .22)),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    fb, fm = ImageFont.truetype(BOLD, FS), ImageFont.truetype(MED, FS // 2)
    main_t, sup = "CCP — 26", "TFC"
    track = FS * .02
    left = int(FS * .3)
    wm = sum(fb.getlength(c) + track for c in main_t)
    ws = fm.getlength(sup)
    W = left + wm + FS * .08 + ws + FS * 1.6
    W = int(round(W / P) * P)
    # máscara de letras (línea de base centrada como en la tira)
    m = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(m)
    x, base = left, H / 2 + FS * .36
    for c in main_t:
        d.text((x, base), c, font=fb, fill=255, anchor="ls")
        x += fb.getlength(c) + track
    d.text((x + FS * .08, base - FS * .45), sup, font=fm, fill=255, anchor="ls")
    # trama de puntos (supermuestreo 4x para bordes suaves)
    k = 4
    dots = Image.new("L", (W * k, H * k), 0)
    dd = ImageDraw.Draw(dots)
    yy = P / 2
    while yy < H:
        xx = P / 2
        while xx < W:
            dd.ellipse([(xx - R) * k, (yy - R) * k, (xx + R) * k, (yy + R) * k], fill=255)
            xx += P
        yy += P
    dots = dots.resize((W, H), Image.LANCZOS)
    a = ImageChops.multiply(m, dots)

    def capa(alpha, col, f=1.0):
        return Image.merge("RGBA", (*[Image.new("L", (W, H), c) for c in col],
                                    alpha.point(lambda v: min(255, int(v * f)))))

    for nombre, (col, (c1, a1), (c2, a2)) in VARIANTES.items():
        img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        img = Image.alpha_composite(img, capa(a.filter(ImageFilter.GaussianBlur(9 * S / 2)), c2, a2 * 2.2))
        img = Image.alpha_composite(img, capa(a.filter(ImageFilter.GaussianBlur(3 * S / 2)), c1, a1 * 1.6))
        img = Image.alpha_composite(img, capa(a, col))
        img.save(OUT / f"ccp26-{nombre}.png", optimize=True)
    print(f"módulo {W // S} × {H // S} px (pantalla) · {W} × {H} px (imagen)")


if __name__ == "__main__":
    main()
