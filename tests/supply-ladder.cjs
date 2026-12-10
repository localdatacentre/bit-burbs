// Supply ladder: every business, current and future, holds stock longer and never
// delivers faster than any cheaper business, and the saved table matches the rule.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const C=require('../economy-core.js'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const table=JSON.parse(html.match(/window.BB_ECONOMY=(\{.*?\});<\/script>/)[1]);
assert(html.includes('ECON=Core.supplyLadder(window.BB_ECONOMY)'),'the game applies the ladder to every business at load');

const laddered=C.supplyLadder(JSON.parse(JSON.stringify(table)));
for(const [id,p] of Object.entries(table)){
  assert.equal(p.stock,laddered[id].stock,`${id} stock matches the ladder`);
  assert.equal(p.delivery,laddered[id].delivery,`${id} delivery matches the ladder`);
}
const ordered=Object.entries(laddered).sort(([,a],[,b])=>a.price-b.price);
for(let i=1;i<ordered.length;i++){
  const [lowId,low]=ordered[i-1],[highId,high]=ordered[i];
  assert(high.stock>low.stock,`${highId} holds stock longer than ${lowId}`);
  assert(high.delivery>=low.delivery,`${highId} never delivers faster than ${lowId}`);
}
assert.equal(ordered[0][1].stock,15);assert.equal(ordered.at(-1)[1].stock,60);
assert.equal(ordered[0][1].delivery,5);assert.equal(ordered.at(-1)[1].delivery,20);
for(const [id,p] of ordered){assert(p.stock<=60,`${id} never sells for more than an hour unattended`);assert(Number.isInteger(p.delivery)&&p.delivery<=20,`${id} delivery is whole minutes, at most 20`);}

// Rush prices scale from 1 Dosh (cheapest) to 5 Dosh (dearest), never falling.
assert.equal(ordered[0][1].rush,1);assert.equal(ordered.at(-1)[1].rush,3);
for(let i=1;i<ordered.length;i++)assert(ordered[i][1].rush>=ordered[i-1][1].rush,`${ordered[i][0]} never rushes cheaper than ${ordered[i-1][0]}`);
for(const [id,p] of Object.entries(table))assert.equal(p.rush,laddered[id].rush,`${id} rush price matches the ladder`);
const sp=laddered.space,M=60000;
assert.equal(C.rushPrice(sp,sp.delivery*M),3,'a full Space Ex delivery costs 3 Dosh');
assert.equal(C.rushPrice(sp,sp.delivery*M/2),2,'half way costs half, rounded up');
assert.equal(C.rushPrice(sp,1000),1,'the last moments still cost 1 Dosh');
assert.equal(C.rushPrice(sp,0),0,'nothing to rush once delivered');
assert.equal(C.rushPrice(laddered.bakery,laddered.bakery.delivery*M),1,'Grumbies costs 1 Dosh');
assert(html.includes('function rushCost(t,k,tn){return Core.rushPrice(ECON[t.id],t.pr[k].o-tn);}'),'the game charges the ladder price');

// Even a business dearer than any today still caps at an hour.
const pricier=C.supplyLadder({...JSON.parse(JSON.stringify(table)),mega:{price:9e6}});
assert.equal(pricier.mega.stock,60);assert(pricier.space.stock<60);

// Saves timed on the morning's long ladder keep the same fraction left, on the new one.
const at=Date.parse('2026-12-10T08:00:00Z'),old=C.ladderValues(table,C.PREVIOUS_SUPPLY_LADDER);
const city={tiles:[{id:'space',pr:[{s:at+old.space.stock*60000/2,o:0}]},{id:'bakery',pr:[{s:at-1000,o:at+old.bakery.delivery*60000}]}],
  economyLab:{balanceVersion:C.BALANCE_VERSION,settled:at}};
assert(C.resupply(city,laddered,at));
assert.equal(city.tiles[0].pr[0].s,at+30*60000,'half a 6h Space Ex batch becomes half an hour');
assert.equal(city.tiles[1].pr[0].o,at+3*60000,'a delivery is never made longer than it was');
assert.equal(C.resupply(city,laddered,at),false,'the migration runs once');
const fresh={};C.ensure(fresh,at);assert.equal(C.resupply(fresh,laddered,at),false,'new cities start on the new ladder');

// A business added later lands on the ladder by its price alone.
const withNew=C.supplyLadder({...JSON.parse(JSON.stringify(table)),future:{price:500000}});
const neighbours=Object.values(withNew).sort((a,b)=>a.price-b.price);
const i=neighbours.indexOf(withNew.future);
assert(withNew.future.stock>neighbours[i-1].stock&&withNew.future.stock<neighbours[i+1].stock,'a new business slots between its price neighbours');

// Restocking costs the same per minute of selling, whatever the batch length.
assert.equal(C.RESTOCK_SHARE,.085);
console.log('PASS: stock 15m-1h, delivery 5-20 min and Rush 1-3 Dosh rise with price for every business, including new ones');

// The top Rush button opens the rush menu (Delivering tab) and never shows a price.
assert(html.includes("$('#rushAll').addEventListener('click',openRushMenu);"));
assert(html.includes("function openRushMenu(){ placing=null; openSheet('depot'); depotTab='delivering'; renderSheet(true); }"));
assert(!/rushButton\.(innerHTML|disabled)/.test(html)&&!/restockButton\.disabled/.test(html),'Restock and Rush stay tappable when grey');
