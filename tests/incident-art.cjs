'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Use an integer raster here so a fractional anchor or a clipped lamp is a
// deterministic failure even when the browser's canvas implementation differs.
const {crop,streetArt}=require('./fixtures/street-atlas.cjs');
const window = {};
const document = {
  createElement(tag) {
    assert.equal(tag, 'canvas');
    return {
      pixels: new Map(), clipped: false,
      getContext(type) {
        assert.equal(type, '2d');
        const canvas = this;
        return {
          clearRect(){},
          drawImage(src,x,y,w,h){
            assert.equal(src,streetArt);
            this.source=crop(x,y,w,h);
          },
          getImageData(){return {data:this.source};},
          fillRect(x, y, w, h) {
            assert([x, y, w, h].every(Number.isInteger));
            if(x<=0||y<=0||x+w>=canvas.width||y+h>=canvas.height)canvas.clipped=true;
            for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++) {
              if(i>=0&&j>=0&&i<canvas.width&&j<canvas.height)
                canvas.pixels.set(j*canvas.width+i, this.fillStyle);
            }
          }
        };
      }
    };
  }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','incident-art.js'),'utf8'), {window,document});
const {sprite,useStreetAtlas} = window.BBIncidentArt;
assert.equal(sprite('police'),null,'no substitute patrol before the street sheet loads');
useStreetAtlas(streetArt);
assert.equal(sprite('unknown'), null);
for(const old of ['crash','civilian'])assert.equal(sprite(old),null,'removed stand-in');
for(const kind of ['police','ambulance','firetruck']){
  for(const night of [false,true]){
    for(const dir of [0,1,2,3]){
      const canvas = sprite(kind,dir,0,night);
      const opposite = sprite(kind,dir^1,0,night);
      assert(canvas.pixels.size>200);
      assert.equal(canvas,sprite(kind,dir+4,10,night));
      assert.equal(sprite(kind,dir,.1,night,false),sprite(kind,dir,.7,night,false));
      for(const [index,colour] of canvas.pixels){
        const x = index%canvas.width, y = Math.floor(index/canvas.width);
        assert(x>0&&x<canvas.width-1&&y>0&&y<canvas.height-1, [kind,dir,x,y,night]);
        assert.equal(opposite.pixels.get(y*canvas.width+canvas.width-1-x),colour);
      }
      assert.notDeepEqual(canvas.pixels,sprite(kind,dir,.25,night).pixels);
    }
  }
}
// The same patrol unit must run its headlights without signalling, then
// activate the lightbar without moving its wheels or mutating the cached frame.
const colours=canvas=>new Set(canvas.pixels.values());
const emissive=['#FF4346','#26ADFF','#FFFFDF'];
const quiet={lights:false};
for(const night of [false,true])for(const dir of [0,1,2,3]){
  const patrol=sprite('police',dir,0,night,true,quiet);
  const unlit=colours(patrol);
  assert(emissive.every(ink=>!unlit.has(ink)));
  if(night)assert(unlit.has(dir<2?'#FFFFDE':'#F55041'));
  const stop=colours(sprite('police',dir,.5,night,true,{...quiet,brake:true}));
  assert(stop.has('#FF6243'));
  if(dir>1)assert(stop.has('#FF572F'));
  assert(emissive.every(ink=>!stop.has(ink)));
  for(const kind of ['police','ambulance','firetruck']){
    const red=colours(sprite(kind,dir,0,night));
    const blue=colours(sprite(kind,dir,.5,night));
    assert(red.has('#FF4346')&&!red.has('#26ADFF'));
    assert(blue.has('#26ADFF')&&!blue.has('#FF4346'));
    const steady=sprite(kind,dir,0,night,false);
    const tread=frame=>[...frame.pixels].filter(([,ink])=>ink===(night?'rgb(25,34,64)':'#1D2430')).map(([k])=>k).sort((a,b)=>a-b);
    const tyre=tread(steady);
    assert(tyre.length>15);
    for(let step=0;step<12;step++){
      const seconds=step/12;
      assert.equal(patrol,sprite('police',dir,seconds,night,true,quiet));
      assert.equal(steady,sprite(kind,dir,seconds,night,false));
      const frame=sprite(kind,dir,seconds,night);
      assert(!frame.clipped,[kind,dir,night,step]);
      assert.deepEqual(tread(frame),tyre);
    }
  }
}
for(const kind of ['fire','smoke']){
  const cells = new Set();
  for(let n=0;n<300;n++)cells.add(sprite(kind,0,n*.05));
  assert.equal(cells.size,kind==='smoke'?24:12);
  assert.notDeepEqual(sprite(kind).pixels,sprite(kind,0,.5).pixels);
}
for(const kind of ['cone','breath','speed','shrub']){
  assert(sprite(kind).pixels.size>5);
}
assert.notDeepEqual(sprite('speed',0).pixels,sprite('speed',1).pixels);
console.log('PASS: emergency vehicle rotations, lamp states, props and looping smoke and flame frames');
