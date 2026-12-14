// Bit-Burbs equipment studies. Original pixel artwork. No game hooks.
// Coordinates are whole pixels. The official officer frame uses 3 x 3
// pixels here, keeping the same world height while allowing finer props.
const BBDeviceStudy=(()=>{
'use strict';
const palette={
  k:'0c101b',n:'161d2b',d:'232c3d',p:'313f52',m:'465569',e:'60738b',h:'91a4b8',w:'e6fbff',
  o:'102143',b:'193b68',c:'19639c',u:'2a9ddd',f:'71ddf3',i:'c5f8ff',
  a:'127369',g:'5ef2ba',v:'a5ffd9',r:'eb6057',q:'3573ab',
  K:'201c2c',B:'23354c',F:'32566f',D:'2b465e',T:'bce3ff',H:'678294',
  M:'ad6f47',S:'d88a51',L:'f0ad71',X:'744c3a',E:'241c30',N:'142039'
};
function canvas(width,height){
 const el=document.createElement('canvas');el.width=width;el.height=height;
 const g=el.getContext('2d');g.imageSmoothingEnabled=false;
 const rect=(x,y,w,h,c)=>{
   if(!palette[c]||x<0||y<0||x+w>width||y+h>height)throw Error('Invalid span '+[x,y,w,h,c]);
   g.fillStyle='#'+palette[c];g.fillRect(x,y,w,h);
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
  // Deep rubber lens surround, a horizontal barrel and a canted handgrip.
  stamp(1,0,[
   '.....kkkkkk.............',
   '.....khempk.............',
   '..kkkkddnnkkkkkkkkkkk...',
   '.kheeeeeeeeeemknppppkk..',
   'kmppppppppppppkdemmmnnk.',
   'kdnkkkdnnnnnddknpkkkpnk.',
   'kdkvgakdddddndkkkbuubknk',
   'kdkggakdpdmdmdknofwiubnk',
   'kdnkkkdndndndnknbuucbonk',
   'knndddnnnnnnnnkdoccboonk',
   '.knnnnkkkkkkkkknnooonnk.',
   '..kkpdk..kk....kpppnnk..',
   '..kmdnk..kk.....kkkkk...',
   '..kpdnkkkk..............',
   '.kmpdnk.................',
   '.kpnnnk.................',
   '.kdpdnk.................',
   'kmpnnk..................',
   'kdpdnk..................',
   'knnnnk..................',
   '.kkkk...................'
  ]);
 }else if(type===1){
  // Stacked apertures and a sun hood.
  stamp(1,0,[
   '..........kkkkkkkkkk....',
   '....kkkkkkheeeeeeepkk...',
   '...kheeempppppppppknkk..',
   '..kmpdddnnnnnnnnddemnnk.',
   '..kddnnndppppppdnknkknk.',
   '..kgnkkndkdddkdnknufubnk',
   '..kgnkkndpppppdnknicbonk',
   '..kdnkkndkdddkdnkncboonk',
   '..kdnnnndpppppdndkdkdnk.',
   '..knpppppppppppdnkdddnk.',
   '...knnnnnnnnnnknknfiubnk',
   '....kkkkpdnkkkkkknucbonk',
   '......kmddnk..k.kocboonk',
   '......kpnnnk..k.knnkknk.',
   '.....kmpdnkkkkk..kkkkk..',
   '.....kdnnnk.............',
   '....kmpddnk.............',
   '....kdnndnk.............',
   '....kdppdnk.............',
   '....knnnnnk.............',
   '.....kkkkk..............'
  ]);
 }else{
  // Short body, wraparound dark glass and a mint side readout.
  stamp(1,1,[
   '...........kkkkkk.......',
   '.....kkkkkkmeemnk.......',
   '....kheeeeeemmeekkkk....',
   '...kmppppppdddddkmmnk...',
   '..kmdkkkkkkkppdknbbcnk..',
   '..kpnkvagvgkndnkoifuknk.',
   '..kdnkggaggkndnkofucknk.',
   '..kdnkkkkkkkndnkoqcbonk.',
   '..knnnddddnnnnnkobboonk.',
   '...kpppppppppddkknoonk..',
   '....kkkkpnnkkkkdkkkkk...',
   '......kepdnk..kk........',
   '......kdnnnk..k.........',
   '.....kmpddnkkk..........',
   '.....kdnnnk.............',
   '....kmpddnk.............',
   '....knnnnnk.............',
   '.....kkkkk..............'
  ]);
 }
 return el;
}
function tablet(type){
 const {el,stamp}=canvas(26,24);
 // The back is facing out. A few cool pixels on the inward edge
 // suggest the screen without showing the interface.
 if(type===0){
  stamp(0,0,[
   '........kkkk..............',
   '.......kmhhkkkk...........',
   '......kkmdphhhkkkk........',
   '......khmkkkkpheekkk......',
   '......khmkuhkddppeeekk....',
   '.....kfkmkbokddddpppmk....',
   '.....kfkmkkkkdddddddnk....',
   '.....kfkmdddddddddddnk....',
   '....kukmddddddddddddpk....',
   '....kukmddddddddddddpk....',
   '....kukmdddddddddddpk.....',
   '...kckmddddddddddddnk.....',
   '...kckmddddddddddddnk.....',
   '...kckmddddddddddnnk......',
   '..kbkmddddddddddnnnk......',
   '..kbkmddddddddnnnnnk......',
   '..kkmdddddddnnnnnnk.......',
   '..kkmnddddnnnnnnnnk.......',
   '...kknnnmnmnmnnnnnk.......',
   '.....kkknnnnnnnnnk........',
   '........kkknnnnnpk........',
   '...........kkkkkk.........',
  ]);
 }else if(type===1){
  stamp(0,0,[
   '..........kkkk............',
   '.........kmhhkkkk.........',
   '........khkmpphhkkk.......',
   '........khkmkkkpeeekk.....',
   '........kfokkuhkdppnk.....',
   '.......kfokmkbkkddnk......',
   '.......kfokmddddddnk......',
   '......kuokmddddddpk.......',
   '......kuokmddddddpk.......',
   '......kuokeddddddpk.......',
   '.....kcoknddddddpk........',
   '.....kcokeddddddnk........',
   '....kcokmddddddnk.........',
   '....kbokmddddddnk.........',
   '....kbokmddddddnk.........',
   '...kkokmdddddnnk..........',
   '...kkokmdddnnnnk..........',
   '...kkkmddnnnnpk...........',
   '.....kknnnnnnpk...........',
   '.......kkknnnk............',
   '..........kkk.............'
  ]);
 }else{
  stamp(0,2,[
   '......kkkk................',
   '.....kmnnnkkkk............',
   '....kkmnppphhhkkkk........',
   '....khkmkkkpppheekkkk.....',
   '....khmpkufkpnnnddeemkkk..',
   '...kfkepkbokpmeekkdddnmmk.',
   '...kfkmpkkkdknpeekkdddnnk.',
   '..kukmpppdddknppkknddddnk.',
   '..kukmpddddknpppknddmmdk..',
   '..kukmdddddknpppknddmdpk..',
   '..kckmdddddknppkndddmdpk..',
   '.kkkmdddddknpppknddmdpk...',
   '.knmmnddddknnddknddddpk...',
   '..knnnnndddkkkkndddnnnk...',
   '...kkkkknnnndddddddnmk....',
   '........kkkknnnnddmmpk....',
   '............kkkknnnnnk....',
   '................kkkkk.....'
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
   // Far thumb, visible behind the screen edge.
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
   // A rolled sleeve and the far hand steady the back of the unit.
   stamp(33,33,[
    '..........KKKK...',
    '.........KLSSSK..',
    '.........KSSMMK..',
    '.........KSSMXK..',
    '.......KKKMMXK...',
    '.....KKDDDBKK....',
    'KKKKKFFDDDBK.....',
    'DFFFFDDDBBK......',
    'DDDDDDDBBK.......',
    'BBBBBBBKK........',
    'KKKKKKK..........'
   ]);
   g.drawImage(radar(type),[45,43,43][type],[24,24,26][type]);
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
   stamp(29,36,[
    '...................KKKK...',
    '.................KKLSSSK..',
    '................KSSSSMMK..',
    '...............KMSSSLLSK..',
    '..............KMMSSSSMMK..',
    '.............KSSMSSSSSSK..',
    '............KSSSMMXXMMK...',
    '..........KKMSSMMKKKKK....',
    '........KKFDSMMMK.........',
    '......KKHFFDBXXK..........',
    '....KKHHFFFDKKK...........',
    '...KHFFFFFDBK.............',
    '..KDFFFFFDBK..............',
    '.KDDFFFDBBK...............',
    '.KDDDDDBBK................',
    '..KBBBBKK.................',
    '...KKKK...................'
   ]);
 }
 return el;
}
return {radar,tablet,held};
})();
