"""Browser smoke test. Requires Playwright for Python and Chrome."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parent
url = (root / "index.html").as_uri()
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 860})
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.set_default_timeout(8000)
    scrub = page.locator("#scrub")
    for suffix in ["", "?camera=1"]:
        page.goto(url + suffix)
        if suffix and not (root / "road.mp4").exists():
            page.locator("#error a").click()
            expect(scrub).to_have_value("182")
            continue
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
    assert not errors, errors
    browser.close()
