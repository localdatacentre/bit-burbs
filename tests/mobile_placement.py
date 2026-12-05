"""Exercise the city canvas and placement controls with real touch input."""
import re

from playwright.sync_api import expect


def check_placement(browser, base):
    context = browser.new_context(viewport={"width": 428, "height": 926},
                                  is_mobile=True, has_touch=True, service_workers="block")
    page = context.new_page()
    page.on("pageerror", lambda error: print(f"Placement page error: {error}", flush=True))
    page.set_default_timeout(10000)
    page.route("https://**/*", lambda route: route.abort())
    page.goto(base + "/?demo=full-city", wait_until="domcontentloaded")
    page.locator("body.city-ready").wait_for()
    # Start from the game's normal demo schema, clearing the map before reload.
    page.add_init_script("""(() => {
        if (window.top !== window || location.search !== '?demo=full-city') return;
        const slot = 'bit-burbs-full-test-city-v1';
        const city = JSON.parse(localStorage.getItem(slot));
        if (!city) return;
        city.tiles.fill(null);
        Object.assign(city, {cash: 20000, xp: 0, storedBuildings: [], bagPopupPending: 0});
        localStorage.setItem(slot, JSON.stringify(city));
    })()""")
    page.reload(wait_until="domcontentloaded")
    page.locator("body.city-ready").wait_for()
    page.evaluate("document.fonts.ready")
    session = context.new_cdp_session(page)

    def snapshot(fresh=False):
        if fresh:
            # The fixture has no income sources. Observe a normal autosave
            # completed after the action without changing focus or visibility.
            stamp = page.evaluate("Date.now()")
            page.wait_for_function("""stamp =>
                JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1')).saved > stamp""",
                                   arg=stamp, polling=100, timeout=20000)
        return page.evaluate("""() => {
            const city = JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1'));
            const side = Math.sqrt(city.tiles.length);
            const plots = city.tiles.flatMap((tile, n) => tile && tile.id !== '_occ'
                ? [[n % side, Math.floor(n / side), tile.id, tile.purchaseCoins]] : []);
            return {cash: city.cash, plots, mid: side / 2};
        }""")

    def purchased(plot, cash):
        page.wait_for_function("""([plot, cash]) => {
            const city = JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1'));
            const [i, j, model, price] = plot;
            const tile = city.tiles[j * Math.sqrt(city.tiles.length) + i];
            return tile?.id === model && tile.purchaseCoins === price && city.cash === cash;
        }""", arg=[plot, cash], polling=100, timeout=20000)
        return snapshot()

    # The full-city demo opens at (mid, mid+3), zoom 0.65. Aim for tile centres.
    centre = page.evaluate("""() => [
        document.querySelector('#game').getBoundingClientRect().width / 2,
        (document.querySelector('#hud').getBoundingClientRect().bottom +
         document.querySelector('#nav').getBoundingClientRect().top) / 2
    ]""")
    camera_x = camera_y = 0

    def point(i, j):
        return (centre[0] + camera_x + (i-j) * 32 * .65,
                centre[1] + camera_y + (i+j+1) * 16 * .65)

    def touch(kind, *points):
        session.send("Input.dispatchTouchEvent", {
            "type": kind, "touchPoints": [
                {"id": index, "x": p[0], "y": p[1]} for index, p in enumerate(points)
            ]})

    def tap(*position):
        # Use the same Chromium input source as dragging and pinching. A real
        # finger stays on the control across at least one displayed frame.
        touch("touchStart", position)
        page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
        touch("touchEnd")

    def tap_control(locator):
        locator.tap(trial=True)
        bounds = locator.bounding_box()
        tap(bounds["x"] + bounds["width"]/2, bounds["y"] + bounds["height"]/2)

    def drag(start, end):
        touch("touchStart", start)
        touch("touchMove", end)
        touch("touchEnd")

    def choose(model, road_style="street"):
        button = page.locator(f'#sheetBody [data-act="choose"][data-id="{model}"]')
        if model == "road":
            button = page.locator(
                f'#sheetBody button[data-act="choose"][data-id="road"][data-road-style="{road_style}"]')
        label = button.locator(".price").inner_text()
        price = 0 if label.strip().lower() == "free" else int(re.sub(r"[^0-9]", "", label))
        tap_control(button)
        return price

    def card(action):
        return page.locator(f'#card [data-act="{action}"]')

    def confirm(action, finished, repeat_at=None):
        page.evaluate("""() => {
            window.placementEvents = [];
            let pressed;
            const label = el => el?.closest('[data-act]')?.dataset.act || el?.id || el?.tagName;
            for (const name of ['pointerdown', 'touchstart', 'pointerup', 'pointercancel',
                                'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click']) {
                document.addEventListener(name, e => {
                    if (name === 'pointerdown') pressed = e.target;
                    const touch = e.changedTouches?.[0] || e;
                    const hit = document.elementFromPoint(touch.clientX, touch.clientY);
                    const info = {name, target: label(e.target), hit: label(hit), same: e.target === pressed,
                                  x: touch.clientX, y: touch.clientY, cancelable: e.cancelable};
                    window.placementEvents.push(info);
                    setTimeout(() => Object.assign(info, {
                        prevented: e.defaultPrevented, connected: e.target.isConnected
                    }), 0);
                }, {once: true, capture: true});
            }
        }""")
        tap_control(card(action))
        try:
            finished()
        except AssertionError:
            print("Placement confirmation:", page.evaluate("""() => ({
                events: window.placementEvents, hudCoins: document.querySelector('#cash').textContent,
                card: document.querySelector('#card').innerText, toast: document.querySelector('#toast').innerText,
                overlays: [...document.querySelectorAll('#modal.show,dialog[open],#sheet.open,#mg.show')]
                    .map(el => [el.id, el.innerText.slice(0, 150)])
            })"""), "save:", snapshot(), flush=True)
            raise
        if repeat_at:
            tap(*repeat_at)

    original = snapshot()
    mid = original["mid"]
    assert original["plots"] == [], original
    anchor, moved = point(-4, -4), point(-2, -4)
    tap(*anchor)
    tap_control(card("buildHere"))
    house_cost = choose("house")
    expect(card("confirmPlace")).to_be_enabled()
    assert snapshot() == original, "Choosing a building on a selected plot spent coins"
    tap_control(card("cancelPlace"))
    assert snapshot(fresh=True) == original

    if card("closeCard").is_visible():
        tap_control(card("closeCard"))
    tap_control(page.get_by_role("button", name="Build", exact=True))
    choose("house")
    expect(card("confirmPlace")).to_be_disabled()
    tap(*anchor)
    expect(card("confirmPlace")).to_be_enabled()
    drag(anchor, moved)
    assert snapshot() == original
    confirm("confirmPlace", lambda: expect(page.locator("#card h2")).to_have_text("Modern House"))
    house = [mid-2, mid+3-4, "house", house_cost]
    after_house = purchased(house, original["cash"] - house_cost)
    assert after_house["plots"] == [house], after_house
    assert after_house["cash"] == original["cash"] - house_cost, after_house
    # A newly built home shows its name before the simulation fills in the
    # property details. That layout moves the Close button up on the screen.
    expect(card("manageProperty")).to_be_visible()
    confirm("closeCard", lambda: expect(page.locator("#nav [data-open=build]")).to_be_visible())

    tap_control(page.get_by_role("button", name="Build", exact=True))
    tap_control(page.locator('#sheetBody [data-tab="transport"]'))
    road_cost = choose("road")
    build = card("confirmRoad")
    expect(build).to_be_disabled()

    def positions():
        return {(p[0]-mid,p[1]-mid-3) for p in snapshot()["plots"] if p[2]=="road"}

    cash = after_house["cash"]
    def road_count(n):
        page.wait_for_function("""n => JSON.parse(localStorage.getItem(
            'bit-burbs-full-test-city-v1')).tiles.filter(t=>t?.id==='road').length===n""",arg=n)

    # Lock the first world axis and keep it while the finger sweeps diagonally.
    # The house stops the segment; releasing cannot draw through or past it.
    touch("touchStart", point(-5,-4))
    touch("touchMove", point(-4,-4))
    touch("touchMove", point(0,-2))
    expect(page.locator("#card")).to_contain_text("Path blocked")
    assert snapshot()==after_house
    touch("touchEnd")
    road_count(3)
    assert positions()=={(-5,-4),(-4,-4),(-3,-4)}
    assert snapshot()["cash"]==cash
    handles=page.locator("#roadHandles button:visible")
    expect(handles).to_have_count(3)

    # Extend left from the endpoint using its control, then continue backwards
    # on the other grid axis using a fresh start away from the handles.
    tap_control(page.locator('#roadHandles button[data-direction="1"]'))
    road_count(4)
    assert (-3,-3) in positions()
    drag(point(3,1), point(0,1))
    road_count(8)
    assert {(3,1),(2,1),(1,1),(0,1)} <= positions()
    before_cancel=snapshot()
    # A browser may coalesce all movement into the final release. No preview
    # was drawn for that swipe, so it must not introduce a row on pointerup.
    a,b=point(-7,1),point(-7,3)
    session.send("Input.dispatchMouseEvent",{"type":"mousePressed","button":"left","buttons":1,"x":a[0],"y":a[1]})
    session.send("Input.dispatchMouseEvent",{"type":"mouseReleased","button":"left","buttons":0,"x":b[0],"y":b[1]})
    assert snapshot(fresh=True)==before_cancel
    touch("touchStart",point(-7,1))
    touch("touchMove",point(-7,3))
    touch("touchCancel")
    assert snapshot(fresh=True)==before_cancel
    # A second touch cancels the provisional row before camera pinch takes over.
    a,b=point(-6,1),point(-3,1)
    touch("touchStart",a)
    touch("touchMove",(a[0]+25,a[1]+12.5))
    touch("touchStart",(a[0]+25,a[1]+12.5),b)
    touch("touchEnd")
    assert snapshot(fresh=True)==before_cancel
    tap_control(card("donePlace"))

    # A short placement remains available without any drag. Repaint a street
    # from the touch UI without changing the wallet or number of roads.
    tap_control(page.get_by_role("button",name="Build",exact=True))
    tap_control(page.locator('#sheetBody [data-tab="transport"]'))
    assert page.locator('#sheetBody button[data-road-style]').count()==4
    assert choose("road","avenue")==0
    tap(*point(1,1))
    expect(build).to_have_text("Change style · Free")
    tap_control(build)
    index=(mid+3+1)*(mid*2)+mid+1
    page.wait_for_function("""index => JSON.parse(localStorage.getItem(
        'bit-burbs-full-test-city-v1')).tiles[index]?.roadStyle==='avenue'""",arg=index)
    assert snapshot()==before_cancel
    tap_control(card("donePlace"))
    context.close()
    print("Passed mobile building placement, axis-locked road runs, arrows, collisions, pinch cancellation and repaint",flush=True)
    check_mouse_roads(browser,base)


