'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {ctx}=require('./size-catalogue.cjs');
const {forCity,plan}=require('../legacy-water-repair.js');
const run=s=>vm.runInContext(s,ctx);
const cloneIn=s=>JSON.parse(run('JSON.stringify('+s+', (k,v)=>k==="_"?undefined:v)'));
const copies=(id,lvl,n)=>Array.from({length:n},()=>({id,lvl}));
const tiles=[...copies('pump',3,11),...copies('wtower',3,12),
  ...copies('southerly-tower',5,1),...copies('aptS',3,4),...copies('town',1,103),...copies('house',1,53),
  ...copies('gas',1,88),...copies('record',1,165),{id:'nuclear',lvl:3},{id:'solar',lvl:2},{id:'wind',lvl:3}];
const at=Date.parse('2026-11-29T10:16:11Z');
function start({catalogue,stored=[],saved=at,map=tiles}={}){
  ctx.input={v:2,saved,pop:300,cash:98000,deeds:7,xp:13,level:17,stars:12,
    dailyGenerated:{progress:1},dashboardStats:{saved,waterDemand:683},tiles:structuredClone(map),storedBuildings:structuredClone(stored),
    shopItems:{pump:10},economyLab:{settled:saved,balanceVersion:2,...(catalogue===undefined?{}:{sizeCatalogueVersion:catalogue})}};
  run('S=input;derive();');
}
const forecast='LegacyWaterRepair.forCity(S,cityBuildings(),N,DEFS,resourceDemand,resourceSupply)';
start();
const before=cloneIn('S');
const predicted=cloneIn(forecast);
assert.equal(before.dashboardStats.waterDemand,683,'the older dashboard snapshot is a separate record');
assert.notEqual(run('D.useW'),predicted.oldDemand,'requested demand is independent of delivered water');
assert.equal(predicted.oldDemand,1288);
assert.equal(predicted.historicalShortage,true);
assert.equal(predicted.baselineDemand,1821);
assert.equal(predicted.baselineSupply,5552);
assert.equal(predicted.oldSupply,1020);
assert.equal(predicted.demand,9948);
assert.equal(predicted.supply,5552);
assert.equal(predicted.addedSupply,3470);
assert.equal(predicted.shortfall,926);
assert.equal(predicted.upgrades.length,23);
assert.equal(predicted.stockPumps,2);
assert.equal(predicted.pumpSupply,650);
assert.deepEqual(cloneIn('S'),before,'preview must have zero side effects');
assert(run('migrateSizeCatalogue()'));
const repaired=cloneIn('S');
assert.deepEqual(repaired.tiles.map(t=>t.id),tiles.map(t=>t.id),'no placement or movement');
assert(repaired.tiles.slice(0,23).every(t=>t.lvl===5));
assert.deepEqual(repaired.storedBuildings,Array.from({length:2},()=>({building:{id:'pump',lvl:5,purchaseCoins:0}})));
assert.equal(run('D.supW'),9022);
assert.equal(run('D.utilities.waterDemand'),9948);
assert.deepEqual({...repaired.economyLab.legacyWaterRepair,noticePending:undefined},{...predicted,noticePending:undefined});
for(const k of ['cash','deeds','xp','stars','level','saved','dailyGenerated','shopItems'])assert.deepEqual(repaired[k],before[k]);
assert.equal(run('S.economyLab.settled'),at);
assert.equal(run('migrateSizeCatalogue()'),false);
assert.deepEqual(cloneIn('S'),repaired);
// Persist/restore a checkpoint before reopening or retrying. Even an old-version
// replay carrying the receipt must not duplicate grants or upgrade another tile.
start({map:repaired.tiles,stored:repaired.storedBuildings,catalogue:repaired.economyLab.sizeCatalogueVersion});
assert.equal(run('migrateSizeCatalogue()'),false);
start({map:repaired.tiles,stored:repaired.storedBuildings,catalogue:8});
ctx.receipt=repaired.economyLab.legacyWaterRepair;
run('S.economyLab.legacyWaterRepair=receipt;migrateSizeCatalogue()');
assert.equal(run('S.storedBuildings.length'),2);
for(const [stored,count] of [[['pump'],1],[['pump','pump'],0],[['wtower'],2]]){
  start({stored:stored.map(id=>({building:{id,lvl:5}}))});
  const p=cloneIn(forecast);
  assert.equal(p.stockPumps,count);
  assert.equal(p.storedSupply,stored.reduce((n,id)=>n+(id==='pump'?650:156),0));
}
start({catalogue:10});assert.equal(run(forecast),null);
start({saved:Date.parse('2026-12-04T09:36:00Z')});assert.equal(cloneIn(forecast).stockPumps,2);
start({saved:0});assert.equal(run(forecast),null);
start({saved:Date.parse('2026-12-04T10:00:00Z')});assert.equal(run(forecast),null);
start({map:[{id:'pump'}]});assert.equal(run(forecast),null);
start({catalogue:8,map:[{id:'house'},{id:'wtower'}]});assert.equal(run(forecast),null);
start({catalogue:8,map:[{id:'warehouse'}]});assert.equal(run(forecast),null);
// Use independent current/prior ratio controls, including cases that a
// rounded percentage or comparing the absolute number of missing units loses.
function assess({version=0,oldDemand,oldSupply,baselineDemand,baselineSupply,demand,supply}){
  const home={type:'home'},pump={type:'util'},defs={home,pump};
  const list=[{i:0,j:0,t:{id:'home'},d:home,ok:true},{i:1,j:0,t:{id:'pump',lvl:5},d:pump,ok:true}];
  const byVersion=(v,old,baseline,latest)=>v===version?old:v===8?baseline:latest;
  let reason;
  const result=forCity({saved:at,economyLab:{sizeCatalogueVersion:version}},list,2,defs,
    (t,d,v)=>({wa:d===home?byVersion(v,oldDemand,baselineDemand,demand):0}),
    (t,d,v)=>({water:byVersion(v,oldSupply,baselineSupply,supply)}),r=>{reason=r;});
  return result||reason;
}
const grid={oldDemand:120,oldSupply:100,baselineDemand:180,baselineSupply:200,demand:241,supply:200};
assert.equal(assess(grid).historicalShortage,true);
assert.equal(assess({...grid,demand:240}),'load-not-worse');
assert.equal(assess({...grid,demand:239}),'load-not-worse');
assert.equal(assess({...grid,baselineDemand:201}),'v8-shortage');
assert.equal(assess({...grid,version:8}),'historical-shortage');
assert.equal(assess({...grid,version:9}),'historical-shortage');
assert.equal(assess({...grid,oldSupply:0}),'no-historical-supply');
assert.equal(assess({...grid,supply:0}),'no-connected-supply');
assert.equal(assess({...grid,demand:199}),'water-adequate');
assert.equal(assess({...grid,oldSupply:150}).historicalShortage,false);
assert.equal(assess({...grid,oldDemand:9007199254740990,oldSupply:9007199254740989,
  demand:9007199254740989,supply:9007199254740988}).historicalShortage,true);
