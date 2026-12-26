"""Render the animation at the top of the README.

    pip install -e ".[screenshots]" && playwright install chromium
    python scripts/demo/render.py

Opens scene.html in a headless browser, takes one screenshot per frame and
writes docs/assets/demo.webp. Texts, timing and cameras are in scene.js. The
page loads three.js from a CDN, so this needs a network connection. The texts
use Segoe UI and Consolas; render on Windows, or they look different.

model.json holds the printer, touchscreen, pad and holder as triangle meshes,
exported from the CAD model. To change a shape, export it again.
"""

from __future__ import annotations

import functools
import io
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

SCENE_DIR = Path(__file__).resolve().parent
OUT = SCENE_DIR.parents[1] / "docs" / "assets" / "demo.webp"
VIEWPORT = {"width": 760, "height": 456}
SCALE = 1.5
FPS = 15
QUALITY = 82


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass


def main() -> None:
    server = serve()
    try:
        frames = take_frames(f"http://127.0.0.1:{server.server_port}/scene.html")
    finally:
        server.shutdown()
    save(frames)
    print(f"{OUT}: {len(frames)} frames, {OUT.stat().st_size / 1e6:.1f} MB")


def serve() -> ThreadingHTTPServer:
    handler = functools.partial(QuietHandler, directory=str(SCENE_DIR))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def take_frames(url: str) -> list[Image.Image]:
    with sync_playwright() as p:
        # Software rendering gives the same picture on every graphics card.
        browser = p.chromium.launch(
            args=[
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
            ]
        )
        page = browser.new_page(viewport=VIEWPORT, device_scale_factor=SCALE)
        page.on("pageerror", lambda error: print(f"page error: {error}"))
        page.goto(url)
        page.wait_for_function("window.ready", timeout=30_000)
        frames = []
        for i in range(int(page.evaluate("DURATION") * FPS)):
            page.evaluate("seconds => drawFrame(seconds)", i / FPS)
            png = page.screenshot(omit_background=True)
            frames.append(Image.open(io.BytesIO(png)).convert("RGBA"))
        browser.close()
    return frames


def save(frames: list[Image.Image]) -> None:
    """Write the frames, with a run of equal ones as a single longer frame."""
    images: list[Image.Image] = []
    durations: list[int] = []
    for i, frame in enumerate(frames):
        duration = round((i + 1) * 1000 / FPS) - round(i * 1000 / FPS)
        if images and frame.tobytes() == images[-1].tobytes():
            durations[-1] += duration
        else:
            images.append(frame)
            durations.append(duration)
    images[0].save(
        OUT,
        save_all=True,
        append_images=images[1:],
        duration=durations,
        loop=0,
        quality=QUALITY,
        method=4,
        allow_mixed=True,
    )


if __name__ == "__main__":
    main()
