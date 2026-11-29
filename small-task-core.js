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
 ['paper','scrap paper','#d4dbe5','00000000/00111100/01233210/12323210/01233221/00122210/00011100'],
 ['can','empty can','#8cafc6','00011000/00133100/00122100/00123100/00122100/00133100/00011000'],
 ['peel','banana peel','#f1cc5b','00010000/00121000/00121000/01222100/12212210/11001221/00000110'],
 ['boot','gumboot','#e4cd65','00111100/00122100/00122100/00122100/00122210/00122221/00111111']
].map(([id,name,color,pixels])=>({id,name,color,pixels}));
// Stable indices 0–10 preserve searches already saved by players.
const artMap=[6,11,7,8,10,14,13,0,1,2,12];
items.forEach((item,i)=>Object.assign(item,{group:'item',art:artMap[i],size:[12,9,6,9,10,13,12,6,6,7,10][i]}));
for(const [id,name,art,size] of [['cup','coffee cup',3,7],['packet','chip packet',4,7],['carton','takeaway carton',5,9],['backpack','backpack',9,12],['umbrella','umbrella',15,12],['bottle','water bottle',16,7],['flowers','native flowers',17,12]])items.push({id,name,group:'item',art,size,color:'#e9d59d',pixels:items[0].pixels});
const catNames=['black cat','orange tabby','grey tabby','tuxedo cat','calico cat','white and ginger cat'];
catNames.forEach((name,art)=>items.push({id:'cat-'+art,name,group:'cat',art,size:12,color:'#b58c6b',pixels:items[4].pixels}));
const animalNames=['wombat','echidna','koala','platypus','possum','duck','kookaburra','cockatoo','lorikeet','tree frog','blue-tongue lizard','rabbit'];
animalNames.forEach((name,art)=>items.push({id:'wildlife-'+art,name,group:'wildlife',art,size:[17,12,16,16,13,10,10,13,10,6,13,10][art],color:'#b58c6b',pixels:items[4].pixels}));
items.push({id:'kangaroo',name:'kangaroo',group:'kangaroo',art:0,size:24,color:'#be8852',pixels:items[4].pixels});
const jobs=[
 {item:7,count:5,label:'Pick up rubbish',variants:[7,8,9]},
 {item:0,count:1,label:'Find the parcel'},
 {item:0,count:3,label:'Find lost parcels'},
 {item:1,count:1,label:'Find the ball'},
 {item:8,count:4,label:'Collect empty cans'},
 {item:2,count:1,label:'Find the keys'},
 {item:3,count:1,label:'Find the sun hat'},
 {item:4,count:1,label:'Find the teddy'},
 {item:5,count:1,label:'Find the picnic bag'},
 {item:6,count:1,label:'Find the toy plane'},
 {item:10,count:2,label:'Find both gumboots'}
];
for(let item=11;item<items.length;item++)jobs.push({item,count:1,label:'Find the '+items[item].name});
function plan(city){return jobs[Math.max(0,Math.floor(city.smallTask?.completed||0))%jobs.length];}
function rewards(city,count,income=0,random=Math.random){
 const level=Math.max(1,Math.floor(city.level||1));
 const reward=Math.round(Math.min(100000,Math.max(500+level*75,Math.max(0,Number(income)||0)*.5))*(count>1?1.5:1));
 const roll=random();let bonus=null;
 if(roll<.12)bonus={field:'tickets',amount:1,label:'1 wheel spin'};
 else if(roll<.27)bonus={field:'crateVouchers',amount:1,label:'1 crate voucher'};
 else if(roll<.42)bonus={field:'restockVouchers',amount:1,label:'1 restock voucher'};
 else if(roll<.57)bonus={field:'stars',amount:5,label:'5 dosh'};
 return {reward,bonus,rewardVersion:2};
}
function upgrade(city,income=0,random=Math.random){
 const task=city.smallTask?.active;if(!task||task.rewardVersion===2)return false;
 Object.assign(task,rewards(city,task.targets.length,income,random));return true;
}
function start(city,positions,income=0,random=Math.random){
 if(city.smallTask?.active||!Array.isArray(positions))return null;
 const job=plan(city);
 if(positions.length!==job.count||new Set(positions.map(p=>p.i+','+p.j)).size!==job.count)return null;
 const count=Math.max(0,Math.floor(city.smallTask?.completed||0));
 const task={item:job.item,label:job.label,targets:positions.map((p,n)=>({i:p.i,j:p.j,item:job.variants?.[n%job.variants.length]??job.item,found:false})),
  ...rewards(city,job.count,income,random)};
 city.smallTask={completed:count,active:task};return task;
}
function collect(city,index){
 const state=city.smallTask,task=state?.active,target=task?.targets[index];
 if(!target||target.found)return null;
 target.found=true;
 const found=task.targets.filter(t=>t.found).length,total=task.targets.length;
 const reward=found===total?task.reward:0;
 if(reward){state.active=null;state.completed=(state.completed||0)+1;city.cash+=reward;
  const bonus=task.bonus;
  if(bonus&&['tickets','crateVouchers','restockVouchers','stars'].includes(bonus.field))city[bonus.field]=(city[bonus.field]||0)+bonus.amount;
 }
 return {found,total,reward,bonus:reward?task.bonus:null};
}
const sprites=new WeakMap();
function draw(ctx,item,x,y,size,options={}){
 if(root.CitySprites){
  const pose=root.CitySprites.pose(item.group,options.time??Date.now(),false,!!options.found);
  if(root.CitySprites.draw(ctx,item.group,item.art,pose,x,y,size,size,false,!!options.night))return;
 }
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
const api={items,jobs,plan,start,collect,draw,upgrade,rewards};root.SmallTasks=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
