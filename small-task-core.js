/* Optional, persistent map hunts. No timers or background simulation. */
(function(root){
'use strict';
const items=[
 ['parcel','lost parcel','#c98c50','00111100/01233210/12333321/12444421/12344321/12333321/01111110'],
 ['ball','striped ball','#f28c91','00111000/01222100/12233210/12333210/12233210/01222100/00111000'],
 ['keys','lost keys','#ffda78','00111000/01222100/01202100/00121000/00021000/00021110/00021100'],
 ['hat','sun hat','#e8bd79','00000000/00111100/01222210/01233210/11111111/12222221/01111110'],
 ['teddy','teddy bear','#be926e','01100110/12211221/01222210/01233210/11222211/12222221/01100110'],
 ['bag','picnic bag','#83bea3','00111100/01200210/11211211/12222221/12333321/12222221/01111110'],
 ['plane','toy plane','#80c8e7','00011000/00021000/00122100/11222211/12222221/00021000/00122100'],
 ['boot','gumboot','#e4cd65','00111100/00122100/00122100/00122100/00122210/00122221/00111111']
].map(([id,name,color,pixels])=>({id,name,color,pixels}));
function start(city,position){
 if(city.smallTask?.active||!position)return null;
 const old=city.smallTask||{},count=Math.max(0,Math.floor(old.completed||0));
 const task={item:count%items.length,i:position.i,j:position.j,reward:Math.min(500,50+Math.max(1,Math.floor(city.level||1))*5)};
 city.smallTask={completed:count,active:task};return task;
}
function complete(city){
 const state=city.smallTask,task=state?.active;
 if(!task)return 0;
 state.active=null;state.completed=(state.completed||0)+1;
 city.cash+=task.reward;return task.reward;
}
const sprites=new WeakMap();
function draw(ctx,item,x,y,size){
 if(root.document){
  let sprite=sprites.get(item);
  if(!sprite){sprite=root.document.createElement("canvas");sprite.width=8;sprite.height=8;paint(sprite.getContext("2d"),item,0,0,8);sprites.set(item,sprite);}
  ctx.imageSmoothingEnabled=false;ctx.drawImage(sprite,Math.round(x),Math.round(y),size,size);return;
 }
 paint(ctx,item,x,y,size);
}
function paint(ctx,item,x,y,size){
 const colors=['', '#17283b',item.color,'#fff0ce','#8c653c'];
 const rows=item.pixels.split('/'),s=size/8;
 rows.forEach((row,j)=>{[...row].forEach((v,i)=>{if(v!=='0'){ctx.fillStyle=colors[+v];ctx.fillRect(Math.round(x+i*s),Math.round(y+j*s),Math.ceil(s),Math.ceil(s));}});});
}
const api={items,start,complete,draw};root.SmallTasks=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
