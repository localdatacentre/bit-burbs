"""Check the paid home colour through Settings with two cities on one device."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from mobile_safe_area import QuietHandler


def check_purchase(page, base):
    first_slot = "bit-burbs-full-test-city-v1"
    second_slot = "bit-burbs-facility-road-review"
    settings = page.locator('#nav [data-open="settings"]')
    close = page.locator('#sheet [data-act="closeSheet"]')
    root = page.locator("html")

    def enter(demo):
        page.goto(f"{base}/?demo={demo}", wait_until="domcontentloaded")
        expect(settings).to_be_visible()
        later = page.locator("#modal.show #bagLater")
        if later.is_visible():
            later.tap()
        settings.tap()
        expect(paid).to_be_visible()

    def colour(mode):
        return page.locator(f'#sheet [data-act="homeTheme"][data-mode="{mode}"]')

    def balance(slot):
        return page.evaluate("key => JSON.parse(localStorage.getItem(key)).stars", slot)

    paid = colour("pink")
    # Start with the game's own save, then fund that fixture before the next load.
    enter("full-city")
    page.goto(base + "/updates.json")
    page.evaluate("""key => {
        const city = JSON.parse(localStorage.getItem(key));
        city.stars = 750;
        localStorage.setItem(key, JSON.stringify(city));
    }""", first_slot)
    enter("full-city")
    for mode in ("navy", "bright", "blue"):
        colour(mode).tap()
        expect(root).to_have_attribute("data-home-theme", mode)
        assert balance(first_slot) == 750

    expect(paid).to_contain_text("500")
    paid.tap()
    expect(root).to_have_attribute("data-home-theme", "blue")
    assert balance(first_slot) == 750

    # Leaving Settings cancels the first tap. Reopening starts a fresh purchase.
    close.tap()
    settings.tap()
    paid.tap()
    expect(root).to_have_attribute("data-home-theme", "blue")
    assert balance(first_slot) == 750
    paid.tap()
    expect(root).to_have_attribute("data-home-theme", "pink")
    assert balance(first_slot) == 250
    expect(page.locator("#stars")).to_have_text("250")

    # Restoring the buyer's save keeps the entitlement. Reselecting is free.
    enter("full-city")
    expect(root).to_have_attribute("data-home-theme", "pink")
    colour("navy").tap()
    paid.tap()
    expect(root).to_have_attribute("data-home-theme", "pink")
    assert balance(first_slot) == 250

    # Both cities share device preferences. Only the original city paid.
    enter("facility-roads")
    expect(root).not_to_have_attribute("data-home-theme", "pink")
    expect(paid).to_contain_text("500")
    second_balance = balance(second_slot)
    assert second_balance < 500
    paid.tap()
    paid.tap()
    expect(root).not_to_have_attribute("data-home-theme", "pink")
    assert balance(second_slot) == second_balance
    assert balance(first_slot) == 250


def main():
    root = Path(__file__).resolve().parents[1]
    handler = partial(QuietHandler, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which("google-chrome") or which("chromium"))
        with browser.new_context(is_mobile=True, has_touch=True, viewport={"width": 390, "height": 844},
                                 service_workers="block") as context:
            context.route("https://**/*", lambda route: route.abort())
            check_purchase(context.new_page(), f"http://127.0.0.1:{server.server_port}")
        browser.close()
        server.shutdown()
    print("Passed home colour selection, purchase confirmation, price and per-city ownership")


if __name__ == "__main__":
    main()
