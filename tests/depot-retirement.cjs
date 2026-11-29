'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const start=html.indexOf('function retireDeliveryDepots(');
const end=html.indexOf('\n}',start)+2;
const retire=Function('return '+html.slice(start,end))();
for(const size of [8,192]){
 const city={tiles:Array(size*size).fill(null),cash:500,stars:20,restockVouchers:3,
 storedBuildings:[{building:{id:'deliveryDepot'}},{building:{id:'house',lvl:3}}],items:{deliveryDepot:1,flowers:2}};
 const business={id:'bakery',pr:[{s:100,o:9000}]};
 city.tiles[size+1]={id:'deliveryDepot'};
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
 const migrated=JSON.stringify(city);retire(city);assert.equal(JSON.stringify(city),migrated);
}
console.log('Depot retirement preserves neighbours, deliveries and balances; repeated loads are safe.');
