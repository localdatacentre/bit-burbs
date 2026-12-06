'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),N=32,directions=[[1,0],[0,1],[-1,0],[0,-1]];
const art=require('../road-art.js');
require('../road-signals.js');
const signals=globalThis.BBTrafficSignals;
let seed=48271;
const math=Object.create(Math);math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
let map;
const ctx=vm.createContext({directions,N,traffic:[],buses:[],nextCar:1e5,S:{pop:0},Math:math,
 streetMap:()=>map,signalLamp:signals.lamp,BBStreetArt:art,startDriveVisit:()=>false,startParking:()=>false});
const code=html.slice(html.indexOf('function carSegment('),html.indexOf('function drawParkedApproach('));
vm.runInContext(code,ctx);
const i=10,j=10,key=j*N+i;
const cycleSteps=42*20;
for(const dir of directions){
 const lamps=Array.from({length:cycleSteps+1},(_,s)=>signals.lamp(i,j,dir[0],s*.05));
 assert.deepEqual(new Set(lamps),new Set([0,1,2]));
 for(let k=1;k<lamps.length;k++)if(lamps[k]!==lamps[k-1])assert.equal(lamps[k],(lamps[k-1]+2)%3,'green → amber → red → green');
}
let allRed=0;
for(let step=0;step<cycleSteps;step++){
 const x=signals.lamp(i,j,1,step*.05),y=signals.lamp(i,j,0,step*.05);
 assert(x===0||y===0,'perpendicular traffic cannot receive green or amber simultaneously');
 if(x===0&&y===0)allRed++;
}
assert.equal(allRed,80,'two 2-second all-red intervals per 42-second cycle');
const heads=[];signals.heads(heads,i,j,[0,1,2,3]);
assert.equal(heads.length,4);
for(const head of heads){
 const x=head.x-i-.5,y=head.y-j-.5;
 assert(x*head.dx+y*head.dy>.43,'post beside the incoming stop line');
 assert(y*head.dx-x*head.dy>.4,'post on incoming driver’s left');
}
// Render the actual native pixels through all four camera rotations. A driver-facing
// head has one lit lens. From the opposite side the same pole shows a plain metal back.
global.document={createElement(){
 const colors=new Set();
 const ctx={fillRect(){colors.add(this.fillStyle);}};
 return {colors,getContext:()=>ctx};
}};
const neutral=color=>color;
for(let rotation=0;rotation<4;rotation++){
 const project=(u,v)=>{
  const [x,y]=[[u,v],[-v,u],[-u,-v],[v,-u]][rotation];
  return {x:(x-y)*32,y:(x+y)*16};
 };
 for(const active of [0,1,2]){
  let faces=0;
  for(const head of heads){
   let painted;
   const screen={save(){},restore(){},drawImage(bitmap){painted=bitmap;}};
   signals.paint(screen,project,1,neutral,head,active);
   assert.equal(painted.width,9);
   assert.equal(painted.height,23);
   const facing=project(head.x+head.dx,head.y+head.dy).y>project(head.x,head.y).y;
   const lit=signals.on.filter(col=>painted.colors.has(col));
   assert.deepEqual(lit,facing?[signals.on[active]]:[]);
   if(facing){
    faces++;
    assert.equal(signals.off.filter(col=>painted.colors.has(col)).length,2);
   }
  }
  assert.equal(faces,2);
 }
}
function crossroads(arms=[0,1,2,3],style='street'){
 const roads=new Map();
 const put=(x,y)=>roads.set(y*N+x,{i:x,j:y,roadStyle:style});
 put(i,j);
 for(const dir of arms){const [dx,dy]=directions[dir];for(let n=1;n<=5;n++)put(i+dx*n,j+dy*n);}
 for(const r of roads.values())r.arms=directions.flatMap(([dx,dy],d)=>roads.has((r.j+dy)*N+r.i+dx)?[d]:[]);
 for(const r of roads.values())r.control=art.junctionControl(r,(x,y)=>roads.get(y*N+x));
 return {roads,starts:[],parking:new Map()};
}
function car(dir,n){
 const [dx,dy]=directions[dir],r=map.roads.get((j-dy*n)*N+i-dx*n);
 const seg=ctx.carSegment(r,dir,dir),car={seg,travel:.5,speed:.4,half:.36,cruise:.78,alpha:1,dir};
 Object.assign(car,ctx.carPosition(car));return car;
}
map=crossroads();
assert.equal(map.roads.get(key).control.type,'signals');
assert.equal(art.junctionControl(map.roads.get(key),(x,y)=>({roadStyle:'street',arms:x===i+1&&y===j?[0,1,2]:[0,2]})).type,'priority','a compound legacy junction has no interior red signal');
const cars=[0,1,2,3].flatMap(d=>[car(d,1),car(d,2)]);
ctx.traffic=[...cars];const entered=new Set(),waiting=new Set();
for(let frame=0;frame<1800;frame++){
 const seconds=frame*.05,was=new Set(ctx.traffic.filter(c=>c.committed===key));
 ctx.updateCars(.05,seconds);
 assert(ctx.traffic.filter(c=>c.seg.road===map.roads.get(key)).length<=1,'crossing occupied by at most one car');
 for(const c of ctx.traffic){
  if(c.seg.road===map.roads.get(key))entered.add(c);
  if(c.committed===key&&!was.has(c))assert.equal(signals.lamp(i,j,directions[c.dir][0],seconds),2,'dispatch always agrees with the visible light');
  if(c.arrival?.road===map.roads.get(key)&&c.speed<.01&&signals.lamp(i,j,directions[c.dir][0],seconds)===0){
   const [dx,dy]=directions[c.dir],cx=i+.5,cy=j+.5;
   const nose=(cx-c.x)*dx+(cy-c.y)*dy-c.half;
   assert(nose>=art.stopLine-.002,'stopped bumper stays behind its painted bar');
   waiting.add(c.dir);
  }
 }
}
assert.equal(entered.size,8,'all four incoming queues clear without deleting stranded vehicles');
assert(waiting.size>=2);
map=crossroads([0,1,2],'street');
const junction=map.roads.get(key);
assert.equal(junction.control.type,'priority');
const stem=car(3,1),through=car(0,1);
ctx.traffic=[stem,through];stem.arrival={road:junction,time:0};
assert.equal(ctx.approachPermitted(map,junction,stem,3,1),false,'arriving through traffic has priority over the stem');
ctx.traffic=[stem];
assert.equal(ctx.approachPermitted(map,junction,stem,3,2),true,'side road proceeds when the through street is empty');
// A queued driver should discard a removed signal after the player edits its crossroads.
map=crossroads();
let stopAt=0;
while(signals.lamp(i,j,1,stopAt)!==0)stopAt+=.1;
const redRoad=map.roads.get(key),queued=car(0,1);
ctx.traffic=[queued];
for(let n=0;n<15;n++)ctx.updateCars(.05,stopAt+.05*n);
assert.equal(queued.arrival.road,redRoad);
assert(queued.committed==null);
map=crossroads([0,2],'street');
const openRoad=map.roads.get(key);
let enteredEdited=false;
for(let n=0;n<100;n++){
 ctx.updateCars(.05,stopAt+.75+.05*n);
 if(queued.seg.road===openRoad)enteredEdited=true;
}
assert.equal(enteredEdited,true,'replacing the junction with an open through road releases its queue');
console.log('PASS complete opposing light phases, four camera angles, left-hand stop bars, eight queued cars from four arms, T-stem yield, and road edit recovery.');
