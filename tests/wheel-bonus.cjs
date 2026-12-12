const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Core = require('../economy-core.js');
const BBCityRewards = require('../city-reward-core.js');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
function between(start, end) {
  const first = html.indexOf(start);
  const last = html.indexOf(end, first);
  assert(first >= 0 && last > first, start);
  return html.slice(first, last);
}
const source = [
  between('const WHEEL_RARITIES =', 'const GRIND_D ='),
  between('function resolveR(r)', 'function track(type'),
  between('function saveJSON()', 'function lastSyncLabel'),
  between('/* ----- wheel ----- */', '/* ----- star market ----- */'),
  'this.pools = [wheelWithBonus, wheelWithoutBonus];'
].join('\n');

const reset = Date.parse('2026-12-08T08:00:00Z');
const initial = {tickets: 6, wheelT: 0, wheelPips: 0, tiles: [], cash: 0, stars: 0, deeds: 0, xp: 0};
function game(city = initial, at = reset - 10) {
  const snapshots = [], daily = [], awards = [], controls = new Map();
  const noop = () => {};
  const ctx = {
    S: structuredClone(city), mg: 'wheel', Core, BBCityRewards, dashboardStatsReady: false,
    SPINS_PER_VOUCHER_BONUS: 10, at, roll: .99999,
    now: () => ctx.at, performance: {now: () => 0}, matchMedia: () => ({matches: false}),
    Math: Object.assign(Object.create(Math), {random: () => ctx.roll}),
    snd: noop, buzz: noop, changed: noop, track: noop, celebrate: noop, toast: noop,
    dailyAction: event => daily.push(event), addXP: n => {ctx.S.xp += n;},
    save: () => snapshots.push(JSON.parse(ctx.saveJSON())),
    queueRewardPopup: data => awards.push(data), fmt: String, mmss: String,
    setText: (el, text) => {el.textContent = text;},
    $: id => {
      if (!controls.has(id)) controls.set(id, {dataset: {}, parentElement: {dataset: {}}});
      return controls.get(id);
    }
  };
  vm.runInNewContext(source, ctx);
  return {ctx, snapshots, daily, awards};
}

const {ctx, snapshots, daily, awards} = game();
const [standard, ordinary] = ctx.pools;
const kind = prize => prize.r.k;
const pooled = (pool, k) => pool.prizes.filter(p => kind(p) === k).reduce((v,p) => v + p.w, 0) * 100 / pool.total;
for (const [k, original] of Object.entries({cash:15, voucher:20, stars:15, crateVoucher:43, deed:7})) {
  assert.equal(pooled(ordinary, k), original);
  assert.equal(pooled(standard, k), original * 15 / 16);
  assert.equal(pooled(standard, k) + pooled(standard,'bonusSpin') / 100 * pooled(ordinary,k), original);
}
assert.equal(pooled(standard, 'bonusSpin'), 6.25);
assert.equal(pooled(ordinary, 'bonusSpin'), 0);
for (const pool of ctx.pools) {
  const drawn = {};
  // Exactly 32,000 slots represent every chance in both tables.
  for (let i = 0; i < 32000; i++) {
    const k = kind(ctx.drawWheelPrize((i+.5)/32000, pool));
    drawn[k] = (drawn[k] || 0) + 1;
  }
  for (const [k, count] of Object.entries(drawn)) assert.equal(count / 320, pooled(pool,k));
  assert.equal(Object.keys(drawn).length, pool === standard ? 6 : 5);
}
ctx.$('#wheelOdds').open = true;
ctx.updateWheelUI();
assert.match(ctx.$('#wheelPrizeOdds').innerHTML, /\+1 free spin<\/span><b>6\.25%/);
ctx.spin(); // scheduled opportunity
assert.deepEqual(daily, ['freeSpin', 'spinWheel']);
assert.equal(ctx.S.wheelT, reset - 10);
assert.equal(ctx.S.tickets, 6);
assert.equal(ctx.S.wheelBonus.won, 1);
assert.equal(ctx.S.wheelBonus.pending, true);
const savedAward = snapshots[0];
ctx.spin(); // repeat tap within the animation
assert.equal(snapshots.length, 1);
assert.deepEqual(daily, ['freeSpin', 'spinWheel'], 'repeat taps do not advance daily tasks');
const finalAngle = ctx.wheelAngle(9000);
const section = angle => Math.floor(((2*Math.PI-angle%(2*Math.PI))%(2*Math.PI)) / (2*Math.PI/6));
assert.equal(section(finalAngle), 5, 'pointer lands on the bonus-spin wedge');
for (const time of [380, 8280, 8760]) {
  assert(Math.abs(ctx.wheelAngle(time-.0001)-ctx.wheelAngle(time+.0001))<.001, 'continuous phase transitions');
}
ctx.finishWheelSpin();
ctx.finishWheelSpin();
assert.equal(awards.length, 1, 'skip and animation completion reveal only once');
assert.equal(snapshots.length, 1, 'revealing a prize never re-awards it');
assert.equal(ctx.$('#spinBtn').textContent, 'Use bonus spin');
assert.doesNotMatch(ctx.$('#wheelPrizeOdds').innerHTML, /\+1 free spin/);

