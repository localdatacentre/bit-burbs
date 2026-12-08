// A failed Dosh shop claim in the live city stays quiet and is rechecked by reading, never re-claimed.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync(require('path').join(__dirname,'..','banksia-exchange.html'),'utf8');
const src=html.slice(html.indexOf('function startDoshShop(){'),html.indexOf('function renderShop(){'));
let click;
const el=()=>{const e={hidden:false,textContent:'',innerHTML:'',disabled:false,dataset:{},classList:{toggle(){}},
 querySelector:q=>(e._q[q] ||= el()),querySelectorAll:()=>[],replaceChildren(){},append(){},
 addEventListener:(n,f)=>{if(n==='click')click=f;},hasAttribute:()=>false,_q:{}};return e;};
const screen=el(),status=el(),wallet=el();
const toasts=[],timers=[],calls=[],replies=[];
const res=(ok,body,st)=>({ok,status:st||(ok?200:503),json:async()=>body});
const shopView={day:1,resetAt:Date.now()+1e7,offers:[{id:'a',price:0,rewards:{cash:1}}],claims:['a'],dosh:5};
const ctx={$:q=>q==='#screen'?screen:q==='#dosh-shop-status'?status:wallet,
 setRoom(){},showBalance(){},paint(){},icon:()=>'',fmt:String,toast:t=>toasts.push(t),
 localResetTime:()=>'6pm',doshShopSchedule:()=>({day:1,resetAt:Date.now()+1e7,offers:[{id:'a',price:0,rewards:{cash:1}}]}),
 BBStage:{liveRelease:true},
 BBCityRoom:{isActive:()=>true,snapshot:()=>({wallet:{dosh:5},shopClaims:null,cityName:'c'})},
 document:{hidden:false,addEventListener(){}},addEventListener(){},localStorage:{setItem(){}},
 setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length},clearTimeout(){},
 readRoom:async()=>{calls.push('read');return replies.shift();},
 liveCityRelease:async(a,c)=>{calls.push(c?'claim':'read');const r=replies.shift();if(r instanceof Error)throw r;return r;}};
ctx.globalThis=ctx;ctx.window=ctx;
vm.createContext(ctx);
vm.runInContext(src+';startDoshShop();',ctx);
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 timers.length=0;
 replies.push(res(false,{error:'Could not sync the city. Try again.'}));
 click({target:{closest:()=>({dataset:{offer:'a'},hasAttribute:()=>false})}});
 await tick();await tick();
 assert.deepEqual(toasts,[],'no error toast');
 assert.equal(status.textContent,'','no error text');
 assert.equal(timers.length,1,'quiet recheck scheduled');
 replies.push(new Error('offline'));
 timers.shift().fn();await tick();await tick();
 assert.deepEqual(toasts,[]);assert.equal(timers.length,1,'keeps checking');assert(timers[0].ms>1500);
 replies.push(res(true,shopView));
 timers.shift().fn();await tick();await tick();
 assert.deepEqual(calls,['claim','read','read'],'rechecks read only, never re-claim');
 assert.deepEqual(toasts,[]);
 console.log('PASS shop quiet recovery');
})().catch(e=>{console.error(e);process.exit(1)});
