const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let canvases=0;
const context={save(){},restore(){},translate(){},scale(){},drawImage(...args){assert.ok(args.slice(1).every(Number.isFinite));},globalAlpha:1};
const sandbox={window:{},Image:class{constructor(){this.complete=true;this.naturalWidth=2200;}},document:{createElement(){canvases++;return {width:0,height:0,getContext:()=>context};}}};
vm.runInNewContext(fs.readFileSync('city-sprites.js','utf8'),sandbox);
const sprites=sandbox.window.CitySprites;
for(const [group,count,frames] of [['cat',6,8],['wildlife',12,3],['item',18,1],['kangaroo',1,4]]){
 assert.ok(sprites.ready(group));
 for(let i=0;i<count;i++)for(let f=0;f<frames;f++){
  assert.equal(sprites.draw(context,group,i,f,0,0,12,12),true);
  const before=canvases;sprites.draw(context,group,i,f,0,0,12,12,true,true);
  assert.equal(canvases,before,'Repeated frames reuse their cached canvas');
 }
}
assert.equal(canvases,106);
assert.equal(sprites.pose('cat',100,false,true),7);
assert.equal(sprites.pose('cat',500,false,true),6);
assert.equal(sprites.pose('wildlife',500,false,true),2);
assert.equal(sprites.pose('kangaroo',320,true),2);
console.log('PASS: all 106 atlas frames, animation poses, mirroring and frame cache');
