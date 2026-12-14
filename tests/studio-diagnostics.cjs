'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const source = read('studio-diagnostics.js');
const html = read('index.html');
const sw = read('service-worker.js');
const page = 'https://localdatacentre.github.io/bit-burbs/';
const preference = 'bit-burbs:diagnostics';

function open(options={}) {
  const input = {parentElement:{hidden:true}};
  const window = new EventTarget();
  window.top = options.iframe ? {} : window;
  const document = {hidden:false,getElementById:id=>id==='menuDiagnostics'?input:null};
  let time = 0;
  const posts = [], store = new Map();
  if (options.off) store.set(preference,'off');
  const navigator = {userAgent:'iPhone X',standalone:true,...options.navigator};
  const context = vm.createContext({
    window,document,navigator,URL,location:new URL(options.page || page),
    Date:{now:()=>time},performance:{now:()=>time,getEntriesByType:()=>[{loadEventEnd:921.2}]},
    localStorage:{
      getItem(key) { if(options.blocked)throw Error('blocked'); return store.get(key); },
      setItem(key,value) { store.set(key,value); }
    },
    fetch(url,init) {
      posts.push({url,init,data:JSON.parse(init.body)});
      // Failed requests must not recurse via unhandled rejection reporting.
      return Promise.reject(Error('offline'));
    }
  });
  vm.runInContext(source,context);
  const emit = (type,values)=>window.dispatchEvent(Object.assign(new Event(type),values));
  return {posts,store,input,document,window,context,api:window.BBDiagnostics,emit,advance:ms=>{time+=ms;}};
}

for (const opts of [{navigator:{doNotTrack:'1'}},{navigator:{globalPrivacyControl:true}},
  {blocked:true},{iframe:true},{page:'http://localhost:8080/'},{page:page+'demo.html'}]) {
  const x=open(opts);
  x.emit('error',{error:new Error('ignored')});
  assert.equal(x.api,undefined);
  assert.equal(x.posts.length,0);
}

{
  const x = open({off:true});
  assert.equal(x.input.checked,false);
  x.emit('error',{error:new TypeError('ignored')});
  for(let i=0;i<10;i++)x.api.sample(31,30);
  assert.equal(x.posts.length,0);
  x.input.checked=true;
  x.input.onchange();
  assert.equal(x.store.get(preference),'on');
  const message='PRIVATE: email, account, credentials';
  for(let n=0;n<20;n++)x.emit('error',{error:new TypeError(message),message,
    filename:page+'?secret=abc',lineno:140,colno:91});
  assert.equal(x.posts.length,1);
  const {url,init,data}=x.posts[0];
  assert.equal(url,'https://bb-backend.jaredcraig-collins.workers.dev/api/studio-telemetry');
  assert.equal(init.credentials,'omit');
  assert.equal(init.referrerPolicy,'no-referrer');
  assert.equal(init.redirect,'error');
  assert.equal(init.method,'POST');
  assert.match(init.headers['Content-Type'],/^text\/plain/);
  const common = {v:1,device:'iphone',display:'standalone',build:'20261215-11'};
  assert.deepEqual(data,{...common,type:'error',kind:'error',name:'TypeError',
    file:'index.html',line:140,column:91});
  x.emit('unhandledrejection',{reason:{name:'RangeError',message,
    stack:'foo@'+page+'economy-core.js?v=secret:35:7\nbar@'+page+'index.html:53:1'}});
  assert.deepEqual(x.posts.at(-1).data,{...common,type:'error',kind:'rejection',name:'RangeError',
    file:'economy-core.js',line:35,column:7});
  x.api.report({name:'ReferenceError',stack:'ReferenceError: '+message+'\n    at frame ('+page+':263:18)'});
  assert.equal(x.posts.at(-1).data.line,263);
  x.emit('error',{filename:'https://foreign.example/bit-burbs/player-account.js',lineno:33});
  assert.equal(x.posts.length,3);
  x.emit('error',{error:{name:message},filename:page+'secret.js',lineno:-3,colno:2e8});
  assert.deepEqual(x.posts.at(-1).data,{...common,type:'error',kind:'error',name:'Other',
    file:'unknown',line:0,column:0});
  for(let n=0;n<20;n++)x.emit('error',{filename:page,lineno:n});
  assert.equal(x.posts.length,5);
  x.advance(86400001);
  x.api.report(new SyntaxError(message));
  assert.equal(x.posts.length,6);
  x.api.setEnabled(false);
  assert.equal(x.store.get(preference),'off');
  assert.equal(x.input.checked,false);
  x.api.report(new DOMException(message));
  assert.equal(x.posts.length,6);
  x.emit('storage',{key:preference,newValue:'on'});
  assert.equal(x.api.enabled,true);
  x.emit('storage',{key:preference,newValue:'off'});
  assert.equal(x.api.enabled,false);
}
{
  const x=open({navigator:{userAgent:'Macintosh',maxTouchPoints:5,standalone:false}});
  const {api,posts,context}=x;
  x.document.hidden=true;
  for(let i=0;i<30;i++)api.sample(16,30);
  x.document.hidden=false;
  for(let i=0;i<9;i++)api.sample(15,15);
  for(let i=0;i<9;i++)api.sample(30,30);
  assert.equal(posts.length,0);
  api.sample(20,30);
  assert.deepEqual(posts[0].data,{v:1,type:'perf',device:'ipad',display:'browser',build:'20261215-11',
    fps:29,cap:30,loadMs:921});
  for(let i=0;i<500;i++)api.sample(20,30);
  assert.equal(posts.length,1);
  x.advance(300000);
  // Reuse the existing counter even when the visible FPS label is switched off.
  Object.assign(context,{showFPS:false,cityMenu:{hidden:false},mg:null,PERFORMANCE_FPS:{ultra:60},performanceMode:'ultra'});
  vm.runInContext(html.slice(html.indexOf('const fpsCounter='),html.indexOf('let cityFrameRequest=')),context);
  for(let t=0;t<=20000;t+=20)context.sampleFPS(t);
  assert.equal(posts.length,1,'ignore menu');
  context.cityMenu.hidden=true;
  for(let t=20020;t<=30000;t+=20)context.sampleFPS(t);
  assert.equal(posts.length,2);
  assert.equal(posts[1].data.fps,50);
  assert.equal(posts[1].data.loadMs,0);
}
const script = './studio-diagnostics.js?v=20261215-11';
assert.ok(html.includes('async src="'+script+'"')&&sw.includes("'"+script+"'"));
assert.ok(sw.includes('index.html?v=20261215-11'));
assert.ok(html.includes("toggle('diagnostics'")&&html.includes("a === 'diagnostics'"));
console.log('PASS: Studio diagnostics privacy, controls, bounded errors, FPS sampling and precache');
