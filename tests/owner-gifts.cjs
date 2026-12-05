const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const game=path.join(__dirname,'..'),gift=require('../owner-gift.js'),core=require('../economy-core.js');
const html=fs.readFileSync(path.join(game,'index.html'),'utf8');
const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+1));
const legacy={id:'old',at:1,amounts:{cash:1e9,stars:1,deeds:2,tickets:3,crateVouchers:10,restockVouchers:5}};
assert.equal(gift.linesFor(legacy).length,6);
assert.equal(gift.linesFor(legacy)[0].quantity,1e9);
const shop={building:{id:'deli',lvl:1,ownerGiftStock:true}};
const school={building:{id:'school',lvl:1}};
const amounts={cash:50,stars:1,deeds:2,tickets:3,crateVouchers:10,restockVouchers:5,coinBoost10:2,xp:30,
 'decoration.tree':3,'building.deli':2,'building.school':1};
for(const tier of ['silver','gold','emerald','ruby','diamond'])amounts['crate.'+tier]=5;
const mixed={id:'new',at:2,amounts,lines:Object.entries(amounts).map(([id,quantity])=>({id,label:id,quantity}))};
const audit={ownerGifts:{old:legacy,new:mixed},ownerGiftSeen:{old:true}};
assert.deepEqual(gift.unseen(audit),[mixed]);
assert.deepEqual(gift.linesFor(mixed),mixed.lines);
const local={v:2,tiles:[{id:'school'},{id:'new-build'}],level:1,xp:0,cash:1200.5,stars:2,
 crates:{steel:0},items:{tree:1},shopItems:{tree:1},storedBuildings:[{building:{id:'local'}}]};
const remote={...audit,city:{storedBuildings:[shop,shop,school]},revision:'gift',
  ownerGiftRebase:{baseRevision:'base',revision:'gift',receipts:[mixed]}};
const initial=JSON.stringify(local);
const result=gift.merge(local,remote,'base',core.award);
assert.equal(result.cash,1250.5);assert.equal(result.coinBoostTokens[10],2);assert.equal(result.crateVouchers,10);
assert.equal(result.items.tree,4);assert.equal(result.shopItems.tree,4);assert.equal(result.storedBuildings.length,3);
assert.equal(result.storedBuildings[1].building.ownerGiftStock,true);
assert.equal(result.bagUnread,true);assert.deepEqual(result.crates,{steel:0});
assert.deepEqual(result.tiles,local.tiles);assert.equal(JSON.stringify(local),initial);
assert.equal(gift.merge(local,remote,'other-device',core.award),null);
assert.equal(gift.merge(local,{...remote,city:{storedBuildings:[]}},'base',core.award),null);
assert.equal(gift.merge(local,{...remote,ownerGiftRebase:null},'base',core.award),null);
const skipped={id:'skip',amounts:{'building.school':1,cash:3},appliedAmounts:{cash:3},lines:[
 {id:'building.school',quantity:0,note:'Already owned',requestedQuantity:1},{id:'cash',quantity:3}]};
const makeRemote=(receipts,baseRevision='base')=>({...remote,ownerGiftRebase:{...remote.ownerGiftRebase,baseRevision,receipts}});
assert.equal(gift.merge(local,makeRemote([skipped]),'base',core.award).cash,1203.5);
assert.deepEqual(gift.merge(local,makeRemote([]),'base',core.award),local);
assert.equal(gift.merge(local,makeRemote([mixed],null),null,core.award).cash,result.cash);
assert.equal(gift.merge(local,makeRemote([mixed,mixed]),'base',core.award),null);
const values=new Map([['city:cloud-revision','base']]);
const storage={getItem:k=>values.get(k)??null,setItem(k,v){if(k.endsWith(':cloud-revision'))throw Error('interrupted');values.set(k,v);}};
assert.throws(()=>gift.writeMerged(storage,'city',result,'base','gift'));
assert.equal(gift.readRevision(storage,'city'),'gift');
const kv=new Map([['city',JSON.stringify(local)],['city:cloud-revision','base'],['city:progress-id','progress']]);
let latest='gift',lastSave,pushes=0,proofCalls=0;
const context=vm.createContext({BBOwnerGifts:gift,Core:core,S:JSON.parse(initial),username:'fixture',cityCode:'test',
 SAVE_KEY:'city',cityRevision:'base',firstCitySubmission:null,cityConflict:false,giftAcknowledging:false,starterClaiming:false,
 namedPlay:true,cityHandedToExchange:false,cityRenaming:false,lastCityPush:0,cityRequest:null,
 localStorage:{getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,v),removeItem:k=>kv.delete(k)},
 document:{hidden:false,getElementById(){return null;}},rememberRoomRecord(){},lastExchangeView:{},pendingOwnerGifts:[],
 hudDirty:false,simulationDirty:false,toast(){},lastSyncLabel(){},
 cityApi:async body=>{
  if(body.action==='open'){proofCalls++;assert.equal(body.giftBaseRevision,'base');context.S.cash+=10;return remote;}
  if(body.action==='save'){
   pushes++;assert.equal(body.city._ownerGiftSync,undefined);
   if(body.revision!==latest)throw Object.assign(Error('conflict'),{status:409});
   latest='saved';lastSave=body.city;return {revision:latest};
  }
 }});
