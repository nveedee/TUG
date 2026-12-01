#!/usr/bin/env python3
"""
Generates all TUG assets procedurally (no third-party material):
  - assets/sounds/*.wav  short synthesized sound effects
  - assets/*.png         app icon, adaptive icon layers, splash icon, favicon

Requires: numpy, pillow  (pip install numpy pillow)
Run from the project root: python3 scripts/generate-assets.py
"""
import math
import os
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 44100

# ----------------------------------------------------------------- sounds


def env(n, attack=0.004, decay=8.0):
    t = np.arange(n) / SR
    a = np.clip(t / attack, 0, 1)
    return a * np.exp(-t * decay)


def tone(freq, dur, decay=8.0, attack=0.004, harmonics=((1, 1.0),), sweep=0.0):
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = freq * (1 + sweep * t / max(dur, 1e-6))
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = sum(amp * np.sin(phase * h) for h, amp in harmonics)
    return sig * env(n, attack, decay)


def place(total, part, start):
    s = int(start * SR)
    end = min(len(total), s + len(part))
    total[s:end] += part[: end - s]


def write(name, sig, gain=0.5):
    sig = sig / (np.max(np.abs(sig)) + 1e-9) * gain
    # tiny fade-out to avoid clicks
    fade = min(len(sig), int(0.004 * SR))
    sig[-fade:] *= np.linspace(1, 0, fade)
    data = (sig * 32767).astype(np.int16)
    path = os.path.join(ROOT, 'assets', 'sounds', name)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())
    print('wrote', path, f'{len(data) / SR:.2f}s')


def sounds():
    os.makedirs(os.path.join(ROOT, 'assets', 'sounds'), exist_ok=True)
    soft = ((1, 1.0), (2, 0.18), (3, 0.05))

    write('grab.wav', tone(740, 0.09, decay=38, harmonics=soft, sweep=0.08), 0.35)
    write('release.wav', tone(520, 0.11, decay=30, harmonics=soft, sweep=-0.12), 0.28)

    s = np.zeros(int(SR * 0.22))
    place(s, tone(587, 0.12, decay=30, harmonics=soft), 0.0)
    place(s, tone(880, 0.12, decay=30, harmonics=soft), 0.06)
    write('connect.wav', s, 0.28)

    # Match variants: the more nodes, the brighter / fuller the chord.
    # match (3) → a clean major triad; matchBig (4) → add a higher third;
    # matchGreat (5+) → a full, brighter arpeggio with a sparkle on top.
    s = np.zeros(int(SR * 0.5))
    for i, f in enumerate([1046.5, 1318.5, 1568.0]):
        place(s, tone(f, 0.32, decay=11, harmonics=soft), i * 0.045)
    write('match.wav', s, 0.42)

    s = np.zeros(int(SR * 0.55))
    for i, f in enumerate([1046.5, 1318.5, 1568.0, 2093.0]):
        place(s, tone(f, 0.34, decay=10, harmonics=soft), i * 0.045)
    write('match-big.wav', s, 0.45)

    s = np.zeros(int(SR * 0.6))
    for i, f in enumerate([1046.5, 1318.5, 1568.0, 2093.0, 2637.0]):
        place(s, tone(f, 0.36, decay=9, harmonics=soft), i * 0.04)
    place(s, tone(3136.0, 0.3, decay=8, harmonics=((1, 0.3),)), 0.2)
    write('match-great.wav', s, 0.48)

    # Preview "grow" tick: a short, soft, bright blip when the group grows.
    write('grow.wav', tone(1320, 0.05, decay=60, harmonics=((1, 1.0), (2, 0.25)), sweep=0.3), 0.22)

    s = np.zeros(int(SR * 0.7))
    for i, f in enumerate([1318.5, 1568.0, 1975.5, 2637.0]):
        place(s, tone(f, 0.4, decay=9, harmonics=soft), i * 0.05)
    place(s, tone(3951, 0.5, decay=7, harmonics=((1, 0.25),)), 0.2)
    write('combo.wav', s, 0.45)

    s = np.zeros(int(SR * 1.2))
    for i, f in enumerate([784.0, 622.3, 523.3, 392.0]):
        place(s, tone(f, 0.55, decay=4.5, attack=0.01, harmonics=soft), i * 0.16)
    write('gameover.wav', s, 0.45)

    write('click.wav', tone(1800, 0.035, decay=120, harmonics=((1, 1.0), (2, 0.2))), 0.22)


# ------------------------------------------------------------------ images

BG = (8, 10, 18, 255)
AQUA = (85, 230, 208)
VIOLET = (167, 123, 255)
PINK = (255, 112, 183)
YELLOW = (255, 212, 90)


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
    for (a, b) in [(0, 1), (1, 2), (0, 2)]:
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
    a = os.path.join(ROOT, 'assets')
    draw_mark(1024, BG, 1.0).save(os.path.join(a, 'icon.png'))
    draw_mark(1024, (0, 0, 0, 0), 0.62).save(os.path.join(a, 'android-icon-foreground.png'))
    Image.new('RGBA', (1024, 1024), BG).save(os.path.join(a, 'android-icon-background.png'))
    draw_mark(1024, (0, 0, 0, 0), 0.62, mono=(255, 255, 255)).save(os.path.join(a, 'android-icon-monochrome.png'))
    draw_mark(1024, (0, 0, 0, 0), 0.9).save(os.path.join(a, 'splash-icon.png'))
    draw_mark(256, BG, 1.0).resize((48, 48), Image.LANCZOS).save(os.path.join(a, 'favicon.png'))
    print('wrote icons')


if __name__ == '__main__':
    sounds()
    images()
