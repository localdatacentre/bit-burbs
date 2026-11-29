const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const tasks=require('../small-task-core.js');
const city={cash:1000,level:5};
assert.equal(tasks.start(city,null),null);
const first=tasks.start(city,{i:4,j:5});
assert.equal(first.reward,75);
assert.equal(tasks.start(city,{i:2,j:2}),null);
const loaded=JSON.parse(JSON.stringify(city));
assert.deepEqual(loaded.smallTask.active,first);
assert.equal(tasks.complete(loaded),75);
assert.equal(loaded.cash,1075);
assert.equal(tasks.complete(loaded),0);
assert.equal(tasks.complete(JSON.parse(JSON.stringify(loaded))),0);
const seen=new Set([first.item]);
for(let n=0;n<7;n++){seen.add(tasks.start(loaded,{i:n,j:2}).item);tasks.complete(loaded);}
assert.equal(seen.size,8);
assert.equal(tasks.start({level:1000,cash:0},{i:1,j:1}).reward,500);
const html=fs.readFileSync('index.html','utf8');
const source=html.slice(html.indexOf('function huntFree('),html.indexOf('function updateHunt('));
const context=vm.createContext({Number,Math,N:12,W:400,H:800,V:{z:1},TW:64,hulls:[],
 inB:(i,j)=>i>=1&&j>=1&&i<10&&j<10,tileAt:(i,j)=>i===2?{id:'hall'}:null,
 nativeAt:(i,j)=>j===3,P:(i,j)=>({x:i*30,y:j*70}),groundBounds:()=>({left:0,right:11,top:0,bottom:11})});
vm.runInContext(source,context);
for(let n=0;n<50;n++){const p=vm.runInContext('huntPosition()',context);assert.ok(p);assert.notEqual(p.i,2);assert.notEqual(p.j,3);assert.ok(p.i<10&&p.j<10);}
context.hulls=[{x0:0,x1:400,y0:0,y1:800}];
assert.equal(vm.runInContext('huntPosition()',context),null);
console.log('PASS: optional hunts, repeat claims, persistence, eight items, reward cap, safe spawn and blocked map');
