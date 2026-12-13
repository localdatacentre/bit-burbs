'use strict';
// Breebob saw "You need 2.2M Coins" for Space Ex while holding about 2.15M,
// which the HUD also rounded up to 2.2M. Compact amounts must truncate, and
// purchase messages must give the exact price and the exact shortfall.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const start = html.indexOf('// Compact amounts truncate');
const end = html.indexOf('function mmss(', start);
assert.ok(start > 0 && end > start, 'currency helpers are present');
const ctx = vm.createContext({S: {cash: 0}});
vm.runInContext(html.slice(start, end), ctx);
const {fmt, fmtExact, coinShortfall} = ctx;

// Exact values use thousands separators.
assert.equal(fmtExact(10204350), '10,204,350');
assert.equal(fmtExact(999), '999');
assert.equal(fmtExact(2159999.97), '2,159,999');
assert.equal(fmtExact(0), '0');

// Compact values never round up past what the player really has.
assert.equal(fmt(2155000), '2.1M');
assert.equal(fmt(2160000), '2.1M');
assert.equal(fmt(2199999), '2.1M');
assert.equal(fmt(2200000), '2.2M');
assert.equal(fmt(9999999), '9.9M');
assert.equal(fmt(10999999), '10M');
assert.equal(fmt(19999), '19.9k');
assert.equal(fmt(150500), '150k');
assert.equal(fmt(9999), '9,999');
assert.equal(fmt(1234567890), '1.2B');

// Shortfall messages name the exact total and the exact coins still needed.
ctx.S.cash = 2155000.4;
assert.equal(coinShortfall(2160000, 'Space Ex Rocket Facility'),
  'Space Ex Rocket Facility costs 2,160,000 Council Funds. You need 5,000 more.');
ctx.S.cash = 2159999.6;
assert.match(coinShortfall(2160000, 'Space Ex Rocket Facility'), /You need 1 more\.$/);

// Affordability compares the real balance with the real quote, and every
// purchase or upgrade message uses the exact helpers.
assert.ok(html.includes("if (S.cash < cost) { snd('error'); toast(coinShortfall(cost, DEFS[id]?.name)); return false; }"));
assert.ok(html.includes("toast(coinShortfall(c.coins, 'This upgrade'))"));
assert.ok(html.includes("coinShortfall(costOf(id), d.name)"));
assert.ok(!/You need ' \+ fmt\(/.test(html), 'no rounded "You need" messages remain');
assert.ok(!/Upgrade · \$\{fmt\(/.test(html), 'upgrade buttons show exact prices');
assert.ok(html.includes('<b id="cash"') && html.includes('setText(el,fmtExact(cashShown))'), 'the HUD always shows the exact coin balance');

// The live Space Ex quote is 2,160,000 for the first copy; the raw 2,302,720
// config price is superseded by the size catalogue. Repeat copies cost 1.35x.
const config = JSON.parse(html.match(/window.BB_ECONOMY=(\{.*?\});<\/script>/)[1]);
assert.equal(config.space.price, 2302720);
const econ = vm.createContext({ECON: config});
vm.runInContext(html.slice(html.indexOf('const DEFS ='), html.indexOf('const SVC_NAMES =')) + ';this.quotes=BUILDING_QUOTES;', econ);
assert.equal(econ.quotes.space.first, 2160000);
assert.equal(econ.quotes.space.purchases[1], 2592008); // +20% of the first price, nudged to a unique quote
assert.equal(econ.quotes.warehouse.first, 3024000);

// The Exchange rooms' compact wallet truncates as well.
const room = fs.readFileSync(path.join(__dirname, '../banksia-exchange.html'), 'utf8');
assert.ok(room.includes("notation:'compact',maximumFractionDigits:1,roundingMode:'trunc'"));
console.log('PASS: exact prices, truncated compact balances, exact shortfalls and live Space Ex quotes');
