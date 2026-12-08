const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const tasks=require('../small-task-core.js');
const city={cash:1000,level:5};
const positions=Array.from({length:5},(_,i)=>({i:i*2,j:5}));
assert.equal(tasks.start(city,null),null);
assert.equal(tasks.start(city,positions.slice(0,4)),null);
const first=tasks.start(city,positions,0,()=>0);
assert.equal(first.reward,65);
assert.equal(first.xp,3);
assert.equal(first.targets.length,5);
assert.equal(tasks.start(city,positions),null);
assert.equal(tasks.collect(city,0).reward,0);
assert.equal(tasks.collect(city,0),null);
assert.equal(city.cash,1000);
const loaded=JSON.parse(JSON.stringify(city));
assert.equal(loaded.smallTask.active.targets[0].found,true);
for(let n=1;n<4;n++)assert.equal(tasks.collect(loaded,n).reward,0);
{const done=tasks.collect(loaded,4);assert.equal(done.reward,65);assert.equal(done.xp,3);}
assert.equal(loaded.cash,1065);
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
assert.equal(tasks.start({level:1000,cash:0},positions,1e9).reward,93600,'rewards are capped by level');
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

const oldStreetIds='parcel ball keys hat teddy bag plane paper can peel boot cup packet carton backpack umbrella bottle flowers'.split(' ');
const oldAnimals=[...Array.from({length:6},(_,i)=>'cat-'+i),...Array.from({length:12},(_,i)=>'wildlife-'+i),'kangaroo'];
const originalIds=[...oldStreetIds,...oldAnimals];
assert.deepEqual(tasks.items.slice(0,37).map(item=>item.id),originalIds,'Persisted target numbers keep their old identities');
const originalTargets=[
 [7,8,9,12,13],[0],[0,0,0],[1],[8,11,12,16],[2,14],[3,15],[4,6],[5,16,1],[6,1,4],[10,10],
 ...originalIds.slice(11).map((_,i)=>[11+i])
];
for(const [nextJob,expected] of originalTargets.entries()){
 const city={cash:0,smallTask:{nextJob}};
 const task=tasks.start(city,positions.slice(0,expected.length),0,()=>.99);
 assert.deepEqual(task.targets.map(target=>target.item),expected,'Saved job '+nextJob+' retains its original target order');
}
assert.equal(tasks.items.length,61);
assert.equal(new Set(tasks.items.map(item=>item.id)).size,tasks.items.length);
assert.equal(tasks.jobs.length,67);
for(const [roll,field,amount] of [[0,'tickets',1],[.015,'crateVouchers',1],[.025,'restockVouchers',1],[.05,'stars',1]]){
 const saved={cash:0,level:1,smallTask:{completed:1,nextJob:1}};
 const task=tasks.start(saved,[positions[0]],0,()=>roll);
 const restored=JSON.parse(JSON.stringify(saved));
 assert.equal(restored.smallTask.active.bonus.field,field);
 assert.equal(tasks.upgrade(restored,1e9,()=>.99),false);
 tasks.collect(restored,0);assert.equal(restored[field],amount);
 assert.equal(tasks.collect(restored,0),null);assert.equal(restored[field],amount);
}
const old={cash:0,level:1,smallTask:{completed:0,active:{reward:50,targets:[{i:1,j:1,found:true},{i:2,j:2,found:false}]}}};
assert.equal(tasks.upgrade(old,0,()=>.015),true);
assert.equal(old.smallTask.active.targets[0].found,true);
assert.equal(tasks.upgrade(old,999999,()=>0),false);
assert.equal(tasks.collect(old,1).bonus.field,'crateVouchers');
assert.equal(old.crateVouchers,1);
assert.equal(tasks.rewards({level:1},1,0,()=>.99).bonus,null);
console.log('PASS: original target and job indices, saved random bonuses and single payment');

for(let i=0;i<tasks.jobs.length;i++){const c={cash:0,smallTask:{nextJob:i}},j=tasks.plan(c);const t=tasks.start(c,positions.slice(0,j.count),1000,()=>.99);assert.ok(t.story);for(let n=0;n<j.count;n++)tasks.collect(c,n);assert.notEqual(c.smallTask.nextJob,i);assert.equal(tasks.plan(c),tasks.plan(JSON.parse(JSON.stringify(c))));}
assert.ok(tasks.rewards({level:5},5,0,()=>.99).reward>tasks.rewards({level:5},1,0,()=>.99).reward);

