// A full suburban roundabout occupies nine saved road cells. Only the four
// edge midpoints are entrances; the other cells carry the landscaped corners.
(() => {
  'use strict';
  const dirs=[[1,0],[0,1],[-1,0],[0,-1]], key=(i,j)=>i+','+j;
  const hasOffset=r=>r?.roadStyle==='roundabout'&&Number.isInteger(r.ringX)&&Number.isInteger(r.ringY)&&Math.abs(r.ringX)<=1&&Math.abs(r.ringY)<=1;
  function collect(records) {
    const rows=Array.from(records.values()),raw=new Map(rows.map(r=>[key(r.i,r.j),r]));
    const cells=new Map(), mouths=new Map(),rings=[];
    for(const r of rows){
      if(!hasOffset(r)||r.ringX||r.ringY)continue;
      let valid=true;
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
        const t=raw.get(key(r.i+x,r.j+y));
        if(!hasOffset(t)||t.ringX!==x||t.ringY!==y)valid=false;
      }
      if(!valid)continue;
      const ring={i:r.i,j:r.j,arms:[],roadStyle:'roundabout',span:3};
      rings.push(ring);
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)cells.set(key(r.i+x,r.j+y),ring);
    }
    for(const ring of rings)for(const [d,[dx,dy]] of dirs.entries()){
      const nx=ring.i+2*dx,ny=ring.j+2*dy,neighbour=raw.get(key(nx,ny)),other=cells.get(key(nx,ny));
      if(!neighbour||other&&(other.i!==nx+dx||other.j!==ny+dy))continue;
      ring.arms.push(d);
      mouths.set(key(ring.i+dx,ring.j+dy),ring);
    }
    return {rings,cells,mouths};
  }
  function surfaceRows(rows,layout) {
    const outside=[];
    for(const r of rows){
      const id=key(r.i,r.j);
      if(layout.cells.has(id))continue;
      const open=d=>{
        const [dx,dy]=dirs[d],neighbour=key(r.i+dx,r.j+dy);
        return !layout.cells.has(neighbour)||layout.mouths.has(neighbour);
      };
      outside.push({...r,arms:r.arms?.filter(open),throughArms:r.throughArms?.filter(open)});
    }
    for(const ring of layout.rings)for(const d of ring.arms){
      const [dx,dy]=dirs[d];
      outside.push({i:ring.i+dx,j:ring.j+dy,arms:[d],roadStyle:'street',ringMouth:true});
    }
    return outside;
  }
  function trafficGraph(raw,layout,size){
    if(!layout.rings.length)return raw;
    const graph=new Map();
    for(const [id,r] of raw){
      if(layout.cells.has(key(r.i,r.j)))continue;
      r.arms=r.arms.filter(d=>{
        const [dx,dy]=dirs[d],k=key(r.i+dx,r.j+dy);
        return !layout.cells.has(k)||layout.mouths.has(k);
      });
      graph.set(id,r);
    }
    for(const ring of layout.rings){
      graph.set(ring.j*size+ring.i,ring);
      for(const d of ring.arms){
        const [dx,dy]=dirs[d];
        graph.set((ring.j+dy)*size+ring.i+dx,ring);
      }
    }
    return graph;
  }
  const tau=Math.PI*2, streetHalf=.30, circulatingRadius=.905;
  // Upright, hand-pixelled grass tree and flowering lomandra; the planting is
  // low enough that cars remain visible on the far side of the roundabout.
  const grassTree=[
    '           p        ','           p        ','           P        ','           p        ',
    '       h   s        ','       hh  s    h   ','    h   hm s   hh   ','  h hh  hmms  hm  h ',
    '   h hhm mmshhm  hh ','   mhhhmmHmHmhmhhm  ',' h  mhhHmHHhHHhhm   ','  mh mMhhHhhHhhm hm ',
    '   mmhMmHhhHHmhmhm  ',' hhhhmMmMHMmHmMmm   ','   hhhmMMSMSMmmmh   ','  hhmMMMSSSMmMhhm   ',
    '    mMM SSS  mmm    ','      m  Tt  mm     ','         Tt         ','        TTT         ',
  ];
  const lomandra=[
    '       f     ', '    f  s   h ', ' h  s hs  h  ', '  hmshms hm f',
    'h hhHhmHmhhs ',' mmHmhHmHhms ', 'hhmMHMMHmhmh ', '  mMMmmMmm   ',
  ];
  const foliage={p:'#cab779',P:'#927445',s:'#9f8b50',h:'#aabc72',H:'#8ca65a',m:'#64875a',
    M:'#436d4b',S:'#405743',T:'#665841',t:'#867256',f:'#e1bc58'};
  function plant(ctx,project,tint,i,j,pixels,scale){
    const base=project(i,j),w=pixels[0].length;
    for(let row=0;row<pixels.length;row++)for(let col=0;col<pixels[row].length;col++){
      const c=foliage[pixels[row][col]];if(!c)continue;
      ctx.fillStyle=tint(c);
      ctx.fillRect(base.x+(col-w*.5)*scale,base.y+(row-pixels.length)*scale,scale+.09,scale+.09);
    }
  }
  // Parallel offsets of one kerb line keep the walk equally wide through
  // the circular sections, the corner returns and each straight road mouth.
  function addStreetLayers(surface,ring,pavementLip,kerbLip){
    const cx=ring.i+.5,cy=ring.j+.5;
    const radius=1.151,fillet=.30,side=streetHalf+fillet;
    const along=Math.sqrt((radius+fillet)**2-side**2);
    const tangent=Math.atan2(side,along), quarter=Math.PI/2;
    const arms=[...ring.arms].sort((a,b)=>a-b);
    const parts=[];
    const circle=(start,end)=>parts.push({
      length:(end-start)*radius,
      at:(t,lip)=>{
        const angle=start+(end-start)*t;
        return [cx+(radius+lip)*Math.cos(angle),cy+(radius+lip)*Math.sin(angle)];
      }
    });
    for(let n=0;n<arms.length;n++){
      const dir=arms[n],angle=dir*quarter, [dx,dy]=dirs[dir];
      const point=(u,v)=>[cx+u*dx-v*dy,cy+u*dy+v*dx];
      const corner=(sign,t,lip)=>{
        const a=tangent+(quarter-tangent)*t;
        return point(along-(fillet-lip)*Math.cos(a),sign*(side-(fillet-lip)*Math.sin(a)));
      };
      const straight=(sign,t,lip)=>point(along+(1.5-along)*t,sign*(streetHalf+lip));
      const turnLength=fillet*(quarter-tangent);
      parts.push({length:turnLength,at:(t,l)=>corner(-1,t,l)},
        {length:1.5-along,at:(t,l)=>straight(-1,t,l)},
        {mouth:true,length:0,at:(t,l)=>point(1.5,(2*t-1)*(streetHalf+l))},
        {length:1.5-along,at:(t,l)=>straight(1,1-t,l)},
        {length:turnLength,at:(t,l)=>corner(1,1-t,l)});
      const next=n+1<arms.length?arms[n+1]*quarter:(arms[0]+4)*quarter;
      circle(angle+tangent,next-tangent);
    }
    if(!arms.length)circle(0,tau);
    function trace(path,part,lip,start,end){
      const count=Math.max(1,Math.ceil(Math.abs(end-start)*part.length/.04));
      for(let k=1;k<=count;k++)path.lineTo(...part.at(start+(end-start)*k/count,lip));
    }
    for(const [layer,lip] of [['pavement',pavementLip],['kerb',kerbLip],['gutter',.010],['asphalt',-.026]]){
      const path=surface[layer];
      path.moveTo(...parts[0].at(0,lip));
      for(const part of parts)trace(path,part,lip,0,1);
      path.closePath();
    }
    let panel=ring.i+ring.j;
    for(const part of parts){
      if(part.mouth)continue;
      const slabs=Math.max(1,Math.round(part.length/.25));
      for(let n=0;n<slabs;n++,panel++){
        const start=n/slabs,end=(n+1)/slabs;
        surface.joints.moveTo(...part.at(start,.012));
        surface.joints.lineTo(...part.at(start,pavementLip));
        if((panel&3)!==0)continue;
        const path=surface.slabPanels;
        path.moveTo(...part.at(start,.023));trace(path,part,.023,start,end);
        path.lineTo(...part.at(end,pavementLip));trace(path,part,pavementLip,end,start);path.closePath();
      }
    }
  }
  function paintRingSurface(ctx,rings,project,zoom,tint,materials={}){
    if(!rings?.length)return;
    const o=project(0,0),x=project(1,0),y=project(0,1);
    ctx.save();ctx.transform(x.x-o.x,x.y-o.y,y.x-o.x,y.y-o.y,o.x,o.y);
    const color=hex=>tint(hex);
    const paintColor=materials.marking||'#cacebd';
    for(const ring of rings){
      ctx.save();ctx.translate(ring.i+.5,ring.j+.5);
      function dot(x,y,r,col){
        ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=color(col);ctx.fill();
      }
      function poly(points,col){
        ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);ctx.closePath();ctx.fillStyle=color(col);ctx.fill();
      }
      for(const d of ring.arms){
        ctx.save();ctx.rotate(d*Math.PI/2);
        const h=streetHalf-.026;
        // Raised splitter islands guide inbound traffic to the clockwise ring.
        const kerb=[[1.13,.004],[1.155,-.046],[1.235,-.056],[1.45,-.018],[1.476,.002],[1.442,.022],[1.217,.075],[1.153,.061]];
        poly(kerb,'#777d77');poly(kerb.map(([a,b])=>[a-.008,b-.011]),'#ccc8af');
        poly([[1.19,-.032],[1.36,-.012],[1.37,.004],[1.213,.037],[1.173,.025]],'#a9ac99');
        // An entering driver on this arm faces toward the centre, on +y in
        // the arm's local coordinates. The bar runs across that lane where
        // vehicles start to deflect around the splitter, clear of the exit.
        for(let k=0;k<3;k++){
          const y=.082+k*.081,x=1.263+y*.19;
          poly([[x,y],[x-.041,y+.008],[x-.030,y+.067],[x+.011,y+.059]],paintColor);
        }
        // A tiny kerb-side drainage grate sits outside the vehicle paths.
        if(zoom>=.9){
          poly([[1.42,-h],[1.33,-h-.009],[1.33,-h+.036],[1.42,-h+.038]],'#525957');
          for(let n=0;n<3;n++)poly([[1.342+n*.025,-h+.001],[1.352+n*.025,-h+.002],[1.352+n*.025,-h+.027],[1.342+n*.025,-h+.026]],'#353c3b');
        }
        ctx.restore();
      }
      // Construct both the shaft and the arrowhead in the circulating
      // driver's local frame. The same map-to-screen transform as the
      // roadway then preserves the direction at every camera rotation.
      if(ring.arms.length){
        for(let n=0;n<4;n++){
          const angle=(n+.38)*Math.PI/2,rx=Math.cos(angle),ry=Math.sin(angle);
          const xy=(along,across)=>[(circulatingRadius+across)*rx-along*ry,(circulatingRadius+across)*ry+along*rx];
          poly([xy(-.154,-.030),xy(.004,-.030),xy(.004,-.083),xy(.154,0),
            xy(.004,.083),xy(.004,.030),xy(-.154,.030)],paintColor);
        }
      }
      // Shallow truck apron with radial expansion joints and a planted centre.
      dot(.012,.019,.654,'#333e40');dot(0,0,.656,'#9c9a89');dot(-.007,-.008,.639,'#cfbc9b');
      dot(-.006,-.008,.591,'#c4ae8f');
      for(let n=0;n<16;n++){
        const a=n*tau/16,b=a+.027,c=Math.cos(a),s=Math.sin(a);
        poly([[.516*c,.516*s],[.628*c,.628*s],[.628*Math.cos(b),.628*Math.sin(b)]],'#9f9581');
      }
      dot(-.006,-.009,.520,'#777c68');dot(-.014,-.018,.502,'#c0b9a1');
      dot(-.014,-.018,.478,'#718c53');dot(-.038,-.050,.43,'#80995a');
      const islands=[[-.22,-.10,.095],[-.13,-.22,.082],[.02,-.24,.074],[.21,-.11,.069],
        [.13,.04,.095],[.23,.19,.08],[-.025,.20,.088],[-.24,.13,.077]];
      for(const [bx,by,f] of islands){
        // Stepped crowns and tufts survive the game's low-resolution pass.
        poly([[bx-f,by],[bx-.3*f,by-.48*f],[bx+.73*f,by-.29*f],[bx+1.17*f,by+.31*f],[bx+.54*f,by+.78*f],[bx-.51*f,by+.72*f]],'#4e6644');
        poly([[bx-.85*f,by-.04*f],[bx-.56*f,by-.65*f],[bx+.18*f,by-.89*f],[bx+.77*f,by-.46*f],[bx+.87*f,by+.1*f],[bx+.12*f,by+.46*f],[bx-.67*f,by+.34*f]],'#63804c');
        poly([[bx-.65*f,by-.22*f],[bx-.42*f,by-.62*f],[bx+.08*f,by-.73*f],[bx+.41*f,by-.44*f],[bx+.09*f,by-.23*f]],'#91a667');
      }
      poly([[-.17,.016],[-.105,-.034],[.024,-.064],[.091,-.025],[.066,.05],[-.036,.084],[-.144,.075]],'#8f8671');
      poly([[-.159,.0],[-.098,-.058],[.02,-.081],[.084,-.037],[-.008,.011],[-.115,.039]],'#b3a58b');
      ctx.restore();
    }
    ctx.restore();
    const basis=Math.max(Math.abs(x.x-o.x),Math.abs(y.x-o.x))/32;
    for(const ring of rings){
      const cx=ring.i+.5,cy=ring.j+.5;
      plant(ctx,project,tint,cx-.11,cy-.08,grassTree,basis*.70);
      plant(ctx,project,tint,cx+.23,cy+.11,lomandra,basis*.60);
      plant(ctx,project,tint,cx-.12,cy+.24,lomandra,basis*.51);
    }
  }
  const sprites=new WeakMap();
  function paint(ctx,rings,project,zoom,tint,materials={}){
    if(!rings?.length)return;
    if(typeof document==='undefined'){paintRingSurface(ctx,rings,project,zoom,tint,materials);return;}
    const o=project(0,0),x=project(1,0),y=project(0,1);
    const ax=x.x-o.x,ay=x.y-o.y,bx=y.x-o.x,by=y.y-o.y;
    const scale=Math.max(Math.abs(ax),Math.abs(bx))/32;
    if(!scale)return;
    if(scale > 1.25){paintRingSurface(ctx,rings,project,zoom,tint,materials);return;}
    const dx=Math.sign(ax)*32,dy=Math.sign(ay)*16,ex=Math.sign(bx)*32,ey=Math.sign(by)*16;
    const stampKey=[dx,dy,ex,ey,tint('#718c53'),tint(materials.asphalt||'#414b52')].join(',');
    ctx.save();ctx.imageSmoothingEnabled=false;
    for(const ring of rings){
      let cached=sprites.get(ring);
      if(!cached||cached.key!==stampKey){
        const art=document.createElement('canvas');art.width=144;art.height=92;
        const c=art.getContext('2d',{willReadFrequently:true});
        const native=(i,j)=>({x:72+dx*(i-ring.i-.5)+ex*(j-ring.j-.5),y:46+dy*(i-ring.i-.5)+ey*(j-ring.j-.5)});
        const swatches=new Set();
        paintRingSurface(c,[ring],native,1,col=>{const value=tint(col);swatches.add(value);return value;},materials);
        if([...swatches].every(col=>/^#[0-9a-f]{6}$/i.test(col))){
          const img=c.getImageData(0,0,144,92),pixels=img.data;
          const palette=[...swatches].map(hex=>parseInt(hex.slice(1),16)),lookup=new Map(palette.map(n=>[n,n]));
          for(let i=0;i<pixels.length;i+=4){
            if(pixels[i+3]<104){pixels[i+3]=0;continue;}
            const r=pixels[i],g=pixels[i+1],b=pixels[i+2],value=r*65536+g*256+b;
            let match=lookup.get(value);
            if(match===undefined){
              let best=Infinity;
              for(const rgb of palette){
                const delta=(r-(rgb>>16))**2+(g-((rgb>>8)&255))**2+(b-(rgb&255))**2;
                if(delta<best){best=delta;match=rgb;}
              }
              lookup.set(value,match);
            }
            pixels[i]=match>>16;pixels[i+1]=(match>>8)&255;pixels[i+2]=match&255;pixels[i+3]=255;
          }
          c.putImageData(img,0,0);
        }
        cached={key:stampKey,art};sprites.set(ring,cached);
      }
      const at=project(ring.i+.5,ring.j+.5);
      ctx.drawImage(cached.art,at.x-72*scale,at.y-46*scale,144*scale,92*scale);
    }
    ctx.restore();
  }
  const api={collect,surfaceRows,trafficGraph,addStreetLayers,paint};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  globalThis.BBRoundabout=api;
})();
