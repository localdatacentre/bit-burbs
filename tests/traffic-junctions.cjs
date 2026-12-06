const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const art=require('../road-art.js');
require('../road-signals.js');
const signals=globalThis.BBTrafficSignals;
const directions=[[1,0],[0,1],[-1,0],[0,-1]],N=32;
let roads=new Set();
const c=vm.createContext({N,directions,isRoad:(i,j)=>roads.has(j*N+i)});
for(const [start,end] of [['function completesRoadSquare(', 'function parkingGateTile('],['function junctionGroup(', 'function updateCars(']])vm.runInContext(html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start))),c);
const set=pts=>{roads=new Set(pts.map(([i,j])=>j*N+i));};
set([[4,5],[6,5],[5,4]]);assert.equal(c.completesRoadSquare(5,5),false,'T junction allowed');
set([[4,5],[6,5],[5,4],[5,6]]);assert.equal(c.completesRoadSquare(5,5),false,'crossroads allowed');
set([[4,5],[6,5],[5,4],[6,4]]);assert.equal(c.completesRoadSquare(5,5),true,'wide road forbidden');
set([[4,5],[5,5],[6,5],[7,5],[5,4]]);assert.equal(c.completesRoadSquare(6,6),true,'adjacent T junction forbidden');
set([[4,5],[5,5],[6,5],[7,5],[8,5],[5,4]]);assert.equal(c.completesRoadSquare(7,6),false,'spaced T junction allowed');
const map={roads:new Map()};for(const [i,j,arms] of [[5,5,[0,1,2]],[6,5,[0,2,3]],[7,5,[0,2]]])map.roads.set(j*N+i,{i,j,arms});
const a=c.junctionGroup(map,map.roads.get(165)),b=c.junctionGroup(map,map.roads.get(166));
assert.equal(a,b,'legacy neighbouring junctions share a reservation');assert.equal(a.size,2);assert.equal(c.junctionGroup(map,map.roads.get(167)),null);
console.log('PASS: road width, junction spacing and legacy crossing groups');

// Use the actual movement loop, including reservations and distance-based interpolation.
const carCode=html.slice(html.indexOf('function carSegment('),html.indexOf('function drawParkedApproach('));
const ctx=vm.createContext({N,directions,traffic:[],buses:[],nextCar:999,S:{pop:0},
  streetMap:()=>network,signalLamp:signals.lamp,BBStreetArt:art,startDriveVisit:()=>false,startParking:()=>false});
