const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+1));
const store=()=>{const values=new Map();return {
 getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)
};};
const key='a'.repeat(32),name='localplayer',slot='city:'+name,expires=Date.now()+60000;
const credentials={name,code:key,expires};
const guest={v:2,tiles:[{id:'hall'},null,{id:'house'}],cash:827,avatar:['#aabbcc']};
const existing={v:2,tiles:[{id:'town'}],cash:1101,avatar:['#556677']};
async function setup(profile={emailAccounts:true,signIn:true}){
 const local=store(),session=store(),choices=[],calls=[];let cloud={emailLinked:true,verified:true};
 const ctx=vm.createContext({localStorage:local,sessionStorage:session,Date,Promise,
  validName:n=>typeof n==='string'&&/^[a-z0-9_-]{1,24}$/.test(n),localSlot:n=>'city:'+n,guestSlot:'guest',namedPlay:true,lastUser:'last',
  window:{BBPlayerAccount:{request:async()=>{if(profile instanceof Error)throw profile;return profile;},dialog:async options=>{choices.push(options);return 'locked';}}},
  cityApi:async request=>{calls.push(request);if(cloud instanceof Error)throw cloud;return {...cloud,name:request.name,code:request.code};},
  acceptCity:(slot,reply)=>{local.setItem(slot,JSON.stringify(reply.city));local.setItem(slot+':cloud-revision',reply.revision);}});
 ctx.BBOwnerGifts=require('../owner-gift.js');
 vm.runInContext(section('let pendingOwnerGifts=', 'let roomRecord='),ctx);
 vm.runInContext(section("const localGuestFlag=", "\nif(namedPlay){"),ctx);
 await vm.runInContext('emailAvailability',ctx);
 return {local,session,ctx,choices,calls,setCloud:c=>cloud=c};
}
(async()=>{
 for(const mode of ['verify','login']){
  const {local,ctx}=await setup();
  local.setItem('guest',JSON.stringify(guest));local.setItem('bit-burbs:local-play','1');
  ctx.guestSignupIntent()(name);
  await ctx.openPlayerCity(credentials,mode);
  assert.deepEqual(JSON.parse(local.getItem(slot)),guest,'an intended transfer keeps the guest city and avatar');
  assert.equal(local.getItem('guest:migrated-to'),slot);assert.equal(ctx.guestSignupIntent(),undefined);
  assert.equal(local.getItem(slot+':import-guest-until'),null);assert.equal(local.getItem(slot+':cloud-key'),key);
  assert.equal(local.getItem('bit-burbs:local-play'),null);assert.equal(local.getItem('guest'),JSON.stringify(guest));
 }
 const already=await setup();
 already.local.setItem('guest',JSON.stringify(guest));
 already.ctx.guestSignupIntent()(name);
 already.setCloud({city:existing,emailLinked:true,verified:true,revision:'r1'});
 await already.ctx.openPlayerCity(credentials,'verify');
 assert.equal(already.local.getItem(slot),JSON.stringify(existing),'existing cloud save wins');
 already.local.setItem(slot,JSON.stringify({...existing,cash:77}));
 const resumed=await already.ctx.requirePlayerCity(null);
 assert.equal(resumed.name,name);assert.equal(already.choices.length,0);
 assert.equal(JSON.parse(already.local.getItem(slot)).cash,77,'the same confirmed revision preserves unsynced local progress');
 const other=await setup();
 other.local.setItem('guest',JSON.stringify(guest));
 await other.ctx.openPlayerCity(credentials,'login');
 assert.equal(other.local.getItem(slot),null,'generic login cannot import an unrelated guest city');
 for(const reply of [{},{emailLinked:false},{emailLinked:true},{emailLinked:true,verified:false}]){
  const denied=await setup();denied.setCloud({...reply,city:existing});
  await assert.rejects(denied.ctx.openPlayerCity(credentials,'verify'),{status:426});
  assert.equal(denied.local.getItem(slot),null);
  assert.equal(denied.local.getItem(slot+':cloud-key'),null);
 }
 const expired=await setup();await assert.rejects(expired.ctx.openPlayerCity({...credentials,expires:Date.now()-1},'resume'),{status:401});
 assert.equal(expired.calls.length,1);
 for(const [marker,legacy] of [[null,true],[String(Date.now()-1),false],['0',true]]){
  const prior=await setup();
  prior.local.setItem('last',name);prior.local.setItem(slot,JSON.stringify(existing));prior.local.setItem(slot+':cloud-key',key);
  if(marker)prior.local.setItem(slot+':email-session',marker);
  prior.local.setItem(slot+':next-link-reminder',Date.now()+1e10);
  prior.setCloud(Object.assign(Error('Account required'),legacy?{status:426,responseData:{canLink:true,name:'newname'}}:{status:401}));
  assert.equal(await prior.ctx.requirePlayerCity(null),'locked');
  const [choice]=prior.choices;
  assert.equal(choice.mode,legacy?'link':'login');assert.equal(choice.cityKey,legacy?key:'');assert.equal(choice.settings,undefined);
  assert.equal(prior.calls.length,1);if(legacy){assert.equal(choice.cityName,'newname');assert.equal(prior.local.getItem('city:newname:legacy-link-source'),name);}assert.equal(prior.local.getItem(slot+':cloud-key'),key);
  assert.equal(prior.local.getItem(slot),JSON.stringify(existing));
 }
 for(const profile of [{signIn:true,emailAccounts:false},new Error('offline')]){
  const outage=await setup(profile);outage.local.setItem('guest',JSON.stringify(guest));outage.local.setItem('bit-burbs:local-play','1');
  assert.equal(await outage.ctx.requirePlayerCity(null),'locked');assert.equal(outage.choices[0].mode,'login');
  assert.equal(outage.choices[0].mailAvailable,false);assert.equal(typeof outage.choices[0].retry,'function');
  assert.equal(outage.local.getItem('guest'),JSON.stringify(guest));
 }
 for(const oldMarker of [null,'0',String(Date.now()-1)]){
  const restored=await setup();
  restored.local.setItem('last',name);restored.local.setItem(slot+':cloud-key',key);
  if(oldMarker)restored.local.setItem(slot+':email-session',oldMarker);
  restored.setCloud({emailLinked:true,verified:true,expires});
  assert.equal((await restored.ctx.requirePlayerCity(null)).expires,expires);assert.equal(restored.choices.length,0);
  assert.equal(restored.local.getItem(slot+':email-session'),String(expires));
 }
 const revoked=await setup();
 revoked.local.setItem('last',name);revoked.local.setItem(slot+':cloud-key',key);
 revoked.local.setItem(slot+':email-session',expires);revoked.local.setItem(slot,JSON.stringify(existing));
 revoked.setCloud(Object.assign(Error('expired'),{status:401}));
 assert.equal(await revoked.ctx.requirePlayerCity(null),'locked');assert.equal(revoked.choices[0].mode,'login');
 assert.equal(revoked.local.getItem(slot),JSON.stringify(existing));
 const link={action:'reset',token:'a'.repeat(64)};
 assert.equal(await already.ctx.requirePlayerCity(link),'locked');assert.equal(already.choices[0].token,link.token);
 for(const hostname of ['localdatacentre.github.io','example.test']){
  const input={location:{hostname,search:'?demo=full-city'},URLSearchParams,isDriveShop:()=>false};
  assert.equal(vm.runInNewContext(section('const demo=','const profilePrefix=')+'namedPlay',input),true);
 }
 const worker=fs.readFileSync(path.join(root,'service-worker.js'),'utf8');
 const script=html.match(/<script src="(\.\/player-account\.js\?v=[^"]+)"/);
 assert(script&&worker.includes("'"+script[1]+"'"),'the installed app precaches the mandatory gate');
 console.log('PASS required verified sessions, legacy gate, guest preservation, cloud priority, outages, revocation and public demo routes');
})().catch(error=>{console.error(error);process.exitCode=1;});
