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
