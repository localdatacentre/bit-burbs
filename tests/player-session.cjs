const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+1));
const store=()=>{const values=new Map();return {
  getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)
};};
const key='a'.repeat(32),now=Date.now(),name='localplayer';
const guest={v:2,tiles:[{id:'hall'},null,{id:'house'}],cash:827,avatar:['#aabbcc']};
const existing={v:2,tiles:[{id:'town'}],cash:1101,avatar:['#556677']};
async function setup(profile={emailAccounts:true,signIn:true}){
 const local=store(),session=store(),choices=[];
 let cloud={};
 const ctx=vm.createContext({localStorage:local,sessionStorage:session,Date,Promise,
  validName:n=>/^[a-z0-9_-]{1,24}$/.test(n),localSlot:n=>'city:'+n,guestSlot:'guest',
  namedPlay:true,navigator:{onLine:true},rosterReady:'ready',lastUser:'last',
  window:{BBPlayerAccount:{request:async()=>profile,dialog:async options=>{choices.push(options);return {guest:true};}}},
  cityApi:async request=>({...cloud,name:request.name,code:request.code}),chooseCity:async()=>({legacy:true}),
  acceptCity:(slot,reply)=>local.setItem(slot,JSON.stringify(reply.city))});
 vm.runInContext(section("const localGuestFlag=", "async function chooseCity(){"),ctx);
 await vm.runInContext('emailAvailability',ctx);
 return {local,session,ctx,choices,setCloud:c=>cloud=c};
}
(async()=>{
 const {local,session,ctx,setCloud}=await setup();
 local.setItem('guest',JSON.stringify(guest));session.setItem('bit-burbs:link-guest','1');
 ctx.name=name;ctx.credentials={name,code:key,expires:now+60000};
 vm.runInContext('guestSignupIntent()(name)',ctx);
 await vm.runInContext("openPlayerCity(credentials,true,'verify')",ctx);
 assert.deepEqual(JSON.parse(local.getItem('city:'+name)),guest,'explicit transfer keeps both avatar and balance');
 assert.equal(local.getItem('city:'+name+':import-guest-until'),null);
 assert.equal(local.getItem('city:'+name+':cloud-key'),key);
 assert.equal(local.getItem('bit-burbs:local-play'),null);
 assert.deepEqual(JSON.parse(local.getItem('guest')),guest,'local city remains available');
 for(const mode of ['login','verify']){
  const {local,session,ctx,setCloud}=await setup();
  local.setItem('guest',JSON.stringify(guest));session.setItem('bit-burbs:link-guest','1');
  ctx.name=name;ctx.credentials={name,code:key,expires:now+60000};
  vm.runInContext('guestSignupIntent()(name)',ctx);setCloud({city:existing,emailLinked:true});
  await vm.runInContext(`openPlayerCity(credentials,true,'${mode}')`,ctx);
  assert.deepEqual(JSON.parse(local.getItem('city:'+name)),existing,'existing online city has precedence');
 }
 const other=await setup();
 other.ctx.credentials={name,code:key,expires:now+60000};
 await vm.runInContext("openPlayerCity(credentials,true,'verify')",other.ctx);
 assert.equal(other.local.getItem('city:'+name),null,'a different device cannot transfer missing local data');
 other.local.setItem('guest',JSON.stringify(guest));other.session.setItem('bit-burbs:link-guest','1');
 other.ctx.name=name;vm.runInContext('guestSignupIntent()(name)',other.ctx);
 await vm.runInContext("openPlayerCity(credentials,true,'login')",other.ctx);
 assert.equal(other.local.getItem('city:'+name),null,'ordinary sign-in never imports a guest city');
 other.setCloud({emailLinked:true});
 await vm.runInContext("openPlayerCity(credentials,false,'legacy')",other.ctx);
 assert(other.local.getItem('city:'+name+':email-session'),'linked identity follows server authorization');
 const legacy=await setup();
 legacy.ctx.legacyKey=key;
 await vm.runInContext("offerLegacyLink('city:tester','tester',legacyKey)",legacy.ctx);
 assert.equal(legacy.choices[0].mode,'link');assert.equal(legacy.choices[0].cityKey,key);
 await vm.runInContext("offerLegacyLink('city:tester','tester',legacyKey)",legacy.ctx);
 assert.equal(legacy.choices.length,1,'dismissal snoozes the prompt');
 legacy.local.setItem('city:linked:email-session','0');
 await vm.runInContext("offerLegacyLink('city:linked','linked',legacyKey)",legacy.ctx);assert.equal(legacy.choices.length,1);
 const outage=await setup({signIn:true,emailAccounts:false});
 await vm.runInContext('choosePlayerCity(null)',outage.ctx);
 assert.equal(outage.choices.length,1);
 assert.equal(outage.choices[0].mailAvailable,false);
 assert.equal(outage.choices[0].allowGuest,true);
 const unconfigured=await setup({signIn:false,emailAccounts:false});
 assert((await vm.runInContext('choosePlayerCity(null)',unconfigured.ctx)).legacy);
 // Check the same signed-out, guest and expired-session recovery branches used after a PWA reload.
 const bootstrap=await fs.promises.readFile(path.join(root,'service-worker.js'),'utf8');
 const accountScript=html.match(/<script src="(\.\/player-account\.js\?v=[^"]+)"/);
 assert(accountScript && bootstrap.includes("'"+accountScript[1]+"'"),'installed app precaches the active account dialog');
 const legacyEntry=section('async function chooseCity(){','if(namedPlay){');
 assert(!legacyEntry.includes('value="create"')&&!legacyEntry.includes('create:true'),'fallback accepts existing keys and device-only play without creating an unverified cloud city');
 assert(legacyEntry.includes('All beta progress resets')&&section('function settingsHTML()', "sheetEl.addEventListener").includes('All beta progress resets'),'legacy entry and returning players can see the launch reset');
 assert(html.includes("sessionEnd<=Date.now()"));assert(html.includes("expired.status=401"));
 assert(html.includes("localStorage.removeItem(localGuestFlag);localStorage.removeItem(lastUser);location.reload()"));
 console.log('PASS guest transfer, cloud priority, legacy avatar, multiple devices, signed-in identity, email outage, guest entry and installed app assets');
})().catch(e=>{console.error(e);process.exitCode=1;});
