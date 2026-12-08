const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const tasks=require('../small-task-core.js');
const city={cash:1000,level:5};
const positions=Array.from({length:5},(_,i)=>({i:i*2,j:5}));
assert.equal(tasks.start(city,null),null);
assert.equal(tasks.start(city,positions.slice(0,4)),null);
const first=tasks.start(city,positions,0,()=>0);
assert.equal(first.reward,480);
assert.equal(first.xp,12);
assert.equal(first.targets.length,5);
assert.equal(tasks.start(city,positions),null);
assert.equal(tasks.collect(city,0).reward,0);
assert.equal(tasks.collect(city,0),null);
assert.equal(city.cash,1000);
const loaded=JSON.parse(JSON.stringify(city));
assert.equal(loaded.smallTask.active.targets[0].found,true);
for(let n=1;n<4;n++)assert.equal(tasks.collect(loaded,n).reward,0);
{const done=tasks.collect(loaded,4);assert.equal(done.reward,480);assert.equal(done.xp,12);}
assert.equal(loaded.cash,1480);
assert.equal(loaded.smallTask.today,1);
assert.equal(loaded.tickets,1);
assert.equal(tasks.collect(loaded,4),null);
assert.equal(loaded.tickets,1);
assert.equal(tasks.collect(JSON.parse(JSON.stringify(loaded)),4),null);
for(let n=0;n<tasks.jobs.length;n++){
 const job=tasks.plan(loaded),pos=positions.slice(0,job.count);
 const task=tasks.start(loaded,pos);
 assert.ok(task);assert.equal(task.targets.length,job.count);
 for(const target of task.targets)assert.ok(tasks.items[target.item]);
 for(let i=0;i<job.count;i++)tasks.collect(loaded,i);
}
assert.equal(tasks.start({level:1000,cash:0},positions,1e9).reward,602000,'rewards are capped by level');
const html=fs.readFileSync('index.html','utf8');
const source=html.slice(html.indexOf('function huntFree('),html.indexOf('function updateHunt('));
const context=vm.createContext({Number,Math,clamp:(n,a,b)=>Math.max(a,Math.min(b,n)),N:12,W:400,H:800,V:{z:1},TW:64,hulls:[],mapCenterY:400,screenToWorld:()=>({x:6,y:6}),
 inB:(i,j)=>i>=1&&j>=1&&i<10&&j<10,tileAt:(i,j)=>i===2?{id:'hall'}:null,
 nativeAt:(i,j)=>j===3,P:(i,j)=>({x:i*30,y:j*70}),groundBounds:()=>({left:0,right:11,top:0,bottom:11})});
vm.runInContext(source,context);
for(let n=0;n<50;n++){const p=vm.runInContext('huntPosition()',context);assert.ok(p);assert.notEqual(p.i,2);assert.notEqual(p.j,3);assert.ok(p.i<10&&p.j<10);}
context.hulls=[{x0:0,x1:400,y0:0,y1:800}];
assert.ok(vm.runInContext('huntPosition()',context),'Covered viewport still offers nearby free land');
context.V.z=4;context.W=320;context.H=568;
const occupied=[];
for(let n=0;n<5;n++){context.excluded=occupied;const p=vm.runInContext('huntPosition(excluded)',context);assert.ok(p);occupied.push(p);}
assert.equal(new Set(occupied.map(p=>p.i+','+p.j)).size,5);
context.item={group:'item'};
for(let n=0;n<30;n++){const p=vm.runInContext('huntPosition([],null,item)',context);assert.ok(p);assert.ok(p.i===1||p.i===3,'Lost items stay beside developed lots');}
context.tileAt=()=>null;
assert.equal(vm.runInContext('huntPosition([],null,item)',context),null,'No wilderness fallback for belongings');
assert.ok(vm.runInContext("huntPosition([],null,{group:'wildlife'})",context));
context.inB=()=>false;
assert.equal(vm.runInContext('huntPosition()',context),null);
assert.ok(html.includes('active&&!huntPaused&&tl&&!tileAt(tl.i,tl.j)'), 'Missed taps on empty land keep the hunt open');
console.log('PASS: optional hunts, repeat claims, persistence, single and collection jobs, reward cap, safe spawn and blocked map');

