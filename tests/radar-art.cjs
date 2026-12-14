'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
// Record the game renderer's pixels without requiring a browser for this suite.
function createElement(){
 const canvas={getContext(){
   const rows=canvas.rows=Array.from({length:canvas.height},()=>Array(canvas.width).fill(''));
   let offset=0,scale=1;
   function paint(x,y,w,h,ink){
     x=x*scale+offset;y*=scale;w*=scale;h*=scale;
     assert(x>=0&&y>=0&&x+w<=canvas.width&&y+h<=canvas.height,'frame is unclipped');
     for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)rows[j][i]=ink;
   }
   return {
     translate(x){offset+=x;},scale(x,y){assert.equal(x,y);scale*=x;},
     setTransform(a,b,c,d,e,f){assert.deepEqual([a,b,c,d,f],[1,0,0,1,0]);scale=1;offset=e;},
     clearRect(...args){paint(...args,'');},
     fillRect(...args){
       assert.match(this.fillStyle,/^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
       if(this.globalCompositeOperation==='source-atop')canvas.tint=[args[0]+offset,...args.slice(1)];
       else paint(...args,this.fillStyle);
     }
   };
 }};
 return canvas;
}
const sandbox={window:{},document:{createElement}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','my-place.js'),'utf8'),sandbox);
const {streetFrame}=sandbox.window.BBPlace;
for(const value of ['paramedic','driver','firefighter',0,null]){
 for(const stage of ['carry','tablet'])assert.equal(streetFrame(value,'right',3,false,stage),streetFrame(value,'right',3,false));
}
for(let n=0;n<12;n++){
 const bare=streetFrame('officer','right',n,false);
 assert.equal(bare.width,16);
 assert.equal(streetFrame('officer','right',n,false,'stowed'),bare);
 function render(stage){
   const right=streetFrame('officer','right',n,false,stage);
   const left=streetFrame('officer','left',n,false,stage);
   assert.equal(streetFrame('officer','right',n+12,false,stage),right);
   assert.equal(right.width,96);
   assert.equal(right.height,72);
   assert.deepEqual(streetFrame('officer','right',n,true,stage).tint,[0,0,right.width,right.height]);
   // The LCD reads left to right on both sides. Only mask the lit digits
   // before comparing everything else, including the two hands.
   const blank=row=>row.map(c=>['#5ef2ba','#ffb168'].includes(c)?'#161d2b':c);
   assert.deepEqual(left.rows.map(blank),right.rows.map(r=>blank(r).reverse()));
   const pad=(right.width-bare.width*3)/2;
   for(let y=60;y<72;y++){
     const expected=bare.rows[Math.floor(y/3)].flatMap(c=>[c,c,c]);
     assert.deepEqual(right.rows[y].slice(pad,pad+48),expected,stage+' feet stay anchored');
   }
   return right;
 }
 const frames=['carry','raise','aim','caught','lower'].map(stage=>{
   const right=render(stage),pixels=right.rows.flat();
   assert(pixels.includes('#c5f8ff'),'recessed lens');
   assert.equal(pixels.includes('#ffb168'),stage==='caught','amber speed alert');
   assert(pixels.filter(c=>c==='#0c101b').length>=45,'black housing');
   return right.rows.findIndex(row=>row.includes('#91a4b8'));
 });
 const [carry,raise,aim,caught,lower]=frames;
 assert(aim>0&&aim===caught&&aim<raise&&raise<lower&&lower<carry,'meter follows the hand');
 const tablets=['tabletRaise','tablet','tabletTap','tabletLower'].map(stage=>{
   const {rows}=render(stage);
   const rim=rows.filter(r=>r.includes('#101010'));
   assert.equal(rim.length,22,'case keeps the same height');
   assert(rim[5].lastIndexOf('#101010')-rim[20].lastIndexOf('#101010')>=5,'tilts towards officer');
   assert(!rows.flat().some(c=>['#336283','#8bd6ee','#78ebbe'].includes(c)),'no screen glow');
   return rows;
 });
 assert.equal(new Set(tablets.map(rows=>JSON.stringify(rows))).size,4,'distinct tablet poses');
}
const read=speed=>streetFrame('officer','right',3,false,'aim',{speed,over:speed>50});
const first=read(47);
assert.equal(first,read(47),'identical readings reuse one pose');
assert.notDeepEqual(first.rows,read(48).rows,'normal readings also refresh');
assert(read(54).rows.flat().includes('#ffb168'));
assert.deepEqual(read(47).rows,first.rows,'meter leaves the alert state');
console.log('PASS: R1 meter, T1 case, poses, cache, night tint and footfalls');
