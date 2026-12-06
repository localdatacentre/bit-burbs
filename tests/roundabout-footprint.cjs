'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
function between(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a + start.length);
  assert(a !== -1 && b > a, 'Could not find game code for ' + start);
  return html.slice(a, b);
}
const n = 16;
const store = new Map(), daily = [], tutorial = [];
const c = vm.createContext({
  N: n,
  S: {v: 2, nativeWorld: true, cash: 0, tiles: Array(n*n).fill(null)},
  ISL: {land: new Uint8Array(n*n).fill(1), beach: new Uint8Array(n*n)},
  DEFS: {road: {type:'road'}, house: {type:'home'}}, parkSizes: {}, parkAndGreeneryIds: [],
  cityDecorationIds: new Set(), isStop: () => false, isDriveShop: () => false,
  starterLocked: () => false, modelReady: () => true, buildingLimitMessage: () => '',
  walkingGraph: null, streetNetwork: null, simulationDirty: false, walkers: [],
  lab: {nextId: 0}, sel: null, dashboardStatsReady: false,
  dailyAction: (id, amount=1) => daily.push([id, amount]),
  track: (id, amount=1) => tutorial.push([id, amount]),
  SAVE_KEY: 'footprint-city', now: () => 12000,
  localStorage: {getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v)},
  demo: '', namedPlay: true, liveMigrationDemo: false, deferLegacySave: false,
  cityHandedToExchange: false, micksDriveDemo: false,
  cloudSave() {}, pushCity() {}, changed() {}, snd() {}, toast() {},
  alert(msg) { assert.fail(msg); }
});
vm.runInContext([
  between('const ROAD_STYLES =', 'const parkAndGreeneryIds'),
  between('const tileAt =', 'const BAY_RUNS ='),
  between('const isLand =', 'function commitMove('),
  between('function roundaboutPlan(', 'function expand()'),
  between('function saveJSON()', 'function lastSyncLabel('),
  between('function save() {', '/* cloud save:'),
  between('function load() {', 'const tileAt ='),
  between('function migrate(d)', 'let dashboardStatsReady'),
  'const labState=()=>lab; Object.assign(globalThis,{tileAt,setTile,isRoad,roadNear});'
].join('\n'), c);

const cx=6, cy=6;
const directions=[[1,0],[0,1],[-1,0],[0,-1]];
const at=(x,y)=>c.tileAt(cx+x,cy+y);
const set=(x,y,t)=>c.setTile(cx+x,cy+y,t);
const isRoad=(x,y)=>c.isRoad(cx+x,cy+y);
const centre=(x,y)=>JSON.parse(JSON.stringify(c.roundaboutCentre(cx+x,cy+y)));
const build=(x=0,y=0)=>c.placeAt(cx+x,cy+y,'road',false,false,'roundabout');
const oldAvenue={id:'road',roadStyle:'avenue',purchaseCoins:27,labId:'old-avenue'};
const oldStreet={id:'road',purchaseCoins:9,labId:'legacy-street'};
const oldMini={id:'road',roadStyle:'roundabout',labId:'legacy-mini'};
set(0,0,oldAvenue); set(-1,0,oldStreet); set(0,1,oldMini);

function rejectFootprint(x=0,y=0) {
  const before=c.saveJSON();
  assert.equal(build(x,y),false);
  assert.equal(c.saveJSON(),before,'blocked placement must be atomic');
}
rejectFootprint(-cx,-cy); // footprint spills beyond the buildable map
c.ISL.beach[(cy+1)*n+cx+1]=1;
rejectFootprint();
c.ISL.beach[(cy+1)*n+cx+1]=0;
for(const occupied of [{id:'house'}, {id:'_occ',ref:[cx+2,cy+2]}]){
  set(1,1,occupied); rejectFootprint(); set(1,1,null);
}

