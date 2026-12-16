#!/usr/bin/env python3
"""Generate Mask's PNG icons without any third-party imaging library."""

import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "icons")
SIZES = (16, 32, 48, 96, 128)
SUPERSAMPLE = 4


def clamp(value, low=0.0, high=1.0):
    return max(low, min(high, value))


def mix(a, b, t):
    t = clamp(t)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def ellipse(x, y, cx, cy, rx, ry):
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0


def inside_rounded_square(x, y, radius=0.22):
    qx = abs(x - 0.5) - (0.5 - radius)
    qy = abs(y - 0.5) - (0.5 - radius)
    outside = math.hypot(max(qx, 0.0), max(qy, 0.0))
    inside = min(max(qx, qy), 0.0)
    return (outside + inside - radius) <= 0.0


def in_mask(x, y):
    left = ellipse(x, y, 0.34, 0.53, 0.245, 0.215)
    right = ellipse(x, y, 0.66, 0.53, 0.245, 0.215)
    bridge = ellipse(x, y, 0.50, 0.51, 0.170, 0.115)
    return left or right or bridge


def in_eye(x, y):
    left = ellipse(x, y, 0.365, 0.52, 0.115, 0.075)
    right = ellipse(x, y, 0.635, 0.52, 0.115, 0.075)
    return left or right


def background(x, y):
    base = mix((30, 27, 75), (91, 33, 182), clamp(y))
    glow = max(0.0, 1.0 - math.hypot(x - 0.5, y - 0.42) / 0.58)
    return mix(base, (167, 139, 250), 0.28 * glow * glow)


def sample(x, y):
    if not inside_rounded_square(x, y):
        return (0.0, 0.0, 0.0, 0.0)

    bg = background(x, y)
    if in_eye(x, y):
        return (bg[0], bg[1], bg[2], 1.0)

    if in_mask(x, y):
        shade = clamp((y - 0.30) / 0.45)
        cream = mix((255, 246, 225), (232, 212, 168), shade)
        return (cream[0], cream[1], cream[2], 1.0)

    return (bg[0], bg[1], bg[2], 1.0)


def render(size):
    big = size * SUPERSAMPLE
    rows = []
    inv = 1.0 / (SUPERSAMPLE * SUPERSAMPLE)

    for py in range(size):
        row = []
        for px in range(size):
            r_acc = g_acc = b_acc = a_acc = 0.0
            for sy in range(SUPERSAMPLE):
                y = (py * SUPERSAMPLE + sy + 0.5) / big
                for sx in range(SUPERSAMPLE):
                    x = (px * SUPERSAMPLE + sx + 0.5) / big
                    r, g, b, a = sample(x, y)
                    r_acc += r * a
                    g_acc += g * a
                    b_acc += b * a
                    a_acc += a
            if a_acc <= 0.0:
                row.append((0, 0, 0, 0))
            else:
                row.append((
                    int(round(r_acc / a_acc)),
                    int(round(g_acc / a_acc)),
                    int(round(b_acc / a_acc)),
                    int(round(a_acc * inv * 255.0))
                ))
        rows.append(row)
    return rows


def write_png(path, width, height, rows):
    raw = bytearray()
    for row in rows:
        raw.append(0)
        for r, g, b, a in row:
            raw.extend((r, g, b, a))

    def chunk(tag, data):
        return (
            struct.pack(">I", len(data)) + tag + data +
            struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as handle:
        handle.write(png)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for size in SIZES:
        rows = render(size)
        path = os.path.join(OUT_DIR, f"mask-{size}.png")
        write_png(path, size, size, rows)
        print(f"wrote {path}")


if __name__ == "__main__":
    main()
