const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'player-account.js'), 'utf8');

// The fixture implements the DOM operations used by the native dialog.
// All network requests end in the in-memory responder below.
class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.value = ''; this.textContent = ''; }
  append(...children) { for (const child of children) { child.parent = this; this.children.push(child); } }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  removeAttribute(name) { delete this.attrs[name]; }
  all() { return this.children.flatMap(child => [child, ...child.all()]); }
  querySelectorAll(selector) {
    const attr = selector.match(/^\[([^=\]]+)(?:=([^\]]+))?\]$/);
    return this.all().filter(child => attr ? Object.hasOwn(child.attrs, attr[1]) &&
      (attr[2] === undefined || child.attrs[attr[1]] === attr[2]) : child.tag === selector);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0]; }
  get elements() { return {namedItem: name => this.all().find(el => el.tag === 'input' && el.name === name)}; }
  reset() { for (const el of this.querySelectorAll('input')) el.value = ''; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  remove() { this.parent.children = this.parent.children.filter(el => el !== this); }
  focus() {}
  set innerHTML(html) {
    const stack = [this];
    for (const [tag, name, attrs] of html.matchAll(/<(\/?[\w-]+)([^>]*)>/g)) {
      if (name.startsWith('/')) { stack.pop(); continue; }
      const element = new Element(name);
      for (const [, key, value] of attrs.matchAll(/\s([\w-]+)(?:="([^"]*)")?/g)) element.setAttribute(key, value || '');
      stack.at(-1).append(element);
      if (!tag.endsWith('/>')) stack.push(element);
    }
  }
}
function fixture(fragment = '') {
  const location = new URL('https://example.test/bit-burbs/?view=city' + fragment);
  const body = new Element('body');
  const calls = [];
  const opens = [];
  let response = async () => ({ok: true, json: async () => ({name: 'demo', code: 'sample-city-code'})});
  const window = {};
  const document = {body, createElement: name => new Element(name), createTextNode: value => Object.assign(new Element('#text'), {textContent: value})};
  vm.runInNewContext(source, {
    URLSearchParams, window, location, history: {replaceState: (_, __, url) => { location.href = new URL(url, location).href; }},
    document, AbortController, TextEncoder, setTimeout, clearTimeout,
    fetch: async (url, init) => {
      const data = JSON.parse(init.body);
      assert.equal(init.method, 'POST');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.referrerPolicy, 'no-referrer');
      assert.equal(init.cache, 'no-store');
      calls.push(data);
      return response(data);
    }
  });
  const api = window.BBPlayerAccount;
  const form = () => body.querySelector('form');
  return {
    api, calls, opens, location, body, form,
    start: options => api.dialog({...options, open: async (result, authenticated) => { opens.push({result, authenticated}); return result.name; }}),
    respond: fn => { response = fn; },
    click: label => {
      const button = form().querySelectorAll('button').find(el => el.textContent === label);
      assert(button, 'Missing action: ' + label);
      button.onclick();
    },
    field: name => form().elements.namedItem(name),
    set: values => { for (const [key, value] of Object.entries(values)) form().elements.namedItem(key).value = value; },
    submit: () => form().onsubmit({preventDefault() {}}),
    title: () => form().querySelector('h1').textContent,
    message: () => form().querySelector('[role=status]').textContent
  };
}