// Every new find can be issued, saved, hinted and collected under the original reward rules.
const selectable=new Set(),originalRandom=Math.random;
try{
 const previous=tasks.jobs.findIndex(job=>job.count===1);
 for(let bucket=0;bucket<tasks.jobs.length-1;bucket++){
  const state={cash:0,smallTask:{nextJob:previous}};
  tasks.start(state,positions.slice(0,1),0,()=>.99);
  Math.random=()=>(bucket+.5)/(tasks.jobs.length-1);
  tasks.collect(state,0);
  selectable.add(state.smallTask.nextJob);
 }
 assert.ok(!selectable.has(previous));
 assert.equal(selectable.size,tasks.jobs.length-1,'Every other catalogue job is eligible after a normal claim');
}finally{Math.random=originalRandom;}
const issued=new Set(),mixes=[];
for(let i=37;i<tasks.jobs.length;i++){
 const state={cash:0,level:28,smallTask:{nextJob:i}};
 const job=tasks.plan(state);
 const task=tasks.start(state,positions.slice(0,job.count),11968,()=>.99);
 const expected=task.targets.map(target=>target.item);
 expected.forEach(item=>issued.add(item));
 if(expected.length>1)mixes.push(expected);
 assert.equal(task.reward,tasks.rewards(state,job.count,11968,()=>.99).reward);
 if(job.count>1)assert.equal(tasks.collect(state,0).reward,0);
 const loaded=JSON.parse(JSON.stringify(state));
 assert.equal(tasks.upgrade(loaded,0,()=>0),false,'Reload leaves the issued targets and quoted price alone');
 assert.deepEqual(loaded.smallTask.active.targets.map(target=>target.item),expected);
 for(let k=job.count>1?1:0;k<job.count;k++)tasks.collect(loaded,k);
 assert.equal(loaded.cash,task.reward);
 assert.equal(tasks.collect(loaded,0),null);
}
assert.ok(mixes.length>0);
for(const [art,item] of tasks.items.slice(37).entries()){
 const wildlife=art>=16;
 assert.ok(issued.has(art+37)&&selectable.has(art+37),'Missing job for '+item.name);
 assert.equal(item.group,wildlife?'wildlife':'item',item.name);
 assert.equal(item.atlas,wildlife?'bushFind':'streetFind',item.name);
 assert.equal(item.art,wildlife?art-16:art,item.name);
 context.item=item;context.inB=()=>true;context.nativeAt=()=>false;context.tileAt=()=>null;
 assert.equal(context.huntSuitable(5,5,item),wildlife,'Open ground placement for '+item.name);
 context.tileAt=(i,j)=>i===4&&j===5?{id:'road'}:null;
 assert.ok(context.huntSuitable(5,5,item),'Beside the path: '+item.name);
 assert.equal(context.huntSuitable(4,5,item),false,'No find spawns on the road');
}
for(const job of tasks.jobs.filter(j=>['wildlife','kangaroo'].includes(tasks.items[j.item].group))){
 assert.equal(job.count,1);
 assert.equal(job.variants,undefined,'Species searches identify exactly one animal');
}
console.log('PASS: all new finds and mixed errands persist, follow their habitat and keep the approved payouts');
const mixed={cash:0,smallTask:{active:{item:36,reward:400,rewardVersion:4,targets:[{item:36,found:true},{item:27,found:false},{item:31,found:false}]}}};
assert.equal(tasks.upgrade(mixed),true);
assert.ok(mixed.smallTask.active.targets.every(t=>t.item===36));
assert.equal(mixed.smallTask.active.targets[0].found,true);
assert.equal(mixed.smallTask.active.rewardVersion,tasks.REWARD_VERSION);
assert.equal(tasks.upgrade(mixed),false);

const at=Date.parse('2026-12-08T06:00:00Z');
const regularIncome=13600;
const quiet=()=>.99;
const oneFind=tasks.jobs.findIndex(job=>job.count===1);

function quote(n,income,done=0,random=quiet){
 const city={level:28,smallTask:{today:done,day:tasks.day(at)}};
 return tasks.rewards(city,n,income,random,at);
}
assert.deepEqual([1,2,3,4,5].map(n=>quote(n,6000).reward),[7500,9000,10500,12000,13500],
 'Each target adds 15 seconds to the initial 75 seconds of normal earnings.');
