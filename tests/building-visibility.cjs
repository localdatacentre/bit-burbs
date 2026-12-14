'use strict';
// Breebob's water tower was hidden behind a power plant, and a Play Time
// Pack Up ball was drawn on top of a skyscraper it sat behind.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');

// Every building under a tap, front to back, once each.
{
  const start = html.indexOf('// Every building under a screen point, front to back.');
  const end = html.indexOf('function onTap(', start);
  assert.ok(start > 0 && end > start);
  const ctx = vm.createContext({
    hulls: [
      {i: 4, j: 1, x0: 40, x1: 60, y0: 0, y1: 50},           // water tower, drawn first (behind)
      {i: 1, j: 3, x0: 0, x1: 100, y0: 20, y1: 90, box: {}},  // power plant strip
      {i: 1, j: 3, x0: 0, x1: 100, y0: 20, y1: 90, box: {}}   // second strip of the same plant
    ],
    fadedBuildings: () => false, spriteHit: () => true,
    screenToWorld: () => ({x: 0, y: 0}), N: 10
  });
  vm.runInContext(html.slice(start, end), ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.buildingsAt(50, 30))), [{i: 1, j: 3}, {i: 4, j: 1}]);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.pickTile(50, 30))), {i: 1, j: 3});
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.buildingsAt(50, 10))), [{i: 4, j: 1}]);
  ctx.fadedBuildings = () => true;
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.buildingsAt(50, 30))), [], 'the eye tool picks ground tiles instead');
}

// Tapping the selected building again moves to the one behind it.
assert.ok(html.includes('const stack=buildingsAt(x,y);'));
assert.ok(html.includes('if(k>=0){const next=stack[k+1];if(next){snd(\'tap\');select(next.i,next.j);'));
// Buildings drawn in front of the selected one turn see-through where they overlap it.
const projection = html.slice(html.indexOf('    const overPatrol='),html.indexOf('    if(clipped&&alpha===1'));
assert(projection.includes('const alpha='));
const opacity = vm.runInNewContext('(props)=>{const {watchPoints,sb,centre,bw,bh,V,buildingTopDepth,o,xray,fadedBuildings}=props;'+projection+'return alpha;}');
const model = {sb:{y:100,h:160},centre:{x:90,y:220},bw:2,bh:2,V:{z:1},o:{t:{id:'tower'}},
  buildingTopDepth:()=>13, xray:false,fadedBuildings:()=>false};
assert.equal(opacity(model),1);
assert.equal(opacity({...model,xray:true}),.3,'selected building x-ray');
assert.equal(opacity({...model,fadedBuildings:()=>true}),.22,'eye tool opacity');
const subject={x:90,y:200,radius:13,d:12};
assert.equal(opacity({...model,watchPoints:[subject]}),.13,'tower in front of a tracked patrol');
assert.equal(opacity({...model,watchPoints:[{...subject,d:15}]}),1,'building behind a patrol');
assert.equal(opacity({...model,watchPoints:[{...subject,x:210}]}),1,'unrelated building');
assert.ok(html.includes('if(o.t===selTile&&sb)selBox=sb;'));

// The blue-tongue lizard's idle and blink frames show its tongue (atlas v2).
const sprites = fs.readFileSync(path.join(__dirname, '../city-sprites.js'), 'utf8');
assert.ok(sprites.includes("(group==='wildlife'?'-v2':'-v1')"));
assert.ok(fs.existsSync(path.join(__dirname, '../sprites/wildlife-v2.png')));
const bounds = JSON.parse(sprites.match(/const bounds=(\{.*?\});/)[1]);
assert.deepEqual(bounds.wildlife[30], [0, 1116, 207, 96]);
assert.deepEqual(bounds.wildlife[31], [211, 1128, 203, 85]);
console.log('PASS: tap-through building stacks, selected-building x-ray, depth-sorted finds and the lizard tongue');
