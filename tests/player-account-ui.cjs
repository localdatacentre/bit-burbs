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
  const events={};
  const window = {addEventListener:(type,listener)=>{events[type]=listener;}};
  let reloads=0;
  location.reload=()=>{reloads++;};
  const document = {body, createElement: name => new Element(name), createTextNode: value => Object.assign(new Element('#text'), {textContent: value})};
  vm.runInNewContext(source, {
    URL, URLSearchParams, window, location, history: {replaceState: (_, __, url) => { location.href = new URL(url, location).href; }},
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
    navigateHash:hash=>{location.hash=hash;events.hashchange();return reloads;},
    start: (options={}) => api.dialog({...options, open: async (result, mode) => {
      opens.push({result, mode});
      return options.open ? options.open(result, mode) : result.name;
    }}),
    respond: fn => { response = fn; },
    click: label => {
      const button = form().querySelectorAll('button').find(el => el.textContent === label);
      assert(button, 'Missing action: ' + label);
      button.onclick();
    },
    actions: () => form().querySelectorAll('button').map(el=>el.textContent),
    field: name => form().elements.namedItem(name),
    set: values => { for (const [key, value] of Object.entries(values)) form().elements.namedItem(key).value = value; },
    submit: () => form().onsubmit({preventDefault() {}}),
    title: () => form().querySelector('h1').textContent,
    message: () => form().querySelector('[role=status]').textContent
  };
}

function assertRequired(f) {
  const dialog=f.body.querySelector('dialog');
  assert(dialog.open);
  assert.equal(dialog.attrs.closedby,'none');
  const escaped={key:'Escape',preventDefault(){this.prevented=true;}};
  dialog.onkeydown(escaped);assert(escaped.prevented);
  const dismissed={preventDefault(){this.prevented=true;}};
  dialog.oncancel(dismissed);assert(dismissed.prevented);
  assert(f.body.querySelector('dialog')?.open,'cancel leaves the account gate open');
  for(const label of ['Play on this device','Open legacy city with a key','Back to city','Do it later']){
    assert(!f.actions().includes(label),'unexpected entry action: '+label);
  }
}

