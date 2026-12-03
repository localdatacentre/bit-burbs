const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const R=require('../city-reward-core.js');
const city={tiles:[{id:'bakery',lvl:1,hired:3,pr:[{s:0}]},{id:'space',lvl:5,hired:120}]};
const rate=R.cityRate(city);assert(rate>0);
assert.equal(R.cityRate({...city,boostUntil:Date.now()+1e9}),rate);
assert.equal(R.cityRate({...city,tiles:city.tiles.map(t=>({...t,pr:[{s:Date.now()+1e9}]}))}),rate);
assert.equal(R.cityRate({tiles:[...city.tiles,{id:'_occ',hired:999}],storedBuildings:[{building:city.tiles[1]}]}),rate);
assert.equal(R.cityRate({tiles:city.tiles.map(t=>({...t,hired:0}))}),0);
assert(R.cityRate({tiles:[{id:'bakery',lvl:5,hired:3}]})>R.cityRate({tiles:[{id:'bakery',lvl:1,hired:3}]}));
const floors=[[1500,3000],[8000,12000],[18000,30000],[45000,70000],[150000,220000]];
let previous=0;
for(let tier=0;tier<5;tier++){
 assert.deepEqual(R.crateRange(tier,...floors[tier],0),floors[tier]);
 const range=R.crateRange(tier,...floors[tier],10000);assert(range[0]>previous);previous=range[0];
 assert(range[1]>=range[0]);assert(range.every(Number.isSafeInteger));
}
assert.deepEqual([0,1,2].map(t=>R.wheelAmount(t,[3000,8000,18000][t],10000)),[100000,300000,900000]);
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({BBCityRewards:R,S:city});
vm.runInContext(html.slice(html.indexOf('const WHEEL_RARITIES ='),html.indexOf('const WHEEL_CD ='))+';this.prizes=WHEEL;this.total=WTOT;',ctx);
assert.equal(ctx.total,100);
for(const p of ctx.prizes){const win=ctx.scaledWheelPrize(p);if(p.r.k==='cash')assert(win.r.n>=p.r.n);else assert.equal(win,p);}
const won=ctx.drawWheelPrize(0),n=won.r.n;city.tiles=[];assert.equal(won.r.n,n);
console.log('PASS: city income, upgrades, staffing, stock/boost independence, floors, tier scaling, wheel odds and frozen awards');
