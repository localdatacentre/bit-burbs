'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const aliases=['deliveryDepot','delivery-depot'];
const rendererStart=html.lastIndexOf('<script>',html.indexOf('const SPRK='))+8;
const renderers=[
 html.slice(rendererStart,html.indexOf('</script>',rendererStart)),
 fs.readFileSync(path.join(root,'exchange-art/building-renderer.js'),'utf8')
];
for(const source of renderers){
 const ctx=vm.createContext({window:{},BBStreetArt:require('../road-art.js')});
 const renderer=vm.runInContext(source+';SPRK',ctx);
 for(const id of aliases)for(const suffix of ['','-turn1','-turn2','-turn3']){
  assert.equal(renderer.render(id+suffix),null,'Retired art must be absent from both renderers');
 }
}
const catalogue=vm.createContext({
 parkSizes:{},ECON:JSON.parse(html.match(/window.BB_ECONOMY=(\{.*?\});<\/script>/)[1]),
 localStorage:{getItem:key=>key==='bit-burbs:all-model-review:2'
  ?JSON.stringify(aliases.map(id=>({id,choice:'keep'}))):null}
});
vm.runInContext(html.slice(html.indexOf('const catalogueState='),html.indexOf('const EXPAND =')),catalogue);
for(const id of aliases){
 catalogue.id=id;
 assert.equal(vm.runInContext('modelReady(id)||finishedModels.has(id)||Object.hasOwn(DEFS,id)||BUILD_TABS.some(tab=>tab[2].includes(id))',catalogue),false);
}
assert(vm.runInContext("modelReady('warehouse')&&Object.hasOwn(DEFS,'warehouse')",catalogue),'Parcel Prime remains available');
const start=html.indexOf('function retireDeliveryDepots(');
const end=html.indexOf('\n}',start)+2;
const retire=Function('return '+html.slice(start,end))();
assert(html.indexOf('retireDeliveryDepots(S);')<html.indexOf('reconcileLotSizes(S);'));
for(const size of [8,192])for(const id of aliases){
 const city={tiles:Array(size*size).fill(null),cash:500,stars:20,restockVouchers:3,
  storedBuildings:[{building:{id}},{building:{id:'house',lvl:3}}],
  items:{[id]:1,flowers:2},shopItems:{[id]:2,park:3}};
 const business={id:'bakery',pr:[{s:100,o:9000}]};
 city.tiles[size+1]={id};
 city.tiles[size+2]={id:'_occ',ref:[1,1]};
 city.tiles[2*size+1]=business;
 city.tiles[2*size+2]={id:'_occ',ref:[1,2]};
 retire(city);
 assert.equal(city.tiles[size+1],null);assert.equal(city.tiles[size+2],null);
 assert.equal(city.tiles[2*size+1],business);
 assert.deepEqual(city.tiles[2*size+2],{id:'_occ',ref:[1,2]});
 assert.deepEqual(business.pr,[{s:100,o:9000}]);
 assert.deepEqual([city.cash,city.stars,city.restockVouchers],[500,20,3]);
 assert.deepEqual(city.storedBuildings,[{building:{id:'house',lvl:3}}]);
 assert.deepEqual(city.items,{flowers:2});
 assert.deepEqual(city.shopItems,{park:3});
 const migrated=JSON.stringify(city);retire(city);assert.equal(JSON.stringify(city),migrated);
}
console.log('PASS Depot art and listings retired; historical approvals, city footprints, business deliveries, other inventory and balances verified.');
