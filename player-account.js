// Player accounts are separate from the owner administration site.
(() => {
  'use strict';
  const apiUrl='https://bit-burbs-banksia-playtest.enchantingdish1.chatgpt.site/api/player-account';
  const hash=new URLSearchParams(location.hash.slice(1));
  const action=hash.has('verifyEmail')?'verify':hash.has('resetPassword')?'reset':null;
  let link=action?{action,token:hash.get(action==='verify'?'verifyEmail':'resetPassword')}:null;
  if(link)history.replaceState(history.state,'',location.pathname+location.search);

  async function request(action,fields={}) {
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try {
      const response=await fetch(apiUrl,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',
        referrerPolicy:'no-referrer',signal:controller.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action,...fields})});
      const reply=await response.json().catch(()=>({}));
      if(!response.ok){
        const error=Error(reply.error||'Player accounts are unavailable. Try again shortly.');
        error.status=response.status;throw error;
      }
      return reply;
    } catch(error) {
      if(error.status)throw error;
      throw Error('Could not reach player accounts. Check your connection and try again.');
    } finally { clearTimeout(timer); }
  }

  const copy={
    login:['Sign in','Open your city on this device.','Sign in'],
    signup:['Create player account','Verify your email to start a cloud city.','Send verification email'],
    link:['Link your city','Add an email and password to keep this city on your other devices.','Send verification email'],
    verify:['Verify your email','Enter the password you chose for this player account.','Verify and open city'],
    forgot:['Reset your password','Enter your username or email to request a reset link.','Send reset email'],
    reset:['Choose a new password','Changing your password signs out your other devices.','Save password and open city'],
    legacy:['Open legacy city','Use your original username and city recovery key.','Open city']
  };

  function dialog({mode='login',token,cityName='',cityKey='',open,allowGuest=false,cancel=false,mailAvailable=true,guestSignup}) {
    return new Promise(resolve=>{
      const d=document.createElement('dialog');
      d.className='player-account-dialog';d.setAttribute('aria-labelledby','player-account-heading');
      d.innerHTML='<form><small>BIT-BURBS</small><h1 id="player-account-heading" tabindex="-1"></h1><p data-intro></p><div data-fields></div><p role="status" aria-live="polite"></p><button class="account-submit" type="submit"></button><div data-nav></div></form>';
      document.body.append(d);
      const form=d.querySelector('form'), heading=form.querySelector('h1'),status=form.querySelector('[role=status]'),
        fields=form.querySelector('[data-fields]'),nav=form.querySelector('[data-nav]'),submit=form.querySelector('[type=submit]');
      let busy=false,pendingEmail=false;
      const finish=value=>{form.reset();d.close();d.remove();resolve(value);};
      function input(name,label,type,autocomplete,value='') {
        const holder=document.createElement('label'),el=document.createElement('input');
        holder.textContent=label;el.name=name;el.type=type;el.required=true;
        el.autocomplete=autocomplete;el.value=value;el.spellcheck=false;
        if(type!=='password')el.autocapitalize='none';
        if(name==='name'){el.maxLength=24;el.pattern='[a-zA-Z0-9_\\-]{1,24}';el.title='1–24 letters, numbers, underscores or hyphens';}
        if(type==='email')el.maxLength=254;
        if(type==='password' && name!=='cityKey'){
          el.maxLength=128;
          if(autocomplete==='new-password'){el.minLength=12;holder.append(document.createTextNode(' (at least 12 characters)'));}
        }
        if(name==='cityKey'){el.maxLength=48;el.autocapitalize='none';}
        holder.append(el);fields.append(holder);return el;
      }
      function button(title,fn) {
        const el=document.createElement('button');el.type='button';el.textContent=title;
        el.onclick=()=>{if(!busy)fn();};nav.append(el);
      }
      function show(next) {
        mode=next;pendingEmail=false;form.reset();fields.replaceChildren();nav.replaceChildren();status.textContent='';
        const [title,intro,label]=copy[mode],description=form.querySelector('[data-intro]');
        heading.textContent=title;
        description.textContent=intro;
        if(mode==='login'&&!mailAvailable)description.textContent='New accounts and password resets are paused. Sign in to an existing city or play on this device.';
        if(mode==='signup'&&guestSignup)description.textContent='To bring your local city, open the verification link in this browser. An existing online save always opens first.';
        if(['login','signup','link','legacy'].includes(mode))description.textContent+=' All beta progress resets at launch.';
        submit.hidden=false;submit.textContent=label;
        if(mode==='login'||mode==='forgot')input('login','Username or email','text','username',cityName);
        if(['signup','link','legacy'].includes(mode)){
          const name=input('name','Username','text','username',cityName);name.readOnly=mode==='link'&&!!cityName;
        }
        if(['signup','link'].includes(mode))input('email','Email','email','email');
        if(['signup','link','reset','verify','login'].includes(mode)){
          const fresh=['signup','link','reset'].includes(mode);
          input('password',mode==='reset'?'New password':'Password','password',fresh?'new-password':'current-password');
        }
        if(mode==='legacy'||(mode==='link'&&!cityKey))input('cityKey','Original city recovery key','password','off');
        if(mode==='login'){
          if(mailAvailable){
            button('Create player account',()=>show('signup'));
            button('Forgot password?',()=>show('forgot'));
          }
          button('Open legacy city with a key',()=>show('legacy'));
        }
        if(mode==='legacy'&&mailAvailable)button('Link a legacy city to email',()=>show('link'));
        if(mode==='signup')button('Link an existing city',()=>show('link'));
        if(mode!=='login'&&!cancel)button('Back to sign in',()=>show('login'));
        if(allowGuest)button('Play on this device',()=>finish({guest:true}));
        if(cancel)button('Back to city',()=>finish(null));
        heading.focus({preventScroll:true});
      }
      function sent() {
        pendingEmail=true;fields.replaceChildren();submit.hidden=true;nav.replaceChildren();
        heading.textContent='Check your email';
        form.querySelector('[data-intro]').textContent=mode==='forgot'
          ?'If that account has a verified email, a password reset link will arrive shortly.'
          :'If your account can be verified, an email with a verification link will arrive shortly.';
        status.textContent='';
        if(cancel)button('Back to city',()=>finish(null));
        else{button('Back to sign in',()=>show('login'));if(allowGuest)button('Play on this device',()=>finish({guest:true}));}
        heading.focus({preventScroll:true});
      }
      form.onsubmit=async event=>{
        event.preventDefault();if(busy||pendingEmail)return;
        const f=form.elements,name=(f.namedItem('name')?.value||'').trim().toLowerCase(),
          login=(f.namedItem('login')?.value||'').trim(),email=(f.namedItem('email')?.value||'').trim(),
          password=f.namedItem('password')?.value||'';
        const legacyKey=(cityKey||f.namedItem('cityKey')?.value||'').trim().toLowerCase().replace(/[\s-]/g,'');
        if(['verify','reset'].includes(mode)&&!/^[a-f0-9]{64}$/.test(token||'')){
          status.textContent='This link is invalid. Request a new email.';return;
        }
        if((mode==='link'||mode==='legacy')&&!/^[a-f0-9]{32}$/.test(legacyKey)){
          status.textContent='Enter the 32-character key from the original city’s Settings.';return;
        }
        if(['signup','link','reset'].includes(mode)&&new TextEncoder().encode(password).length>256){
          status.textContent='Use a password of up to 256 UTF-8 bytes.';return;
        }
        busy=true;form.setAttribute('aria-busy','true');for(const b of form.querySelectorAll('button'))b.disabled=true;
        status.textContent='Connecting…';
        try {
          if(mode==='signup'||mode==='link'){
            await request('signup',{name,email,password,...(mode==='link'?{cityKey:legacyKey}:{})});
            if(mode==='signup'&&guestSignup)guestSignup(name);
            sent();
          }else if(mode==='forgot'){await request('forgot',{login});sent();}
          else{
            const result=mode==='legacy'?{name,code:legacyKey}:mode==='login'?await request('login',{login,password}):await request(mode,{token,password});
            const city=await open(result,mode!=='legacy',mode);finish(city);
          }
        }catch(error){status.textContent=error.message;}
        finally{busy=false;form.removeAttribute('aria-busy');for(const b of form.querySelectorAll('button'))b.disabled=false;}
      };
      d.oncancel=e=>{e.preventDefault();if(!busy&&cancel)finish(null);};
      d.showModal();show(mode);
    });
  }
  window.BBPlayerAccount=Object.freeze({request,dialog,takeLink(){const value=link;link=null;return value;}});
})();
