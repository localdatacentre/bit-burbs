'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const Core = require('../economy-core.js');
const ECON = Core.supplyLadder(JSON.parse(html.match(/window.BB_ECONOMY=(\{.*?\});<\/script>/)[1]));
const names = ['rushProd', 'ensureProds', 'depotPlan', 'manualRestock', 'pendingRushCost', 'rushOrderQuote', 'pendingRushQuote', 'rushAll'];
const code = names.map(name => {
  const start = html.indexOf('function '+name+'(');
  assert.notEqual(start,-1,name);
  return html.slice(start,html.indexOf('\n}',start)+2);
}).join('\n');
const now = 1700000000000;
const minute = 60000;
const noop = () => {};
let saves = 0;
const context = vm.createContext({
  N:120, S:{cash:3000,restockVouchers:2,stars:20}, D:{list:[]},
  now:()=>now, isBiz:()=>true, whyNot:b=>b.blocked,
  productRestockCost:tile=>tile.price, orderTime:tile=>tile.minutes*minute,
  Core, ECON, tileAt:i=>context.D.list.find(b=>b.i===i)?.t,
  labRestock:t=>{t.orders=(t.orders||0)+1;},
  rushDelivery:(tile,p,k,time)=>{p.s=time+minute;p.o=0;},
  derive:noop, coinShortfall:noop, track:noop, snd:noop, changed:noop, toast:noop,
  updateHUD:noop, renderSheet:noop, renderCard:noop, save:()=>{saves++;}, mmss:noop
});
vm.runInContext(code,context);
vm.runInContext(html.match(/^function rushCost\(.*$/m)[0],context);
function shop(i,price,minutes,extras={}) {
  return {i,j:0,workers:1,t:{id:'bakery',price,minutes,pr:[{s:0,o:0}]},...extras};
}
const {S,D} = context;
D.list = [shop(3,1850,5),shop(2,3200,8),shop(1,6400,12),shop(4,1000,3),
  shop(5,7000,9,{workers:0}),shop(6,7500,10,{blocked:'no water'})];
const plan = () => context.depotPlan(now,null,true);
const buy = quote => context.manualRestock(quote.fee,null,true,quote.quote);
const initial = plan();
assert.equal(initial.fullPrice,12450);
assert.equal(initial.savings,9600);
assert.equal(initial.fee,2850);
assert.deepEqual(Array.from(initial.selected.filter(o=>o.free),o=>o.key).sort(),[1,2]);

// An order with the same total at a different location requires a new quote.
D.list[0].i=23;
assert.equal(buy(initial),false);
assert.equal(S.cash,3000);
assert.equal(S.restockVouchers,2);
D.list[0].i=3;
S.cash=2849;
assert.equal(buy(initial),false);
assert.equal(saves,0);
assert(D.list.every(b=>!b.t.pr[0].o));
S.cash=3000;
assert.equal(buy(initial),true);
assert.equal(S.cash,150);
assert.equal(S.restockVouchers,0);
for (const shop of D.list.slice(0,4)) {
  assert.equal(shop.t.pr[0].o,now+shop.t.minutes*minute);
  assert.equal(shop.t.orders,1);
}
assert.equal(buy(initial),false);
assert.equal(saves,1);
assert(D.list.slice(4).every(b=>!b.t.pr[0].o));

// A new delivery with the same Dosh total also invalidates a quoted rush.
const rush = context.pendingRushQuote(now);
assert.equal(rush.cost,3);
D.list[0].t.pr[0].o+=minute;
assert.equal(context.rushAll(rush.cost,rush.quote),false);
assert.equal(S.stars,20);
const fresh = context.pendingRushQuote(now);
assert.equal(context.rushAll(fresh.cost,fresh.quote),true);
assert.equal(S.stars,17);
assert.equal(context.rushAll(fresh.cost,fresh.quote),false);

// Single-business coin and voucher buttons only spend the selected currency.
D.list=[shop(1,100,3),shop(2,100,3)];S.cash=125;S.restockVouchers=1;
assert.equal(context.manualRestock(100,1,false),true);
assert.equal(S.cash,25);assert.equal(S.restockVouchers,1);
assert.equal(context.manualRestock(0,2,true),true);
assert.equal(S.cash,25);assert.equal(S.restockVouchers,0);
// Real catalogue quotes and debits for standard and premium rushes.
D.list=['skyscraper','warehouse','space'].map((id,i)=>{
  const b=shop(i,0,ECON[id].delivery);
  b.t.id=id;
  b.t.pr[0].o=now+1;
  return b;
});
S.stars=5;
assert.equal(context.pendingRushQuote(now).cost,4,'Rush all keeps the 25% discount on 1 + 2 + 2');
context.rushProd(1,0,0,1);
assert.equal(S.stars,5,'reject an incorrect Parcel Prime quote');
for(const [i,price] of [1,2,2].entries()){
  const before=S.stars;
  context.rushProd(i,0,0,price);
  assert.equal(S.stars,before-price);
  assert.equal(D.list[i].t.pr[0].o,0);
}
console.log('PASS: real restock and rush orders, voucher allocation, stale quotes and repeat taps');
