// Navigation stays in tile coordinates. A visitor is separate from the population
// simulation and never adds a job, consumes stock, or enters a city save.
window.BBPeople=(()=>{
 'use strict';
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const key=(x,y)=>Math.round(x*1000)+','+Math.round(y*1000);
 const visitable=d=>['home','hall','shop','ind','svc','school','util','transport'].includes(d?.type);
 // The door on a four-view model turns with the building, independently of
 // the camera. Older two-view art mirrors instead. Player homes supply world
 // coordinates already, including the two hidden faces.
 function doors(tile,entries,width,depth,rotates){
   if(tile.playerHome)return entries;
   const turn=Number(tile.turned||0)%4;
   return entries.map(entry=>{
     const {x,y}=entry, side=entry.side==='front'?1:0;
     if(!rotates)return turn%2?{x:y,y:x,side:side?'right':'front'}:entry;
     const [u,v]=[[x,y],[depth-y,x],[width-x,depth-y],[y,width-x]][turn];
     return {x:u,y:v,side:['right','front','left','back'][(side+turn)%4]};
   });
 }
 // Find every roadside access for the plot, preferring actual doors. A rear
 // road can be used for a kerbside visit, never a shortcut through the walls.
 function approaches(i,j,w,h,tile,entries,nodes){
   const options=[];
   function add(x,y,side){
     const kerb=nodes.get(key(x,y));
     if(!kerb?.links.length)return;
     let best={kerb,tile,door:false,distance:Infinity};
     for(const door of entries){
       if(door.side!==side)continue;
       const vertical=side==='left'||side==='right';
       const at={x:i+door.x,y:j+door.y,lot:true,door:true};
       const edge=vertical?{x,y:at.y}:{x:at.x,y};
       const gap=distance(edge,kerb);
       if(gap>.5||at.x<i||at.y<j||at.x>i+w||at.y>j+h)continue;
       const approach=distance(edge,at)+gap;
       if(approach>=best.distance)continue;
       // The walk turns onto the garden path at the kerb, outside the fence.
       const gate={...edge,lot:true,gate:true};
       best={tile,kerb,door:true,distance:approach,path:[at,gate,kerb]};
     }
     options.push(best);
   }
   for(let col=0;col<w;col++){
     add(i+col+.5,j+h+.06,'front');add(i+col+.5,j-.06,'back');
   }
   for(let row=0;row<h;row++){
     add(i+w+.06,j+row+.5,'right');add(i-.06,j+row+.5,'left');
   }
   return options.sort((a,b)=>Number(b.door)-Number(a.door)||a.distance-b.distance);
 }
 // A walk can be redirected from the middle of a link. Finish that link,
 // or double back along it. Never snap to a nearby, disconnected footpath.
 function createVisitor({clear,arrived,interrupted,random=Math.random}){
   let graph,stops,roads,groups,actor,goal,follow=false;
   function bind(nodes,frontages,roadStops){
     if(nodes===graph)return;
     graph=nodes;stops=frontages;roads=roadStops;
     groups=new Map();
     for(const n of graph.values())if(n.links.length){
       if(!groups.has(n.component))groups.set(n.component,{points:[],places:[]});
       groups.get(n.component).points.push(n);
     }
     let home,hall;
     for(const [tile,options] of stops){
       if(tile.playerHome&&options.length)home=options[0];
       if(tile.id==='hall'&&options.length)hall=options[0];
       for(const stop of options)groups.get(stop.kerb.component)?.places.push(stop);
     }
     if(actor){
       // A street edit elsewhere must not interrupt a walk in progress.
       const k=actor.anchor.key,newAnchor=nodes.get(k);
       const remap=p=>!p.key?p:nodes.get(p.key);
       const path=actor.path.map(remap);
       const valid=path.every((p,i)=>p&&(!p.key||!path[i-1]?.key||path[i-1].links.includes(p)));
       const sameDoor=s=>!s?.door||stops.get(s.tile)?.some(b=>b.door&&b.kerb.key===s.kerb.key&&distance(s.path[0],b.path[0])<.001);
       if(newAnchor?.links.length&&valid&&sameDoor(actor.origin)&&sameDoor(goal)&&
           (!goal?.tile||[...(stops.get(goal.tile)||[]),...(roads.get(goal.tile)||[])].some(s=>s.kerb.key===goal.kerb.key))){
         actor.anchor=newAnchor;actor.path=path;
         if(goal)goal.kerb=remap(goal.kerb);
         return;
       }
       if(goal?.manual)interrupted();
       actor=null;goal=null;follow=false;
     }
     const largest=[...groups.values()].sort((a,b)=>b.points.length-a.points.length)[0];
     const start=home?.kerb||hall?.kerb||largest?.places[0]?.kerb||largest?.points[0];
     if(start)spawn(start);
   }
   function spawn(start){
     goal=null;
     actor={x:start.x,y:start.y,alpha:1,player:true,anchor:start,path:[start],
       index:1,travel:0,wait:1.2,walking:false,dir:1,depthAt:null};
   }
   function choose(tile){
     const options=stops.get(tile)||roads.get(tile);
     return options?.find(s=>s.kerb.component===actor?.anchor.component);
   }
   function direct(stop,manual){
     const w=actor;
     const a=w.path[w.index-1],b=w.path[w.index];
     const forward=b?.key?b:null,back=a?.key?a:null;
     const first=forward||back||w.anchor;
     const source=[first];
     if(forward&&back&&forward!==back)source.push(back);
     const target=stop.kerb,parents=new Map(source.map(s=>[s,null]));
     for(let i=0;i<source.length&&!parents.has(target);i++){
       for(const n of source[i].links)if(!parents.has(n)){parents.set(n,source[i]);source.push(n);}
     }
     if(!parents.has(target))return false;
     const road=[];
     for(let p=target;p;p=parents.get(p))road.push(p);
     road.reverse();
     let out=[];
     if(!forward&&!back){
       // In a doorway or on the gate leg. Retrace just the remaining approach.
       const place=w.origin||goal;
       if(place?.door){
         const gate=place.path[1];
         out=[gate];
         w.origin=place;
       }
     }else if(!w.walking&&goal?.door){
       out=[goal.path[1]];w.origin=goal;
     }
     const end=stop.door?[stop.path[1],stop.path[0]]:[];
     const path=[{x:w.x,y:w.y,lot:!!w.depthAt,door:!!w.depthAt}];
     for(const p of [...out,...road,...end]){
       if(distance(p,path.at(-1))>.0001)path.push(p);
       else path[path.length-1]=p;
     }
     w.path=path;w.index=1;w.wait=0;w.blocked=0;w.walking=true;
     if(!w.depthAt)w.origin=null;
     w.anchor=road[0];goal={...stop,manual};
     return true;
   }
   function visit(tile,nearby=false){
     if(!actor)return 'Build a road with a footpath first.';
     if(!stops.get(tile)?.length&&!roads.get(tile)?.length)return 'This spot needs a footpath beside it.';
     let stop=choose(tile);
     if(!stop&&nearby){
       stop=(stops.get(tile)||roads.get(tile))[0];
       // Explicitly start a separate walk on the requested block. Prefer a
       // kerb a couple of tiles away, with no jump across traffic on screen.
       const queue=[stop.kerb],seen=new Set(queue);
       let start=stop.kerb;
       for(let i=0;i<queue.length&&i<100;i++){
         const n=queue[i];
         if(clear(n)&&distance(n,stop.kerb)>distance(start,stop.kerb))start=n;
         if(distance(start,stop.kerb)>=1.9)break;
         for(const next of n.links)if(!seen.has(next)){seen.add(next);queue.push(next);}
       }
       spawn(start);actor.alpha=0;
     }
     if(!stop||!direct(stop,true))return 'separate';
     follow=true;
     return '';
   }
   function roam(){
     const group=groups.get(actor.anchor.component);
     const local=group.places.filter(s=>s.tile!==goal?.tile&&distance(actor,s.kerb)<7);
     const pool=local.length&&random()<.78?local:group.points;
     const dest=pool[Math.floor(random()*pool.length)];
     direct(dest.kerb?dest:{kerb:dest},false);
   }
   function tick(dt){
     const w=actor;
     if(!w||dt<=0)return;
     if(!w.walking){
       w.wait-=dt;
       if(w.wait<=0)roam();
       return;
     }
     let remaining=dt*(goal.manual ? .42 : .25);
     while(remaining>0&&w.index<w.path.length){
       const a=w.path[w.index-1],b=w.path[w.index],d=distance(w,b);
       const step=Math.min(d,remaining),t=d?step/d:1;
       const candidate={x:w.x+(b.x-w.x)*t,y:w.y+(b.y-w.y)*t};
       if(!clear(candidate)){
         w.blocked+=dt;
         if(w.blocked>10){if(goal.manual)interrupted();follow=false;direct({kerb:w.anchor},false);}
         return;
       }
       w.blocked=0;w.travel+=step;remaining-=step;
       w.dir=Math.abs(b.x-a.x)>Math.abs(b.y-a.y)?(b.x>a.x?0:2):(b.y>a.y?1:3);
       w.x=candidate.x;w.y=candidate.y;
       w.depthAt=a.door?b:b.door?a:null;
       w.alpha=b.door?Math.min(1,distance(w,b)/.085):Math.min(1,w.alpha+step/.085);
       if(step===d){w.index++;if(b.key){w.anchor=b;w.origin=null;}}
     }
     if(w.index<w.path.length)return;
     w.alpha=goal.door?0:1;
     w.walking=false;w.wait=goal.door?3:goal.manual?6:1.6;
     w.path=[goal.kerb];w.index=1;w.anchor=goal.kerb;w.origin=goal.door?goal:null;
     if(goal.manual){arrived(goal);goal.manual=false;}
   }
   return {bind,visit,tick,actor:()=>actor,goal:()=>goal,following:()=>follow,
     follow(value){follow=value;},reset(){graph=actor=goal=null;follow=false;}};
 }
 return {createVisitor,visitable,doors,approaches,key};
})();