(async () => {
  const token = 'a'.repeat(64), cityKey = 'c'.repeat(32), password = 'fixture password only';
  const partial = fixture();
  const endPartial = partial.start({allowGuest:true,mailAvailable:false});
  assert.match(partial.form().querySelector('[data-intro]').textContent,/New accounts and password resets are paused/);
  assert(partial.field('password'),'existing account login remains available during an email outage');
  const actions = partial.form().querySelectorAll('button').map(el=>el.textContent);
  assert(!actions.includes('Create player account') && !actions.includes('Forgot password?'));
  partial.click('Play on this device'); assert.equal((await endPartial).guest,true);
  const signup = fixture();
  const endSignup = signup.start({allowGuest: true});
  signup.click('Create player account');
  assert.match(signup.form().querySelector('[data-intro]').textContent,/All beta progress resets at launch/);
  assert.equal(signup.field('password').minLength, 12);
  assert.equal(signup.field('email').autocomplete, 'email');
  signup.set({name: ' DEMO ', email: ' demo@example.test ', password});
  await signup.submit();
  assert.deepEqual(signup.calls, [{action: 'signup', name: 'demo', email: 'demo@example.test', password}]);
  assert.equal(signup.title(), 'Check your email');
  assert.equal(signup.field('password'), undefined);
  await signup.submit();
  assert.equal(signup.calls.length, 1);
  signup.click('Play on this device');
  assert.equal((await endSignup).guest, true);
  assert.equal(signup.body.children.length, 0);

  const recovery = fixture();
  const endRecovery = recovery.start({allowGuest: true});
  recovery.click('Forgot password?');
  recovery.set({login:'test@example.test'});
  await recovery.submit();
  assert.deepEqual(recovery.calls, [{action:'forgot',login:'test@example.test'}]);
  assert.equal(recovery.title(), 'Check your email');
  recovery.click('Back to sign in');
  recovery.respond(async () => ({ok:false,status:401,json:async () => ({error:'Could not sign in.'})}));
  recovery.set({login:'demo',password});
  await recovery.submit();
  assert.equal(recovery.message(), 'Could not sign in.');
  let completeLogin;
  recovery.respond(() => new Promise(resolve => { completeLogin = resolve; }));
  const inFlight = recovery.submit();
  await recovery.submit();
  assert.equal(recovery.calls.filter(call => call.action === 'login').length, 2);
  completeLogin({ok:true,json:async () => ({name:'demo',code:'sample-code'})});
  await inFlight;
  assert.equal(await endRecovery, 'demo');
  assert.equal(recovery.opens[0].authenticated, true);

  for (const [key, action] of [['verifyEmail','verify'], ['resetPassword','reset']]) {
    const f = fixture('#' + key + '=' + token);
    assert.equal(f.location.hash, '');
    assert.equal(f.location.search, '?view=city');
    const link = f.api.takeLink();
    assert.equal(link.action, action);
    assert.equal(link.token, token);
    assert.equal(f.api.takeLink(), null);
    const end = f.start({mode:link.action,token:link.token});
    f.set({password}); await f.submit();
    assert.deepEqual(f.calls, [{action,token,password}]);
    assert.equal(await end, 'demo');
    assert.equal(f.opens[0].authenticated, true);
  }

  const bad = fixture();
  const endBad = bad.start({mode:'verify',token:'bad',cancel:true});
  bad.set({password}); await bad.submit();
  assert.match(bad.message(),/invalid/);
  assert.equal(bad.calls.length,0);
  bad.click('Back to city'); assert.equal(await endBad,null);

  const legacy = fixture();
  const endLegacy = legacy.start({allowGuest:true});
  legacy.click('Open legacy city with a key');
  legacy.set({name:'DEMO',cityKey:'invalid'}); await legacy.submit();
  assert.match(legacy.message(), /32-character/);
  legacy.set({cityKey:cityKey.toUpperCase()}); await legacy.submit();
  assert.equal(await endLegacy,'demo');
  assert.equal(legacy.opens[0].authenticated,false);
  assert.equal(legacy.opens[0].result.code,cityKey);
  assert.equal(legacy.calls.length,0);

  const linked = fixture();
  const endLink = linked.start({mode:'link',cityName:'demo',cityKey,cancel:true});
  assert(linked.field('name').readOnly);
  assert.equal(linked.field('cityKey'),undefined);
  linked.set({email:'demo@example.test',password}); await linked.submit();
  assert.deepEqual(linked.calls,[{action:'signup',name:'demo',email:'demo@example.test',password,cityKey}]);
  linked.click('Back to city'); assert.equal(await endLink,null);
  console.log('PASS: player dialog sign-up, verification/reset links, email reset, account login/retry, concurrent submission, legacy city, linking, guest and cancellation');
})().catch(error => { console.error(error); process.exitCode = 1; });
