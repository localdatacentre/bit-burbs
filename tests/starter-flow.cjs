const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const ctx=vm.createContext({namedPlay:true,starterEligible:true,S:{starterWelcome:{version:1,step:3,explored:false,done:false}},toast(){},document:{getElementById:()=>({remove(){}}),body:{classList:{remove(){}}}},save(){}});
for(const name of ['starterLocked','starterGate','finishStarterHall']){
 const start=html.indexOf('function '+name+'('),next=start+html.slice(start).search(/\n(?:async )?function /);vm.runInContext(html.slice(start,next),ctx);
}
assert.equal(ctx.starterLocked(),true);
ctx.starterEligible=false;assert.equal(ctx.starterLocked(),false);
ctx.starterEligible=true;ctx.namedPlay=false;assert.equal(ctx.starterLocked(),false);
ctx.namedPlay=true;
// Placement must reject all non-hall builds and hall placement before exploring.
const start=html.indexOf('function placeAt('),end=html.indexOf('\n}',start)+2;
vm.runInContext(html.slice(start,end),ctx);
assert.equal(ctx.placeAt(1,1,'house'),false);assert.equal(ctx.placeAt(1,1,'hall'),false);
ctx.S.starterWelcome.explored=true;ctx.S.starterWelcome.step=2;assert.equal(ctx.placeAt(1,1,'hall'),false);
ctx.S.starterWelcome.step=3;ctx.finishStarterHall();assert.equal(ctx.starterLocked(),false);
assert.equal(ctx.S.starterWelcome.done,true);assert.equal(ctx.S.starterWelcome.step,4);
const reloaded=JSON.parse(JSON.stringify(ctx.S));ctx.S=reloaded;assert.equal(ctx.starterLocked(),false);
console.log('PASS: existing-player exemption, required exploration and hall gating, saved completion survives reload');
