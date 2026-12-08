'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),N=32,directions=[[1,0],[0,1],[-1,0],[0,-1]];
const art=require('../road-art.js');
require('../road-signals.js');
const signals=globalThis.BBTrafficSignals;
let seed=48271;
const math=Object.create(Math);math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
// Exercise the graph, controllers, movement and rendering functions used by the city.
const cells=new Map();
class Path {}
for(const name of ['moveTo','lineTo','quadraticCurveTo','bezierCurveTo','arc','rect','closePath'])Path.prototype[name]=()=>{};
globalThis.Path2D=Path;
const ctx=vm.createContext({directions,N,traffic:[],buses:[],nextCar:1e5,S:{pop:0},Math:math,
 tileAt:(x,y)=>cells.get(y*N+x),isRoad:(x,y)=>cells.get(y*N+x)?.id==='road',
 streetNetwork:null,BBStreetArt:art,BBTrafficSignals:signals,BBRoundabout:require('../road-roundabout.js'),
 DEFS:{warehouse:{fx:13,fy:12}},parkSizes:{},isStop:()=>false,cityFrontages:()=>[],facilityRoadDemo:false,
 startDriveVisit:()=>false,openDrive:()=>null,startParking:()=>false,Path2D:Path});
function loadFunction(name){
 const start=html.indexOf('function '+name+'(');
 assert(start>=0,'missing city function '+name);
 const lineEnd=html.indexOf('\n',start),end=html[lineEnd-1]==='}'?lineEnd:html.indexOf('\n}',start)+2;
 vm.runInContext(html.slice(start,end),ctx);
}
for(const name of ['knownRoadStyle','streetMap','streetLampSites','makeRoadSurface','addJunctionSignals',
 'signalLamp','drawJunctionSignal','paintJunctionSignal','parkSpec','parkingWorld','isDriveShop'])loadFunction(name);
const code=html.slice(html.indexOf('function carSegment('),html.indexOf('function drawParkedApproach('));
vm.runInContext(code,ctx);
function layout(tiles){
 cells.clear();
 for(const [x,y,tile] of tiles)cells.set(y*N+x,tile??{id:'road'});
 ctx.streetNetwork=null;
 return ctx.streetMap();
}
let map;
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
function crossroads(arms=[0,1,2,3]){
 const tiles=[[i,j]];
 for(const dir of arms){const [dx,dy]=directions[dir];for(let n=1;n<=5;n++)tiles.push([i+dx*n,j+dy*n]);}
 return layout(tiles);
}
function phaseTime(x,y,dx,active){
 for(let t=0;t<42;t++)if(signals.lamp(x,y,dx,t)===active)return t;
 assert.fail('no time for lamp '+active);
}
function headDirections(map,x,y){
 return Array.from(map.signals).filter(h=>h.i===x&&h.j===y).map(h=>directions.findIndex(([dx,dy])=>h.dx===dx&&h.dy===dy)).sort();
}
function car(dir,n){
 const [dx,dy]=directions[dir],r=map.roads.get((j-dy*n)*N+i-dx*n);
 const seg=ctx.carSegment(r,dir,dir),car={seg,travel:.5,speed:.4,half:.36,cruise:.78,alpha:1,dir};
 Object.assign(car,ctx.carPosition(car));return car;
}
map=crossroads();
assert.equal(map.roads.get(key).control.type,'signals');
assert.deepEqual(headDirections(map,i,j),[0,1,2,3]);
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
// Every orientation of a T has three actual posts. Each inbound car waits on both
// red and amber and can traverse the same junction when its real light goes green.
for(const missing of [0,1,2,3]){
 const arms=[0,1,2,3].filter(d=>d!==missing);
 map=crossroads(arms);
 const junction=map.roads.get(key);
 assert.equal(junction.control.type,'signals');
 assert.deepEqual(headDirections(map,i,j),arms);
 for(const arm of arms){
  const dir=(arm+2)%4,dx=directions[dir][0],driver=car(dir,1),from=driver.seg.road;
  ctx.traffic=[driver];
  for(const active of [0,1]){
   const at=phaseTime(i,j,dx,active);
   for(let frame=0;frame<30;frame++)ctx.updateCars(.05,at);
   assert.equal(driver.seg.road,from,'upstream on red and amber');
   assert.equal(driver.arrival?.road,junction);
   assert(driver.committed==null);
   const [vx,vy]=directions[dir];
   assert((i+.5-driver.x)*vx+(j+.5-driver.y)*vy-driver.half>=art.stopLine-.002,'bumper behind the painted stop bar');
  }
  const green=phaseTime(i,j,dx,2);
  for(let frame=0;frame<55&&driver.seg.road===from;frame++)ctx.updateCars(.05,green);
  assert.equal(driver.seg.road,junction,'green releases each eligible T approach');
 }
}
// A queued driver should discard a removed signal after the player edits its crossroads.
map=crossroads();
let stopAt=0;
while(signals.lamp(i,j,1,stopAt)!==0)stopAt+=.1;
const redRoad=map.roads.get(key),queued=car(0,1);
ctx.traffic=[queued];
for(let n=0;n<15;n++)ctx.updateCars(.05,stopAt+.05*n);
assert.equal(queued.arrival.road,redRoad);
assert(queued.committed==null);
map=crossroads([0,2]);
const openRoad=map.roads.get(key);
let enteredEdited=false;
for(let n=0;n<100;n++){
 ctx.updateCars(.05,stopAt+.75+.05*n);
 if(queued.seg.road===openRoad)enteredEdited=true;
}
assert.equal(enteredEdited,true,'replacing the junction with an open through road releases its queue');
// Parcel Prime adds a visible driveway to the north side of the road. It cannot
// supply a missing arm to a through road or add a fourth post to a genuine T.
const gateX=14,gateY=15;
const drivewayTiles=[[4,3,{id:'warehouse'}],[gateX-1,gateY],[gateX,gateY],[gateX+1,gateY]];
for(const realBranch of [false,true]){
 map=layout(realBranch?[...drivewayTiles,[gateX,gateY+1]]:drivewayTiles);
 const visual=map.surfaceRoads.get(gateY*N+gateX);
 assert(visual.arms.includes(3)&&!visual.throughArms.includes(3),'facility gate is an artwork-only arm');
 assert.deepEqual(headDirections(map,gateX,gateY),realBranch?[0,1,2]:[]);
}
for(const arms of [[],[0],[0,1],[0,2]]){
 assert.equal(crossroads(arms).signals.length,0,'roads with fewer than three genuine arms have no heads');
}
const ringTiles=[];
for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)ringTiles.push([i+x,j+y,{id:'road',roadStyle:'roundabout',ringX:x,ringY:y}]);
for(const [dx,dy] of directions)for(let n=2;n<=4;n++)ringTiles.push([i+dx*n,j+dy*n]);
assert.equal(layout(ringTiles).signals.length,0,'no traffic lights inside the 3×3 roundabout or at its entrances');

