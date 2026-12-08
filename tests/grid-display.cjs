const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {units, rawUnits, load} = require('../grid-display.js');

for (const [raw, expected] of [
  [0, '0'], [-0, '0'], [1, '0.1'], [5, '0.5'], [10, '1'], [60, '6'], [99, '9.9'],
  [100, '10'], [110, '11'], [101, '10.1'], [574, '57.4'], [10000, '1000'],
  [-1, '-0.1'], [-110, '-11'], [Number.MAX_SAFE_INTEGER, '900719925474099.1']
]) assert.equal(units(raw), expected);
for (const invalid of [null, undefined, '5', NaN, Infinity, 1.25]) assert.equal(units(invalid), '—');

for (const raw of [0,1,5,10,50,60,119,1010,Number.MAX_SAFE_INTEGER]) assert.equal(rawUnits(units(raw)), raw);
for (const blank of [null, undefined, '', '  ']) assert.equal(rawUnits(blank), null);
for (const [value, raw] of [['.5',5], [' 5.0 ',50], ['6.',60], ['006.1',61], [7.9,79]]) assert.equal(rawUnits(value), raw);
for (const invalid of ['-0.1','0.01','.',NaN,true,'1e3','900719925474099.2']) assert(Number.isNaN(rawUnits(invalid)));

const cases = [
  [0, 0, '—', 'No demand', 'idle'], [50, 0, '—', 'No supply', 'no-supply'],
  [0, 50, '0%', 'Spare capacity', 'spare'], [1, 1000, '<1%', 'Spare capacity', 'spare'],
  [1, 200, '1%', 'Spare capacity', 'spare'], [1, 8, '13%', 'Spare capacity', 'spare'],
  [147, 1170, '13%', 'Spare capacity', 'spare'], [994, 1000, '99%', 'Spare capacity', 'spare'],
  [995, 1000, '<100%', 'Spare capacity', 'spare'], [1000, 1000, '100%', 'At capacity', 'full'],
  [1001, 1000, '>100%', 'Shortage', 'shortage'], [1005, 1000, '101%', 'Shortage', 'shortage'],
  [3, 2, '150%', 'Shortage', 'shortage'], [Number.MAX_SAFE_INTEGER, 1, '900719925474099100%', 'Shortage', 'shortage'],
  [Number.MAX_SAFE_INTEGER-1, Number.MAX_SAFE_INTEGER, '<100%', 'Spare capacity', 'spare'],
  [false, 1, '—', 'Unavailable', 'unknown'], [1, -1, '—', 'Unavailable', 'unknown']
];
const root = path.resolve(__dirname, '..');
const browser = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'grid-display.js'), 'utf8'), browser);
for (const [demand,supply,percent,status,state] of cases) {
  const expected = {percent,status,state};
  assert.deepEqual(load(demand,supply), expected);
  assert.deepEqual({...browser.GridDisplay.load(demand,supply)}, expected);
}
const game = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const slice = (start,end) => game.slice(game.indexOf(start),game.indexOf(end,game.indexOf(start)+1));
vm.runInContext(slice('function utilityAmount(', 'function cityNeedsStats(') +
  slice('function cityNeedsHTML(', "$('#advisor').addEventListener("), browser);
Object.assign(browser, {cityIssues:()=>[], head:()=>'', fmt:String, pendingOwnerGifts:[]});
for (const [demand,supply, ,status] of cases.slice(0,-2)) {
  const snapshot = Object.freeze({powerDemand:demand,powerSupply:supply,waterDemand:0,waterSupply:40,
    residents:12,employed:9,unemployed:3,availableJobs:0,freeHomeSpaces:2});
  browser.cityNeedsStats = () => snapshot;
  const markup = browser.cityNeedsHTML();
  // The power bar names the load in plain words and colours it by state.
  const power = markup.slice(markup.indexOf('<div class="need-meter"'), markup.indexOf('<dt>Water</dt>'));
  const words = {'Spare capacity':'spare of','At capacity':'0 units spare','No supply':'Build power',
    'No demand':'Nothing needs power','Shortage':'Short by'}[status];
  assert(power.includes('<dt>Power</dt>') && power.includes(words), status+': '+power);
  const state = {'No supply':'short','Shortage':'short','No demand':'idle'}[status];
  if (state) assert(power.includes('data-state="'+state+'"'), status);
  assert.equal(markup.includes('data-act="buildUtilities"'), demand > supply);
}
assert.equal(browser.buildingDemandText(1,10), 'Power 0.1 units · Water 1 unit');
assert.equal(browser.buildingSupplyText(0,60), 'Water supply 6 units');
assert.equal(browser.buildingSupplyText(10,60), 'Power supply 1 unit · Water supply 6 units');
assert.equal(browser.buildingSupplyText(0,0), 'No utility supply');
const entry = './grid-display.js?v=1';
assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('src="'+entry+'"'));
assert(fs.readFileSync(path.join(root,'service-worker.js'),'utf8').includes("'"+entry+"'"));
console.log('PASS exact utility units, capacity boundaries, zero supply, unknown data and offline asset parity');
