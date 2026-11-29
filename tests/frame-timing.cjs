const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const timing=require('../frame-timing.js');
const media=(coarse,fine)=>query=>({matches:query==='(pointer: coarse)'?coarse:fine});
for(const nav of [
  {userAgent:'iPhone',maxTouchPoints:5},
  {userAgent:'Android',maxTouchPoints:5},
  {userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5},
  {userAgent:'desktop mode',userAgentData:{mobile:true}}
])assert.equal(timing.isMobileDevice(nav,media(false,true)),true);
assert.equal(timing.isMobileDevice({userAgent:'Windows',maxTouchPoints:10},media(false,true)),false);
assert.equal(timing.isMobileDevice({userAgent:'Linux'},media(true,false)),true);
assert.equal(timing.isMobileDevice({userAgent:'Macintosh',platform:'MacIntel'},media(false,true)),false);
for(const value of [0,15,60,240,'360','garbage',Infinity])assert.equal(timing.effectiveLimit(true,value),0);
for(const invalid of [null,undefined,'',-1,15,90,NaN,Infinity])assert.equal(timing.normaliseLimit(invalid),0);

// Verify average pacing on both divisible and non-divisible screen rates.
for(const hz of [60,90,120,144,165,240,360,480]){
  for(const limit of [...timing.LIMITS,0]){
    const clock=timing.create();
    let frames=0,simulation=0,previous=0;
    for(let i=0;i<=hz*6;i++){
      const t=i*1000/hz;
      clock.observe(t);
      const render=clock.shouldRender(t,limit);
      if(render){frames++;simulation+=(t-previous)/1000;previous=t;}
      clock.record(t,render);
    }
    const target=Math.min(hz,limit||hz);
    assert.ok(Math.abs(frames-1-target*6)<=1,`${hz} Hz / ${limit}: ${frames}`);
    assert.ok(Math.abs(clock.fps-target)<=1,`${hz} Hz / ${limit}: measured ${clock.fps}`);
    assert.equal(clock.hz,hz,`${limit} FPS cap must not change detected ${hz} Hz`);
    assert.ok(Math.abs(simulation-6)<.04,'Capping frames must preserve elapsed simulation time');
  }
}
const clock=timing.create();
for(let n=0;n<720;n++){
  // Occasional missed callbacks do not halve the refresh estimate.
  const t=n*1000/120+(n%20===0?1000/120:0);
  clock.observe(t);clock.record(t,clock.shouldRender(t,30));
}
assert.equal(clock.hz,120);
assert.equal(clock.shouldRender(100000,30),true);
assert.equal(clock.shouldRender(100000,30),false,'No catch-up burst after a long gap');
assert.equal(clock.shouldRender(100001,0),true,'Unlimited takes effect immediately');
clock.reset();assert.equal(clock.hz,null);assert.equal(clock.fps,null);
for(let n=0;n<241;n++){clock.observe(n*1000/60);clock.record(n*1000/60,false);}
assert.equal(clock.hz,60,'Relearn refresh after switching screens or returning from background');
assert.equal(clock.fps,0,'Covered city frames must not count as city renders');

// Device settings are local, mobile has no selectable limits, and an old PC
// limit must not take effect when this storage is opened on a phone.
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf('const FPS_DISPLAY_SETTING='),html.indexOf('let showFPS=',html.indexOf('const FPS_DISPLAY_SETTING=')));
function settings(mobile){
  const values=new Map([['bit-burbs:desktop-fps-limit','30']]);
  const context=vm.createContext({BBFrameTiming:timing,navigator:{userAgent:mobile?'iPhone':'Windows'},
    matchMedia:media(false,true),localStorage:{getItem:key=>values.get(key),setItem:(k,v)=>values.set(k,v)}});
  vm.runInContext(source,context);
  return {context,values,markup:()=>context.frameRateSettingsHTML()};
}
const pc=settings(false);assert.equal((pc.markup().match(/<option /g)||[]).length,6);
pc.context.setFPSLimit('240');assert.equal(pc.values.get('bit-burbs:desktop-fps-limit'),'240');
assert.match(pc.markup(),/value="240" selected/);
const phone=settings(true);assert.match(phone.markup(),/Native phone refresh rate/);
assert.doesNotMatch(phone.markup(),/<select|<option/);
phone.context.setFPSLimit('360');assert.equal(phone.values.get('bit-burbs:desktop-fps-limit'),'30');
const frame=html.slice(html.indexOf('function frame(t) {'),html.indexOf('/* ================= boot'));
assert.equal((frame.match(/requestAnimationFrame\(frame\)/g)||[]).length,1);
assert.ok(frame.indexOf('frameTiming.observe(t)')<frame.indexOf('frameTiming.shouldRender('));
assert.ok(frame.indexOf('frameTiming.shouldRender(')<frame.indexOf('last = t'));
console.log('PASS: PC caps, native-only phones/tablets, independent FPS/Hz, elapsed timing and pause recovery');