// A reload during the animation keeps the old day's prize, and the restriction
// holds when both a scheduled spin and the next day's bonus allowance are ready.
const resumed = game(savedAward, reset + 12*3600000);
resumed.ctx.spin();
assert.equal(resumed.ctx.S.wheelBonus.pending, false);
assert.equal(resumed.ctx.S.deeds, 3);
assert.equal(resumed.ctx.S.tickets, 6);
assert.equal(resumed.ctx.S.wheelT, reset - 10);
assert.deepEqual(resumed.daily, ['spinWheel'], 'a bonus spin advances the spin task without consuming a scheduled free spin');
resumed.ctx.finishWheelSpin();
resumed.ctx.spin();
assert.deepEqual(resumed.daily, ['spinWheel', 'freeSpin', 'spinWheel']);
assert.equal(resumed.ctx.S.wheelBonus.won, 1);

function tap() { ctx.spin(); ctx.finishWheelSpin(); }
tap(); // redeem first bonus and return to the standard table
for (const count of [2,3]) {
  tap(); // use one ticket, win an extra spin
  assert.equal(ctx.S.wheelBonus.pending, true);
  assert.equal(ctx.S.wheelBonus.won, count);
  tap(); // bonus can only resolve to an ordinary prize
  assert.equal(ctx.S.wheelBonus.pending, false);
  assert.equal(ctx.S.wheelBonus.won, count);
}
assert.equal(ctx.S.tickets, 4);
ctx.at = reset - 1;
tap();
assert.equal(ctx.S.wheelBonus.pending, false);
assert.equal(ctx.S.deeds, 12);
assert.equal(ctx.S.tickets, 3);
assert.doesNotMatch(ctx.$('#wheelPrizeOdds').innerHTML, /\+1 free spin/);
ctx.at = reset; // exactly 18:00 AEST restores eligibility
ctx.updateWheelUI();
assert.match(ctx.$('#wheelPrizeOdds').innerHTML, /\+1 free spin/);
tap();
assert.equal(ctx.S.wheelBonus.pending, true);
assert.equal(ctx.S.wheelBonus.won, 1);
assert.equal(ctx.S.tickets, 2);
tap();
tap(); // 10th spin milestone applies equally to all sources
assert.equal(ctx.S.wheelPips, 0);
assert.equal(ctx.S.crateVouchers, 2);
assert.equal(ctx.S.xp, 50);
assert.deepEqual(daily, ['freeSpin', ...Array(10).fill('spinWheel')], 'each successful spin advances the task once across every source');
const empty = game({...initial, tickets: 0, wheelT: reset}, reset);
empty.ctx.spin();
assert.equal(empty.snapshots.length, 0);
assert.equal(empty.ctx.S.xp, 0);
assert.deepEqual(empty.daily, [], 'an unavailable spin does not advance daily tasks');
console.log('PASS: wheel odds, bonus provenance, reconnect, no chains, daily cap and Brisbane reset, smooth angle transitions, single reveal, and tenth-spin rewards');
