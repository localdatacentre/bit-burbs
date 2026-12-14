'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {create,carLengths}=require('../city-incidents.js');
const html=fs.readFileSync('index.html','utf8');
const cars=html.slice(html.indexOf('function carSegment('),html.indexOf('function drawParkedApproach('));
const directions=[[1,0],[0,1],[-1,0],[0,-1]],N=40;
function fixture(dir,cover=true){
 const [dx,dy]=directions[dir],back=(dir+2)%4;
 const roads=new Map(),road=k=>roads.get(N*(16+k*dy)+16+k*dx);
 for(let k=-6;k<=9;k++){
   const i=16+k*dx,j=16+k*dy,arms=k===-6?[dir]:k===9?[back]:[dir,back];
   roads.set(N*j+i,{i,j,arms,roadStyle:'street'});
 }
 const buildings=cover?[{i:16+dy,j:16-dx,t:{id:'tree'}}]:[];
 const map={roads,buildings,parking:new Map(),drives:new Map(),starts:[...roads.values()]};
 const traffic=[],options={traffic,random:()=>.93,visible:(x,y)=>x===16.5&&y===16.5};
 const ctx=vm.createContext({N,directions,S:{pop:4},nextCar:400,traffic,buses:[],streetMap:()=>map,
   openDrive:()=>false,startDriveVisit:()=>false});
 vm.runInContext(cars,ctx);
 const scene=create();
 assert(scene.start('speed',map,options));
 assert.equal(scene.current().dir,dir);
 const along=o=>(o.x-16.5)*dx+(o.y-16.5)*dy;
 function add(n,base,cruise,heading=dir){
   const seg=ctx.carSegment(road(n),heading,heading);
   const car={frames:16,base,cruise,speed:cruise,alpha:1,travel:.5,seg,half:.36,...seg.point(.5)};
   traffic.push(car);
   return car;
 }
 let time=0;
 function tick(dt){
   scene.update(dt,map,options);
   ctx.updateCars(dt,time+=dt,scene.blockers(),scene.patrol());
   return scene.current();
 }
 const across=o=>(o.x-16.5)*dy-(o.y-16.5)*dx;
 return {add,tick,traffic,scene,map,options,along,across,ctx};
}
for(const dir of [0,1,2,3]){
 const {add,tick,traffic,scene,along,across}=fixture(dir);
 const passed=new Set(),devices=new Set();
 const hz=[60,30,15,10][dir],phases=new Set(),poses=new Set(),sounds=[],numbers=new Set();
 let normal,fast,behind,oncoming,stopped=false,queued=false,otherPassed=false,released=false,covered=false;
 for(let i=0;i<hz*46;i++){
   if(i===7*hz)normal=add(-4,((dir+2)%4)*16,.65);
   if(i===11.2*hz)fast=Object.assign(add(-4,dir*16,.75),{finish:3-dir});
   if(i===10*hz)oncoming=add(1,32,.68,(dir+2)%4);
   if(i===16*hz)behind=add(-4,48,.70);
   const state=tick(1/hz);
   if(!state)continue;
   phases.add(state.phase);
   sounds.push(...state.sounds);
   if(state.reading)numbers.add(state.reading);
   const actors=scene.objects();
   assert(!actors.some(v=>v.kind==='civilian'),'no stand-in for the real driver');
   const officer=actors.find(v=>v.role==='officer'),police=actors.find(v=>v.kind==='police');
   if(officer?.radar)poses.add(officer.radar);
   if(officer?.tablet){
     assert(state.phase==='talk'&&!officer.walking&&!officer.radar);
     devices.add(officer.tablet);
   }
   if(actors.some(v=>v.kind==='shrub'))covered=true;
   if(police)assert.equal(police.lights,['chase','talk'].includes(state.phase),'lightbar phase');
   if(state.phase==='watch')assert.equal(scene.blockers().length,0,'checks leave the carriageway clear');
   if(police&&['setup','watch','pack'].includes(state.phase)){
     assert(across(police)>.44&&across(police)<.5,'patrol straddles the kerb');
     for(const car of [normal,fast]){
       if(!car)continue;
       const distance=along(car)-along(police);
       const end=(carLengths[0]+carLengths[car.base/16])/(2*32);
       if(Math.abs(distance)>end)continue;
       // Leave at least 15 native pixels between centres. Ten cover body
       // widths, the rest prevent a visible sprite switch at equal depth.
       assert((across(police)-across(car))*32>=15,'clearance until rear bumper passes');
       if(distance>0)passed.add(car);
     }
   }
   if(oncoming&&along(oncoming)<-2)otherPassed=true;
   if(normal&&state.reading===47)assert.equal(normal.speed,.65,'ordinary driver keeps going');
   if(state.phase==='chase'||state.phase==='talk'){
     assert(traffic.includes(fast)&&fast.base===dir*16&&fast.finish===3-dir,'same car and paint for entire pursuit');
     assert(along(fast)>along(police)+.8,'unit follows, never overtakes');
   }
   if(state.phase==='talk'){
     assert(fast.speed<.02&&Math.abs(along(fast)-5.56)<.01);
     stopped=true;
     if(behind&&behind.speed<.01&&along(behind)<along(police)-.7)queued=true;
   }
   if(state.phase==='leave'&&fast?.speed>.35&&behind?.speed>.35)released=true;
 }
 assert.deepEqual([...phases],['patrol','setup','watch','pack','chase','talk','leave']);
 assert.deepEqual([...numbers],[47,54]);
 assert.deepEqual([...devices],['tabletRaise','tablet','tabletTap','tabletLower']);
 assert.deepEqual([...poses],['carry','raise','aim','caught','lower']);
 assert.deepEqual(sounds,['coast','radar','passby','radar','passby','stow','chirp','pullaway','police','passby']);
 assert(passed.has(normal)&&passed.has(fast),'both drivers clear the patrol');
 assert(covered&&stopped&&otherPassed&&queued&&released);
 assert(!scene.current()&&!scene.blockers().length&&!scene.patrol());
}
for(const mode of ['empty','slow','disable','edit','automatic']){
 const {scene,add,tick,traffic,ctx,map,options}=fixture(0,false);
 const expected=mode==='disable'||mode==='edit';
 let checked=false,merged=false;
 for(let i=0;i<500;i++){
   if(i===70&&mode==='slow')add(-4,0,.655);
   if(i===72&&mode==='automatic'){
     ctx.nextCar=0;tick(.1);
     assert.equal(traffic[0].seg.inDir,0);
     assert.equal(traffic.length,1);
     assert(traffic[0].cruise>=.63&&traffic[0].cruise<=.76);
     assert(!scene.patrol().canStart({x:16.5,y:16.31}));
     break;
   }
   if(i===70&&expected)add(-4,0,.75);
   if(i===148&&expected){
     scene.update(.1,mode==='edit'?{...map}:map,{...options,enabled:mode!=='disable'});
     assert.equal(scene.current(),null);assert(!scene.patrol());
     const x=traffic[0].x;
     tick(.1);assert(traffic[0].x>x,'car is released immediately');
     break;
   }
   const state=tick(.1);if(!state)break;
   assert(!scene.objects().some(v=>v.kind==='shrub'),'bare street stays bare');
   if(state.reading)checked=true;
   if(state.phase==='merge')merged=true;
   if(!expected)assert(!state.sounds.includes('police')&&state.phase!=='chase');
 }
 if(mode!=='automatic'){
   if(!expected)assert(merged);
   assert.equal(checked,mode!=='empty');
   assert.equal(scene.blockers().length,0);
 }
}
console.log('PASS: live patrol, regular trips, four headings, measured speeds, cover, audio, chase, empty streets, cancellation and release');
