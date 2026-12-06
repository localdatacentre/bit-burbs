'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const tiles = new Map(), daily = [], tutorials = [];
const key = (i,j) => i + ',' + j;
const S = {cash:0,tiles:[],storedBuildings:[]};
const lab = {nextId:0};
const ctx = vm.createContext({
  S, DEFS:{road:{type:'road'}}, cityDecorationIds:new Set(), parkAndGreeneryIds:[], parkSizes:{},
  starterLocked:()=>false,buildingLimitMessage:()=>'',modelReady:()=>true,isStop:()=>false,
  inB:(i,j)=>i>=0&&j>=0,isRoad:(i,j)=>tiles.get(key(i,j))?.id==='road',tileAt:(i,j)=>tiles.get(key(i,j)),
  setTile:(i,j,t)=>tiles.set(key(i,j),t),completesRoadSquare:()=>false,fpFree:(i,j)=>!tiles.has(key(i,j)),
  fpOf:()=>[1,1],newTile:id=>({id}),labState:()=>lab,occupy:(i,j,t)=>tiles.set(key(i,j),t),
  dailyAction:action=>daily.push(action),track:action=>tutorials.push(action),addXP:()=>assert.fail('Free roads cannot grant repeatable XP'),
  changed(){},snd(){},save(){},toast(){}
});
const start = source.indexOf('const ROAD_STYLES =');
const end = source.indexOf('const parkAndGreeneryIds',start);
vm.runInContext(source.slice(start,end),ctx);
for(const name of ['costOf','roundaboutPart','placeAt','demolitionRefund']) {
  const a=source.indexOf('function '+name+'(');
  vm.runInContext(source.slice(a,source.indexOf('\n}',a)+2),ctx);
}
for(const [i,style] of ['street','avenue','lane'].entries()){
  assert.equal(ctx.placeAt(i,2,'road',false,0,style),true);
  const tile=tiles.get(key(i,2));
  assert.equal(tile.id,'road');
  assert.equal(tile.roadStyle??'street','street');
  assert.equal(tile.purchaseCoins,0);
  assert.equal(ctx.demolitionRefund(tile),0);
}
assert.equal(S.cash,0);
assert.deepEqual(daily,['buildRoad','buildRoad','buildRoad']);
assert.deepEqual(tutorials,['road','road','road']);
const legacy = {id:'road',purchaseCoins:23,labId:'old-road'};
tiles.set('5,5',legacy);
assert.equal(ctx.placeAt(5,5,'road',false,0,'street'),false);
for(const style of ['avenue','lane','street']){
  assert.equal(ctx.placeAt(5,5,'road',false,0,style),false);
  assert.equal(tiles.get('5,5'),legacy);
  assert.deepEqual(JSON.parse(JSON.stringify(legacy)),{id:'road',purchaseCoins:23,labId:'old-road'});
}
assert.equal(legacy.purchaseCoins,23);
assert.equal(ctx.demolitionRefund(legacy),0);
assert.equal(daily.length,3);
assert.equal(tutorials.length,3);
assert.equal(ctx.placeAt(-1,1,'road',false,0,'avenue'),false);
assert.deepEqual(Array.from(vm.runInContext('Object.keys(ROAD_STYLES)',ctx)),['street','roundabout']);
assert.equal(ctx.knownRoadStyle('lane'),'street');
assert.equal(ctx.knownRoadStyle('avenue'),'street');
console.log('PASS free Road and Roundabout catalogue, legacy road aliases and no extra build credit or refunds');