assert.deepEqual([1,2,3,4,5].map(n=>quote(n,6000).xp),[1,1,2,2,3]);
assert.equal(quote(1,0).reward,50);
assert.equal(quote(5,0).reward,90);
assert.equal(quote(1,1e9).reward,16000);
assert.equal(quote(5,1e9).reward,28800);

// A 13,600/minute unboosted, fully staffed HUD rate is 11,968 after normal restocking.
const screenshotNet=13600*(1-.12);
assert.equal(screenshotNet,11968);
assert.deepEqual([quote(1,screenshotNet).reward,quote(5,screenshotNet).reward],[14960,26930]);
assert.equal(quote(1,13600).reward,16000,'Even an unusually productive city is capped by its level.');

// Check every prize boundary with a dense, deterministic set of possible rolls.
for(const n of [1,2,3,5]){
 const counts={tickets:0,crateVouchers:0,restockVouchers:0,stars:0,none:0};
 for(let i=0;i<1000;i++){
  const bonus=quote(n,regularIncome,0,()=>(i+.5)/1000).bonus;
  counts[bonus?.field||'none']++;
  if(bonus)assert.equal(bonus.amount,1);
 }
 const expected=n<3?[10,10,10,40,930]:[15,15,15,60,895];
 assert.deepEqual(Object.values(counts),expected);
}
const repeatCity={cash:0,level:28,smallTask:{nextJob:oneFind}};
const payouts=[];
for(let index=0;index<30;index++){
 repeatCity.smallTask.nextJob=oneFind;
 const task=tasks.start(repeatCity,positions.slice(0,1),regularIncome,()=>0,at);
 payouts.push(task.reward);
 assert.equal(task.xp,index<6?1:0);
 assert.equal(Boolean(task.bonus),index<6);
 assert.equal(tasks.collect(repeatCity,0,at).reward,task.reward);
 assert.equal(tasks.collect(repeatCity,0,at),null);
}
assert.deepEqual(payouts,[...Array(6).fill(16000),...Array(6).fill(6400),...Array(12).fill(2400),...Array(6).fill(5)]);
assert.equal(repeatCity.cash,163230);assert.equal(repeatCity.tickets,6);
assert.equal(tasks.doneToday(repeatCity,at),30);
assert.deepEqual([1,2,3,4,5].map(n=>quote(n,1e9,24).reward),[5,10,15,20,25]);
// Even with no businesses, finishing more jobs never increases the pay per target.
for(let targets=1;targets<=5;targets++){
 const starterTiers=[0,6,12,24].map(done=>{
  const starter={level:1,smallTask:{day:tasks.day(at),today:done}};
  return tasks.rewards(starter,targets,0,quiet,at).reward;
 });
 assert.equal(starterTiers.at(-1),5*targets);
 for(let tier=1;tier<starterTiers.length;tier++)assert.ok(starterTiers[tier]<=starterTiers[tier-1]);
 if(targets===5)assert.deepEqual(starterTiers,[60,25,25,25]);
}
const rollover=Date.parse('2026-12-08T08:00:00Z'); // 6 pm Brisbane.
repeatCity.smallTask.nextJob=oneFind;
const spanning=tasks.start(repeatCity,positions.slice(0,1),regularIncome,quiet,rollover-1);
assert.equal(spanning.reward,5);
assert.equal(tasks.doneToday(repeatCity,rollover-1),30);
assert.equal(tasks.doneToday(repeatCity,rollover),0);
assert.equal(tasks.collect(repeatCity,0,rollover).reward,5,'A saved quote survives the reset.');
assert.equal(tasks.doneToday(repeatCity,rollover),1,'Credit belongs to the day of completion.');
repeatCity.smallTask.nextJob=oneFind;
assert.equal(tasks.start(repeatCity,positions.slice(0,1),regularIncome,quiet,rollover).reward,16000);

