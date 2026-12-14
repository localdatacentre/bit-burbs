(function(root){
'use strict';
// Short, disposable scenes. Never store actors, timers or reservations in a city.
const labels={
 speed:'Police pull-over',
 breath:'Random breath test',
 arrest:'Arrest',
 crash:'Ambulance at a crash',
 fire:'Building fire'
};
const kinds=Object.keys(labels);
const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
const key=(i,j)=>i+','+j;
const clamp=t=>Math.min(1,Math.max(0,t));
const progress=(t,a,b)=>clamp((t-a)/(b-a));
const fade=(t,a,b,r=.55)=>Math.min(progress(t,a,a+r),1-progress(t,b-r,b));
const lerp=(a,b,t)=>a+(b-a)*t;
const pick=(values,random)=>values[Math.floor(random()*values.length)];

// Build this small index only at dispatch. A reserved lane must have room to
// pull in and leave without crossing a junction, gate, stop or roundabout.
function streets(network,options){
 const busy=new Set();
 for(const stop of network.stops||[]){
  for(let n=-1;n<=1;n++)busy.add(key(stop.x+n*stop.dx,stop.y+n*stop.dy));
 }
 for(const list of [options.traffic,options.buses]){
  if(!list)continue;
  for(const v of list){
   const r=v.half||.36;
   for(let j=Math.floor(v.y-r);j<=Math.floor(v.y+r);j++)
    for(let i=Math.floor(v.x-r);i<=Math.floor(v.x+r);i++)busy.add(key(i,j));
  }
 }
 const clear=new Map();
 for(const [index,road] of network.roads){
  const {i,j,arms,roadStyle,span}=road;
  const tile=key(i,j);
  if(roadStyle==='roundabout'||span===3||!arms.length||arms.length>2||
     (arms.length===2&&((arms[0]+2)%4!==arms[1]))||busy.has(tile))continue;
  const surface=network.surfaceRoads?.get(index);
  if(network.parking?.has(road)||network.drives?.has(road)||
     (surface&&surface.arms.length!==arms.length))continue;
  clear.set(tile,road);
 }
 return clear;
}

// Associate each eligible wall with its kerb. The dispatch location stays on
// the road, even when a rotated building spans more than one tile.
function risks(network,options){
 const lots=new Map();
 const edge=(x,y,dir,b)=>lots.set(key(x,y)+','+dir,b);
 for(const b of network.buildings||[]){
  const {i,j,t}=b,d=options.buildings?.[t.id];
  if(!d||!['home','shop','ind'].includes(d.type)||d.h>75)continue;
  const dims=[d.fx||1,d.fy||1];
  const [w,h]=options.footprint?options.footprint(t):t.turned%2?dims.reverse():dims;
  if(w>3||h>3)continue;
  for(let u=0;u<w;u++){
   edge(i+u,j+h,0,b);
   edge(i+u,j-1,2,b);
  }
  for(let v=0;v<h;v++){
   edge(i-1,j+v,1,b);
   edge(i+w,j+v,3,b);
  }
 }
 return lots;
}

function location(kind,network,options){
 const clear=streets(network,options),lots=kind==='fire'?risks(network,options):null;
 const random=options.random||Math.random;
 let best=null,rank=-1,count=0;
 for(const {i,j,arms} of clear.values()){
  if(arms.length!==2)continue;
  for(const dir of arms){
   const building=lots?.get(key(i,j)+','+dir);
   if(lots&&!building)continue;
   const [dx,dy]=dirs[dir],x=i+.5,y=j+.5;
   const reach=sign=>{
    let n=0;
    while(n<3){
     const next=clear.get(key(i+dx*sign*(n+1),j+dy*sign*(n+1)));
     if(!next?.arms.includes(sign===1?(dir+2)%4:dir))break;
     n++;if(next.arms.length===1)break;
    }
    return n;
   };
   const rear=reach(-1),front=reach(1);
   if(!rear||!front)continue;
   const score=(options.visible?.(x,y)?4:0)+(rear>1?1:0)+(front>1?1:0);
   if(score<rank)continue;
   if(score>rank){rank=score;count=0;}
   if(random()*++count<1)best={x,y,dir,dx,dy,rear,front,building};
  }
 }
 return best;
}

// Increasing u follows traffic. v is the offset to the left of the centre
// line, with the kerb at .44 and a moving vehicle centred at .19.
function point(site,u,v){
 return {x:site.x+site.dx*u+site.dy*v,y:site.y+site.dy*u-site.dx*v};
}
function reserve(site){
 const cars=[];
 for(let n=-site.rear;n<=site.front;n++)
  cars.push({...point(site,n,.19),angle:site.dir*Math.PI/2,half:.49});
 return cars;
}

// A path is measured in tile distances along this footpath. Keep the walk
// cycle tied to actual distance, even when an escort reverses direction.
function choreography(scene){
 const {site,time:t,kind}=scene;
 const objects=[];
 const add=(kind,u,v,alpha,props)=>{
  if(alpha>0)objects.push({kind,...point(site,u,v),dir:site.dir,alpha,time:t,...props});
 };
 function arrive(kind,u,enter,stop,leave,exit,offset=.21){
  const a=progress(t,enter,stop),d=progress(t,leave,exit);
  const position=t<stop?lerp(-site.rear,u,1-(1-a)**2):lerp(u,site.front,d*d);
  add(kind,position,lerp(.19,offset,a-d),fade(t,enter,exit));
 }
 function pedestrian(role,path,props){
  const first=path[0][0],last=path.at(-1)[0];
  if(t<first||t>last)return;
  let travel=0;
  for(let n=1;n<path.length;n++){
   const [start,u]=path[n-1],[finish,v,face]=path[n];
   const p=progress(t,start,finish);
   travel+=Math.abs(v-u)*p;
   if(t>=finish)continue;
   const person={role,travel,walking:v!==u,dir:(site.dir+(face??(v<u?2:0)))%4};
   if(role==='driver')person.skin=scene.skin;
   add('person',lerp(u,v,p),.44,fade(t,first,last,.4),{...person,...props});
   return;
  }
 }
 const cone=(u,a,b)=>add('cone',u,.055,fade(t,a,b));
 if(kind==='fire'){
  const building=site.building;
  const fire=fade(t,0,18,4);
  const smoke=fade(t,.5,24,5);
  add('smoke',0,0,smoke,{building,scale:.6+.4*smoke});
  add('fire',0,0,fire,{building,scale:.32+.68*fire});
  arrive('firetruck',-.58,2,6,21,25,.195);
  cone(-1.12,6,21);cone(.14,6,21);
  // Project the end of the hose on the same roof as the flames.
  const spray=t>=9&&t<18?{building,time:t-9}:null;
  pedestrian('firefighter',[[6,-.46],[9,.32],[18,.32,3],[21,-.46]],{spray});
 }else if(kind==='crash'){
  add('crash',.72,.20,fade(t,0,21));
  arrive('ambulance',-.83,2,6,21,25);
  cone(-1.31,6,20);cone(.26,6,20);cone(1.25,6,20);
  pedestrian('driver',[[.5,.66],[3,.18],[15,.18,2],[18,-.53]]);
  pedestrian('paramedic',[[6,-.63],[8,-.16],[15,-.16],[18,-.87],[20,-.87]]);
 }else if(kind==='arrest'){
  arrive('police',-.64,.25,4,18,22);
  pedestrian('driver',[[0,1.24],[4,.41],[12,.41,2],[16,-.44]]);
  pedestrian('officer',[[4,-.8],[8,.02],[12,.02],[16,-.83],[17,-.83]]);
 }else{
  const test=kind==='breath';
  arrive('civilian',.74,0,3,17.5,20,.22);
  arrive('police',-.74,3.1,6,20,23);
  cone(-1.17,6,19);cone(1.16,6,17.5);
  pedestrian('driver',[[4,.72],[6,.15],[15,.15,2],[17,.72]]);
  pedestrian('officer',[[6,-.65],[8,-.15],[15,-.15],[18,-.65]]);
  if(test)add('breath',-.015,.43,fade(t,9,14,.45));
  else add('speed',1.34,.44,fade(t,0,17.5));
 }
 return objects;
}

function create(){
 let scene=null,wait=null,previous=null;
 const empty=[];
 function reset(){
  scene=null;
  wait=null;
  previous=null;
 }
 function start(kind,network,options={}){
  if(scene||!network?.roads?.size||options.enabled===false||!kinds.includes(kind))return false;
  const site=location(kind,network,options);
  if(!site)return false;
  const duration=kind==='arrest'?22:kind==='fire'||kind==='crash'?25:23;
  const skin=Math.floor((options.random||Math.random)()*8);
  scene={kind,network,site,skin,duration,time:0,actors:empty,reserved:reserve(site)};
  previous=kind;
  return true;
 }
 function update(dt,network,options={}){
  if(options.enabled===false){reset();return;}
  if(scene&&scene.network!==network){scene=null;wait=null;}
  if(dt<=0||!Number.isFinite(dt))return;
  const random=options.random||Math.random;
  if(scene){
   scene.time+=dt;
   if(scene.time>=scene.duration){
    scene=null;
    wait=60+random()*120;
   }else scene.actors=choreography(scene);
   return;
  }
  if(wait===null)wait=30+random()*30;
  wait-=dt;
  if(wait>0)return;
  // A busy or unfinished street is retried later. A city with no eligible
  // building can still get a roadside event without waiting for another draw.
  const choices=kinds.filter(k=>k!==previous);
  const kind=pick(choices,random);
  if(start(kind,network,options))return;
  if(kind==='fire'&&start(pick(choices.filter(k=>k!=='fire'),random),network,options))return;
  wait=12+random()*8;
 }
 function current(){
  if(!scene)return null;
  const {kind,site:{x,y,dir},time,duration}=scene;
  return {kind,label:labels[kind],x,y,dir,time,duration};
 }
 return {current,update,start,reset,objects:()=>scene?.actors||empty,blockers:()=>scene?.reserved||empty};
}
const api={create};
root.BBIncidents=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
