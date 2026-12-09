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
assert.equal(ordered[0][1].stock,90);assert.equal(ordered.at(-1)[1].stock,360);
assert.equal(ordered[0][1].delivery,3);assert.equal(ordered.at(-1)[1].delivery,20);

// A business added later lands on the ladder by its price alone.
const withNew=C.supplyLadder({...JSON.parse(JSON.stringify(table)),future:{price:500000}});
const neighbours=Object.values(withNew).sort((a,b)=>a.price-b.price);
const i=neighbours.indexOf(withNew.future);
assert(withNew.future.stock>neighbours[i-1].stock&&withNew.future.stock<neighbours[i+1].stock,'a new business slots between its price neighbours');

// Restock share keeps a full city's Restock all close to the old 12% cost.
assert.equal(C.RESTOCK_SHARE,.085);
console.log('PASS: stock 1h30m-6h and delivery 3-20 min rise with price for every business, including new ones');