vm.runInContext(carCode,ctx);
function networkOf(coords,ringKey) {
  const map={roads:new Map(),starts:[],parking:new Map()};
  for(const [i,j] of coords)map.roads.set(j*N+i,{i,j,arms:[],roadStyle:j*N+i===ringKey?'roundabout':'street'});
  for(const r of map.roads.values())r.arms=directions.flatMap(([dx,dy],d)=>map.roads.has((r.j+dy)*N+r.i+dx)?[d]:[]);
  art.assignJunctionControls(map.roads,(x,y)=>map.roads.get(y*N+x));
  return map;
}
const tiles=[[2,4],[3,4],[4,4],[5,4],[6,4],[4,3],[4,2],[4,5],[4,6]],key=4*N+4;
let network=networkOf(tiles,key);
const ring=network.roads.get(key);
function carAt(road,from,to,travel=0) {
 const seg=ctx.carSegment(road,from,to),car={seg,travel,half:.36,cruise:.72,speed:.5,alpha:1};
 Object.assign(car,ctx.carPosition(car));return car;
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-7);
for(let from=0;from<4;from++)for(let to=0;to<4;to++){
  const seg=ctx.carSegment(ring,from,to),a=seg.point(0),b=seg.point(1);
  const [dx,dy]=directions[from],[ex,ey]=directions[to];
  near(a.x,4.5-dx*.5+dy*.19);near(a.y,4.5-dy*.5-dx*.19);
  near(b.x,4.5+ex*.5+ey*.19);near(b.y,4.5+ey*.5-ex*.19);
  near(Math.cos(a.angle),dx);near(Math.sin(a.angle),dy);
  near(Math.cos(b.angle),ex);near(Math.sin(b.angle),ey);
  for(let i=0;i<=80;i++){
    const p=seg.point(i/80),rx=p.x-4.5,ry=p.y-4.5,r=Math.hypot(rx,ry);
    assert(r>=.284, 'route clears the island and apron on every turn');
    assert(Math.abs(rx)<=.50001&&Math.abs(ry)<=.50001,'stays on its tile');
    if(Math.abs(r-.29)<.0001)assert(rx*Math.sin(p.angle)-ry*Math.cos(p.angle)>0,'clockwise circulation');
  }
}
assert.equal(ctx.nextSegment({...ring,arms:[2]},0).outDir,2,'connected dead end makes a clockwise U-turn');
assert.equal(ctx.nextSegment({...ring,arms:[]},0),null);
const road=network.roads.get(4*N+3);
const entering=carAt(road,0,0,.6);
ctx.traffic=[entering,carAt(ring,3,0,.3)];
assert.equal(ctx.junctionAvailable(network,ring,entering),false,'a circulating car has priority');
ctx.traffic=[entering];
for(let i=0;i<13;i++)ctx.updateCars(.1,13+ i*.1);
assert.notEqual(entering.seg.road,road,'unoccupied roundabout admits traffic regardless of signal phase');
network=networkOf(tiles);
const crossing=network.roads.get(key),approach=network.roads.get(4*N+3);
assert.equal(crossing.control.type,'signals');
function timeFor(road,active,start=0){
 const {phaseI,phaseJ}=road.control;
 for(let t=start;t<=start+42;t+=.25)if(signals.lamp(phaseI,phaseJ,1,t)===active)return t;
 assert.fail('unreachable signal phase');
}
const queued=carAt(approach,0,0,.5);ctx.traffic=[queued];
const amber=timeFor(crossing,1),red=timeFor(crossing,0,amber),green=timeFor(crossing,2,red);
for(const at of [amber,red]){
 for(let frame=0;frame<20;frame++)ctx.updateCars(.05,at+frame*.05);
 assert.equal(queued.seg.road,approach,'stops before the crossing during amber and red');
 assert(queued.committed==null);
}
for(let frame=0;frame<48&&queued.seg.road===approach;frame++)ctx.updateCars(.05,green+frame*.05);
assert.equal(queued.seg.road,crossing,'proceeds into the crossing on green');
network=networkOf([[1,4],[2,4],[3,4],[4,4],[5,4],[6,4],[3,3],[4,5]]);
const entry=network.roads.get(4*N+3),incoming=carAt(network.roads.get(4*N+2),0,0);
const routes=ctx.crossingRoutes(network,ctx.junctionGroup(network,entry),entry,0);
const across=routes.find(r=>r.next===network.roads.get(4*N+5));
assert(across.last.previous,'plans the complete route across both adjacent junctions');
const queuedExit=carAt(across.next,0,0,.8);
assert.equal(ctx.openCrossingRoute(incoming,[incoming,queuedExit],[across]),null,'keeps both junctions clear until the tail can leave');
assert.equal(ctx.openCrossingRoute(incoming,[incoming],[across]).length,2);
// A saved pair of connected T-junctions is one crossing. An occupied outbound
// lane must keep the driver outside, even when its actual entry signal is green.
const getRoad=(i,j)=>network.roads.get(j*N+i);
const greenStart=timeFor(entry,2,timeFor(entry,0));
const sideQueues=[carAt(getRoad(3,3),3,3,.55),carAt(getRoad(4,5),1,1,.55)];
ctx.buses=[...sideQueues,queuedExit];
ctx.traffic=[incoming];
for(let frame=0;frame<70;frame++)ctx.updateCars(.05,greenStart+frame*.05);
assert.equal(incoming.arrival?.road,entry);
assert.equal(incoming.seg.road,getRoad(2,4));
assert(incoming.committed==null,'a driver cannot reserve a blocked compound on green');
assert(incoming.speed<.01,'stopped at external entry');
ctx.buses=sideQueues;
for(let frame=70;frame<150&&incoming.seg.road!==entry;frame++)ctx.updateCars(.05,greenStart+frame*.05);
assert.equal(incoming.seg.road,entry,'enters once the exit has room');
const visited=new Set([entry]),internalRed=timeFor(entry,0,greenStart);
for(let frame=0;frame<100&&incoming.seg.road!==across.next;frame++){
 ctx.updateCars(.05,internalRed+frame*.05);
 assert(ctx.traffic.includes(incoming),'the entering driver remains in traffic while clearing the group');
 visited.add(incoming.seg.road);
}
assert.deepEqual([...visited],[entry,getRoad(4,4),across.next],'the driver clears both tiles against red without an internal stop');
ctx.buses=[];

console.log('PASS: left lanes, clockwise turn geometry, circulation priority, working signal phases and queue space beyond legacy intersections');
network=networkOf([[4,4],[3,4],[5,4],[4,3],[4,5]],key);
network.starts=[network.roads.get(key-1)];
ctx.S.pop=6;ctx.traffic=[];ctx.nextCar=0;
ctx.updateCars(.05,0);
assert.equal(ctx.traffic.length,1,'short starter roads can supply a newly built roundabout');
assert.equal(ctx.traffic[0].seg.outDir,0,'starter traffic heads towards the connected road');
