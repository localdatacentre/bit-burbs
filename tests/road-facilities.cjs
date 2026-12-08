'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const directions = [[1,0],[0,1],[-1,0],[0,-1]];
const N = 50;
const cells = new Map();
const ctx = vm.createContext({
  N, directions, traffic: [], buses: [], drivePorts: [[-8,8],[40,56]],
  DEFS: {coffee:{type:'shop'},gas:{type:'shop'},aptS:{type:'home'},quay:{type:'home'}},
  roadRequired:()=>true, parkSpec:()=>null, isStop:()=>false, fpOf:()=>[2,2],
  isDriveShop:id=>id==='coffee', isRoad:(x,y)=>cells.get(x+','+y)?.id==='road',
  tileAt:(x,y)=>cells.get(x+','+y), junctionAvailable:()=>true
});
for(const name of ['driveWorld','placementConnections','connectDriveThrough','openDrive','startDriveVisit','stopKerb','cityFrontages','drawCityFrontages']){
  const start=html.indexOf('function '+name+'(');
  const end=html.indexOf('\n}',start)+2;
  assert(start>=0 && end>start);
  vm.runInContext(html.slice(start,end),ctx);
}
ctx.carSegment=(road,inDir,outDir)=>({road,inDir,outDir});
ctx.carPosition=()=>({x:10,y:10});
const road=(i,j,arms)=>({i,j,arms});
for(let turn=0;turn<4;turn++){
  const t={id:'coffee',turned:turn},shop={i:10,j:10,t};
  const ports=ctx.placementConnections(10,10,'coffee',turn);
  assert.deepEqual(Array.from(ports,p=>p.label),['IN','OUT']);
  for(const incomingArm of [0,1,2,3].filter(a=>a!==turn)){
    const leavingArm=(turn+2)%4;
    const en=road(ports[0].road.i,ports[0].road.j,[incomingArm]);
    const ex=road(ports[1].road.i,ports[1].road.j,[leavingArm]);
    const roads=new Map([en,ex].map(r=>[r.j*N+r.i,r]));
    const surface=new Map(roads),drives=new Map(), neighbours=new Set();
    ctx.connectDriveThrough(shop,roads,surface,neighbours,drives);
    const d=drives.get(en)[0];
    assert.equal(d.exit,ex);
    assert.equal(d.into,turn);
    assert.equal(d.out,(turn+1)%4);
    assert.deepEqual(en.arms,[incomingArm],'driveway must not create an ordinary road junction');
    assert.equal(surface.get(en.j*N+en.i).throughArms,en.arms);
    const car={previewVisit:true};
    assert(ctx.startDriveVisit(car,en,(incomingArm+2)%4,{drives}),'one-road approaches work from either direction');
    assert.equal(car.visit.drive,d);
    const disconnected=new Map(roads);
    disconnected.delete(ex.j*N+ex.i);
    const unserved=new Map();
    ctx.connectDriveThrough(shop,disconnected,new Map(disconnected),new Set(),unserved);
    assert.equal(unserved.size,0,'missing exit blocks entry');
  }
}
cells.clear();
for(const x of [9,10,11])cells.set(x+',10',{id:'road'});
assert(ctx.stopKerb(10,9),'straight kerb serves a bus stop');
cells.set('10,10',{id:'road',roadStyle:'roundabout'});
assert.equal(ctx.stopKerb(10,9),null,'bus cannot dock in roundabout');
cells.clear();
cells.set('20,22',{id:'road'});
const frontages=ctx.cityFrontages([{i:20,j:20,t:{id:'aptS'}},{i:20,j:20,t:{id:'gas'}}],[]);
assert.deepEqual(Array.from(frontages,f=>[f.kind,f.x,f.y]),[['path',20.5,22],['vehicle',20+11.5/16,22]]);
// An industrial driveway cuts through the kerb at every supported carriageway width.
ctx.BBStreetArt=require('../road-art.js');
ctx.P=(x,y)=>({x,y});ctx.T=c=>c;ctx.groundClip=null;ctx.TW=64;
let points=[];
ctx.V={ctx:{beginPath(){},moveTo(x,y){points.push([x,y]);},lineTo(x,y){points.push([x,y]);},closePath(){},fill(){}}};
for(const style of ['lane','street','avenue']){
 const cell=cells.get('20,22');
 cell.roadStyle=style;
 const driveway=ctx.cityFrontages([{i:20,j:20,t:{id:'gas'}}],[])[0];
 assert.equal(driveway.roadStyle,style);
 points=[];
 ctx.drawCityFrontages([driveway]);
 assert(Math.max(...points.map(([,y])=>y))-driveway.y>ctx.BBStreetArt.asphaltInset(style));
}
console.log('PASS rotated drive-through mouths and one-sided approaches, visual connections, ordinary frontage and roundabout kerbs.');

// The Quay garage is wider than one adjacent road cell. Each portion follows
// its actual connected roadway, including rotations, missing roads and rings.
for(let turn=0;turn<4;turn++){
  cells.clear();
  const [dx,dy]=directions[turn],t={id:'quay',turned:turn};
  const render=()=>ctx.cityFrontages([{i:20,j:20,t}],[]).filter(f=>f.kind==='vehicle');
  const edge=offset=>[[22,20+offset],[22-offset,22],[20,22-offset],[20+offset,20]][turn];
  function connect(offset,style='street'){
    const [x,y]=edge(offset);cells.set(Math.floor(x+dx*.01)+','+Math.floor(y+dy*.01),{id:'road',roadStyle:style});
  }
  connect(.75);
  const first=render();
  assert.equal(first.length,1);
  assert.equal(first[0].dx,dx);assert.equal(first[0].dy,dy);
  connect(1.1);
  const full=render();
  assert.equal(full.length,2);
  assert(Math.abs(full.reduce((n,f)=>n+2*f.halfWidth,0)-(18.2-8.8)/16)<1e-8);
  connect(1.1,'roundabout');
  assert.equal(render().length,1,'landscaped roundabout cells cannot acquire driveways');
}
