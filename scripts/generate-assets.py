#!/usr/bin/env python3
"""Generates only the TUG icon assets.

Sound effects are supplied as original WAV files in assets/AUDIO. This script
does not synthesize or modify sound effects.

Requires: pillow (pip install pillow)
"""
import os

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

BG = (8, 10, 18, 255)
AQUA = (85, 230, 208)
VIOLET = (167, 123, 255)
PINK = (255, 112, 183)


def draw_mark(size, bg, scale=1.0, mono=None):
    """Three linked nodes – the TUG mark."""
    img = Image.new('RGBA', (size, size), bg)
    s = size * scale
    cx, cy = size / 2, size / 2
    pts = [
        (cx - 0.24 * s, cy + 0.14 * s, AQUA),
        (cx + 0.02 * s, cy - 0.22 * s, VIOLET),
        (cx + 0.25 * s, cy + 0.16 * s, PINK),
    ]
    r = 0.105 * s

    lines = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lines)
    lw = max(2, int(0.018 * s))
    line_col = (245, 246, 250, 110) if mono is None else mono + (255,)
    for a, b in [(0, 1), (1, 2), (0, 2)]:
        ld.line([pts[a][:2], pts[b][:2]], fill=line_col, width=lw)
    img = Image.alpha_composite(img, lines)

    if mono is None:
        glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        for x, y, c in pts:
            gd.ellipse([x - r * 1.9, y - r * 1.9, x + r * 1.9, y + r * 1.9], fill=c + (70,))
        glow = glow.filter(ImageFilter.GaussianBlur(radius=r * 0.9))
        img = Image.alpha_composite(img, glow)

    nodes = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    nd = ImageDraw.Draw(nodes)
    for x, y, c in pts:
        if mono is not None:
            nd.ellipse([x - r, y - r, x + r, y + r], fill=mono + (255,))
            continue
        steps = 24
        for i in range(steps):
            k = i / (steps - 1)
            rr = r * (1 - 0.55 * k)
            ox = -0.28 * r * k
            oy = -0.32 * r * k
            col = tuple(int(c[j] + (255 - c[j]) * 0.55 * k ** 1.6) for j in range(3))
            nd.ellipse([x + ox - rr, y + oy - rr, x + ox + rr, y + oy + rr], fill=col + (255,))
    img = Image.alpha_composite(img, nodes)
    return img


def images():
    assets = os.path.join(ROOT, 'assets')
    draw_mark(1024, BG, 1.0).save(os.path.join(assets, 'icon.png'))
    draw_mark(1024, (0, 0, 0, 0), 0.62).save(os.path.join(assets, 'android-icon-foreground.png'))
    Image.new('RGBA', (1024, 1024), BG).save(os.path.join(assets, 'android-icon-background.png'))
    draw_mark(1024, (0, 0, 0, 0), 0.62, mono=(255, 255, 255)).save(os.path.join(assets, 'android-icon-monochrome.png'))
    draw_mark(1024, (0, 0, 0, 0), 0.9).save(os.path.join(assets, 'splash-icon.png'))
    draw_mark(256, BG, 1.0).resize((48, 48), Image.LANCZOS).save(os.path.join(assets, 'favicon.png'))
    print('wrote icons')


if __name__ == '__main__':
    images()
