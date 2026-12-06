'use strict';
const assert=require('node:assert/strict');
const {makeRoadSurface,paintRoadSurface,materials,footpathColour,junctionControl}=require('../road-art.js');
class Path {
  constructor(){this.ops=[];}
}
for(const name of ['moveTo','lineTo','quadraticCurveTo','bezierCurveTo','arc','rect','closePath']){
  Path.prototype[name]=function(...values){
    assert(values.every(value=>typeof value==='boolean'||Number.isFinite(value)));
    this.ops.push([name,...values]);
  };
}
globalThis.Path2D=Path;
const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
function tile(arms,style='street',extra={}){
  return makeRoadSurface([{i:0,j:0,arms,roadStyle:style,...extra}],
    (i,j)=>arms.some(dir=>dirs[dir][0]===i&&dirs[dir][1]===j));
}
for(const style of ['street','avenue','lane','roundabout']){
  for(let mask=0;mask<16;mask++){
    const arms=[0,1,2,3].filter(dir=>mask&(1<<dir));
    const surface=tile(arms,style);
    assert(surface.asphalt.ops.length>0);
    if(style==='roundabout'){
      assert.equal(surface.stopBars.ops.length,4*arms.length);
      assert.equal(surface.islandKerb.ops.filter(op=>op[0]==='arc').length,1);
    }else if(arms.length>2){
      assert.equal(surface.stopBars.ops.length,arms.length*2);
    }
  }
}
// Lot boundaries, public footpaths and forecourts use the same physical slab size.
for(const offset of [0,16,32,48]){
  assert.equal(footpathColour(offset+.2,6),materials.joint);
  assert.equal(footpathColour(6,offset+.2),materials.joint);
}
assert.deepEqual(new Set(Array.from({length:20},(_,n)=>footpathColour(n*4+2,2))),
  new Set([materials.concrete,materials.slab]));

const straight=tile([0,2]),bend=tile([0,1]);
assert.equal(straight.markings.ops.length,2,'one short centre dash on the two-way road');
assert.equal(bend.markings.ops.at(-1)[0],'arc','centre paint follows connected corners');
for(const style of ['avenue','lane',undefined,'retired']){
  for(const arms of [[],[0],[0,1],[0,2],[0,1,2],[0,1,2,3]]){
    const ordinary=tile(arms),legacy=tile(arms,style);
    for(const layer of ['asphalt','kerb','gutter','pavement','joints','markings','stopBars']){
      assert.deepEqual(legacy[layer].ops,ordinary[layer].ops,`${style} uses the same ${layer} on ${arms}`);
    }
  }
}
assert(straight.joints.ops.length>0 && bend.joints.ops.length>0);
assert.equal(junctionControl({i:0,j:0,arms:[0,1,2]},()=>undefined).type,'signals');
assert.equal(junctionControl({i:0,j:0,arms:[0,1,2,3]},()=>({roadStyle:'street'})).type,'signals');
const joinedControl=junctionControl({i:0,j:0,arms:[0,1,2,3]},x=>({arms:x===1?[0,1,2]:[0,2]}));
assert.equal(joinedControl.type,'signals');
assert.deepEqual(joinedControl.signalArms,[1,2,3],'the external approaches to the adjacent junction retain their lights');
assert.equal(tile([0,1,2],'street',{throughArms:[0,2]}).stopBars.ops.length,0,'driveway does not create a signalised crossing');
assert.equal(tile([0,1,2,3],'street',{unmarked:true}).stopBars.ops.length,0,'car park has no public-road stop bars');
assert.deepEqual(tile([0,1,2,3],'street',{throughArms:[0,1,2]}).stopBars.ops,tile([0,1,2]).stopBars.ops,
  'a fourth decorative arm adds no stop bar to a genuine T');
const joined=[{i:0,j:0,arms:[0,2,3]},{i:1,j:0,arms:[0,1,2]}];
const streetCells=new Set(['-1,0','0,0','1,0','2,0','0,-1','1,1']);
const compound=makeRoadSurface(joined,(x,y)=>streetCells.has(x+','+y));
const stopPairs=[];
for(let n=0;n<compound.stopBars.ops.length;n+=2){
  const [a,b]=compound.stopBars.ops.slice(n,n+2);
  stopPairs.push([(a[1]+b[1])/2,(a[2]+b[2])/2]);
}
assert.equal(stopPairs.length,4,'one painted stop bar per external entrance');
assert(stopPairs.every(([x,y])=>x<.5||x>1.5||y<.1||y>.9),'the street between two junctions has no stop bar');


const composed=makeRoadSurface([{i:0,j:0,arms:[0,2],roadStyle:'lane'},
  {i:1,j:0,arms:[0,2],roadStyle:'avenue'}],(i,j)=>j===0&&i>=-1&&i<=2);
const boundaryY=ops=>new Set(ops.flatMap(op=>{
  const result=[];
  for(let n=1;n+1<op.length;n+=2)if(op[n]===1)result.push(op[n+1].toFixed(5));
  return result;
}));
const split=composed.asphalt.ops.findIndex(cmd=>cmd[0]==='closePath')+1;
const laneMouth=boundaryY(composed.asphalt.ops.slice(0,split));
const avenueMouth=boundaryY(composed.asphalt.ops.slice(split));
assert.deepEqual([...laneMouth].sort(),[...avenueMouth].sort());
assert.equal(laneMouth.size,2,'both sides of the shared mouth meet');
const apron=tile([], 'street',{unmarked:true});
apron.parkingPaint=new Path();
const painted=[];
const ctx={save(){},restore(){},transform(){},translate(){},clip(){},fill(path){painted.push([path,this.fillStyle]);},stroke(){}};
paintRoadSurface(ctx,apron,(x,y)=>({x,y}),2,colour=>'night('+colour+')');
assert(painted.some(([path,color])=>path===apron.pavement&&color==='night('+materials.concrete+')'));
assert(painted.some(([path,color])=>path===apron.parkingPaint&&color==='night('+materials.marking+')'));
console.log('PASS all road styles and connection masks, bends, gates, mixed street edges and tinted parking paint');
