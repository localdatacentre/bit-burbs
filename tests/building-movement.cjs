'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
let roads=new Set(),occupied=false;
const c=vm.createContext({parkSizes:{parkSmall:2,parkLarge:3,parkXL:4},DEFS:{coffee:{type:'shop'},warehouse:{type:'ind'},space:{type:'decor',fx:10},hall:{type:'hall'},wind:{type:'util'},tree:{type:'decor'}},
 isDriveShop:id=>id==='coffee',isStop:id=>id==='busShelter',isRoad:(i,j)=>roads.has(i+','+j),
 tileAt:()=>occupied?{id:'wind'}:null,fpOf:()=>[3,3],inB:(i,j)=>i>=0&&j>=0&&i<32&&j<32,
 anchorOf:(i,j)=>({i,j}),stopKerb:()=>null,completesRoadSquare:()=>false,
 missingGateRoad:()=>!roads.has('gate'),facilityGateConnected:()=>roads.has('gate')});
function load(name){const a=html.indexOf('function '+name+'('),b=html.indexOf('\n}',a)+2;vm.runInContext(html.slice(a,b),c);}
vm.runInContext('const drivePorts=[[-8,8],[40,56]];const directions=[[1,0],[0,1],[-1,0],[0,-1]];',c);
for(const name of ['driveWorld','placementConnections','roadNearFP','fpFree'])load(name);
for(let turn=0;turn<4;turn++){
 const ports=c.placementConnections(10,10,'coffee',turn).map(({road})=>road.i+','+road.j);
 roads=new Set(['10,9']);assert.equal(c.roadNearFP(10,10,'coffee',turn),false,'unrelated road cannot serve drive-through');
 roads=new Set([ports[0]]);assert.equal(c.roadNearFP(10,10,'coffee',turn),false,'both entry and exit required');
 roads.add(ports[1]);assert.equal(c.roadNearFP(10,10,'coffee',turn),true);
 roads.delete(ports[0]);assert.equal(c.roadNearFP(10,10,'coffee',turn),false,'disconnect updates status');
}
roads.clear();
assert.equal(c.fpFree(5,5,'warehouse',0,{i:1,j:1}),true,'gate does not block moving');
assert.equal(c.fpFree(5,5,'busShelter',0,{i:1,j:1}),true,'stop can move without road');
assert.equal(c.fpFree(5,5,'hall',0,{i:1,j:1}),true);
assert.equal(c.roadNearFP(5,5,'warehouse',0),false);
assert.equal(c.roadNearFP(5,5,'space',0),false);
assert.equal(c.roadNearFP(5,5,'busShelter',0),false);
roads.add('gate');assert.equal(c.roadNearFP(5,5,'warehouse',0),true);assert.equal(c.roadNearFP(5,5,'space',0),true);
occupied=true;assert.equal(c.fpFree(5,5,'warehouse',0,{i:1,j:1}),false,'occupied land stays protected');
occupied=false;assert.equal(c.fpFree(31,31,'warehouse',0,{i:1,j:1}),false,'island boundary stays protected');
console.log('PASS: free building movement and rotated entrance/exit road requirements');
