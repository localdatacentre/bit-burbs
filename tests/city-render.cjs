'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
function load(context, first, next) {
  const start = html.indexOf(first), end = html.indexOf(next, start);
  assert.ok(start >= 0 && end > start);
  vm.runInContext(html.slice(start, end), context);
}

const map = vm.createContext({
  livePaint: null, N: 192, TW: 64, TH: 32, ROT: 0, V: {z: 1, cx: -12.125, cy: 230.75},
  tileAt: () => null, isStop: () => false, parkSizes: {}, fourSidedModels: new Set(),
  spriteOf: () => ({w: 110, h: 88, sc: 1.25, gMinX: 8, gMaxX: 90, gMinY: 37}),
  ensureNativeWorld() {}, nativePlots: [{i: 0, j: 0}, {i: 2, j: 1}], nativeRowStart: [0, 1, 2]
});
load(map, 'function rotXY(', 'const vdepth');
load(map, 'function spriteBox(', '// Frames are rendered');
load(map, 'function staticScenery(', 'function drawNativePlot(');
map.vdepth = (x, y) => map.rotXY(x, y).reduce((a, b) => a + b, 0);

// Picking and drawing use the same bounds, including rotated rectangular lots.
for (const z of [.55, 1, 1.375, 2.25]) {
  map.V.z = z;
  for (let rot = 0; rot < 4; rot++) {
    map.ROT = rot;
    for (const [fx, fy] of [[1, 1], [2, 1], [3, 5], [13, 12]]) {
      map.fpOf = () => [fx, fy];
      const i = 71, j = 32, box = map.spriteBox(i, j, 'house', 1, {});
      const corners = [map.P(i, j), map.P(i+fx, j), map.P(i, j+fy), map.P(i+fx, j+fy)];
      const left = Math.min(...corners.map(p => p.x));
      const top = Math.min(...corners.map(p => p.y));
      const bottom = Math.max(...corners.map(p => p.y));
      const offset = box.mir ? box.sp.w - box.sp.gMaxX : box.sp.gMinX;
      assert.ok(Math.abs(box.x - (left - offset * box.s)) < 1e-9);
      assert.ok(Math.abs(box.y - (top - box.sp.gMinY * box.s)) < 1e-9);
      assert.ok(Math.abs(box.groundY - bottom) < 1e-9);
    }
  }
}

// Camera moves, rotations, new worlds, and construction must refresh the scenery.
map.ROT = 0;
const building = {d: 1}, network = {renderObjects: [building]};
const wide = map.staticScenery(network, 0, 2, 0, 1);
assert.equal(wide[0], building);
assert.equal(wide[1].native, map.nativePlots[0]);
assert.equal(wide[2].native, map.nativePlots[1]);
assert.equal(map.staticScenery(network, 0, 2, 0, 1), wide);
assert.equal(map.staticScenery(network, 2, 2, 0, 1).length, 2);
map.ROT = 2;
network.renderObjects = [building];
assert.equal(map.staticScenery(network, 2, 2, 0, 1)[1].d, map.vdepth(2.5, 1.5));
map.nativePlots = [{i: 0, j: 0}, {i: 2, j: 1}];
assert.equal(map.staticScenery(network, 2, 2, 0, 1)[1].native, map.nativePlots[1]);
map.tileAt = (i, j) => i === 2 && j === 1;
assert.equal(map.staticScenery({renderObjects: [building]}, 0, 2, 0, 1).length, 2);

// A zoomed cache must cover the viewport and keep the ground under the actors.
let baked, paints = 0, placement;
Object.assign(map, {
  PX: 1.5, DARK: 0, ISL: {}, placing: false, zoomAnim: {}, pinchC: null, patrolView: null,
  groundCanvas: {}, groundSpare: {}, BBStreetArt: {bakes: 0},
  groundContext: {setTransform() {}, clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {}},
  groundSpareContext: {setTransform() {}, clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {}},
  groundBounds: () => ({left: 0, right: 0, top: 0, bottom: 0}), drawGround() {},
  drawCityFrontages() {}, drawRoadNetwork() { paints++; baked = {...map.V}; }
});
load(map, 'let groundCache=null;', '// Erase the foreground');
map.V = {cx: -545.5, cy: -2810.25, z: 1.25, ctx: {drawImage(...args) { placement = args; }}};
const lw = 262, lh = 568;
function drawFrame() {
  map.drawGroundLayer(network, lw, lh);
  const [canvas, x, y, w, h] = placement, scale = map.V.z/baked.z;
  assert.ok(x <= 0 && y <= 0 && x+w >= lw*map.PX && y+h >= lh*map.PX);
  assert.ok(Math.abs(w - canvas.width*map.PX/2*scale) < 1e-8);
  assert.ok(Math.abs(h - canvas.height*map.PX/2*scale) < 1e-8);
  const margin = (canvas.width/2-lw)*map.PX/2;
  const groundX = x+(baked.cx+13*baked.z+margin)*scale;
  const groundY = y+(baked.cy+20*baked.z+margin)*scale;
  assert.ok(Math.abs(groundX-(map.V.cx+13*map.V.z)) < 1e-8);
  assert.ok(Math.abs(groundY-(map.V.cy+20*map.V.z)) < 1e-8);
}
function zoomFrame(ratio, focusX, focusY) {
  map.V.cx = focusX+(map.V.cx-focusX)*ratio;
  map.V.cy = focusY+(map.V.cy-focusY)*ratio;
  map.V.z *= ratio;
  drawFrame();
}
drawFrame();
for (let n=0; n<30; n++) zoomFrame(1.005, 340, 700);
assert.equal(paints, 1);
map.zoomAnim = null;
drawFrame();
assert.equal(paints, 2);
assert.equal(baked.z, map.V.z);
map.pinchC = {};
for (let n=0; n<80; n++) {
  zoomFrame(.992, 75, 100);
  assert.equal(baked.z > 1, map.V.z > 1);
}
assert.ok(paints < 20);
map.pinchC = null;
drawFrame();
assert.equal(baked.z, map.V.z);

