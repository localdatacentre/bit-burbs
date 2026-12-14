'use strict';
const assert=require('node:assert/strict');
const {create}=require('../city-incidents.js');

function roadRun(count=7,vertical=false){
 const roads=new Map();
 const dir=vertical?1:0;
 for(let n=0;n<count;n++){
  const arms=[];
  if(n<count-1)arms.push(dir);
  if(n)arms.push(dir+2);
  roads.set(n,{i:vertical?2:n,j:vertical?n:2,arms,roadStyle:'street'});
 }
 return {roads,buildings:[],stops:[],parking:new Map(),drives:new Map()};
}
const options={enabled:true,random:()=>.2,buildings:{house:{type:'home'}}};
const homes=[{i:3,j:1,t:{id:'house'}},{i:3,j:3,t:{id:'house'}},
             {i:3,j:4,t:{id:'house'}},{i:1,j:4,t:{id:'house'}}];
const scenes={
 // The live speed patrol is exercised with moving cars in speed-patrol.cjs.
 breath:['police','motorist','breath','officer','driver'],
 arrest:['police','officer','driver'],
 crash:['ambulance','motorist','paramedic','driver'],
 fire:['firetruck','fire','smoke','firefighter']
};

for(const [kind,cast] of Object.entries(scenes)){
 const director=create();
 const map=roadRun();
 map.buildings=homes.slice(0,2);
 const snapshot=JSON.stringify([...map.roads.values(),...map.buildings]);
 assert(director.start(kind,map,options));
 assert(!director.start(kind,map,options),'only one scene at a time');
 const {duration,x,y,dir}=director.current();
 assert(duration>=20&&duration<=30);
 const blocks=director.blockers();
 assert(blocks.length>=3);
 assert(blocks.every(b=>b.angle===dir*Math.PI/2&&b.half>0));
 const seen=new Set();
 const travel=new Map();
 let spray=false,arrived=false,left=false,escort=false;
 for(let n=0;n<duration*10-1;n++){
  director.update(.1,map,options);
  const people=[];
  for(const p of director.objects()){
   assert(Number.isFinite(p.alpha)&&p.alpha>0&&p.alpha<=1);
   assert(p.x>=0&&p.x<7&&p.y>=2&&p.y<3,'stay within street');
   assert([0,1,2,3].includes(p.dir));
   seen.add(p.role||p.kind);
   if(p.kind==='person'){
    if(p.role==='driver')assert.equal(p.skin,1,'same neighbour throughout the scene');
    else assert.equal(p.skin,undefined,'uniformed service role');
    people.push(p);
    const prev=travel.get(p.role)||0;
    assert(p.travel>=prev&&p.travel-prev<.06,'walk in continuous steps');
    assert(Math.abs(Math.abs(p.y-y)-.44)<.001,'stay on footpath');
    travel.set(p.role,p.travel);
   }
   if(p.spray){assert(map.buildings.includes(p.spray.building));spray=true;}
   if(p.kind==='fire'||p.kind==='smoke'){
    assert(map.buildings.includes(p.building));
    assert(p.scale>0&&p.scale<=1);
   }
   if(['police','ambulance','firetruck'].includes(p.kind)){
    const u=(p.x-x)*(dir===0?1:-1);
    if(u<-.8)arrived=true;
    if(u>.5)left=true;
   }
  }
  if(people.length===2&&people.every(p=>p.walking&&p.dir===(dir+2)%4))escort=true;
 }
 for(const k of cast)assert(seen.has(k),kind+' missing '+k);
 assert(arrived&&left,'responders drive in and leave');
 if(kind==='fire')assert(spray);
 if(kind==='arrest')assert(escort);
 director.update(1,map,options);
 assert.equal(director.current(),null);
 assert.equal(director.objects().length,0);
 assert.equal(director.blockers().length,0);
 assert.equal(JSON.stringify([...map.roads.values(),...map.buildings]),snapshot,'city remains unchanged');
}
for(const [dir,house] of [[0,homes[0]],[2,homes[1]],[1,homes[2]],[3,homes[3]]]){
 const d=create(),map=roadRun(7,!!(dir%2));
 map.buildings=[house];
 assert(d.start('fire',map,options));
 assert.equal(d.current().dir,dir,'fire truck dispatches to the kerb beside the affected home');
 d.update(10,map,options);
 assert(d.objects().some(p=>p.kind==='fire'&&p.building===house));
}

