'use strict';
// Big footprints sort as half-tile strips: props beside a front wall draw over
// it, props behind a back wall draw under it, in every camera rotation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const start = html.indexOf('function rotXY('), end = html.indexOf('let mapCenterY', start);
assert.ok(start >= 0 && end > start);
const map = vm.createContext({N: 192, ROT: 0, TW: 64, V: {z: 1, cx: 0}, worldScale: 0,
  isDriveShop: id => id === 'coffee', fpOf: id => ({warehouse: [13, 12], skyscraper: [3, 3], house: [1, 1], coffee: [3, 3]})[id]});
vm.runInContext(html.slice(start, end), map);
map.vdepth = (x, y) => map.rotXY(x, y).reduce((a, b) => a + b, 0);

// The strip a prop at world (x, y) stands in, by the view column of its foot.
function stripAt(slices, x, y) {
  const [vx, vy] = map.rotXY(x, y), s = vx - vy;
  return slices.find(o => s >= o.slice.lo && s < o.slice.hi);
}

for (let rot = 0; rot < 4; rot++) {
  map.ROT = rot;
  for (const [id, w, h] of [['warehouse', 13, 12], ['skyscraper', 3, 3]]) {
    const i = 80, j = 70, slices = map.buildingSlices(i, j, {id});
    assert.equal(slices.length, w + h + 1);
    // Strips tile the whole screen width without gaps or overlaps.
    const spans = slices.map(o => o.slice).sort((a, b) => a.lo - b.lo);
    assert.equal(spans[0].lo, -Infinity);
    assert.equal(spans.at(-1).hi, Infinity);
    for (let n = 1; n < spans.length; n++) assert.equal(spans[n].lo, spans[n - 1].hi);
    // Every tile touching the footprint: a prop on it sorts against its own
    // strip and both neighbours as the camera would see it.
    for (let y = j - 1; y <= j + h; y++) for (let x = i - 1; x <= i + w; x++) {
      if (x >= i && x < i + w && y >= j && y < j + h) continue;
      const px = x + .5, py = y + .5, d = map.vdepth(px, py);
      const [vx, vy] = map.rotXY(px, py), box = map.buildingViewBox(i, j, w, h);
      const inFront = vx > box[1] || vy > box[3];
      const own = stripAt(slices, px, py);
      if (inFront) assert.ok(d > own.d, `${id} rot ${rot}: prop at ${x},${y} is hidden by the wall`);
      else assert.ok(d < own.d, `${id} rot ${rot}: prop at ${x},${y} shows through the wall`);
    }
    // Things baked onto the lot draw after every strip.
    const top = map.buildingTopDepth(id, i, j, w, h);
    assert.ok(slices.every(o => o.d < top));
  }
  // One-tile buildings and drive-through shops keep a single depth.
  assert.equal(map.buildingSlices(5, 5, {id: 'house'}).length, 1);
  assert.equal(map.buildingSlices(5, 5, {id: 'coffee'}).length, 1);
}
console.log('building slices ok');
