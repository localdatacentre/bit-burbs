const assert=require('node:assert/strict'),vm=require('node:vm');
const {ctx,config,defs,quotes,Core,rates}=require('./size-catalogue.cjs');
const run=s=>vm.runInContext(s,ctx);
const scenarios=[
 ['starter',[...Array(4).fill({id:'house',lvl:1}),{id:'wind',lvl:1},{id:'wtower',lvl:1},{id:'bakery',lvl:1},{id:'books',lvl:1}],8],
 ['midgame',[...Array(3).fill({id:'quay',lvl:1}),{id:'nuclear',lvl:1},{id:'pump',lvl:1},{id:'skyscraper',lvl:1},{id:'coffee',lvl:1},{id:'hardware',lvl:1}],360],
 ['industrial',[...Array(2).fill({id:'southerly-tower',lvl:1}),{id:'nuclear',lvl:1},{id:'pump',lvl:1},{id:'space',lvl:1},{id:'warehouse',lvl:1}],600]
];
for(const [name,tiles,pop]of scenarios){
 ctx.fixture=JSON.parse(JSON.stringify(tiles));ctx.population=pop;
 run('S.tiles=fixture;S.pop=population;S.returningResidents=0;S.economyLab.sizeCatalogueVersion=8;derive();');
 assert.equal(run('D.cap'),pop,name+' housing');
 assert(run('D.list.every(b=>b.pow&&b.wat)'),name+' utilities');
 assert.equal(run('D.employed'),Math.min(pop,tiles.reduce((n,t)=>n+(config[t.id]?.jobs||0),0)),name+' staffing');
 const capital=tiles.reduce((n,t)=>n+quotes[t.id].first,0);
 console.log('CITY',JSON.stringify({name,capital,population:pop,jobs:run('D.jobs'),power:run('D.useP'),water:run('D.useW')}));
}
// Check both connected demand and delivered amounts. A shortage can reduce
// delivered power even when power demand is below the available generation.
function runCity(tiles,pop,version){
 ctx.fixture=tiles.map(t=>({...t}));
 ctx.population=pop;
 ctx.version=version;
 run('S.tiles=fixture;S.pop=population;S.returningResidents=0;S.economyLab.sizeCatalogueVersion=version;derive();');
}
function demand(){
 return JSON.parse(run('JSON.stringify([D.utilities.powerDemand,D.utilities.waterDemand])'));
}
const current=Core.UTILITY_CATALOGUE_VERSION;
const measured=[[30,30],[250,225],[424,385]];
for(const [i,[name,tiles,pop]] of scenarios.entries()){
 runCity(tiles,pop,current);
 assert.deepEqual(demand(),measured[i],name+' current demand');
 if(name==='industrial'){
  assert(run('D.utilities.water&&!D.utilities.power'));
  assert(run('D.useW<D.utilities.waterDemand'));
  run("S.tiles.find(t=>t.id==='pump').lvl=3;derive();");
  assert.equal(run('D.supW'),400);
 }
 assert(run('D.list.every(b=>b.pow&&b.wat)'),name+' supported');
 assert.equal(run('D.cap'),pop);
 assert.equal(run('D.employed'),Math.min(pop,run('D.jobs')));
}
runCity([{id:'hall',lvl:1}],0,current);
assert.deepEqual(demand(),[0,0]);
assert.equal(run('D.utilities.power||D.utilities.water'),false);
const homes=Object.keys(defs).filter(id=>defs[id].type==='home');
const businesses=Object.keys(config).filter(id=>id!=='gym');
ctx.fixture=[...homes.map(id=>({id,lvl:5})),...businesses.map(id=>({id,lvl:1})),{id:'nuclear',lvl:1},{id:'pump',lvl:1}];
const mixedCity=ctx.fixture.map(t=>({...t}));
ctx.population=homes.reduce((n,id)=>n+defs[id].residentCapacity[4],0);
run('S.tiles=fixture;S.pop=population;S.returningResidents=0;S.economyLab.sizeCatalogueVersion=8;derive();');
assert(run('D.cap>=D.jobs'),'One upgraded home of each type must support every business once');
assert(run('D.list.every(b=>b.pow&&b.wat)'),'Mixed catalogue utility support');
assert.equal(run('D.employed'),run('D.jobs'));
console.log('MIXED CITY',JSON.stringify({population:run('D.cap'),jobs:run('D.jobs'),power:run('D.useP'),water:run('D.useW')}));
assert.equal(config.space.jobs,227);assert.equal(config.warehouse.jobs,277);
for(const id of Object.keys(config))for(let level=1;level<=5;level++){
 const p=config[id],d=defs[id],at=1000000000,rate=Core.gross(d,{lvl:level},p.jobs,p,rates);
 if(!p.baseGross)continue;
 const city={economyLab:{balanceVersion:2,sizeCatalogueVersion:7,settled:at,lastAction:at}};
 const b={d,t:{id,lvl:level,pr:[{s:at+p.stock*60000,o:0}]},employees:p.jobs,ok:true,pow:true,wat:true};
 assert(Math.abs(Core.settle(city,[b],at+p.stock*60000,config,rates).coins-rate*p.stock)<1e-6);
 assert.equal(Core.settle(city,[b],at+p.stock*60000,config,rates).coins,0);
}
// Higher demand is visible to the simulation at each home upgrade level.
assert(run("resourceDemand({lvl:5},DEFS['southerly-tower']).pw")>run("resourceDemand({lvl:1},DEFS['southerly-tower']).pw"));
console.log('PASS starter, midgame and industrial workforce/utility budgets; all business levels, replay protection and scaling home demand');

