'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {config, Core, ctx, defs, html, quotes, rates} = require('./size-catalogue.cjs');
const rewards = require('../city-reward-core.js');

const run = code => vm.runInContext(code, ctx);
const near = (actual, expected) => assert(Math.abs(actual - expected) < 1e-7, actual + ' vs ' + expected);
const minute = 60000;
const at = Date.UTC(2026, 11, 8, 9);
const current = Core.PARCEL_CATALOGUE_VERSION;
assert.equal(current, 11);
const definition = defs.warehouse;
const profile = config.warehouse;
const parcel = (lvl, hired) => ({id:'warehouse', lvl, hired, pr:[{s:at + config.warehouse.stock * minute, o:0}]});
const gross = (t, p) => Core.gross(definition, t, t.hired, p, rates);
const oldProfile = Core.configFor({economyLab:{sizeCatalogueVersion:10,balanceVersion:2}},config).warehouse;

assert.deepEqual([definition.lvl, quotes.warehouse.first, profile.jobs], [9, 3024000, 277]);
assert.deepEqual([defs.space.lvl, quotes.space.first, config.space.jobs], [15, 2160000, 227]);
for (const [i, multiplier] of [1,1.25,1.6,2.05,2.6].entries()) {
  for (const hired of [0,101,277]) {
    const t = parcel(i + 1, hired);
    const expected = 1462.5 * multiplier * hired / 277;
    near(gross(t, oldProfile), 1350 * multiplier * hired / 277);
    near(gross(t, profile), expected);
    near(rewards.cityRate({tiles:[t]}), expected * .88);
  }
  near(Core.gross(defs.space, {lvl:i+1}, 227, config.space, rates), 1125 * multiplier);
}
function payback(id, p) {
  const t = {lvl:1};
  const rate = Core.gross(defs[id], t, p.jobs, p, rates);
  const fee = Core.fee(defs[id], t, p.jobs, p, rates);
  const net = (rate * p.stock - fee) / (p.stock + p.delivery);
  return +(quotes[id].first / net / 60).toFixed(2);
}
// Short supply ladder (10 Dec 2026 evening): batches of 53m/1h with 18-20 min deliveries.
// Payback counts delivery downtime with no Rush, which is what a Rush (1 Dosh) skips.
assert.deepEqual([payback('warehouse',oldProfile),payback('warehouse',profile),payback('space',config.space)], [54.66,50.45,46.63]);

// V6 used the earlier global multiplier. V7–10 kept the 25% cut.
// A pre-workforce town still falls back to its original rate calculation.
assert.equal(Core.configFor({economyLab:{balanceVersion:2,sizeCatalogueVersion:2}},config).warehouse.baseGross, undefined);
for (const [version, expected] of [[6,1800],[7,1350],[8,1350],[9,1350],[10,1350],[current,1462.5]]) {
  const city = {economyLab:{sizeCatalogueVersion:version, balanceVersion:2, settled:at}};
  const t = parcel(1,277);
  const b = {d:definition, t, employees:t.hired, ok:true, pow:true, wat:true};
  near(Core.settle(city,[b],at+minute,config,rates,{offline:true}).coins, expected * Core.AWAY_RATE);
}

// Execute the normal catalogue upgrade with a paid, still-in-transit restock.
// Stocks expire at +2, delivery lands at +4, returning mayor opens at +7.
const t = parcel(1,277);
t.purchaseCoins = 3024000;
t.pr[0] = {s:at+2*minute,o:at+4*minute};
ctx.returningCity = {
  saved:at, cash:17406, pop:277, stars:19, level:19, xp:20, tiles:[t],
  economyLab:{sizeCatalogueVersion:10,balanceVersion:2,settled:at}
};
run('S=returningCity');
const b = {d:definition,t,employees:277,ok:true,pow:true,wat:true};
const settleAway = end => Core.settle(ctx.returningCity,[b],end,config,rates,{offline:true}).coins;
const reopen = at+7*minute;
near(settleAway(reopen), 5*1350*Core.AWAY_RATE);
const delivery = structuredClone(t.pr[0]);
assert.deepEqual(delivery, {s:at+(4+profile.stock)*minute,o:0});
assert.equal(run('migrateSizeCatalogue()'), true);
assert.equal(run('S.economyLab.sizeCatalogueVersion'), current);
assert.equal(run('migrateSizeCatalogue()'), false);
assert.equal(settleAway(reopen), 0);
near(settleAway(reopen+minute), 1462.5*Core.AWAY_RATE);
assert.equal(run('S.tiles[0].purchaseCoins'), 3024000);
assert.deepEqual(t.pr[0], delivery);
assert.deepEqual([ctx.returningCity.cash,ctx.returningCity.stars,ctx.returningCity.xp], [17406,19,20]);
assert.equal(ctx.returningCity.economyLab.legacyWaterRepair, undefined);
assert(html.indexOf('(function catchUp()') < html.indexOf('const catalogueChanged=migrateSizeCatalogue()'));
assert.match(html,/deferLegacySave=\(S\.economyLab\?\.sizeCatalogueVersion\|\|0\)<Core\.PARCEL_CATALOGUE_VERSION/);

// Verify every table entry against the running catalogue, including the cut.
const docs = fs.readFileSync('docs/workforce-balance-20261203.md','utf8');
for (const id of ctx.catalogue.groups.businesses) {
  const p = config[id];
  const rate = Core.gross(defs[id],{lvl:1},p.jobs,p,rates);
  assert(docs.includes('| '+[defs[id].name,p.jobs,quotes[id].first,rate.toFixed(2)].join(' | ')+' |'));
}
console.log('PASS Parcel Prime pricing, unlocks, all levels, staffing, pre/post-cut offline settlement, paid delivery, idempotence, city rewards and documented economy');