// Panning slides the cached ground and paints only the strips that scroll in.
{
  const strips = [];
  // Scrolling swaps the two ground surfaces, so record strips on both.
  map.groundContext.rect = map.groundSpareContext.rect = (x, y, w, h) => strips.push([x, y, w, h]);
  const full = paints;
  // The renderer snaps the camera to whole low-resolution pixels before drawing.
  map.V.cx = Math.round(map.V.cx/map.PX)*map.PX; map.V.cy = Math.round(map.V.cy/map.PX)*map.PX;
  map.zoomAnim = null; map.V.z *= 1.01; drawFrame();  // a fresh paint at the snapped camera
  const start = baked.cx;
  for (let n = 0; n < 40; n++) {
    map.V.cx += 7.5; map.V.cy -= 3;  // whole multiples of PX
    strips.length = 0;
    drawFrame();
    for (const [x, y, w, h] of strips) {
      const canvas = placement[0];
      assert.ok(x >= 0 && y >= 0 && x+w <= canvas.width && y+h <= canvas.height);
      assert.ok(w < canvas.width || h < canvas.height, 'a pan never repaints the whole ground');
    }
  }
  assert.ok(baked.cx > start, 'strips paint at the moving camera');
  // Two strips per scroll at most, far fewer than one repaint per frame.
  assert.ok(paints - full <= 2*8 && paints - full >= 2);
  // A road re-bake during a scroll repaints everything with the new kerb pixels.
  const roads = map.drawRoadNetwork;
  map.drawRoadNetwork = () => { roads(); map.BBStreetArt.bakes++; };
  strips.length = 0;
  map.V.cx += 200;
  drawFrame();
  map.drawRoadNetwork = roads;
  assert.ok(strips.some(([x, y, w, h]) => w === placement[0].width && h === placement[0].height));
}
console.log('PASS: sprite bounds, scenery invalidation, and ground coverage during camera gestures');

// Raster facilities use an Image, while procedural models use a canvas.
// A transparent foreground pixel must continue hit testing the building behind it.
const raster = {width: 3, height: 1};
const procedural = {getContext: () => pixelContext};
const pixelContext = {
  alpha: 0,
  clearRect() { this.alpha = 0; },
  drawImage(source, x, y) {
    assert.ok(source === raster || source === procedural);
    this.alpha = [31, 32, 255][x];
  },
  getImageData() { return {data: [0,0,0,this.alpha]}; }
};
const picks = vm.createContext({document: {createElement: () => ({getContext: () => pixelContext})}});
load(picks, 'function spriteHit(', 'function startPlacementDrag(');
for (const img of [raster,procedural]) {
  const box = {x: 10, y: 5, s: 2, sp: {img, w: 3, h: 1}};
  assert.equal(picks.spriteHit(14, 5, box), true);
  assert.equal(picks.spriteHit(10, 5, box), false);
  assert.equal(picks.spriteHit(12, 5, box), true);
  box.mir = true;
  assert.equal(picks.spriteHit(14, 5, box), false);
  assert.equal(picks.spriteHit(10, 5, box), true);
  assert.equal(picks.spriteHit(16, 5, box), false);
}
console.log('PASS: transparent and mirrored picking for raster and procedural buildings');

// A paint draft must only affect its exact map tile, never a neighbour or an autosave.
{
 const tower=Object.freeze({id:'wtower',towerPaint:5});
 const other={...tower};
 map.fpOf=()=>[1,1];
 const sprite=map.spriteOf;
 map.spriteOf=(id,turn,paint)=>({...sprite(),paint});
 map.livePaint={tile:tower,visual:{id:'wtower',towerPaint:0}};
 assert.equal(map.spriteBox(1,2,'wtower',0,tower).sp.paint,0);
 assert.equal(map.spriteBox(1,3,'wtower',0,other).sp.paint,5);
 map.livePaint=null;
 assert.equal(map.spriteBox(1,2,'wtower',0,tower).sp.paint,5);
 map.spriteOf=sprite;
}
