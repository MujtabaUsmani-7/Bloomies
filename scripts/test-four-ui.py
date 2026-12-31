"""Reach the automatic challenge through real merges in temporary Chrome profiles."""
import math
import re
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / "dist-itch"
out = Path("../beyond-proof")
out.mkdir(exist_ok=True)


class Host(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def log_message(self, *args):
        pass


def check(browser, w, h):
    touch = w < 1000
    p = browser.new_page(viewport=dict(width=w, height=h), has_touch=touch, is_mobile=touch,
                         reduced_motion="reduce" if w == 320 else "no-preference")
    p.set_default_timeout(9000)
    errors, loaded = [], []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("request", lambda r: loaded.append(r.url))
    # Force Bramble first in a private copy. The production pacing and
    # mixed rotations are covered separately by test-interludes.py.
    def handle(r):
        if not r.request.url.startswith(url):
            return r.abort()
        if '/App-' in r.request.url and r.request.url.endswith('.js'):
            response = r.fetch()
            js = response.text()
            assert '[32,45,49,53]' in js
            js = js.replace('[32,45,49,53]', '[5,45,49,53]')
            js, edits = re.subn(r'this[.]random=\w+,this[.]shuffle[(][)]', 'this.random=()=>.3,this.shuffle()', js)
            assert edits == 1
            return r.fulfill(response=response, body=js)
        r.continue_()
    p.route("**/*", handle)
    p.goto(url)

    def shot(key):
        p.screenshot(path=out / f"four{w}{key}.png")

    def click(loc):
        loc.tap() if touch else loc.click()

    def score():
        return p.locator(".play-hud-score").inner_text()

    def bees():
        return p.evaluate("JSON.parse(localStorage.bloomies_garden_progress_v1).powerUps.bee")

    def merges():
        return p.evaluate("JSON.parse(localStorage.bloomies_garden_progress_v1).totalMerges")

    dlg = p.locator(".bf-game")
    switch = p.locator(".play-actionbar button").nth(2)
    chase = p.locator(".root-chase")
    canvas = p.locator(".playfield-frame canvas[aria-label]").first

    def drop(i):
        box = canvas.bounding_box()
        # Sweep across the middle so a single stack cannot overflow early.
        x = box["x"] + box["width"] * (.5 + math.sin(i*.8)*.249 + math.cos(i*1.46)*.086)
        y = box["y"] + box["height"] * .55
        if touch:
            p.touchscreen.tap(x, y)
        else:
            p.mouse.click(x, y)
        p.wait_for_timeout(655)

    def reach_match(classic, n):
        base = merges()
        for i in range(24):
            if dlg.count(): break
            assert not chase.count()
            drop(i)
        dlg.wait_for()
        if not n and w != 320:
            shot('glass')
            p.wait_for_selector('.crossing[data-reveal]')
            p.wait_for_timeout(172)
            shot('spill')
        p.wait_for_selector('.bf-game[data-ready=true]')
        print(w, "Classic" if classic else "Daily", "automatic at", merges()-base, "merges")

    try:
        start_classic = w in (1280, 320)
        name = "Play Classic" if start_classic else "Daily Garden"
        click(p.get_by_role("button", name=re.compile(name)).filter(visible=True).first)
        before = bees()
        shot("board")
        assert not p.get_by_role("button", name=re.compile("Connect Four")).count()
        assert p.locator(".play-hud").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        for n, expected in enumerate(["flower", "bramble", "flower"]):
            if n == 1:
                click(switch)
            elif n == 2:
                click(p.get_by_role("button", name="New Garden", exact=True))
            reach_match(start_classic if n == 0 else not start_classic, n)
            old_score = score()
            old_merges = merges()
            assert int(old_score.replace(",", "")) > 0
            assert not p.locator(".beyond").count()
            assert not any(re.search(r"/world-[^/]+[.]js", r) for r in loaded)
            assert dlg.evaluate("e=>e.scrollWidth<=e.clientWidth && e.scrollHeight<=e.clientHeight")
            if n:
                assert "collected" in p.locator(".bf-message").inner_text()
            # Remove only the tie-break randomness during the match. This
            # replays the same pair of traps for different input methods.
            p.evaluate("window.normalRandom=Math.random; Math.random=()=>.5")
            sequence = [3, 3, 2, 4, 5] if expected == "flower" else [0] * 5
            for j, col in enumerate(sequence):
                p.wait_for_selector(".bf-game[data-ready=true]")
                if j == 4 and n == 0:
                    shot("match")
                if touch:
                    click(p.locator(".bf-col").nth(col))
                else:
                    p.keyboard.press(str(col + 1))
                if j == 0:
                    # No second play while Bramble is thinking.
                    p.keyboard.press("6")
                    assert p.locator('.bf-cell[data-side="flower"]').count() == 1

            p.wait_for_selector(".bf-game[data-outcome]")
            result = dlg.get_attribute("data-outcome")
            p.evaluate("Math.random=window.normalRandom")
            print(w, n, result, p.locator(".bf-message").inner_text().replace("\n", " "))
            assert expected == result
            assert p.locator(".bf-cell[data-win=true]").count() == 4
            assert ("+1 Bee saved" in p.locator(".bf-message").inner_text()) == (n == 0)
            if n < 2:
                shot(result)
            # Score and merge count must stay frozen until the match ends.
            assert score() == old_score and merges() == old_merges
            dlg.wait_for(state="detached")
            p.wait_for_timeout(100)
            if merges() == old_merges:
                assert score() == old_score
            else:
                assert merges() > old_merges and int(score().replace(",", "")) > int(old_score.replace(",", ""))
            assert bees() == before + 1
            if n == 0:
                shot("return")
            p.wait_for_timeout(800)
            assert not dlg.count(), "same pot triggered a second match"
            if n == 1:
                # Both parked pots already played. Resuming either should
                # restore the merge board without a second challenge.
                for _ in range(2):
                    click(switch)
                    p.wait_for_timeout(1000)
                    assert not dlg.count()
            if w not in (1280, 390):
                break
        drop(1)
        assert not dlg.count()
        assert p.locator(".play-hud").is_visible()
        p.reload()
        p.locator(".wild-feature").wait_for()
        assert bees() == before + 1
        assert not errors, errors
        print("PASS", w, "2D pot, match, auto-return, same score",old_score,"saved Bee", bees())
    except Exception:
        shot("err")
        print("errors", errors)
        raise
    finally:
        p.close()


with ThreadingHTTPServer(("127.0.0.1", 0), Host) as server, sync_playwright() as pw:
    url = "http://127.0.0.1:%s/" % server.server_port
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    for width, height in [(390, 844), (1280, 780), (320, 568), (844, 390)]:
        if len(sys.argv) == 1 or str(width) in sys.argv:
            check(browser, width, height)
    browser.close()
    server.shutdown()
