'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Ring=require('../road-roundabout.js'),art=require('../road-art.js');
const html=fs.readFileSync('index.html','utf8'),N=32,directions=[[1,0],[0,1],[-1,0],[0,-1]],cx=12,cy=12;
function fixture(pts,centres=[[cx,cy]]){
 const raw=new Map(),key=(x,y)=>y*N+x;
 for(const [i,j] of pts)raw.set(key(i,j),{i,j,roadStyle:'street'});
 for(const [i,j] of centres)for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)raw.set(key(i+x,j+y),{i:i+x,j:j+y,ringX:x,ringY:y,roadStyle:'roundabout'});
 for(const r of raw.values())r.arms=directions.flatMap(([dx,dy],d)=>raw.has(key(r.i+dx,r.j+dy))?[d]:[]);
 const layout=Ring.collect(raw),roads=Ring.trafficGraph(raw,layout,N);
 return {raw,layout,roads,starts:[],parking:new Map()};
}
const outside=[];
for(const [dx,dy] of directions)for(let n=2;n<=5;n++)outside.push([cx+dx*n,cy+dy*n]);
outside.push([cx+1,cy-2]); // touches the NE corner: no direct road into the island
let map=fixture(outside),ring=map.layout.rings[0],get=(x,y)=>map.roads.get((cy+y)*N+cx+x);
const c=vm.createContext({N,directions,traffic:[],buses:[],nextCar:999,S:{pop:0},BBStreetArt:art,streetMap:()=>map,startDriveVisit:()=>false,startParking:()=>false});
vm.runInContext(html.slice(html.indexOf('function carSegment('),html.indexOf('function drawParkedApproach(')),c);
assert.equal(map.layout.rings.length,1);assert.equal(map.layout.cells.size,9);assert.equal(map.layout.mouths.size,4);
const exposed=Ring.surfaceRows(Array.from(map.raw.values()),map.layout);
assert.equal(exposed.filter(r=>r.ringMouth).length,4);
assert(!exposed.filter(r=>!r.ringMouth).some(r=>map.layout.cells.has(r.i+','+r.j)),'no underlying roads/markings inside the footprint');
assert.deepEqual(get(1,-2).arms,[2],'outside traffic does not connect through a diagonal corner');
assert.equal(get(1,-1),undefined);
assert.equal(c.junctionGroup(map,ring).size,2,'adjacent legacy T is reserved with the main junction');
map=fixture(outside.slice(0,-1));ring=map.layout.rings[0];assert.equal(c.junctionGroup(map,ring).size,1);
for(let d=0;d<4;d++){
 const [dx,dy]=directions[d],entry=get(2*dx,2*dy);
 assert.equal(c.nextTrafficRoad(map,entry,(d+2)%4),ring);
 assert.equal(c.nextTrafficRoad(map,ring,d),entry);
 assert.notEqual(entry,ring);
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-7);
for(let from=0;from<4;from++)for(let to=0;to<4;to++){
 const seg=c.carSegment(ring,from,to),[dx,dy]=directions[from],[bx,by]=directions[to],s=seg.point(0),e=seg.point(1);
 const approach=c.carSegment(get(-dx*2,-dy*2),from,from).point(1),exit=c.carSegment(get(bx*2,by*2),to,to).point(0);
 near(s.x,approach.x);near(s.y,approach.y);near(e.x,exit.x);near(e.y,exit.y);
 near(Math.cos(s.angle),dx);near(Math.sin(s.angle),dy);near(Math.cos(e.angle),bx);near(Math.sin(e.angle),by);
 for(let n=0;n<=100;n++){
  const p=seg.point(n/100),rx=p.x-cx-.5,ry=p.y-cy-.5,rad=Math.hypot(rx,ry);
  assert(rad>.89,'lane centre never crosses apron, planting, or splitter island');
  if(Math.abs(rad-.905)<.001)assert(rx*Math.sin(p.angle)-ry*Math.cos(p.angle)>0,'clockwise even on right and U turns');
 }
}
function vehicle(r,from,to,f){
 const seg=c.carSegment(r,from,to),v={seg,half:.36,cruise:.72,speed:.61,alpha:1,travel:f*seg.length};
 Object.assign(v,c.carPosition(v));return v;
}
const incoming=vehicle(get(-2,0),0,0,.65),upstream=vehicle(ring,1,0,.4);
const entryAngle=-140*Math.PI/180;
Object.assign(upstream,{x:cx+.5+.905*Math.cos(entryAngle-.4),y:cy+.5+.905*Math.sin(entryAngle-.4)});
c.traffic=[incoming,upstream];assert.equal(c.junctionAvailable(map,ring,incoming),false,'yield to circulating vehicles arriving from the right');
Object.assign(upstream,{x:cx+.5+.905*Math.cos(entryAngle+Math.PI),y:cy+.5+.905*Math.sin(entryAngle+Math.PI)});
assert.equal(c.junctionAvailable(map,ring,incoming),true,'clear gap opposite circulating vehicle can be used');
c.traffic=[incoming];let entered=false,departed=false;
for(let n=0;n<240&&!departed;n++){
 c.updateCars(.05,n*.05);assert(c.traffic.includes(incoming),'vehicle stays in graph until after crossing');
 if(incoming.seg.road===ring)entered=true;
 if(entered&&incoming.seg.road!==ring){departed=true;assert(Math.abs(incoming.seg.road.i-cx)+Math.abs(incoming.seg.road.j-cy)===2);}
}
assert(entered&&departed,'normal movement enters and exits the 3x3 ring');
const one=fixture([[cx-2,cy],[cx-3,cy]]);
assert.deepEqual(one.layout.rings[0].arms,[2]);
assert.equal(c.nextSegment(one.layout.rings[0],0).outDir,2);
const adjacent=fixture([[cx-2,cy],[cx+5,cy]],[[cx,cy],[cx+3,cy]]);
const [west,east]=adjacent.layout.rings;
assert.equal(c.nextTrafficRoad(adjacent,west,0),east);
assert.equal(c.nextTrafficRoad(adjacent,east,2),west);
const broken=fixture(outside);broken.raw.delete((cy+1)*N+cx+1);
assert.equal(Ring.collect(broken.raw).rings.length,0,'incomplete legacy data cannot consume neighbouring roads');
console.log('PASS large roundabouts: all 16 manoeuvres, contiguous lane endpoints, real reservations, peripheral road exclusion, 4 arms and adjacent rings');
