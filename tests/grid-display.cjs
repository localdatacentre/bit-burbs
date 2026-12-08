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
Object.assign(browser, {cityIssues:()=>[], head:(_,summary)=>'<p>'+summary+'</p>', fmt:String, fmtExact:n=>n.toLocaleString('en-AU'), pendingOwnerGifts:[]});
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
// Both sides of the labour market use the live counts, independently of building faults.
const city={residents:2496,capacity:2496,employed:1845,unemployed:651,availableJobs:0,freeHomeSpaces:0,
  powerDemand:2074,powerSupply:2261,waterDemand:1834,waterSupply:2066};
browser.cityNeedsStats=()=>city;
for(const [unemployed,vacancies,warning] of [
  [651,0,'651 people need a job'],[0,651,'651 jobs need workers'],
  [1,0,'1 person needs a job'],[0,1,'1 job needs a worker'],
  [2,3,'2 people need a job · 3 jobs need workers'],[10001,0,'10,001 people need a job']
]){
  Object.assign(city,{unemployed,availableJobs:vacancies});
  const markup=browser.cityNeedsHTML();
  assert(markup.includes('<p>Jobs need attention</p>'));
  assert(markup.includes('data-state="workforce-shortage"><div class="need-meter-head"><dt>Jobs</dt>'));
  assert(markup.includes('<div class="micro need-note">'+warning+'</div>'));
  assert(markup.includes('<div class="need-item workforce-warning">'+warning+'</div>'));
  assert(!markup.includes('need-clear')&&!markup.includes('All clear'));
}
browser.cityIssues=()=>[{b:{d:{name:'Bakery'},i:5,j:8},reason:'workers',rank:1}];
assert.match(browser.cityNeedsHTML(),/class="grow workforce-warning">Bakery needs workers/);
assert(browser.cityNeedsHTML().includes('data-act="locateNeed"'));
Object.assign(city,{unemployed:0,availableJobs:0,employed:2496});
browser.cityIssues=()=>[];
const healthy=browser.cityNeedsHTML();
assert(healthy.includes('All clear')&&healthy.includes('Every building is running'));
assert(!healthy.includes('workforce-warning')&&!healthy.includes('workforce-shortage'));
assert.equal(browser.buildingDemandText(1,10), 'Power 0.1 units · Water 1 unit');
assert.equal(browser.buildingSupplyText(0,60), 'Water supply 6 units');
assert.equal(browser.buildingSupplyText(10,60), 'Power supply 1 unit · Water supply 6 units');
assert.equal(browser.buildingSupplyText(0,0), 'No utility supply');
const entry = './grid-display.js?v=1';
assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('src="'+entry+'"'));
assert(fs.readFileSync(path.join(root,'service-worker.js'),'utf8').includes("'"+entry+"'"));
console.log('PASS exact utility units, capacity boundaries, zero supply, unknown data and offline asset parity');
