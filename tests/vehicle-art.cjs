'use strict';
// Rasterise the same integer spans as the canvas. All lamp, trim and tyre
// pixels must fit the cached image, even half-way round a turn.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');
const renderer=html.slice(html.indexOf('const shadedVehicles='),html.indexOf('const directions =',html.indexOf('const shadedVehicles=')));
const scene=vm.createContext({BBIncidents:require('../city-incidents.js'),lightsOn:false,document:{
  createElement(type){
    assert.equal(type,'canvas');
    const canvas={pixels:new Map(),getContext:()=>({
      fillRect(x,y,w,h){
        assert([x,y,w,h].every(Number.isInteger));
        assert(x>=0&&y>=0&&x+w<=canvas.width&&y+h<=canvas.height,[x,y,w,h]);
        for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)canvas.pixels.set(j*canvas.width+i,this.fillStyle);
      }
    })};
    return canvas;
  }
}});
vm.runInContext(renderer,scene);
for(const night of [false,true]){
  scene.lightsOn=night;
  const frame=(index,brake)=>scene.vehicleFrame(index,night?20:0,brake);
  for(const base of [0,16,32,48,64,68,80]){
    const count=base===64||base===68?4:16,orientations=new Set();
    for(let i=0;i<count;i++){
      const c=frame(base+i);
      assert.equal(c,frame(base+i),'raster should be cached');
      assert(c.pixels.size>150,'empty sprite');
      orientations.add(JSON.stringify([...c.pixels].sort(([a],[b])=>a-b)));
      const rear=i===count/2||i===3*count/4;
      if(rear){
        const stop=frame(base+i,true);
        assert.notEqual(c,stop);
        assert([...stop.pixels.values()].includes('rgb(255,98,67)'),'brake lights');
        assert.equal(c,frame(base+i,false),'braking must not mutate a moving car');
      }
      if(night&&(i===0||i===count/4))assert([...c.pixels.values()].includes('rgb(255,255,222)'),'headlights');
    }
    assert.equal(orientations.size,count,'each turn should be distinct');
  }
}
console.log('PASS pixel bounds, rotations, brake and headlight caches for all road vehicles');
for(const night of [false,true]){
 scene.lightsOn=night;
 const paints=new Set();
 for(const base of [0,16,32,48])for(let finish=0;finish<4;finish++){
   const pose=(dir,motion)=>scene.vehicleFrame(base+dir*4,night?20:0,true,finish,motion);
   paints.add(JSON.stringify([...pose(0).pixels]));
   for(let dir=0;dir<4;dir++){
     const normal=pose(dir);
     for(const motion of [{damage:1},{damage:2},{signal:3},{steer:-1,signal:1},{steer:1,signal:2}]){
       const variant=pose(dir,motion);
       assert.notDeepEqual(variant.pixels,normal.pixels);
       assert.equal(variant,pose(dir,motion));
     }
     assert.equal(normal,pose(dir));
   }
 }
 assert.equal(paints.size,16);
}
