const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'exchange-account.js'), 'utf8');
const roomHtml = fs.readFileSync(path.join(__dirname, '..', 'banksia-exchange.html'), 'utf8');
const hydrate = roomHtml.match(/function crateRoomData\(snapshot\)\{[\s\S]*?^\}/m)[0];
const projectWallet = require('../tools/project-crate-wallet.cjs');
const pendingKey = 'banksia-exchange:pending-city-command:fixture-account';
const fixture = {
  name:'fixture', accountRef:'fixture-account', crateRevision:2, stock:[1,0,0,0,0],
  wallet:{crateVouchers:10}, assets:[], listings:[], opening:null
};
const tierCosts=[2,6,14,30,80];
const displayHelpers=roomHtml.slice(roomHtml.indexOf('function pendingCrates()'),roomHtml.indexOf('function crateDisplay('));
const button = () => ({disabled:false, setAttribute() {}});

function openRoom({knownAccount=false,pending=null,stock=fixture.stock,active=true,holdCommand=false,rejectCommand=false,failCommands=0}={}) {
  const calls = [], actions = [];
  const server=structuredClone(fixture);
  const events = {};
  const pendingRecords = new Map(pending ? [[pendingKey,JSON.stringify(pending)]] : []);
  const accountBar = {style:{},textContent:'',append() {}};
  const timers=[],controls={};
  const snapshot = {cityName:fixture.name, stock, wallet:fixture.wallet};
  if(knownAccount)Object.assign(snapshot,{accountRef:fixture.accountRef,crateRevision:2});
  let respond,finishCommand,requestNumber=0;
  const commandWait=new Promise(resolve=>{finishCommand=resolve;});
  const visuals=[];
  const firstRead = new Promise(resolve => { respond=resolve; });
  const context = {
    embeddedCrates:snapshot, BBStage:{liveRelease:true}, tiers:tierCosts.map(cost=>['crate',cost]),fmt:String,
    data:{...fixture}, animation:null,page:'vault',tierIndex:0,
    BBCityRoom:{isActive:()=>active,snapshot:()=>snapshot},
    location:{search:'',hash:''},URLSearchParams,
    clearTimeout() {}, setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;}, setInterval() {}, addEventListener:(event,listener)=>{events[event]=listener;},
    crypto:{randomUUID:()=> 'request-'+(++requestNumber)},
    sessionStorage:{
      ...(pending ? {[pendingKey]:JSON.stringify(pending)} : {}),
      getItem:key=>pendingRecords.get(key), setItem:(key,v)=>pendingRecords.set(key,v),
      removeItem:key=>pendingRecords.delete(key)
    },
    document:{getElementById:id=>id==='exchangeAccount'?accountBar:(controls[id] ||= {style:{}}),addEventListener() {},createElement:()=>button()},
    readRoom:()=>{calls.push('read');return firstRead;},
    liveCityRelease:async(action,command)=>{
      calls.push(action);actions.push(command);
      if(holdCommand)await commandWait;
      if(rejectCommand)throw Error('Connection lost');
      if(failCommands>0){failCommands--;return {ok:false,status:503,json:async()=>({error:'Could not sync the city. Try again.'})};}
      server.crateRevision++;
      if(command.action==='crate'){server.wallet.crateVouchers-=tierCosts[command.tier];server.stock[command.tier]++;}
      server.opening=command.action==='open'?{tier:0,winners:[{kind:'dosh',amount:10}]}:null;
      return {ok:true,json:async()=>structuredClone(server)};
    },
    render() {}, closeModal() {},showCratePending:()=>()=>{},
    showOpeningPending:()=>{visuals.push('moving');return {finish:()=>{visuals.push('stop');return 120;}};},
    showOpening:(_resume,elapsed)=>visuals.push(['land',elapsed])
  };
  context.window=context;
  vm.createContext(context);
  vm.runInContext(hydrate+'\n'+displayHelpers+'\n'+source,context);
  return {calls,actions,pendingRecords,context,snapshot,visuals,finishCommand,timers,accountBar,controls,settle:b=>context.settleEmbedded({action:'crate',tier:1},b),
    open:()=>{active=true;events['bb-room-open']();},close:()=>{active=false;events['bb-room-close']();},
    respond:(view=fixture)=>respond({ok:true,json:async()=>view})};
}