assert.equal(tasks.items.length,37);
assert.equal(tasks.jobs.length,37);
for(const [roll,field,amount] of [[0,'tickets',1],[.08,'crateVouchers',1],[.15,'restockVouchers',1],[.25,'stars',1]]){
 const saved={cash:0,level:1,smallTask:{completed:1,nextJob:1}};
 const task=tasks.start(saved,[positions[0]],0,()=>roll);
 const restored=JSON.parse(JSON.stringify(saved));
 assert.equal(restored.smallTask.active.bonus.field,field);
 assert.equal(tasks.upgrade(restored,1e9,()=>.99),false);
 tasks.collect(restored,0);assert.equal(restored[field],amount);
 assert.equal(tasks.collect(restored,0),null);assert.equal(restored[field],amount);
}
const old={cash:0,level:1,smallTask:{completed:0,active:{reward:50,targets:[{i:1,j:1,found:true},{i:2,j:2,found:false}]}}};
assert.equal(tasks.upgrade(old,0,()=>.08),true);
assert.equal(old.smallTask.active.targets[0].found,true);
assert.equal(tasks.upgrade(old,999999,()=>0),false);
assert.equal(tasks.collect(old,1).bonus.field,'crateVouchers');
assert.equal(old.crateVouchers,1);
assert.equal(tasks.rewards({level:1},1,0,()=>.99).bonus,null);
console.log('PASS: all 37 targets, saved random bonuses, single payment and existing-player reward upgrade');

for(let i=0;i<tasks.jobs.length;i++){const c={cash:0,smallTask:{nextJob:i}},j=tasks.plan(c);const t=tasks.start(c,positions.slice(0,j.count),1000,()=>.99);assert.ok(t.story);for(let n=0;n<j.count;n++)tasks.collect(c,n);assert.notEqual(c.smallTask.nextJob,i);assert.equal(tasks.plan(c),tasks.plan(JSON.parse(JSON.stringify(c))));}
assert.ok(tasks.rewards({level:5},5,0,()=>.99).reward>tasks.rewards({level:5},1,0,()=>.99).reward);

for(const job of tasks.jobs.filter(j=>j.item>=24)){assert.equal(job.count,1);assert.equal(job.variants,undefined);}
const mixed={cash:0,smallTask:{active:{item:36,reward:400,rewardVersion:4,targets:[{item:36,found:true},{item:27,found:false},{item:31,found:false}]}}};
assert.equal(tasks.upgrade(mixed),true);
assert.ok(mixed.smallTask.active.targets.every(t=>t.item===36));
assert.equal(mixed.smallTask.active.targets[0].found,true);
assert.equal(mixed.smallTask.active.reward,400);
assert.equal(mixed.smallTask.active.rewardVersion,4);
assert.equal(tasks.upgrade(mixed),true,'version 4 rewards move to version 5');
assert.equal(mixed.smallTask.active.rewardVersion,5);
assert.equal(tasks.upgrade(mixed),false);

// Version 5: income-scaled coins, XP, and a daily taper so hunts can't be farmed.
{
 const at=Date.parse('2026-12-08T04:00:00Z');
 const r1=tasks.rewards({level:20},1,726,()=>.99,at),r5=tasks.rewards({level:20},5,726,()=>.99,at);
 assert.equal(r1.reward,1450);assert.equal(r1.xp,4);
 assert.equal(r5.reward,5080);assert.equal(r5.xp,12);
 assert.ok(tasks.rewards({level:20},1,0,()=>.99,at).reward>=500,'a level floor still applies with no income');
 const city={cash:0,level:20,smallTask:{completed:0,nextJob:3}};
 const rewardsSeen=[];
 for(let n=0;n<30;n++){
  city.smallTask.nextJob=3;const task=tasks.start(city,[positions[0]],726,()=>0,at);
  rewardsSeen.push([task.reward,task.xp,!!task.bonus]);
  assert.ok(tasks.collect(city,0,at).reward>0);
 }
 assert.deepEqual(rewardsSeen[0],[1450,4,true]);
 assert.deepEqual(rewardsSeen[11],[1450,4,true]);
 assert.deepEqual(rewardsSeen[12],[580,0,false],'jobs 13-24 pay 40% with no XP or bonus');
 assert.deepEqual(rewardsSeen[24],[150,0,false],'later jobs pay 10%');
 assert.equal(city.smallTask.today,30);
 // The count starts again after the 6 pm Brisbane turnover.
 const next=at+8*3600000;
 assert.equal(tasks.doneToday(city,next),0);
 city.smallTask.nextJob=3;assert.equal(tasks.start(city,[positions[0]],726,()=>.99,next).reward,1450);
 // A bonus already rolled on a version 4 job is kept when it upgrades.
 const legacy={level:20,smallTask:{active:{item:1,rewardVersion:4,reward:200,bonus:{field:'stars',amount:1,label:'1 dosh'},targets:[{item:1,found:false}]}}};
 assert.equal(tasks.upgrade(legacy,726,()=>.99,at),true);
 assert.equal(legacy.smallTask.active.reward,1450);assert.equal(legacy.smallTask.active.bonus.field,'stars');
}
console.log('PASS: income-scaled rewards, XP, daily taper and turnover, kept bonuses');
