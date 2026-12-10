'use strict';
// Live weather maps onto what the city shows, umbrellas pop open in order,
// and the game draws weather only through the guarded hooks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const store = new Map();
const context = vm.createContext({
  window: {}, document: {hidden: false, addEventListener() {}},
  localStorage: {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v))},
  performance: {now: () => 0}, Intl, Math, JSON, Number, Date, setInterval() {}, clearInterval() {}
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../weather.js'), 'utf8'), context);
const W = context.window.BBWeather;

assert.deepEqual({...W.wmo(0)}, {kind: 'clear', intensity: 0});
assert.equal(W.wmo(3).kind, 'cloudy');
assert.equal(W.wmo(45).kind, 'fog');
assert.equal(W.wmo(53).kind, 'drizzle');
assert.equal(W.wmo(81).kind, 'rain');
assert.equal(W.wmo(73).kind, 'snow');
assert.equal(W.wmo(95).kind, 'storm');
assert.equal(W.wmo(1, .6).kind, 'drizzle', 'a wet reading under a dry code still sprinkles');
assert.ok(W.wmo(65).intensity > W.wmo(61).intensity);

// Umbrellas open closed → half → popped wide → open, and close without the pop.
assert.deepEqual([0, .1, .4, .7, 1].map(p => W.brollyFrame(p, 1)), [-1, 0, 1, 2, 3]);
assert.deepEqual([1, .5, .2, 0].map(p => W.brollyFrame(p, -1)), [3, 1, 0, -1]);

// Rain preview: walkers get umbrellas within a few seconds, staggered; they go away after.
W.setMode('rain');
assert.equal(store.get('bit-burbs:weather-mode'), 'rain');
const walkers = Array.from({length: 12}, () => ({fromDoor: false}));
for (let k = 0; k < 4; k++) W.tick(.1, walkers);
assert.ok(walkers.every(w => !(w.brolly > 0)), 'umbrellas wait for the rain to build');
for (let k = 0; k < 120; k++) W.tick(.1, walkers);
assert.ok(walkers.every(w => w.brolly === 1), 'everyone has an umbrella up in steady rain');
assert.ok(new Set(walkers.map(w => w.brollyColour)).size > 2, 'umbrellas come in different colours');
assert.ok(W.walkPace() > 1.1, 'people hurry in the rain');
W.setMode('clear');
for (let k = 0; k < 150; k++) W.tick(.1, walkers);
assert.ok(walkers.every(w => w.brolly === 0), 'umbrellas go away when it clears');

// Storms switch the city lights on.
W.setMode('storm');
for (let k = 0; k < 100; k++) W.tick(.1, walkers);
assert.ok(W.stormLights());
assert.equal(W.iconKind(true), 'stormy');
W.setMode('live');

// The game hooks stay optional, so a missing weather file never stops the city.
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
assert.ok(html.includes('<script src="./weather.js?v=1"></script>'));
for (const hook of ['window.BBWeather?.tick(dt,walkers)', 'window.BBWeather?.stormLights()', 'BBWeather.drawUmbrella(', 'function drawWeather(']) {
  assert.ok(html.includes(hook), hook);
}
const sw = fs.readFileSync(path.join(__dirname, '../service-worker.js'), 'utf8');
assert.ok(sw.includes("'./weather.js?v=1'"), 'weather is cached for offline play');
console.log('weather ok');