def check_mouse_roads(browser, base):
    """Mouse drags follow the same world axes, and handles work from the keyboard."""
    context=browser.new_context(viewport={"width":1100,"height":760},service_workers="block")
    page=context.new_page()
    page.route("https://**/*",lambda route:route.abort())
    page.goto(base+"/?demo=full-city",wait_until="domcontentloaded")
    page.locator("body.city-ready").wait_for()
    page.wait_for_function("localStorage.getItem('bit-burbs-full-test-city-v1')")
    page.add_init_script("""(() => {
        const key='bit-burbs-full-test-city-v1',s=JSON.parse(localStorage.getItem(key));
        if(!s)return; s.tiles.fill(null); s.cash=0; s.storedBuildings=[];
        localStorage.setItem(key,JSON.stringify(s));
    })()""")
    page.reload(wait_until="domcontentloaded");page.locator("body.city-ready").wait_for()
    cx,cy=page.evaluate("""[innerWidth / 2, (document.querySelector('#hud').getBoundingClientRect().bottom+
      document.querySelector('#nav').getBoundingClientRect().top)/2]""")
    def pt(i,j):
        return cx+(i-j)*32*.65,cy+(i+j+1)*16*.65
    def style(key):
        page.get_by_role("button",name="Build",exact=True).click()
        page.locator('#sheetBody [data-tab="transport"]').click()
        page.locator(f'#sheetBody button[data-road-style="{key}"]').click()
    def layout():
        return page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1')),n=Math.sqrt(s.tiles.length);
          return s.tiles.flatMap((t,k)=>t?.id==='road'?[[k%n-n/2,Math.floor(k/n)-n/2-3,t.roadStyle||'street']]:[]);
        }""")
    def count(n):
        page.wait_for_function("""n=>JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1')).tiles
          .filter(t=>t?.id==='road').length===n""",arg=n)
    done=page.locator('#card [data-act="donePlace"]')
    style('street')
    page.mouse.move(*pt(-5,-5));page.mouse.down()
    page.mouse.move(*pt(-5,-3));page.mouse.move(*pt(-2,-1));page.mouse.up()
    count(5)
    assert layout()==[[-5,j,'street'] for j in range(-5,0)]
    handle=page.locator('#roadHandles button[data-direction="0"]')
    expect(handle).to_be_visible()
    handle.focus();handle.press('Enter')
    count(6)
    done.click()
    style('lane')
    page.mouse.move(*pt(-8,-3));page.mouse.down();page.mouse.move(*pt(-3,-3));page.mouse.up()
    count(11)
    assert [-5,-3,'street'] in layout()
    assert all([x,-3,'lane'] in layout() for x in [-8,-7,-6,-4,-3])
    done.click()
    style('roundabout')
    page.mouse.click(*pt(2,1))
    button=page.locator('#card [data-act="confirmRoad"]')
    expect(button).to_have_text('Place roundabout · Free')
    button.click();count(20)
    assert sum(1 for row in layout() if row[2]=='roundabout')==9
    context.close()
    print("Passed desktop straight-line dragging, mixed-road preservation, keyboard continuation and 3×3 placement",flush=True)
