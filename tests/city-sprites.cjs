const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let canvases=0;
const crops=new Map();
const context={
 save(){},restore(){},translate(){},scale(){},globalAlpha:1,
 drawImage(source,...coordinates){
  assert.ok(coordinates.every(Number.isFinite));
  if(!source.src)return;
  const [x,y,w,h]=coordinates;
  assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=source.naturalWidth&&y+h<=source.naturalHeight,source.src);
  if(!crops.has(source.src))crops.set(source.src,[]);
  crops.get(source.src).push({x,y,w,h});
 }
};
class AtlasImage{
 set src(path){
  this.path=path;
  const png=fs.readFileSync(path);
  assert.equal(png.toString('ascii',1,4),'PNG');
  this.naturalWidth=png.readUInt32BE(16);this.naturalHeight=png.readUInt32BE(20);
  this.complete=true;
 }
 get src(){return this.path;}
}
const sandbox={window:{},Image:AtlasImage,document:{createElement(){canvases++;return {width:0,height:0,getContext:()=>context};}}};
vm.runInNewContext(fs.readFileSync('city-sprites.js','utf8'),sandbox);
const sprites=sandbox.window.CitySprites;
for(const [group,count,frames] of [
 ['cat',6,8],['wildlife',12,3],['item',18,1],['kangaroo',1,4],['streetFind',16,1],['bushFind',8,3]
]){
 assert.ok(sprites.ready(group));
 for(let i=0;i<count;i++)for(let f=0;f<frames;f++){
  assert.equal(sprites.draw(context,group,i,f,0,0,12,12),true);
  const before=canvases;sprites.draw(context,group,i,f,0,0,12,12,true,true);
  assert.equal(canvases,before,'Repeated frames reuse their cached canvas');
 }
}
assert.equal(canvases,146);
assert.equal(sprites.pose('cat',100,false,true),7);
assert.equal(sprites.pose('cat',500,false,true),6);
assert.equal(sprites.pose('wildlife',500,false,true),2);
assert.equal(sprites.pose('kangaroo',320,true),2);
assert.equal(sprites.pose('bushFind',0,false,false),0);
assert.equal(sprites.pose('bushFind',3700,false,false),1);
assert.equal(sprites.pose('bushFind',500,false,true),2);
const sw=fs.readFileSync('service-worker.js','utf8');
for(const [file,count] of [['street-finds-v1.png',16],['bush-finds-v1.png',24]]){
 const path='./sprites/'+file,boxes=crops.get(path);
 assert.equal(boxes?.length,count,'Each intended pose selects a source frame in '+file);
 assert.ok(sw.includes(path),'Offline cache includes '+file);
 for(let i=0;i<boxes.length;i++)for(const b of boxes.slice(i+1)){
  const a=boxes[i];assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,'Overlapping crops in '+file);
 }
}
console.log('PASS: all 146 atlas frames, image bounds, animation poses, mirroring, frame cache and offline art');