const d=create(),map=roadRun(3),middle=map.roads.get(1);
assert(!d.start('fire',map,options),'no available buildings');
assert(!d.start('invalid',map,options));
assert(!d.start('speed',roadRun(2),options),'short streets');
assert(!d.start('crash',map,{...options,traffic:[{x:1.5,y:2.3}]}));
assert(!d.start('crash',map,{...options,buses:[{x:1.5,y:2.3}]}));
map.stops.push({x:1,y:2,dx:1,dy:0});
assert(!d.start('speed',map,options));map.stops.pop();
map.parking.set(middle,[]);
assert(!d.start('arrest',map,options));map.parking.clear();
map.drives.set(middle,[]);
assert(!d.start('breath',map,options));map.drives.clear();
middle.roadStyle='roundabout';
assert(!d.start('speed',map,options));middle.roadStyle='street';
middle.arms=[0,1];assert(!d.start('crash',map,options),'corners');
middle.arms=[0,1,2];assert(!d.start('crash',map,options),'junctions');
middle.arms=[0,2];assert(d.start('crash',map,options));
d.update(1,roadRun(),options);
assert.equal(d.current(),null,'road edit interrupts event immediately');
assert.equal(d.blockers().length,0);

const fast={random:()=>0};
d.reset();
d.update(29,map,fast);assert.equal(d.current(),null);
d.update(1,map,fast);const first=d.current().kind;
d.update(30,map,fast);assert.equal(d.current(),null);
d.update(59,map,fast);assert.equal(d.current(),null);
d.update(1,map,fast);assert.notEqual(first,d.current().kind,'never repeat immediately');
d.update(1,map,{enabled:false});assert.equal(d.current(),null);assert.equal(d.blockers().length,0);
const visible=roadRun(12);
assert(d.start('crash',visible,{...options,visible:x=>x===1.5}));
assert.equal(d.current().x,1.5,'prefer visible road');
console.log('PASS: four timed scenes, footpaths, safe sites, single lane reservations, cooldowns and cleanup');

// Exercise the live car-following logic. The current lane queues behind the
// response team, while the opposite lane stays open. No car is consumed.
const testFs=require('node:fs'),vm=require('node:vm');
const source=testFs.readFileSync('index.html','utf8');
const avenue=roadRun(11),N=32;
avenue.roads=new Map([...avenue.roads.values()].map(r=>[r.j*N+r.i,r]));
const scene=create(),westbound=2,eastbound=0;
assert(scene.start('arrest',avenue,{random:()=>.99,visible:x=>x===5.5}));
assert.equal(scene.current().dir,eastbound);
const context=vm.createContext({N,traffic:[],buses:[],nextCar:999,S:{pop:0},incidentDirector:scene,
 directions:[[1,0],[0,1],[-1,0],[0,-1]],streetMap:()=>avenue,startDriveVisit:()=>false});
vm.runInContext(source.slice(source.indexOf('function carSegment('),source.indexOf('function drawParkedApproach(')),context);
function car(i,dir){
 const road=avenue.roads.get(N*2+i),seg=context.carSegment(road,dir,dir);
 const c={seg,travel:.2,half:.36,speed:.6,cruise:.72,alpha:1,...seg.point(.2)};
 context.traffic.push(c);
 return c;
}
const waiting=car(1,eastbound),passing=car(9,westbound);
const drive=()=>{for(let n=0;n<70;n++)context.updateCars(.05,n*.05,scene.blockers());};
drive();
assert(waiting.x<2&&waiting.speed<.01,'responding lane queues');
assert(passing.x<8,'opposite lane passes');
scene.reset();drive();
assert(waiting.x>3.2&&context.traffic.length===2,'normal flow resumes after clearing');
console.log('PASS: response lane yields and releases, opposite lane stays open');

for(const kind of ['crash','breath'])for(let m=0;m<4;m++)for(let paint=0;paint<4;paint++){
 const map=roadRun(),scene=create();
 let count=0;
 scene.start(kind,map,{random:()=>{count++;return .93;}});
 scene.reset();
 const picks=[(m+.25)/4,(paint+.25)/4];
 if(kind==='crash')picks.push(((m+1)%4+.25)/4,.31);
 let skip=count-picks.length;
 const opts={random:()=>skip-- > 0 ? .93 : picks.shift()};
 assert(scene.start(kind,map,opts));
 const turns=new Set(),signals=new Set();
 let braking=false;
 for(let i=1;i<=400;i++){
   scene.update(.05,map,opts);
   const cars=scene.objects().filter(o=>o.kind==='motorist');
   const driver=cars.at(-1);
   assert.equal(driver.base,m*16);
   assert.equal(driver.finish,paint);
   const {motion}=driver;
   if(motion.braking)braking=true;
   turns.add(motion.steer);
   signals.add(motion.signal);
   if(kind==='crash'){
     assert.equal(cars.length,2);
     assert.equal(cars[0].base,((m+1)%4)*16);
     assert.equal(motion.damage,motion.age>=0?1:0);
     assert.equal(cars[0].motion.damage,motion.age>=0?2:0);
     if(i===53){
       const lengths=require('../city-incidents.js').carLengths;
       const gap=Math.hypot(driver.x-cars[0].x,driver.y-cars[0].y);
       assert(Math.abs(gap-(lengths[m]+lengths[(m+1)%4])/64)<.001);
     }
   }
 }
 assert(braking&&turns.has(-1)&&signals.has(0));
 if(kind==='crash')assert(signals.has(3));
 else assert(turns.has(1)&&signals.has(1)&&signals.has(2));
}
