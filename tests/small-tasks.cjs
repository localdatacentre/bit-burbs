const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const tasks=require('../small-task-core.js');
const city={cash:1000,level:5};
const positions=Array.from({length:5},(_,i)=>({i:i*2,j:5}));
assert.equal(tasks.start(city,null),null);
assert.equal(tasks.start(city,positions.slice(0,4)),null);
const first=tasks.start(city,positions,0,()=>0);
assert.equal(first.reward,300);
assert.equal(first.targets.length,5);
assert.equal(tasks.start(city,positions),null);
assert.equal(tasks.collect(city,0).reward,0);
assert.equal(tasks.collect(city,0),null);
assert.equal(city.cash,1000);
const loaded=JSON.parse(JSON.stringify(city));
assert.equal(loaded.smallTask.active.targets[0].found,true);
for(let n=1;n<4;n++)assert.equal(tasks.collect(loaded,n).reward,0);
assert.equal(tasks.collect(loaded,4).reward,300);
assert.equal(loaded.cash,1300);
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
assert.equal(tasks.start({level:1000,cash:0},positions,1e9).reward,1680);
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
assert.equal(tasks.upgrade(mixed),false);
const candidateSource=html.slice(html.indexOf('function huntCandidates()'),html.indexOf('huntHint.onclick='));
const candidateContext=vm.createContext({S:{smallTask:{active:{targets:[{item:36,i:1,j:1,found:false}],seen:[]}}},D:{homes:[]},wildlife:[{kind:0,x:2,y:2},{kind:1,x:3,y:3},{kind:0,x:4,y:4}],nativeWalkable:()=>true});
vm.runInContext(candidateSource,candidateContext);
assert.equal(vm.runInContext('huntCandidates().length',candidateContext),3);
assert.equal(vm.runInContext('huntCandidates().every(c=>c.item===36)',candidateContext),true);
vm.runInContext("S.smallTask.active.seen=['wild:0']",candidateContext);
assert.equal(vm.runInContext('huntCandidates().length',candidateContext),2);
vm.runInContext('S.smallTask.active.targets[0].found=true',candidateContext);
assert.equal(vm.runInContext('huntCandidates().length',candidateContext),0);

vm.runInContext("S.smallTask.active.targets[0].found=false;S.smallTask.active.alternatives=[{item:36,i:5,j:5},{item:36,i:6,j:6}]",candidateContext);
assert.equal(vm.runInContext('huntCandidates().filter(c=>!c.ambient).length',candidateContext),3);
for(let item=18;item<37;item++){
 candidateContext.S.smallTask.active={targets:[{item,found:false}],alternatives:[{item,i:1,j:1},{item,i:2,j:2}]};
 assert.equal(vm.runInContext('huntCandidates().filter(c=>!c.ambient).length',candidateContext),3);
}
