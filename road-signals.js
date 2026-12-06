// One set of lamp phases and original native-pixel sprites for the game and Studio.
(() => {
  'use strict';
  const greenSeconds=16, amberSeconds=3, halfCycle=greenSeconds+amberSeconds+2;
  const directions=[[1,0],[0,1],[-1,0],[0,-1]];
  const on=['#FC594D','#FFBE43','#55D994'];
  const off=['#623931','#5D4930','#304F42'];
  const glint=['#FFC0A7','#FFE4A3','#B3F5C5'];
  function phase(i,j,dx,seconds){
    const shift=(i*3+j*5)+(dx?0:halfCycle), cycle=2*halfCycle;
    return ((seconds+shift)%cycle+cycle)%cycle;
  }
  function lamp(i,j,dx,seconds){
    const time=phase(i,j,dx,seconds);
    return time<greenSeconds?2:time<greenSeconds+amberSeconds?1:0;
  }
  function heads(objects,i,j,arms,control){
    if(arms.length<3||(control&&control.type!=='signals'))return;
    const phaseI=control?.phaseI??i,phaseJ=control?.phaseJ??j;
    for(const dir of control?.signalArms??arms){
      const [dx,dy]=directions[dir];
      // Near-side post sits alongside the left-hand incoming lane.
      const x=i+.5+.442*dx-.445*dy,y=j+.5+.442*dy+.445*dx;
      objects.push({signal:true,i,j,x,y,dx,dy,phaseI,phaseJ});
    }
  }
  const front=[
    '..ttttt..','.tddddft.','ddhhhhhf.','dhrrrrhf.','dhrrrrhf.','ddhhhhhf.',
    'dhyyyyhf.','dhyyyyhf.','ddhhhhhf.','dhgggghf.','dhgggghf.','ddhhhhhf.',
    '.dddddf..','...qp....','...qp....','...qp....','...qp....','...qp....',
    '...qp....','...qp....','...qp....','..bttb...','..bbbd...'
  ];
  const rear=[
    '..ttttt..','.tfffftd.','dfvvvvsd.','dfvvvvvd.','dfvvvvvd.','dfssssvd.',
    'dfvvvvvd.','dfvvvvvd.','dfvvvvvd.','dfvvssvd.','dfvvvvvd.','dffffffd.',
    '.dddddd..','...qp....','...qp....','...qp....','...qp....','...qp....',
    '...qp....','...qp....','...qp....','..bttb...','..bbbd...'
  ];
  const metal={t:'#83908B',d:'#263333',h:'#132524',f:'#465453',s:'#596766',v:'#64716E',q:'#82908B',p:'#596663',b:'#64716A'};
  let lastTint,lastKey,cache;
  function sprite(project,o,p,active,tint){
    // The two projected axes pick the visible side of the fixture in each camera rotation.
    const towards=project(o.x+o.dx,o.y+o.dy);
    const frontFacing=towards.y>p.y,mirror=frontFacing?towards.x>p.x:towards.x<p.x;
    const key=tint(metal.t);
    if(lastKey!==key||lastTint!==tint){cache=new Map();lastKey=key;lastTint=tint;}
    const id=(frontFacing?1:0)*8+(mirror?4:0)+active;
    if(cache.has(id))return cache.get(id);
    const canvas=document.createElement('canvas');
    canvas.width=9;canvas.height=23;
    const c=canvas.getContext('2d');
    const colors={};
    for(const [token,value] of Object.entries(metal))colors[token]=tint(value);
    for(const [n,token] of ['r','y','g'].entries())colors[token]=n===active?on[n]:tint(off[n]);
    const rows=frontFacing?front:rear;
    const pixel=(x,y,color)=>{c.fillStyle=color;c.fillRect(mirror?8-x:x,y,1,1);};
    for(const [y,row] of rows.entries())for(let x=0;x<row.length;x++)if(row[x]!=='.')pixel(x,y,colors[row[x]]);
    if(frontFacing)pixel(2,3+active*3,glint[active]);
    cache.set(id,canvas);return canvas;
  }
  function paint(c,project,z,tint,o,active,p=project(o.x,o.y)){
    const art=sprite(project,o,p,active,tint);
    c.save();c.imageSmoothingEnabled=false;
    c.drawImage(art,Math.round(p.x-3*z),Math.round(p.y-22*z),7*z,23*z);
    c.restore();
  }
  globalThis.BBTrafficSignals={phase,lamp,heads,paint,on,off};
})();
