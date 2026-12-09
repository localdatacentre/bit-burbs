const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const city={cash:10,tiles:[{id:'house',lvl:2},null]};
const values=new Map([['save',JSON.stringify(city)],['save:progress-id','progress-123']]);
const requests=[];
const context=vm.createContext({
 starterClaiming:false,giftAcknowledging:false,namedPlay:true,username:'fixture',cityCode:'key',
 cityHandedToExchange:false,cityRenaming:false,cityConflict:false,cityRequest:null,lastCityPush:0,
 cityRevision:'original',SAVE_KEY:'save',Date,JSON,
 document:{hidden:false,getElementById:()=>null},toast(){},lastSyncLabel(){},
 localStorage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},
 cityApi:async payload=>{
  requests.push(structuredClone(payload));
  return {revision:'revision-'+requests.length};
 },waitForRoomSave:promise=>promise
});
vm.runInContext(html.slice(html.indexOf('let pendingOwnerGifts='),html.indexOf('let roomRecord=')),context);
vm.runInContext(html.slice(html.indexOf('let cityRequestSnapshot='),html.indexOf('\nfunction save()')),context);
(async()=>{
 const expected={action:'save',name:'fixture',code:'key',revision:'original',progress:'progress-123',city};
 assert.equal(await context.pushCity(true,true),true);
 assert.deepEqual(requests,[expected]);
 assert.equal(values.get('save:cloud-revision'),'revision-1');
 assert.equal(await context.pushCity(true,true),true);
 assert.equal(requests.length,1,'an identical confirmed save needs no second request');
 const nextCity={...city,cash:11};
 values.set('save',JSON.stringify(nextCity));
 assert.equal(await context.pushCity(true,true),true);
 assert.deepEqual(requests,[expected,{...expected,revision:'revision-1',city:nextCity}]);
 assert.equal(values.get('save:cloud-revision'),'revision-2');
 context.cityConflict=true;
 assert.equal(await context.pushCity(true,true),false,'cached saves never bypass conflicts');
 assert.equal(requests.length,2);
 console.log('PASS: duplicate cloud-save removal preserves changed saves and conflicts');
})().catch(error=>{console.error(error);process.exitCode=1;});