vm.runInContext(section('function firstGiftBase(','let roomRecord='),context);
vm.runInContext(section('let cityRequestSnapshot=','\nfunction save()'),context);
(async()=>{
 assert.equal(await context.pushCity(true,true),true);
 assert.equal(lastSave.cash,1260.5,'a gift racing a save preserves local play during the roundtrip');
 assert.equal(lastSave.storedBuildings.length,3);assert.equal(pushes,2);assert.equal(proofCalls,1);
 assert.deepEqual(context.pendingOwnerGifts,[mixed]);assert.equal(context.lastExchangeView,null);
 assert.equal(await context.pushCity(true,true),true);assert.equal(pushes,2);
 async function checkFirstSave(lostAfterCommit){
  let onServer=false,firstRequest=true,latest=null,calls=0;
  const money=JSON.parse(initial);money.cash=250;
  const initialRaw=JSON.stringify(money),id='3'.repeat(32);
  const store=new Map([['city',initialRaw],['city:progress-id',id]]);
  const ctx=vm.createContext({...context,S:money,cityRevision:null,cityRequest:null,cityConflict:false,firstCitySubmission:null,
   localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
   cityApi:async body=>{
    if(body.action==='open'){
     assert.equal(body.giftBaseRevision,null);assert.equal(body.giftBaseProgress,id);
     assert.equal(body.giftBaseCity.cash,250);return makeRemote([mixed],null);
    }
    calls++;
    if(firstRequest){
     firstRequest=false;onServer=lostAfterCommit;throw Error('Connection lost');
    }
    if(body.revision===null){
     assert.equal(body.city.cash,250,'retry identical first-save body');
     if(onServer)throw Object.assign(Error('already saved'),{status:409});
     onServer=true;return {revision:'first'};
    }
    latest=body.city;return {revision:'after'};
   }});
  vm.runInContext(section('function firstGiftBase(','let roomRecord='),ctx);
  vm.runInContext(section('let cityRequestSnapshot=','\nfunction save()'),ctx);
  assert.equal(await ctx.pushCity(true,true),false);
  money.cash+=5;store.set('city',JSON.stringify(money));
  assert.equal(await ctx.pushCity(true,true),true);
  assert.equal(latest.cash,lostAfterCommit?305:255);assert.equal(calls,3);
 }
 await checkFirstSave(true);
 await checkFirstSave(false);
 const session=new Map();
 const logins=vm.createContext({BBOwnerGifts:gift,Core:core,localStorage:context.localStorage,sessionStorage:{removeItem:k=>session.delete(k)},localSlot:()=> 'city',lastUser:'last',localGuestFlag:'guest',pendingOwnerGifts:[],validName:()=>true,importVerifiedGuest(){},requireVerifiedSession(){},
  cityApi:async()=>({...remote,emailLinked:true,verified:true,revision:'saved',expires:Date.now()+1e5}),forgetFirstGiftBase(){}});
 vm.runInContext(section('async function openPlayerCity(','async function requirePlayerCity('),logins);
 await logins.openPlayerCity({name:'fixture',code:'a'.repeat(32)},'resume');
 assert.equal(logins.pendingOwnerGifts[0].id,'new','unseen gift survives reopening at the same revision');
 console.log('PASS mixed gifts, legacy receipts, singleton/quantity handling, same-revision login, dirty-save replay, interrupted writes and protected crates');
})().catch(error=>{console.error(error);process.exitCode=1;});
