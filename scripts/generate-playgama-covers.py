"""Build the Playgama portrait cover (1080x1920) from the existing 800x1200 art.

The source portrait cover is scaled 1.35x (800x1200 -> 1080x1620) and the
remaining 300px are filled by smoothly extrapolating the top/bottom edge
gradients, so the original artwork stays undistorted and centered.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "covers" / "cover-portrait-800x1200.png"
DST = ROOT / "covers" / "cover-portrait-1080x1920.png"

OUT_W, OUT_H = 1080, 1920
SCALED_H = 1620
EXTRA = OUT_H - SCALED_H
TOP = EXTRA // 2  # 150px top, 150px bottom


from PIL import Image, ImageFilter


def edge_band(row: np.ndarray, rows: int, blur_radius: float = 3.0) -> np.ndarray:
    """Hold the outermost image row for `rows` extra pixels.

    A tiny horizontal blur removes per-pixel noise from the edge scanline so
    the repeated band stays perfectly smooth (no vertical streaks).
    """
    strip = Image.fromarray(np.repeat(row[None, :, :], 8, axis=0).astype(np.uint8), "RGB")
    strip = strip.filter(ImageFilter.GaussianBlur(radius=blur_radius))
    return np.asarray(strip)[4]


def main() -> None:
    src = Image.open(SRC).convert("RGB")
    assert src.size == (800, 1200), src.size
    scaled = src.resize((OUT_W, SCALED_H), Image.Resampling.LANCZOS)
    arr = np.asarray(scaled)
    bottom_rows = OUT_H - SCALED_H - TOP

    canvas = np.empty((OUT_H, OUT_W, 3), dtype=np.uint8)
    canvas[:TOP] = edge_band(arr[0], TOP)[None, :, :]
    canvas[TOP : TOP + SCALED_H] = arr
    canvas[TOP + SCALED_H :] = edge_band(arr[-1], bottom_rows)[None, :, :]

    out = Image.fromarray(canvas, "RGB")
    DST.parent.mkdir(parents=True, exist_ok=True)
    out.save(DST, "PNG", optimize=True)
    print(f"wrote {DST} {out.size} {DST.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
