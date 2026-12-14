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
   assert.equal(right.width,stage.startsWith('tablet')?34:32);
   assert.deepEqual(streetFrame('officer','right',n,true,stage).tint,[0,0,right.width,right.height]);
   assert.deepEqual(left.rows,right.rows.map(r=>r.slice().reverse()));
   const pad=(right.width-bare.width)/2;
   for(const y of [20,21,22,23])assert.deepEqual(right.rows[y].slice(pad,pad+bare.width),bare.rows[y],stage+' feet stay anchored');
   return right;
 }
 const frames=['carry','raise','aim','caught','lower'].map(stage=>{
   const right=render(stage);
   assert(right.rows.some(r=>r.includes('#c7fcff')),'camera lens');
   assert.equal(right.rows.some(r=>r.includes('#81ffbc')),stage==='caught');
   assert(right.rows.flat().filter(c=>c==='#090c11').length>=12,'black housing');
   assert(!right.rows.flat().includes('#ffcb33'));
   return right.rows.findIndex(row=>row.includes('#66727d'));
 });
 const [carry,raise,aim,caught,lower]=frames;
 assert(aim>0&&aim===caught&&aim<raise&&raise<lower&&lower<carry,'display follows the hand');
 const tablets=['tabletRaise','tablet','tabletTap','tabletLower'].map(stage=>{
   const {rows}=render(stage);
   const rim=rows.filter(r=>r.includes('#090c11'));
   assert(rim.length===(stage==='tabletLower'?9:stage==='tabletRaise'?10:11),'black case');
   assert(rim[0].indexOf('#090c11')-rim.at(-1).indexOf('#090c11')>=2,'tilts towards officer');
   const glass=rows.map(row=>row.filter(c=>['#336283','#8bd6ee','#78ebbe'].includes(c)).length);
   assert(Math.max(...glass)===2,'only the inner edge of the screen shows');
   assert.equal(rows.some(r=>r.includes('#78ebbe')),stage==='tabletTap','input feedback');
   return rows;
 });
 assert.equal(new Set(tablets.map(rows=>JSON.stringify(rows))).size,4,'distinct tablet poses');
}
console.log('PASS: speed camera and tablet poses, both directions, officer-only cache, night tint and footfalls');
