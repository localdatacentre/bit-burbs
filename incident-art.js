// Street scenes use the same 64 × 32 ground tile as buildings. Vehicles sit
// on the centre of their shadow. Signs, effects and props sit on the baseline.
window.BBIncidentArt = (() => {
  const frames = new Map();
  const vehicles = new Set(['police','ambulance','firetruck']);
  const boxes = {shrub:[14,8],cone:[6,6],speed:[12,18],breath:[6,6],fire:[24,26],smoke:[36,42]};
  const navy='#213349',steel='#476079',glass='#54889C',shine='#94CDD8',ice='#E7F2F0';
  const tyre='#1D2430',silver='#B0BDCA',blue='#2059AD',red='#C63236';
  const palette=new Map();
  function shade(ink){
    if(!palette.has(ink)){
      const rgb=[1,3,5].map((i,k)=>Math.round(.38*parseInt(ink.slice(i,i+2),16)+.62*[22,32,74][k]));
      palette.set(ink,'rgb('+rgb+')');
    }
    return palette.get(ink);
  }
  // Build the marked unit directly from the front and rear views of the
  // production sedan. Keep the atlas sampling grid, wheel centres and glass.
  const sedan=[];
  function useStreetAtlas(atlas){
    if(sedan.length||!atlas.naturalWidth)return;
    const sheet=document.createElement('canvas');
    sheet.width=64;sheet.height=44;
    const c=sheet.getContext('2d',{willReadFrequently:true});
    for(const row of [0,1]){
      c.clearRect(0,0,64,44);
      c.drawImage(atlas,80,64+row*144,64,44,0,0,64,44);
      sedan.push(c.getImageData(0,0,64,44).data);
    }
  }
  function patrolBody(dir,phase,night,flashing,active,brake,ctx,rect,pix,disc){
    const rear=dir>1,source=sedan[+rear];
    const pulse=active?(flashing?[1,.84,.34,.12,0,0][phase%6]:.38):0;
    const hot=phase<6?'#FF4346':'#26ADFF';
    const front=night?'#FFFFDE':'#FFF3C7',tail=brake?'#FF6243':night?'#F55041':'#B53139';
    if(night){
      // Reflected light stays below the tyres and the bodywork.
      for(let j=0;j<14;j++){
        ctx.globalAlpha=(14-j)*.013;
        for(const v of [-7,7]){
          const t=(rear?-1:1)*(22+j);
          rect(68+t+v,56+Math.floor((t-v)/2),4+Math.floor(j/2),2,'#FFE0A0',true);
        }
      }
      if(pulse){
        ctx.globalAlpha=.12*pulse;
        for(let j=0;j<36;j++){
          rect(40+j,54+Math.floor(j/2),6,3,hot,true);
          rect(59+j,45+Math.floor(j/2),6,3,hot,true);
        }
      }
      ctx.globalAlpha=1;
    }
    for(let i=0;i<source.length;i+=4){
      if(!source[i+3])continue;
      const x=(i/4)%64,y=(i/4)>>6;
      const rgb=(source[i]<<16)|(source[i+1]<<8)|source[i+2];
      let ink,lit=false;
      const belt=y-11-Math.floor((x-4)/2);
      switch(rgb){
        case 0xcc6c54:ink='#F9FFFF';break;
        case 0xba624c:ink='#F5F7F3';break;
        case 0xa85945:{
          const band=x+2*y;
          ink=band>(rear?98:90)&&band<(rear?104:97)?'#1F5CAA':'#DBE5E7';
          break;
        }
        case 0x9b5240:case 0x8b4939:ink='#B4C7D2';break;
        case 0x894838:case 0x794032:
          ink=belt>=0&&belt<4&&((Math.floor(x/4)+Math.floor(belt/2))%2===0)?blue:'#A6BCCB';
          break;
        case 0x5d3126:ink='#254162';break;
        case 0x723c2f:ink=rear?'#6B859E':navy;break;
        case 0x71909b:ink=(x>=38&&x<=41)?'#89B2C2':'#567F94';break;
        case 0x4d6974:ink='#3A566D';break;
        case 0x38474d:case 0x333f43:ink=navy;break;
        case 0x293039:ink=tyre;break;
        case 0xa2a5a1:ink=silver;break;
        case 0x737c7c:ink=steel;break;
        case 0xfaeabe:ink=front;lit=night;break;
        case 0xbe554a:ink=tail;lit=night||brake;break;
        default:ink=tyre;
      }
      ctx.globalAlpha=source[i+3]/255;
      pix(36+x,32+y,ink,lit);
    }
    ctx.globalAlpha=1;
    // Lenses sit on the slope of the original bumpers.
    for(const j of [1,2,3,4,12,13,14,15]){
      const y=62-Math.floor(j/2);
      rect(81+j,y,1,2,rear?tail:front,night||rear&&brake);
    }
    rect(87,60,2,2,'#FFD474');rect(89,59,2,2,'#FFD474');
    if(rear&&brake){rect(78,55,2,1,'#FF572F',true);rect(80,54,2,1,'#FF572F',true);}
    if(!rear)rect(41,44,2,2,tail,night||brake);
    // The light bar runs crosswise over the actual roof. Lenses stay fixed
    // on every pulse, including the steady reduced-motion version.
    const cx=rear?71:64,cy=rear?45:42;
    for(let j=-8;j<8;j++){
      const x=cx+j,y=cy-Math.floor(j/2);
      rect(x,y,1,5,navy);
      rect(x,y,1,2,steel);
    }
    if(pulse&&night&&flashing){
      const side=phase<6?1:-1;
      ctx.globalAlpha=.17*pulse;disc(cx+side*5,cy-side*2,6,hot,true);ctx.globalAlpha=1;
    }
    for(let j=-7;j<7;j++){
      const isRed=j>0,isBlue=j< -1,on=(isRed?phase<6:phase>=6)||!flashing;
      const power=on?pulse:0;
      const x=cx+j,y=cy-Math.floor(j/2);
      const tint=isRed?'#FF4346':'#26ADFF',base=isRed?'#D3223D':'#1658B4';
      if(!isBlue&&!isRed){rect(x,y,1,3,silver);pix(x,y,ice);continue;}
      rect(x,y,1,3,power>.3?tint:base,power>0);
      pix(x,y,power>.75?'#FFFFDF':isRed?'#FF7D76':'#70CFFF',power>0);
    }
  }
  function sprite(kind, direction=0, seconds=0, night=false, flashing=true, options={}){
    const vehicle=vehicles.has(kind);
    if(kind==='police'&&!sedan.length)return null;
    if(!vehicle&&!Object.hasOwn(boxes,kind))return null;
    const dir=vehicle?direction&3:kind==='speed'?direction&1:0;
    const active=vehicle&&options.lights!==false;
    const brake=vehicle&&!!options.brake;
    const ticks=kind==='breath'?2:kind==='smoke'?24:kind==='fire'?12:active&&flashing?12:1;
    const hz=kind==='breath'?2:kind==='smoke'?8:kind==='fire'?10:vehicle?12:4;
    const phase=kind==='speed'&&flashing&&seconds<3?1:
      flashing?Math.floor(Math.max(0,seconds)*hz)%ticks:0;
    const key=[kind,dir,+!!night,phase,!!flashing,+active,+brake].join('/');
    if(frames.has(key))return frames.get(key);
    const canvas=document.createElement('canvas');
    [canvas.width,canvas.height]=(kind==='police'?[136,112]:vehicle?[68,56]:boxes[kind]);
    const ctx=canvas.getContext('2d');
    const mirror=vehicle&&(dir===1||dir===3);
    const rect=(x,y,w,h,c,luminous=false)=>{
      ctx.fillStyle=night&&!luminous?shade(c):c;
      ctx.fillRect(mirror?canvas.width-x-w:x,y,w,h);
    };
    const pix=(x,y,ink,lit)=>rect(x,y,1,1,ink,lit);
    function disc(x,y,r,ink,lit){
      for(let dy=-r;dy<=r;dy++){
        const w=Math.floor(Math.sqrt(r*r-dy*dy)+.35);
        rect(x-w,y+dy,2*w+1,1,ink,lit);
      }
    }
    if(kind==='police'){
      patrolBody(dir,phase,night,flashing,active,brake,ctx,rect,pix,disc);
    }else if(vehicle){
      const rear=dir>1,truck=kind==='firetruck';
      const length=truck?29:24,width=truck?12:10;
      const ox=canvas.width/2-Math.floor((length-width)/2),oy=canvas.height/2-Math.floor((length+width)/4);
      // u runs towards the viewer. Keep every face on the same 2:1 staircase.
      const x=(u,v=width)=>ox+u-v, y=(u,v=width,z=0)=>oy+Math.floor((u+v)/2)-z;
      function side(u,v,z,w,h,ink,lit=false){
        for(let i=u;i<u+w;i++)rect(x(i,v),y(i,v,z+h),1,h,ink,lit);
      }
      function end(u,v,z,w,h,ink,lit=false){
        for(let j=v;j<v+w;j++)rect(x(u,j+1),y(u,j+1,z+h),1,h,ink,lit);
      }
      function roof(u,v,z,w,d,ink,lit=false){
        for(let i=u;i<u+w;i++)for(let j=v;j<v+d;j++)pix(x(i,j),y(i,j,z),ink,lit);
      }
      function block(u,v,z,w,d,h,top,left,right){
        side(u,v+d,z,w,h,left);
        end(u+w,v,z,d,h,right);
        roof(u,v,z+h,w,d,top);
      }
      // One alternating red/blue cycle a second. Within a pulse only the core
      // of the lens reaches white. Reduced motion uses steady running lights.
      const pulse=active?(flashing?[1,.82,.5,.22,0,0][phase%6]:.35):0;
      const redOn=phase<6||!flashing?pulse:0,blueOn=phase>=6||!flashing?pulse:0;
      function spill(a,b,r,c,amount){
        if(!night||!amount)return;
        ctx.globalAlpha=amount;disc(a,b,r,c,true);ctx.globalAlpha=1;
      }
      function lamp(a,b,isRed){
        const power=isRed?redOn:blueOn;
        const base=isRed?'#D4263D':'#1C5AC7',tint=isRed?'#FF4346':'#26ADFF';
        const hot=isRed?'#FF9B78':'#82EBFF';
        rect(a,b,2,2,base);
        if(!power)return;
        spill(a,b,3,tint,power*.17);
        spill(a,b,2,tint,power*.29);
        rect(a,b,2,2,power>.4?tint:base,true);
        if(power>.4)pix(a,b,hot,true);
        if(power>.75)pix(a,b,'#FFFFDF',true);
      }
      function lightbar(u,z){
        // Crosswise rail with a pale centre diffuser and two tinted lenses.
        block(u,1,z,2,width-2,1,steel,navy,navy);
        roof(u,2,z+2,2,width-4,silver);
        for(const j of [1,2,3,width-4,width-3,width-2])lamp(x(u,j),y(u,j,z+3),j<width/2);
      }
      function wheel(u){
        // The last row of tread always lands on the ground plane. Keep the hub
        // clear of both the sill and the adjoining wheel on the tandem axle.
        const a=x(u)-2,b=y(u)-(5);
        rect(a+1,b,4,6,tyre);rect(a,b+1,6,4,tyre);
        rect(a+1,b+2,4,2,steel);rect(a+2,b+1,2,4,steel);
        rect(a+2,b+2,2,2,silver);pix(a+2,b+2,ice);
      }
      function bumper(){
        const level=4,hood=rear?0:length-1,tail=rear?length-1:0;
        const front=night?'#FFFFDE':'#FFF1C6';
        const back=brake?'#FF6243':night?'#F55041':'#B33637';
        side(hood,width,level,1,1,front,night);
        side(tail,width,level,1,1,back,night||brake);
        end(length,0,1,width,1,steel);
        end(length,1,0,1,1,tyre);end(length,width-2,0,1,1,tyre);
        end(length,1,2,width-2,1,rear?silver:navy);
        end(length,3,2,width-6,level-1,navy);
        end(length,width/2-1,2,2,1,'#F1D573');
        if(rear&&brake)end(length,width/2-1,10,2,1,'#FF572F',true);
        for(const j of [0,width-3]){
          const a=x(length,j+2),b=y(length,j+2,level+1);
          spill(a,b,2,rear?back:'#FFE29B',rear?(brake?.32:.11):.19);
          end(length,j,level,3,1,rear?back:front,night||rear&&brake);
          if(night&&!rear)end(length,j+1,level-1,1,1,'#FFD991',true);
        }
      }
      // Discrete pools run in the same direction as the traffic, including
      // when turning the city exposes the back of the vehicle.
      if(night){
        for(const j of [1,width-2]){
          for(let i=1;i<=8;i++){
            const w=i>4?3:2;
            ctx.globalAlpha=(9-i)*.025;
            roof(rear?-i:length+i,j-w,0,1,2*w+1,'#FFDE9F',true);
          }
        }
        if(brake){
          ctx.globalAlpha=.14;
          roof(rear?length: -3,0,0,3,width,'#FC4B31',true);
        }
        if(pulse){
          ctx.globalAlpha=.10*pulse;
          const tint=phase<6?'#FF3647':'#269DFF';
          for(const v of [-3,width])roof(3,v,0,length-6,3,tint,true);
        }
      }
      ctx.globalAlpha=.23;roof(-1,0,0,length+2,width+1,navy);
      ctx.globalAlpha=.41;roof(1,1,0,length-1,width-1,tyre);ctx.globalAlpha=1;
      block(1,1,0,length-2,width-2,3,steel,tyre,tyre);
      {
        const cab=truck?11:9,n=length-cab,front=rear?0:n,back=rear?cab:0;
        const panel=truck?'#CC3535':'#E9F0E8',dark=truck?'#992934':'#AFBEC4',top=truck?'#EE5141':'#FFFBEA';
        const gold='#FFCF54',green='#168675';
        function body(){
          block(back,0,2,n,width,10,top,panel,dark);
          side(back,width,2,n,1,steel);
          if(truck){
            // Three access shutters, reflective stripe and a racked ladder.
            for(const off of [1,7,13]){
              side(back+off,width,5,4,6,steel);
              for(let j=6;j<=10;j++)side(back+off,width,j,4,1,j%2?'#9DAFBE':'#D1D7D8');
              side(back+off+1,width,5,2,1,silver);
            }
            side(back,width,4,n,1,gold);
            roof(back+1,2,12,n-2,8,'#7C2836');
            roof(back+1,3,12,n-2,6,steel);
            for(let i=2;i<n;i+=3)roof(back+i,3,13,1,6,silver);
            for(const j of [3,9])side(back+1,j,12,n-2,2,ice);
          }else{
            // Green and gold sill checks, medical star and roof ventilator.
            side(back,width,3,n,1,'#F68338');
            for(let i=0;i<n;i++)side(back+i,width,4,1,2,Math.floor(i/3)%2?green:gold);
            const centre=back+(rear?6:9),window=back+(rear?10:2);
            const a=x(centre),b=y(centre,width,9);
            ['..#..','#.#.#','.###.','#####','.###.','#.#.#','..#..'].forEach((line,j)=>{
              for(let i=0;i<5;i++)if(line[i]==='#')pix(a+i-2,b+j-3,blue);
            });
            rect(a,b-1,1,3,ice);
            side(window,width,7,3,3,steel);
            side(window,width,8,2,2,glass);
            side(window,width,9,1,1,shine);
            block(back+4,3,12,6,4,1,ice,silver,steel);
            roof(back+5,4,13,4,1,silver);
            for(const u of [back+1,back+n-2])side(u,width,10,1,1,'#FC9843',night);
          }
          if(rear){
            if(truck){
              end(length,2,4,width-4,7,steel);
              for(let i=6;i<=10;i++)end(length,2,i,8,1,i%2?silver:'#8295AB');
              end(length,5,5,2,1,navy);
            }else{
              for(const v of [1,6]){
                end(length,v,5,3,6,ice);
                end(length,v,8,3,3,navy);
                end(length,v,9,2,1,glass);
              }
              end(length,5,4,1,8,steel);
            }
            for(let v=0;v<width;v++){
              const z=5+Math.floor(Math.abs(width/2-v-.5)/2);
              end(length,v,z,1,1,gold);
              end(length,v,z-1,1,1,truck?red:green);
            }
          }
          for(const v of [1,width-2]){
            const u=rear?length-1:0;
            lamp(x(u,v),y(u,v,13),v===1);
          }
        }
        if(!rear)body();
        block(front,0,2,cab,width,8,top,panel,dark);
        side(front,width,2,cab,1,steel);
        side(front+1,width,6,cab-2,4,navy);
        side(front+2,width,6,cab-4,3,glass);
        side(front+(rear?3:cab-4),width,7,1,2,shine);
        if(truck)side(front+5,width,6,1,4,navy);
        side(front,width,4,cab,1,truck?gold:green);
        if(!rear){
          end(length,0,6,width,4,navy);
          end(length,1,6,width-2,3,glass);
          end(length,2,7,2,2,shine);
          end(length,4,8,2,1,shine);
          if(truck)end(length,6,6,1,3,steel);
        }
        lightbar(front+(rear?2:cab-4),10);
        if(rear)body();
        bumper();
        wheel(front+(rear?4:cab-4));
        wheel(back+(rear?n-5:5));
        if(truck)wheel(back+(rear?n-12:12));
      }
    }else if(kind==='cone'){
      rect(0,5,6,1,navy);rect(1,4,4,1,'#DD481E');
      rect(2,0,2,4,'#F7612D');rect(2,2,2,1,ice);pix(2,0,'#FFB53A');
    }else if(kind==='shrub'){
      // Low native foliage along the pavement at a planted verge.
      const tones=['#396052','#528761','#6AA661','#8FC56C','#BDD86F','#FFCE76'];
      const leaves=['......22......','.....3442..2..','...2323332332.','.2343332342332','23332332233222','1222222122211.','.11111111111..','...1111111....'];
      leaves.forEach((line,b)=>[...line].forEach((n,a)=>{if(n!=='.')pix(a,b,tones[n-1]);}));
      pix(4,4,tones[5]);pix(10,2,tones[5]);
    }else if(kind==='speed'){
      // Double-sided sign, perpendicular to the traffic lane.
      rect(2,17,8,1,navy);rect(5,8,2,9,steel);rect(5,8,1,9,silver);
      const pitch=i=>Math.floor((dir?i:11-i)/2);
      for(let i=0;i<12;i++){
        rect(i,pitch(i),1,10,'#F0B945');
        if(i&&i<11)rect(i,pitch(i)+1,1,8,tyre);
      }
      const digits=phase?['111.111','100.101','111.111','101.101','111.111']:['111.111','100.101','111.101','001.101','111.111'];
      digits.forEach((line,j)=>{
        for(let i=0;i<line.length;i++)if(line[i]==='1')pix(i+2,pitch(i+2)+j+2,phase?'#ff7b55':'#FFE362',true);
      });
    }else if(kind==='breath'){
      rect(1,1,4,5,navy);rect(2,2,2,2,phase?'#76F3AA':'#C2F9E5',true);
      rect(3,0,3,1,ice);pix(2,5,silver);
    }else if(kind==='fire'){
      // Offset tongues overlap at the base. Each contracts, bends and releases
      // a fleck as the next rises, with a cooler edge and pale yellow core.
      if(night)disc(12,18,11,'#FF792C2C',true);
      for(const [x,offset,max] of [[6,4,14],[17,8,16],[11,0,22]]){
        const angle=(phase+offset)*Math.PI/6;
        const h=Math.round(max*(.81+.18*Math.sin(angle)));
        rect(x-3,22,7,3,'#DC4A19',true);
        rect(x-2,23,5,1,'#FF9425',true);
        for(let j=0;j<h;j++){
          const f=j/h,w=Math.round((1-f)*4.5+Math.sin(Math.PI*f)*1.7);
          const centre=x+Math.round(Math.sin(angle+f*5)*2*f);
          rect(centre-w,22-j,2*w+1,1,'#D94121',true);
          if(w)rect(centre-w+1,22-j,2*w-1,1,'#FF8624',true);
          if(w>1)rect(centre-w+2,22-j,2*w-3,1,'#FFCC35',true);
          if(w>3&&f<.42)rect(centre-w+3,22-j,2*w-5,1,'#FFF29A',true);
        }
        const fleck=(phase+offset)%12;
        if(fleck<9)pix(x+Math.round(Math.cos(angle)*3),Math.round(23-max*.7-fleck),'#FFDA4D',true);
      }
    }else{
      // Clusters roll up and outwards. Their outlines shrink before recycling.
      for(let i=0;i<6;i++){
        const t=((phase+i*4)%24)/24;
        const cx=16+Math.round(7*t+Math.sin(i*Math.PI/3+t*9)*3),cy=39-Math.round(34*t);
        const r=Math.round(2+5*Math.sin(t*Math.PI)-t);
        ctx.globalAlpha=Math.min(1,(1-t)*3,(t+.03)*7)*.8;
        disc(cx+1,cy+1,r,'#4B5162');
        disc(cx-2,cy,r,'#535868');
        disc(cx-1,cy-1,Math.max(1,r-1),'#737887');
        disc(cx-2,cy-2,Math.max(1,r-2),'#939599');
      }
    }
    frames.set(key,canvas);
    return canvas;
  }
  return {sprite,useStreetAtlas};
})();
