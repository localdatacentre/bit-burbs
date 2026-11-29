/* Review-only concept artwork. No dependency on or registration in the live game. */
(function(root){
'use strict';
const catalog=[
{id:'house',name:'Modern House',title:'Courtyard pavilion',category:'Residential',fx:1,fy:1,accent:'#d5b782',notes:'Layered pavilion roofs, recessed timber entry, shaded glazing and native garden. Same one-tile footprint.'},
{id:'aptS',name:'Brick Apartments',title:'Terracotta walk-up',category:'Residential',fx:2,fy:2,accent:'#cb826b',notes:'Three-storey brick walk-up with deep balconies, a central stair lantern and roof solar.'},
{id:'bakery',name:'Grumbies',title:'Neighbourhood bakehouse',category:'Business',fx:1,fy:1,accent:'#e5b65e',notes:'Warm brick, cream canvas awning, bread display and a proper recessed service door.'},
{id:'grocery',name:'Sprout Market',title:'Fresh market corner',category:'Business',fx:1,fy:1,accent:'#82a981',notes:'Green parapet, wraparound glazing, produce crates and a shaded corner entrance.'},
{id:'clinic',name:'Clinic',title:'Garden health rooms',category:'Service',fx:1,fy:1,accent:'#7eb5bc',notes:'Quiet ivory masonry, teal entry canopy, accessible path and screened plant equipment.'},
{id:'school',name:'School',title:'Banksia learning campus',category:'City service',fx:3,fy:3,accent:'#e3b65d',notes:'Low brick classroom wings, covered outdoor learning, solar roofs and a native courtyard.'}
];
const glyphs={A:['010','101','111','101','101'],B:['110','101','110','101','110'],C:['011','100','100','100','011'],D:['110','101','101','101','110'],E:['111','100','110','100','111'],F:['111','100','110','100','100'],G:['011','100','101','101','011'],H:['101','101','111','101','101'],I:['111','010','010','010','111'],K:['101','101','110','101','101'],L:['100','100','100','100','111'],M:['101','111','111','101','101'],N:['101','111','111','111','101'],O:['010','101','101','101','010'],P:['110','101','110','100','100'],R:['110','101','110','101','101'],S:['011','100','010','001','110'],T:['111','010','010','010','010'],U:['101','101','101','101','111'],V:['101','101','101','101','010'],W:['101','101','111','111','101'],Y:['101','101','010','010','010']};
function mesh(id,night){
const item=catalog.find(m=>m.id===id);if(!item)throw Error('Unknown concept '+id);
const W=item.fx*16,D=item.fy*16, faces=[];
const warm=night?'#ffd58a':'#729ca4',glass=night?'#ebc785':'#82b7c0';
function face(v,c,emissive=false){faces.push({v,c,emissive});}
function box(x,y,z,w,d,h,c,lit=false){
 const side=Array.isArray(c)?c:[c,c,c];
 face([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]],side[0],lit);
 face([[x,y,z],[x+w,y,z],[x+w,y,z+h],[x,y,z+h]],side[1],lit);
 face([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],side[2],lit);
 face([[x+w,y+d,z],[x,y+d,z],[x,y+d,z+h],[x+w,y+d,z+h]],side[1],lit);
 face([[x,y+d,z],[x,y,z],[x,y,z+h],[x,y+d,z+h]],side[2],lit);
}
const stone=['#e5dfcf','#d4cebd','#b7b7a9'],brick=['#bb8067','#b5755d','#935e51'],roof=['#697472','#525e60','#414c50'],wood=['#bfa17b','#ac855f','#8e6d50'];
const slab=(x,y,w,d)=>box(x,y,0,w,d,.3,['#c4c8bd','#a9b2aa','#909f99']);
const window=(x,y,z,w,h)=>{box(x,y,z,w,.22,h,'#334f55');box(x+.3,y+.24,z+.3,w-.6,.12,h-.6,glass,night);box(x+w/2-.1,y+.39,z+.25,.16,.1,h-.5,'#537178');};
const sideWindow=(x,y,z,d,h)=>{box(x,y,z,.22,d,h,'#334f55');box(x+.24,y+.3,z+.3,.12,d-.6,h-.6,glass,night);};
const door=(x,y,z,w=1.5,h=3.3)=>{box(x,y,z,w,.3,h,'#31484c');box(x+.25,y+.32,z+.4,w-.5,.12,h-.7,glass,night);box(x+w-.35,y+.48,z+1.5,.12,.1,.55,'#d4c2a1');};
function tree(x,y,s=1){box(x-.18,y-.18,0,.36,.36,2.8*s,'#83715a');box(x-1.1*s,y-.7*s,2*s,2.2*s,1.4*s,1.4*s,['#688b6d','#52775c','#426951']);box(x-.7*s,y-1*s,3*s,1.4*s,2*s,.9*s,['#7d9a71','#61875f','#4e7455']);}
function garden(x,y,w,d){box(x,y,.2,w,d,.35,['#9a927d','#777d6b','#666f60']);for(let a=x+.5;a<x+w;a+=1.2)box(a,y+.35,.55,.6,Math.max(.35,d-.7),.65,['#78966d','#5d805c','#4a6c50']);}
function solar(x,y,z,w,d){box(x,y,z,w,d,.18,['#2b485a','#203a4b','#1c303e']);for(let a=x+.8;a<x+w;a+=1.2)box(a,y,z+.2,.06,d,.03,'#648293');for(let a=y+.8;a<y+d;a+=1.4)box(x,a,z+.2,w,.06,.03,'#648293');}
function sign(text,x,y,z,width,color='#fff0cc'){const cell=width/(text.length*4-1);for(let a=0;a<text.length;a++){const g=glyphs[text[a]];if(!g)continue;g.forEach((row,r)=>[...row].forEach((on,c)=>{if(on==='1')box(x+(a*4+c)*cell,y,z+(4-r)*cell,cell*.85,.15,cell*.85,color,night);}));}}
function lamp(x,y,z){box(x,y,z,.5,.3,.7,'#394e52');box(x+.1,y+.33,z+.12,.3,.12,.38,warm,night);}
box(0,0,-.6,W,D,.6,['#7e946e','#627760','#526653']);
slab(0,D-2.2,W,2.2);
if(id==='house'){
 slab(1,8,5,6);box(1,2,.3,11,9,5.2,stone);box(8.5,3,0,5,8,3.4,wood);box(.6,1.5,5.5,11.8,9.8,.65,roof);box(8.2,2.7,3.5,5.6,8.6,.45,roof);
 window(2,11.04,1.6,4.5,2.8);door(7,11.04,.3,1.5,3.8);sideWindow(12.03,4,1.6,4.8,2.8);window(3,1.7,1.8,4.7,2.5);
 for(let x=8.8;x<13;x+=.7)box(x,11.1,.2,.18,.25,3.3,'#a58160');
 solar(2.2,3,6.2,5.8,3.8);garden(.6,12,1.6,2);garden(9,12,5,2);for(let x of [9.8,11,12.2])box(x,12.7,1.2,.35,.35,.24,'#dfbf68');tree(13.5,1.5,.6);lamp(8.6,11.3,3.8);box(2,14,.1,.3,.7,1.1,'#566566');
}else if(id==='aptS'){
 slab(2,3,28,26);box(4,4,.3,23,21,20,brick);box(3.5,3.5,20.3,24,22,.8,stone);box(13.5,7,.4,4.7,19,22.5,['#b1b7ae','#8a9b95','#708a86']);
 for(let floor=0;floor<3;floor++){let z=1.5+floor*6.4;for(let x of [5.2,19]){window(x,25.05,z+1,6,3.4);box(x-.5,24.9,z,7,3.4,.45,stone);box(x-.5,28,z+.5,7,.18,1.45,'#6b7b75');for(let a=x-.3;a<x+6;a+=.7)box(a,28,z+.5,.13,.15,1.45,'#9aa89c');}for(let y of [6,13,20])sideWindow(27.05,y,z+1,3.6,3.2);for(let x of [5.3,19])window(x,3.7,z+1,5.5,3.2);window(14.1,26.05,z+.6,3.5,4.3);}
 door(14.6,26.3,.4,2.4,4);box(13,26.1,4.5,5.7,2,.45,roof);solar(6,6,21.2,6,10);solar(20,6,21.2,5,10);garden(3,29,8,1.5);garden(20,29,8,1.5);tree(2,9,.9);tree(29,8,1);box(16,11,23,2,4,.5,roof);
}else if(id==='bakery'){
 slab(0,9,16,7);box(1,2,.3,13,9.8,6.5,brick);box(.7,1.7,6.8,13.6,10.4,.6,stone);box(1,9,5.6,13,2.8,1.2,['#c39b55','#b8904e','#927142']);sign('GRUMBIES',2,11.85,5.9,10.7);
 window(2,11.85,1,7.3,3.9);door(10.1,11.85,.3,2.2,4.5);box(1,11.5,4.9,13,2,.28,['#eee1be','#d6c7a4','#bcac90']);for(let x=1.3;x<14;x+=1.3)box(x,11.5,5.2,.55,2,.05,'#b78a4c');
 box(2.4,12.2,.5,6.4,.5,1,'#b28a60');for(let x=2.8;x<8;x+=1.2)box(x,12.3,1.55,.8,.25,.4,'#dfb05c');sideWindow(14.05,4,1.7,4.7,2.8);box(4,4,7.4,4,4,.3,roof);box(5,5,7.7,2,2,.7,'#84918c');garden(.3,14,2.7,1.2);box(11,14,.4,2,1,.4,wood);lamp(12.7,11.9,4.3);
}else if(id==='grocery'){
 slab(0,10,16,6);box(1,1,.3,13.4,10.8,6.2,stone);box(.7,.7,5.5,14,11.4,1.6,['#5a8064','#4f785c','#40624d']);sign('SPROUT',2.5,12.15,5.9,9.5);window(2,11.85,1,7.2,3.8);door(10,11.85,.3,2.3,4.5);sideWindow(14.45,3,1,6.5,3.8);box(1,11.7,4.9,13.4,1.7,.35,['#d4d8bf','#c0c7aa','#9fae94']);
 for(let i=0;i<3;i++){box(2+i*2.25,13,.3,1.9,1.3,1.3,wood);for(let x=0;x<3;x++)for(let y=0;y<2;y++)box(2.2+i*2.25+x*.5,13.15+y*.5,1.6,.4,.4,.35,['#b8bd60','#b76149','#e0b96a'][i]);}solar(3,2,7.15,7,5);garden(12.5,13,2,2);box(2,2,7.2,2,2,.6,'#8d9d91');lamp(12.9,11.9,4.2);
}else if(id==='clinic'){
 slab(0,9,16,7);box(1,2,.3,13,10,6.4,stone);box(1,2,6.7,13,10,.5,['#dae1da','#b6c7c2','#9cafac']);box(1,8,4.6,13,4.4,.45,['#74a6a9','#5c9299','#457781']);window(2,12.05,1.2,4,2.6);door(7.4,12.05,.3,2.3,4);window(10.6,12.05,1.2,2.4,2.6);sideWindow(14.05,4,1.5,4.5,3.1);
 box(2.2,12.12,5.3,1.9,.2,.55,'#6d9b9b');box(2.9,12.12,4.65,.55,.2,1.9,'#6d9b9b');sign('CLINIC',5.2,12.15,5.45,6.8,'#527b7e');box(7.1,12.2,.1,3,3.2,.2,'#dce2d6');garden(.6,14,5.5,1.4);garden(11,14,4,1.4);solar(3,3,7.3,5,3.5);box(10,3,7.2,3,3,1.2,roof);for(let y=3;y<6;y+=.45)box(13.1,y,7.2,.1,.18,1.2,'#a7b6ad');lamp(10,12.1,3.7);box(13.8,14,.3,1.2,.65,3.3,['#74a6a9','#5c9299','#457781']);box(13.97,14.68,2.1,.86,.1,.28,'#e9eddf',night);box(14.26,14.68,1.8,.28,.1,.86,'#e9eddf',night);
}else if(id==='school'){
 slab(2,4,44,40);box(5,6,.3,37,12,9,brick);box(5,18,.3,12,21,7.4,stone);box(30,18,.3,12,21,7.4,stone);box(4.5,5.5,9.3,38,13,.7,roof);box(4.5,18,7.7,13,21.5,.6,roof);box(29.5,18,7.7,13,21.5,.6,roof);
 for(let x=7;x<40;x+=5.4){window(x,18.05,2,3.6,4.5);window(x,5.7,2,3.6,4.5);}for(let y=21;y<36;y+=5.3){sideWindow(42.05,y,1.8,3.4,3.8);sideWindow(17.05,y,1.8,3.4,3.8);}for(let x of [6.5,32]){window(x,39.05,1.8,8.4,3.7);}
 box(16.5,20,6,14,4,.45,['#d8b369','#b69656','#9a7e4b']);for(let x of [17,29])box(x,23,.3,.4,.4,5.7,'#78877b');slab(21,18,5,26);garden(19,28,3,9);garden(27,28,2,9);tree(23.6,31,1.3);tree(3,22,1.1);tree(44,23,1.1);tree(7,42,.9);tree(39,43,.9);
 solar(8,8,10.1,12,7);solar(27,8,10.1,12,7);solar(7,22,8.5,7,12);solar(33,22,8.5,7,12);box(19,17.9,7.5,10,.5,2.1,['#c4ab75','#bda273','#a68b62']);sign('SCHOOL',19.8,18.5,7.9,8.4);for(let x of [20,26]){box(x,39,.4,3,1,.6,wood);}box(45,8,0,.2,.2,12,'#bfc7bb');box(45,8,9,.2,3,2,'#567e9c');
}
// Back-of-house details are designed as real geometry, visible in rear rotations.
if(['bakery','grocery','clinic'].includes(id)){
 const backY=id==='grocery'?.72:1.72;
 box(10.5,backY,.3,1.7,.2,3.1,'#687a73');
 box(11.8,backY-.14,1.5,.12,.12,.35,'#d0cbb2');
 window(3,backY-.1,2.4,3.4,1.6);
 for(let z=1;z<3.2;z+=.4)box(7.3,backY-.1,z,1.7,.15,.12,'#61726c');
 box(.8,2,.3,.2,.25,5.5,'#71877e');
 box(12.8,2,.3,.2,.25,5.5,'#71877e');
 box(10,1,.2,2,1,.4,'#a3ad99');
}
if(id==='aptS'){
 for(let floor=0;floor<3;floor++)for(let y of [7,15,21])sideWindow(3.7,y,2.4+floor*6.4,3.4,3);
 box(3.8,4,.3,.3,.3,19.6,'#756b5e');box(26.8,4,.3,.3,.3,19.6,'#756b5e');
}
return {faces,W,D,item};
}
function rgb(hex){return [1,3,5].map(n=>parseInt(hex.slice(n,n+2),16));}
function render(id,turn=0,night=false,size=192){
 const model=mesh(id,night),out=new Uint8ClampedArray(size*size*4),depth=new Float32Array(size*size);depth.fill(-Infinity);
 const scale=Math.min(3.5,126/(model.W+model.D)*2),cx=size/2,cy=size*.73;
 const rotate=([x,y,z])=>{x-=model.W/2;y-=model.D/2;return [[x,y,z],[-y,x,z],[-x,-y,z],[y,-x,z]][turn%4];};
 const project=v=>{const [x,y,z]=rotate(v);return {x:cx+(x-y)*scale,y:cy+(x+y)*scale*.5-z*scale,d:x+y+z};};
 for(const f of model.faces){const vertices=f.v.map(project);const a3=rotate(f.v[0]),b3=rotate(f.v[1]),c3=rotate(f.v[2]);const u=b3.map((v,i)=>v-a3[i]),v=c3.map((p,i)=>p-a3[i]);const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const len=Math.hypot(...normal);let light=.82+Math.max(0,(normal[0]*-.3+normal[1]*-.55+normal[2]*.8)/len)*.23;const ink=rgb(f.c).map((c,i)=>Math.min(255,Math.round(c*light*(night&&!f.emissive?[.49,.58,.72][i]:1))));
 for(let k=1;k<vertices.length-1;k++){const [a,b,c]=[vertices[0],vertices[k],vertices[k+1]],den=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.abs(den)<.001)continue;
 for(let y=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y)));y<=Math.min(size-1,Math.ceil(Math.max(a.y,b.y,c.y)));y++)for(let x=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x)));x<=Math.min(size-1,Math.ceil(Math.max(a.x,b.x,c.x)));x++){
 const u=((b.y-c.y)*(x+.5-c.x)+(c.x-b.x)*(y+.5-c.y))/den,v=((c.y-a.y)*(x+.5-c.x)+(a.x-c.x)*(y+.5-c.y))/den,w=1-u-v;if(Math.min(u,v,w)<-1e-6)continue;const d=u*a.d+v*b.d+w*c.d,at=y*size+x;if(d<depth[at])continue;depth[at]=d;out[at*4]=ink[0];out[at*4+1]=ink[1];out[at*4+2]=ink[2];out[at*4+3]=255;
 }
 }}return {data:out,width:size,height:size};
}
root.BanksiaConcepts={catalog,render,mesh};
})(typeof window==='undefined'?globalThis:window);
