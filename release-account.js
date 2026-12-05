const releaseCityPrefix='bit-burbs:roster2:';
window.addEventListener('storage',event=>{
 const active=localStorage.getItem(releaseCityPrefix+'last-username');
 if(event.key===null||event.key===releaseCityPrefix+'last-username'||event.key===releaseCityPrefix+active+':cloud-key')location.reload();
});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
window.liveCityRelease = async (action,command) => {
 const prefix=releaseCityPrefix;
 const name=localStorage.getItem(prefix+'last-username');
 const slot=prefix+name;
 const code=localStorage.getItem(slot+':cloud-key');
 const account=localStorage.getItem(slot+':login-name');
 const expires=Number(localStorage.getItem(slot+':email-session'));
 if(!name||!code||(expires>0&&expires<=Date.now()))throw Object.assign(new Error('Sign in to your verified beta account to continue.'),{status:401});
 const requested=new URLSearchParams(location.search).get('city');
 if(requested&&requested!==name)throw Object.assign(new Error('Your active city changed. Return to the city and reopen this page.'),{status:403});
 return fetch('https://bit-burbs-banksia-playtest.enchantingdish1.chatgpt.site/api/live-city',{
  method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
  headers:{'Content-Type':'application/json'},
  body:JSON.stringify({roster:'beta-roster-2',action,name,code,account,command}),
  signal:AbortSignal.timeout(18000)
 });
};
