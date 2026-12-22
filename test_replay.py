"""Browser smoke test. Requires Playwright for Python and Chrome."""
from pathlib import Path
import sys
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parent
url = sys.argv[1] if len(sys.argv) > 1 else (root / "index.html").as_uri()
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 860})
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.set_default_timeout(20000)
    scrub = page.locator("#scrub")
    camera = page.locator("#camera")
    loading = page.locator("#loading")
    expect.set_options(timeout=15000)
    videos = []
    page.on("request", lambda req: videos.append(req.url) if req.url.endswith(".mp4") else None)
    for suffix in ["", "?camera=1"]:
        page.goto(url + suffix)
        expect(loading).to_be_hidden()
        expect(camera).to_have_attribute("aria-pressed", "true" if suffix else "false")
        if not suffix:
            assert not videos, "The animated road should load without downloading the video."
        expect(scrub).to_have_value("182")
        expect(scrub).to_have_attribute("aria-valuetext", "00:09 · frame 12664")
        assert page.locator('[data-mode="ribbon"]').get_attribute("aria-pressed") == "true"
        page.locator("#toggle").click()
        expect(scrub).not_to_have_value("182")
        page.locator("#toggle").click()
        page.locator('[data-start="780"]').click()
        expect(scrub).to_have_value("1000")
        assert page.locator("#mph").text_content() == "27"
        page.locator("#next").click()
        expect(scrub).to_have_value("1001")
        page.locator('[data-mode="dots"]').click()
        page.locator("#head").fill("5")
        assert page.locator("#miss").text_content() == "55 cm left"
        page.locator("#plane").fill("10")
        assert page.locator("#miss").text_content() == "10 cm left"
        bounds = page.locator("#road").bounding_box()
        patch = dict(x=bounds["x"] + 50, y=bounds["y"] + 110, width=100, height=100)
        before = page.screenshot(clip=patch)
        page.locator("#sunset" if suffix else "#camera").click()
        expect(loading).to_be_hidden()
        expect(camera).to_have_attribute("aria-pressed", "false" if suffix else "true")
        expect(scrub).to_have_value("1001")
        expect(page.locator("#miss")).to_have_text("10 cm left")
        expect(page.locator('[data-mode="dots"]')).to_have_attribute("aria-pressed", "true")
        assert page.screenshot(clip=patch) != before
        assert videos and page.locator("#error").is_hidden()
        page.locator('[data-mode="preview"]').click()
        page.locator("#reflect").click()
        assert page.locator("#sourceBadge").is_hidden()
        page.keyboard.press("m")
        assert page.locator("#sourceBadge").is_visible()
        page.locator("#scrub").fill("1199")
        expect(scrub).to_have_value("1199")
        page.locator("#next").click()
        assert page.locator("#scrub").input_value() == "1199"
        print("Replay controls and parallax passed", suffix or "animated")
    for width in [360, 390, 768, 1280]:
        page.set_viewport_size({"width":width, "height":800})
        views = page.locator(".views").bounding_box()
        badge = page.locator("#sourceBadge").bounding_box()
        assert views["x"] + views["width"] < badge["x"], width
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), width
    print("Road view controls fit at all four widths")
    assert not errors, errors
    browser.close()
