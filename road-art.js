// Built once per street layout. Geometry is in tile units so the game, Studio
// map and build cards use identical road mouths and markings at every zoom.
(() => {
  'use strict';
  const directions = [[1,0], [0,1], [-1,0], [0,-1]];
  const widths = {street:.30, roundabout:.343};
  const materials = Object.freeze({concrete:'#b7b7a9', kerb:'#868e88', asphalt:'#414b52', marking:'#cacebd', slab:'#c2c2b6', joint:'#89938c', gutter:'#50595b', shadow:'#858d87'});
  // Model coordinates use 16 units per city tile. Straight footpaths have
  // four slab divisions per tile, which also keeps joints aligned across lots.
  function footpathColour(x,y){
    const col=Math.floor(x/4),row=Math.floor(y/4);
    if(x-col*4<.4||y-row*4<.4)return materials.joint;
    return ((col+3*row)%5===0)?materials.slab:materials.concrete;
  }

  const stopLine=.442, yieldLine=.444;
  const quarter = Math.PI / 2;
  const bezier = .55228475;
  const corners = [[0,0,3,2], [1,0,0,3], [1,1,1,0], [0,1,2,1]];

  function styleOf(value) {
    return value==='roundabout' ? 'roundabout' : 'street';
  }

  // Paved lots end on the tile boundary. Take the outer slab up to that same
  // edge so a strip of the underlying terrain cannot show through the join.
  const kerbLip=.030;
  const pavementLip=style=>.5-widths[styleOf(style)];
  const pavementWidth=pavementLip('street')-kerbLip;

  function asphaltInset(style) {
    return .5-widths[styleOf(style)]+.026;
  }

  function circle(path, x, y, r) {
    path.moveTo(x+r,y);
    path.arc(x,y,r,0,2*Math.PI);
    path.closePath();
  }

  function line(path, x1, y1, x2, y2) {
    path.moveTo(x1,y1);
    path.lineTo(x2,y2);
  }

  // The two open edges share an exact quarter ellipse. The controls are
  // tangent to the adjoining straight on both sides, including width changes.
  function bend(path, cx, cy, first, second, h1, h2) {
    let [ax,ay] = directions[first], [bx,by] = directions[second];
    if (bx*ay-by*ax < 0) {
      [ax,bx]=[bx,ax]; [ay,by]=[by,ay]; [h1,h2]=[h2,h1];
    }
    const x=cx+(ax+bx)/2, y=cy+(ay+by)/2;
    const ux=-bx, uy=-by, vx=-ax, vy=-ay;
    function point(ru,rv) { return [x+ux*ru+vx*rv,y+uy*ru+vy*rv]; }
    const outerA=.5+h1, outerB=.5+h2, innerA=.5-h1, innerB=.5-h2;
    path.moveTo(...point(outerA,0));
    path.bezierCurveTo(...point(outerA,bezier*outerB),...point(bezier*outerA,outerB),...point(0,outerB));
    path.lineTo(...point(0,innerB));
    path.bezierCurveTo(...point(bezier*innerA,innerB),...point(innerA,bezier*innerB),...point(innerA,0));
    path.closePath();
  }

  function armPoint(cx,cy,dir,along,across) {
    const [dx,dy]=directions[dir];
    return [cx+along*dx-across*dy, cy+along*dy+across*dx];
  }

  function cap(path,cx,cy,dir,h,endWidth) {
    const pt=(a,b)=>armPoint(cx,cy,dir,a,b);
    path.moveTo(...pt(.5,-h)); path.lineTo(...pt(.5,h));
    path.bezierCurveTo(...pt(.31,h),...pt(.22,endWidth),...pt(0,endWidth));
    path.bezierCurveTo(...pt(-bezier*endWidth,endWidth),...pt(-endWidth,bezier*endWidth),...pt(-endWidth,0));
    path.bezierCurveTo(...pt(-endWidth,-bezier*endWidth),...pt(-bezier*endWidth,-endWidth),...pt(0,-endWidth));
    path.bezierCurveTo(...pt(.22,-endWidth),...pt(.31,-h),...pt(.5,-h));
    path.closePath();
  }

  function ringSurface(path,cx,cy,arms,half,lip) {
    circle(path,cx,cy,Math.min(.496,.449+lip));
    for(const dir of arms) {
      const h=half(dir)+lip, pt=(a,b)=>armPoint(cx,cy,dir,a,b);
      path.moveTo(...pt(.5,-h)); path.lineTo(...pt(.5,h));
      path.bezierCurveTo(...pt(.37,h),...pt(.32,.34+lip),...pt(.22,.346+lip));
      path.lineTo(...pt(.22,-.346-lip));
      path.bezierCurveTo(...pt(.32,-.34-lip),...pt(.37,-h),...pt(.5,-h));
      path.closePath();
    }
  }

  function junction(path,i,j,has,half,lip,bodyHalf,roadAt) {
    // Shared corners in legacy blocks and facility forecourts are filled once
    // as a single paved area. Footpaths only enter a corner exposed to grass.
    for(let k=0;k<4;k++) {
      const [x,y,a,b]=corners[k], [ax,ay]=directions[a], [bx,by]=directions[b];
      const prev=has[a], next=has[b];
      const insetA=.5-(next?half(b):bodyHalf)-lip, insetB=.5-(prev?half(a):bodyHalf)-lip;
      const cx=i+x-(prev?0:insetA)*ax-(next?0:insetB)*bx;
      const cy=j+y-(prev?0:insetA)*ay-(next?0:insetB)*by;
      let ra=0,rb=0;
      if(prev&&next&&!roadAt(i+ax+bx,j+ay+by)){ra=insetA;rb=insetB;}
      else if(!prev&&!next){ra=rb=.11;}
      const ex=cx-ra*ax,ey=cy-ra*ay;
      if(k===0)path.moveTo(ex,ey);else path.lineTo(ex,ey);
      if(prev&&next)path.quadraticCurveTo(cx-ra*ax-rb*bx,cy-ra*ay-rb*by,cx-rb*bx,cy-rb*by);
      else path.quadraticCurveTo(cx,cy,cx-rb*bx,cy-rb*by);
    }
    path.closePath();
  }

  // Paths are drawn from the inbound lane only. The player drives on the left,
  // so the inbound lane is on the clockwise side of each outward-facing arm.
  function giveWay(path,cx,cy,dir,h) {
    const pt=(v)=>armPoint(cx,cy,dir,yieldLine,v);
    line(path,...pt(.037),...pt(h*.47));
    line(path,...pt(h*.62),...pt(h-.025));
  }

  function bendLine(path,cx,cy,arms,r,from,to) {
    const [a,b]=arms.map(d=>directions[d]);
    const ox=cx+(a[0]+b[0])*.5,oy=cy+(a[1]+b[1])*.5;
    const start=Math.atan2(-b[1],-b[0]),sign=b[0]*a[1]-b[1]*a[0];
    const u=start+sign*quarter*from,v=start+sign*quarter*to;
    path.moveTo(ox+r*Math.cos(u),oy+r*Math.sin(u));
    path.arc(ox,oy,r,u,v,sign<0);
  }

  function junctionControl(road,roadAt){
    const arms=road.throughArms??road.arms??[];
    if(road.roadStyle==='roundabout')return {type:'roundabout',axis:0};
    if(road.unmarked||road.ringMouth||arms.length<3)return {type:'none',axis:0};
    const neighbours=arms.map(dir=>{
      const [dx,dy]=directions[dir];
      return roadAt?.(road.i+dx,road.j+dy);
    });
    // A gate can open the pavement without becoming a public driving approach.
    if(arms.filter((_,n)=>!neighbours[n]?.unmarked).length<3)return {type:'none',axis:0};
    const signalArms=arms.filter((dir,n)=>{
      const near=neighbours[n];
      return !near?.unmarked&&!near?.ringMouth&&near?.roadStyle!=='roundabout'
        &&(near?.throughArms??near?.arms??[]).length<3;
    });
    return {type:'signals',axis:0,signalArms,phaseI:road.i,phaseJ:road.j};
  }

  function assignJunctionControls(roads,roadAt){
    const pending=new Set();
    for(const road of roads.values()){
      if(road.span===3)continue;
      road.control=junctionControl(road,roadAt);
      if(road.control.type==='signals')pending.add(road);
    }
    // Connected crossings use the same clock on every exterior approach. Choose
    // the northernmost then westernmost tile, independent of road build order.
    for(const start of pending){
      const group=[start];
      let anchor=start;
      pending.delete(start);
      for(let n=0;n<group.length;n++){
        const road=group[n];
        if(road.j<anchor.j||(road.j===anchor.j&&road.i<anchor.i))anchor=road;
        for(const dir of road.throughArms??road.arms){
          const [dx,dy]=directions[dir],next=roadAt(road.i+dx,road.j+dy);
          if(pending.delete(next))group.push(next);
        }
      }
      for(const road of group){
        road.control.phaseI=anchor.i;
        road.control.phaseJ=anchor.j;
      }
    }
  }

  function laneLines(surface,road,style,arms,half,control) {
    if(road.unmarked)return;
    const cx=road.i+.5,cy=road.j+.5;
    if(style==='roundabout'){
      for(const dir of arms)giveWay(surface.stopBars,cx,cy,dir,half(dir));
      circle(surface.apron,cx,cy,.168);
      circle(surface.islandKerb,cx,cy,.143);
      circle(surface.islandLawn,cx,cy,.118);
      circle(surface.planting,cx-.024,cy+.019,.057);
      return;
    }
    if(arms.length>=3){
      for(const dir of arms){
        if(control.type!=='signals'||!control.signalArms.includes(dir))continue;
        const pt=v=>armPoint(cx,cy,dir,stopLine,v);
        line(surface.stopBars,...pt(.035),...pt(half(dir)-.035));
      }
    }else if(arms.length===2){
      if((arms[0]+2)%4===arms[1]){
        line(surface.markings,...armPoint(cx,cy,arms[0],-.10,0),...armPoint(cx,cy,arms[0],.12,0));
      }else bendLine(surface.markings,cx,cy,arms,.5,.40,.62);
    }
  }

  function polygon(path,points){
    path.moveTo(...points[0]);
    for(const p of points.slice(1))path.lineTo(...p);
    path.closePath();
  }

  // Concrete is laid as separate slabs. Its joints wrap around the outer
  // radius of a turn and run across a straight footpath, never down its centre.
  function streetscape(s,road,arms,half,seed){
    const cx=road.i+.5,cy=road.j+.5;
    const pt=(dir,along,across)=>armPoint(cx,cy,dir,along,across);
    function seam(a,b){line(s.joints,...a,...b);}
    function slab(dir,side,from,to,h,w){
      polygon(s.slabPanels,[pt(dir,from,side*h),pt(dir,to,side*h),
        pt(dir,to,side*w),pt(dir,from,side*w)]);
    }
    const curved=arms.length===2&&(arms[0]+2)%4!==arms[1];
    if(curved){
      const [a,b]=arms.map(d=>directions[d]);
      const x=cx+(a[0]+b[0])/2,y=cy+(a[1]+b[1])/2;
      for(let n=0;n<5;n++){
        const theta=n*Math.PI/10,rx=-b[0]*Math.cos(theta)-a[0]*Math.sin(theta),ry=-b[1]*Math.cos(theta)-a[1]*Math.sin(theta);
        seam([x+.76*rx,y+.76*ry],[x+.997*rx,y+.997*ry]);
        if(n%2===0)seam([x+.01*rx,y+.01*ry],[x+.29*rx,y+.29*ry]);
      }
    }else if(arms.length>0){
      for(const dir of arms){
        for(const side of [-1,1]){
          const h=half(dir);
          seam(pt(dir,.26,side*(h+.012)),pt(dir,.26,side*.499));
          seam(pt(dir,.499,side*(h+.012)),pt(dir,.499,side*.499));
          if(((seed+dir+side)&3)===0)slab(dir,side,.27,.492,h+.023,.498);
        }
        if(arms.length>=3){
          // Broad diagonal cuts at pedestrian ramps follow the corner return.
          const adjacent=(dir+1)%4;
          if(arms.includes(adjacent)){
            // A short folded ramp at each occupied corner is flush with the
            // gutter. Its pale slab and scored edge distinguish the crossing.
            polygon(s.ramps,[pt(dir,.432,.37),pt(dir,.487,.384),pt(dir,.487,.463),pt(dir,.431,.447)]);
            seam(pt(dir,.32,.32),pt(dir,.495,.495));
          }
        }
      }
      if(arms.length===1){
        const d=arms[0];
        for(const theta of [0,Math.PI/4,Math.PI/2,Math.PI*.75,Math.PI]){
          seam(pt(d,-.25*Math.sin(theta),.25*Math.cos(theta)),pt(d,-.5*Math.sin(theta),.5*Math.cos(theta)));
        }
      }
    }
    if(arms.length===2&&!curved&&seed%6===0){
      const dir=arms[seed%2],h=half(dir);
      // A cast iron grate occupies the gutter on one side of an occasional block.
      const slot=(path,start,end,inside,outside)=>polygon(path,[pt(dir,start,inside),pt(dir,end,inside),pt(dir,end,outside),pt(dir,start,outside)]);
      slot(s.drainFrame,-.14,.08,h-.036,h+.016);
      for(const u of [-.118,-.055,.008])slot(s.drainSlats,u,u+.026,h-.029,h+.005);
    }
  }

  function makeRoadSurface(roads,roadAt) {
    let rows=Array.from(roads.values());
    const byPoint=new Map(), roundaboutArt=globalThis.BBRoundabout;
    const junctions=roundaboutArt?.collect(rows);
    if(junctions?.rings.length)rows=roundaboutArt.surfaceRows(rows,junctions);
    for(const road of rows)byPoint.set(road.i+','+road.j,road);
    const nativeRoadAt=roadAt || ((i,j)=>byPoint.has(i+','+j));
    roadAt=junctions?.rings.length
      ? (i,j)=>junctions.cells.has(i+','+j)?junctions.mouths.has(i+','+j):nativeRoadAt(i,j)
      : nativeRoadAt;
    const surface={footprint:{iMin:Infinity,jMin:Infinity,iMax:-Infinity,jMax:-Infinity},roundabouts:junctions?.rings};
    const getRoad=(i,j)=>byPoint.get(i+','+j);
    for(const layer of ['pavement','kerb','gutter','asphalt','markings','stopBars','joints','slabPanels','ramps','aggregate','wear','drainFrame','drainSlats','apron','islandKerb','islandLawn','planting']){
      surface[layer]=new Path2D();
    }
    for(const road of rows){
      if(road.ringMouth)continue;
      const {i,j}=road, cx=i+.5,cy=j+.5,style=styleOf(road.roadStyle);
      const footprint=surface.footprint;
      footprint.iMin=Math.min(footprint.iMin,i);footprint.jMin=Math.min(footprint.jMin,j);
      footprint.iMax=Math.max(footprint.iMax,i+1);footprint.jMax=Math.max(footprint.jMax,j+1);
      const has=directions.map(([dx,dy])=>!!roadAt(i+dx,j+dy));
      const arms=[0,1,2,3].filter(d=>has[d]), baseHalf=widths[style];
      const widthsAtEdge=directions.map(([dx,dy],d)=>{
        if(!has[d])return baseHalf;
        const other=byPoint.get((i+dx)+','+(j+dy));
        // Missing on-map neighbours may be open facility gates. Their mouths
        // use the standard street width in the model and on the city surface.
        return other?(baseHalf+widths[styleOf(other.roadStyle)])/2:widths.street;
      });
      const half=d=>widthsAtEdge[d];
      // A diagonal cell can complete an old 2×2 paved plaza. Its interior
      // corner should stay filled even when the two cardinal arms form a bend.
      const inside=arms.length===2&&roadAt(i+directions[arms[0]][0]+directions[arms[1]][0],j+directions[arms[0]][1]+directions[arms[1]][1]);
      function shape(path,lip){
        if(road.unmarked){junction(path,i,j,has,half,lip,baseHalf,roadAt);return;}
        if(style==='roundabout'){ringSurface(path,cx,cy,arms,half,lip);return;}
        if(arms.length===1){cap(path,cx,cy,arms[0],half(arms[0])+lip,baseHalf+lip);return;}
        if(arms.length===2 && (arms[0]+2)%4!==arms[1] && !inside){
          bend(path,cx,cy,arms[0],arms[1],half(arms[0])+lip,half(arms[1])+lip);return;
        }
        junction(path,i,j,has,half,lip,baseHalf,roadAt);
      }
      // A fully paved facility forecourt joins the existing lot at full width.
      if(road.unmarked)surface.pavement.rect(i,j,1,1);
      else shape(surface.pavement,pavementLip(style));
      shape(surface.kerb,kerbLip);shape(surface.gutter,.010);shape(surface.asphalt,-.026);
      const traffic=road.throughArms || road.arms || arms;
      laneLines(surface,road,style,traffic,half,junctionControl(road,getRoad));
      if(!road.unmarked){
        const seed=Math.abs(Math.imul(i+11,73856093)^Math.imul(j+3,19349663));
        streetscape(surface,road,arms,half,seed);
        // Sparse rectangular patches of older aggregate. Groups of 2-3 pixels
        // read as areas of worn seal at game scale; no scattered bright noise.
        const dir=arms[seed%Math.max(1,arms.length)]||0;
        const pt=(u,v)=>armPoint(cx,cy,dir,u,v);
        if(seed%3===1)polygon(surface.wear,[pt(.09,.13),pt(.22,.13),pt(.22,.162),pt(.15,.162),pt(.15,.18),pt(.09,.18)]);
        if(seed%5===0){
          polygon(surface.aggregate,[pt(-.30,-.15),pt(-.12,-.15),pt(-.12,-.06),pt(-.30,-.06)]);
          polygon(surface.wear,[pt(-.283,-.135),pt(-.137,-.135),pt(-.137,-.08),pt(-.283,-.08)]);
        }
      }
    }
    for(const ring of junctions?.rings||[]){
      roundaboutArt.addStreetLayers(surface,ring,pavementLip('street'),kerbLip);
      const b=surface.footprint;
      b.iMin=Math.min(b.iMin,ring.i-1);b.iMax=Math.max(b.iMax,ring.i+2);
      b.jMin=Math.min(b.jMin,ring.j-1);b.jMax=Math.max(b.jMax,ring.j+2);
    }
    return surface;
  }

  function drawMaterialLayers(ctx,surface,project,zoom,tint) {
    const o=project(0,0),x=project(1,0),y=project(0,1);
    ctx.save();
    ctx.transform(x.x-o.x,x.y-o.y,y.x-o.x,y.y-o.y,o.x,o.y);
    function fill(path,color){ctx.fillStyle=tint(color);ctx.fill(path);}
    function stroke(path,color,width){ctx.strokeStyle=tint(color);ctx.lineWidth=width;ctx.stroke(path);}
    ctx.save();ctx.translate(.027,.027);fill(surface.pavement,'#768077');ctx.restore();
    if(surface.lotContacts){
      // Extend only an existing pavement edge. A curved street beside a lot
      // keeps its curved silhouette through the uncovered part of the tile.
      ctx.save();ctx.clip(surface.lotContacts);
      stroke(surface.pavement,materials.concrete,.11);ctx.restore();
    }
    fill(surface.pavement, materials.concrete);
    ctx.save();ctx.clip(surface.pavement);
    fill(surface.slabPanels,materials.slab);fill(surface.ramps,'#c7c5b6');
    stroke(surface.joints,materials.joint,.029);
    ctx.restore();
    fill(surface.kerb,'#d1d1c3');
    ctx.save();ctx.translate(-.009,-.009);fill(surface.gutter,materials.kerb);ctx.restore();
    fill(surface.gutter,materials.gutter);fill(surface.asphalt,materials.asphalt);
    fill(surface.wear,'#49545b');fill(surface.aggregate,'#354149');
    fill(surface.drainFrame,'#313d42');fill(surface.drainSlats,'#78817e');
    ctx.lineCap='butt';ctx.lineJoin='round';
    stroke(surface.markings,materials.marking,.038);stroke(surface.stopBars,materials.marking,.034);
    fill(surface.apron,'#788279');fill(surface.islandKerb,'#c4c5b6');fill(surface.islandLawn,'#8da568');
    fill(surface.planting,'#597f56');
    if(surface.parkingPaint)fill(surface.parkingPaint,materials.marking);
    ctx.restore();
  }

  // The sprite models have hard pixel silhouettes. Snap antialiased canvas
  // coverage to our small material palette once at bake time so stretched
  // kerbs do not become a smooth blurry strip next to those models.
  function snapPixels(ctx,w,h,tint){
    const colors=[...new Set([...Object.values(materials),'#768077','#c7c5b6','#d1d1c3','#49545b','#354149','#313d42','#78817e','#788279','#c4c5b6','#8da568','#597f56'].map(tint))];
    if(colors.some(c=>!/^#[0-9a-f]{6}$/i.test(c)))return;
    const palette=colors.map(c=>Number.parseInt(c.slice(1),16));
    const image=ctx.getImageData(0,0,w,h), data=image.data, matches=new Map(palette.map(rgb=>[rgb,rgb]));
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]<120){data[i+3]=0;continue;}
      data[i+3]=255;
      const key=(data[i]<<16)|(data[i+1]<<8)|data[i+2];
      let best=matches.get(key);
      if(best===undefined){
        let distance=Infinity;
        for(const rgb of palette){
          const dr=data[i]-(rgb>>16),dg=data[i+1]-((rgb>>8)&255),db=data[i+2]-(rgb&255);
          const error=dr*dr+dg*dg*2+db*db;
          if(error<distance){distance=error;best=rgb;}
        }
        matches.set(key,best);
      }
      data[i]=best>>16;data[i+1]=(best>>8)&255;data[i+2]=best&255;
    }
    ctx.putImageData(image,0,0);
  }

  // Rasterise in the same fixed two-to-one grid as a building sprite. A zoom
  // enlarges the original kerb pixels; it never smooths them into a vector line.
  // Only chunks near the camera are kept, even on old saves with roads at
  // opposite corners of the island.
  const pixels = new WeakMap();
  let bakes=0;
  function drawPixelLayers(ctx,surface,project,zoom,tint,view) {
    const o=project(0,0),x=project(1,0),y=project(0,1);
    const dx=x.x-o.x,dy=x.y-o.y,ex=y.x-o.x,ey=y.y-o.y;
    const scale=Math.abs(dx)/32;
    const transform=ctx.getTransform?.();
    // At close zoom the original paths retain the kerb curves and fine paint lines.
    if(scale > 1.25 || surface.parkingPaint || !transform || !scale || Math.abs(Math.abs(dy)*2-Math.abs(dx))>.01 ||
       Math.abs(Math.abs(ey)*2-Math.abs(ex))>.01 || Math.abs(Math.abs(ex)-Math.abs(dx))>.01 ||
       transform.b || transform.c || transform.a<=0 || transform.d<=0 ||
       (typeof OffscreenCanvas==='undefined' && typeof document==='undefined')) {
      drawMaterialLayers(ctx,surface,project,zoom,tint);return;
    }
    const xmax=(ctx.canvas.width-transform.e)/transform.a, ymax=(ctx.canvas.height-transform.f)/transform.d;
    const orientation=[Math.sign(dx),Math.sign(dy),Math.sign(ex),Math.sign(ey)];
    const b=surface.footprint;
    if(!Number.isFinite(b.iMin))return;
    const xs=[orientation[0]*b.iMin,orientation[0]*b.iMax],xt=[orientation[2]*b.jMin,orientation[2]*b.jMax];
    const ys=[orientation[1]*b.iMin,orientation[1]*b.iMax],yt=[orientation[3]*b.jMin,orientation[3]*b.jMax];
    const left=Math.max(Math.floor((-transform.e/transform.a-o.x)/scale),(Math.min(...xs)+Math.min(...xt))*32-64);
    const top=Math.max(Math.floor((-transform.f/transform.d-o.y)/scale),(Math.min(...ys)+Math.min(...yt))*16-32);
    const right=Math.min(Math.ceil((xmax-o.x)/scale),(Math.max(...xs)+Math.max(...xt))*32+64);
    const bottom=Math.min(Math.ceil((ymax-o.y)/scale),(Math.max(...ys)+Math.max(...yt))*16+32);
    if(right<=left||bottom<=top)return;
    const key=orientation.join(',')+tint(materials.concrete);
    let cache=pixels.get(surface);
    if(!cache||cache.key!==key){cache={key,chunks:new Map()};pixels.set(surface,cache);bakes++;}
    // Only the chunks under the area being painted, when the caller names it.
    let x0=left,y0=top,x1=right,y1=bottom;
    if(view){
      x0=Math.max(x0,Math.floor((view.x0-o.x)/scale));y0=Math.max(y0,Math.floor((view.y0-o.y)/scale));
      x1=Math.min(x1,Math.ceil((view.x1-o.x)/scale));y1=Math.min(y1,Math.ceil((view.y1-o.y)/scale));
      if(x1<=x0||y1<=y0)return;
    }
    const c0=Math.floor(x0/CHUNK),c1=Math.floor((x1-1)/CHUNK),r0=Math.floor(y0/CHUNK),r1=Math.floor((y1-1)/CHUNK);
    // Detached full-map thumbnails or ultra-wide exports can need very many
    // chunks. Use native paths instead of holding that many bitmaps.
    if((c1-c0+1)*(r1-r0+1)>MAX_CHUNKS){drawMaterialLayers(ctx,surface,project,zoom,tint);return;}
    ctx.save();ctx.imageSmoothingEnabled=false;
    for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){
      const id=c+','+r;
      let chunk=cache.chunks.get(id);
      if(chunk)cache.chunks.delete(id);
      else chunk=bakeChunk(surface,orientation,tint,c*CHUNK,r*CHUNK);
      if(!chunk){ctx.restore();drawMaterialLayers(ctx,surface,project,zoom,tint);return;}
      // Most recently used last, so the oldest chunk is dropped first.
      cache.chunks.set(id,chunk);
      // Shared edges come from one formula, so neighbours neither gap nor overlap.
      const left=o.x+c*CHUNK*scale,top=o.y+r*CHUNK*scale;
      ctx.drawImage(chunk,left,top,o.x+(c+1)*CHUNK*scale-left,o.y+(r+1)*CHUNK*scale-top);
    }
    ctx.restore();
    while(cache.chunks.size>MAX_CHUNKS)cache.chunks.delete(cache.chunks.keys().next().value);
  }
  // Fixed world-aligned chunks. Each is baked once, with one small pixel
  // readback, and reused for as long as it stays near the camera.
  const CHUNK=512,MAX_CHUNKS=32;
  function bakeChunk(surface,orientation,tint,left,top){
    const make=()=>(typeof OffscreenCanvas!=='undefined')?new OffscreenCanvas(CHUNK,CHUNK):document.createElement('canvas');
    const scratch=make();
    if(scratch.width!==CHUNK)scratch.width=CHUNK;
    if(scratch.height!==CHUNK)scratch.height=CHUNK;
    const target=scratch.getContext('2d',{willReadFrequently:true});
    if(!target)return null;
    const native=(i,j)=>({
      x:(orientation[0]*i+orientation[2]*j)*32-left,
      y:(orientation[1]*i+orientation[3]*j)*16-top
    });
    drawMaterialLayers(target,surface,native,1,tint);
    snapPixels(target,CHUNK,CHUNK,tint);
    // Readback canvases live in CPU memory and are uploaded again on every
    // draw. Keep the finished chunk on an ordinary canvas the GPU can hold.
    const held=make();held.width=CHUNK;held.height=CHUNK;
    const heldContext=held.getContext('2d');
    if(!heldContext)return scratch;
    heldContext.drawImage(scratch,0,0);
    return held;
  }

  // view, when given, is the area being painted in the context's user space.
  function paintRoadSurface(ctx,surface,project,zoom,tint,view){
    drawPixelLayers(ctx,surface,project,zoom,tint,view);
    if(surface.roundabouts?.length)globalThis.BBRoundabout.paint(ctx,surface.roundabouts,project,zoom,tint,materials);
  }

  function drawThumb(ctx,style) {
    const {width,height}=ctx.canvas;
    const fullRing=style==='roundabout' && !!globalThis.BBRoundabout;
    const arms=style==='roundabout'?[0,1,2,3]:[0,2], roads=[];
    if(fullRing){
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        roads.push({i,j,arms:[],roadStyle:'roundabout',ringX:i,ringY:j});
      }
    }else roads.push({i:0,j:0,arms,roadStyle:style});
    for(const dir of arms){
      const [dx,dy]=directions[dir],distance=fullRing?2:1;
      roads.push({i:dx*distance,j:dy*distance,arms:[(dir+2)%4],roadStyle:style==='roundabout'?'street':style});
    }
    const scale=fullRing?Math.min(width/5.9,height/3.5):Math.min(width/2.85,height/1.65);
    const project=(i,j)=>({x:width/2+(i-j)*scale,y:height/2+(i+j-1)*scale*.5});
    ctx.save();
    paintRoadSurface(ctx,makeRoadSurface(roads),project,2,c=>c);
    ctx.restore();
  }

  const art={materials,pavementWidth,footpathColour,asphaltInset,junctionControl,assignJunctionControls,stopLine,yieldLine,makeRoadSurface,paintRoadSurface,drawThumb};
  // Counts full re-bakes (a new rotation or night shade), so a cached picture
  // can tell when every kerb pixel was re-rasterised.
  Object.defineProperty(art,'bakes',{get:()=>bakes});
  if(typeof module!=='undefined'&&module.exports)module.exports=art;
  else globalThis.BBStreetArt=art;
})();
