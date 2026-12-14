'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');
const read=file=>fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8');
const sandbox={window:{}};
vm.runInNewContext(read('my-place.js').replace('return {open,portrait,materials,normal,paint,designs,streetFrame}', 'return {open,portrait,materials,normal,designs,person,drawResident,options}'),sandbox);
const {normal,person,materials,drawResident,options}=sandbox.window.BBPlace;
const pixels=Buffer.alloc(800*64*4);
const ctx={fillRect(x,y,w,h){
 assert.equal(w,1);assert.equal(h,1);
 assert.match(this.fillStyle,/^#[0-9a-f]{6}$/i);
 pixels.writeUInt32BE(parseInt(this.fillStyle.slice(1)+'ff',16),4*(800*y+x));
}};
for(const base of [0,1]){
 const starter=normal('character',{base,top:3,pants:2,colour:-1,skin:800});
 assert.equal(starter.top,0);assert.equal(starter.pants,0);
 for(const field of ['skin','colour','hair','eyes','face']){
  options[field].forEach((_,i)=>{
   const actor=person(normal('character',{base,[field]:i}));
   assert.equal(actor.colors['!'],'#000000');
   for(const frame of [actor.idle,actor.blink,...actor.up,...actor.down,...actor.walk]){
    for(const row of frame){
     assert.equal(row.length,16);
     for(const ch of row)assert(ch==='.'||actor.colors[ch]);
    }
   }
  });
 }
 let col=0;
 const actor=person(starter);
 for(const pose of ['idle','blink','down','right','up','left']){
  for(let n=0;n<(pose==='idle'||pose==='blink'?1:12);n++)drawResident(ctx,actor,8+16*col++,30+32*base,pose,n);
 }
}
// Decoded RGBA of the latest 800 × 64 Bit-Burbs-Defaults.png.
assert.equal(crypto.createHash('sha256').update(pixels).digest('hex'),'da6448a9a09e13e98c1e1856e8a5ad96c34cfe7e0c14da7aee8e68923d606d5f');
assert.equal(materials({style:9,wall:-1}).style,0);
assert.equal(materials({wall:0}).wall,'#FFF2D7');
const {designs}=sandbox.window.BBPlace;
assert.deepEqual(Array.from(designs,d=>d.name),['Wattle House','Palm Court','Reef Edge','Ironbark']);
// Retired preview indices fall back to the first house without resetting paint.
for(const style of [4,5]){
 const draft={style,wall:8,roof:2,trim:1};
 assert.deepEqual({...normal('home',draft)},{...draft,style:0});
}
for(const [style,d] of designs.entries()){
 const colours=['wall','roof','trim'];
 const initial=normal('home',{style});
 assert.equal(initial.style,style);
 for(const key of colours){
  assert.equal(initial[key],d[key]);
  const palette=new Set();
  for(let i=0;i<12;i++){
   const custom=JSON.parse(JSON.stringify({...initial,[key]:i}));
   const restored=materials(custom);
   assert.equal(restored.style,style);
   palette.add(restored[key]);
   for(const untouched of colours.filter(k=>k!==key))assert.equal(restored[untouched],materials(initial)[untouched]);
  }
  assert.equal(palette.size,12);
 }
}
console.log('PASS: four house presets, independent paint channels and save round trips');
assert.equal(normal('tower',{paint:0},Array(6)).paint,0);
assert.equal(normal('tower',{paint:6},Array(6)).paint,5);
const html=read('index.html'),worker=read('service-worker.js');
for(const name of ['my-place.js','my-place.css']){
 const path=html.match(new RegExp('./'+name+'[?]v=[0-9-]+'))[0];
 assert(worker.includes("'"+path+"'"));
}
console.log('PASS: starter palettes, shoe ink, 100 default frames, paint bounds and offline assets');

// Exercise the actual card commit callbacks without a browser or live city.
const old={id:'house',lvl:4,rent:200},lot={id:'house',lvl:1},tower={id:'wtower',towerPaint:0};
let dialog,saves=0;
const city={tiles:[null,null,tower]};
const scope={S:city,N:2,walkers:[],sheet:null,save(){saves++},changed(){},renderCard(){},BBPlace:{open:d=>dialog=d}};
vm.runInNewContext(html.slice(html.indexOf('const towerMurals='),html.indexOf("card.addEventListener('click',event=>",html.indexOf('function editPlace('))),scope);
scope.cityPaint=(target,at,editor)=>{dialog=editor};
scope.editPlace();
const design={style:2,wall:1,roof:3,trim:0};
dialog.commit(design);
assert.equal(city.homeDesign,design);
assert(!old.playerHome);
city.tiles[0]=old; city.tiles[1]=lot;
scope.editPlace(old);
dialog.commit(dialog.value);
assert.equal(old.playerHome,design);
city.storedBuildings=[{building:old}];city.tiles[0]=null;
scope.editPlace(lot);
assert.equal(dialog.value,design);
dialog.commit(design);
assert.deepEqual(old,{id:'house',lvl:4,rent:200});
assert.equal(lot.playerHome,design);
scope.editPlace(tower);
assert.equal(dialog.value.paint,0);
dialog.commit({paint:4});
assert.equal(tower.towerPaint,4);
scope.editPlace(tower);
city.tiles[2]=null;
dialog.commit({paint:1});
assert.equal(tower.towerPaint,4);
assert.equal(saves,4);
scope.editPlace(lot);
dialog.remove();
assert.deepEqual(lot,{id:'house',lvl:1});
console.log('PASS: home design, assignment, storage, transfer, restoration and stale tower edits');
