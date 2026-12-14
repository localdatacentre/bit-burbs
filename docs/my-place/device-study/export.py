"""Run with Python 3 and Playwright Chromium to export this review set."""
import base64
import os
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def render(page):
    page.add_script_tag(path=str(ROOT / 'my-place.js'))
    page.add_script_tag(path=str(HERE / 'equipment.js'))
    face = (ROOT / 'fonts/silkscreen-700.woff2').read_bytes()
    page.evaluate("""async data=>{
        const font=new FontFace('BB','url(data:font/woff2;base64,'+data+')');
        document.fonts.add(await font.load());
    }""", base64.b64encode(face).decode())
    return page.evaluate("""()=>{
      const board=document.createElement('canvas'),g=board.getContext('2d');
      board.width=864; board.height=1680;g.imageSmoothingEnabled=false;
      const ink='#12283e',mint='#8ce6cb',white='#fff9e7',blue='#abcff6';
      const fill=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
      function label(s,x,y,sz,c,align='left'){
        g.fillStyle=c;g.font=sz+'px BB';g.textAlign=align;g.fillText(s,x,y);
      }
      const files={},save=(name,c)=>{files[name+'.png']=c.toDataURL().split(',')[1]};
      function check(el,other,kind){
        const {width:w,height:h}=el,read=c=>c.getContext('2d').getImageData(0,0,w,h).data;
        const pix=read(el),flipped=other&&read(other),occupied=new Set();
        for(let y=0;y<h;y++)for(let x=0;x<w;x++){
          const idx=(y*w+x)*4;
          if(flipped){
            for(let j=0;j<4;j++)if(pix[idx+j]!==flipped[4*(y*w+w-1-x)+j])
              throw Error('pose is not mirrored');
          }else if(pix[idx+3]){
            if(pix[idx+3]!==255)throw Error('non-pixel edge');
            if(kind==='tablet'&&(pix[idx]!==pix[idx+1]||pix[idx+1]!==pix[idx+2]))
              throw Error('colour on a neutral tablet back');
            occupied.add(y*w+x);
          }
        }
        if(other)return;
        for(let y=0;y<h;y++){
          const line=Array.from({length:w},(_,x)=>occupied.has(y*w+x)?'X':' ').join('').trim();
          if(line.includes(' '))throw Error('gap in '+kind);
          if(kind==='radar'&&line.length>0&&line.length<w/2-3)
            throw Error('narrow projection on meter');
        }
        const pending=[occupied.keys().next().value];
        while(pending.length){
          const p=pending.pop();
          if(!occupied.delete(p))continue;
          if(p%w>0)pending.push(p-1);
          if(p%w<w-1)pending.push(p+1);
          pending.push(p-w,p+w);
        }
        if(occupied.size)throw Error('detached pixels on prop');
      }
      for(const [j,kind] of ['radar','tablet'].entries()){
        const base=j*840,accent=j?blue:mint;
        fill(0,base,864,72,ink);
        label(j?'iPad':'Radar',36,base+48,34,accent);
        label('In hand',660,base+47,28,white,'center');
        for(let i=0;i<3;i++){
          const id=(j?'T':'R')+(i+1),y=base+72+256*i;
          const item=BBDeviceStudy[kind](i),right=BBDeviceStudy.held(kind,i),left=BBDeviceStudy.held(kind,i,'left');
          check(item,null,kind);check(right,left);
          save(id,item);save('held/'+id+'-right',right);save('held/'+id+'-left',left);
          fill(0,y,456,256,j?'#e1edf6':'#ddf1eb');
          fill(456,y,408,256,'#fcf5e4');
          if(i)fill(0,y,864,3,'#c8d7d6');
          fill(33,y+104,77,48,ink);
          label(id,72,y+139,31,accent,'center');
          g.drawImage(item,146,y+128-item.height*5,item.width*10,item.height*10);
          g.drawImage(right,546,y+18,right.width*3,right.height*3);
        }
      }
      save('choose',board);
      return files;
    }""")


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        files = render(browser.new_page())
        browser.close()
    with ZipFile(HERE / 'Bit-Burbs-devices.zip', 'w') as archive:
        for name, data in sorted(files.items()):
            raw = base64.b64decode(data)
            if not name.startswith('held/'):
                (HERE / name).write_bytes(raw)
            archive.writestr(ZipInfo(name), raw, compress_type=ZIP_DEFLATED)
        archive.writestr(ZipInfo('equipment.js'), (HERE / 'equipment.js').read_bytes(),
                         compress_type=ZIP_DEFLATED)
    print('Checked 6 standalone sprites and 12 held poses.')
