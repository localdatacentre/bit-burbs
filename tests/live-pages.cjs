const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
require('./menu-notifications.cjs');
require('./studio-diagnostics.cjs');

require('./camera.cjs');
const root = path.join(__dirname, '..');
require('node:child_process').execFileSync(process.execPath, [path.join(root,'tools/bundle-exchange.cjs'),'--check']);
const base = new URL('https://localdatacentre.github.io/bit-burbs/');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
function checkAsset(reference) {
  const asset = new URL(reference, base);
  if (asset.origin !== base.origin) return;
  assert.ok(asset.pathname.startsWith(base.pathname), reference);
  assert.ok(fs.existsSync(path.join(root, asset.pathname.slice(base.pathname.length))), reference);
}

for (const page of ['index.html', 'banksia-exchange.html']) {
  const html = read(page);
  for (const [,script] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)) new vm.Script(script);
  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, tag => tag.split('>')[0] + '>');
  for (const [,ref] of markup.matchAll(/(?:src|href)="([^"]+)"/g)) checkAsset(ref);
}
for (const tier of ['silver','gold','emerald','ruby','diamond']) checkAsset('exchange-art/'+tier+'.png');

async function checkAccount() {
  const local = new Map();
  const slot = 'bit-burbs:roster2:';
  const calls = [];
  let serverStatus=200, stopped=0, reloads=0;
  const started=[];
  const context = {window:{addEventListener(){}}, localStorage:{getItem:key=>local.get(key)}, location:{search:'?city=fixture',reload:()=>reloads++},
    URLSearchParams, AbortSignal, fetch:(url,init)=>{
      assert.equal(init.cache,'no-store');
      calls.push(JSON.parse(init.body));
      return {status:serverStatus,ok:serverStatus===200,json:async()=>({watching:true})};
    }};
  context.window.top=context.window;
  context.window.BBStudioPresence={start:options=>{started.push(options);return {stop:()=>stopped++};}};
  vm.runInNewContext(read('release-account.js'),context);
  const request = context.window.liveCityRelease;
  await assert.rejects(request('releaseExchange'), {status:401});
  local.set(slot+'last-username','other');
  local.set(slot+'other:cloud-key','fixture-code');
  await assert.rejects(request('releaseShop',{offer:'example'}), {status:403});
  assert.equal(calls.length,0);
  local.set(slot+'last-username','fixture');
  local.set(slot+'fixture:cloud-key','fixture-code');
  local.set(slot+'fixture:email-session',String(Date.now()-1000));
  await assert.rejects(request('releaseExchange'), {status:401});
  assert.equal(calls.length,0);
  local.delete(slot+'fixture:email-session');
  serverStatus=426;
  assert.equal((await request('releaseExchange')).status,426,'server decides access for old credentials');
  local.set(slot+'fixture:email-session',String(Date.now()+60000));
  serverStatus=401;
  assert.equal((await request('releaseShop',{offer:'fixture'})).status,401,'revoked session is denied even with a future expiry on device');
  serverStatus=200;
  assert.equal(started.length,0,'unverified room never starts presence');
  assert.equal((await request('releaseExchange')).status,200);
  assert.equal(calls.length,3);
  assert.equal(calls[0].name,'fixture');
  const [room]=started;
  assert.equal(room.scene(),'room');
  assert.equal(room.capture,undefined,'standalone room has no city or other display capture');
  assert.equal(room.active(),true);
  const pulse={action:'presence',visible:true,scene:'room',tab:'b'.repeat(32),seq:1};
  assert.deepEqual(await room.send(pulse,new AbortController().signal),{watching:true});
  assert.deepEqual(calls.at(-1),{roster:'beta-roster-2',...pulse,name:'fixture',code:'fixture-code'});
  await request('releaseShop');
  assert.equal(started.length,1,'repeat authenticated reads reuse presence');
  serverStatus=403;
  await assert.rejects(room.send(pulse,new AbortController().signal),{status:403});
  assert.equal(stopped,1);
  assert.equal(reloads,1,'denial closes stale room access');
  serverStatus=200;
  context.window.top={};
  await request('releaseShop');
  assert.equal(started.length,1,'an iframe relies on main game presence');
}
async function checkCache() {
  const events = {};
  const worker = {location:new URL('service-worker.js',base), addEventListener:(name,fn)=>events[name]=fn, skipWaiting(){}};
  let precached, finishWrite, writeStarted, pageKey;
  let offline = false;
  const writing = new Promise(resolve=>{writeStarted=resolve;});
  const cache = {
    addAll:files=>{precached=files;},
    put:key=>new Promise(resolve=>{pageKey=key;finishWrite=resolve;writeStarted();})
  };
  const fresh = {ok:true,clone(){return {...this};}};
  vm.runInNewContext(read('service-worker.js'), {self:worker, URL, fetch:async()=>{if(offline)throw Error('offline');return fresh;},
    Request:class {constructor(url){this.url=url;}}, caches:{open:async()=>cache,
      match:async key=>key===pageKey?fresh:undefined}});
  let install;
  events.install({waitUntil:promise=>install=promise});
  await install;
  for(const file of precached)checkAsset(file.url);
  let navigation, backgroundWrite;
  events.fetch({request:{method:'GET',url:base.href,mode:'navigate'},
    respondWith:promise=>{navigation=promise;}, waitUntil:promise=>{backgroundWrite=promise;}});
  await writing;
  assert.equal(await Promise.race([navigation, new Promise(resolve=>setImmediate(()=>resolve('blocked')))]),fresh);
  assert.ok(backgroundWrite);
  finishWrite();await backgroundWrite;
  const gamePage=precached.find(file=>file.url.startsWith('./index.html?v='));
  assert.equal(pageKey,gamePage.url,'online navigations update the versioned, precached page');
  offline=true;
  events.fetch({request:{method:'GET',url:new URL('index.html',base).href,mode:'navigate'},
    respondWith:promise=>{navigation=promise;}});
  assert.equal(await navigation,fresh,'offline navigations return the same versioned page');
  for(const name of ['economy-core.js','city-reward-core.js','exchange-room.js']){
    const cached=precached.find(file=>file.url.startsWith('./'+name+'?v='));
    assert(cached&&read('index.html').includes('src="'+cached.url+'"'),name+' HTML/service worker asset versions match');
  }
  for(const file of ['banksia-exchange.html?page=shop','missing-page.html']){
    events.fetch({request:{method:'GET',url:new URL(file,base).href,mode:'navigate'},
      respondWith:()=>assert.fail('City cache intercepted '+file)});
  }
}
Promise.all([checkAccount(),checkCache()]).then(()=>console.log('PASS: live page assets, city selection and PWA navigation'));

