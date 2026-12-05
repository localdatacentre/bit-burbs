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
// Inspect the actual road-paint paths in their screen coordinate system. The
// arrow tips must point exactly along the simulated circulating lane, including
// the foreshortened axes after rotating the isometric camera.
function paintPaths(ring,project){
 const marks=[],stack=[];
 let point=(x,y)=>[x,y],path=[];
 const ctx={
  save(){stack.push(point);},restore(){point=stack.pop();},
  transform(a,b,c,d,x,y){const prev=point;point=(u,v)=>prev(a*u+c*v+x,b*u+d*v+y);},
  translate(x,y){this.transform(1,0,0,1,x,y);},
  rotate(a){this.transform(Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0);},
  beginPath(){path=[];},moveTo(x,y){path.push(point(x,y));},lineTo(x,y){path.push(point(x,y));},
  closePath(){},arc(){},bezierCurveTo(){},fillRect(){},
  fill(){if(this.fillStyle==='#fa1234')marks.push(path);}
 };
 Ring.paint(ctx,[ring],project,1,x=>x,{marking:'#fa1234'});
 return marks;
}
const project=(x,y)=>({x:32*(x-y),y:16*(x+y)});
const around={i:0,j:0,arms:[0,1,2,3],span:3,roadStyle:'roundabout'};
const avg=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
for(let rotation=0;rotation<4;rotation++){
 const camera=(x,y)=>{const [a,b]=[[x,y],[-y,x],[-x,-y],[y,-x]][rotation];return project(a,b);};
 const coordinates=paintPaths(around,camera);
 const arrows=coordinates.filter(mark=>mark.length===7),bars=coordinates.filter(mark=>mark.length===4);
 assert.equal(arrows.length,4);assert.equal(bars.length,12);
 const origin=camera(.5,.5);
 function onRoad(p){
  const u=(p[0]-origin.x)/32, v=(p[1]-origin.y)/16;
  const a=(u+v)/2,b=(v-u)/2;
  return [[a,b],[b,-a],[-a,-b],[-b,a]][rotation];
 }
 for(const arrow of arrows){
  const tail=avg(arrow[0],arrow[6]),tip=arrow[3],centre=onRoad(avg(tail,tip));
  near(Math.hypot(...centre),.905);
  // A U-turn covers this quadrant alongside the arrow. Use its measured
  // projected tangent rather than deriving a second ideal arrow direction.
  const curves=directions.map((_,k)=>c.carSegment(around,k,(k+2)%4));
  let nearest=Infinity,tangent,at;
  for(const curve of curves)for(let n=0;n<=160;n++){
   const p=curve.point(n/160),gap=Math.hypot(p.x-.5-centre[0],p.y-.5-centre[1]);
   if(Math.abs(Math.hypot(p.x-.5,p.y-.5)-.905)>1e-8)continue;
   if(gap<nearest){nearest=gap;tangent=camera(p.x+Math.cos(p.angle),p.y+Math.sin(p.angle));at=camera(p.x,p.y);}
  }
  assert(nearest<.02);
  const tx=tangent.x-at.x,ty=tangent.y-at.y,ax=tip[0]-tail[0],ay=tip[1]-tail[1];
  assert((tx*ax+ty*ay)/(Math.hypot(tx,ty)*Math.hypot(ax,ay))>.998,'painted tip points along real clockwise traffic');
 }
 for(const [k,bar] of bars.entries()){
  const d=Math.floor(k/3),[dx,dy]=directions[d];
  for(const p of bar){
   const [x,y]=onRoad(p),along=x*dx+y*dy,across=-x*dy+y*dx;
   assert(along>1.20 && along<1.35,'bar at ring entry');
   assert(across>.07 && across<.32,'give-way dashes only cover the incoming left-hand side');
  }
  const [p,q]=[onRoad(bar[0]),onRoad(bar[3])];
  const across=-(q[0]-p[0])*dy+(q[1]-p[1])*dx,along=(q[0]-p[0])*dx+(q[1]-p[1])*dy;
  assert(across>Math.abs(along)*3,'line runs across the approaching lane');
 }
}
const oldStyles=fixture(outside.slice(0,-1));
for(const r of oldStyles.raw.values())if(r.roadStyle==='street')r.roadStyle=(r.i+r.j)%2?'lane':'avenue';
const ordinary=Ring.collect(oldStyles.raw);
assert(Ring.surfaceRows([...oldStyles.raw.values()],ordinary).filter(r=>r.ringMouth).every(r=>r.roadStyle==='street'),
 'older approaches join the new road width');
console.log('PASS large roundabout traffic, real yield/circulation, and projected arrows aligned with traffic at all camera rotations');
