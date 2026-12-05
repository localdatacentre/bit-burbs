const releaseCityPrefix='bit-burbs:roster2:';
let releasePresence=null;

window.addEventListener('storage',event=>{
 const active=localStorage.getItem(releaseCityPrefix+'last-username');
 if(event.key===null||event.key===releaseCityPrefix+'last-username'||event.key===releaseCityPrefix+active+':cloud-key')location.reload();
});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});

function releaseIdentity(){
 const name=localStorage.getItem(releaseCityPrefix+'last-username');
 const slot=releaseCityPrefix+name;
 const code=localStorage.getItem(slot+':cloud-key');
 const account=localStorage.getItem(slot+':login-name');
 const expires=Number(localStorage.getItem(slot+':email-session'));
 if(!name||!code||(expires>0&&expires<=Date.now()))throw Object.assign(new Error('Sign in to your verified beta account to continue.'),{status:401});
 const requested=new URLSearchParams(location.search).get('city');
 if(requested&&requested!==name)throw Object.assign(new Error('Your active city changed. Return to the city and reopen this page.'),{status:403});
 return {name,code,account};
}
function releaseRequest(body,signal){
 const leaving=body.action==='presence'&&body.visible===false;
 return fetch('https://bit-burbs-banksia-playtest.enchantingdish1.chatgpt.site/api/live-city',{
  method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
  headers:{'Content-Type':leaving?'text/plain;charset=UTF-8':'application/json'},body:JSON.stringify({roster:'beta-roster-2',...body}),
  keepalive:leaving,signal
 });
}
const roomSessionDenied=status=>[401,403,426,428].includes(status);
function stopReleasePresence(){
 releasePresence?.stop();
 releasePresence=null;
}
function startReleasePresence(identity){
 if(releasePresence||!window.BBStudioPresence||window.BBCityRoom||window.top!==window)return;
 // This window is a verified shop or Exchange, with no active city canvas.
 releasePresence=window.BBStudioPresence.start({
  scene:()=> 'room',
  active:()=>true,
  async send(pulse,signal){
   if(!pulse.visible){
    await releaseRequest({...pulse,name:identity.name,code:identity.code});
    return;
   }
   let current;
   try{
    current=releaseIdentity();
    if(current.name!==identity.name||current.code!==identity.code)throw Object.assign(new Error('Player changed.'),{status:401});
    const response=await releaseRequest({...pulse,name:current.name,code:current.code},signal);
    if(!response.ok)throw Object.assign(new Error('Room activity unavailable.'),{status:response.status});
    return response.json();
   }catch(error){
    if(roomSessionDenied(error.status)){
     stopReleasePresence();
     location.reload();
    }
    throw error;
   }
  }
 });
}
window.liveCityRelease=async(action,command)=>{
 const identity=releaseIdentity();
 const response=await releaseRequest({action,...identity,command},AbortSignal.timeout(18000));
 if(roomSessionDenied(response.status))stopReleasePresence();
 else if(response.ok)startReleasePresence(identity);
 return response;
};
