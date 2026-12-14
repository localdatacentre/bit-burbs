'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
// Record the game renderer's pixels without requiring a browser for this suite.
function createElement(){
 const canvas={getContext(){
   const rows=canvas.rows=Array.from({length:canvas.height},()=>Array(canvas.width).fill(''));
   let offset=0;
   function paint(x,y,w,h,ink){
     x+=offset;
     assert(x>=0&&y>=0&&x+w<=canvas.width&&y+h<=canvas.height,'frame is unclipped');
     for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)rows[j][i]=ink;
   }
   return {
     translate(x){offset+=x;},clearRect(...args){paint(...args,'');},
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
 assert.equal(streetFrame(value,'right',3,false,'carry'),streetFrame(value,'right',3,false));
}
for(let n=0;n<12;n++){
 const bare=streetFrame('officer','right',n,false);
 assert.equal(bare.width,16);
 assert.equal(streetFrame('officer','right',n,false,'stowed'),bare);
 const frames=['carry','raise','aim','caught','lower'].map(stage=>{
   const right=streetFrame('officer','right',n,false,stage);
   const left=streetFrame('officer','left',n,false,stage);
   assert.equal(streetFrame('officer','right',n+12,false,stage),right);
   assert.deepEqual(streetFrame('officer','right',n,true,stage).tint,[0,0,24,24]);
   assert.deepEqual(left.rows,right.rows.map(r=>r.slice().reverse()));
   for(const y of [20,21,22,23])assert.deepEqual(right.rows[y].slice(4,20),bare.rows[y],'feet stay anchored');
   assert.equal(right.rows.some(r=>r.includes('#81ffbc')),stage==='caught');
   return right.rows.map(row=>row.indexOf('#ffcb33')).findIndex(x=>x>=0);
 });
 const [carry,raise,aim,caught,lower]=frames;
 assert(aim>0&&aim===caught&&aim<raise&&raise<lower&&lower<carry,'display follows the hand');
}
console.log('PASS: speed reader poses, both directions, officer-only cache, night tint and footfalls');
