'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
function extract(name) {
  const start = html.indexOf('function ' + name + '(');
  assert(start >= 0, name);
  for (let i = html.indexOf('{', start) + 1; i < html.length; i++) {
    if (html[i] !== '}') continue;
    const candidate = html.slice(start, i + 1);
    try { new vm.Script('(' + candidate + ')'); } catch { continue; }
    return candidate;
  }
  throw Error('Missing function ' + name);
}
const names = ['parkSpec','parkSlots','parkingWorld','parkingGateTile','roadRequired','roadNearFP','missingGateRoad',
  'carSegment','carPosition','roundaboutPath','parkingGap','chooseParkingGate','startParking','parkingPath',
  'leaveParking','updateParking','modelReady','ownedModelReady','stopCount','buildingLimitMessage','costOf','demolitionRefund'];
const parkSizes = {parkSmall:2, parkLarge:3, parkXL:4};
const N = 64, S = {tiles:[], storedBuildings:[]}, traffic = [];
const DEFS = Object.fromEntries(Object.entries(parkSizes).map(([id,size]) => [id,{fx:size,fy:size+1,type:'decor'}]));
const finishedModels = new Set(), deletedModelIds = new Set(Object.keys(parkSizes));
let entry, blocked;
const ctx = vm.createContext({parkSizes,DEFS,N,S,traffic,buses:[],directions:[[1,0],[0,1],[-1,0],[0,-1]],
  finishedModels,deletedModelIds,retainLegacyWater:false,isDriveShop:()=>false,isStop:()=>false,
  isRoad:(x,y)=>entry?.i===x && entry.j===y, junctionAvailable:()=>!blocked});
vm.runInContext(names.map(extract).join('\n'),ctx);
const release = html.match(/for\(const id of Object\.keys\(parkSizes\)\)\{[^}]+\}/);
assert(release, 'Restored catalogue must resolve earlier concept-only reviews');
vm.runInContext(release[0],ctx);
const transport = html.match(/\['transport', 'Roads & Transport', \[([^\]]+)\]\]/)[1];
vm.runInContext('Math.random=()=>0',ctx);
for(const id of Object.keys(parkSizes)) {
  assert(transport.includes("'"+id+"'"));
  assert(ctx.modelReady(id) && ctx.ownedModelReady(id));
  assert.equal(ctx.costOf(id),0);assert.equal(ctx.demolitionRefund({id}),0);
  S.storedBuildings=[{building:{id}}];assert.match(ctx.buildingLimitMessage(id),/My Items/);
  assert.equal(ctx.buildingLimitMessage(id,true),'');S.storedBuildings=[];
  S.tiles=[{id}];assert.match(ctx.buildingLimitMessage(id),/placed/);S.tiles=[];
  for(let turn=0;turn<4;turn++) {
    const spec=ctx.parkSpec(id), slots=ctx.parkSlots(spec);
    const p={i:21,j:22,t:{id,turned:turn},turn,spec,dir:(turn+3)%4,x:8,y:spec.h};
    const mouth=ctx.parkingGateTile(p.i,p.j,id,turn);
    entry={i:mouth.i+2,j:mouth.j};assert.equal(ctx.roadRequired(id),true);
    assert.equal(ctx.roadNearFP(p.i,p.j,id,turn),false);
    entry=mouth;assert.equal(ctx.roadNearFP(p.i,p.j,id,turn),true);
    const road={...entry,arms:[turn,(turn+2)%4]};
    const other={...p,t:{id},dir:(turn+2)%4};
    const map={roads:new Map([[road.j*N+road.i,road]]),parking:new Map([[road,[other,p]]]),parkingDemo:true};
    assert.equal(ctx.chooseParkingGate([other,p],turn),p);
    // Both the nearest and the furthest stall must have a complete route back to the road.
    for(const slot of [slots[0],slots.at(-1)]) {
      const car={alpha:1,half:.36,entryWait:{target:p.t}};traffic.splice(0,traffic.length,car);
      assert(ctx.startParking(car,road,turn,map));assert.equal(car.parking.p,p);
      car.parking.slot=slot;car.parking.path=ctx.parkingPath(p,slot,false);
      const end=ctx.parkingWorld(p,slot.x,slot.y);
      assert(Math.hypot(end.x-car.parking.path.at(-1).x,end.y-car.parking.path.at(-1).y)<1e-6);
      let waited=false,blockedTicks=0,merged=false;
      for(let tick=0;tick<4500;tick++) {
        const state=car.parking;
        if(state.leg===0 && !state.depart)waited=true;
        blocked=!!state.depart && state.leg===state.path.length-1 && !state.merging && blockedTicks<8;
        if(blocked)blockedTicks++;
        assert(ctx.updateParking(car,map,1/30,tick/30));
        if(blocked)assert(!state.merging,'Must wait before entering an occupied junction');
        if(!car.parking){assert(car.gateTail);merged=true;break;}
      }
      assert(waited && blockedTicks===8 && merged, id+' rotation '+turn+' must enter, park, yield and merge');
    }
  }
}
console.log('PASS restored car parks, original saved inventory, free quotes, shared entrances, gate markings aligned with traffic and safe exits for all footprints and rotations');
