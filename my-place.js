window.BBPlace=(()=>{
// Single black starter shoe in every pose.
const walkTicks=12, tickMs=80;
const soleInk='#000000';
// The same trainer viewed from the side and end-on. Keep the heel directly
// beneath the shin and the complete outsole flat throughout contact.
const shoeShape=['!!!!','!!!!'];
const shoeEnd=['!!!!','.!!!'];
const shoeX=[3,2,1,0,-1,-2,-3,-3,-2,-1,1,2];
const lift= [0,0,0,0, 0, 0, 0, 1, 1,1,1,1];
// Soften the knees as the new foot takes weight. The body never
// stretches above its standing height to clear the passing shoe.
const rise= [-1,-1,0,0,0,0,-1,-1,0,0,0,0];
const arms= [-3,-3,-2,0,1,2,3,3,2,0,-1,-2];
// A stepping leg, swinging leg and hip line for each phase of one step.
const trouserLines=[
 ['......khpppk','.....kffkkssk','....kffk..kssk'],
 ['......khpppk','.....kffkkssk','.........kssk'],
 ['......khpppk','......kffpsk','.....kffkssk','........kssk'],
 ['......khpppk','......khpppk','......kffsk','.......kssk'],
 ['......khpppk','......kssffk','......ksskffk','......kssk'],
 ['......khpppk','.....ksskffk','.....ksskkffk','.....kssk']
];
const phaseShift=[0,7,3,10,5];
function dressResident(actor,id,art){
 const {name,torso}=actor;

 const colors={...actor.colors,'!':soleInk};
 const {leg:[hip,shin,shade],sleeve,outline:k,compact}=art;
 const height=torso.length+5;
 const list=Array.from({length:walkTicks},(_,n)=>n);
 function frame(view,n=0){
  const side=view==='right', rear=view==='up', still=view==='idle'||view==='blink';
  const base=side?art.side:rear?art.rear:view==='blink'?art.blink:torso;
  const h=height+(side?rise[n]:0);
  const grid=Array.from({length:h},()=>Array(16).fill('.'));
  const put=(x,y,s)=>{for(const ch of s){if(ch!=='.')grid[y][x]=ch;x++}};
  const shoe=(x,y,mirror,far)=>{
   (side?shoeShape:shoeEnd).forEach((row,j)=>{
    const ink=row;
    put(x,y+j,mirror?[...ink].reverse().join(''):ink);
   });
  };
  const other=(n+6)%walkTicks;
  const swing=still?0:arms[n];
  if(side){
   // Draw the far arm behind the body. The near arm moves against the near leg.
   const y=base.length-1;
   if(swing<0){
    const edge=swing===-3?13:12
    put(10,y-2,sleeve[2]+k);put(11,y-1,sleeve[2].repeat(edge-11)+k)
    put(edge-2,y,'ms'+k)
   }
   base.forEach((r,j)=>put(0,j,r))
   const dx=Math.round(swing*0.75)
   const elbow=7+Math.round(dx/2)
   put(6,y-2,k+sleeve[0]+sleeve[1]+sleeve[2])
   put(elbow-1,y-1,k+sleeve[1]+sleeve[2])
   if(dx===-2)put(4,y-1,k+sleeve[2]);put(6+dx,y,k+'ms'+k)
   // A shared set of trouser and ankle lines controls both profiles.
   const trousers=trouserLines[n%6];
   const fabric={k,h:hip,p:art.shorts?hip:shin,s:shin,f:shade};
   for(const [j,row] of trousers.entries()){
    put(0,base.length+j,row.replace(/[khpfs]/g,ch=>fabric[ch]));
   }
   // Every weight-bearing shoe advances exactly one pixel back per pose.
   const stamp=a=>shoe(7+shoeX[a],h-2-lift[a],false,(a>=6)!==(n>=6));
   const support=n%6;
   const free=support+6;
   stamp(free);
   if(n<6&&support>=2&&support<=4)put(10-support,h-3,k+shin+shin+k);
   stamp(support);
   if(Math.abs(dx)<2){put(6+dx,y,k+sleeve[1]+sleeve[2]+k);put(6+dx,y+1,k+'ms'+k);}
  }else{
   base.forEach((r,y)=>put(0,y,r));
   // Left and right have the same track width on both approaches.
   const belt=base.length-1;
   const frontLeft=rear?other:n;
   const skin=rear?'m':'s';
   for(let foot=0;foot<2;foot++){
    const x=foot?8:4,a=foot?(frontLeft+6)%walkTicks:frontLeft;
    const raised=still?0:lift[a];
    const y=h-2-raised;
    for(let line=belt+1;line<y;line++){
     const lower=art.shorts&&line>belt+1
     const ink=art.shorts&&!lower?hip:shin
     put(x,line,k+(foot?(lower?'m':shade)+ink:ink+(lower?'m':shade))+k)
    }
    shoe(x,y,foot===0,raised>0);
   }
   if(!still&&Math.abs(swing)>0){
    const left=(swing>0)!==rear;
    const near=compact?4:3;
    const mag=Math.abs(swing)>1?1:0;
    const x=left?near+mag:14-near-mag;
    const trail=left?14-near:near;
    put(x,belt-1,left?('m'+skin):(skin+'m'));
    if(mag)put(x,belt-2,left?sleeve[2]+sleeve[1]:sleeve[1]+sleeve[2]);
    put(trail,belt-1,left?sleeve[2]+k:k+sleeve[2]);
    if(mag&&compact)put(x,belt,left?k+'m':'m'+k);
    if(!compact&&mag)put(x,belt,left?k+sleeve[2]:sleeve[2]+k);
   }
  }
  return grid.map(line=>line.join(''));
 }
 return {name,colors,idle:frame('idle'),blink:frame('blink'),walk:list.map(t=>frame('right',t)),down:list.map(t=>frame('down',t)),up:list.map(t=>frame('up',t))};
}
// The heel line is fixed at the supplied ground coordinate.
function drawResident(ctx, actor, x, y, pose, phase=0, scale=1) {
 const side=pose==='left'||pose==='right';
 const frame=side ? actor.walk[phase%walkTicks] :
       pose==='down'||pose==='up' ? actor[pose][phase%walkTicks] : actor[pose];
 const left=Math.round(x)-8*scale,top=Math.round(y)-frame.length*scale;
 frame.forEach((line,row)=>{
   for(let col=0;col<16;col++){
     const code=line[col];
     if(code==='.')continue;
     ctx.fillStyle=actor.colors[code];
     ctx.fillRect(left+(pose==='left'?15-col:col)*scale, top+row*scale,scale,scale);
   }
 });
}
function spriteShadow(ctx,x,y,size=1,tint='#14203238') {
 ctx.fillStyle=tint;
 ctx.fillRect(x-6*size,y-size,12*size,2*size);
 ctx.fillRect(x-7*size,y,1*size,1*size);
 ctx.fillRect(x+6*size,y,1*size,1*size);
}
const options={
 skin:['Porcelain','Peach','Sand','Tan','Caramel','Umber','Deep brown','Espresso'],
 hair:['Swept','Ponytail','Curls','Bob','Crop','Long','Top knot','Shaved'],
 colour:['Jet black','Soft black','Espresso','Dark brown','Chocolate','Walnut','Chestnut','Light brown','Ash brown','Dark blonde','Honey','Sandy blonde','Golden blonde','Pale blonde','Strawberry','Copper','Auburn','Steel grey','Silver','White'],
 eyes:['Dark','Brown','Hazel','Green','Blue','Grey'],
 face:['Clear','Freckles','Blush','Stubble','Moustache'],
 top:['Plain tee'],fabric:['White'],pants:['Jeans'],denim:['Blue']
}
const swatches={
 skin:['ffe1c4','ffc196','efac72','d88a51','bd6e42','995033','723c2b','512a24'],
 colour:['211e24','303047','392521','503328','654032','7d5137','8d4932','a77652','837163','a58a60','c99348','ceaf7c','e5bd63','eed799','dc996c','b95e32','79362b','686972','b0b1b4','f0ebe2'],
 eyes:['241c30','693621','80602e','30654f','325b87','54616a'],
 fabric:['fffdf2'],denim:['3877bb']
}
function preset(i){return {...Object.fromEntries(Object.keys(options).map(k=>[k,0])),hair:i?0:1,colour:i?6:1,skin:i?3:1}}
function tint(c,v){
 const rgb=c.match(/../g).map(x=>parseInt(x,16))
 return '#'+rgb.map((x,i)=>Math.min(255,Math.round(v>0?x+(255-x)*v:x*(1+v)+[19,16,35][i]*-v)).toString(16).padStart(2,'0')).join('')
}

function person(p){
 const col=(k,v=0)=>tint(swatches[k][p[k]],v)
 const colors={K:'#201c2c',a:col('colour',-.65),b:col('colour',-.33),c:col('colour'),d:col('colour',.24),e:col('colour',.49),
 s:col('skin'),m:col('skin',-.22),x:col('skin',-.51),l:col('skin',.21),o:col('eyes'),r:'#ce6f62',
 F:col('fabric'),H:col('fabric',.36),D:col('fabric',-.27),B:col('fabric',-.52),J:col('denim'),j:col('denim',-.36),Y:col('denim',.28),W:'#fffbed'}
 function head(view){
  const side=view==='side',back=view==='back',style=p.hair
  const rows=Array.from({length:12},()=>Array(16).fill('.'))
  function put(x,y,s){for(const c of s){if(c!=='_')rows[y][x]=c;x++}}
  function stack(y,s){for(const line of s.trim().split(/\s+/))put(0,y++,line)}
  // Face, ears and jaw stay on the same grid under every cut.
  if(back)stack(6,'...xsssssssmx ...xsssssssmx ...xmssssssmx ...xmsssssmmx ....xmmmmmmx .....xxxxxx')
  else if(side)stack(6,'...xmmmmmmmmmK ...xmmmmmssssK ...xssmmsssosK ...xssmmsssssK ....xxmmssssK ......xmmmmK')
  else stack(6,'...xmmmmmmmmx ...amssssssma ..KmsossssosmK ..KmmssssssmmK ...KmmssssmmK ....KxmmmmxK')
  // Each style has its own fringe, side silhouette and nape.
  const cuts=[
   [
    '.......aaaa .....aaccdca ...aaccddccbaa ..acddeedcccba .acddccccbbbba ..accbcbaabbba ..aba_a____aba ...a________a',
    '........aaaa ......aaccdca ....aabccdcccaa ...abddeedcccba ..abcdcccccbbba ..accccbbcbaaa ..abbcbaaba ..abbba ...aba ...ab ...a',
    '......aaaa .....abcccaa ...aacccdccca ..abccdcccccca ..accccccbbcba ..abbcccbbccba ..aabbbccbbbaa ...aabbbbbbaa ....abbbbbba .....aabbaa ......aaaa'
   ],
   [
    '....aaaa ...acdccaaa ..acdbaacccaa .acbabcddcccba .abacddccbbcca .aabcdcbammaba .acabca____aba .abaa_______ba _ab_________a _aba _aa',
    '..aaaa .acdcaaaaaa acdbabccdcca adcaacddeccca abcacddccccbba .acbbcccbbbbaa .acaabbba .abaabba .abaab .aa_ab .aa__a .',
    '......aaaa ....aaccccaa ...acdddcccca ..acccbcccbcca ..acbaacccaaba ..abbacddcbaba ..aabaccdcbbaa ...ababcccaba ....aabccbaa .....abccba .....abccba .....abcba'
   ],
   [
    '....aaa..aaa ..aadcbaacdda .acbcdaacbcbca .adbabcddacbba abccdcabcbbcdba .abcbbccbbacba .aba__aa__abba ..a_________a',
    '.....aaa.aaa ...aacdcaccca ..acddbcccdca .acbcddccbccaa .abccbcbbdccbba ..acbabccbaaba .abccabaa__a ..ababa ..aba ...aa',
    '....aaa..aa ...acdcaaaca .aaddcccccdca .acccbddbcccca abcbcccbccbbbaa .abaccbccabcca ..abbccbbccbaa ..aabbcbbcbaa ...ababbabbba ....aabaabaa .....a____a'
   ],
   [
    '......aaaa ....aaccccaa ...acdcccccca ..acdedccdcdca ..acccccccccba ..abccbccccbba ..acbaamaaaaba ..ac________ca ..ac________ca ..ab________ba .acb________bca ..aa________aa',
    '......aaaa ....aaccccaa ...acdcccccca ..acdedccdcdca ..acccccccccba ..accccbccbbba ..acccbcbaaa ..acccbba ..acccba ..abccba .acbbbba ..aaaaa',
    '......aaaa ....aaccccaa ...acdcccccca ..acdedccdcdca ..acccccccccba ..accccbcccbba ..accccccccbba ..acbcccbcccba ..abccccbcbbba ..abccbbbcbbba .acbbbbbbbbbbca ..aaaaaaaaaaaa'
   ],
   [
    '. .....aaaaaa ...aaccccccaa ...acddccccba ...acccccccba ...ababbababa ...a________a',
    '. .....aaaaaa ....accccccaa ...acddcccccca ...acccccccbba ...abbbbbaaaa ...abba ...aba ...ab ...a',
    '. .....aaaaaa ...aaccccccaa ...acddccccba ...acccccccba ...abcccccbaa ...abbbbbbbba ...abbbbbbbaa ...xaaabbaaax'
   ],
   [
    '......aaaa ....aaccbcaa ...acdcccbdca ..acddecabccca ..acccbammacca .acccbammmsabca .acbba______bca .acba_______bca .acb________bca .acb________bca ..ab________ba .acb________bca',
    '......aaaa ....aabcccaa ...acdcccccba ..acddedccccba ..acccccccbbba .accccbcbaaaa .acbcccba .acbccba .acbccba .abcccba ..abbcba .acbcba',
    '......aaaa ....aaccbcaa ...acdcccbcda ..acddecabccca ..accccbbcccca .accccbbccccbca .acbcccbcccbcca .acbcccccbccbca .acbccbccbccbca .acbcccccbccbca ..abccccbbccba .acbcccbbcccbca'
   ],
   [
    '......aaaa .....acddca .....abccba ....aabbbbaa ...acdcccccba ..acccbbbcccba ..aba______aba ...a________a',
    '...aaaa ...acdcaa ...abccba ...aabcdcccaa ..abcddcccccba ..abccccbbbbba ..abccba ..abbba ...aba ...aa',
    '......aaaa .....acddca .....abccba ....aabbbbaa ...acdcccccba ..acccbbbcccba ..abccbbbccbba ...abccbbbcba ....abbcbbba .....aabbaa ......aaaa'
   ],
   [
    '. .....xxxxxx ....xmssssmx ...xmssssssmx ...xsssssssmx ...xsssssssmx ...xmssssssmx ...xssssssssx',
    '. .....xxxxxx ....xmssssmx ...xmssssssmx ...xsssssssmx ...xssssssssmK ...xssssssssmK ...xsssssssssK',
    '. .....xxxxxx ....xmssssmx ...xmssssssmx ...xsssssssmx ...xsssssssmx'
   ]
  ]
  stack(0,cuts[style][back?2:side?1:0])
  if(!back){
   if(p.face===1||p.face===2){
    const dot=p.face===1?'x':'r'
    put(side?9:4,9,dot);if(!side)put(11,9,dot)
   }
   if(p.face===3)put(side?8:5,10,side?'bmm b'.replace(' ',''):'bmmmmb')
   if(p.face===4)put(side?10:7,10,'aa')
  }
  return rows.map(r=>r.join(''))
 }
 const tee=['....KDFmmFDK','...KHHFFFFHHK','...xmDFFFFDmx','...KsmDDDDmsK']
 const fill=(s)=>s.split(' ').map(r=>r.padEnd(16,'.'))
 const upper=tee.map(r=>r.padEnd(16,'.')).concat('....KJYjjYJK....')
 const front=head('front').concat(upper)
 const blink=front.slice(); blink[8]=front[8].replaceAll('o','s');blink[9]=blink[9].slice(0,5)+'xxssxx'+blink[9].slice(11)
 const back=head('back').concat(upper.map((r,i)=>i===0?r.replace('mm','DD'):r))
 const side=head('side').concat(fill('......KDHFFK ......KFFFFK ......KDFFFK ......KDDDDK'))
 const person=dressResident({name:'Local',colors,torso:front},0,{blink,rear:back,side,sleeve:'HFD',leg:'JJj',shorts:false,outline:'K',compact:false})
 function layer(rows,side,back){
   const g=rows.map(r=>[...r])
   function stamp(x,y,str){for(const c of str){if(x>=0&&x<16&&c!=='_')g[y][x]=c;x++}}
   if(p.hair===5){
    if(back)['..abcccbbccbaa','.abcccbbbccba','..abbaabbbbaa','...aa..aaa'].forEach((s,j)=>stamp(0,12+j,s.replaceAll('.','_')))
    else if(side){stamp(1,12,'abbcba');stamp(1,13,'acbba');stamp(2,14,'aba');stamp(2,15,'a')}
    else {stamp(1,12,'aba');stamp(12,12,'aba');stamp(2,13,'ba');stamp(12,13,'ab');stamp(1,14,'aa');stamp(13,14,'aa')}
   }
   if(back&&p.hair===1){stamp(5,12,'abba');stamp(5,13,'aba');stamp(5,14,'aa')}
   return g.map(r=>r.join(''))
 }
 for(const k of ['idle','blink'])person[k]=layer(person[k],false,false)
 for(const k of ['walk','up','down'])person[k]=person[k].map(a=>layer(a,k==='walk',k==='up'))
 return person
}

const finishes=[
 ['Linen','#FFF2D7'],['Sand','#D8BA90'],['Terracotta','#C76549'],['Butter','#EFC76C'],
 ['Sage','#93B493'],['Eucalypt','#42766D'],['Sky','#92C7DA'],['Harbour','#426689'],
 ['Lilac','#AD9BC3'],['Rose','#E29B90'],['Zinc','#A6B2BA'],['Slate','#454957']
];
// Save IDs are positions. Keep existing indices stable when adding designs.
const designs=[
 {name:'Wattle House',wall:3,roof:5,trim:0},
 {name:'Palm Court',wall:0,roof:2,trim:9},
 {name:'Reef Edge',wall:11,roof:7,trim:0},
 {name:'Ironbark',wall:1,roof:11,trim:5}
];
const names={base:['Female','Male'],...options,style:designs.map(d=>d.name)};
for(const key of ['wall','roof','trim'])names[key]=finishes.map(f=>f[0]);
const fields={character:{base:'Start with',skin:'Skin tone',hair:'Haircut',colour:'Hair colour',eyes:'Eyes',face:'Face'},
 home:{style:'Design',wall:'Walls',roof:'Roof',trim:'Trim'},tower:{paint:'Mural'}};
const valid=(list,v)=>Number.isInteger(v)&&v>=0&&v<list.length;
function normal(kind,value,murals){
 const base=value?.base===1?1:0;
 const style=valid(designs,value?.style)?value.style:0;
 const {wall,roof,trim}=designs[style];
 const draft=kind==='character'?{base,...preset(base)}:kind==='home'?{style,wall,roof,trim}:{paint:5};
 for(const key of Object.keys(fields[kind])){
  if(valid(key==='paint'?murals:names[key],value?.[key]))draft[key]=value[key];
 }
 return draft;
}
function materials(value){
 const {style,wall,roof,trim}=normal('home',value);
 return {style,wall:finishes[wall][1],roof:finishes[roof][1],trim:finishes[trim][1]};
}
function portrait(canvas,value){
 const ctx=canvas.getContext('2d');
 ctx.clearRect(0,0,canvas.width,canvas.height);
 drawResident(ctx,person(normal('character',value)),canvas.width/2,canvas.height-1,'idle');
}
function paint({kind,value,murals,action='Save',note='',remove,preview,rotate,commit,finish}){
 const home=kind==='home',draft=normal(kind,value,murals);
 const drafts=new Map();
 const panel=document.createElement('dialog');
 panel.className='city-paint';
 panel.setAttribute('aria-label',home?'Customise home':'Paint water tower');
 panel.innerHTML=`
  <div class="cp-head"><h2>${home?'My home':'Water tower'}</h2><output></output>
   <button data-rotate aria-label="Rotate city view">↻ Turn</button></div>
  ${note?'<p>'+note+'</p>':''}
  <div class="cp-tabs"></div><div class="cp-choices"></div>
  <div class="cp-actions">
   <button data-cancel>Cancel</button>
   ${remove?'<button data-restore>Restore</button>':''}
   <button data-apply>${action}</button>
  </div>`;
 const tabs=panel.querySelector('.cp-tabs'),choices=panel.querySelector('.cp-choices');
 const restore=panel.querySelector('[data-restore]');
 function reset(){if(restore)restore.textContent='Restore';}
 function show(key){
  reset();
  for(const button of tabs.children)button.setAttribute('aria-pressed',button.dataset.key===key);
  const labels=home?names[key]:murals;
  const swatch=home&&key!=='style';
  const label=panel.querySelector('output');
  label.textContent=swatch?labels[draft[key]]:'';
  choices.className='cp-choices '+(swatch?'cp-swatches':home?'cp-homes':'cp-murals');
  choices.replaceChildren();
  for(const n of home?labels.keys():[5,0,1,2,3,4]){
   const button=document.createElement('button');
   button.setAttribute('aria-label',labels[n]);button.title=labels[n];
   button.setAttribute('aria-pressed',n===draft[key]);
   if(swatch)button.style.backgroundColor=finishes[n][1];
   else button.textContent=labels[n];
   button.onclick=()=>{
    reset();
    if(key==='style'){
     drafts.set(draft.style,{...draft});
     Object.assign(draft,drafts.get(n)||normal('home',{style:n}));
    }else draft[key]=n;
    if(swatch)label.textContent=labels[n];
    for(const b of choices.children)b.setAttribute('aria-pressed',b===button);
    preview(panel,draft);
   };
   choices.append(button);
  }
  preview(panel,draft);
 }
 if(home)for(const [key,title] of Object.entries(fields.home)){
  const tab=document.createElement('button');
  tab.dataset.key=key;tab.textContent=title;
  tab.onclick=()=>show(key);tabs.append(tab);
 }
 panel.querySelector('[data-rotate]').onclick=rotate;
 panel.querySelector('[data-cancel]').onclick=()=>panel.close();
 panel.querySelector('[data-apply]').onclick=()=>{commit({...draft});panel.close();};
 if(restore)restore.onclick=()=>{
  if(restore.textContent==='Restore'){restore.textContent='Confirm restore';return;}
  remove();panel.close();
 };
 const resize=new ResizeObserver(()=>{if(panel.open)preview(panel,draft);});
 panel.onclose=()=>{resize.disconnect();panel.remove();finish();};
 document.body.append(panel);panel.showModal();show(home?'style':'paint');resize.observe(panel);
}
function open({value,commit,action='Save changes'}){
 if(document.querySelector('.my-place[open]'))return;
 const kind='character',draft=normal(kind,value);
 const labels=names;
 const panel=document.createElement('dialog');
 panel.className='my-place';
 panel.setAttribute('aria-labelledby','place-title');
 panel.innerHTML=`
  <header><div><small>MY PLACE</small><h2 id="place-title">Character</h2></div>
  <button data-close aria-label="Cancel">✕</button></header>
  <div class="mp-stage"><button data-turn="-1" aria-label="Turn left">‹</button>
  <canvas width="40" height="28" aria-label="Preview"></canvas>
  <button data-turn="1" aria-label="Turn right">›</button>
  <button data-walk aria-pressed="false">Walk</button></div>
  <section><p></p><div class="mp-options"></div>
  </section>
  <footer><button data-close>Cancel</button><button data-save>${action}</button></footer>`;
 document.body.append(panel);
 const find=q=>panel.querySelector(q),stage=find('canvas'),list=find('.mp-options');
 find('p').textContent='White tee · Blue jeans · Black shoes';
 let turn=0,actor,walk=false,timer,phase=0;
 function preview(){
  clearInterval(timer);

  actor=person(draft);
  const g=stage.getContext('2d');
  function draw(){
   g.clearRect(0,0,40,28);
   spriteShadow(g,20,25);
   drawResident(g,actor,20,25,turn||walk?['down','right','up','left'][turn]:'idle',walk?phase++%walkTicks:turn%2?3:0);
  }
  draw();
  if(walk)timer=setInterval(draw,tickMs);
 }
 function chip(key,i){
  const c=swatches[key]?'#'+swatches[key][i]:['wall','roof','trim'].includes(key)?finishes[i][1]:null;
  return c?'<i style="background:'+c+'"></i>':'';
 }
 function update(active,focus=false){
  list.replaceChildren();
  for(const [key,title] of Object.entries(fields[kind])){
   const current=draft[key],expanded=active===key;
   const row=document.createElement('button');
   row.className='mp-row';
   row.setAttribute('aria-expanded',expanded);
   row.innerHTML=`<span>${title}</span>${chip(key,current)}<b>${labels[key][current]}</b><strong>${expanded?'−':'+'}</strong>`;
   row.onclick=()=>{update(expanded?null:key);const next=list.querySelector('[aria-expanded=true]');
    if(next)next.scrollIntoView({block:'start'});else list.children[Object.keys(fields[kind]).indexOf(key)].focus({preventScroll:true});};
   list.append(row);
   if(!expanded)continue;
   const grid=document.createElement('div');
   grid.className='mp-grid';
   list.append(grid);
   for(const i of labels[key].keys()){
    const btn=document.createElement('button');
    btn.setAttribute('aria-pressed',i===current);
    btn.innerHTML=chip(key,i)+labels[key][i];
    if(['base','hair'].includes(key)){
     const c=document.createElement('canvas'),sample={...draft,[key]:i};
     c.width=20;c.height=25;
     portrait(c,key==='base'?preset(i):sample);

     btn.prepend(c);
    }
    btn.onclick=()=>{
     if(key==='base')Object.assign(draft,preset(i));
     draft[key]=i;preview();update(key,true);
    };
    grid.append(btn);
    if(i===current&&focus)btn.focus({preventScroll:true});
   }
   if(!focus)row.focus({preventScroll:true});
  }
 }

 panel.onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-close'))panel.close();
  if(b.dataset.turn){turn=(turn+4+Number(b.dataset.turn))%4;preview();}
  if(b.hasAttribute('data-walk')){
   walk=!walk;b.textContent=walk?'Stop':'Walk';b.setAttribute('aria-pressed',walk);preview();
  }
  if(b.hasAttribute('data-save')){commit({...draft});panel.close();}
 };
 panel.onclose=()=>{clearInterval(timer);panel.remove();};
 update(null);preview();panel.showModal();
}
// One set of footfalls for the creator, citizens and emergency crews. Cache
// costumes and rasterised poses so walking costs one drawImage per person.
const neighbours=[
 [0,4,4,'e5a95b'],[1,7,2,'4b9691'],[6,2,6,'bd6156'],[3,3,13,'98aa63'],
 [4,0,1,'5f9bbe'],[2,5,8,'a18cbb'],[5,7,5,'659cab'],[2,6,16,'df8881']
];
const uniforms={officer:[3,4,2,'32566f'],firefighter:[5,0,5,'e7a92e'],
 paramedic:[2,1,7,'217c78'],driver:[4,3,9,'be6243']};
const costumes=new Map();
let lastResident,localActor;
function streetActor(value){
 if(typeof value!=='string'&&typeof value!=='number'){
   if(!localActor||lastResident!==value){
     lastResident=value;
     localActor={actor:person(normal('character',value)),poses:new Map()};
   }
   return localActor;
 }
 if(!costumes.has(value)){
   const [skin,hair,colour,shirt]=uniforms[value]||neighbours[value%neighbours.length];
   const actor=person(normal('character',{skin,hair,colour}));
   for(const [ch,shade] of Object.entries({H:.26,F:0,D:-.23,B:-.46}))actor.colors[ch]=tint(shirt,shade);
   if(uniforms[value]&&value!=='driver'){
     const denim=value==='firefighter'?'876037':'23354c';
     for(const [ch,shade] of Object.entries({J:0,j:-.22,Y:.25}))actor.colors[ch]=tint(denim,shade);
   }
   costumes.set(value,{actor,poses:new Map()});
 }
 return costumes.get(value);
}
// R1 and T1 use three small pixels per citizen pixel. Keep the extra
// detail in the cached poses, including the officer's hands and sleeves.
const gearPoses={
 carry:[-9,11],lower:[-6,7],raise:[-3,4],aim:[0,0],caught:[0,0],
 tabletRaise:[-3,3],tablet:[0,0],tabletTap:[0,0],tabletLower:[-5,5]
};
const meterInk={
  k:'0c101b',n:'161d2b',d:'232c3d',p:'313f52',m:'465569',e:'60738b',h:'91a4b8',
  o:'102143',b:'193b68',c:'19639c',u:'2a9ddd',f:'71ddf3',i:'c5f8ff',
  K:'201c2c',B:'23354c',F:'32566f',D:'2b465e',T:'bce3ff',H:'678294',
  M:'ad6f47',S:'d88a51',L:'f0ad71',X:'744c3a',E:'241c30',N:'142039'
};
const caseInk={
  k:'101010',n:'1b1b1b',d:'262626',p:'343434',m:'484848',e:'606060',h:'959595'
};
const meterBody=[
   '...kkkkkkkkkkkkkkkk...',
   '..khhhheeeemeeemmmkk..',
   '.kepppppppppppnppmmkk.',
   'kmddddddddddddkpnnnnnk',
   'kpkknnnnnnnkkdkknbbnnk',
   'kdknnnnnnnnknknbifubnk',
   'kdknnnnnnnnknknficconk',
   'kdknnnnnnnnknknuccbonk',
   'kdknnnnnnnnknknbbboonk',
   'kdknnnnnnnnknkknooonnk',
   'knkknnnnnnnkkdkpnnnnnk',
   'knndddddddddnndkppppk.',
   '.knnppnnppnnnnnnnnnk..',
   '..kkkkkkkkkkkkkkkkk...'
  ];
const tabletBack=[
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
  ];
const digits=[0x7b6f,0x2492,0x73e7,0x73cf,0x5bc9,0x79cf,0x79ef,0x7249,0x7bef,0x7bcf];
function drawEquipment(ctx,left,bob,stage,speed,over){
 const [dx,dy]=gearPoses[stage],reading=stage.startsWith('tablet');
 const faceX=(x,w)=>left?48-x-w:x;
 const rect=(x,y,w,h,ch)=>{
   ctx.fillStyle='#'+meterInk[ch];ctx.fillRect(faceX(x,w),bob+y,w,h);
 };
 function stamp(x,y,rows,palette=meterInk){
   rows.forEach((row,j)=>{
     for(let i=0;i<row.length;i++){
       if(row[i]==='.')continue;
       ctx.fillStyle='#'+palette[row[i]];
       ctx.fillRect(faceX(x+i,1),bob+y+j,1,1);
     }
   });
 }
 // Replace only the swinging arms and tunic. Keep head, gait and heels.
 ctx.clearRect(faceX(12,30),bob+39,30,15);
 rect(18,39,18,15,'K');rect(21,39,12,9,'F');rect(21,45,15,3,'T');
 rect(21,48,12,6,'B');
 if(reading){
   rect(33,27,3,3,'S');rect(32,30,3,3,'E');rect(39,21,9,2,'N');
   // The far index finger taps the inward-facing side of the tablet.
   if(stage==='tabletTap'){
     stamp(33,35,[
       '............KKK.',
       '...........KLSLK',
       '..........KLSSK.',
       '.........KSSMK..',
       '........KMSMK...',
       '......KKMSSMK...',
       '...KKKDMMMSSK...',
       'KKKDDDBKMMMK....',
       'FFFDDDBKKKK.....',
       'DDDBBKK.........',
       'BBKKK...........'
     ]);
   }else{
     stamp(33+dx,39+dy,[
      '.........KKK..',
      '........KLSSK.',
      '.......KMSLLSK',
      'KKKKKKKMMSMMK.',
      'FFDDBBKMSSMK..',
      'DDBBBBKMMXK...',
      'BBKKKKKKKK....'
     ]);
   }
   stamp(44+dx,30+dy,tabletBack,caseInk);
 }else{
   stamp(33+dx,39+dy,[
    '......................KKKKK..',
    '.....................KKSLSSK.',
    '...................KKSSMSMMK.',
    '..KKKKKKKKKKKKKKKKKSSSMMSMK..',
    'DFFFFFFFDDDBBMMSSSSMMMMMXK...',
    'DDDDDDDBBBBKKXXXXXXKKKKKK....',
    'KKKKKKKKKKK..KKKKKK..........'
   ]);
   const x=44+dx,y=28+dy;
   stamp(x,y,meterBody);
   // Mirror the housing, never the speed. Standby shows the town limit.
   const start=faceX(x+4,7);
   ctx.fillStyle=over?'#ffb168':'#5ef2ba';
   for(let col=0;col<2;col++){
     const bits=digits[col?speed%10:Math.floor(speed/10)];
     for(let i=0;i<15;i++)if(bits&(1<<(14-i)))
       ctx.fillRect(start+col*4+i%3,bob+y+5+Math.floor(i/3),1,1);
   }
 }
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
   // Shorten the visible sleeve as the wrist drops toward the waist.
   stamp(29+dx,44+dy,[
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
   ].slice(0,13-dy));
 }else{
   // Bend the forearm at the elbow as the meter comes down. The
   // shoulder and cuff must meet even at the bottom of the stride.
   const lowered=stage==='carry'||stage==='lower';
   if(lowered){
     const carry=stage==='carry';
     stamp(carry?19:22,carry?47:45,[
      '..KTTTTDDDDK.....',
      '..KDDDDDDDDDK....',
      '..KDDFFFFFDDDDBK.',
      '..KDDDFFFFFDDDBBK',
      '..KDDDDHHFFFDDDBK',
      '...KDDDFHHFFFDDBK',
      '....KBBBDDDDDDBK.',
      '.....KKBBBBBBKK..',
      '.......KKKKKK....'
     ]);
   }
   stamp(29+dx,36+dy,[
    '..............KKK............',
    '.............KSLMK...........',
    '.............KSSMK...........',
    '.............KMSSK...........',
    '.............KMSSSKKKKK......',
    '............KMMSSSLSSLKKKK...',
    '...........KSMSSSSSSMSLSSSK..',
    '..........KSSSSSMMMMMSSSMK...',
    '........KKMSSMMXXXXXMMMMK....'
   ]);
   if(lowered)stamp(39+dx,45+dy,['KXXXKKKKKKKKK']);
   else stamp(29+dx,45+dy,[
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
}
function streetFrame(value,pose,phase,night,gear,reading){
 const {actor,poses}=streetActor(value);
 const n=pose==='idle'?0:phase%walkTicks;
 const stage=value==='officer'&&(pose==='right'||pose==='left')&&Object.hasOwn(gearPoses,gear)?gear:'';
 const id=pose+n+(night?'n':'d')+stage;
 // A new reading replaces the previous entry for this pose. Never grow
 // the cache by a frame per speed, walking phase and lighting condition.
 const meter=stage&&!stage.startsWith('tablet');
 const speed=meter&&Number.isInteger(reading?.speed)?Math.max(0,Math.min(99,reading.speed)):50;
 const over=!!(meter&&(stage==='caught'||reading?.over));
 const cached=poses.get(id);
 if(cached&&(!meter||cached.speed===speed&&cached.over===over))return cached;
 const scale=stage?3:1,pad=stage?24:0;
 const canvas=document.createElement('canvas');
 canvas.width=16*scale+2*pad;canvas.height=24*scale;
 const ctx=canvas.getContext('2d');
 if(stage){ctx.translate(pad,0);ctx.scale(scale,scale);}
 spriteShadow(ctx,8,23);
 drawResident(ctx,actor,8,23,pose,n);
 if(value==='officer'||value==='paramedic'||value==='firefighter'){
   // A service cap / safety helmet and reflective shirt stripe.
   const y=23-actor.idle.length+((pose==='left'||pose==='right')?-rise[n]:0);
   const helmet=value==='firefighter',blue=value==='officer';
   if(helmet||blue){
     ctx.fillStyle='#222942';ctx.fillRect(2,y+2,12,3);ctx.fillRect(3,y+1,10,1);
     ctx.fillStyle=helmet?'#ffd762':'#365778';ctx.fillRect(3,y+2,10,2);
     ctx.fillStyle=helmet?'#ae6334':'#142039';ctx.fillRect(pose==='left'?0:pose==='right'?3:1,y+5,13,1);
     ctx.fillStyle=helmet?'#fff4b0':'#a4d2e2';ctx.fillRect(5,y+3,6,1);
   }
   const x=pose==='right'?7:pose==='left'?4:5;
   ctx.fillStyle=blue?'#bce3ff':'#e8fc89';ctx.fillRect(x,y+14,pose==='right'||pose==='left'?5:6,1);
   if(stage){
     ctx.setTransform(1,0,0,1,pad,0);
     drawEquipment(ctx,pose==='left',-rise[n]*scale,stage,speed,over);
     if(meter){canvas.speed=speed;canvas.over=over;}
   }
 }
 if(night){
   ctx.globalCompositeOperation='source-atop';ctx.fillStyle='#28396955';ctx.fillRect(-pad,0,canvas.width,canvas.height);
 }
 poses.set(id,canvas);return canvas;
}
return {open,portrait,materials,normal,paint,designs,streetFrame};
})();
