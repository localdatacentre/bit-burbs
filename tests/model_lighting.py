"""Check model pixels against the road ambient tint, including raster-authored structures."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
html = (root / 'index.html').read_text()
models = html[html.index('const parkSizes='):html.index('return {render,nativeSprite};})();') + len('return {render,nativeSprite};})();')]
lighting = html[html.index('function applyEmission('):html.index('function spriteBox(')]

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page()
    page.set_content('<canvas></canvas>')
    page.add_script_tag(path=root / 'road-art.js')
    page.add_script_tag(content=models)
    page.add_script_tag(content='let DARK=0, lightsOn=false;'+lighting)
    result = page.evaluate("""() => {
      const sky=[22,32,74];
      function pixels(canvas){return canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;}
      function check(ok,why){if(!ok)throw new Error(why);}
      let models=0,pavement=0,fixtures=0;
      for(const id of ['fountain','sunhouse','quay','micksBurgers','pinkflats','townhall','schoolCampus']){
        for(let turn=0;turn<4;turn++){
          const sp=SPRK.render(id+(turn?'-turn'+turn:''));
          const day=pixels(sp.img),emission=new Set();
          for(let j=0;j<sp.emission.length;j+=2)emission.add(sp.emission[j]);
          DARK=1;lightsOn=true;
          const night=pixels(spriteImg(sp,false));
          let concrete=0,lit=0,opaque=0;
          for(let i=0;i<day.length;i+=4){
            if(day[i+3]!==255)continue;
            opaque++;
            const rgb=(day[i]<<16)|(day[i+1]<<8)|day[i+2];
            const colour='#'+rgb.toString(16).padStart(6,'0');
            const slab=['concrete','slab','joint'].some(k=>BBStreetArt.materials[k]===colour);
            if(emission.has(i/4)){
              check(!slab,id+' emits pavement at '+i/4);lit++;continue;
            }
            for(let c=0;c<3;c++)check(night[i+c]===Math.round((day[i+c]+sky[c])/2),id+' ambient at '+i/4);
            if(slab)concrete++;
          }
          check(lit>0,id+' lost every light');
          if(id==='sunhouse'||id==='fountain')check(lit<opaque*.04,id+' surfaces tagged as emitting: '+lit+'/'+opaque);
          pavement+=concrete;fixtures+=lit;models++;
        }
      }
      check(pavement>400,'no pavement matches road palette');
      function bitmap(colours){
        const c=document.createElement('canvas');c.width=colours.length;c.height=1;
        const ctx=c.getContext('2d');const f=ctx.createImageData(c.width,1);
        colours.forEach((v,i)=>f.data.set([...v,255],i*4));ctx.putImageData(f,0,0);return c;
      }
      const dayColours=[[174,175,163],[140,150,134]], target=[242,209,147];
      const day=bitmap(dayColours),night=bitmap(dayColours.map((col,i)=>col.map((day,c)=>{
        const ambient=Math.round((day+sky[c])/2);return i?Math.round(ambient+.72*(target[c]-ambient)):ambient;
      })));
      const baked={baked:true,img:day,nightImg:night,w:2,h:1};
      const proc={img:day,w:2,h:1,emission:[1,(target[0]<<16)|(target[1]<<8)|target[2]]};
      for(const on of [false,true])for(const stage of [0,5,10,15,20]){
        DARK=stage/20;lightsOn=on;const a=pixels(spriteImg(baked,false)),b=pixels(spriteImg(proc,false));
        for(let n=0;n<a.length;n++)check(Math.abs(a[n]-b[n])<=(n<4?0:1),'baked light diverges at stage '+stage+', pixel byte '+n);
      }
      return {views:models,pavementPixels:pavement,lightPixels:fixtures};
    }""")
    browser.close()
    print("PASS shared model/road light at day, twilight and night", result)
