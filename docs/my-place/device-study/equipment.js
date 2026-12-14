// Bit-Burbs equipment studies. Original pixel artwork. No game hooks.
// Coordinates are whole pixels. The official officer frame uses 3 x 3
// pixels here, keeping the same world height while allowing finer props.
const BBDeviceStudy=(()=>{
'use strict';
const palette={
  k:'0c101b',n:'161d2b',d:'232c3d',p:'313f52',m:'465569',e:'60738b',h:'91a4b8',
  o:'102143',b:'193b68',c:'19639c',u:'2a9ddd',f:'71ddf3',i:'c5f8ff',
  g:'5ef2ba',y:'ffcd69',
  K:'201c2c',B:'23354c',F:'32566f',D:'2b465e',T:'bce3ff',H:'678294',
  M:'ad6f47',S:'d88a51',L:'f0ad71',X:'744c3a',E:'241c30',N:'142039'
};
function canvas(width,height,colors=palette){
 const el=document.createElement('canvas');el.width=width;el.height=height;
 const g=el.getContext('2d');g.imageSmoothingEnabled=false;
 const rect=(x,y,w,h,c)=>{
   if(!colors[c]||x<0||y<0||x+w>width||y+h>height)throw Error('Invalid span '+[x,y,w,h,c]);
   g.fillStyle='#'+colors[c];g.fillRect(x,y,w,h);
 };
 const dot=(x,y,c)=>rect(x,y,1,1,c);
 function stamp(x,y,rows){
  rows.forEach((s,j)=>[...s].forEach((c,i)=>{if(c!=='.')dot(x+i,y+j,c)}));
 }
 return {el,g,rect,dot,stamp};
}
function radar(type){
 const {el,stamp}=canvas(26,22);
 if(type===0){
  // Pocket speed meter. The front glass sits inside the rubber bumper.
  stamp(2,4,[
   '...kkkkkkkkkkkkkkkk...',
   '..khhhheeeemeeemmmkk..',
   '.kepppppppppppnppmmkk.',
   'kmddddddddddddkpnnnnnk',
   'kpkknnnnnnnkkdkknbbnnk',
   'kdkngggngggknknbifubnk',
   'kdkngnnngngknknficconk',
   'kdkngggngngknknuccbonk',
   'kdknnngngngknknbbboonk',
   'kdkngggngggknkknooonnk',
   'knkknnnnnnnkkdkpnnnnnk',
   'knndddddddddnndkppppk.',
   '.knnppnnppnnnnnnnnnk..',
   '..kkkkkkkkkkkkkkkkk...'
  ]);
 }else if(type===1){
  // Two recessed sensors beside a ribbed thumb pad.
  stamp(3,3,[
   '...kkkkkkkkkkkkkk...',
   '..kheeeemmknpmmmpk..',
   '.kmpmmmmppkmpppppmk.',
   'kdnkkkkkkdknnkkkknnk',
   'kdknnnngkdknbfuubknk',
   'kdknngngkdknuiucookk',
   'kdkgngngkdknbccbookk',
   'kdnkkkkkndkknbookknk',
   'kdddddddddkppnnnnpnk',
   'kdnmpmpmdnknnkkkknnk',
   'kdnmpmpmdnknbfuubknk',
   'kdnmpmpmdnknuiubookk',
   'kdnmpmpmdnknbccbookk',
   'knndddddnnkknbookknk',
   '.knnnnnnnnnppnnnnpk.',
   '..kkkkkkkkkkkkkkkk..'
  ]);
 }else{
  // Upright, palm-sized reader with amber digits.
  stamp(5,1,[
   '...kkkkkkkkkk...',
   '..kheeeempppmk..',
   '.kmpddddddpkemk.',
   'kmdnkkkkkknknnnk',
   'kpdkepepepkniubk',
   'kpdkdpdpdpknubok',
   'kddnkkkkkknkbook',
   'knkkkkkkkkkkknnk',
   'knkyyykyyyknkdmk',
   'knkykkkkkyknkddk',
   'knkyyykyyyknkdnk',
   'knkykykykkknkdnk',
   'knkyyykyyyknkdnk',
   'knkkkkkkkkknkdnk',
   'knddddddddnkdnnk',
   'kndmmndmmnnkdnnk',
   '.knnnnnnnnnnnnk.',
   '..kkkkkkkkkkkk..'
  ]);
 }
 return el;
}
function tablet(type){
 // Only the rubber shell, back and camera are visible. Give the case
 // a neutral graphite ramp, independent of the lights on the meters.
 const {el,stamp}=canvas(26,24,{
  k:'101010',n:'1b1b1b',d:'262626',p:'343434',m:'484848',e:'606060',h:'959595'
 });
 if(type===0){
  stamp(2,0,[
   '......kkkk...........',
   '.....kmheeekk........',
   '.....knepppeeeekkk...',
   '.....knmkkkppppeeekk.',
   '....kndmkhkddddppppnk',
   '....kndmkkkddddddddnk',
   '....kndpdddddddddddnk',
   '...kndpddddddddddddnk',
   '...kndpdddddddddddnk.',
   '...kndpdddddddddddnk.',
   '..kndpddddddddddddnk.',
   '..kndpdddddddddddnk..',
   '..kndpddddddddddnnk..',
   '.kndpddddddddddnnnk..',
   '.kndpddddddddnnnnk...',
   '.kndpdddddddnnnnnk...',
   'kndpddddddnnnnnnnk...',
   'knnpdddddnnnnnnnk....',
   '.knnnmnmnmnnnnnnk....',
   '...kkknnnnnnnnnnk....',
   '......kkknnnnnnk.....',
   '.........kkkkkk......'
  ]);
 }else if(type===1){
  stamp(3,0,[
   '.......kkkk.........',
   '......kmhheekk......',
   '......knpppmeekk....',
   '.....knpkkkpppmmkk..',
   '.....knpkhkdddddnk..',
   '....knppkkkdddddnk..',
   '....kmpdddddddddnk..',
   '...kndpdddddddddnk..',
   '...kmpdddddddddnk...',
   '..kndpdddddddddnk...',
   '..knpdddddddddnk....',
   '..knpdddddddddnk....',
   '.kndpddddddddnk.....',
   '.knpdddddddddnk.....',
   'kndpddddddddnk......',
   'knpddddddnnnnk......',
   'knpdddddnnnnk.......',
   '.knnnnndnnnnk.......',
   '...kknnnnnnk........',
   '.....kknnnnk........',
   '.......kkkk.........'
  ]);
 }else{
  stamp(1,2,[
   '.....kkkk...............',
   '....knnmhkkkk...........',
   '....knpppeeeekkkk.......',
   '....knpkkkpppeeeekkkk...',
   '...knppkhkppnnnddpmnnkk.',
   '...knppkkkpnmeekknnnnmnk',
   '...knpddddknpppmknddddnk',
   '..kndpddddknpppmknddddnk',
   '..knpddddknpppmknddddnk.',
   '..knpddddknpppmknddddnk.',
   '.kndpddddknpppmknddddnk.',
   '.knpddddknpppmknddddnk..',
   '.knmndddknnnnmknddddnk..',
   '.knnndddnkkkkknddddnnk..',
   '.kkkkdnndddddddddnnnk...',
   '.....kkkknnnddddnnmnk...',
   '.........kkkknnnnnnnk...',
   '.............kkkkkkk....'
  ]);
 }
 return el;
}
// Every hand and sleeve is confined to this fitting layer. The item
// exports above stay transparent, with no baked-in fingers or shadows.
function held(kind,type,face='right'){
 const {el,g,rect,stamp}=canvas(78,72);
 const reading=kind==='tablet';
 if(face==='left'){
   g.translate(el.width,0);g.scale(-1,1);
 }
 g.drawImage(BBPlace.streetFrame('officer','right',3,false),0,0,48,72);
 // Erase the walking arm. Keep the original hat, boots and shadow.
 rect(21,39,12,9,'F');rect(21,45,15,3,'T');
 rect(21,48,12,6,'B');rect(18,51,3,3,'K');
 if(reading){
   rect(33,27,3,3,'S');rect(32,30,3,3,'E');
   rect(39,21,9,2,'N');
   // Far thumb, visible behind the case.
   stamp(33,39,[
    '.........KKK..',
    '........KLSSK.',
    '.......KMSLLSK',
    'KKKKKKKMMSMMK.',
    'FFDDBBKMSSMK..',
    'DDBBBBKMMXK...',
    'BBKKKKKKKK....'
   ]);
   g.drawImage(tablet(type),[42,41,43][type],[30,30,31][type]);
 }else{
   // Cup the far lower corner with the other hand.
   stamp(33,39,[
    '......................KKKKK..',
    '.....................KKSLSSK.',
    '...................KKSSMSMMK.',
    '..KKKKKKKKKKKKKKKKKSSSMMSMK..',
    'DFFFFFFFDDDBBMMSSSSMMMMMXK...',
    'DDDDDDDBBBBKKXXXXXXKKKKKK....',
    'KKKKKKKKKKK..KKKKKK..........'
   ]);
   g.drawImage(radar(type),[42,41,40][type],[24,23,23][type]);
 }
 // Shoulder and upper arm.
 stamp(19,39,[
   '..KKKKKKKKK......',
   '.KHHHFFFFFDK.....',
   '.KHHHFFFFFDDKK...',
   '.KFFFFFFFFFFDDK..',
   '.KDFFFFFFFFDDDBK.',
   '.KDFFFFFFDDDTTTK.',
   '.KDDFFFDDTTTTTDK.',
   '..KDDDTTTTTDDDDK.',
   '..KKTTTTDDDDDBBK.',
   '....KKDDDDDBBBBK.',
   '......KKBBBBBBBK.',
   '........KKKKKKK..'
 ]);
 if(reading){
   stamp(29,44,[
    '...............KKKK......',
    '..............KLSSSK.....',
    '............KKMSSMMK.....',
    '...........KSSSSSMMKKK...',
    '....KKKKKKKSSSSSSSLLLSK..',
    '...KHHFFFDSMMMMSSSSSMK...',
    '..KDFFFFFDSMMMMMMMSSSK...',
    '.KDDFFFFFDBKXXXXMMMSK....',
    '.KDDDDDDDBBKKKKKKKKK.....',
    '..KBBBBBBKK..............',
    '...KKKKKK................'
   ]);
 }else{
   // The near palm is flat under the body, with the thumb at its edge.
   stamp(29,36,[
    '..............KKK............',
    '.............KSLMK...........',
    '.............KSSMK...........',
    '.............KMSSK...........',
    '.............KMSSSKKKKK......',
    '............KMMSSSLSSLKKKK...',
    '...........KSMSSSSSSMSLSSSK..',
    '..........KSSSSSMMMMMSSSMK...',
    '........KKMSSMMXXXXXMMMMK....',
    '......KKHFDXMMKKKKKKKKK......',
    '....KKHHFFDBKK...............',
    '...KHFFFFFDBK................',
    '..KDFFFFFDBK.................',
    '.KDDFFFDBBK..................',
    '.KDDDDDBBK...................',
    '..KBBBBKK....................',
    '...KKKK......................'
   ]);
 }
 return el;
}
return {radar,tablet,held};
})();