const chosenBonus={field:'stars',amount:2,label:'2 dosh'};
const noRequote=()=>{throw Error('Previously shown rewards must not be re-priced or re-rolled');};
for(const oldBonus of [chosenBonus,null]){
 const legacy={cash:910,level:28,smallTask:{completed:5,today:5,day:tasks.day(at),active:{
  item:0,jobIndex:2,rewardVersion:5,reward:39800,xp:8,bonus:oldBonus,
  targets:[{item:0,found:true},{item:0,found:false},{item:0,found:false}]}}};
 const snapshot=JSON.parse(JSON.stringify(legacy.smallTask.active.targets));
 tasks.upgrade(legacy,noRequote,noRequote,at);
 assert.deepEqual(legacy.smallTask.active.targets,snapshot);
 assert.deepEqual([legacy.smallTask.active.reward,legacy.smallTask.active.xp,legacy.smallTask.active.bonus],
  [39800,8,oldBonus]);
 assert.equal(tasks.upgrade(legacy,noRequote,noRequote,at),false);
 assert.equal(tasks.collect(legacy,0,at),null);
 assert.equal(tasks.collect(legacy,1,at).reward,0);
 const restored=JSON.parse(JSON.stringify(legacy));
 const completion=tasks.collect(restored,2,at);
 assert.deepEqual([completion.reward,completion.xp,completion.bonus],[39800,8,oldBonus]);
 assert.equal(restored.cash,40710);assert.equal(restored.stars||0,oldBonus?2:0);
 assert.equal(tasks.collect(restored,2,at),null);
 restored.smallTask.nextJob=oneFind;
 const next=tasks.start(restored,positions.slice(0,1),regularIncome,()=>0,at);
 assert.equal(next.reward,6400);assert.equal(next.xp,0);assert.equal(next.bonus,null);
}
const earlier={level:28,smallTask:{active:{item:1,rewardVersion:4,reward:200,bonus:chosenBonus,targets:[{item:1,found:false}]}}};
let incomeReads=0;
assert.equal(tasks.upgrade(earlier,()=>{incomeReads++;return regularIncome;},quiet,at),true);
assert.equal(incomeReads,1);assert.equal(earlier.smallTask.active.reward,16000);
assert.deepEqual(earlier.smallTask.active.bonus,chosenBonus);
assert.equal(tasks.upgrade(earlier,noRequote,noRequote,at),false);
console.log('PASS normal-income quotes, all daily tiers and reset, bounded bonus odds, and saved job payouts.');

// Exercise the game's actual quote source with a staffed business under different temporary conditions.
const cityRewards=require('../city-reward-core.js');
const staffed={cash:0,level:28,tiles:[{id:'warehouse',lvl:1,hired:277,stock:0}]};
context.S=staffed;context.BBCityRewards=cityRewards;
const normalRate=vm.runInContext('huntIncome()',context);
assert.ok(normalRate>0);
staffed.boostUntil=Date.now()+3600000;staffed.tiles[0].stock=100;
assert.equal(vm.runInContext('huntIncome()',context),normalRate);
assert.match(html,/SmallTasks\.start\(S,positions,huntIncome\(\)\)/);
assert.match(html,/SmallTasks\.upgrade\(S,huntIncome\)/,'Refreshing the hunt panel passes a lazy snapshot');

// At the last tap the save must already contain the wallet, XP and the one daily-board credit.
const tapSource=html.slice(html.indexOf('function tapHunt('),html.indexOf('/* ================= icons (shared)'));
const twoFindIndex=tasks.jobs.findIndex(job=>job.count===2);
const tapCity={cash:100,xp:0,level:28,smallTask:{nextJob:twoFindIndex}};
const tapJob=tasks.start(tapCity,positions.slice(0,2),6000,()=>0);
const savedTaps=[],dailyCredits=[];
const tapContext=vm.createContext({S:tapCity,SmallTasks:tasks,huntHits:[{index:0,x:0,y:0},{index:1,x:100,y:0}],
 huntEffects:[],performance,huntAllowed:()=>true,huntOccluded:()=>false,
 changed(){},updateHunt(){},popup(){},toast(){},fmtExact:String,
 addXP(amount){tapCity.xp+=amount;},dailyAction(action){dailyCredits.push(action);},
 save(){savedTaps.push([tapCity.cash,tapCity.xp,tapCity.tickets||0,dailyCredits.length]);}});
vm.runInContext(tapSource,tapContext);
assert.equal(tapContext.tapHunt(0,0),true);
assert.equal(tapContext.tapHunt(0,0),false);
assert.equal(tapContext.tapHunt(100,0),true);
assert.equal(tapContext.tapHunt(100,0),false);
assert.deepEqual(savedTaps,[[100,0,0,0],[100+tapJob.reward,tapJob.xp,1,1]]);
assert.deepEqual(dailyCredits,['smallTasks']);
console.log('PASS net income snapshot and single settlement of wallet, XP and daily progress from map taps');
