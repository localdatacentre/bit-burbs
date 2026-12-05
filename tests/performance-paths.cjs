const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const values=new Map([['save','{"cash":10}'],['save:progress-id','fixture']]);
let writes=0;
const context=vm.createContext({
 starterClaiming:false,giftAcknowledging:false,namedPlay:true,username:'fixture',cityCode:'key',
 cityHandedToExchange:false,cityRenaming:false,cityConflict:false,cityRequest:null,lastCityPush:0,
 cityRevision:'original',SAVE_KEY:'save',Date,JSON,
 document:{hidden:false,getElementById:()=>null},toast(){},lastSyncLabel(){},
 localStorage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},
 cityApi:async()=>({revision:'revision-'+(++writes)}),waitForRoomSave:promise=>promise
});
vm.runInContext(html.slice(html.indexOf('let pendingOwnerGifts='),html.indexOf('let roomRecord=')),context);
vm.runInContext(html.slice(html.indexOf('let cityRequestSnapshot='),html.indexOf('\nfunction save()')),context);
(async()=>{
 assert.equal(await context.pushCity(true,true),true);
 assert.equal(writes,1);
 assert.equal(await context.pushCity(true,true),true);
 assert.equal(writes,1,'an identical confirmed save needs no second request');
 values.set('save','{"cash":11}');
 assert.equal(await context.pushCity(true,true),true);
 assert.equal(writes,2,'changed balances still save before spending');
 context.cityConflict=true;
 assert.equal(await context.pushCity(true,true),false,'cached saves never bypass conflicts');
 console.log('PASS: duplicate cloud-save removal preserves changed saves and conflicts');
})().catch(error=>{console.error(error);process.exitCode=1;});

// Entering the room starts its save before the first purchase, except during recovery.
{
 const events=[];
 const session={visit:0,frame:{bbCityRoom:{},contentWindow:{dispatchEvent(){}},focus(){}},dialog:{showModal(){events.push('visible');}}};
 const entry=vm.createContext({
  starterGate:()=>false,cityRoom:null,namedPlay:true,username:'fixture',cityConflict:false,
  prepareCityRoom:()=>session,crypto:{randomUUID:()=> 'visit'},document:{activeElement:null},
  window:{},returningToCity:false,pushRoomHistory(){},acknowledgeMenuNotice(){},Event,
  SAVE_KEY:'save',saveJSON:()=> '{"cash":10}',
  localStorage:{setItem(){events.push('snapshot');}},pushCity:async()=>{events.push('save');}
 });
 vm.runInContext(html.slice(html.indexOf('function openCityExchange('),html.indexOf('function prepareRoomsWhenIdle(')),entry);
 entry.openCityExchange();
 assert.deepEqual(events,['snapshot','save','visible']);
 entry.cityRoom=null;session.needsRecovery=true;events.length=0;
 entry.openCityExchange();
 assert.deepEqual(events,['visible'],'an uncertain transaction cannot upload a stale snapshot');
}
// Covered rooms leave the confirmed snapshot untouched until the economy resumes.
{
 let frames=0;
 const paused=vm.createContext({document:{hidden:false},cityHandedToExchange:false,cityRoom:{},serviceClock:42,
  requestAnimationFrame(){frames++;},frame(){}});
 const guard=html.slice(html.indexOf('  if (document.hidden||cityHandedToExchange||cityRoom)'),html.indexOf('  simulationAcc += dt;'));
 assert(guard.includes('return;'));
 vm.runInContext('(function(){'+guard+'throw Error("Simulation continued behind crates");})()',paused);
 assert.equal(frames,1);assert.equal(paused.serviceClock,null);
}
