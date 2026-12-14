"""Check the parked patrol against the actual city pixels, then exercise the event camera."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from mobile_safe_area import QuietHandler


# Inject test access into the local demo only. No production debug interface or
# replacement drawing functions. The tree diagonally behind the parked car was
# previously painting its grass over the bonnet.
FIXTURE = """
if(testCity) window.testPatrolView = {
  setup() {
    pauseCityFrames();
    S.tiles.fill(null);
    traffic.length=buses.length=walkers.length=wildlife.length=nativePlots.length=0;
    nativeRowStart.fill(0);
    const x=MID-2, y=MID+2;
    for(let i=-10;i<=11;i++)setTile(x+i,y,newTile('road'));
    setTile(x,y-1,newTile('tree'));
    setTile(x-1,y-1,newTile('flowers'));
    setTile(x+1,y-1,newTile('flowers'));
    // As in the review clip, a planted opposite verge keeps lamp poles out of view.
    setTile(x,y+1,newTile('flowers'));
    visitor.reset();derive();streetNetwork=null;walkingGraph=null;
    rebuildFootpaths();bucketWalkerTraffic();visitor.reset();
    DARK=0;lightsOn=false;ROT=0;V.z=4;
    incidentDirector.reset();nextCar=500;
    const opts={...incidentOptions(), random:()=>.93, visible:a=>a===x+.5};
    if(!incidentDirector.start('speed',streetMap(),opts))throw Error('No patrol');
    for(let n=0;n<630;n++)updateIncidents(1/60);
    const scene=incidentDirector.current();
    if(scene?.phase!=='watch'||scene.dir!==0||patrolCam)throw Error('Unexpected patrol');
    centerOn(scene.x,scene.y);
    this.draw();
    const car=incidentDirector.objects().find(v=>v.kind==='police');
    const sp=BBIncidentArt.sprite(car.kind,car.dir,car.time,false,true,car);
    const w=sp.width*V.z/2,h=sp.height*V.z/2;
    const p=P(car.x,car.y);
    return this.compare(sp,p.x-w/2,p.y-h/2,w,h);
  },
  draw() {
    // Match the integer camera used inside render at DPR 1.
    V.cx=Math.round(V.cx/2)*2;V.cy=Math.round(V.cy/2)*2;
    render();
  },
  compare(sp,x,y,w,h,rows=h) {
    const ref=document.createElement('canvas');
    ref.width=w;ref.height=h;
    const g=ref.getContext('2d');
    g.imageSmoothingEnabled=false;
    g.drawImage(sp,0,0,w,h);
    const actual=lowCtx.getImageData(Math.round(x),Math.round(y),w,rows).data;
    const expected=g.getImageData(0,0,w,rows).data;
    let opaque=0,lost=0;
    for(let i=0;i<expected.length;i+=4){
      if(expected[i+3]!==255)continue;
      opaque++;
      if([0,1,2].some(k=>Math.abs(expected[i+k]-actual[i+k])>1))lost++;
    }
    return {opaque,lost};
  },
  advance() {
    updateIncidents(1/60);
    updateCars(1/60,incidentDirector.current().time,incidentDirector.blockers(),incidentDirector.patrol());
  },
  chase() {
    // One ordinary sedan travels through the live check and is pulled over.
    const road=streetMap().roads.get((MID+2)*N+(MID-2)-4);
    const seg=carSegment(road,0,0);
    traffic.push({...seg.point(.5),seg,travel:.5,speed:.75,cruise:.75,half:.36,
                  alpha:1,frames:16,base:0,finish:0});
    for(let n=0;n<1800;n++){
      this.advance();
      if(incidentDirector.objects().some(v=>v.tablet==='tablet'))return;
    }
    throw Error('No tablet at traffic stop');
  },
  follow(rotation,tablet) {
    ROT=rotation;
    for(let n=0;n<(tablet?30:90);n++)this.advance();
    this.draw();
    const o=incidentDirector.objects().find(v=>v.role==='officer');
    const gear=tablet?o.tablet:o.radar;
    if(!gear)throw Error('No handheld device');
    const pose=['right','left','left','right'][(o.dir+ROT)%4];
    const sp=BBPlace.streetFrame(o.role,pose,3,false,gear,o.reading);
    const p=P(o.x,o.y),h=Math.round(13*V.z),w=Math.round(h*sp.width/sp.height);
    const visible=p.x>w/2&&p.x<W-w/2&&p.y>hudBottom+h&&p.y<H;
    // Include all of the handheld and the officer's hands. Foreground
    // shrubs may legitimately cover the last four rows at the shoes.
    const stats=this.compare(sp,p.x-w/2,p.y-h*23/24,w,h,Math.round(h*20/24));
    return {following:!!patrolCam,zoom:V.z,visible,...stats};
  },
  stopped() {
    this.advance();
    return !patrolCam&&V.z<=maxZoom;
  }
};
"""


def check_patrol(page, base, root):
    page.set_default_timeout(12000)
    page.route("https://**/*", lambda route: route.abort())
    html = (root / "index.html").read_text(encoding="utf-8")
    marker = "if(testCity){V.z=.65;"
    assert html.count(marker) == 1
    demo = base + "/?demo=full-city"
    page.route(demo, lambda route: route.fulfill(
        body=html.replace(marker, FIXTURE + marker), content_type="text/html"))
    page.goto(demo, timeout=60000)
    page.wait_for_selector("body.city-ready", state="attached")
    result = page.evaluate("testPatrolView.setup()")
    assert result["opaque"] > 2000 and result["lost"] <= 4, result
    page.locator("#cityEvent").tap()
    for tablet in (False, True):
        if tablet:
            page.evaluate("testPatrolView.chase()")
        for rotation in range(4):
            focus = page.evaluate("args => testPatrolView.follow(...args)", [rotation, tablet])
            assert focus["following"] and focus["zoom"] > 4 and focus["visible"], (rotation, focus)
            assert focus["opaque"] > 1000 and focus["lost"] <= 4, (rotation, tablet, focus)
    page.mouse.move(190, 420)
    page.mouse.down()
    assert page.evaluate("testPatrolView.stopped()")
    page.mouse.up()


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    handler = partial(QuietHandler, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which("google-chrome") or which("chromium"))
        page = browser.new_page(is_mobile=True, has_touch=True, service_workers="block",
                                viewport={"width": 390, "height": 844}, device_scale_factor=1)
        check_patrol(page, f"http://127.0.0.1:{server.server_port}", root)
        browser.close()
    print("PASS: patrol bonnet, speed camera and tablet close-ups, all rotations and pan override")