assert.equal(Core.configFor({economyLab:{balanceVersion:2,sizeCatalogueVersion:3}},config).space.jobs,250);
assert.equal(Core.configFor({economyLab:{balanceVersion:2,sizeCatalogueVersion:4}},config).space.jobs,180);

assert.equal(config.skyscraper.jobs,151);

assert.equal(config.sundrop.jobs,126);

// A catalogue-wide city needs expanded water infrastructure after v8.
runCity(mixedCity,1410,current);
assert.deepEqual(demand(),[1185,1080]);
assert.equal(run('D.utilities.power'),false);
assert.equal(run('D.utilities.water'),true);
assert.equal(run('S.pop+S.returningResidents'),1410);
run("S.tiles.find(t=>t.id==='pump').lvl=5;S.tiles.push({id:'pump',lvl:4});derive();");
assert.equal(run('D.supW'),1163);
assert.equal(run('D.cap'),1410);
assert.equal(run('D.employed'),1396);
assert.equal(run('D.utilities.water'),false);

// An existing city fills the additional positions on migration, exactly once.
run('S.economyLab.sizeCatalogueVersion=5;derive();');
const employedBefore=run('D.employed');
const populationBefore=run('S.pop');
assert.equal(run('migrateSizeCatalogue()'),true);
assert.equal(run('D.employed'),run('D.jobs'));
assert(run('D.employed')>employedBefore);
assert.equal(run('S.pop'),populationBefore);
assert.equal(run('migrateSizeCatalogue()'),false);
const rewards=require('../city-reward-core.js');
for(const id of businesses){
 const p=config[id],old=Core.configFor({economyLab:{balanceVersion:2,sizeCatalogueVersion:5}},config)[id];
 for(let lvl=1;lvl<=5;lvl++){
  const full=Core.gross(defs[id],{lvl},old.jobs,old,rates);
  assert(Math.abs(Core.gross(defs[id],{lvl},p.jobs,p,rates)-full)<1e-8);
  assert(Math.abs(rewards.cityRate({tiles:[{id,lvl,hired:old.jobs}]})-.88*full*old.jobs/p.jobs)<1e-8);
 }
}
console.log('Migration employed',run('D.employed')-employedBefore,'additional existing residents');

// Existing cities settle against the old grid before the new load is applied.
ctx.fixture=scenarios[1][1].map(t=>t.id==='nuclear'?{...t,id:'wind'}:{...t});
run('S.tiles=fixture;S.pop=360;S.returningResidents=0;S.economyLab.sizeCatalogueVersion=7;derive();');
assert.equal(run('D.useP'),60);
assert(run('D.list.every(b=>b.pow&&b.wat)'));
assert.deepEqual(demand(),[60,45]);
run('S.economyLab.sizeCatalogueVersion=8;derive();');
assert.deepEqual(demand(),[165,45]);
assert.equal(run('D.utilities.power'),true);
const money=run('S.cash');
assert.equal(run('migrateSizeCatalogue()'),true);
assert.deepEqual(demand(),[250,225]);
assert(run('D.list.some(b=>!b.pow)'));
assert.equal(run('S.pop+S.returningResidents'),360);
assert.equal(run('S.cash'),money);
run("S.tiles.push({id:'solar2',lvl:1});derive();");
assert(run('D.list.every(b=>b.pow&&b.wat)'));
assert.equal(run('S.pop'),360);
assert.equal(run('D.employed'),run('D.jobs'));
assert.equal(run('migrateSizeCatalogue()'),false);
assert(run("resourceDemand({lvl:5},DEFS.space).pw>resourceDemand({lvl:1},DEFS.space).pw"));
// Catalogue cards quote the same level-one quantities as placed buildings.
run("buildTab='businesses';copies=0;");
const catalogue=run('buildHTML()');
assert.match(catalogue,/3 jobs · 5 power · 5 water/);
console.log('PASS old grid migration, demand versus delivery, starter headroom, water and power expansion, and catalogue quotes');