// Entering the room starts its save before the first purchase, except during recovery.
{
 const events=[];
 const session={visit:0,frame:{bbCityRoom:{},contentWindow:{dispatchEvent(){}},focus(){}},dialog:{showModal(){events.push('visible');}}};
 const entry=vm.createContext({
  starterGate:()=>false,cityRoom:null,namedPlay:true,username:'fixture',cityConflict:false,
  pinkArm:true,renderSheet(){},
  prepareCityRoom:()=>session,crypto:{randomUUID:()=> 'visit'},document:{activeElement:null},
  window:{},returningToCity:false,pushRoomHistory(){},acknowledgeMenuNotice(){},pauseCityFrames(){},Event,
  updateBrowserTint(){events.push('tint');},SAVE_KEY:'save',saveJSON:()=> '{"cash":10}',
  localStorage:{setItem(){events.push('snapshot');}},pushCity:async()=>{events.push('save');}
 });
 vm.runInContext(html.slice(html.indexOf('function openCityExchange('),html.indexOf('function prepareRoomsWhenIdle(')),entry);
 entry.openCityExchange();
 assert.equal(entry.pinkArm,false,'entering a room cancels an armed theme purchase');
 assert.deepEqual(events,['snapshot','save','visible','tint']);
 entry.cityRoom=null;session.needsRecovery=true;events.length=0;
 entry.openCityExchange();
 assert.deepEqual(events,['visible','tint'],'an uncertain transaction cannot upload a stale snapshot');
}
// Each view owns a single frame loop, capped by Performance options. Sheets keep
// ticking and a room or hidden tab leaves the confirmed snapshot untouched.
{
 const raf=new Map(),timers=new Map(),noop=()=>{},listeners={addEventListener:noop};
 let t=1000,id=0,renders=0,ticks=0;
 const ctx=vm.createContext({
  document:{hidden:false,addEventListener:noop},window:listeners,cv:listeners,performance:{now:()=>t},
  requestAnimationFrame:fn=>{raf.set(++id,fn);return id;},cancelAnimationFrame:key=>raf.delete(key),
  setTimeout:(fn,delay)=>{fn.due=t+delay;timers.set(++id,fn);return id;},clearTimeout:key=>timers.delete(key),
  sheet:null,cityHandedToExchange:false,cityRoom:null,serviceClock:null,last:t,mg:null,parts:[],bigWin:null,fx:{},
  lightsOnAt:()=>true,camAnim:null,skyAcc:0,updateSky:noop,simulationAcc:0,
  tick:()=>ticks++,serviceBuses:noop,pumpRewardPopup:noop,updateWalkers:noop,updateWildlife:noop,updateCars:noop,
  render:()=>renders++,sampleFPS:noop,drawFx:noop,uiAcc:0,hudDirty:false,saveAcc:0,dirty:false,fpsStart:null,fpsFrames:0,
  zoomAnim:null,pointers:new Map(),clamp:(x,min,max)=>Math.min(max,Math.max(min,x)),
  PERFORMANCE_FPS:{low:15,regular:30,ultra:60},performanceMode:'ultra',
  // Main-only frame steps that this cadence test does not exercise.
  updateRoadHandles:noop,warmCityArt:noop,cityMenu:{hidden:true},save:noop,routineSaveInterval:()=>5,tickCashDisplay:noop,
  cityFailed:message=>{throw Error(message);},console:{error:(m,e)=>{throw e;}}
 });
 vm.runInContext(html.slice(html.indexOf('let cityFrameRequest='),html.indexOf('/* ================= boot')),ctx);
 function run(queue,step){
  assert.equal(queue.size,1);const [key,fn]=queue.entries().next().value;queue.delete(key);t+=step;fn(t);
 }
 ctx.queueCityFrame();ctx.queueCityFrame();
 run(raf,17);assert.equal(renders,1);
 ctx.sheet='bag';run(raf,17);assert.equal(renders,1);assert.equal(raf.size,0);
 assert.equal([...timers.values()][0].due,t+50);
 run(timers,50);assert.equal(ticks,1);assert.equal(renders,1);
 ctx.parts.push({});run(timers,50);assert.equal(raf.size,1,'celebrations resume display refresh');
 ctx.parts.length=0;run(raf,17);
 ctx.sheet=null;ctx.queueCityFrame();assert.equal(timers.size,0,'closing a sheet cancels its pending tick');
 const beforeRoom=ticks;
 ctx.cityRoom={};ctx.pauseCityFrames();ctx.queueCityFrame();assert.equal(raf.size,0);
 ctx.frame(t);assert.equal(ticks,beforeRoom);assert.equal(ctx.serviceClock,null);
 t+=60000;ctx.cityRoom=null;ctx.resumeCityFrames();ctx.resumeCityFrames();run(raf,17);
 assert.equal(ctx.serviceClock,t);
 ctx.document.hidden=true;ctx.pauseCityFrames();ctx.resumeCityFrames();
 assert.equal(raf.size+timers.size,0);
 ctx.document.hidden=false;
 Object.assign(ctx,Object.fromEntries(['updateHunt','paintNewIcons','updateHUD','checkDaily','showDaily',
  'renderCard','renderSheet','showBagNotice','tutTick','updateDiceUI','updateWheelUI','updateCrateUI','updateMarketUI']
  .map(key=>[key,noop])),{pendingLevel:false});
 // Each mode draws its rate on 60 Hz and 120 Hz screens, dragging included.
 for(const [mode,fps] of [['low',15],['regular',30],['ultra',60]])for(const hz of [60,120]){
  ctx.performanceMode=mode;ctx.pauseCityFrames();ctx.resumeCityFrames();
  run(raf,0);
  const start=renders;
  ctx.pointers.set(1,{});
  for(let i=1;i<=hz*2;i++)run(raf,1000/hz+(i%3-1)*.4);
  ctx.pointers.clear();
  assert.equal(renders-start,fps*2,mode+' draws '+fps+' fps on '+hz+' Hz');
  assert.equal(timers.size,0);
 }
 // A sheet never ticks faster than the cap.
 ctx.performanceMode='low';ctx.sheet='bag';ctx.pauseCityFrames();ctx.resumeCityFrames();run(raf,0);
 assert.ok([...timers.values()][0].due-t>=1000/15-1e-9,'a low cap also slows sheet ticks');
 ctx.sheet=null;
 console.log('PASS: Performance options cap the game at 15, 30 and 60 fps, sheet ticks, room pause, and immediate resume');
}