async function checkRoomClaimDeadline() {
  const source = read('index.html');
  const start = source.indexOf('async function requestRoom(');
  const end = source.indexOf('function closeCityRoom(',start);
  const session = {room:'shop',visit:1,writing:false};
  let deadline, recovered = 0, submissions = 0;
  const context = vm.createContext({
    cityRoom:session, username:'fixture', lastUser:'active', SAVE_KEY:'save',
    cityRevision:'first', cityCode:'fixture', cityConflict:false, cityHandedToExchange:false,
    localStorage:{getItem:key=>key==='active'?'fixture':null,setItem(){}},
    saveJSON:()=> '{}', pushCity:async()=>true, AbortController,
    setTimeout:callback=>{deadline=callback;return 1;},clearTimeout(){},
    roomReply:(data,status=200)=>({data,status}),recordRoomReply(){},
    cityApi:(_body,signal)=>{
      submissions++;
      if(submissions===2)return Promise.resolve({claims:['free'],citySettlement:{
        baseRevision:'first',revision:'next',fields:{}
      }});
      return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Aborted')),{once:true}));
    },
    reconcileRoomCity:async()=>{recovered++;},
    roomCityFields:[],applyRoomSettlement(){}
  });
  vm.runInContext(source.slice(start,end),context);
  const request=()=>context.requestRoom(session,'releaseShop',{offer:'free',day:1});
  const first=request();
  await Promise.resolve();
  assert.equal(session.writing,true);
  assert.equal((await request()).status,409);
  deadline();
  assert.equal((await first).status,503);
  assert.equal(session.writing,false);
  assert.equal(session.needsRecovery,true);
  assert.equal((await request()).status,200);
  assert.equal(recovered,1);
  assert.equal(context.cityHandedToExchange,false);
}
checkRoomClaimDeadline().then(()=>console.log('PASS: stuck shop claim unlocks and reconciles before retry'));
