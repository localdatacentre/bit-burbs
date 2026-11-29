"""Exercise frame settings on desktops and native-only touch devices."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from mobile_safe_area import QuietHandler


def main():
    root = Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(root))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{server.server_port}/?demo=full-city'
        browser = pw.chromium.launch(executable_path=which('google-chrome') or which('chromium'))
        for kind, width, height in [('pc', 1440, 900), ('pc', 900, 700),
                                    ('phone', 428, 926), ('phone', 393, 852),
                                    ('phone', 320, 568), ('tablet', 1024, 768)]:
            mobile = kind != 'pc'
            context = browser.new_context(viewport={'width': width, 'height': height},
                is_mobile=mobile, has_touch=mobile, service_workers='block',
                user_agent=('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'
                    if kind == 'phone' else 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)'
                    if kind == 'tablet' else 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'))
            if kind == 'tablet':
                context.add_init_script("Object.defineProperty(navigator, 'platform', {value:'MacIntel'}); Object.defineProperty(navigator, 'maxTouchPoints', {value:5});")
            context.add_init_script("if(localStorage.getItem('bit-burbs:desktop-fps-limit')===null)localStorage.setItem('bit-burbs:desktop-fps-limit','30');")
            page = context.new_page()
            page.set_default_timeout(15000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.route('https://**/*', lambda route: route.abort())
            page.add_locator_handler(page.locator('#modal.show #bagLater'), lambda button: button.click())
            page.add_locator_handler(page.locator('#modal.show #modalOk'), lambda button: button.click())
            page.goto(base, wait_until='domcontentloaded')
            page.get_by_role('button', name='Settings', exact=True).click()
            controls = page.locator('#sheetBody .frame-rate-control')
            assert controls.count() == 1
            if mobile:
                assert controls.get_by_text('Native phone refresh rate', exact=True).is_visible()
                assert controls.locator('select,option').count() == 0
                assert controls.get_by_text('Auto', exact=True).is_visible()
            else:
                select = controls.get_by_role('combobox', name='Frame rate limit', exact=True)
                assert select.locator('option').all_text_contents() == ['30 FPS','60 FPS','120 FPS','240 FPS','360 FPS','Unlimited']
                assert select.input_value() == '30'
                for limit in ['60','120','240','360','0','30']:
                    select.select_option(limit)
                    assert select.input_value() == limit
                    assert page.evaluate("localStorage.getItem('bit-burbs:desktop-fps-limit')") == limit
            toggle = page.get_by_role('button', name='FPS & Hz counter', exact=True)
            toggle.click()
            assert toggle.get_attribute('aria-pressed') == 'false'
            toggle.click()
            assert toggle.get_attribute('aria-pressed') == 'true'
            page.locator('#sheet [data-act="closeSheet"]').click()
            counter = page.locator('#fpsCounter')
            page.wait_for_function("/\\d+ FPS · ≈\\d+ Hz/.test(document.querySelector('#fpsCounter').textContent)")
            # Confirm the new counter and clock don't collide with the city title.
            a = page.locator('#hud .cname').bounding_box()
            b = page.locator('#hud .clock-stack').bounding_box()
            assert a['x'] + a['width'] <= b['x'] + 1, (kind, width, a, b)
            assert b['x'] + b['width'] <= width + 1
            # The lowest cap remains usable; FPS reflects canvas composites,
            # with raw refresh measured independently of the chosen cap.
            if not mobile:
                page.wait_for_timeout(2200)
                fps = int(counter.inner_text().split()[0])
                assert 0 < fps <= 31, counter.inner_text()
                page.get_by_role('button', name='Settings', exact=True).click()
                page.locator('#fpsLimit').select_option('240')
            page.reload(wait_until='domcontentloaded')
            page.get_by_role('button', name='Settings', exact=True).click()
            if mobile:
                assert page.locator('#fpsLimit').count() == 0
            else:
                assert page.locator('#fpsLimit').input_value() == '240'
            assert not errors, errors
            print(f'PASS: {kind} {width}×{height}, native settings, cap selection, counter layout and persistence', flush=True)
            context.close()
        browser.close()


if __name__ == '__main__':
    main()
