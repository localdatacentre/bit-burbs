const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Core = require('../economy-core.js');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const cfg = JSON.parse(html.match(/window.BB_ECONOMY=(\{.*?\});<\/script>/)[1]);
function section(start, end) {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from + 1);
  assert(from >= 0 && to > from, start);
  return html.slice(from, to);
}
const at = 1700000000000;
const ctx = vm.createContext({Core, ECON:cfg, at});
const run = code => vm.runInContext(code, ctx);
run(`
  let S={saved:at, pop:25, boostUntil:at+1}, D={}, refreshes=0;
  const now=()=>at+10000, labAccrue=()=>{}, refreshCityStats=()=>{refreshes++;};
  const business=(id,employees,works,expires)=>({
    d:{jobs:6}, t:{id,lvl:1,pr:[{s:expires}]}, employees,
    workers:works?employees:0, ok:true, pow:works, wat:true, powerDemand:12, waterDemand:3
  });
  D={list:[business('bakery',3,true,at+100),business('coffee',5,true,at),
      business('books',4,false,at+200),{ok:false,t:{id:'road'},d:{},powerDemand:90,waterDemand:80}],
    supP:30, supW:25, cap:30, employed:12, availableJobs:2, schoolMultiplier:1.03};
  S.tiles=D.list.map(b=>b.t);
  D.list.forEach(b=>{b.t._=b;});
`);
run(section('let dashboardStatsReady =', 'function lastSyncLabel(') +
    section('const boostOn =', 'const boostMul =').trim() + '\n' +
    html.match(/^const boostMul = .*;$/m)[0] + '\n' +
    section('function utilityNotices(', 'let noticeShopSchedule=') +
    section('function cityNeedsStats(', 'function cityNeedsHTML(') +
    section('const businessRates =', 'function countOf(') +
    section('function bizTick(', 'function bizOffline('));

assert.equal(JSON.parse(run('saveJSON()')).dashboardStats, undefined);
assert.equal(ctx.refreshes, undefined);
assert.equal(run('refreshes'), 0);
const city = JSON.parse(run('dashboardStatsReady=true;saveJSON()'));
const s = city.dashboardStats;
const [bakery,coffee,books] = run('D.list').map(b=>b.t.id);
const gross = (id,workers) => Core.gross({jobs:6},{lvl:1},workers,cfg[id],run('businessRates'));
const near = (a,b) => assert(Math.abs(a-b)<1e-8, `${a} != ${b}`);
assert.equal(s.saved,city.saved);
assert.equal(s.version,1);
assert.equal(s.residents,25);
assert.equal(s.capacity,30);
assert.equal(s.employed,12);
assert.equal(s.unemployed,13);
assert.equal(s.availableJobs,2);
assert.equal(s.freeHomeSpaces,5);
assert.equal(s.schoolBonusPercent,3);
assert.equal(s.boostMultiplier,2);
assert.deepEqual([s.powerSupply,s.powerDemand,s.waterSupply,s.waterDemand],[30,36,25,9]);
near(s.coinsPerMinute,gross(bakery,3)*2.06);
near(s.awayCoinsPerMinute,s.coinsPerMinute*Core.AWAY_RATE);
near(s.stockedCoinsPerMinute,(gross(bakery,3)+gross(coffee,5))*2.06);
near(s.potentialCoinsPerMinute,[bakery,coffee,books].reduce((sum,id)=>sum+gross(id,cfg[id].jobs),0)*2.06);
assert.equal(city.tiles.some(t=>'_' in t),false);
// HUD uses the same sales calculation, including the exact stock and boost expiry.
run('bizTick(0);');
assert.equal(run('D.cpm'),0);
assert.equal(run('dashboardStatsAt(now()).coinsPerMinute'),run('D.cpm'));
assert.equal(run('dashboardStatsAt(now()).boostMultiplier'),1);
run('S.saved=at+1;');
near(JSON.parse(run('saveJSON()')).dashboardStats.coinsPerMinute,gross(bakery,3)*1.03);
console.log('PASS dashboard save parity, timestamps, stock and boost expiry, service demand and blocked workplaces');
