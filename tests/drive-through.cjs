'use strict';
// Breebob: cars vanished at Micky Dees instead of driving through. A drive-through
// entry on a dead-end street faded every approaching car out before it could
// turn in. Cars must turn in there, and stay visible for the whole lane.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const start = html.indexOf('// A free drive-through lane the car could turn into');
const end = html.indexOf('// Draw lot entrances against the adjoining road.', start);
assert.ok(start > 0 && end > start, 'drive-through helpers are present');

function world(random) {
  const ctx = vm.createContext({
    traffic: [], buses: [], Math: Object.assign(Object.create(Math), {random: () => random}),
    carSegment: (road, inDir, outDir) => ({road, inDir, outDir, length: 1, point: () => ({x: road.i + .5, y: road.j + .5})}),
    carPosition: car => ({x: car.seg.road.i + .5, y: car.seg.road.j + .5}),
    serviceLane: {order: 19, pickup: 60, end: 80},
    serviceLanePosition: () => ({x: 0, y: 0, angle: 0}),
    directions: [[1, 0], [0, 1], [-1, 0], [0, -1]], N: 64,
    nextSegment: () => null, junctionAvailable: () => true
  });
  vm.runInContext(html.slice(start, end), ctx);
  return ctx;
}
const shop = {id: 'red-ibis'};
const drive = {t: shop, turn: 0, into: 0, out: 1};

// Dead-end entry: the only way on is through the lane, so always turn in.
{
  const ctx = world(.99);
  const stub = {i: 10, j: 10, arms: [3]};
  drive.entry = stub; drive.exit = {i: 12, j: 13, arms: [0, 2]};
  const map = {drives: new Map([[stub, [drive]]]), roads: new Map([[10 * 64 + 10, stub]])};
  const car = {alpha: .4};
  assert.equal(ctx.openDrive(car, stub, map), drive, 'a free lane is offered');
  assert.equal(ctx.startDriveVisit(car, stub, 1, map), true, 'dead-end arrivals always use the drive-through');
  assert.equal(car.visit.stage, 0);
  // A car that had started fading becomes fully visible in the lane.
  for (let n = 0; n < 10; n++) ctx.updateDriveVisit(car, map, .1, n);
  assert.equal(car.alpha, 1);
  // Only one car uses a lane at a time.
  ctx.traffic.push(car);
  assert.equal(ctx.openDrive({}, stub, map), null);
}

// Through roads keep the ordinary chance, so streets don't queue up.
{
  const ctx = world(.99);
  const through = {i: 10, j: 10, arms: [1, 3]};
  const map = {drives: new Map([[through, [drive]]])};
  assert.equal(ctx.startDriveVisit({}, through, 1, map), false);
  assert.equal(world(.1).startDriveVisit({}, through, 1, map), true);
}

// The dead-end fade skips roads that lead into a free drive-through lane.
assert.ok(html.includes("!map.parking?.has(next)&&!openDrive(car,next,map))car.alpha=Math.min(car.alpha,Math.max(0,left/.45));"));
console.log('PASS: drive-through cars turn in from dead-end streets and stay visible through the lane');