// A disconnected water source and a manually stored source cannot be upgraded.
start({catalogue:8,map:[...copies('southerly-tower',5,4),{id:'wtower',lvl:1},{id:'pump',lvl:1}]});
const limited=cloneIn("LegacyWaterRepair.forCity(S,cityBuildings().map(b=>({...b,ok:b.t.id!=='pump'})),N,DEFS,resourceDemand,resourceSupply)");
assert.equal(limited,null,'the disconnected pump cannot make the historical grid eligible');
// Exhaustive allocations of real tower/pump outputs verify the fewest possible
// level increases, even close to capacity and when a pump and tower compete.
const outputs=[[0,60,75,96,123,156],[0,250,313,400,513,650]];
for(const startA of [1,2,3,4,5])for(const startB of [1,3,4])for(const startC of [2,4]){
 const producers=[{level:startA,index:9,output:outputs[0]},{level:startB,index:7,output:outputs[1]},
   {level:startC,index:3,output:outputs[1]}];
 const all=[];
 for(let a=startA;a<=5;a++)for(let b=startB;b<=5;b++)for(let c=startC;c<=5;c++){
  all.push({steps:a-startA+b-startB+c-startC,gain:outputs[0][a]-outputs[0][startA]+outputs[1][b]-outputs[1][startB]+outputs[1][c]-outputs[1][startC]});
 }
 for(let gap=1;gap<=810;gap+=7){
  const p=plan({version:9,oldSupply:1,oldDemand:1,supply:0,demand:gap,storedSupply:0,pumpSupply:650,producers});
  const eligible=all.filter(x=>x.gain>=gap);
  const expected=eligible.length?Math.min(...eligible.map(x=>x.steps)):Math.max(...all.map(x=>x.steps));
  assert.equal(p.upgrades.reduce((sum,x)=>sum+x.to-x.from,0),expected);
  assert.equal(p.shortfall,Math.max(0,gap-p.addedSupply));
  assert(p.addedSupply+p.stockPumps*p.pumpSupply>=gap);
 }
}
const html=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('service-worker.js','utf8');
// The normal bag and placement path can restore a paid-for or granted water
// building on a device that previously hid its design in the model viewer.
const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+a.length));
const hidden=vm.createContext({S:{storedBuildings:[{building:{id:'pump',lvl:5,purchaseCoins:0}}]},
  DEFS:{pump:{},wtower:{},house:{}},modelReady:()=>false,fpFree:()=>true,
  buildingLimitMessage:()=>null,isStop:()=>false,occupy:(i,j,t)=>{hidden.placed=t},
  dailyAction:()=>{},parkAndGreeneryIds:[],changed:()=>{},save:()=>{},snd:()=>{}});
vm.runInContext(section('let retainLegacyWater=','function modelReady(')+section('function bagEntryVisible(','\n')+'\n'+
  section('function restoreBuilding(','function showBagNotice('),hidden);
assert.equal(vm.runInContext("bagEntryVisible('pump')",hidden),false);
assert.equal(vm.runInContext("restoreBuilding(S.storedBuildings[0],4,5)",hidden),false);
vm.runInContext('retainLegacyWater=true',hidden);
assert(vm.runInContext("bagEntryVisible('pump')&&bagEntryVisible('wtower')&&!bagEntryVisible('house')",hidden));
assert(vm.runInContext('restoreBuilding(S.storedBuildings[0],4,5)',hidden));
assert.equal(hidden.S.storedBuildings.length,0);
assert.deepEqual(hidden.placed,{id:'pump',lvl:5,purchaseCoins:0});
const sequence=['deferLegacySave=(S.economyLab','(function catchUp()','if(Core.rebalance(S,ECON',
  'const catalogueChanged=migrateSizeCatalogue();','dashboardStatsReady=true;','deferLegacySave=false;','if(catalogueChanged)save();'];
let last=-1;for(const step of sequence){const next=html.indexOf(step,last+1);assert(next>last,step);last=next;}
assert.match(html,/function save\(\) \{ if\(deferLegacySave\|\|/);
for(const source of [html,sw])assert(source.includes('./legacy-water-repair.js?v=1'));
console.log('PASS legacy water repair: exact historical aggregate, existing/unused capacity, minimum upgrades, wallet, map, saved timestamps, offline settlement order, idempotence and PWA cache');
