'use strict';
const assert=require('node:assert/strict');
const Daily=require('../daily-task-core.js');
const before=new Date(2026,11,2,17,59,59).getTime();
const reset=new Date(2026,11,2,18).getTime();
const profiles=[
 {level:1,population:0,homes:0,businesses:0,cpm:0,housingRoom:0,openJobs:0,stored:0,upgradable:0},
 {level:5,population:8,homes:2,businesses:1,cpm:12,housingRoom:2,openJobs:1,stored:0,upgradable:3},
 {level:80,population:1000,homes:70,businesses:35,cpm:9500,housingRoom:30,openJobs:20,stored:5,upgradable:50},
 {level:100,population:2000,homes:100,businesses:70,cpm:20000,housingRoom:0,openJobs:0,stored:0,upgradable:0}
];
for(const profile of profiles)for(let player=0;player<20;player++){
 let board=null;
 for(let day=0;day<8;day++){
  const at=reset+day*86400000;
  const old=board;
  board=Daily.liveBoard(board,at,'player-'+player,profile);
  assert.equal(board.tasks.length,10);
  assert.equal(new Set(board.tasks.map(t=>t.family)).size,10);
  assert(board.tasks.every(t=>Number.isFinite(t.target)&&t.target>0));
  for(const [metric,cap] of [['cityOrder',profile.businesses],['cityDelivery',profile.businesses],['sellingStores',profile.businesses],['rentHomes',profile.homes]])
   assert(board.tasks.filter(t=>t.metric===metric).every(t=>t.target<=Math.max(1,cap)));
  assert(board.tasks.filter(t=>t.metric==='restoreAny').every(t=>t.target<=profile.stored));
  if(!profile.housingRoom)assert(!board.tasks.some(t=>t.metric==='newResidents'));
  if(!profile.openJobs)assert(!board.tasks.some(t=>t.metric==='newJobs'));
  const saved=JSON.parse(JSON.stringify(board));
  assert.deepEqual(Daily.liveBoard(saved,at+3600000,'player-'+player,profiles[2]),saved);
  if(old)assert.notDeepEqual(board.tasks.map(t=>t.id),old.tasks.map(t=>t.id));
 }
}
// Check the actual, rounded 10/15/20-minute active-sales targets for each city.
const salesTargets=profile=>Daily.adaptiveTemplates(profile).filter(t=>t.metric==='activeSales').map(t=>t.target);
assert.deepEqual(salesTargets(profiles[0]),[]);
assert.deepEqual(salesTargets(profiles[1]),[125,175,250]);
assert.deepEqual(salesTargets(profiles[2]),[95000,142500,190000]);
const salesBoard=Daily.liveBoard(null,reset,'player-0',profiles[2]);
const sale=salesBoard.tasks.find(t=>t.metric==='activeSales');
assert(sale,'fixture includes an active-sales task');
Daily.liveProgress(salesBoard,'activeSales',reset+1,25);
assert.equal(sale.progress,25);
Daily.liveProgress(salesBoard,'activeSales',reset+86400000,sale.target);
assert.equal(sale.progress,25,'sales after reset cannot advance yesterday’s board');
const original=Daily.liveBoard(null,before,'fixture',profiles[1]);
original.tasks[0].progress=original.tasks[0].target;original.tasks[0].claimed=true;
const migrated=Daily.liveBoard({...original,version:5},before,'fixture',profiles[2]);
assert.deepEqual(migrated.tasks,original.tasks);
assert.equal(Daily.claim({daily:migrated,wallet:{},revision:migrated.revision},migrated.tasks[0].key,before,migrated.revision).ok,false);
const fresh=Daily.liveBoard(migrated,reset,'fixture',profiles[1]);
assert.equal(fresh.day,'2026-12-02');assert(fresh.tasks.every(t=>t.progress===0&&!t.claimed));
assert.equal(Daily.liveBoard(fresh,reset+10,'fixture',profiles[1]),fresh);
assert.equal(Daily.liveBoard(fresh,reset+3*86400000,'fixture',profiles[1]).day,'2026-12-05');
assert.equal(Daily.localDay(reset-1),'2026-12-01');
assert.equal(Daily.nextLocalReset(reset-1),reset);
assert.equal(Daily.nextLocalReset(reset),reset+86400000);
console.log('PASS 640 daily boards: empty/small/large/full cities, varied daily lists, stable targets, claims, 6pm and missed-day rollover');
