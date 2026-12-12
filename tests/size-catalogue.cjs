const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8'),Core=require('../economy-core.js');
const config=JSON.parse(html.match(/window.BB_ECONOMY=(\{.*?\});<\/script>/)[1]);
const previous=JSON.parse(JSON.stringify(config));
const ctx=vm.createContext({ECON:config,GridDisplay:require('../grid-display.js')});
vm.runInContext(html.slice(html.indexOf('const DEFS ='),html.indexOf('const EXPAND ='))+';this.catalogue={defs:DEFS,values:BUILDING_VALUES,quotes:BUILDING_QUOTES,groups:SIZE_CATALOGUE};',ctx);
const {defs,values,quotes,groups}=ctx.catalogue;
const rates=vm.runInNewContext('('+html.match(/const businessRates = (\{[\s\S]*?\n\});/)[1]+')');
const area=id=>(defs[id].fx||1)*(defs[id].fy||1);
for(const [kind,ids]of Object.entries(groups)){
 for(let i=1;i<ids.length;i++){
  const a=ids[i-1],b=ids[i];if(kind==='businesses')assert(area(a)<=area(b));assert(values[a].coins<values[b].coins);
  if(kind==='businesses')assert(config[a].jobs<config[b].jobs||(a==='skyscraper'&&b==='sundrop'));
  else for(let l=0;l<5;l++)assert(defs[a].residentCapacity[l]<=defs[b].residentCapacity[l]);
 }
 for(const id of ids){
  assert(quotes[id].first===values[id].coins);
  for(let level=1;level<5;level++)assert(quotes[id].upgrades[level]>0);
  // Each copy costs 15% of the first price more than the last, with no ceiling.
  assert.equal(quotes[id].ceiling,undefined,'Repeat prices have no ceiling');
  for(const copies of [1,2,5,10,25,100]){
   const want=quotes[id].first*(1+.15*copies);
   assert(Math.abs(quotes[id].purchases[copies]-want)<=Math.max(10,want*.0001),id+' copy '+copies+' follows the 15% rule');
   assert(quotes[id].purchases[copies]>quotes[id].purchases[copies-1],id+' always gets dearer');
  }
 }
}
const ordered={economyLab:{balanceVersion:2,sizeCatalogueVersion:6}},legacy={economyLab:{balanceVersion:2}};
for(const id of groups.businesses)for(let level=1;level<=5;level++){
 const full=Core.gross(defs[id],{lvl:level},config[id].jobs,config[id],rates);
 const before=Core.gross(defs[id],{lvl:level},previous[id].jobs,previous[id],rates);
 assert(full>=before*.99,'Full staffing must justify the new worker requirement within legacy per-level rounding');
 const old=Core.configFor(legacy,config)[id],newer=Core.configFor(ordered,config)[id];
 assert.equal(old.jobs,previous[id].jobs);assert.equal(newer.jobs,config[id].jobs);
 assert(Math.abs(Core.gross(defs[id],{lvl:level},config[id].jobs/2,config[id],rates)-full/2)<1e-8);
}
assert.equal(groups.businesses.length,21);assert.equal(groups.homes.length,12);
assert(groups.homes.indexOf('town')<groups.homes.indexOf('quay'));
assert(Math.max(...defs.town.residentCapacity)<Math.min(...defs.quay.residentCapacity));
assert.deepEqual(Array.from(defs.town.residentCapacity),[30,33,36,38,40]);
assert.equal(quotes.quay.first,100000);assert.equal(quotes.tower.first,180000);assert.equal(quotes['southerly-tower'].first,300000);
const sum=(a,key)=>a.reduce((n,id)=>n+key(id),0);
assert(sum(groups.businesses,id=>config[id].jobs)>sum(groups.businesses,id=>previous[id].jobs));
// Run the real housing/staff derivation on an old city through migration.
Object.assign(ctx,{Core,LegacyWaterRepair:require('../legacy-water-repair.js'),ECON:config,Uint8Array,Float32Array});
vm.runInContext(`const N=64,UP_MAX=5;let S={pop:25,cash:1234,stars:50,level:10,xp:12,tiles:[{id:'aptS',lvl:1},{id:'wind',lvl:1},{id:'wtower',lvl:1},{id:'bakery',lvl:1,hired:3}],economyLab:{balanceVersion:2,settled:12345}};let D={};const roadRequired=()=>false,roadNearFP=()=>true,upMul=t=>[1,1,1.25,1.6,2.05,2.6][t.lvl||1],lvlOf=t=>t.lvl||1,schoolBonusPct=()=>0,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),dailyAction=()=>{};const document={hidden:true};const isBiz=d=>['shop','ind','svc'].includes(d.type);`,ctx);
const utilityNotices=html.slice(html.indexOf('function utilityNotices('),html.indexOf('let noticeShopSchedule'));
vm.runInContext(utilityNotices,ctx);
const hcap=html.match(/^const hcap = .*;$/m)[0];
const jobStart=html.indexOf('function jobCapacity('),jobEnd=html.indexOf('\n',jobStart);
const deriveStart=html.indexOf('function derive('),deriveEnd=html.indexOf('const info =',deriveStart);
const migrateStart=html.indexOf('function migrateSizeCatalogue('),migrateEnd=html.indexOf('function economyMigrate(',migrateStart);
vm.runInContext(hcap+'\n'+html.slice(html.indexOf('function resourceDemand('),html.indexOf('function schoolBonusPct('))+'\n'+html.slice(jobStart,jobEnd)+'\n'+html.slice(deriveStart,deriveEnd)+'\n'+html.slice(migrateStart,migrateEnd),ctx);
vm.runInContext('derive();',ctx);assert.equal(vm.runInContext('D.cap',ctx),25);
const beforeMoney=vm.runInContext('JSON.stringify([S.cash,S.stars,S.level,S.xp,S.economyLab.settled])',ctx);
assert.equal(vm.runInContext('migrateSizeCatalogue()',ctx),true);
assert.equal(vm.runInContext('S.pop+(S.returningResidents||0)',ctx),25);
assert.equal(vm.runInContext('D.cap',ctx),defs.aptS.residentCapacity[0]);
assert.equal(vm.runInContext('JSON.stringify([S.cash,S.stars,S.level,S.xp,S.economyLab.settled])',ctx),beforeMoney);
assert.equal(vm.runInContext('migrateSizeCatalogue()',ctx),false);
assert.equal(vm.runInContext('S.pop+(S.returningResidents||0)',ctx),25);
// Cities already migrated to the footprint-only catalogue retain historical capacity
// until catch-up completes, then conserve all 81 residents through the correction.
vm.runInContext("S.tiles=[{id:'town',lvl:1},{id:'wind',lvl:1},{id:'wtower',lvl:1}];S.pop=81;S.returningResidents=0;S.economyLab.sizeCatalogueVersion=1;derive();",ctx);
assert.equal(vm.runInContext('D.cap',ctx),81);
assert.equal(vm.runInContext('migrateSizeCatalogue()',ctx),true);
assert.equal(vm.runInContext('D.cap',ctx),30);
assert.equal(vm.runInContext('S.pop+(S.returningResidents||0)',ctx),81);
assert.equal(vm.runInContext('migrateSizeCatalogue()',ctx),false);
// Exercise the real rendered Build menu, including repeat purchase prices.
const gameFunction=name=>{const start=html.indexOf('function '+name+'(');return html.slice(start,html.indexOf('\n}',start)+2);};
vm.runInContext(`let buildTab='businesses',buildTarget=null;let copies=0;S.level=100;S.cash=1e12;const modelReady=()=>true,buildingLimitMessage=()=>'',isStop=()=>false,parkSizes={},stopCount=id=>(id.length*copies)%26,fmt=String,coinSvg=()=>'',catalogueIncome=()=>1,hasB=()=>false;`,ctx);
const gridUI=html.slice(html.indexOf('function utilityAmount('),html.indexOf('function cityNeedsHTML('));
vm.runInContext(gridUI+'\n'+gameFunction('costOf')+'\n'+gameFunction('buildHTML'),ctx);
for(const tab of ['homes','businesses'])for(const copies of [0,1,10,25]){
 const rendered=vm.runInContext(`buildTab='${tab}';copies=${copies};buildHTML()`,ctx);
 const ids=[...rendered.matchAll(/data-act="choose" data-id="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids,Array.from(groups[tab]));
}
for(const [,script]of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(script);
console.log('PASS size/price/capacity order, 25 repeat counts, all housing levels, old/new staffing, rebalanced full income, population conservation and idempotent migration');
console.log(JSON.stringify(Object.fromEntries(Object.entries(groups).map(([kind,ids])=>[kind,ids.map(id=>({id,name:defs[id].name,tiles:area(id),price:values[id].coins,workers:config[id]?.jobs,residents:defs[id].residentCapacity}))])),null,2));


module.exports={ctx,config,defs,quotes,rates,Core,html};
