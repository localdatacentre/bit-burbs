'use strict';
// Read the game's RGBA atlas directly. A renderer with unrelated replacement
// shapes must fail even if the new models still have 16 distinct headings.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const {crop,streetArt}=require('./fixtures/street-atlas.cjs');
const scene=vm.createContext({BBIncidents:require('../city-incidents.js'),lightsOn:false,streetArt,document:{
  createElement(type){
    assert.equal(type,'canvas');
    const c={getContext:()=>({
      drawImage(src,x,y,w,h,tx,ty,tw,th){
        assert.equal(src,streetArt);
        assert.deepEqual([tx,ty,tw,th],[0,0,w,h]);
        c.data=crop(x,y,w,h);
      },
      getImageData(){return {data:c.data};},
      createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)};},
      putImageData(im,x,y){
        c.data=Buffer.alloc(c.width*c.height*4);
        const raw=Buffer.from(im.data);
        for(let r=0;r<im.height;r++)raw.copy(c.data,((y+r)*c.width+x)*4,r*im.width*4,(r+1)*im.width*4);
      }
    })};
    return c;
  }
}});
const start=html.indexOf('const shadedVehicles=');
vm.runInContext(html.slice(start,html.indexOf('const directions =',start)),scene);
function hasColour(raw,colour){
  for(let i=0;i<raw.length;i+=4)if(raw[i+3]&&raw.readUIntBE(i,3)===colour)return true;
  return false;
}
for(const night of [false,true]){
  scene.lightsOn=night;
  for(const base of [0,16,32,48,64,68,80]){
    const count=base===64||base===68?4:16;
    for(let i=0;i<count;i++){
      const n=base+i,source=crop((n%8)*224,(n>>3)*144,224,144),paints=new Set();
      const variants=base<64?4:1;
      for(let paint=0;paint<variants;paint++){
        const frame=(brake=false,pose)=>scene.vehicleFrame(n,night?20:0,brake,paint,pose);
        const c=frame();
        assert.deepEqual([c.width,c.height],[224,144]);
        assert.equal(c,frame(),'cached cell');
        paints.add(c.data.toString('base64'));
        for(let j=3;j<source.length;j+=4){
          if(c.data[j]!==source[j])assert.fail('atlas mask changed in frame '+n);
          if(!night&&source[j]&&[0x4d6974,0x71909b,0xa2a5a1,0x293039,0x475255,0x465253].includes(source.readUIntBE(j-3,3)))
            assert.equal(c.data.readUIntBE(j-3,3),source.readUIntBE(j-3,3),'preserve windows, wheels and trim');
        }
        if(base>=64&&!night)assert.deepEqual(c.data,source,'preserve original public transport');
        if(i%(count/4)!==0)continue;
        if(i>=count/2)assert(hasColour(frame(true).data,0xff6243),'brake lights '+n);
        else if(night)assert(hasColour(c.data,0xffffde),'headlights '+n);
        if(base<64){
          for(const pose of [{damage:1},{damage:2},{signal:3},{steer:-1,signal:1},{steer:1,signal:2}]){
            const variant=frame(false,pose);
            assert(!variant.data.equals(c.data),'pose '+n+' '+JSON.stringify(pose));
            if(pose.signal)assert(hasColour(variant.data,0xffbb2c),'turn signal '+n);
            assert.equal(variant,frame(false,pose));
          }
        }
        assert.equal(c,frame(),'pose must not replace the original');
      }
      assert.equal(paints.size,variants);
    }
  }
}
console.log('PASS: atlas silhouettes, all headings, four paints per car, lights, damage and cache isolation');