async function run(){
  const styleContext=vm.createContext({Math});
  vm.runInContext(roomHtml.slice(roomHtml.indexOf('function crateRollStyle('),roomHtml.indexOf('// One reel starts')),styleContext);
  const styles=Array.from({length:100},()=>styleContext.crateRollStyle(0));
  assert(new Set(styles.map(style=>style.duration)).size>1,'roll duration varies');
  assert(new Set(styles.map(style=>style.startIndex)).size>1,'roll start varies');
  for(const style of styles){
   assert(style.duration>=6800&&style.duration<8400);
   assert(style.offset>=-.3&&style.offset<.3,'pointer always lands inside the actual winning card');
   assert(style.startIndex>=1&&style.startIndex<=4);
  }

  const legacy={v:2,crateVouchers:4,crates:{silver:2,steel:1,wood:1,gold:1,diamond:1,premium:1},
    keys:{steel:4,gold:3,diamond:1}};
  const original=structuredClone(legacy);
  assert.equal(projectWallet(legacy).crateVouchers,92);
  assert.deepEqual(legacy,original,'displaying converted vouchers never edits the city');
  assert.equal(projectWallet({...legacy,crateConversion:{version:1}}).crateVouchers,4);
  assert.ok(projectWallet({...legacy,crates:{unknown:1}}).crateInventoryError);

  const cold=openRoom();
  assert.deepEqual(cold.calls,[],'browsing known stock does not read the account');
  const tap=cold.settle(button());
  const doubleTap=cold.settle(button());
  assert.deepEqual(cold.calls,['read']);
  cold.respond();await Promise.all([tap,doubleTap]);
  assert.deepEqual(cold.calls,['read','releaseExchange']);
  assert.equal(cold.actions[0].revision,2);
  assert.equal(cold.actions[0].tier,1);
  assert.equal(cold.pendingRecords.size,0);

  const warm=openRoom({knownAccount:true});
  await warm.settle(button());
  assert.deepEqual(warm.calls,['releaseExchange'],'a known account submits directly');

  const opening=openRoom({knownAccount:true,holdCommand:true});
  const openingTap=opening.context.settleEmbedded({action:'open',tier:0,count:1},button());
  assert.deepEqual(opening.visuals,['moving'],'reel starts before any server response');
  assert.equal(opening.context.data.opening==null,true,'no unconfirmed reward');
  await opening.context.settleEmbedded({action:'open',tier:0,count:1},button());
  assert.equal(opening.actions.length,1,'double tap submits only once');
  opening.finishCommand();await openingTap;
  assert(opening.visuals.some(v=>Array.isArray(v)&&v[0]==='land'&&v[1]===120));
  const failed=openRoom({knownAccount:true,rejectCommand:true});
  await failed.context.settleEmbedded({action:'open',tier:0,count:1},button());
  assert.equal(failed.context.data.opening==null,true);
  assert(!failed.visuals.some(Array.isArray),'failed requests never land a reward');
  assert.equal(failed.pendingRecords.size,1,'uncertain transactions retain their retry ID');
  const coldOpen=openRoom();
  const earlyOpen=coldOpen.context.settleEmbedded({action:'open',tier:0,count:1},button());
  assert.deepEqual(coldOpen.visuals,['moving'],'cold account lookup cannot delay animation');
  coldOpen.respond();await earlyOpen;

  const buying=openRoom({knownAccount:true,holdCommand:true});
  const firstBuy=buying.context.settleEmbedded({action:'crate',tier:0},button());
  assert.equal(buying.context.crateVoucherBalance(),8,'vouchers are reserved on the tap');
  assert.equal(buying.context.crateStock(0),2,'pending crate is visible immediately');
  assert.equal(buying.context.data.wallet.crateVouchers,10,'confirmed balance stays untouched');
  const nextBuy=buying.context.settleEmbedded({action:'crate',tier:0},button());
  assert.equal(buying.context.crateVoucherBalance(),6,'a second tap queues without a server wait');
  assert.equal(buying.actions.length,1,'requests are serialized');
  buying.finishCommand();await Promise.all([firstBuy,nextBuy]);
  assert.equal(buying.actions.length,2);
  assert.deepEqual(buying.actions.map(action=>action.revision),[2,3]);
  assert.equal(buying.context.crateStock(0),3);
  assert.equal(buying.context.crateVoucherBalance(),6);
  assert.equal(buying.context.BBCratePurchases.length,0);
  assert.notEqual(buying.actions[0].requestId,buying.actions[1].requestId,'each intended purchase has its own retry ID');

  const failedBuy=openRoom({knownAccount:true,rejectCommand:true});
  await failedBuy.context.settleEmbedded({action:'crate',tier:0},button());
  assert.equal(failedBuy.context.crateVoucherBalance(),10,'failed reservations are released');
  assert.equal(failedBuy.context.crateStock(0),1,'no unconfirmed crate is kept');
  assert.equal(failedBuy.pendingRecords.size,1,'lost responses keep their original retry ID');

  const buyThenOpen=openRoom({knownAccount:true,holdCommand:true});
  const queuedBuy=buyThenOpen.context.settleEmbedded({action:'crate',tier:0},button());
  const queuedOpen=buyThenOpen.context.settleEmbedded({action:'open',tier:0,count:1},button());
  assert.deepEqual(buyThenOpen.visuals,['moving'],'opening animates while the purchase is still saving');
  assert.equal(buyThenOpen.actions.length,1,'open cannot overtake its purchase');
  buyThenOpen.finishCommand();await Promise.all([queuedBuy,queuedOpen]);
  assert.deepEqual(buyThenOpen.actions.map(action=>action.action),['crate','open']);
  assert.equal(buyThenOpen.actions[1].revision,3);

  const budget=openRoom({knownAccount:true,holdCommand:true});
  const budgetBuy=budget.context.settleEmbedded({action:'crate',tier:1},button());
  await budget.context.settleEmbedded({action:'crate',tier:1},button());
  assert.equal(budget.context.BBCratePurchases.length,1,'queued purchases cannot overspend vouchers');
  budget.finishCommand();await budgetBuy;

  const unknown=openRoom({stock:null});
  const join=unknown.settle(button());
  assert.deepEqual(unknown.calls,['read'],'a tap joins the stock lookup');
  unknown.respond();await join;
  assert.deepEqual(unknown.calls,['read','releaseExchange']);

  const interrupted={action:'crate',tier:3,accountRef:fixture.accountRef,account:fixture.name,
    revision:1,requestId:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'};
  const recovery=openRoom({pending:interrupted});
  const earlyTap=recovery.settle(button());
  recovery.respond();await earlyTap;
  assert.deepEqual(recovery.actions.map(action=>action.requestId),[interrupted.requestId],
    'recovery resends only the original request when tapped again');
  assert.equal(recovery.pendingRecords.size,0);

  const prewarm=openRoom({active:false,stock:null,pending:interrupted});
  assert.deepEqual(prewarm.calls,[],'dormant frames do not fetch, even during recovery');
  prewarm.open();
  assert.deepEqual(prewarm.calls,['read']);
  prewarm.respond();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(prewarm.actions[0].requestId,interrupted.requestId);

  const cancelled=openRoom();
  const closingTap=cancelled.settle(button());
  cancelled.close();
  cancelled.context.page='storage';
  Object.assign(cancelled.snapshot,{wallet:{crateVouchers:75},stock:[4,0,0,0,0]});
  cancelled.open();
  cancelled.respond();await closingTap;
  assert.deepEqual(cancelled.calls,['read'],'a purchase waiting on a previous visit is cancelled');
  assert.equal(cancelled.pendingRecords.size,0);
  assert.equal(cancelled.context.page,'vault');
  assert.equal(cancelled.context.data.wallet.crateVouchers,75);
  assert.equal(cancelled.context.data.stock[0],4);

  // A held purchase whose city save fails stays quiet and settles on a background retry.
  const stuck=openRoom({stock:null,pending:interrupted,failCommands:2});
  stuck.respond();
  await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
  assert.equal(stuck.accountBar.textContent,'','no error text in the live game');
  assert.equal(stuck.controls.screen.style.display,'','crates stay on screen');
  assert.equal(stuck.pendingRecords.size,1,'the held purchase keeps its retry ID');
  assert.equal(stuck.timers.length,1,'a quiet retry is scheduled');
  stuck.timers.shift().fn();
  await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
  assert.equal(stuck.accountBar.textContent,'');
  assert.equal(stuck.timers.length,1,'retries back off and continue');
  assert(stuck.timers[0].ms>1500);
  stuck.timers.shift().fn();
  await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
  assert.equal(stuck.pendingRecords.size,0,'the retry settles the original purchase');
  assert.deepEqual(new Set(stuck.actions.map(action=>action.requestId)),new Set([interrupted.requestId]));
  assert.equal(stuck.timers.length,0,'retries stop once settled');

  const failedTap=openRoom({knownAccount:true,failCommands:1});
  await failedTap.context.settleEmbedded({action:'open',tier:0,count:1},button());
  assert.equal(failedTap.accountBar.textContent,'','a failed tap shows no error');
  assert.equal(failedTap.controls.screen.style.display,'');
  assert.equal(failedTap.timers.length,1);
}
run().then(()=>console.log('PASS: embedded Crates browsing, first tap, and recovery'));
