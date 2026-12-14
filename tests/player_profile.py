"""Exercise the title and settings portraits with local, isolated city saves."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from time import time

from playwright.sync_api import sync_playwright
from mobile_safe_area import QuietHandler


def check_profile(page, base):
    page.set_default_timeout(12000)
    page.route("https://**/*", lambda route: route.abort())
    page.goto(base + "/?demo=full-city", wait_until="domcontentloaded")
    page.wait_for_selector("body.city-ready", state="attached")
    page.wait_for_function("() => localStorage.getItem('bit-burbs-full-test-city-v1')")
    page.evaluate("""() => {
      const city = JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1'));
      Object.assign(city, {firstRun:false, bagPopupPending:false, upgraded:false,
          resident:{base:1, skin:3, colour:14, hair:2}});
      const name='localmayor', slot='bit-burbs:roster2:'+name;
      localStorage.setItem('bit-burbs:roster2:last-username', name);
      localStorage.setItem(slot+':cloud-key','ab'.repeat(16));
      localStorage.setItem(slot+':email-session', Date.now()+86400000);
      localStorage.setItem(slot+':login-name', name);
      localStorage.setItem(slot, JSON.stringify(city));
    }""")

    def respond(route):
        headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type",
                   "Access-Control-Allow-Methods": "POST, OPTIONS"}
        if route.request.method == "OPTIONS":
            return route.fulfill(status=204, headers=headers)
        action = route.request.post_data_json["action"]
        data = {"name": "localmayor", "progress": "fixture", "revision": "1"}
        if action == "capabilities":
            data = {"signIn": True, "emailAccounts": True}
        elif action == "username":
            data.update(verified=True, emailLinked=True, expires=int(time()*1000)+86400000)
        route.fulfill(json=data, headers=headers)

    page.route("**/api/live-city", respond)
    page.route("**/api/player-account", respond)
    page.goto(base, wait_until="domcontentloaded")
    title = page.locator("#menuPortrait")
    profile = page.locator("[data-profile-portrait]")
    editor = page.locator(".my-place[open]")

    def pixels(button):
        return button.locator("canvas").evaluate("el => el.toDataURL()")

    title.wait_for()
    before = pixels(title)
    title.tap()
    editor.locator("footer [data-close]").tap()
    assert pixels(profile) == before
    assert page.locator("[data-profile-level]").inner_text() == page.locator("#lvlNum").inner_text()

    for trigger, action in ((page.locator("[data-resident]"), "close"), (profile, "save")):
        trigger.tap()
        editor.locator(".mp-row").first.tap()
        editor.locator(".mp-grid button").first.tap()
        editor.locator(f"footer [data-{action}]").tap()
        assert (pixels(profile) == before) == (action == "close")

    saved = pixels(profile)
    assert page.evaluate("JSON.parse(localStorage.getItem('bit-burbs:roster2:localmayor')).resident.base") == 0
    page.locator('#sheet [data-act="closeSheet"]').tap()
    assert pixels(title) == saved
    assert page.locator("#menuStatus").inner_text() == ""
    page.reload(wait_until="domcontentloaded")
    title.wait_for()
    assert pixels(title) == saved

    page.locator("#menuSettings").tap()
    page.locator("#menuCharacter").tap()
    editor.locator("footer [data-close]").tap()
    assert pixels(profile) == saved

    # Never use the previous account's resident when a new account has no city.
    page.evaluate("localStorage.setItem('bit-burbs:roster2:last-username','another-player')")
    page.reload(wait_until="domcontentloaded")
    assert title.is_hidden()


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    handler = partial(QuietHandler, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which("google-chrome") or which("chromium"))
        page = browser.new_page(is_mobile=True, has_touch=True, service_workers="block",
                                viewport={"width": 320, "height": 568})
        check_profile(page, f"http://127.0.0.1:{server.server_port}")
        browser.close()
    print("PASS: profile shortcuts, cancel, save, reload and separate accounts")
