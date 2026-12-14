(function(root){
'use strict';
// Short, disposable scenes. Never store actors, timers or reservations in a city.
const labels={
 speed:'Speed check',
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
 const patrol=kind==='speed',green=new Set();
 if(patrol){
  for(const {i,j,t} of network.buildings||[])
   if(['tree','park','sakura','flowers'].includes(t.id))green.add(key(i,j));
 }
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
    while(n<(patrol?(sign>0?7:5):3)){
     const next=clear.get(key(i+dx*sign*(n+1),j+dy*sign*(n+1)));
     if(!next?.arms.includes(sign===1?(dir+2)%4:dir))break;
     n++;if(next.arms.length===1)break;
    }
    return n;
   };
   const rear=reach(-1),front=reach(1);
   if(!rear||!front||patrol&&(rear<2||front<4))continue;
   const cover=green.has(key(i+dy,j-dx));
   const entry=clear.get(key(i-dx*rear,j-dy*rear));
   const score=(options.visible?.(x,y)?4:0)+(patrol?(cover?3:0)+.25*(front+rear):(rear>1?1:0)+(front>1?1:0));
   if(score<rank)continue;
   if(score>rank){rank=score;count=0;}
   if(random()*++count<1)best={x,y,dir,dx,dy,rear,front,building,entry,cover};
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

// The patrol uses the same directed lane as a through car. The selected
// motorist stays in traffic (including their paint, speed and road segment).
// No copy is rendered and no state is written to the driver's vehicle.
const phaseNames={
 patrol:'Police patrol',setup:'Setting up radar',watch:'Speed check',pack:'Packing up',
 merge:'Returning to patrol',chase:'Police pursuit',talk:'Traffic stop',leave:'Back on patrol'
};
// Lengths on the vehicle sprite grid (32 units per road tile).
const carLengths=Object.freeze([22,18,24,23]);
function streetCar(random){
 const base=16*Math.floor(random()*4);
 return {base,finish:Math.floor(random()*4),frames:16};
}
// The same signal and steering poses apply to a live patrol target and an
// ordinary driver arriving at a roadside check. Position is in tile units.
function pullOver(d,waiting,leaving,time){
 const lamps=leaving?(d<.86?2:0):waiting?0:d> -1.48?1:0;
 const steer=leaving?(d>.14&&d<.72?1:0):(d>-.85&&d<-.19?-1:0);
 return {braking:!leaving&&(waiting||d>-.64),steer,lamps,signal:time% .72<.38?lamps:0};
}
function detailsPose(t,duration){
 if(t<0||t>duration)return null;
 if(t<.32)return 'tabletRaise';
 if(t>duration-.34)return 'tabletLower';
 return (t>1.02&&t<1.31)||(t>2.45&&t<2.73)?'tabletTap':'tablet';
}
function speedPatrol(site,options){
 const {x,y,dx,dy,dir,rear,front}=site;
 const along=p=>(p.x-x)*dx+(p.y-y)*dy;
 const across=p=>(p.x-x)*dy-(p.y-y)*dx;
 const random=options.random||Math.random,hold=16+random()*7;
 const parked=-.69,post=.045,door=parked+.07,finish=front-1.44;
 const ease=t=>t*t*(3-2*t);
 const mix=(a,b,t)=>lerp(a,b,ease(clamp(t)));
 // The marked car shares the atlas sedan. Hold the passing lane until
 // both bumpers clear, including a small rounding margin.
 const kerb=.48,clearance=(carLengths[0]+Math.max(...carLengths))/(2*32)+.04;
 const bypass=d=>1-ease(progress(Math.abs(d-parked),clearance,clearance+.83));
 const unit={...point(site,-rear,.19),half:.35,angle:dir*Math.PI/2};
 const checked=new WeakSet(),reserved=[unit];
 let phase='patrol',at=0,u=-rear,v=.19,rate=.73,light=false,time=0,done=false;
 let target=null,reading=null,lastSpawn=-10,cam=u,actors=[],sounds=[];
 const enter=name=>{phase=name;at=0;};
 const same=c=>!c.parking&&!c.visit&&c.seg?.inDir===dir&&c.seg.outDir===dir&&Math.abs(across(c)-.19)<.21;
 const run=rear+parked,driveTime=run/.73+.44;
 const canPass=()=>phase==='setup'||phase==='watch'||(!target&&(phase==='pack'||phase==='merge'));
 // Bias the next ordinary trip towards this stretch, subject to the city's
 // existing fleet cap, spawn clearance and timer. No scripted speeder.
 function trip(){
  if(!canPass()||phase==='pack'||phase==='merge'||time-lastSpawn<3.3)return null;
  lastSpawn=time;
  return {road:site.entry,dir};
 }
 function canStart(p){
  // Don't let an unrelated trip materialise between the unit and its driver.
  return along(p)<=-rear+.01||along(p)>front+.45||Math.abs(across(p)-.19)>.24;
 }
 function room(car){
  if(car!==target||phase==='leave')return Infinity;
  return Math.max(0,finish-along(car));
 }
 function position(car){
  if(car.visit||car.parking||car.seg.inDir!==car.seg.outDir)return;
  const d=along(car),lane=across(car);
  if(Math.abs(lane)>.33||d< -rear-.45||d>front+.45)return;
  if(car===target){
   // Ease back to the kerb when the driver sees the flashing lights.
   const pullIn=ease(progress(d,finish-.95,finish-.08)),out=ease(progress(d,finish+.02,finish+.92));
   Object.assign(car,point(site,d,.19*(1-bypass(d))+.074*pullIn*(1-out)));
  }else if(canPass()||phase==='patrol'||car.seg.inDir===(dir+2)%4){
   // The parked unit leaves a narrow gap. Both lanes give it clearance.
   const opposite=(dir+2)%4,withFlow=car.seg.inDir===dir;
   if(!withFlow&&car.seg.inDir!==opposite)return;
   const bend=bypass(d);
   const factor=withFlow?progress(v,.19,kerb):1-ease(progress(u,parked,parked+.85));
   if(bend>0&&factor>0)Object.assign(car,point(site,d,withFlow?.19-.19*bend*factor:-.19-.136*bend*factor));
  }
 }
 function update(dt,traffic){
  sounds=[];actors=[];time+=dt;at+=dt;
  if(target&&phase!=='leave'&&!traffic.includes(target)){done=true;return;}
  const others=traffic.filter(same);
  function near(lo,hi){return others.some(c=>c!==target&&along(c)>lo&&along(c)<hi);}
  function person(a,heading,walk,travel,radar,alpha=1,display=null,tablet=null){
   // Use the footpath side of the parked unit on the walk to and from the post.
   const path=phase==='talk' ? mix(.45,.62,progress(a,u+.72,u+1.36)) : mix(kerb+.18,.45,progress(a,parked+.35,post));
   if(alpha>0)actors.push({kind:'person',role:'officer',...point(site,a,path),
    dir:(dir+heading)%4,alpha,walking:walk,travel,radar,reading:display,tablet,roadAt:point(site,a,.19)});
  }
  function drive(speed,max){
   rate=Math.min(speed,rate+dt*1.08);
   u=Math.min(max,u+dt*rate);
  }
  if(phase==='patrol'){
   // Cruise into the block, then decelerate and slide over to the kerb.
   const toGo=Math.max(0,driveTime-at);
   if(toGo<=1.5&&toGo+dt>1.5)sounds.push('coast');
   u=toGo>.88?-rear+at*.73:parked-.73*toGo*toGo/1.76;
   v=mix(.19,kerb,progress(u,parked-1.25,parked));
   if(at>=driveTime){rate=0;enter('setup');}
  }else if(phase==='setup'){
   const t=progress(at,.32,2.24);
   person(lerp(door,post,t),t<1?0:2,t>0&&t<1,t*(post-door),at>2.24?'raise':'carry',progress(at,.15,.45));
   if(at>2.77)enter('watch');
  }else if(phase==='watch'){
   if(reading&&time>reading.until)reading=null;
   for(const car of others){
    const d=along(car);
    if(checked.has(car)||d<-.57||d>-.28||car.alpha<.92||car.speed<.3)continue;
    checked.add(car);
    // Convert this car's measured speed to the town's displayed km/h scale.
    const speed=Math.round(car.speed*72);
    if(speed>50){
     // Don't cut in front of a close follower or chase into a backed-up lane.
     if(others.some(o=>o!==car&&along(o)>parked-.86&&along(o)<(o.speed>.55?d+2.15:finish+.87)))continue;
     target=car;
    }
    reading={speed,over:!!target,until:time+1.28};
    sounds.push('radar','passby');
    if(target){enter('pack');break;}
   }
   person(post,2,false,0,target?'caught':'aim',1,reading);
   if(!target&&at>=hold)enter('pack');
  }else if(phase==='pack'){
   const t=progress(at,.62,2.14);
   const radar=at<.38?(target?'caught':'aim'):at<.64?'lower':at<2.11?'carry':at<2.38?'lower':null;
   if(at>=2.15&&at-dt<2.15)sounds.push('stow');
   person(lerp(post,door,t),2,t>0&&t<1,t*(post-door),radar,1-progress(at,2.45,2.72),at<1.28?reading:null);
   if(at>=2.81){
    reading=null;
    if(target){light=true;sounds.push('chirp');enter('chase');}
    else enter('merge');
   }
  }else if(phase==='merge'){
   if(!near(parked-1.1,parked+1.15))enter('leave');
   else if(at>4)done=true;
  }else if(phase==='chase'){
   if(at>=.39&&at-dt<.39)sounds.push('pullaway','police');
   const stop=finish-.96,behind=Math.max(u,Math.min(stop,along(target)-.89));
   if(at>.26)drive(Math.min(1.4,Math.sqrt(3*Math.max(0,behind-u))),behind);
   v=mix(kerb,.19,progress(u,parked,parked+1.05))+.075*ease(progress(u,stop-.78,stop));
   if(u>=stop-.002&&target.speed<.02){rate=0;enter('talk');}
   else if(at>13)done=true;
  }else if(phase==='talk'){
   const t=progress(at,.24,2.61),back=progress(at,6.48,8.85);
   person(u+.04+1.365*(t-back),back>0?2:t===1?1:0,(t>0&&t<1)||(back>0&&back<1),
    1.365*(t+back),null,fade(at,.12,9.25,.35),null,detailsPose(at-2.65,3.72));
   if(at>=9.55){light=false;sounds.push('passby');enter('leave');}
  }else if(phase==='leave'){
   const from=target?finish-.96:parked;
   if(!target||at>.93){
    const leader=Math.min(front,...others.map(c=>along(c)).filter(d=>d>u).map(d=>d-.83));
    drive(.77,Math.max(u,leader));
    v=mix(target ? .265 : kerb,.19,progress(u,from,from+(target ? .8 : 1.05)));
   }
   if(u>=front-.005||at>11)done=true;
  }
  const alpha=Math.min(progress(time,0,.55),progress(front-u,0,.59),phase==='leave'?1-progress(at,10,11):1,phase==='merge'?1-progress(at,3.3,4):1);
  // The gap stays open during a check. Once a driver is selected, the next
  // follower queues behind the police car while it merges and then follows.
  reserved.length=canPass()?0:1;
  if(reserved.length){
   Object.assign(unit,point(site,u,.19));
   reserved[0]=unit;
  }
  if(alpha>0)actors.push({kind:'police',...point(site,u,v),roadAt:point(site,u,.15),dir,time,alpha,lights:light,
    brake:(phase==='patrol'&&driveTime-at<.88)||(phase==='chase'&&rate<.62)||phase==='talk'});
  if(site.cover)actors.push({kind:'shrub',...point(site,post+.28,.57),roadAt:point(site,post+.28,.19),dir,time,alpha:Math.min(1,time*2,phase==='leave'?progress(front-u,0,.68):1)});
  const focus=target&&phase!=='leave'?(along(target)+u)/2:['watch','setup','pack'].includes(phase)?-.2:u;
  cam=lerp(cam,focus,Math.min(1,dt*4.5));
 }
 function driverMotion(){
  if(!target)return null;
  return pullOver(along(target)-finish,phase==='talk',phase==='leave',time);
 }
 function status(){
  const show=reading&&time<reading.until;
  return {...point(site,cam,.2),phase,label:show?'Radar · '+reading.speed+' km/h':phaseNames[phase],
    reading:show?reading.speed:null,sounds};
 }
 return {room,position,trip,canStart,update,status,driverMotion,reserved,get actors(){return actors;},get driver(){return target;},get done(){return done;}};
}

// A path is measured in tile distances along this footpath. Keep the walk
// cycle tied to actual distance, even when an escort reverses direction.
function choreography(scene){
 const {site,time:t,kind}=scene;
 const objects=[];
 const add=(kind,u,v,alpha,props)=>{
  if(alpha>0)objects.push({kind,...point(site,u,v),roadAt:point(site,u,.19),dir:site.dir,alpha,time:t,...props});
 };
 function arrive(kind,u,enter,stop,leave,exit,offset=.21){
  const a=progress(t,enter,stop),d=progress(t,leave,exit);
  const position=t<stop?lerp(-site.rear,u,1-(1-a)**2):lerp(u,site.front,d*d);
  add(kind,position,lerp(.19,offset,a-d),fade(t,enter,exit));
 }
 function motorist(car,u,v,alpha,motion){
  add('motorist',u,v,alpha,{...car,angle:site.dir*Math.PI/2,motion});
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
  // Nose-to-tail contact is calculated from both cars' real bumper positions.
  const {driver,lead}=scene,age=t-2.65;
  const nose=carLengths[driver.base/16]/2;
  const contact=.86-(nose+carLengths[lead.base/16]/2)/32;
  const approach=progress(t,0,2.65);
  const shove=1-(1-progress(age,0,.41))**3;
  const settle=progress(age,.085,.47);
  const lamps=age>=.13?3:0;
  const hit={age,lamps,signal:age%.72<.36?lamps:0,steer:0};
  const u=age<0?lerp(-Math.min(2,site.rear),contact,approach):
    contact+.065*progress(age,0,.085)-.125*settle;
  motorist(lead,.86+.15*shove,.19+.04*shove,fade(t,0,22.5),{
    ...hit,braking:true,damage:age>=0?2:0
  });
  motorist(driver,u,.19+.038*settle,fade(t,0,22.5),{
    ...hit,nose:nose-1.4,braking:age>-.45,damage:age>=0?1:0,
    steer:age>=0&&age<.32?-1:0
  });
  arrive('ambulance',-.83,4.25,8,22.5,26.5);
  cone(-1.29,8,21.5);cone(-.23,8,21.5);cone(1.32,8,21.5);
  pedestrian('driver',[[3.7,contact],[5.5,.14],[16,.14,2],[19,-.53]]);
  pedestrian('paramedic',[[8,-.63],[10,-.16],[16,-.16],[19,-.87],[21,-.87]]);
 }else if(kind==='arrest'){
  arrive('police',-.64,.25,4,18,22);
  pedestrian('driver',[[0,1.24],[4,.41],[12,.41,2],[16,-.44]]);
  pedestrian('officer',[[4,-.8],[8,.02],[12,.02],[16,-.83],[17,-.83]],{tablet:detailsPose(t-8,3.9)});
 }else{
  const a=progress(t,0,3.5),out=progress(t,17.5,20.45);
  const d=-(Math.min(2.5,site.rear)+.74)*(1-a)**1.46+(site.front-.74)*out*out;
  const bend=progress(d,-.98,-.08)*(1-progress(d,.02,.92));
  motorist(scene.driver,.74+d,.19+.074*bend*bend*(3-2*bend),fade(t,0,20.45),
    pullOver(d,t>=3.5&&t<17.5,t>=17.5,t));
  arrive('police',-.74,3.1,6,20,23);
  cone(-1.17,6,19);cone(1.16,6,17.5);
  pedestrian('driver',[[4,.72],[6,.15],[15,.15,2],[17,.72]]);
  pedestrian('officer',[[6,-.65],[8,-.15],[15,-.15],[18,-.65]]);
  add('breath',-.015,.43,fade(t,9,14,.45));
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
  const patrol=kind==='speed'?speedPatrol(site,options):null;
  const duration=patrol?72:kind==='arrest'?22:kind==='crash'?26.5:kind==='fire'?25:23;
  const random=options.random||Math.random;
  const skin=Math.floor(random()*8);
  const driver=kind==='crash'||kind==='breath'?streetCar(random):null;
  const lead=kind==='crash'?streetCar(random):null;
  if(lead&&lead.base===driver.base)lead.base=(lead.base+16)%64;
  scene={kind,network,site,skin,driver,lead,duration,time:0,actors:empty,patrol,reserved:patrol?.reserved||reserve(site)};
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
   if(scene.patrol)scene.patrol.update(dt,options.traffic||empty);
   if(scene.time>=scene.duration||scene.patrol?.done){
    scene=null;
    wait=60+random()*120;
   }else scene.actors=scene.patrol?.actors||choreography(scene);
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
  if((kind==='fire'||kind==='speed')&&start(pick(choices.filter(k=>k!=='fire'&&k!=='speed'),random),network,options))return;
  wait=12+random()*8;
 }
 function current(){
  if(!scene)return null;
  const {kind,site:{x,y,dir},time,duration}=scene;
  return {kind,label:labels[kind],x,y,dir,time,duration,...scene.patrol?.status()};
 }
 return {current,update,start,reset,patrol:()=>scene?.patrol,objects:()=>scene?.actors||empty,blockers:()=>scene?.reserved||empty};
}
const api={create,carLengths};
root.BBIncidents=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
