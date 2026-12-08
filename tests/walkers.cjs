'use strict';
// People must be able to leave a doorstep: the kerb beside a building is open
// footpath, and the vehicle check they call must exist.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const start = html.indexOf('function safeFootpathPoint('), end = html.indexOf('function makeWalkingGraph(', start);
assert.ok(start >= 0 && end > start);

const tiles = new Map([['5,5', {id: 'house'}], ['5,4', {id: 'road'}], ['4,4', {id: 'road'}], ['8,4', {id: 'fountain'}], ['7,4', {id: 'road'}]]);
const map = vm.createContext({N: 20, traffic: [], buses: [],
  tileAt: (i, j) => tiles.get(i + ',' + j) || null,
  isRoad: (i, j) => tiles.get(i + ',' + j)?.id === 'road',
  fpOf: () => [1, 1]});
vm.runInContext(html.slice(start, end), map);

// Doorstep kerb right beside the house, and the footpath along it.
assert.ok(map.safeFootpathPoint(5.5, 4.94));
assert.ok(map.safeFootpathSegment({x: 4.06, y: 4.94}, {x: 5.94, y: 4.94}));
// Never inside the plot or out in the traffic lane.
assert.ok(!map.safeFootpathPoint(5.5, 5.2));
assert.ok(!map.safeFootpathPoint(5.5, 4.5));
// The fountain still keeps people back from its basin.
assert.ok(!map.safeFootpathPoint(7.94, 4.94));

assert.ok(map.pedestrianVehicleClear({x: 5.5, y: 4.94}));
map.traffic.push({x: 5.55, y: 4.9});
assert.ok(!map.pedestrianVehicleClear({x: 5.5, y: 4.94}));
console.log('walkers ok');
