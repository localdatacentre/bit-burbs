'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const at = new Date(2026,10,17,18).getTime();
const minute = 60000;
const context = vm.createContext({at, time:at, document:{hidden:false}, saved:null});
context.window = context;
for (const name of ['economy-core.js','daily-task-core.js','daily-task-session.js']) vm.runInContext(read(name),context);
const html = read('index.html');
for (const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(script);
vm.runInContext(`
const Core=LabCore, ECON={bakery:{jobs:3,stock:150,delivery:3,fee:.04,factor:1}};
const DEFS={bakery:{type:'shop',cat:'retail',cost:100}};
const businessRates={bakery:[10,10,10,10,10]};
let S={tiles:[],cash:10000,level:1,economyLab:{version:1,balanceVersion:2,lastAction:at,settled:at,nextId:0,weekDays:[]}};
const tile={id:'bakery',lvl:1,pr:[{s:at+30*60000,o:0}]};
const D={list:[{t:tile,d:DEFS.bakery,employees:3,ok:true,pow:true,wat:true}]};
const now=()=>time, labState=()=>S.economyLab, username='fixture';
const WHEEL_CD=43200000, BUILD_TABS=[], cityDecorationIds=new Set();
const nextDailyReset=at=>Date.parse(Core.cycle(at)+'T08:00:00Z')+86400000;
const bizCpm=()=>10;
const loginRewardState=()=>({available:true});
const canUp=()=>false, modelReady=()=>false, costOf=()=>1, isStop=()=>false; DEFS.hall={lvl:1};

const labAward=n=>Core.award(S,n),changed=()=>{},renderSheet=()=>{};
const save=()=>{saved=JSON.stringify(S)};
`+html.slice(html.indexOf('const Daily = window.DailyTasks;'),html.indexOf('function economyMigrate')),context);
const run = code => vm.runInContext(code,context);
run('labSyncTasks()');
assert.equal(run('S.dailyGenerated.version'),10);
assert.equal(run('S.dailyGenerated.tasks.length'),10);
assert(run("S.dailyGenerated.tasks.every(t=>t.id.startsWith('city-')&&!t.ids.length)"));
const keys = run('JSON.stringify(S.dailyGenerated.tasks.map(t=>t.key))');
run('save();S=JSON.parse(saved);labSyncTasks()');
assert.equal(run('JSON.stringify(S.dailyGenerated.tasks.map(t=>t.key))'),keys);
for (let tick=1;tick<=120;tick++) {
  context.time = at+tick*minute;
  run(`S.economyLab.lastAction=time;
  if(tile.pr[0].s<=time&&!tile.pr[0].o){
    tile.pr[0].o=time+3*60000;
    dailyAction('cityOrder',1,tile.labId,time);
  }
  Core.settle(S,D.list,time,ECON,businessRates);`);
}
run('labSyncTasks()');
assert.equal(run("S.dailyGenerated.tasks.some(t=>t.metric==='trade')"),false);
run("dailyAction('freeSpin')");
assert(run("S.dailyGenerated.tasks.filter(t=>t.metric==='freeSpin').every(t=>t.progress===1)"));
const completed=run('S.dailyGenerated.tasks.filter(t=>t.progress>=t.target).length');
if(!completed)run('dailyAction(S.dailyGenerated.tasks[0].metric,S.dailyGenerated.tasks[0].target)');
const claimable=run('S.dailyGenerated.tasks.filter(t=>t.progress>=t.target).reduce((n,t)=>n+t.reward.crateVouchers,0)');
assert(claimable>0);
run('for(const task of S.dailyGenerated.tasks)labDailyClaim(task.key)');
assert.equal(run('S.crateVouchers'),claimable);
const before = context.saved;
run('S=JSON.parse(saved);labDailyClaim(S.dailyGenerated.tasks.find(t=>t.claimed).key)');
assert.equal(context.saved,before);
context.time = at+86400000;
run('labSyncTasks()');
assert.equal(run('S.dailyGenerated.day'),'2026-11-18');
console.log('PASS: game assignment, settlement, claims, save/reload and reset');

const Daily=require('../daily-task-core.js');
assert(Daily.LIVE_TEMPLATES.length>=36);
assert.equal(new Set(Daily.LIVE_TEMPLATES.map(t=>t.id)).size,Daily.LIVE_TEMPLATES.length);
const fresh=Daily.liveBoard(null,at,'fixture');
assert.equal(fresh.tasks.reduce((sum,t)=>sum+(t.reward.wheelTickets||0),0),2);
// Four Easy, four Medium and two Hard tasks, each paid by its tier.
assert.deepEqual([0,1,2].map(rank=>fresh.tasks.filter(t=>t.rank===rank).length),Daily.TIER_QUOTA);
assert(fresh.tasks.every(t=>JSON.stringify(t.reward)===JSON.stringify(Daily.TIER_REWARDS[t.rank])&&t.tier===Daily.TIER_NAMES[t.rank]));
assert(fresh.tasks.filter(t=>Daily.BUILD_FAMILIES.includes(t.family)).length<=4);
// Clearing all ten unlocks the bonus once.
const cleared=structuredClone(fresh);
assert.equal(Daily.bonusReady(cleared),false);
for(const t of cleared.tasks){t.progress=t.target;t.claimed=true;}
assert.equal(Daily.bonusReady(cleared),true);
assert.deepEqual(Daily.claimBonus(cleared,at),Daily.CLEAR_BONUS);
assert.equal(Daily.claimBonus(cleared,at),null);
assert.equal(Daily.bonusReady(cleared),false);
const active=board=>board.tasks.filter(t=>!t.archived);
assert.equal(active(fresh).length,10);
assert.equal(new Set(active(fresh).map(t=>t.family)).size,10);
assert.equal(Daily.liveBoard(fresh,at+3600000,'fixture'),fresh);
assert.deepEqual(Daily.liveBoard(null,at,'fixture'),fresh);
const reset=Daily.nextLocalReset(at);
assert.equal(new Date(reset).getHours(),Daily.RESET_HOUR);
assert.equal(Daily.localDay(reset-1),'2026-11-17');
assert.equal(Daily.localDay(reset),'2026-11-18');
assert.notDeepEqual(active(Daily.liveBoard(fresh,reset,'fixture')).map(t=>t.id),active(fresh).map(t=>t.id));
const old={day:require('../economy-core.js').cycle(at),version:4,receipts:{previous:true},tasks:[
  {id:'old',key:'completed',target:1,progress:1,claimed:false,reward:{dosh:1}},
  {id:'old2',key:'unfinished',target:1,progress:0,claimed:false}
]};
const migrated=Daily.liveBoard(old,at,'fixture');
assert.equal(active(migrated).length,10);
assert.deepEqual(migrated.tasks.filter(t=>t.archived).map(t=>t.key),['completed']);
assert.equal(Daily.claim({daily:migrated,wallet:{},revision:0},'completed',at,0).ok,true);
const task=fresh.tasks[0];
Daily.liveProgress(fresh,task.metric,reset,1);
assert.equal(task.progress,0);

const retired=['rentCoins','rentHomes','cityCoins','sellingStores','cityDelivery','newResidents','newJobs','moveBuilding','rotateBuilding','buildUtility'];
assert(Daily.LIVE_TEMPLATES.every(t=>!retired.includes(t.metric)));
for(const profile of [{level:1,freeSpinAvailable:false},{level:40,businesses:12,stored:5,upgradable:10}]){
  for(let player=0;player<100;player++){
    const board=Daily.liveBoard(null,at,String(player),profile);
    assert.equal(active(board).length,10);
    assert.equal(new Set(board.tasks.map(t=>t.family)).size,10);
    if(profile.freeSpinAvailable===false)assert(!board.tasks.some(t=>t.metric==='freeSpin'));
  }
}
const previous=structuredClone(fresh);
previous.version=7;
const [automatic,completedTask]=previous.tasks;
Object.assign(automatic,{family:'move',metric:'moveBuilding',target:3,progress:1});
Object.assign(completedTask,{family:'rotate',metric:'rotateBuilding',target:1,progress:1});
const revised=Daily.liveBoard(previous,at+minute,'fixture');
const replacement=revised.tasks[0];
assert(!retired.includes(replacement.metric));
assert.equal(replacement.key,automatic.key);
assert.deepEqual(replacement.reward,automatic.reward);
assert.deepEqual(revised.tasks.slice(1),previous.tasks.slice(1));
assert.equal(Daily.liveBoard(revised,at+minute,'fixture'),revised);
Daily.liveProgress(revised,replacement.metric,at+minute,replacement.target);
assert.equal(replacement.progress,replacement.target);
const utility=Daily.LIVE_TEMPLATES.find(t=>t.metric==='expandUtilities');
const board={...fresh,revision:0,tasks:[{...utility,progress:0,assignedAt:at}]};
Daily.liveProgress(board,'expandUtilities',at,1,'power');
Daily.liveProgress(board,'expandUtilities',at,1,'power');
assert.equal(board.tasks[0].progress,1);
Daily.liveProgress(board,'expandUtilities',at,1,'water');
assert.equal(board.tasks[0].progress,2);
console.log('PASS: active objectives, ten unique families, saved-board migration and distinct buildings');

const trading = profile=>Daily.adaptiveTemplates(profile).filter(t=>t.metric==='activeSales');
assert.deepEqual(trading({cpm:6000}).map(t=>t.target),[60000,120000,180000]);
assert.equal(trading({cpm:0}).length,0);
assert.deepEqual(Daily.adaptiveTemplates({affordableRushes:1}).filter(t=>t.metric==='rushDelivery').map(t=>t.target),[1]);

vm.runInContext(html.slice(html.indexOf('function labAccrue('),html.indexOf('function labTouch(')),context);
vm.runInContext(html.slice(html.indexOf('function rushDelivery('),html.indexOf('const bizAcc =')),context);
run(`function labServicesOK(){return true;}
function stockDuration(){return 150*60000;}
function eventPts(){}function track(){}
const EVENT={perDelivery:1};
D.cap=S.pop=0;tile.labId='test-shop';
const taskDay=Daily.localDay(now());
S.dailyGenerated={day:taskDay,version:Daily.LIVE_VERSION,status:'ready',revision:0,tasks:[
 {metric:'activeSales',target:10000,progress:0,assignedAt:now()},
 {metric:'rushDelivery',target:2,progress:0,assignedAt:now()}
]};
S.economyLab.settled=now()-60000;S.economyLab.lastAction=now();
tile.pr[0]={s:now()+60000,o:0};
labAccrue(now(),true);`);
assert.equal(run('S.dailyGenerated.tasks[0].progress'),0);
context.time+=60000;
run('labAccrue(now(),false)');
assert(run('S.dailyGenerated.tasks[0].progress>0'));
run('deliverProduct(tile,tile.pr[0],0,now())');
assert.equal(run('S.dailyGenerated.tasks[1].progress'),0);
run('rushDelivery(tile,tile.pr[0],0,now());rushDelivery(tile,tile.pr[0],0,now())');
assert.equal(run('S.dailyGenerated.tasks[1].progress'),1);
console.log('PASS: city-scaled sales, foreground-only credit, and distinct paid rushes');

// New task types only appear when the city can finish them today.
const metricsFor=profile=>new Set(Daily.adaptiveTemplates(profile).map(t=>t.metric));
const landFree=['spinWheel','openCrate','fullStock','busVisit','loginReward'];
const bare=metricsFor({level:30});
assert(landFree.every(metric=>!bare.has(metric)));
const able=metricsFor({level:30,spinsAvailable:5,crateOpens:5,sellingBusinesses:1,stops:1,loginAvailable:true});
assert(landFree.every(metric=>able.has(metric)));
assert.deepEqual(Daily.adaptiveTemplates({spinsAvailable:3}).filter(t=>t.metric==='spinWheel').map(t=>t.target),[3]);
assert.deepEqual(Daily.adaptiveTemplates({crateOpens:1}).filter(t=>t.metric==='openCrate').map(t=>t.target),[1]);
// Keeping every business selling only counts in the foreground, and stops when shelves empty.
run(`S.dailyGenerated.tasks=[{metric:'fullStock',target:5,progress:0,assignedAt:now()}];
tile.pr[0]={s:now()+10*60000,o:0};S.economyLab.settled=now();S.economyLab.lastAction=now();`);
context.time+=60000;
run('labAccrue(now(),false)');
assert(Math.abs(run('S.dailyGenerated.tasks[0].progress')-1)<1e-9);
context.time+=60000;
run('S.economyLab.lastAction=now();labAccrue(now(),true)');
assert(Math.abs(run('S.dailyGenerated.tasks[0].progress')-1)<1e-9);
run('tile.pr[0]={s:now()-1,o:0};S.economyLab.lastAction=now()');
context.time+=60000;
run('labAccrue(now(),false)');
assert(Math.abs(run('S.dailyGenerated.tasks[0].progress')-1)<1e-9);
console.log('PASS: land-free task gating and foreground full-stock minutes');
