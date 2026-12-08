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
const v9=Core.UTILITY_CATALOGUE_VERSION;
const measured=[[30,30],[250,225],[424,385]];
for(const [i,[name,tiles,pop]] of scenarios.entries()){
 runCity(tiles,pop,v9);
 assert.deepEqual(demand(),measured[i],name+' v9 demand');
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
runCity([{id:'hall',lvl:1}],0,v9);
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
 const city={economyLab:{balanceVersion:2,sizeCatalogueVersion:Core.PARCEL_CATALOGUE_VERSION,settled:at,lastAction:at}};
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
runCity(mixedCity,1410,v9);
assert.deepEqual(demand(),[1185,1080]);
assert.equal(run('D.utilities.power'),false);
assert.equal(run('D.utilities.water'),true);
assert.equal(run('S.pop+S.returningResidents'),1410);
run("S.tiles.find(t=>t.id==='pump').lvl=5;S.tiles.push({id:'pump',lvl:4});derive();");
assert.equal(run('D.supW'),1163);
assert.equal(run('D.cap'),1410);
assert.equal(run('D.employed'),1396);
assert.equal(run('D.utilities.water'),false);

// Upgrade water supply before the separate staffing-only migration below.
run("S.tiles.find(t=>t.id==='pump'&&t.lvl===4).lvl=5;");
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
  const expected=full*(id==='warehouse'?13/12:1);
  assert(Math.abs(Core.gross(defs[id],{lvl},p.jobs,p,rates)-expected)<1e-8);
  assert(Math.abs(rewards.cityRate({tiles:[{id,lvl,hired:old.jobs}]})-.88*Core.gross(defs[id],{lvl},old.jobs,p,rates))<1e-8);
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
run('S.economyLab.sizeCatalogueVersion=9;derive();');
assert.deepEqual(demand(),[250,225]);
const money=run('S.cash');
assert.equal(run('migrateSizeCatalogue()'),true);
assert.deepEqual(demand(),[250,248]);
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
assert.match(catalogue,/3 jobs · Power 0\.5 units · Water 0\.5 units/);
console.log('PASS old grid migration, demand versus delivery, starter headroom, water and power expansion, and catalogue quotes');

// Use the same layout and generator levels for each before/after comparison.
const waterScenarios=[
 [scenarios[0],30,30,60],
 [scenarios[1],225,248,250],
 [scenarios[2],385,429,400],
 [['mixed',mixedCity,1410],1080,1181,1163]
];
for(const [[name,buildings,pop],oldWater,newWater,waterSupply] of waterScenarios){
 const tiles=buildings.map(t=>({...t}));
 if(name==='industrial')tiles.find(t=>t.id==='pump').lvl=3;
 if(name==='mixed'){
  tiles.find(t=>t.id==='pump').lvl=5;
  tiles.push({id:'pump',lvl:4});
 }
 runCity(tiles,pop,v9);
 const oldPower=demand()[0];
 const powerSupply=run('D.supP');
 const priorWallet=run('JSON.stringify([S.cash,S.stars,S.level,S.xp,S.economyLab.settled])');
 assert.deepEqual(demand(),[oldPower,oldWater]);
 assert.equal(run('D.supW'),waterSupply);
 assert.equal(run('D.utilities.water'),false);
 assert.equal(run('migrateSizeCatalogue()'),true);
 assert.equal(run('S.economyLab.sizeCatalogueVersion'),Core.PARCEL_CATALOGUE_VERSION);
 assert.deepEqual(demand(),[oldPower,newWater]);
 assert.equal(run('D.supP'),powerSupply);
 assert.equal(run('D.supW'),waterSupply);
 assert.equal(run('D.utilities.water'),newWater>waterSupply);
 assert.equal(run('S.pop+(S.returningResidents||0)'),pop);
 assert.equal(run('JSON.stringify([S.cash,S.stars,S.level,S.xp,S.economyLab.settled])'),priorWallet);
 assert.equal(run('migrateSizeCatalogue()'),false);
 if(newWater>waterSupply){
  run("S.tiles.push({id:'wtower',lvl:1});derive();");
  assert.equal(run('D.utilities.water'),false);
  assert.equal(run('D.employed'),Math.min(pop,run('D.jobs')));
 }
 console.log(name,'water demand',oldWater,'→',newWater,'with',waterSupply,'supplied');
}

// Check every level and footprint, including water-free buildings and rotated lots.
const inspect=version=>{
 ctx.version=version;
 return JSON.parse(run(`S.economyLab.sizeCatalogueVersion=version;JSON.stringify(Object.values(DEFS).flatMap(d=>
  [1,2,3,4,5].map(lvl=>({area:(d.fx||1)*(d.fy||1),...resourceDemand({lvl,turned:1},d),...resourceSupply({lvl},d)}))))`));
};
const beforeWater=inspect(v9),afterWater=inspect(Core.WATER_CATALOGUE_VERSION);
for(const [i,old] of beforeWater.entries()){
 const newer=afterWater[i],percent=old.area===1?0:old.area>=9?12:10;
 assert.deepEqual(newer,{...old,wa:old.wa+Math.floor(old.wa*percent/100)});
}
