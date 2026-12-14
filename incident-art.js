// Street scenes use the same 64 × 32 ground tile as buildings. Vehicles sit
// on the centre of their shadow. Signs, effects and props sit on the baseline.
window.BBIncidentArt = (() => {
  const frames = new Map();
  const vehicles = new Set(['police','civilian','crash','ambulance','firetruck']);
  const boxes = {cone:[6,6],speed:[12,18],breath:[6,6],fire:[24,26],smoke:[36,42]};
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
  function sprite(kind, direction=0, seconds=0, night=false, flashing=true){
    const vehicle=vehicles.has(kind);
    if(!vehicle&&!Object.hasOwn(boxes,kind))return null;
    const dir=vehicle?direction&3:kind==='speed'?direction&1:0;
    const ticks=kind==='breath'?2:kind==='smoke'?24:kind==='fire'?12:vehicle&&kind!=='civilian'&&flashing?4:1;
    const hz=kind==='breath'?2:kind==='smoke'?8:kind==='fire'?10:4;
    const phase=kind==='speed'&&flashing&&seconds<3?1:
      flashing?Math.floor(Math.max(0,seconds)*hz)%ticks:0;
    const key=[kind,dir,+!!night,phase,!!flashing].join('/');
    if(frames.has(key))return frames.get(key);
    const canvas=document.createElement('canvas');
    [canvas.width,canvas.height]=vehicle?[48,52]:boxes[kind];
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
    if(vehicle){
      const rear=dir>1,truck=kind==='firetruck',medic=kind==='ambulance',police=kind==='police',crash=kind==='crash';
      const length=truck?28:medic?23:19,width=truck?11:10;
      const ox=canvas.width/2-Math.floor((length-width)/2),oy=canvas.height/2-Math.floor((length+width)/4);
      // Axis u runs from the far end to the near end of the vehicle.
      // Vertical strips share a common half-step at every roof and wall seam.
      const x=(u,v=width)=>ox+u-v, y=(u,v=width,z=0)=>oy+Math.floor((u+v)/2)-z;
      function side(u,v,z,w,h,ink,lit=false){
        for(let i=u;i<u+w;i++)rect(x(i,v),y(i,v,z+h),1,h,ink,lit);
      }
      function end(u,v,z,w,h,ink,lit=false){
        for(let j=v;j<v+w;j++)rect(x(u,j+1),y(u,j+1,z+h),1,h,ink,lit);
      }
      function roof(u,v,z,w,d,ink){
        for(let i=u;i<u+w;i++)for(let j=v;j<v+d;j++)pix(x(i,j),y(i,j,z),ink);
      }
      function block(u,v,z,w,d,h,top,left,right){
        side(u,v+d,z,w,h,left);
        end(u+w,v,z,d,h,right);
        roof(u,v,z+h,w,d,top);
      }
      function wheel(u){
        const a=x(u)-2,b=y(u)-4;
        rect(a,b+1,5,3,tyre);rect(a+1,b,3,5,tyre);
        rect(a+1,b+1,2,2,steel);rect(a+2,b+2,2,2,silver);pix(a+2,b+2,ice);
      }
      function lightbar(u,z){
        const left=flashing&&phase===0,right=flashing&&phase===2;
        block(u,1,z,2,width-2,2,steel,navy,navy);
        for(let j=2;j<width-1;j++){
          const on=j<width/2?left:right;
          const ink=j<width/2?on?'#FF3E41':'#CE2141':on?'#29BEFF':'#185ED6';
          const a=x(u+1,j),b=y(u+1,j,z+3);
          if(on&&night)disc(a,b,3,j<width/2?'#FF30351E':'#2ABFFF1E',true);
          rect(a,b,2,2,ink,true);
          if(on&&j%2)pix(a,b,'#FFF6D8',true);
        }
      }
      function bumper(z){
        end(length,0,1,width,1,steel);
        end(length,3,2,width-6,z-3,navy);
        end(length,4,2,width-8,1,'#F3D579');
        for(const j of [0,width-3]){
          const lit=crash&&phase%2===0&&flashing;
          end(length,j,z-2,3,1,lit?'#FFB624':rear?'#E34740':'#FFF3C3',true);
          if(night&&!rear)end(length,j+1,z-2,1,1,'#FFFCF5',true);
        }
      }
      ctx.globalAlpha=.27;roof(-1,0,0,length+2,width+1,navy);ctx.globalAlpha=1;
      block(0,0,1,length,width,2,steel,navy,navy);
      if(truck||medic){
        const cab=truck?10:8,n=length-cab,front=rear?0:n,back=rear?cab:0;
        const panel=truck?red:'#F1EFDC',dark=truck?'#912839':'#B7C3C7',top=truck?'#E45042':'#FFFBED';
        // High body, cab windows and reflective strip.
        function body(){
          block(back,0,2,n,width,9,top,panel,dark);
          side(back,width,2,n,1,truck?ice:'#DE6630');
        }
        if(!rear)body();
        block(front,0,2,cab,width,7,top,panel,dark);
        side(front+1,width,5,cab-2,3,navy);
        side(front+2,width,5,cab-3,2,glass);
        side(front+3,width,6,1,1,shine);
        side(front,width,3,cab,1,truck?'#FFD95F':'#288680');
        if(rear)body();
        if(!rear){
          end(length,0,5,width,4,navy);
          end(length,1,5,width-2,3,glass);
          end(length,2,6,2,2,shine);
          end(length,1,5,3,1,'#709DAC');
          if(truck)end(length,5,5,1,3,steel);
        }else{
          for(const v of [1,6]){
            end(length,v,5,3,5,steel);
            end(length,v,5,3,2,silver);
          }
          end(length,5,3,1,8,navy);
        }
        if(truck){
          // Lockers and the ladder along the engine roof.
          for(const off of [1,7,13]){
            side(back+off,width,4,4,6,steel);
            for(let j=4;j<10;j++)side(back+off,width,j,4,1,j%2?'#A9B6C3':'#D9DFDD');
          }
          roof(back,2,11,n,7,navy);
          for(let i=0;i<n;i+=3)roof(back+i,3,12,1,5,silver);
          for(const j of [2,8])side(back,j,11,n,2,ice);
        }else{
          // Queensland-style green checks and a blue medical star.
          for(let j=0;j<2;j++)for(let i=0;i<n;i++)if((Math.floor(i/2)+j)%2)side(back+i,width,3+j,1,1,'#258879');
          const ax=x(back+7),ay=y(back+7,width,8);
          ['..#..','#.#.#','.###.','##.##','.###.','#.#.#','..#..'].forEach((line,j)=>{
            for(let i=0;i<line.length;i++)if(line[i]==='#')pix(ax+i-2,ay+j-3,blue);
          });
          block(back+4,3,11,6,4,1,ice,silver,steel);
          for(const u of [back+1,back+n-2])side(u,width,9,1,1,'#EB4851',true);
        }
        bumper(5);
        wheel(front+(rear?3:cab-4));wheel(back+(rear?n-4:4));
        if(truck)wheel(back+(rear?n-9:9));
        lightbar(front+(rear?2:cab-4),9);
        for(const v of [1,width-2]){
          const left=v===1,on=flashing&&phase===(left?0:2),u=rear?length-1:0;
          const a=x(u,v),b=y(u,v,12);
          rect(a,b,2,2,left?'#C71F3C':'#1758C9',true);
          if(on){
            if(night)disc(a,b,3,left?'#FF303546':'#2ABFFF46',true);
            pix(a,b,'#FFF6D8',true);
          }
        }
      }else{
        const paint=police?ice:crash?'#DD8232':'#369E9E';
        const top=police?'#FBF9E9':crash?'#F2A244':'#63B7AF';
        const dark=police?'#ADBBC9':crash?'#B0522E':'#2E6F80';
        block(0,0,1,length,width,4,top,paint,dark);
        side(0,width,1,length,1,steel);
        const a=rear?4:2,b=rear?17:15;
        block(a,1,5,b-a,width-2,4,glass,navy,glass);
        side(a+1,width-1,5,b-a-2,3,glass);
        side(a+6,width-1,5,1,3,navy);
        side(a+3,width-1,5,1,2,shine);
        // Pitch the windshield towards the bonnet.
        for(let i=0;i<3;i++){
          side(b-3+i,width-1,5,1,4-i,navy);
          for(let j=0;j<width-1;j++){
            const colour=j===0||j===width-2?navy:j===1||j===2?shine:glass;
            rect(x(b-3+i,j),y(b-3+i,j,9-i),1,2,colour);
          }
        }
        roof(a+1,1,9,b-a-4,width-2,top);
        if(police){
          side(0,width,2,length,1,blue);
          for(let i=0;i<length;i+=2)side(i,width,3+((i/2)%2),Math.min(2,length-i),1,blue);
          if(!rear)roof(16,2,5,2,6,blue);
          lightbar(a+5,9);
        }
        bumper(5);wheel(3);wheel(length-4);
        if(crash){
          // A bent bonnet and a few wisps of steam distinguish a collision
          // from a routine roadside stop, including when the car faces away.
          const hood=rear?0:15;
          for(let i=0;i<3;i++){
            const h=(i*3+phase*2)%10;
            const sx=x(hood+1,5)+((h/3)|0),sy=y(hood+1,5,8)-h;
            rect(sx,sy,3,2,'#B9C2CA');
            rect(sx-1,sy-1,3,2,'#EEEDE0');
          }
          for(let i=0;i<4;i++){
            roof(hood+i,1+i,5+(i&1),1,6-i,i&1?'#A44D34':steel);
            side(hood+i,width,3,1,1+(i&1),navy);
          }
          side(rear?length-1:0,width,3,1,1,flashing&&phase%2===0?'#FFCF6B':red,true);
        }
      }
    }else if(kind==='cone'){
      rect(0,5,6,1,navy);rect(1,4,4,1,'#DD481E');
      rect(2,0,2,4,'#F7612D');rect(2,2,2,1,ice);pix(2,0,'#FFB53A');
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
  return {sprite};
})();
