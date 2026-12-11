"""Check live game menus with simulated mobile cutouts and device time zones."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from itertools import combinations
from math import isqrt
from pathlib import Path
import re
from time import time
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from mobile_placement import check_placement


MOBILE_VIEWPORTS = (
    (428, 926, 47, 0, 34), (393, 852, 59, 0, 34),
    (852, 393, 0, 59, 21), (390, 844, 0, 0, 0), (320, 568, 20, 0, 0),
)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_home_menu(page, visible):
    dock = page.locator("#nav")
    assert dock.locator("> button[data-open]:visible").count() == (7 if visible else 0)
    assert dock.get_by_role("button").count() == (7 if visible else 0)
    if visible:
        surface = dock.evaluate("""nav => {
            const normalise = document.createElement('canvas').getContext('2d');
            return [getComputedStyle(nav).backgroundColor,
                    getComputedStyle(document.documentElement).backgroundColor,
                    getComputedStyle(document.body).backgroundColor,
                    document.querySelector('meta[name="theme-color"]').content].map(colour => {
                if (!CSS.supports('color', colour)) return null;
                normalise.fillStyle = colour;
                return normalise.fillStyle;
            });
        }""")
        assert None not in surface and len(set(surface)) == 1, surface
        accents = {
            'build': 'rgb(88, 173, 232)', 'tasks': 'rgb(95, 217, 204)',
            'crates': 'rgb(143, 156, 230)', 'wheel': 'rgb(242, 139, 214)',
            'bag': 'rgb(233, 191, 112)', 'market': 'rgb(136, 203, 162)',
            'settings': 'rgb(170, 184, 201)',
        }
        paint = dock.locator("> button[data-open]").evaluate_all("""buttons => buttons.map(button => {
            const base = getComputedStyle(button), face = getComputedStyle(button, '::after');
            const bounds = button.getBoundingClientRect();
            return {route: button.dataset.open, x: bounds.x, y: bounds.y, colour: face.backgroundColor, shadow: face.boxShadow,
                rounded: parseFloat(face.borderRadius) > 0 || face.clipPath.startsWith('polygon('),
                background: base.backgroundColor, image: base.backgroundImage, clip: base.clipPath};
        })""")
        assert [tile['route'] for tile in sorted(paint, key=lambda tile: tile['x'])] == list(accents), paint
        assert len({tile['y'] for tile in paint}) == 1, paint
        assert dock.get_by_role('button', name='Settings', exact=True).count() == 1
        for tile in paint:
            assert tile['colour'] == 'rgb(24, 58, 97)', tile
            assert f"{accents[tile['route']]} 0px -2px 0px 0px inset" in tile['shadow'], tile
            # The paint layer supplies the rounded corners; the button underneath stays clear.
            assert tile['rounded'] and tile['background'] == 'rgba(0, 0, 0, 0)', tile
            assert tile['image'] == 'none' and tile['clip'] in ('none', 'inset(0px)'), tile
        advisor = page.locator('#advisor')
        assert advisor.evaluate("el => getComputedStyle(el).backgroundColor") == 'rgba(0, 0, 0, 0)'
        for layer in ('::before', '::after'):
            assert advisor.evaluate("(el, layer) => getComputedStyle(el, layer).display", layer) == 'none'
        for button in dock.locator("> button[data-open]").all():
            # Notification acknowledgement may hide the dot on the next frame.
            # Read visibility, style and bounds together rather than across frames.
            badge = button.evaluate("""button => {
                const dot=button.querySelector('.dot');
                if(!dot||!dot.getClientRects().length)return null;
                return {text:dot.innerText,color:getComputedStyle(dot).backgroundColor,
                  radius:getComputedStyle(dot).borderRadius,
                  frame:button.getBoundingClientRect().toJSON(),mark:dot.getBoundingClientRect().toJSON()};
            }""")
            if badge:
                assert badge["text"] == ""
                assert badge["color"] == "rgb(255, 211, 107)"
                assert badge["radius"] == "50%"
                frame, mark = badge["frame"], badge["mark"]
                assert frame["x"] <= mark["x"] and frame["y"] <= mark["y"]
                assert mark["x"] + mark["width"] <= frame["x"] + frame["width"]
                assert mark["y"] + mark["height"] <= frame["y"] + frame["height"]


def check_shop_offers(room):
    cards = room.locator(".shop-menu .shop-offer")
    cards.first.wait_for()
    content_width = room.locator("#screen").evaluate("""el => {
        const style = getComputedStyle(el);
        return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    }""")
    assert cards.count() == 4
    expected_width = (content_width - 10) / 2
    boxes = []
    for card in cards.all():
        box = card.bounding_box()
        boxes.append(box)
        bottom = box["y"] + box["height"]
        assert abs(box["width"] - expected_width) <= 1, (box, expected_width)
        assert 184 <= box["height"] <= 219, box
        button = card.locator("[data-offer]").bounding_box()
        assert button["height"] >= 44 and button["y"] + button["height"] <= bottom + 1, button
        for reward in card.locator(".offer-rewards li").all():
            item = reward.bounding_box()
            assert item["y"] >= box["y"] and item["y"] + item["height"] <= button["y"] + 1, item
            assert reward.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")

    for left, right in [boxes[:2], boxes[2:]]:
        assert abs(left["y"] - right["y"]) <= 1
        assert left["x"] + left["width"] < right["x"]
    assert boxes[2]["y"] >= boxes[0]["y"] + boxes[0]["height"]


def check_layout(page, base, viewport, insets):
    width, height = viewport
    top, side, bottom = insets

    def check(selector, check_bottom=False):
        element = page.locator(selector).first
        element.wait_for(state="visible")
        rect = element.bounding_box()
        assert rect["y"] >= (0 if selector in ("#sheet", ".exchange", "#mgPanel") else top) - 0.5, (selector, rect, insets)
        assert rect["x"] >= (0 if selector in ("#sheet", ".exchange", "#mgPanel") else side) - 0.5, (selector, rect, insets)
        assert rect["x"] + rect["width"] <= width - (0 if selector in ("#sheet", ".exchange", "#mgPanel") else side) + 0.5, (selector, rect, insets)
        if check_bottom:
            assert rect["y"] + rect["height"] <= height - bottom + 0.5, (selector, rect, insets)

        return rect

    def header_controls(*selectors):
        boxes = [check(selector, True) for selector in selectors]
        for a, b in combinations(boxes, 2):
            overlap_x = min(a["x"] + a["width"], b["x"] + b["width"]) - max(a["x"], b["x"])
            overlap_y = min(a["y"] + a["height"], b["y"] + b["height"]) - max(a["y"], b["y"])
            assert min(overlap_x, overlap_y) <= 1, (selectors, a, b)

    def background(selector):
        return page.locator(selector).evaluate("(el) => getComputedStyle(el).backgroundColor")

    def check_pinned(scroller, *selectors):
        def y(selector):
            return page.locator(selector).evaluate("(el) => el.getBoundingClientRect().y")

        positions = [y(selector) for selector in selectors]
        page.locator(scroller).evaluate("(el) => { el.scrollTop = el.scrollHeight }")
        for selector, before in zip(selectors, positions):
            after = y(selector)
            assert abs(before - after) <= 1, (selector, before, after)

    def check_toast(header, selector="#toast"):
        toast = page.locator(selector)
        page.wait_for_function("""selector => {
            const el = document.querySelector(selector);
            return el.textContent.trim() && el.getClientRects().length && getComputedStyle(el).opacity >= 0.95;
        }""", arg=selector)
        rect = check(selector, True)
        assert rect["width"] > 0 and rect["height"] > 0
        header_rect = page.locator(header).bounding_box()
        assert rect["y"] >= header_rect["y"] + header_rect["height"] - 1, (header, rect, header_rect)
        assert toast.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
        assert toast.evaluate("(el) => getComputedStyle(el).pointerEvents") == "none"
        # Temporarily include the toast in hit testing to detect an opaque sheet
        # or minigame painted over it, even if the CSS box is marked visible.
        assert toast.evaluate("""el => {
            const rect = el.getBoundingClientRect();
            const oldStyle = el.style.pointerEvents;
            el.style.setProperty('pointer-events', 'auto', 'important');
            const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            el.style.pointerEvents = oldStyle;
            return el.contains(hit);
        }""")
        return rect

    page.goto(base + "/", wait_until="domcontentloaded")
    page.locator("#launchCity").click()
    check("dialog[open] h1", True)
    check_home_menu(page, False)
    assert not page.locator("body.city-ready").count()

    for room in ["shop", "vault", "storage", "opening"]:
        page.goto(f"{base}/banksia-exchange.html?page={room}", wait_until="domcontentloaded")
        page.locator(f'body[data-screen="{room}"]').wait_for(state="attached")
        header_controls(".exchange header h1", "#wallet", ".exchange .city-close")
        expected_icon, expected_balance = (
            ("dosh", "12,345,678 Dosh") if room == "shop" else ("crateVoucher", "10 crate vouchers")
        )
        chip = page.locator("#wallet .currency")
        chip.locator(f'[data-icon="{expected_icon}"]').wait_for(state="visible")
        assert chip.get_attribute("aria-label") == expected_balance, room
        assert chip.inner_text().strip(), room
        if room != "shop":
            check("#pageNav button", True)
            assert background(".exchange header") == background("#pageNav"), room
            for button in page.locator("#pageNav button").all():
                assert button.is_visible()
                box = button.bounding_box()
                assert box["y"] + box["height"] <= height - bottom + 1, box
            check_pinned("#screen", ".exchange header", "#pageNav")
        if room == "shop":
            offers = page.locator("[data-offer]")
            check_shop_offers(page)
            if height >= 700:
                assert page.locator("#screen").evaluate("(el) => el.scrollHeight <= el.clientHeight + 1")
            # Resize the already-open shop, including a height below the offers.
            for current_height in (height, max(300, height // 2), height):
                page.set_viewport_size({"width": width, "height": current_height})
                frame = page.locator(".exchange")
                rect = frame.bounding_box()
                assert abs(rect["y"] + rect["height"] - current_height) <= 1, rect
                assert frame.evaluate("(el) => getComputedStyle(el).borderBottomWidth") == "0px"
                page.locator("#screen").evaluate("(el) => { el.scrollTop = el.scrollHeight }")
                last = offers.last.bounding_box()
                assert last["y"] + last["height"] <= current_height - bottom + 1, last
                check(".exchange header h1")
            scroller = page.locator("#screen")
            before = scroller.evaluate("el => el.scrollTop")
            overflows = scroller.evaluate("el => el.scrollHeight > el.clientHeight + 1")
            assert before > 0 if overflows else before == 0
            offers.last.tap()
            page.locator("#roomNotice").filter(has_text="Rewards added to your city.").wait_for()
            assert offers.last.is_disabled()
            notice = check_toast(".exchange > header", "#roomNotice")
            head = page.locator(".exchange > header").bounding_box()
            assert notice["y"] <= head["y"] + head["height"] + 16, (head, notice)
            assert abs(scroller.evaluate("el => el.scrollTop") - before) <= 1
        if room == "opening":
            page.get_by_role("button", name="Drop odds").tap()
            check("#modalRoot .dialog", True)
        assert page.locator('script[src*="building-renderer"]').count() == 0, room

    page.goto(base + "/?demo=full-city", wait_until="domcontentloaded")
    page.locator("body.city-ready").wait_for(state="attached")
    if page.evaluate("JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1'))?.bagPopupPending"):
        later = page.locator("#modal.show #bagLater")
        later.wait_for()
        check_home_menu(page, False)
        later.tap()
    check("#hud .cname")
    check("#hud #cpmLbl")
    assert page.locator("#hud #popLbl, #hud #jobsLbl").count() == 0
    check_home_menu(page, True)
    page.locator("#clock").tap()
    notice = check_toast("#hud")
    assert "Daylight" in page.locator("#toast").inner_text()
    advisor = check("#advisor", True)
    map_tools = check("#mapctl")
    assert 0 <= notice["x"] - (advisor["x"] + advisor["width"]) <= 24, (advisor, notice)
    assert notice["y"] < advisor["y"] + advisor["height"] and notice["y"] + notice["height"] > advisor["y"], (advisor, notice)
    assert notice["x"] + notice["width"] <= map_tools["x"] + 1, (map_tools, notice)
    if width == 320:
        page.locator("#advisor").tap()
        needs = page.locator("#card .need-list")
        needs.scroll_into_view_if_needed()
        # Keep the first line readable even when the panel and the list both scroll.
        assert needs.evaluate("""el => {
            const row = el.firstElementChild;
            const list = el.getBoundingClientRect();
            const card = el.closest('#card').getBoundingClientRect();
            const visible = Math.min(list.bottom, card.bottom) - Math.max(list.top, card.top);
            return row && visible >= parseFloat(getComputedStyle(row).fontSize);
        }""")
        page.locator('#card [data-act="closeCard"]').tap()
    wallets = {
        "Build": ["cash", "deed"],
        "Tasks": ["crateVoucher", "dosh"],
        "Item bag": [],
        "Settings": ["cash", "dosh"],
        "Delivery depot": ["cash", "dosh", "voucher"],
    }
    for menu in [*wallets, "Wheel"]:
        if menu == "Delivery depot":
            # Open via the same depot control when the fixture has empty shelves.
            if not page.locator("#rsAll").is_enabled():
                continue
            page.locator("#rsAll").tap()
        else:
            page.get_by_role("button", name=menu, exact=True).tap()
        check_home_menu(page, False)
        if menu == "Wheel":
            header_controls("#mgPanel .mgtitle", "#mgPanel .mg-wallet", "#mgPanel .mgx")
            assert page.locator("#mgPanel .mg-wallet [data-icon=ticket]").count() == 1
            assert page.locator("#tixN").inner_text().strip()
            check_pinned("#mgPanel .wheel-content", "#mgPanel .mg-screen-head", "#mgPanel .mg-page-foot")
            page.locator("#mgPanel .mgx").tap()
        else:
            close = '#sheet [data-act="closeSheet"]'
            if wallets[menu]:
                header_controls("#sheetTitle", "#sheetWallet", close)
            else:
                header_controls("#sheetTitle", close)
                assert page.locator("#sheetWallet").is_hidden()
                assert page.locator("#sheetWallet > *").count() == 0
            icons = page.locator("#sheetWallet [data-icon]").evaluate_all("(els) => els.map(el => el.dataset.icon)")
            assert icons == wallets[menu], (menu, icons)
            for chip in page.locator("#sheetWallet .page-balance").all():
                assert int(chip.get_attribute("data-amount")) >= 0 and chip.inner_text().strip()
            if menu == "Build":
                tabs = page.locator('#sheet [data-act="tab"]')
                for tab in tabs.all():
                    tab.tap()
                    assert tab.get_attribute("aria-pressed") == "true"
                    check_home_menu(page, False)
            if menu == "Tasks":
                login = page.locator("#sheet .login-strip")
                schedule = login.locator(".login-tiles")
                assert schedule.is_visible()
                tiles = schedule.locator(".login-tile")
                assert tiles.locator("b").all_text_contents() == [f"Day {day}" for day in range(1, 8)]
                ready = schedule.locator(".login-tile.ready")
                assert ready.count() == 1
                # The fixture may receive a dated welcome-back gift; follow its
                # ready day instead of assuming every run starts on Day 1.
                ready_day = int(ready.locator("b").inner_text().split()[-1])
                login.get_by_role("button", name="Collect", exact=True).tap()
                assert login.get_by_role("button", name="Reward collected").is_disabled()
                check_toast("#sheet .shead")
                assert "voucher" in page.locator("#toast").inner_text().lower()
                assert schedule.locator(".login-tile.ready").count() == 0
                claimed = tiles.nth(ready_day - 1)
                assert "done" in claimed.get_attribute("class").split()
                # The label is painted uppercase by CSS; check its semantic
                # text independently of that presentation transform.
                assert claimed.locator("small").text_content().strip() == "Collected"
                assert "jackpot" in tiles.last.get_attribute("class").split()
                # The seven-day schedule is always expanded. Every tile must
                # remain readable and reachable within the simulated cutouts.
                for day in range(1, 8):
                    selector = f"#sheet .login-tiles > .login-tile:nth-child({day})"
                    page.locator(selector).scroll_into_view_if_needed()
                    check(selector, True)
                    assert page.locator(selector).evaluate("el => el.scrollWidth <= el.clientWidth + 1")
                check_home_menu(page, False)
            sheet = check("#sheet")
            assert abs(sheet["y"] + sheet["height"] - height) <= 1, (menu, sheet)
            check_pinned("#sheetBody", "#sheet .shead")
            last = page.locator("#sheetBody > :visible").last.bounding_box()
            assert last["y"] + last["height"] <= height - bottom + 1, (menu, last)
            if menu == "Item bag":
                cards = page.locator(".bag-supplies > .bag-card")
                assert cards.count() == 2
                city = page.evaluate("JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1'))")
                expected = [("boost", city.get("coinBoostTokens", {}).get("10", 0)),
                            ("voucher", city.get("restockVouchers", 0))]
                for card, (icon, count) in zip(cards.all(), expected):
                    assert card.locator(f'canvas[data-icon="{icon}"]').is_visible()
                    assert card.locator("small").inner_text() == f"Owned · {count}"
                boost, voucher = [card.bounding_box() for card in cards.all()]
                assert abs(boost["width"] - voucher["width"]) <= 1
                assert abs(boost["height"] - voucher["height"]) <= 1
                assert boost["y"] == voucher["y"] and boost["x"] < voucher["x"]
                assert cards.first.evaluate("(el) => getComputedStyle(el).backgroundColor") == "rgb(73, 59, 37)"
                assert page.locator("#sheetBody h3").all_text_contents() == ["Stored buildings"]
            page.locator('#sheet [data-act="closeSheet"]').tap()
        check_home_menu(page, True)

    # The full-city demo has no signed-in account. Crates now opens the real
    # Exchange only for named cities; exercise that room below after sign-in.
    page.get_by_role("button", name="Crates", exact=True).tap()
    check_home_menu(page, True)
    assert not page.locator('.city-exchange-room[open], #mg.show').count()
    check_toast("#hud")
    assert page.locator("#toast").inner_text() == "Sign into your city to open the Exchange."

    page.get_by_role("button", name="Dosh Shop", exact=True).tap()
    check_home_menu(page, False)
    page.locator('#mgPanel [data-act="buyDaily"][data-id="wheel"]').tap()
    check_toast("#mgPanel .mg-screen-head")
    assert "wheel spin" in page.locator("#toast").inner_text().lower()
    page.locator("#mgPanel .mgx").tap()
    check_home_menu(page, True)


def check_embedded_room_layout(page, panel, room, viewport, insets):
    width, height = viewport
    top, side, bottom = insets
    frame = page.locator('.city-exchange-room[open] iframe').bounding_box()
    # The room paints the whole display. Its own header, content and footer
    # apply the cutout insets, so check those controls separately below.
    expected = {'x': 0, 'y': 0, 'width': width, 'height': height}
    assert all(abs(frame[key] - value) <= 1 for key, value in expected.items()), (frame, expected)

    def check_control(element):
        box = element.bounding_box()
        assert box and box['width'] > 0 and box['height'] > 0
        assert box['x'] >= side - 1 and box['y'] >= top - 1, (room, box, insets)
        assert box['x'] + box['width'] <= width - side + 1, (room, box, insets)
        assert box['y'] + box['height'] <= height - bottom + 1, (room, box, insets)
        return box

    controls = [check_control(panel.locator(selector)) for selector in (
        '.exchange header h1', '#wallet', '.city-close')]
    for a, b in combinations(controls, 2):
        overlap_x = min(a['x'] + a['width'], b['x'] + b['width']) - max(a['x'], b['x'])
        overlap_y = min(a['y'] + a['height'], b['y'] + b['height']) - max(a['y'], b['y'])
        assert min(overlap_x, overlap_y) <= 1, (room, a, b)
    assert panel.locator('html').evaluate('el => el.scrollWidth <= innerWidth')

    pinned = ['.exchange > header'] + ([] if room == 'shop' else ['#pageNav'])
    before = [panel.locator(selector).bounding_box()['y'] for selector in pinned]
    panel.locator('#screen').evaluate('el => { el.scrollTop = el.scrollHeight }')
    for selector, previous in zip(pinned, before):
        current = panel.locator(selector).bounding_box()['y']
        assert abs(current - previous) <= 1, (room, selector, previous, current)
    if room == 'shop':
        check_control(panel.locator('[data-offer]').last)
    else:
        for button in panel.locator('#pageNav button').all():
            check_control(button)
    panel.locator('#screen').evaluate('el => { el.scrollTop = 0 }')


def check_single_taps(page, session, base):
    # Reuse the CI city's snapshot in the normal sign-in and city routes. Every
    # account response below is intercepted locally, including the save on exit.
    city = page.evaluate("JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1'))")
    assert city and city['v'] == 2
    city.update(stars=600, crateVouchers=10, crates={}, crateConversion={'version': 1})
    # Give the existing bakery a known City Advisor entry, regardless of stock.
    tiles = city['tiles']
    side = isqrt(len(tiles))
    bakery = next(i for i, tile in enumerate(tiles) if tile and tile['id'] == 'bakery')
    col, row = bakery % side, bakery // side
    for y in range(max(0, row - 3), min(side, row + 5)):
        for x in range(max(0, col - 3), min(side, col + 5)):
            i = y * side + x
            if tiles[i] and tiles[i]['id'] == 'road':
                tiles[i] = None
    requests = []
    fixture_key = 'ab' * 16

    def account(route):
        if route.request.method == 'OPTIONS':
            route.fulfill(status=204, headers={
                'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST',
                'access-control-allow-headers': 'Content-Type',
            })
            return
        action = route.request.post_data_json['action']
        requests.append(action)
        data = {'name': 'fixture', 'progress': 'fixture', 'revision': '1'}
        if action == 'capabilities':
            data = {'signIn': True, 'emailAccounts': True}
        if action == 'login':
            assert route.request.post_data_json['login'] == 'fixture'
            assert route.request.post_data_json['password'] == 'fixture-passphrase'
            data.update(code=fixture_key, expires=int(time() * 1000) + 86400000)
        if action == 'username':
            assert route.request.post_data_json['code'] == fixture_key
            data.update(city=city, code=fixture_key, verified=True, emailLinked=True,
                        expires=int(time() * 1000) + 86400000, crateExchange={
                'stock': [3, 0, 0, 0, 0], 'revision': 2, 'opening': None,
            })
        route.fulfill(json=data, headers={'access-control-allow-origin': '*'})

    page.route('**/api/live-city', account)
    page.route('**/api/player-account', account)
    # A migrated, signed-in city can show its building-storage or welcome
    # notice at startup. Acknowledge the same buttons a player would tap.
    def acknowledge(notice_button):
        print('Acknowledged city notice:', page.locator('#modalBox h2').inner_text(), flush=True)
        check_home_menu(page, False)
        notice_button.tap()

    page.add_locator_handler(page.locator('#modal.show #bagLater'), acknowledge)
    page.add_locator_handler(page.locator('#modal.show #modalOk'), acknowledge)
    page.goto(base + '/', wait_until='domcontentloaded')
    page.locator('#launchCity').click()
    sign_in = page.locator('dialog[open]')
    sign_in.get_by_label('Username or email', exact=True).fill('fixture')
    sign_in.get_by_label('Password', exact=True).fill('fixture-passphrase')
    sign_in.get_by_role('button', name='Sign in', exact=True).tap()
    has_city = "level => document.querySelector('#lvlNum')?.textContent === String(level)"
    page.wait_for_function(has_city, arg=city['level'])
    assert requests.count('login') == requests.count('username') == 1, requests

    # Count final composites on the actual city canvas. This measures render
    # work independently of the runner's frame rate or screenshot timing.
    page.evaluate('''() => {
        const ctx = document.querySelector('#game').getContext('2d');
        const draw = ctx.drawImage;
        window.cityPaints = 0;
        ctx.drawImage = function (...args) { ++window.cityPaints; return draw.apply(this, args); };
    }''')
    page.wait_for_function('window.cityPaints > 0')

    def check_city_covered():
        draws = page.evaluate('''async () => {
            const before = window.cityPaints;
            for (let frame = 0; frame < 6; frame++) await new Promise(requestAnimationFrame);
            return window.cityPaints - before;
        }''')
        assert draws == 0, f'{draws} city composites behind an opaque menu'

    page.get_by_role('button', name='Settings', exact=True).tap()
    toggle = page.get_by_role('button', name='Game sounds', exact=True)
    before = toggle.get_attribute('aria-pressed')
    assert before in ('true', 'false')
    toggle.tap()
    assert toggle.get_attribute('aria-pressed') == ('false' if before == 'true' else 'true')
    check_city_covered()
    page.get_by_role('button', name='Reset password', exact=True).tap()
    reset_dialog = page.get_by_role('dialog')
    reset_dialog.get_by_label('Username or email').wait_for()
    check_home_menu(page, False)
    reset_dialog.get_by_role('button', name='Back to city').tap()
    check_home_menu(page, False)
    page.locator('#sheet [data-act="closeSheet"]').tap()
    check_home_menu(page, True)
    page.get_by_role('button', name='Wheel', exact=True).tap()
    page.locator('#mgPanel .wodds summary').tap()
    assert page.locator('#mgPanel .wodds').evaluate('(el) => el.open')
    check_city_covered()
    count = page.evaluate('window.cityPaints')
    page.locator('#mgPanel .mgx').tap()
    page.wait_for_function('(n) => window.cityPaints > n', arg=count)

    page.locator('#advisor').tap()
    assert page.locator('#card .need-meters dt').all_text_contents() == ['Power', 'Water', 'Homes', 'Jobs']
    assert page.locator('#card .need-meter[data-state] .need-bar').count() == 4
    check_home_menu(page, False)
    page.locator(f'#card button[data-i="{col}"][data-j="{row}"]').tap()
    manage = page.locator('#card [data-act="manageProperty"]')
    manage.scroll_into_view_if_needed()
    box = manage.bounding_box()
    point = {'x': box['x'] + box['width'] / 2, 'y': box['y'] + box['height'] / 2}
    session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [point]})
    # Holding across a business timer update used to replace the pressed node.
    page.wait_for_timeout(1300)
    session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    page.locator('#card [data-act="manageBack"]').wait_for(state='visible')
    check_home_menu(page, False)
    page.locator('#card [data-act="closeCard"]').tap()
    check_home_menu(page, True)
    page.get_by_role('button', name='Build', exact=True).tap()
    page.locator('#sheetBody [data-act="choose"][data-id="house"]').tap()
    page.locator('#card [data-act="cancelPlace"]').wait_for()
    check_home_menu(page, False)
    page.locator('#card [data-act="cancelPlace"]').tap()
    check_home_menu(page, True)

    # The renderer swap must keep the original map alive. Both the first tap
    # and a reopen must work without downloading another page or reading an account.
    page.evaluate("window.preExchangeCanvas = document.querySelector('#game')")
    room_downloads = []

    def record_request(request):
        if request.url.startswith(('http:', 'https:')) and (
            request.resource_type == 'document' or request.frame.parent_frame
        ):
            room_downloads.append(request.url)

    page.on('request', record_request)
    # Check the actual signed-in iframe on every phone/cutout configuration,
    # including reopens and browser Back, rather than the anonymous demo gate.
    for attempt, (width, height, top, side, bottom) in enumerate(MOBILE_VIEWPORTS):
        page.set_viewport_size({'width': width, 'height': height})
        session.send('Emulation.setSafeAreaInsetsOverride', {'insets': {
            'top': top, 'left': side, 'right': side, 'bottom': bottom}})
        for dock, room in [('Crates', 'vault'), ('Dosh Shop', 'shop')]:
            page.get_by_role('button', name=dock, exact=True).tap()
            # Each dock button must work with a single real touch.
            panel = page.frame_locator('.city-exchange-room[open] iframe')
            panel.locator(f'body[data-screen="{room}"] #wallet .currency').wait_for(state='visible')
            check_home_menu(page, False)
            check_embedded_room_layout(page, panel, room, (width, height), (top, side, bottom))
            if room == 'vault':
                purchase = panel.locator('[data-action="buy-crate"]')
                assert purchase.is_enabled()
                panel.locator('#pageNav [data-page="storage"]').tap()
                silver = panel.get_by_role('button', name='Select Silver crate, 3 stored')
                assert silver.is_enabled()
                check_home_menu(page, False)
                silver.tap()
                panel.get_by_role('button', name='Drop odds').tap()
                odds = panel.locator('#modalRoot [role="dialog"]')
                odds.wait_for()
                check_home_menu(page, False)
                odds.get_by_role('button', name='Close', exact=True).tap()
            else:
                assert panel.locator('[data-offer]').count() == 4
                assert panel.locator('[data-offer]').first.is_enabled()
                check_shop_offers(panel)
            check_city_covered()
            if attempt == 1 and room == 'shop':
                page.evaluate('history.back()')
            else:
                panel.locator('.city-close').tap()
            page.locator('.city-exchange-room[open]').wait_for(state='hidden')
            page.wait_for_function('!history.state?.bitBurbsRoom')
            check_home_menu(page, True)
            assert page.evaluate("window.preExchangeCanvas === document.querySelector('#game')")
            assert page.url == base + '/'
        print(f'Passed signed-in Exchange {width} × {height} with top inset {top}', flush=True)
    assert not room_downloads, room_downloads
    assert all(action not in ('releaseShop', 'releaseExchange') for action in requests), requests
    page.remove_listener('request', record_request)

    # Direct links can still lazily load a building model when storage contains one.
    page.goto(base + '/banksia-exchange.html?page=storage&city=fixture', wait_until='domcontentloaded')
    page.wait_for_function("""() => {
        const sprite = document.querySelector('canvas[data-model="statue"]');
        if (!sprite || !window.BBModels) return false;
        const rgba = sprite.getContext('2d').getImageData(0, 0, sprite.width, sprite.height).data;
        return rgba.some((v, i) => i % 4 === 3 && v > 0);
    }""")
    assert page.locator('script[src*="building-renderer"]').count() == 1
    print('Passed single-touch city, account, shop and crate interactions', flush=True)


def check_local_reset_labels(browser, base):
    # New York switches to daylight saving at 07:00 UTC on this date. Both
    # resets still fall on the previous local calendar day in Honolulu.
    for zone, login_time, shop_time in [
        ("America/New_York", "4:00 am", "4:15 am"),
        ("Pacific/Honolulu", "10:00 pm", "10:15 pm"),
    ]:
        context = browser.new_context(timezone_id=zone, locale="en-US", service_workers="block")
        page = context.new_page()
        page.set_default_timeout(10000)
        page.clock.set_fixed_time("2026-03-08T06:30:00Z")
        page.route("https://**/*", lambda route: route.abort())
        page.route("**/release-account.js*", lambda route: route.fulfill(content_type="text/javascript", body="""
            window.liveCityRelease = async () => Response.json({
                resetAt: Date.parse('2026-03-08T08:15:00Z'), dosh: 5, claims: [],
                offers: [{id: 'fixture', price: 0, rewards: {cash: 1000}}], day: 1
            });
        """))

        def check_time(selector, expected):
            label = " ".join(page.locator(selector).inner_text().lower().split())
            assert expected in label, (zone, expected, label)

        page.goto(base + "/banksia-exchange.html?page=shop", wait_until="domcontentloaded")
        page.locator("[data-offer]").wait_for()
        check_time(".shop-reset", shop_time)
        page.goto(base + "/?demo=full-city", wait_until="domcontentloaded")
        page.add_locator_handler(page.locator("#modal.show #bagLater"), lambda button: button.click())
        page.add_locator_handler(page.locator("#modal.show #repairDone"), lambda button: button.click())
        page.get_by_role("button", name="Tasks", exact=True).click()
        check_time("#sheet .mission-summary small", "6:00 pm")
        rows = page.locator(".mission-row")
        assert len(set(rows.evaluate_all("(rows) => rows.map(row => row.dataset.task)"))) == 10
        assert page.get_by_role("button", name="Next tasks").count() == 0
        page.locator(".login-strip").get_by_role("button", name="Collect", exact=True).click()
        check_time("#sheet .login-strip > div p:last-child", login_time)
        context.close()


def check_crate_buy(browser, base):
    context=browser.new_context(is_mobile=True,has_touch=True,viewport={'width':390,'height':844},service_workers='block')
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.route('https://**/*',lambda route:route.abort())
    page.route('**/release-account.js*',lambda route:route.fulfill(content_type='text/javascript',body="""
      const view={name:'fixture',accountRef:'fixture',crateRevision:1,wallet:{crateVouchers:10,dosh:50},
        stock:[0,0,0,0,0],assets:[],listings:[],opening:null};
      window.commands=[];
      window.liveCityRelease=async (_action,command)=>{
        if(command){
          window.commands.push(command);
          await new Promise(resolve=>window.confirmNext=resolve);
          if(command.action==='crate'){view.wallet.crateVouchers-=2;view.stock[0]++;}
          if(command.action==='open'){
            view.stock[0]-=command.count;
            view.opening={tier:0,receipt:'fixture',winners:[{kind:'dosh',amount:10}]};
          }
          view.crateRevision++;
        }
        return Response.json(view);
      };
    """))
    page.goto(base+'/banksia-exchange.html?city=fixture',wait_until='domcontentloaded')
    buy=page.locator('[data-action="buy-crate"]')
    buy.wait_for()
    buy.tap()
    assert '1 saving' in page.locator('.crate-status').inner_text()
    assert page.locator('#modalRoot').inner_text()==''
    assert page.locator('#wallet').inner_text().strip().endswith('8')
    buy.tap()
    assert '2 saving' in page.locator('.crate-status').inner_text()
    assert page.locator('#wallet').inner_text().strip().endswith('6')
    assert page.evaluate('commands.length')==1
    page.get_by_role('button',name='Opening room',exact=True).tap()
    page.get_by_role('button',name='Open 1',exact=True).tap()
    page.locator('.roll-dialog .reel').wait_for(state='visible',timeout=1000)
    assert page.evaluate('commands.length')==1
    page.evaluate('confirmNext()')
    page.wait_for_function('commands.length===2')
    assert page.locator('.roll-dialog .reel').count()==1
    page.evaluate('confirmNext()')
    page.wait_for_function('commands.length===3')
    assert page.evaluate('commands.map(c=>c.action)')==['crate','crate','open']
    assert page.evaluate('commands.map(c=>c.revision)')==[1,2,3]
    assert len(set(page.evaluate('commands.map(c=>c.requestId)')))==3
    page.evaluate('confirmNext()')
    page.get_by_role('button',name='Skip animation',exact=True).wait_for()
    page.get_by_role('button',name='Skip animation',exact=True).tap()
    page.get_by_role('button',name='Continue',exact=True).wait_for()
    assert errors==[],errors
    assert page.locator('body').evaluate('el=>el.scrollWidth<=innerWidth')
    context.close()
    print('PASS: mobile queued crate purchases, immediate counters, and opening during slow confirmation')


def check_crate_start(browser, base):
    context = browser.new_context(is_mobile=True, has_touch=True, viewport={"width":390,"height":844})
    page = context.new_page()
    page.route("https://**/*", lambda route: route.abort())
    page.route("**/release-account.js*", lambda route: route.fulfill(content_type="text/javascript", body="""
        const view={name:'fixture',accountRef:'fixture',crateRevision:1,wallet:{crateVouchers:10,dosh:50},
          stock:[6,0,0,0,0],assets:[],listings:[],opening:null};
        window.openRequests=0;
        window.liveCityRelease=async (_action,command)=>{
          if(command?.action==='open'){
            window.openRequests++;
            await new Promise(resolve=>window.confirmOpening=resolve);
            view.stock[0]-=command.count;
            view.opening={tier:0,receipt:'fixture-receipt',winners:Array.from({length:command.count},
              ()=>({kind:'dosh',amount:10}))};
          }
          if(command?.action==='finish')view.opening=null;
          return Response.json(view);
        };
    """))
    for count in (1,3):
        page.goto(base+'/banksia-exchange.html?page=opening&city=fixture',wait_until='domcontentloaded')
        button=page.get_by_role('button',name='Open '+str(count),exact=True)
        button.wait_for()
        page.evaluate("""() => window.addEventListener('click',event=>{
          if(event.target.closest('[data-action="open-crate"],[data-action="open-three"]'))
            window.openTap=performance.now();
        },true)""")
        button.tap()
        page.locator('.roll-dialog .reel').first.wait_for(state='visible',timeout=1000)
        assert page.evaluate('window.openRequests')==1
        assert page.locator('.roll-dialog .reel').count()==count
        measurements=page.evaluate("""async () => {
          const start=performance.now()-window.openTap;
          const reel=document.querySelector('.reel');
          const before=getComputedStyle(reel).transform;
          for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);
          return {start,moving:before!==getComputedStyle(reel).transform};
        }""")
        assert measurements['start']<500,measurements
        assert measurements['moving'],measurements
        assert page.get_by_role('dialog',name='Reward added',exact=True).count()==0
        page.evaluate('window.originalReel=document.querySelector(".reel");window.originalMotion=originalReel.getAnimations()[0]')
        if count==3:
            page.wait_for_function('originalMotion.playState==="paused"')
        page.evaluate('window.beforeConfirmation=originalMotion.currentTime;window.confirmOpening()')
        page.get_by_role('button',name='Skip animation',exact=True).wait_for()
        assert page.evaluate('document.querySelector(".reel")===originalReel'), 'confirmation replaced the reel'
        assert page.evaluate('originalReel.getAnimations()[0]===originalMotion'), 'confirmation restarted the roll'
        assert page.evaluate('originalMotion.currentTime>=beforeConfirmation'), 'roll moved backwards'
        assert page.evaluate('originalMotion.effect.getTiming().iterations')==1, 'roll must never loop'
        page.get_by_role('button',name='Skip animation',exact=True).click()
        page.get_by_role('button',name='Continue',exact=True).wait_for()
        assert page.locator('.reward-plinth').count()==count
        print(f'Open {count}: visible moving reels before server confirmation ({measurements["start"]:.0f}ms)',flush=True)
    context.close()


def check_email_link_entry(browser, base):
    # Use only local, mocked account responses. Legacy verification links open
    # the code form; reset links work only before password codes are enabled.
    # Navigation alone must never verify/reset an account or open its city.
    for action, fragment, password_codes in [
        ("verifyCode", "verifyEmail", True),
        ("verifyCode", None, True),
        ("reset", "resetPassword", False),
        ("resetCode", "resetPassword", True),
        ("resetCode", None, True),
    ]:
        mobile = fragment is not None
        with browser.new_context(viewport={"width": 390 if mobile else 1366, "height": 844}, is_mobile=mobile,
                                 has_touch=mobile, service_workers="block") as context:
            page = context.new_page()
            page.set_default_timeout(5000)
            token = "ab" * 32
            session_code = "cd" * 16
            password = "test-email-link-password"
            calls = []
            payloads = []
            city_opens = []
            cors = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type",
                    "Access-Control-Allow-Methods": "POST, OPTIONS"}

            def respond(route):
                if route.request.method == "OPTIONS":
                    route.fulfill(status=204, headers=cors)
                    return
                body = route.request.post_data_json
                request = body["action"]
                data = {}
                status = 200
                if route.request.url.endswith("/player-account"):
                    calls.append(request)
                    payloads.append(body)
                    if request == "capabilities":
                        data = {"emailAccounts": True, "signIn": True, "verificationCodes": True,
                                "passwordCodes": password_codes}
                    elif request == "forgotCode":
                        assert action == "resetCode"
                        assert body == {"action": "forgotCode", "login": "mailfixture"}
                        data, status = {"ok": True, "message": "A code will arrive if the account can be recovered."}, 202
                    else:
                        assert request == action
                        if action == "verifyCode":
                            assert set(body) == {"action", "name", "code", "password"}
                            assert body["name"] == "mailfixture" and body["code"] == "012345"
                        elif action == "resetCode":
                            assert set(body) == {"action", "login", "code", "password"}
                            assert body["login"] == "mailfixture" and body["code"] == "012345"
                        else:
                            assert set(body) == {"action", "token", "password"}
                            assert body["token"] == token
                        if body["password"] == password:
                            data = {"name": "mailfixture", "code": session_code, "expires": int(time() * 1000) + 3600000}
                        else:
                            data, status = {"error": "Code or password is incorrect."}, 400
                elif request == "username":
                    city_opens.append((body["name"], body["code"]))
                    data = {"name": "mailfixture", "emailLinked": True, "verified": True}
                route.fulfill(status=status, json=data, headers=cors)

            page.route("https://**/*", lambda route: route.abort())
            page.route("**/api/player-account", respond)
            page.route("**/api/live-city", respond)
            page.goto(base + ("/#" + fragment + "=" + token if fragment else "/"), wait_until="domcontentloaded")
            dialog = page.locator("dialog[open]")
            if fragment is None:
                page.get_by_role("button", name="Play", exact=True).click()
                dialog.get_by_role("button", name="Enter verification code" if action == "verifyCode" else "Forgot password?", exact=True).click()
            heading = {"verifyCode": "Enter your code", "reset": "Choose a new password",
                       "resetCode": "Reset your password"}[action]
            dialog.get_by_role("heading", name=heading, exact=True).wait_for()
            assert calls == ["capabilities"] and not city_opens
            assert not page.locator("body.city-ready").count()
            assert page.evaluate("localStorage.getItem('bit-burbs:roster2:mailfixture:cloud-key')") is None
            if fragment:
                assert page.evaluate("location.hash") == ""
            if action == "verifyCode":
                if fragment:
                    assert "Verification now uses codes" in dialog.locator("[role=status]").inner_text()
                dialog.get_by_label("Username", exact=True).fill("MailFixture")
            elif action == "resetCode":
                if fragment:
                    assert "Password resets now use codes" in dialog.locator("[role=status]").inner_text()
                assert not dialog.get_by_label("Six-digit code", exact=True).count()
                dialog.get_by_label("Username or email", exact=True).fill("mailfixture")
                dialog.get_by_role("button", name="Email me a code", exact=True).click()
                dialog.get_by_role("heading", name="Choose a new password", exact=True).wait_for()
                assert calls == ["capabilities", "forgotCode"] and not city_opens
                assert dialog.get_by_label("Username or email", exact=True).input_value() == "mailfixture"
                assert not page.locator("body.city-ready").count()
            if action in ("verifyCode", "resetCode"):
                code_field = dialog.get_by_label("Six-digit code", exact=True)
                assert code_field.get_attribute("autocomplete") == "one-time-code"
                assert code_field.get_attribute("inputmode") == "numeric"
                assert code_field.get_attribute("pattern") == "[0-9]{6}"
                code_field.fill("012345")
            field = "Password" if action == "verifyCode" else "New password"
            if action == "verifyCode":
                dialog.get_by_label(field, exact=True).fill("incorrect-fixture-password")
                if mobile:
                    dialog.locator("button[type=submit]").tap()
                else:
                    dialog.locator("button[type=submit]").click()
                page.wait_for_function("""document.querySelector('dialog[open] [role=status]').textContent.includes('Code or password is incorrect.')""")
                assert not city_opens and not page.locator("body.city-ready").count()
                assert dialog.get_by_label("Username", exact=True).input_value() == "MailFixture"
                assert dialog.get_by_label("Six-digit code", exact=True).input_value() == "012345"
                assert page.evaluate("localStorage.getItem('bit-burbs:roster2:mailfixture:cloud-key')") is None
            dialog.get_by_label(field).fill(password)
            dialog.locator("button[type=submit]").click()
            page.locator("body.city-ready").wait_for(state="attached")
            assert city_opens == [("mailfixture", session_code)]
            expected = ["verifyCode", "verifyCode"] if action == "verifyCode" else ["forgotCode", "resetCode"] if action == "resetCode" else ["reset"]
            assert [call for call in calls if call != "capabilities"] == expected
            assert page.evaluate("localStorage.getItem('bit-burbs:roster2:mailfixture:cloud-key')") == session_code
            if action != "reset":
                assert all("token" not in payload for payload in payloads)
    print("Verification codes, legacy mail-link redirects, password retry, and capability-gated reset flows passed on phone and desktop", flush=True)


def check_beta_account_entry(browser, base):
    bypass = re.compile(r"play on this device|play as guest|do this later|maybe later|back to city|open legacy city with a key", re.I)
    for width, height in ((390, 844), (1366, 850)):
        for availability in ("working", "paused", "offline"):
            context = browser.new_context(viewport={"width": width, "height": height},
                                          is_mobile=width < 500, has_touch=width < 500,
                                          service_workers="block")
            page = context.new_page()
            page.route("https://**/*", lambda route: route.abort())
            account_calls = []
            if availability != "offline":
                def account_response(route):
                    headers = {"Access-Control-Allow-Origin": "*",
                               "Access-Control-Allow-Headers": "Content-Type",
                               "Access-Control-Allow-Methods": "POST, OPTIONS"}
                    if route.request.method == "OPTIONS":
                        route.fulfill(status=204, headers=headers)
                        return
                    body = route.request.post_data_json
                    account_calls.append(body["action"])
                    if body["action"] == "capabilities":
                        route.fulfill(json={"signIn": True, "emailAccounts": availability == "working",
                                            "verificationCodes": True, "passwordCodes": True}, headers=headers)
                    else:
                        assert availability == "working"
                        assert body == {"action": "signup", "name": "tester", "email": "tester@example.invalid",
                                        "password": "testing-verification"}
                        route.fulfill(status=202, json={"ok": True, "message": "Check your email."}, headers=headers)
                page.route("**/api/player-account", account_response)
            if availability == "offline":
                # A device which played as a guest must remain at the account gate
                # during an outage, without modifying its original city.
                page.add_init_script("""localStorage.setItem('bit-burbs:local-play', '1');
                    localStorage.setItem('bit-burbs:guest-city', '{"v":2,"tiles":[],"cash":173}');""")
            page.goto(base, wait_until="domcontentloaded")
            page.get_by_role("button", name="Play", exact=True).click()
            dialog = page.locator("dialog[open]")
            dialog.wait_for()

            def check_locked():
                assert not dialog.get_by_role("button", name=bypass).count()
                assert not page.locator("body.city-ready").count()
                check_home_menu(page, False)
                page.keyboard.press("Escape")
                assert dialog.is_visible()
                assert not page.locator("body.city-ready").count()

            check_locked()
            create = dialog.get_by_role("button", name="Create player account", exact=True)
            if availability == "offline":
                assert dialog.get_by_role("button", name="Retry connection").is_visible()
            else:
                assert dialog.get_by_role("button", name="Sign in", exact=True).is_visible()
            if availability == "working":
                create.click()
                dialog.get_by_role("heading", name="Create player account", exact=True).wait_for()
                assert dialog.get_by_label("Email", exact=True).is_visible()
                check_locked()
                dialog.get_by_label("Username", exact=True).fill("tester")
                dialog.get_by_label("Email", exact=True).fill("tester@example.invalid")
                dialog.get_by_label("Password").fill("testing-verification")
                dialog.get_by_role("button", name="Email me a code", exact=True).click()
                dialog.get_by_role("heading", name="Check your email").wait_for()
                check_locked()
                dialog.get_by_role("button", name="Enter verification code", exact=True).click()
                dialog.get_by_role("heading", name="Enter your code", exact=True).wait_for()
                assert dialog.get_by_label("Username", exact=True).input_value() == "tester"
                assert dialog.get_by_label("Six-digit code", exact=True).input_value() == ""
                assert dialog.get_by_label("Password", exact=True).input_value() == ""
                assert account_calls == ["capabilities", "signup"]
                check_locked()
            else:
                assert not create.count()
                if availability == "offline":
                    assert page.evaluate("JSON.parse(localStorage.getItem('bit-burbs:guest-city')).cash") == 173
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            context.close()
    # Reopen a real old-style storage layout. Even a previously snoozed prompt
    # must keep the city locked and preserve its key until the link is verified.
    with browser.new_context(viewport={"width": 390, "height": 844}, service_workers="block") as context:
        page = context.new_page()
        page.route("https://**/*", lambda route: route.abort())
        page.route("**/api/player-account", lambda route: route.fulfill(
            json={"signIn": True, "emailAccounts": True}, headers={
                "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type",
                "Access-Control-Allow-Methods": "POST, OPTIONS"}))
        page.route("**/api/live-city", lambda route: route.fulfill(
            status=426, json={"accountRequired": True, "canLink": True, "name": "returning",
                              "error": "Link your city."}, headers={
                "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type",
                "Access-Control-Allow-Methods": "POST, OPTIONS"}))
        page.add_init_script("""const roster = 'bit-burbs:roster2:', slot = roster + 'returning';
            localStorage.setItem(roster + 'ready', '1');
            localStorage.setItem(roster + 'last-username', 'returning');
            localStorage.setItem(slot, '{"v":2,"tiles":[],"cash":941}');
            localStorage.setItem(slot + ':cloud-key', 'ab'.repeat(16));
            localStorage.setItem(slot + ':next-link-reminder', String(Date.now() + 86400000));""")
        page.goto(base, wait_until="domcontentloaded")
        page.get_by_role("button", name="Play", exact=True).click()
        dialog = page.locator("dialog[open]")
        dialog.wait_for()
        dialog.get_by_role("heading", name="Link your city", exact=True).wait_for()
        assert dialog.get_by_label("Email", exact=True).is_visible()
        assert dialog.get_by_label("Username", exact=True).input_value() == "returning"
        assert dialog.get_by_role("button", name="Email me a code", exact=True).is_visible()
        assert not dialog.get_by_role("button", name=bypass).count()
        page.keyboard.press("Escape")
        assert dialog.is_visible() and not page.locator("body.city-ready").count()
        assert page.evaluate("JSON.parse(localStorage.getItem('bit-burbs:roster2:returning')).cash") == 941
        assert page.evaluate("localStorage.getItem('bit-burbs:roster2:returning:cloud-key')") == "ab" * 16
    print("Required beta account gate passed on phone and desktop with email ready, paused and offline", flush=True)


def main():
    root = Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(root))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which("google-chrome") or which("chromium"))
        check_email_link_entry(browser, f"http://127.0.0.1:{server.server_port}")
        check_beta_account_entry(browser, f"http://127.0.0.1:{server.server_port}")
        check_placement(browser, f"http://127.0.0.1:{server.server_port}")
        context = browser.new_context(is_mobile=True, has_touch=True, service_workers="block")
        page = context.new_page()
        page.add_init_script("if (location.search === '?demo=full-city') localStorage.clear()")
        page.set_default_timeout(10000)
        page.route("https://**/*", lambda route: route.abort())
        # Stub the account adapter locally. No player credentials or network calls.
        page.route("**/release-account.js*", lambda route: route.fulfill(content_type="text/javascript", body="""
            window.liveCityRelease = async (action, payload) => Response.json(action === 'releaseShop'
              ? {day: 1, resetAt: Date.now() + 86400000, dosh: 12345678 - Number(payload?.offer || 0),
                 claims: payload ? [payload.offer] : [], offers: Array.from({length: 4}, (_, i) =>
                   ({id: String(i), price: i, rewards: i % 2 ? {cash: 3000, restockVouchers: 2} : {cash: 2000}}))}
              : {name: 'fixture', accountRef: 'fixture', wallet: {crateVouchers: 10, dosh: 50},
                 stock: [3,0,0,0,0], listings: [], sales: [], visible: [],
                 assets: new URLSearchParams(location.search).has('city')
                     ? [{id:'fixture-copy', owner:'you', model:'statue', state:'inventory'}] : []});
        """))
        session = context.new_cdp_session(page)
        for width, height, top, side, bottom in MOBILE_VIEWPORTS:
            page.set_viewport_size({"width": width, "height": height})
            session.send("Emulation.setSafeAreaInsetsOverride", {"insets": {
                "top": top, "left": side, "right": side, "bottom": bottom}})
            check_layout(page, f"http://127.0.0.1:{server.server_port}",
                         (width, height), (top, side, bottom))
            print(f"Passed {width} × {height} with top inset {top}", flush=True)
        page.set_viewport_size({"width": 390, "height": 844})
        check_single_taps(page, session, f"http://127.0.0.1:{server.server_port}")
        context.close()
        check_local_reset_labels(browser, f"http://127.0.0.1:{server.server_port}")
        check_crate_buy(browser, f"http://127.0.0.1:{server.server_port}")
        check_crate_start(browser, f"http://127.0.0.1:{server.server_port}")
        browser.close()


if __name__ == "__main__":
    main()
