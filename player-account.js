// Player accounts are separate from the owner administration site.
(() => {
  'use strict';
  const apiUrl='https://bit-burbs-banksia-playtest.enchantingdish1.chatgpt.site/api/player-account';
  function accountLink(fragment) {
    const hash=new URLSearchParams(fragment.slice(1));
    if(hash.has('verifyEmail'))return {action:'verify',token:hash.get('verifyEmail')};
    if(hash.has('resetPassword'))return {action:'reset',token:hash.get('resetPassword')};
    return null;
  }
  let link=accountLink(location.hash);
  if(link)history.replaceState(history.state,'',location.pathname+location.search);
  // A mail app may reuse an already-open game tab for a fragment-only navigation.
  window.addEventListener('hashchange',()=>{if(accountLink(location.hash))location.reload();});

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

  // Accounts are verified with six-digit email codes only. No links.
  const copy={
    login:['Sign in','Sign in to your verified player account to play the beta.','Sign in'],
    signup:['Create player account','We’ll email you a six-digit code to verify your account.','Email me a code'],
    link:['Link your city','Add an email and password. We’ll email you a six-digit code to verify it.','Email me a code'],
    verifyCode:['Enter your code','Enter the six-digit code from your email, with your username and the password you chose.','Verify and open city'],
    resendVerification:['Get a new code','Enter your username and we’ll email a new six-digit code to the address you signed up with.','Email me a code'],
    forgot:['Reset your password','Enter your username or email. If the account has a verified email, we’ll send a six-digit code.','Email me a code'],
    resetCode:['Choose a new password','Enter the six-digit code from your email and choose a new password. This signs you out on your other devices.','Save new password'],
    forgotLink:['Reset your password','Enter your username or email to request a reset email.','Send reset email'],
    reset:['Choose a new password','Changing your password signs out your other devices. If you refresh, reopen the link in your email.','Save password and open city']
  };
  const resetHelp='Use Forgot password? on the sign-in screen to request a fresh reset link.';

  function dialog({mode='login',token,cityName='',cityKey='',open,settings=false,returnToMenu=false,mailAvailable=true,codesAvailable=false,passwordCodes=false,guestSignup,notice='',retry}) {
    const verificationHelp='If you already verified, sign in. Otherwise select Enter verification code, then Get a new code.';
    // Old emails may still hold links. Verification links now point players at the code screen;
    // reset links are only honoured until the server can send reset codes.
    if(mode==='verify'){mode='verifyCode';notice=notice||'Verification now uses codes. Enter the six-digit code from your email, or get a new one.';}
    if(mode==='reset'&&passwordCodes){mode='forgot';notice=notice||'Password resets now use codes. Request one below.';}
    if(mode==='forgot'&&!passwordCodes)mode='forgotLink';
    return new Promise(resolve=>{
      const d=document.createElement('dialog');
      if(!settings){
        d.setAttribute('closedby','none');
        d.onkeydown=event=>{if(event.key==='Escape')event.preventDefault();};
      }
      d.className='player-account-dialog';d.setAttribute('aria-labelledby','player-account-heading');
      d.innerHTML='<form><small>BIT-BURBS</small><h1 id="player-account-heading" tabindex="-1"></h1><p data-intro></p><div data-fields></div><p role="status" aria-live="polite"></p><button class="account-submit" type="submit"></button><div data-nav></div></form>';
      document.body.append(d);
      const form=d.querySelector('form'), heading=form.querySelector('h1'),status=form.querySelector('[role=status]'),
        fields=form.querySelector('[data-fields]'),nav=form.querySelector('[data-nav]'),submit=form.querySelector('[type=submit]');
      let busy=false,pendingEmail=false,pendingSession=null,verificationName=cityName,resetLogin=cityName;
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
        if(next==='verifyCode'||next==='resendVerification'){
          const nameField=form.elements.namedItem('name')||form.elements.namedItem('login');
          if(nameField&&/^[a-z0-9_-]{1,24}$/i.test(nameField.value.trim()))verificationName=nameField.value.trim();
        }
        if(next==='forgot'&&!passwordCodes)next='forgotLink';
        mode=next;pendingEmail=false;pendingSession=null;form.reset();fields.replaceChildren();nav.replaceChildren();status.textContent='';
        const [title,intro,label]=copy[mode],description=form.querySelector('[data-intro]');
        heading.textContent=title;
        description.textContent=intro;
        if(mode==='login'&&!mailAvailable)description.textContent='New accounts and password resets are paused. You can still sign in to a verified account.';
        if(mode==='signup'&&guestSignup)description.textContent='Your local city can move to this account. Verify here using the code from your email. An existing online city takes priority.';
        if(['login','signup','link'].includes(mode))description.textContent+=' All beta progress resets at launch. While you play, the beta admin can view your city and its activity to investigate bugs.';
        submit.hidden=false;submit.textContent=label;
        if(['login','forgot','forgotLink'].includes(mode))input('login','Username or email','text','username',cityName);
        if(mode==='resetCode')input('login','Username or email','text','username',resetLogin);
        if(['signup','link'].includes(mode)){
          const name=input('name','Username','text','username',cityName);name.readOnly=mode==='link'&&!!cityName;
        }
        if(['signup','link'].includes(mode))input('email','Email','email','email');
        if(mode==='verifyCode'||mode==='resendVerification')input('name','Username','text','username',verificationName);
        if(mode==='verifyCode'||mode==='resetCode'){
          const code=input('code','Six-digit code','text','one-time-code');
          code.inputMode='numeric';code.pattern='[0-9]{6}';code.maxLength=6;code.title='Enter all six digits, including any leading zeros.';
        }
        if(['signup','link','reset','resetCode','verifyCode','login'].includes(mode)){
          const fresh=['signup','link','reset','resetCode'].includes(mode);
          input('password',['reset','resetCode'].includes(mode)?'New password':'Password','password',fresh?'new-password':'current-password');
        }
        if(mode==='link'&&!cityKey)input('cityKey','Original city recovery key','password','off');
        if(['login','link','signup','resendVerification'].includes(mode))
          button('Enter verification code',()=>show('verifyCode'));
        if(mode==='verifyCode'&&mailAvailable)button('Get a new code',()=>show('resendVerification'));
        if(mode==='resetCode'&&mailAvailable)button('Get a new code',()=>show('forgot'));
        if(mode==='login'){
          if(mailAvailable){
            button('Create player account',()=>show('signup'));
            button('Link an existing city',()=>show('link'));
            button('Forgot password?',()=>show('forgot'));
          }
          if(retry)button('Retry connection',retry);
        }
        if(mode==='signup')button('Link an existing city',()=>show('link'));
        if(mode!=='login'&&!settings)button('Back to sign in',()=>show('login'));
        if(settings)button('Back to city',()=>finish(null));
        else if(returnToMenu)button('Back to main menu',()=>finish(null));
        heading.focus({preventScroll:true});
      }
      function sent() {
        pendingEmail=true;fields.replaceChildren();submit.hidden=true;nav.replaceChildren();
        heading.textContent='Check your email';
        form.querySelector('[data-intro]').textContent=mode==='forgotLink'
          ?'If that account has a verified email, a password reset email will arrive shortly.'
          :'If your account can be verified, a six-digit code will arrive by email shortly. You can read it on any device and enter it here.';
        status.textContent='';
        if(mode==='signup'||mode==='link'){
          if(mode==='signup'&&guestSignup)form.querySelector('[data-intro]').textContent='To keep this local city, enter the six-digit code from the email here on this device.';
          button('Enter verification code',()=>show('verifyCode'));
        }
        if(settings)button('Back to city',()=>finish(null));
        else if(returnToMenu)button('Back to main menu',()=>finish(null));
        else button('Back to sign in',()=>show('login'));
        heading.focus({preventScroll:true});
      }
      form.onsubmit=async event=>{
        event.preventDefault();if(busy||pendingEmail)return;
        const f=form.elements,name=(f.namedItem('name')?.value||'').trim().toLowerCase(),
          login=(f.namedItem('login')?.value||'').trim(),email=(f.namedItem('email')?.value||'').trim(),
          password=f.namedItem('password')?.value||'';
        const code=f.namedItem('code')?.value||'';
        const legacyKey=(cityKey||f.namedItem('cityKey')?.value||'').trim().toLowerCase().replace(/[\s-]/g,'');
        if(mode==='reset'&&!/^[a-f0-9]{64}$/.test(token||'')){
          status.textContent='This link is invalid. '+resetHelp;return;
        }
        if(mode==='link'&&!/^[a-f0-9]{32}$/.test(legacyKey)){
          status.textContent='Enter the 32-character key from the original city’s Settings.';return;
        }
        if((mode==='verifyCode'||mode==='resetCode')&&!/^[0-9]{6}$/.test(code)){
          status.textContent='Enter all six digits from your email.';return;
        }
        if(['signup','link','reset','resetCode'].includes(mode)&&new TextEncoder().encode(password).length>256){
          status.textContent='Use a password of up to 256 UTF-8 bytes.';return;
        }
        busy=true;form.setAttribute('aria-busy','true');for(const b of form.querySelectorAll('button'))b.disabled=true;
        status.textContent='Connecting…';
        try {
          if(mode==='signup'||mode==='link'){
            await request('signup',{name,email,password,...(mode==='link'?{cityKey:legacyKey}:{})});
            verificationName=name;
            if(mode==='signup'&&guestSignup)guestSignup(name);
            sent();
          }else if(mode==='forgotLink'){await request('forgot',{login});sent();}
          else if(mode==='forgot'){
            await request('forgotCode',{login});
            resetLogin=login;show('resetCode');
            status.textContent='If that account has a verified email, a six-digit code is on its way. Use the newest code.';
          }
          else if(mode==='resetCode'){
            const session=await request('resetCode',{login,code,password});
            if(settings||!open){status.textContent='Password changed.';setTimeout(()=>finish(null),900);}
            else{const city=await open(session,'reset');finish(city);}
          }
          else if(mode==='resendVerification'){
            await request('resendVerification',{name});
            show('verifyCode');
            status.textContent='If that username has a pending verification, a new code will arrive by email. Use the newest code.';
          }
          else{
            // Once verification succeeds, retry a failed city load with the same session.
            if(mode==='login')pendingSession=await request('login',{login,password});
            else if(mode==='verifyCode')pendingSession ||= await request('verifyCode',{name,code,password});
            else pendingSession ||= await request(mode,{token,password});
            const city=await open(pendingSession,mode==='verifyCode'?'verify':mode);finish(city);
          }
        }catch(error){
          if([401,403,426,428].includes(error.status))pendingSession=null;
          const help=!pendingSession&&error.status===400&&mode==='reset' ? ' '+resetHelp
            : !pendingSession&&error.status===400&&mode==='verifyCode' ? ' '+verificationHelp : '';
          status.textContent=error.message+help;
        }
        finally{busy=false;form.removeAttribute('aria-busy');for(const b of form.querySelectorAll('button'))b.disabled=false;}
      };
      d.oncancel=e=>{e.preventDefault();if(!busy&&settings)finish(null);};
      d.showModal();show(mode);status.textContent=notice;
    });
  }
  window.BBPlayerAccount=Object.freeze({request,dialog,takeLink(){const value=link;link=null;return value;}});
})();
