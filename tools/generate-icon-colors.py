#!/usr/bin/env python3
"""Genera las variantes de icono de la app por color.

Android no permite cambiar el icono del launcher en tiempo de ejecución:
cada color es un activity-alias con su propio icono pregenerado (ver
LauncherIcons.java y AndroidManifest.xml). Este script tiñe los recursos
originales (desplazando la tonalidad púrpura del logo al color destino y
conservando saturación, brillo y alpha):

  - drawable-nodpi/ic_walkman_fg.png        -> ic_walkman_fg_<color>.png (432px)
  - mipmap-<d>/ic_launcher.png              -> ic_launcher_<color>.png

El color "purple" es el original y no genera nada. Ejecutar tras cambiar la
paleta de LauncherIcons.java:

    python3 tools/generate-icon-colors.py
"""
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "app", "src", "main", "res")

# id -> tono objetivo en grados; None = desaturar (blanco).
# Debe mantenerse en sincronía con LauncherIcons.COLORS.
COLORS = [
    ("red", 0.0),
    ("orange", 30.0),
    ("yellow", 48.0),
    ("green", 130.0),
    ("cyan", 187.0),
    ("blue", 212.0),
    ("indigo", 245.0),
    ("pink", 335.0),
    ("white", None),
]

DENSITIES = ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]

FG_SIZE = 432          # lienzo del adaptive icon en xxxhdpi (108dp * 4)
SAT_MIN = 0.12         # por debajo se considera-neutro y no se tiñe
SAT_WHITE = 0.03       # por encima se desatura al generar "white"


def rgb_to_hsv(arr):
    """arr: float32 (N,3) en [0,1] -> h,s,v (N,) en [0,1]."""
    r, g, b = arr[:, 0], arr[:, 1], arr[:, 2]
    maxc = arr.max(axis=1)
    minc = arr.min(axis=1)
    d = maxc - minc
    safe = np.where(d > 1e-9, d, 1.0)
    hc = np.where(maxc == r, (g - b) / safe,
                  np.where(maxc == g, 2.0 + (b - r) / safe,
                           4.0 + (r - g) / safe))
    h = np.where(d > 1e-9, (hc / 6.0) % 1.0, 0.0)
    s = np.where(maxc > 1e-9, d / np.maximum(maxc, 1e-9), 0.0)
    return h, s, maxc


def hsv_to_rgb(h, s, v):
    """h,s,v: float32 (N,) en [0,1] -> uint8? no, float32 (N,3)."""
    i = np.floor(h * 6.0).astype(int) % 6
    f = h * 6.0 - np.floor(h * 6.0)
    p = v * (1.0 - s)
    q = v * (1.0 - s * f)
    t = v * (1.0 - s * (1.0 - f))
    out = np.empty((h.shape[0], 3), dtype=np.float32)
    for case, (rr, gg, bb) in enumerate([
            (v, t, p), (q, v, p), (p, v, t),
            (p, q, v), (t, p, v), (v, p, q)]):
        m = i == case
        out[m, 0] = rr[m]
        out[m, 1] = gg[m]
        out[m, 2] = bb[m]
    return out


def tint(rgb, target_hue):
    """Desplaza la tonalidad de píxeles RGB (float 0..1, Nx3) al color.

    Los píxeles casi neutros (s < SAT_MIN) no se tocan; si target_hue es
    None se desaturan (variante "blanco").
    """
    shape = rgb.shape
    flat = rgb.reshape(-1, 3)
    h, s, v = rgb_to_hsv(flat)
    colored = s >= SAT_MIN
    if target_hue is not None:
        h = np.where(colored, target_hue / 360.0, h)
    else:
        s = np.where(s > SAT_WHITE, 0.0, s)
    flat = hsv_to_rgb(h, s, v)
    return np.clip(flat * 255.0, 0, 255).astype(np.uint8).reshape(shape)


def tint_image(im, target_hue):
    """Devuelve una copia de `im` (RGBA) con la tonalidad desplazada."""
    rgba = np.array(im.convert("RGBA"), dtype=np.uint8)
    rgb = tint(rgba[:, :, :3].astype(np.float32) / 255.0, target_hue)
    rgba[:, :, :3] = rgb
    return Image.fromarray(rgba, "RGBA")


def main():
    fg_src = os.path.join(RES, "drawable-nodpi", "ic_walkman_fg.png")
    if not os.path.exists(fg_src):
        sys.exit("No existe %s" % fg_src)

    fg = Image.open(fg_src)
    # El fg original es 1000x1000; se reescala al lienzo del adaptive icon.
    fg_small = fg.resize((FG_SIZE, FG_SIZE), Image.LANCZOS)

    total = 0
    for color_id, hue in COLORS:
        # Foreground del adaptive icon.
        out = os.path.join(RES, "drawable-nodpi",
                           "ic_walkman_fg_%s.png" % color_id)
        tint_image(fg_small, hue).save(out, optimize=True)
        total += os.path.getsize(out)

        # Icono legacy por densidad.
        for d in DENSITIES:
            src = os.path.join(RES, "mipmap-" + d, "ic_launcher.png")
            dst = os.path.join(RES, "mipmap-" + d,
                               "ic_launcher_%s.png" % color_id)
            tint_image(Image.open(src), hue).save(dst, optimize=True)
            total += os.path.getsize(dst)
        print("ok %-7s hue=%s" % (color_id, hue if hue is not None else "white"))

    print("Generadas %d variantes en %d archivos (%.1f KB)" % (
        len(COLORS), len(COLORS) * (1 + len(DENSITIES)), total / 1024.0))


if __name__ == "__main__":
    main()
