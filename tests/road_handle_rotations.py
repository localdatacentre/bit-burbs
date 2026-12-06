"""Touch-test the visible direction of each road handle and the tiles it actually lays."""
from math import hypot
from playwright.sync_api import expect


def check_handle_rotations(browser, base):
    directions = [(1,0),(0,1),(-1,0),(0,-1)]
    for rotation in range(4):
        ctx = browser.new_context(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True,
                                  service_workers="block")
        page = ctx.new_page()
        page.set_default_timeout(7000)
        page.route("https://**/*",lambda route:route.abort())
        page.goto(base+"/?demo=full-city",wait_until="domcontentloaded")
        page.locator("body.city-ready").wait_for()
        page.add_init_script("""(() => {
          const k='bit-burbs-full-test-city-v1',s=JSON.parse(localStorage.getItem(k)),m=Math.sqrt(s.tiles.length)/2;
          s.tiles.fill(null);s.tiles[(m+6)*m*2+m+2]={id:'house'};s.cash=10000;
          s.storedBuildings=[];s.bagPopupPending=0;localStorage.setItem(k,JSON.stringify(s));
        })()""")
        page.reload(wait_until="domcontentloaded")
        page.locator("body.city-ready").wait_for()
        for _ in range(rotation):
            page.locator("#turnView").tap()
        def start_road():
            page.get_by_role("button",name="Build",exact=True).tap()
            page.locator('#sheetBody [data-tab="transport"]').tap()
            page.locator('#sheetBody button[data-road-style="street"]').tap()
        start_road()
        cx,cy=page.evaluate("""[innerWidth/2,(document.querySelector('#hud').getBoundingClientRect().bottom+
          document.querySelector('#nav').getBoundingClientRect().top)/2]""")
        def point(i,j):
            vx,vy=i+.5,j+.5
            for _ in range(rotation):
                vx,vy=-vy,vx
            return cx+(vx-vy)*32*.65,cy+(vx+vy)*16*.65
        session=ctx.new_cdp_session(page)
        def swipe(start,end):
            for kind,p in [('touchStart',start),('touchMove',end),('touchEnd',None)]:
                session.send("Input.dispatchTouchEvent",{"type":kind,"touchPoints":[{"x":p[0],"y":p[1],"id":0}] if p else []})
        def count(n):
            page.wait_for_function("""n=>JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1')).tiles
                .filter(t=>t?.id==='road').length===n""",arg=n,timeout=5000)
        def tile(i,j):
            return page.evaluate("""([x,y])=>{const s=JSON.parse(localStorage.getItem('bit-burbs-full-test-city-v1')),
            m=Math.sqrt(s.tiles.length)/2;return s.tiles[(m+3+y)*m*2+m+x]?.id;}""",[i,j])
        def control(d):
            return page.locator(f'#roadHandles button[data-direction="{d}"]')
        def arrow(d):
            return control(d).evaluate("""b=>{const matrix=b.querySelector('path').getScreenCTM(),
              xy=(x)=>{let p=new DOMPoint(x,0).matrixTransform(matrix);return [p.x,p.y]},middle=xy(13);
              return {tail:xy(0),tip:xy(25),middle,hit:document.elementFromPoint(...middle)?.closest('button')===b};}""")

        swipe(point(-1,0),point(0,0));count(2)
        expect(page.locator('#roadHandles button:visible')).to_have_count(3)
        expect(control(2)).to_be_hidden()
        centre=point(0,0)
        for d in [0,1,3]:
            a=arrow(d);end=point(*directions[d])
            dx,dy=end[0]-centre[0],end[1]-centre[1]
            ax,ay=a['tip'][0]-a['tail'][0],a['tip'][1]-a['tail'][1]
            assert (ax*dx+ay*dy)/(hypot(ax,ay)*hypot(dx,dy))>.998,(rotation,d,a)
            assert hypot(a['tail'][0]-centre[0]-dx/2,a['tail'][1]-centre[1]-dy/2)<2,(rotation,d,a,centre,end)
            assert a['hit'],(rotation,d,a)
            assert control(d).bounding_box()['width']>=44
        # Drag a side handle out by two more tiles (one initial step, then two extra).
        a=arrow(1)['middle'];adj=point(0,1)
        swipe(a,(a[0]+2*(adj[0]-centre[0]),a[1]+2*(adj[1]-centre[1])))
        count(5);assert tile(0,3)=='road'
        # Turn again by tapping the drawn arrow itself. A house prevents the next straight step.
        expect(control(0)).to_be_visible()
        page.touchscreen.tap(*arrow(0)['middle']);count(6)
        assert tile(1,3)=='road' and tile(2,3)=='house'
        expect(control(0)).to_be_hidden();expect(control(2)).to_be_hidden()
        # The remaining inward turn would make a solid 2×2 road square.
        expect(control(3)).to_be_hidden()
        expect(page.locator('#roadHandles button:visible')).to_have_count(1)
        # Pulling an arrow backwards cannot place a road at its outward target.
        a=arrow(1)['middle']
        swipe(a,(a[0]-2*(adj[0]-centre[0]),a[1]-2*(adj[1]-centre[1])))
        assert tile(1,4) is None
        # Right advances from the endpoint along the same screen-space diagonal in every rotation.
        page.locator('#game').focus()
        for _ in range(4):
            page.keyboard.press('ArrowRight')
        page.keyboard.press('Enter')
        count(7)
        vx,vy=directions[(-rotation)%4]
        assert tile(1+4*vx,3+4*vy)=='road',(rotation,vx,vy)
        # At the overview zoom the visual stays on the adjacent plot while each touch area keeps its size.
        page.evaluate("for(let i=0;i<8;i++)document.querySelector('#zout').click()")
        page.wait_for_function("document.querySelector('.road-origin polygon').getBBox().width<9.7")
        zoomed=page.locator('.road-origin polygon').evaluate("""p=>{let pts=Array.from(p.points);
          return {x:pts.reduce((s,t)=>s+t.x,0)/4,y:pts.reduce((s,t)=>s+t.y,0)/4,z:p.getBBox().width/64};}""")
        for d in range(4):
            if not control(d).is_visible():
                continue
            geometry=arrow(d)
            sx=(geometry['tip'][0]-zoomed['x'])/(32*zoomed['z'])
            sy=(geometry['tip'][1]-zoomed['y'])/(16*zoomed['z'])
            vx,vy=(sx+sy)/2,(sy-sx)/2
            for _ in range(rotation):
                vx,vy=vy,-vx
            dx,dy=directions[d]
            assert abs(vx-dx)<.5 and abs(vy-dy)<.5,(rotation,d,zoomed,geometry)
            assert geometry['hit'] and control(d).bounding_box()['height']>=44
        ctx.close()
    print("Passed tile-anchored arrows, touch tap/drag/reverse and keyboard continuation in all four rotations.",flush=True)
