'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const flush = () => new Promise(resolve => setImmediate(resolve));
const source = fs.readFileSync('studio-presence.js','utf8');
const html = fs.readFileSync('index.html','utf8');

(async () => {
  const document = new EventTarget(), window = new EventTarget();
  document.hidden = false;
  const timers = new Map();
  let nextTimer = 0;
  vm.runInNewContext(source, {window,document,crypto:webcrypto,AbortController,
    setTimeout(fn,ms){ const id=++nextTimer;timers.set(id,{fn,ms});return id; },
    clearTimeout(id){timers.delete(id);}
  });
  const events = [];
  let mode='room', active=true, watching=false, captures=0;
  const agent=window.BBStudioPresence.start({
    active:()=>active, scene:()=>mode,
    capture:async()=>({actors:[],image:'fake-'+(++captures)}),
    send:async payload=>{events.push(payload);return {ok:true,watching};}
  });
  await flush();
  const tick=async ms=>{
    const timersAt=[...timers].filter(([,t])=>t.ms===ms);
    assert.equal(timersAt.length,1,'expected one scheduled tick at '+ms);
    const [key,timer]=timersAt[0];timers.delete(key);timer.fn();await flush();
  };
  assert.equal(events.length,1);assert.match(events[0].tab,/^[0-9a-f]{32}$/);
  assert.equal(events[0].visible,true);assert.equal(events[0].scene,'room');assert.equal(captures,0);
  mode='city';agent.refresh();await flush();
  assert.equal(events.at(-1).scene,'city');assert.equal(events.at(-1).tab,events[0].tab);
  watching=true;await tick(5000);await tick(0);
  assert.equal(events.at(-1).frame.image,'fake-1');await tick(2000);
  assert.equal(captures,2);
  mode='room';agent.refresh();await flush();
  assert.equal(events.at(-1).scene,'room');assert(!('frame' in events.at(-1)));
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));await flush();
  assert.equal(events.at(-1).visible,false);assert.equal(timers.size,0);
  window.dispatchEvent(new Event('pagehide'));assert.equal(events.filter(e=>!e.visible).length,1);
  document.hidden=false;mode='city';window.dispatchEvent(new Event('pageshow'));await flush();
  assert.equal(events.at(-1).visible,true);assert(!events.at(-1).frame);
  await tick(0);assert.equal(captures,3);
  assert.deepEqual(events.map(e=>e.seq),events.map((e,i)=>i+1));
  const beforeStop=events.length;
  agent.stop();await flush();
  assert.equal(events.length,beforeStop+1);assert.equal(events.at(-1).visible,false);
  window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('online'));
  assert.equal(events.length,beforeStop+1);assert.equal(timers.size,0);
  // A pending frame cannot be posted after the player hides the tab.
  let finishCapture;
  const pending=window.BBStudioPresence.start({active:()=>active,scene:()=>mode,
    capture:()=>new Promise(resolve=>{finishCapture=resolve;}),
    send:async payload=>{events.push(payload);return {watching:true};}
  });
  await flush();await tick(0);assert(finishCapture);
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  const total=events.length;finishCapture({actors:[]});await flush();
  assert.equal(events.length,total);assert.equal(timers.size,0);pending.stop();
  // A transient request failure recovers at the normal heartbeat, without interaction.
  document.hidden=false;
  let attempts=0;
  const retry=window.BBStudioPresence.start({active:()=>true,scene:()=>'room',
    send:async payload=>{
      if(payload.visible&&++attempts===1)throw Error('Connection interrupted');
      return {watching:false};
    }
  });
  await flush();assert.equal(attempts,1);
  await tick(5000);assert.equal(attempts,2);
  await tick(5000);assert.equal(attempts,3);
  retry.stop();

  const login=html.indexOf('await requirePlayerCity(');
  const expires=html.indexOf('playerSessionExpires=data.expires',login);
  const ready=html.indexOf("document.body.classList.add('city-ready')");
  const start=html.indexOf('startCityPresence();',expires);
  assert(login>=0&&expires>login&&start>expires&&start<ready,'signed-in players report presence before the renderer is ready');
  const capture=html.slice(ready,html.indexOf("document.addEventListener('click'",ready));
  for(const token of ["sample(traffic,'car')","sample(buses,'bus')","sample(walkers,'walker')","sample(wildlife,'wildlife')","worldImage(presenceWorld())"])assert(capture.includes(token),token);
  assert(capture.indexOf('cityPresence.refresh()')>capture.indexOf('presenceScene='),'city-ready immediately publishes the new scene');
  console.log('PASS: verified presence, watch-only frames, bounded cadence, room privacy, visibility, sequencing, cancellation and reconnect.');
})().catch(error=>{console.error(error);process.exitCode=1;});
