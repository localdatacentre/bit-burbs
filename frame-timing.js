(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.BBFrameTiming=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const LIMITS=[30,60,120,240,360];
  function isMobileDevice(nav,media){
    return nav.userAgentData?.mobile===true ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent||'') ||
      (/Mac/i.test(nav.platform||'')&&(nav.maxTouchPoints||0)>1) ||
      (media('(pointer: coarse)').matches&&!media('(any-pointer: fine)').matches);
  }
  function normaliseLimit(value){return LIMITS.includes(Number(value))?Number(value):0;}
  function effectiveLimit(mobile,value){return mobile?0:normaliseLimit(value);}
  function create(){
    let previous=null,intervals=[],refresh=null,nextFrame=null,cap=null;
    let fpsStart=null,rendered=0,fps=null,lastEstimate=0;
    const common=[24,30,48,50,60,72,75,80,90,96,100,120,144,165,180,200,240,280,300,360,480,500,540];
    return {
      observe(t){
        const delta=previous===null?0:t-previous;
        previous=t;
        if(delta>=1&&delta<=100){
          intervals.push(delta);
          if(intervals.length>180)intervals.shift();
        }
        // Measure browser callbacks before applying the game's render limit.
        // Lower-percentile timing tolerates missed frames without claiming an
        // exact hardware refresh rate the browser cannot expose reliably.
        if(intervals.length>=30&&t-lastEstimate>=500){
          const ordered=intervals.slice().sort((a,b)=>a-b);
          const measured=1000/ordered[Math.floor(ordered.length*.2)];
          const closest=common.reduce((a,b)=>Math.abs(b-measured)<Math.abs(a-measured)?b:a);
          refresh=Math.abs(closest-measured)/measured<.04?closest:Math.round(measured);
          lastEstimate=t;
        }
      },
      shouldRender(t,value){
        const limit=normaliseLimit(value);
        if(cap!==limit){cap=limit;nextFrame=null;}
        if(!limit){nextFrame=null;return true;}
        const interval=1000/limit;
        if(nextFrame===null){nextFrame=t+interval;return true;}
        if(t+.25<nextFrame)return false;
        // Keep the phase on non-divisible displays (e.g. 60 FPS on 144 Hz).
        // Missed frames are skipped; never render a burst to catch up.
        nextFrame+=Math.max(1,Math.floor((t-nextFrame+.25)/interval)+1)*interval;
        return true;
      },
      record(t,didRender){
        if(fpsStart===null){fpsStart=t;rendered=0;return;}
        if(didRender)rendered++;
        const elapsed=t-fpsStart;
        if(elapsed>=1000){fps=Math.round(rendered*1000/elapsed);fpsStart=t;rendered=0;}
      },
      resetRender(){nextFrame=null;fpsStart=null;rendered=0;fps=null;},
      reset(){previous=null;intervals=[];refresh=null;nextFrame=null;fpsStart=null;rendered=0;fps=null;lastEstimate=0;},
      get hz(){return refresh;},
      get fps(){return fps;}
    };
  }
  return {LIMITS,isMobileDevice,normaliseLimit,effectiveLimit,create};
});
