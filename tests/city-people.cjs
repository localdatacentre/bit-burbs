'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const game=read('index.html'),sw=read('service-worker.js');
for(const file of ['city-people.js','city-incidents.js','incident-art.js']){
 const asset=game.match(new RegExp('./'+file+'[?]v=[0-9-]+'))[0];
 assert(sw.includes("'"+asset+"'"),file+' must be available offline');
}
const window={};
vm.runInNewContext(read('city-people.js'),{window});
const people=window.BBPeople;
assert(people.visitable({type:'shop'}));
assert(!people.visitable({type:'decor'}));
const home={id:'house',playerHome:{style:1}},shop={id:'bakery'},other={id:'library'};
const map=new Map(),key=(i,j)=>i+','+j;
for(let i=1;i<=7;i++)for(const j of [4,9])map.set(key(i,j),{id:'road'});
map.set('2,3',home);map.set('6,3',shop);map.set('3,8',other);
const tileAt=(x,y)=>map.get(key(x,y)),isRoad=(x,y)=>tileAt(x,y)?.id==='road';
const entries=[{x:.5,y:.72,side:'front'}];
const gameCtx=vm.createContext({
 BBPeople:people,N:14,isRoad,tileAt,fpOf:()=>[1,1],traffic:[],buses:[],walkingGraph:null,
 DEFS:{bakery:{type:'shop'},house:{type:'home'},library:{type:'svc'}},
 streetMap:()=>({buildings:[{i:2,j:3,t:home},{i:6,j:3,t:shop},{i:3,j:8,t:other}]}),
 playerHouseSprite:()=>({entrances:[{x:.27,y:.7,side:'front',gate:4.32}]}),
 spriteOf:()=>({entrances:entries}),fourSidedModels:new Set(['bakery','house'])
});
vm.runInContext(game.slice(game.indexOf('let walkFountains=null;'),game.indexOf('function spawnWalker()')),gameCtx);
let blocked=false,visits=0,interrupted=0;
const run=people.createVisitor({clear:()=>!blocked,arrived:()=>visits++,interrupted:()=>interrupted++,random:()=>.4});
const bind=()=>{
 gameCtx.makeWalkingGraph();
 run.bind(gameCtx.walkingKerbs,gameCtx.walkingPlaces,gameCtx.walkingRoads);
};
bind();
const player=run.actor();
assert.equal(player.x,2.5);assert.equal(player.y,4.06);
function finish(){
 for(let i=0;i<1500&&run.actor().walking;i++){
   const w=run.actor(),{x,y}=w;run.tick(.03);
   assert(Math.hypot(w.x-x,w.y-y)<.013);
   assert(w.depthAt||gameCtx.safeFootpathPoint(w.x,w.y),JSON.stringify([w.x,w.y]));
 }
 assert(!run.actor().walking);
}
assert.equal(run.visit(shop),'');
blocked=true;run.tick(.1);assert.equal(player.x,2.5);blocked=false;
run.tick(1.5);
const before=player.x;
bind();assert.equal(player.x,before);
assert.equal(run.visit(home),'');finish();
assert.equal(player.x,2.27);assert.equal(player.y,3.7);assert.equal(player.alpha,0);
assert.equal(run.visit(shop),'');finish();
assert.equal(visits,2);assert.equal(player.x,6.5);assert(Math.abs(player.y-3.72)<1e-8);
assert.equal(run.visit(tileAt(3,4)),'');finish();
assert.equal(player.alpha,1);assert.equal(visits,3);
assert.equal(run.visit(other),'separate');assert.equal(run.actor(),player);
assert.equal(run.visit(other,true),'');finish();assert.equal(visits,4);
assert.equal(run.actor().x,3.5);assert(Math.abs(run.actor().y-8.72)<1e-8);
assert.equal(run.visit(tileAt(6,9)),'');run.tick(.1);
map.delete('5,9');bind();assert.equal(interrupted,1);
for(let i=0;i<500;i++)run.tick(.03);
assert(run.actor().travel>0,'automatic walks resume');
for(const k of [...map.keys()])if(map.get(k).id==='road')map.delete(k);
bind();assert(!run.actor());assert.match(run.visit(shop),/road/);
for(let turned=0;turned<4;turned++){
 const door=people.doors({turned},entries,1,1,true)[0];
 assert.equal(door.side,['front','left','back','right'][turned]);
 const coords=[[.5,.72],[.28,.5],[.5,.28],[.72,.5]][turned];
 assert.equal(door.x,coords[0]);assert.equal(door.y,coords[1]);
}
console.log('PASS: player walking, visits, doors, detours, separate blocks, street edits, traffic and offline assets');