// Two closely spaced T-junctions in an existing city form one reserved crossing.
const joinedTiles=[];
for(let x=i-4;x<=i+5;x++)joinedTiles.push([x,j]);
for(let k=1;k<=4;k++)joinedTiles.push([i,j-k],[i+1,j+k]);
map=layout(joinedTiles);
assert.deepEqual(headDirections(map,i,j),[2,3],'west and north entries only');
assert.deepEqual(headDirections(map,i+1,j),[0,1],'east and south entries only');
for(const head of map.signals){
 assert.deepEqual([head.phaseI,head.phaseJ],[i,j],'drawn heads share the crossing clock');
 const here=map.roads.get(head.j*N+head.i);
 assert.deepEqual([here.control.phaseI,here.control.phaseJ],[i,j],'traffic uses the same clock');
}
// Use the real on-screen drawing function at every phase. Choose a camera on
// the driver-facing side so a disagreement exposes the actual lit lens colour.
ctx.W=ctx.H=1024;ctx.T=neutral;
let bitmap;
ctx.V={z:1,ctx:{save(){},restore(){},drawImage(image){bitmap=image;}}};
for(let seconds=0;seconds<42;seconds++)for(const head of map.signals){
 ctx.P=(x,y)=>({x:300+(x-y)*4,y:300+4*(x*head.dx+y*head.dy)});
 bitmap=null;ctx.drawJunctionSignal(head,seconds);
 const active=signals.lamp(i,j,head.dx,seconds);
 assert.deepEqual(signals.on.filter(c=>bitmap.colors.has(c)),[signals.on[active]]);
 const approachDir=(directions.findIndex(([dx,dy])=>dx===head.dx&&dy===head.dy)+2)%4;
 const junction=map.roads.get(head.j*N+head.i),driver={arrival:{road:junction,time:seconds}};
 ctx.traffic=[driver];
 assert.equal(ctx.approachPermitted(map,junction,driver,approachDir,seconds),active===2,'painted lens agrees with the entrance controller');
}
console.log('PASS signal phases, real heads on all T and four-way approaches, shared entry-only compound signals, driveway and ring exclusions, eight-car queuing and road edit recovery.');