assert.equal(build(),true);
assert.equal(c.S.cash,0);
assert.deepEqual(daily,[['buildRoad',6]]); // only the six newly paved plots
assert.deepEqual(tutorial,[['road',6]]);
for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
  const t=at(x,y);
  assert.equal(t.id,'road'); assert.equal(t.ringX,x); assert.equal(t.ringY,y);
  assert.deepEqual(centre(x,y),{i:cx,j:cy});
  assert.equal(isRoad(x,y),false,'isolated roundabout cannot serve buildings');
  assert.equal(c.fpFree(cx+x,cy+y,'house'),false,'all nine plots remain occupied');
  assert.equal(c.placeAt(cx+x,cy+y,'road',false,false,'lane'),false,'cannot repaint individual parts');
}
rejectFootprint(1,1);
assert.equal(centre(2,2),null);

for(const [dx,dy] of directions){
  const x=2*dx,y=2*dy;
  set(x,y,{id:'house'});
  assert.equal(c.roadNearFP(cx+x,cy+y,'house'),false,'a building beside a closed port has no road frontage');
  set(x,y,{id:'road',roadStyle:'lane'});
  assert.equal(isRoad(dx,dy),true,'ordinary exterior approach opens its port');
  assert.equal(c.roadNearFP(cx+x-dy,cy+y+dx,'house'),true,'exterior street serves its adjacent house');
  set(x,y,null);
  assert.equal(isRoad(dx,dy),false,'removing approach closes the port again');
}

// Aligned adjacent rings share an entrance, while offset rings meet at a closed corner.
assert.equal(build(3,1),true);
assert.equal(isRoad(1,0),false);
assert.equal(isRoad(2,1),false);
c.demolish(cx+4,cy+2);
assert.equal(build(3,0),true);
assert.equal(isRoad(1,0),true); assert.equal(isRoad(2,0),true);
c.demolish(cx+4,cy-1);
assert.equal(isRoad(1,0),false);
set(0,-2,{id:'road',roadStyle:'avenue'});
assert.equal(isRoad(0,-1),true);
assert.equal(isRoad(1,-1),false,'outer road never opens a diagonal corner');

// Round-trip through the local save and load functions actually used by the game.
c.save();
const before=JSON.parse(store.get('footprint-city'));
// An existing installed beta city may contain all three legacy containers.
before.tiles[cy*n+cx].ringUnder='avenue';
before.storedBuildings=[{building:{id:'road',roadStyle:'lane',purchaseCoins:12,labId:'old-bag'}}];
store.set('footprint-city',JSON.stringify(before));
c.S={tiles:[]};
c.S=c.load();
assert.equal(c.S.storedBuildings[0].building.roadStyle,'street');
assert.equal(c.S.storedBuildings[0].building.purchaseCoins,12);
assert.equal(c.S.storedBuildings[0].building.labId,'old-bag');
const stored=c.saveJSON();
c.save();c.S=c.load();
assert.equal(c.saveJSON(),stored,'loading canonical roads is idempotent');
assert.deepEqual(centre(-1,1),{i:cx,j:cy});
assert.equal(isRoad(0,-1),true);
assert.equal(at(0,0).ringUnder,'street');
for(const [x,y] of [[1,1],[1,0],[0,0]]){
  c.S=JSON.parse(stored);
  c.demolish(cx+x,cy+y);
  assert.equal(centre(0,0),null);
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const t=at(dx,dy);
    if(!t)continue;
    assert.equal('ringX' in t || 'ringY' in t || 'ringUnder' in t,false);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(at(0,0))),{...oldAvenue,roadStyle:'street'});
  assert.deepEqual(JSON.parse(JSON.stringify(at(-1,0))),{...oldStreet,roadStyle:'street'});
  assert.deepEqual(JSON.parse(JSON.stringify(at(0,1))),oldMini);
  assert.equal(isRoad(0,1),true,'legacy mini still functions independently');
  assert.equal(at(0,-2).roadStyle,'street','external streets survive removal');
  assert.equal(c.S.tiles.filter(Boolean).length,4);
  assert.equal(c.S.cash,0);
  c.S=c.load();
  assert.equal(c.S.tiles.filter(Boolean).length,4,'demolition persists');
}
console.log('PASS 3×3 footprint: atomic placement, nine occupied plots, port frontage, neighbouring rings, original roads restored, local save/load');
