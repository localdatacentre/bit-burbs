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
assert.ok(html.includes('const alpha=fadedBuildings()?.22:xray?.3:1;'));
assert.ok(html.includes('if(o.t===selTile&&sb)selBox=sb;'));

// Small-task finds are depth sorted with buildings, not painted over them.
assert.ok(html.includes("objs.push({hunt:target,d:vdepth(target.i+.5,target.j+.5)+.012});"));
assert.ok(html.includes('if(o.hunt){drawHuntTarget(o.hunt);return;}'));
const huntStart = html.indexOf('function huntOccluded(hit,x,y){');
const huntEnd = html.indexOf('function tapHunt(', huntStart);
{
  const ctx = vm.createContext({
    hulls: [{x0: 0, x1: 10, y0: 0, y1: 10}, {x0: 20, x1: 40, y0: 0, y1: 40, box: {}}],
    fadedBuildings: () => false, spriteHit: () => true
  });
  vm.runInContext(html.slice(huntStart, huntEnd), ctx);
  // Drawn after the first hull: the second hull is in front of it.
  assert.equal(ctx.huntOccluded({behind: 1}, 30, 20), true, 'a find behind a tower can\'t be tapped through it');
  assert.equal(ctx.huntOccluded({behind: 1}, 5, 5), false, 'buildings drawn earlier are behind the find');
  assert.equal(ctx.huntOccluded({behind: 2}, 30, 20), false);
  ctx.fadedBuildings = () => true;
  assert.equal(ctx.huntOccluded({behind: 1}, 30, 20), false, 'the eye tool reveals hidden finds');
}
// The blue-tongue lizard's idle and blink frames show its tongue (atlas v2).
const sprites = fs.readFileSync(path.join(__dirname, '../city-sprites.js'), 'utf8');
assert.ok(sprites.includes("(group==='wildlife'?'-v2':'-v1')"));
assert.ok(fs.existsSync(path.join(__dirname, '../sprites/wildlife-v2.png')));
const bounds = JSON.parse(sprites.match(/const bounds=(\{.*?\});/)[1]);
assert.deepEqual(bounds.wildlife[30], [0, 1116, 207, 96]);
assert.deepEqual(bounds.wildlife[31], [211, 1128, 203, 85]);
console.log('PASS: tap-through building stacks, selected-building x-ray, depth-sorted finds and the lizard tongue');
