const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({namedPlay:true,starterEligible:true,S:{starterWelcome:{version:2,step:3,explored:false,done:false}},toast(){},document:{getElementById:()=>({remove(){}}),body:{classList:{remove(){}}}},save(){}});
for(const name of ['starterLocked','starterGate','finishStarterHall']){
 const start=html.indexOf('function '+name+'('),next=start+html.slice(start).search(/\n(?:async )?function /);vm.runInContext(html.slice(start,next),ctx);
}
assert.equal(ctx.starterLocked(),true);
ctx.starterEligible=false;assert.equal(ctx.starterLocked(),false);
ctx.starterEligible=true;ctx.namedPlay=false;assert.equal(ctx.starterLocked(),false);
ctx.namedPlay=true;
ctx.S.starterWelcome={version:1,step:4,done:true};assert.equal(ctx.starterLocked(),true);
ctx.S.starterWelcome={version:2,step:3,explored:false,done:false};
// Placement must reject all non-hall builds and hall placement before exploring.
const start=html.indexOf('function placeAt('),end=html.indexOf('\n}',start)+2;
vm.runInContext(html.slice(start,end),ctx);
assert.equal(ctx.placeAt(1,1,'house'),false);assert.equal(ctx.placeAt(1,1,'hall'),false);
ctx.S.starterWelcome.explored=true;ctx.S.starterWelcome.step=2;assert.equal(ctx.placeAt(1,1,'hall'),false);
ctx.S.starterWelcome.step=3;ctx.finishStarterHall();assert.equal(ctx.starterLocked(),false);
assert.equal(ctx.S.starterWelcome.done,true);assert.equal(ctx.S.starterWelcome.step,4);
const reloaded=JSON.parse(JSON.stringify(ctx.S));ctx.S=reloaded;assert.equal(ctx.starterLocked(),false);
// Existing cities still get all three popups, then bypass placement entirely.
let dialogs=[],guides=0;ctx.document.querySelector=()=>null;ctx.findHall=()=>({i:12,j:14});ctx.starterReceipt=null;ctx.fmt=String;
ctx.starterDialog=(title,body,label)=>dialogs.push({title,label});ctx.showStarterGuide=()=>guides++;
const stepStart=html.indexOf('function showStarterStep('),stepEnd=html.indexOf('\nfunction showStarterGuide(',stepStart);
vm.runInContext(html.slice(stepStart,stepEnd),ctx);
ctx.S.starterWelcome={version:2,step:0,done:false};ctx.showStarterStep();
ctx.S.starterWelcome.step=1;ctx.showStarterStep();ctx.S.starterWelcome.step=2;ctx.showStarterStep();
assert.equal(dialogs.length,3);assert.equal(dialogs[2].label,'back to my city');
ctx.S.starterWelcome.step=3;ctx.showStarterStep();assert.equal(guides,0);assert.equal(ctx.S.starterWelcome.done,true);
ctx.findHall=()=>null;ctx.S.starterWelcome={version:2,step:3,done:false};ctx.showStarterStep();assert.equal(guides,1);
console.log('PASS: all-player popups, existing hall skips placement, missing hall requires exploration, saved completion survives reload');