(async () => {
  const token='a'.repeat(64),cityKey='c'.repeat(32),password='fixture password only';
  const partial=fixture();
  let retries=0;
  const endPartial=partial.start({mailAvailable:false,retry:()=>{retries++;}});
  assert.match(partial.form().querySelector('[data-intro]').textContent,/New accounts and password resets are paused/);
  assertRequired(partial);
  assert(!partial.actions().includes('Create player account')&&!partial.actions().includes('Forgot password?'));
  partial.click('Retry connection');assert.equal(retries,1);assertRequired(partial);
  partial.set({login:'demo',password});await partial.submit();
  assert.equal(await endPartial,'demo','verified accounts can sign in during an email outage');

  // Verification is code only: no screen offers a link.
  for(const start of ['login','signup','link']){
    const f=fixture();void f.start({cityName:'demo',cityKey,mode:start});
    assert(!f.actions().includes('Paste verification link'),'no link option on '+start);
    assert(f.actions().includes('Enter verification code'));
  }

  const signup=fixture(),intents=[];
  const endSignup=signup.start({guestSignup:name=>intents.push(name)});
  signup.click('Create player account');
  assert.match(signup.form().querySelector('[data-intro]').textContent,/All beta progress resets at launch/);
  assert.equal(signup.field('password').minLength,12);
  assert.equal(signup.field('email').autocomplete,'email');
  assertRequired(signup);
  signup.set({name:' DEMO ',email:' demo@example.test ',password});
  await signup.submit();
  assert.deepEqual(signup.calls,[{action:'signup',name:'demo',email:'demo@example.test',password}]);
  assert.deepEqual(intents,['demo']);
  assert.equal(signup.title(),'Check your email');
  assert.equal(signup.field('password'),undefined);
  await signup.submit();assert.equal(signup.calls.length,1);
  assert.equal(signup.opens.length,0,'signup alone cannot open a city');
  assertRequired(signup);

  assert(!signup.actions().includes('Paste verification link'));
  assert(signup.actions().includes('Enter verification code'));
  assert.match(signup.form().querySelector('[data-intro]').textContent,/six-digit code/);
  assert.doesNotMatch(signup.form().querySelector('[data-intro]').textContent,/link/i);
  void endSignup;

  for(const start of ['login','signup','link']){
    const f=fixture();
    let opens=0;
    const end=f.start({mode:start,codesAvailable:true,cityKey,open:async result=>{
      if(++opens===1)throw Error('Try loading the city again.');
      return result.name;
    }});
    if(start==='login')f.set({login:'Demo'});
    else{
      f.set({name:'Demo',email:'demo@example.test',password});
      await f.submit();
      assert.match(f.form().querySelector('[data-intro]').textContent,/six-digit code/);
    }
    f.click('Enter verification code');
    assert.equal(f.field('name').value.toLowerCase(),'demo');
    assert.equal(f.field('code').type,'text');
    assert.equal(f.field('code').inputMode,'numeric');
    assert.equal(f.field('code').autocomplete,'one-time-code');
    assert.equal(f.field('password').value,'');
    f.set({code:'1234',password});
    await f.submit();assert.match(f.message(),/six digits/);
    assert(!f.calls.some(row=>row.action==='verifyCode'));
    f.click('Get a new code');await f.submit();
    assert.deepEqual(f.calls.at(-1),{action:'resendVerification',name:'demo'});
    assert.equal(f.title(),'Enter your code');
    assert.match(f.message(),/If that username has a pending/);
    f.set({code:'012345',password});
    f.respond(async()=>({ok:false,status:400,json:async()=>({error:'That code or password is invalid or expired.'})}));
    await f.submit();assert.equal(f.opens.length,0);assertRequired(f);
    assert.match(f.message(),/invalid or expired/);
    f.respond(async()=>({ok:true,json:async()=>({name:'demo',code:cityKey})}));
    await f.submit();assert.equal(f.message(),'Try loading the city again.');
    await f.submit();
    assert.equal(await end,'demo');
    assert.deepEqual(f.calls.at(-1),{action:'verifyCode',name:'demo',code:'012345',password});
    assert.equal(f.calls.filter(r=>r.action==='verifyCode').length,2,'city load retry preserves the verified session');
    assert.equal(f.opens.at(-1).mode,'verify','code verification uses the normal guest import and cloud session checks');
  }
  const oldService=fixture();void oldService.start();
  assert(oldService.actions().includes('Enter verification code'),'codes are the only way to verify');

  const recovery=fixture(),endRecovery=recovery.start();
  recovery.click('Forgot password?');
  recovery.set({login:'test@example.test'});
  await recovery.submit();
  assert.deepEqual(recovery.calls,[{action:'forgot',login:'test@example.test'}]);
  assert.equal(recovery.title(),'Check your email');
  assertRequired(recovery);
  recovery.click('Back to sign in');
  recovery.respond(async()=>({ok:false,status:401,json:async()=>({error:'Could not sign in.'})}));
  recovery.set({login:'demo',password});
  await recovery.submit();
  assert.equal(recovery.message(),'Could not sign in.');
  assert.equal(recovery.opens.length,0);
  let completeLogin;
  recovery.respond(()=>new Promise(resolve=>{completeLogin=resolve;}));
  const inFlight=recovery.submit();
  await recovery.submit();
  assert.equal(recovery.calls.filter(call=>call.action==='login').length,2);
  completeLogin({ok:true,json:async()=>({name:'demo',code:'sample-code'})});
  await inFlight;
  assert.equal(await endRecovery,'demo');
  assert.equal(recovery.opens[0].mode,'login');

  for(const [field,action] of [['resetPassword','reset']]){
    const f=fixture('#'+field+'='+token);
    assert.equal(f.location.hash,'');
    assert.equal(f.location.search,'?view=city');
    const link=f.api.takeLink();
    assert.equal(link.action,action);assert.equal(link.token,token);assert.equal(f.api.takeLink(),null);
    assert.equal(f.navigateHash('#settings'),0,'ordinary game fragments do not restart the game');
    assert.equal(f.navigateHash('#'+field+'='+token),1,'opening the email in the same tab returns to account startup');
    let attempts=0;
    const end=f.start({mode:link.action,token:link.token,open:async result=>{
      if(++attempts===1)throw Error('Could not reach city.');
      return result.name;
    }});
    f.set({password});
    f.respond(async()=>({ok:false,status:400,json:async()=>({error:'Invalid or expired email link.'})}));
    await f.submit();
    assert.equal(f.opens.length,0);assertRequired(f);
    assert.match(f.message(),/Forgot password.*fresh reset link/);
    f.respond(async()=>({ok:true,json:async()=>({name:'demo',code:cityKey})}));
    await f.submit();assert.equal(f.message(),'Could not reach city.');
    assertRequired(f);
    await f.submit();
    assert.equal(await end,'demo');assert.equal(attempts,2);
    assert.deepEqual(f.calls,[{action,token,password},{action,token,password}],'retrying the city read reuses the issued session');
    assert.equal(f.opens[1].mode,action);
  }

  const oldLink=fixture('#verifyEmail='+token);
  assert.equal(oldLink.api.takeLink().action,'verify');
  void oldLink.start({mode:'verify',token});
  assert.equal(oldLink.title(),'Enter your code','old verification links open the code screen');
  assert.match(oldLink.message(),/now uses codes/);

  const bad=fixture();void bad.start({mode:'reset',token:'bad'});
  bad.set({password});await bad.submit();
  assert.match(bad.message(),/invalid/);
  assert.equal(bad.calls.length,0);
  assertRequired(bad);

  // Password reset by code, once the server offers it.
  const coded=fixture();let openedMode;
  const endCoded=coded.start({passwordCodes:true,open:async(result,mode)=>{openedMode=mode;return result.name;}});
  coded.click('Forgot password?');
  assert.equal(coded.title(),'Reset your password');
  coded.set({login:'Demo'});await coded.submit();
  assert.deepEqual(coded.calls.at(-1),{action:'forgotCode',login:'Demo'});
  assert.equal(coded.title(),'Choose a new password');
  assert.match(coded.message(),/six-digit code/);
  assert.equal(coded.field('login').value,'Demo');
  coded.set({code:'12',password});await coded.submit();
  assert.match(coded.message(),/six digits/);
  coded.respond(async()=>({ok:true,json:async()=>({name:'demo',code:cityKey})}));
  coded.set({code:'004321',password});await coded.submit();
  assert.deepEqual(coded.calls.at(-1),{action:'resetCode',login:'Demo',code:'004321',password});
  assert.equal(await endCoded,'demo');assert.equal(openedMode,'reset');

  const oldReset=fixture();void oldReset.start({mode:'reset',token,passwordCodes:true});
  assert.equal(oldReset.title(),'Reset your password','old reset links ask for a code once codes are available');

  for(const remembered of [false,true]){
    const legacy=fixture();
    void legacy.start(remembered?{mode:'link',cityName:'demo',cityKey}:{});
    if(remembered){
      assert(legacy.field('name').readOnly);
      assert.equal(legacy.field('cityKey'),undefined,'a recovery key stored on the device is used privately');
    }else{
      legacy.click('Link an existing city');
      legacy.set({name:'DEMO',cityKey:'invalid',email:'demo@example.test',password});
      await legacy.submit();assert.match(legacy.message(),/32-character/);assert.equal(legacy.calls.length,0);
      legacy.set({cityKey:cityKey.toUpperCase()});
    }
    legacy.set({email:'demo@example.test',password});await legacy.submit();
    assert.deepEqual(legacy.calls,[{action:'signup',name:'demo',email:'demo@example.test',password,cityKey}]);
    assert.equal(legacy.title(),'Check your email');assert.equal(legacy.opens.length,0);
    assertRequired(legacy);
    legacy.click('Back to sign in');assertRequired(legacy);
  }

  const settings=fixture(),endSettings=settings.start({mode:'forgot',settings:true,cityName:'demo'});
  settings.click('Back to city');assert.equal(await endSettings,null);
  assert.equal(settings.opens.length,0);
  const reset=fixture(),endReset=reset.start({mode:'forgot',settings:true});
  reset.set({login:'demo'});await reset.submit();reset.click('Back to city');assert.equal(await endReset,null);
  console.log('PASS: mandatory verified account dialogs, legacy linking, email outage, guest transfer links, verification retries, reset and settings cancellation');
})().catch(error=>{console.error(error);process.exitCode=1;});
