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
items.forEach(item=>item.size*=.7);
const jobs=[
 {item:7,count:5,label:'Bin day disaster',variants:[7,8,9,12,13],story:'The bins tipped over. Pick up five pieces of litter along the streets.'},
 {item:0,count:1,label:'Wrong doorstep',story:'A neighbour is waiting for a parcel. Check beside the buildings.'},
 {item:0,count:3,label:'Delivery mix-up',story:'Three parcels went astray. Recover them for the delivery driver.'},
 {item:1,count:1,label:'Over the fence',story:'Someone kicked their ball out of the yard. Help them find it.'},
 {item:8,count:4,label:'After the street party',variants:[8,11,12,16],story:'The party is over. Help tidy up four things left behind.'},
 {item:2,count:2,label:'Late for work',variants:[2,14],story:'Find the missing keys and backpack before their owner leaves.'},
 {item:3,count:2,label:'Caught in the wind',variants:[3,15],story:'A gust carried away a hat and umbrella. Track them down.'},
 {item:4,count:2,label:'Bedtime rescue',variants:[4,6],story:'Find a teddy and toy plane for a sleepy little resident.'},
 {item:5,count:3,label:'Picnic gone wrong',variants:[5,16,1],story:'Recover the picnic basket, water bottle and runaway ball.'},
 {item:6,count:3,label:'Playtime pack-up',variants:[6,1,4],story:'Help a family collect their plane, ball and teddy.'},
 {item:10,count:2,label:'Where are my gumboots?',story:'Find both gumboots so their owner can get back outside.'}
];
const errands=[['Coffee run interrupted','Someone left their coffee behind.'],['Snack trail','Pick up the chip packet left along the street.'],['Lunch break cleanup','Help tidy up an abandoned takeaway carton.'],['Forgotten school bag','A resident needs their backpack back.'],['Rain on the way','Find the umbrella before the weather turns.'],['Thirsty walker','Recover a walker’s water bottle.'],['Flowers for a neighbour','Find the misplaced bunch of flowers.']];
for(let item=11;item<18;item++)jobs.push({item,count:1,label:errands[item-11][0],story:errands[item-11][1]});
for(let item=18;item<24;item++)jobs.push({item,count:1,label:'The cat escaped again',story:'Look near the houses for the '+items[item].name+'.'});
for(let item=24;item<items.length;item++){
 jobs.push({item,count:1,label:'Find the '+items[item].name,story:'Look around the island for the '+items[item].name+'. Only this animal counts.'});
}
function plan(city){return jobs[city.smallTask?.nextJob??0]||jobs[0];}
// Quotes use normal operating income. A job keeps its quote until it is finished,
// even if the city's income changes or the 6 pm Brisbane reset occurs.
const REWARD_VERSION=6,FULL_JOBS=6,MID_JOBS=12,TAPERED_JOBS=24;
function day(ms){return new Date(ms+10*3600000-18*3600000).toISOString().slice(0,10);}
function doneToday(city,ms=Date.now()){const s=city.smallTask;return s&&s.day===day(ms)?Math.max(0,Math.floor(s.today||0)):0;}
function tierFor(done){
 if(done<FULL_JOBS)return 1;
 if(done<MID_JOBS)return .4;
 if(done<TAPERED_JOBS)return .15;
 return 0;
}
function rewards(city,count,income=0,random=Math.random,ms=Date.now()){
 const level=Math.max(1,Math.min(100,Math.floor(city.level||1))),n=Math.max(1,Math.min(5,Math.floor(count)||1));
 const seconds=75+15*(n-1),floor=20+Math.min(30,level)+10*(n-1),cap=(2000+500*level)*(1+.2*(n-1));
 const base=Math.min(cap,Math.max(floor,(Number(income)||0)*seconds/60));
 const tier=tierFor(doneToday(city,ms));
 const reward=tier===0?5*n:Math.max(5,Math.round(base*tier/5)*5),xp=tier===1?Math.ceil(n/2):0;
 let bonus=null;
 if(tier===1){
  const roll=random(),scale=n>=3?1.5:1;
  if(roll<scale/100)bonus={field:'tickets',amount:1,label:'1 wheel spin'};
  else if(roll<2*scale/100)bonus={field:'crateVouchers',amount:1,label:'1 crate voucher'};
  else if(roll<3*scale/100)bonus={field:'restockVouchers',amount:1,label:'1 restock voucher'};
  else if(roll<7*scale/100)bonus={field:'stars',amount:1,label:'1 dosh'};
 }
 return {reward,xp,bonus,rewardVersion:REWARD_VERSION,tier};
}
function upgrade(city,income=0,random=Math.random,ms=Date.now()){
 const task=city.smallTask?.active;if(!task)return false;
 let repaired=false;
 if(task.item>=24&&task.item<items.length&&task.targets.some(t=>t.item!==task.item)){
  task.targets.forEach(t=>t.item=task.item);
  task.label='Find: '+items[task.item].name;
  task.story='Look for the '+items[task.item].name+'. Only this animal counts. Your collected progress is kept.';
  repaired=true;
 }
 if(task.rewardVersion>=REWARD_VERSION)return repaired;
 if(task.rewardVersion===5&&Number.isFinite(task.reward)&&task.reward>0){
  task.rewardVersion=REWARD_VERSION;
  return true;
 }
 // Legacy bonuses, including a recorded miss, were determined when the job began.
 const kept=task.rewardVersion>=4?task.bonus:undefined;
 const rate=typeof income==='function'?income():income;
 Object.assign(task,rewards(city,task.targets.length,rate,kept===undefined?random:()=>1,ms));
 if(kept!==undefined)task.bonus=kept;
 return true;
}
function start(city,positions,income=0,random=Math.random,ms=Date.now()){
 if(city.smallTask?.active||!Array.isArray(positions))return null;
 const job=plan(city);
 if(positions.length!==job.count||new Set(positions.map(p=>p.i+','+p.j)).size!==job.count)return null;
 const count=Math.max(0,Math.floor(city.smallTask?.completed||0));
 const task={item:job.item,label:job.label,story:job.story,jobIndex:jobs.indexOf(job),targets:positions.map((p,n)=>({i:p.i,j:p.j,item:job.variants?.[n%job.variants.length]??job.item,found:false})),
  ...rewards(city,job.count,income,random,ms)};
 city.smallTask={...city.smallTask,completed:count,nextJob:jobs.indexOf(job),active:task};return task;
}
function collect(city,index,ms=Date.now()){
 const state=city.smallTask,task=state?.active,target=task?.targets[index];
 if(!target||target.found)return null;
 target.found=true;
 const found=task.targets.filter(t=>t.found).length,total=task.targets.length;
 const reward=found===total?task.reward:0;
 if(reward){state.active=null;state.completed=(state.completed||0)+1;city.cash+=reward;
  const key=day(ms);if(state.day!==key){state.day=key;state.today=0;}state.today=(state.today||0)+1;
  const previous=task.jobIndex??state.nextJob??0;
  let next=Math.floor(Math.random()*(jobs.length-1));if(next>=previous)next++;state.nextJob=next;
  const bonus=task.bonus;
  if(bonus&&['tickets','crateVouchers','restockVouchers','stars'].includes(bonus.field))city[bonus.field]=(city[bonus.field]||0)+bonus.amount;
 }
 return {found,total,reward,xp:reward?Math.max(0,Math.floor(task.xp||0)):0,bonus:reward?task.bonus:null};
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
const api={items,jobs,plan,start,collect,draw,upgrade,rewards,doneToday,day,tierFor,FULL_JOBS,MID_JOBS,TAPERED_JOBS,REWARD_VERSION};root.SmallTasks=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
