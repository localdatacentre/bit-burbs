'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Use an integer raster here so a fractional anchor or a clipped lamp is a
// deterministic failure even when the browser's canvas implementation differs.
const window = {};
const document = {
  createElement(tag) {
    assert.equal(tag, 'canvas');
    return {
      pixels: new Map(),
      getContext(type) {
        assert.equal(type, '2d');
        const canvas = this;
        return {
          fillRect(x, y, w, h) {
            assert([x, y, w, h].every(Number.isInteger));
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
const {sprite} = window.BBIncidentArt;
assert.equal(sprite('unknown'), null);
for(const kind of ['police','ambulance','firetruck','civilian','crash']){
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
      if(kind!=='civilian')assert.notDeepEqual(canvas.pixels,sprite(kind,dir,.25,night).pixels);
    }
  }
}
for(const kind of ['fire','smoke']){
  const cells = new Set();
  for(let n=0;n<300;n++)cells.add(sprite(kind,0,n*.05));
  assert.equal(cells.size,kind==='smoke'?24:12);
  assert.notDeepEqual(sprite(kind).pixels,sprite(kind,0,.5).pixels);
}
for(const kind of ['cone','breath','speed']){
  assert(sprite(kind).pixels.size>5);
}
assert.notDeepEqual(sprite('speed',0).pixels,sprite('speed',1).pixels);
console.log('PASS: emergency vehicle rotations, lamp states, props and looping smoke and flame frames');
