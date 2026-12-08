// Shares the Exchange page's renderers. Account commands always settle on the server.
let shared=Boolean(embeddedCrates?.accountRef&&Number.isSafeInteger(embeddedCrates.crateRevision));
let marketBusy=false,refreshing=false,viewGeneration=0,viewDisplayKey='';
let requestedCity=embeddedCrates?.cityName||new URLSearchParams(location.search).get('city');
let visit=0,awake=false,storageReadNeeded=false,redrawOnWake=false;
const roomActive=()=>!embeddedCrates||window.BBCityRoom.isActive();
function showExchangeControls(visible){
 for(const id of ['wallet','pageNav','screen','modalRoot'])document.getElementById(id).style.display=visible?'':'none';
}
if(requestedCity&&!globalThis.BBStage)showExchangeControls(false);
const incomingLink=new URLSearchParams(location.hash.slice(1)).get('link');
if(incomingLink)sessionStorage.setItem('exchange-invite',incomingLink);
const accountBar=document.getElementById('exchangeAccount');
async function exchangeFetch(body){
 if(!roomActive())throw Error('Room closed.');
 const startedIn=visit;
 const res=globalThis.BBStage?.liveRelease?await (body?window.liveCityRelease('releaseExchange',body):readRoom('releaseExchange')):await fetch(globalThis.BBStage?'/staging/api/exchange':'/api/exchange',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
 const result=await res.json();
 if(startedIn!==visit||!roomActive())throw Error('Room closed.');
 if(!res.ok)throw Object.assign(new Error(result.error||'Exchange unavailable.'),{status:res.status});
 return result;
}
const accountAccessDenied=status=>[401,403,426,428].includes(status);
function requireCitySignIn(message){
 leaveSharedView();
 showExchangeControls(false);
 accountBar.textContent=message+' ';
 const city=document.createElement('a');city.href='./';city.textContent='Sign in to your city';accountBar.append(city);
}
function addRefreshButton(){
 const button=document.createElement('button');
 button.textContent='Retry';
 button.onclick=loadExchange;
 accountBar.append(button);
}
// The live city never shows sync errors. It keeps the crates on screen and retries
// quietly; a held purchase keeps its original retry ID, so it settles at most once.
let quietRetryTimer=null,quietRetryCount=0;
const quietRecovery=()=>Boolean(embeddedCrates);
function recoverQuietly(){
 showExchangeControls(true);
 accountBar.textContent=data.crateInventoryError||'';
 clearTimeout(quietRetryTimer);
 const startedIn=visit;
 const wait=[1500,4000,8000,15000,30000][Math.min(quietRetryCount++,4)];
 quietRetryTimer=setTimeout(()=>{
  quietRetryTimer=null;
  if(startedIn!==visit||!roomActive())return;
  if(marketBusy||animation||waitingForView){quietRetryCount--;recoverQuietly();return;}
  void loadExchange();
 },wait);
}
function recovered(){clearTimeout(quietRetryTimer);quietRetryTimer=null;quietRetryCount=0;}
function pendingKey(accountRef){return 'banksia-exchange:pending-city-command:'+accountRef;}
async function sendSavedCommand(command){
 const key=pendingKey(command.accountRef);
 try{
  const view=await exchangeFetch(command);
  sessionStorage.removeItem(key);
  return view;
 }catch(error){
  if([400,409,413].includes(error.status))sessionStorage.removeItem(key);
  throw error;
 }
}
function displayKey(view){
 return JSON.stringify([view.accountRef,view.name,view.wallet,view.stock,view.opening,view.assets,view.listings,
  view.crateInventoryError,view.featured,view.rotationStart,view.visible,view.issued]);
}
function useShared(view){
 if(requestedCity&&view.name!==requestedCity){
  showExchangeControls(false);
  throw Object.assign(Error('Open the Exchange with the account linked to '+requestedCity+'.'),{status:403});
 }
 viewDisplayKey=displayKey(view);
 storageReadNeeded=false;
 rotationStart=view.rotationStart;
 showExchangeControls(true);
 shared=true;data={...view,ordinary:[],settings:{motion:false},claims:[]};
 if(globalThis.BBStage?.liveRelease){
  accountBar.textContent=view.crateInventoryError||'';
  return;
 }
 accountBar.replaceChildren(document.createTextNode('Linked city · '+view.name+' · City balance '));
 if(view.crateInventoryError)accountBar.append(document.createTextNode(view.crateInventoryError+' '));
 if(globalThis.BBStage){
  const city=document.createElement('a');city.href=globalThis.BBStage.liveRelease?'./':'/staging/';city.textContent='Back to city';accountBar.append(city);
 }else addRefreshButton();
}
function leaveSharedView(){
 if(shared){
  shared=false;clearTimeout(animation?.timer);animation=null;
  if(!globalThis.BBStage)try{data=JSON.parse(localStorage.getItem(key))||fresh();}catch{data=fresh();}
 }
 showExchangeControls(!requestedCity&&!globalThis.BBStage);
 closeModal();
 if(!requestedCity&&!globalThis.BBStage)render();
}
async function loadExchange(background=false){
 if(!roomActive())return;
 const startedIn=visit;
 const passive=background===true&&shared&&!sessionStorage.getItem(pendingKey(data.accountRef));
 if(marketBusy||animation||(passive&&refreshing))return;
 if(passive)refreshing=true;else marketBusy=true;
 const generation=++viewGeneration;
 try{
  const token=!globalThis.BBStage&&sessionStorage.getItem('exchange-invite');
  const view=await exchangeFetch(token?{action:'link',token}:null);
  if(generation!==viewGeneration)return;
  if(token){sessionStorage.removeItem('exchange-invite');history.replaceState(null,'',location.pathname+location.search);}
  if(view.linked===false&&globalThis.BBStage?.liveRelease){requireCitySignIn('A verified beta account is required.');return;}
  if(view.linked===false){leaveSharedView();accountBar.textContent=requestedCity?'Open the owner dashboard invite for '+requestedCity+' to link your city.':'Practice mode · Open your city invite from the owner dashboard to link this account.';return;}
  if(passive){
   const changed=displayKey(view)!==viewDisplayKey;
   useShared(view);
   if(changed)render();
   return;
  }
  const previousOpening=data.opening;
  clearTimeout(animation?.timer);animation=null;useShared(view);
  const saved=sessionStorage.getItem(pendingKey(view.accountRef));
  if(saved){
   const command=JSON.parse(saved);
   if(command.accountRef!==view.accountRef)throw Error('Pending command belongs to a different city.');
   command.account=view.name; // A renamed city still owns its original request.
   try{useShared(await sendSavedCommand(command));}
   catch(error){
    if(error.status!==409)throw error;
    useShared(await exchangeFetch());closeModal();render();recovered();
    if(!data.opening&&!quietRecovery())toast(error.message);
    return;
   }
  }
  // Keep locally opened drop odds visible while the first account read finishes.
  if(saved||previousOpening||data.opening)closeModal();
  render();recovered();
  return !saved;
 }catch(err){
  if(generation!==viewGeneration)return;
  if(passive&&!accountAccessDenied(err.status))return;
  if(err.status===409)sessionStorage.removeItem('exchange-invite');
  if(accountAccessDenied(err.status)){showExchangeControls(false);requireCitySignIn(err.message);}
  else if(quietRecovery()){render();recoverQuietly();}
  else{
   if(shared||requestedCity||globalThis.BBStage)showExchangeControls(false);
   accountBar.textContent='Could not load your crates. '+err.message+' ';
   addRefreshButton();
  }
 }finally{if(startedIn===visit){if(passive)refreshing=false;else marketBusy=false;}}
}
async function settle(command,button,pendingOpening){
 if(marketBusy||!shared||!roomActive())return;
 const startedIn=visit;
 ++viewGeneration;
 marketBusy=true;
 button.disabled=true;
 button.setAttribute('aria-busy','true');
 if(command.action==='open'){button.textContent='Opening…';pendingOpening ||= showOpeningPending(command.tier,command.count);}
 try{
  const key=pendingKey(data.accountRef);
  const saved=sessionStorage.getItem(key);
  const request=saved?JSON.parse(saved):{
   ...command,account:data.name,accountRef:data.accountRef,revision:['crate','open','finish'].includes(command.action)?data.crateRevision:data.revision,
   requestId:crypto.randomUUID()
  };
  if(request.accountRef!==data.accountRef)throw Error('Pending command belongs to a different city.');
  if(!saved)sessionStorage.setItem(key,JSON.stringify(request));
  useShared(await sendSavedCommand(request));
  const elapsed=pendingOpening?.finish(request.action==='open'&&!saved)||0;pendingOpening=null;
  if(request.action!=='crate'&&!elapsed?.dialog)closeModal();
  if(request.action==='open'&&!saved){render(false);showOpening(false,elapsed);}
  else render();
  recovered();
  return !saved;
 }catch(err){
  pendingOpening?.finish();pendingOpening=null;
  if(startedIn!==visit||!roomActive())return;
  if(accountAccessDenied(err.status)){requireCitySignIn(err.message);return;}
  if(err.status===409){
   try{useShared(await exchangeFetch());closeModal();render();recovered();if(!data.opening&&!quietRecovery())toast(err.message);return;}catch{}
  }
  if(quietRecovery()){render();recoverQuietly();return;}
  showExchangeControls(false);
  accountBar.textContent=(err.message||'Could not confirm your last action.')+' ';
  addRefreshButton();
 }finally{pendingOpening?.finish();if(startedIn===visit)marketBusy=false;}
}
function sharedRoutes(b){
 const d=b.dataset,a=d.action||'';
 if(a.startsWith('place-')||a.startsWith('pack-')){const split=a.indexOf('-');return {action:a.slice(0,split),asset:a.slice(split+1)};}
 if(d.cancelListing)return {action:'unlist',listing:d.cancelListing};
 if(a==='buy-crate')return {action:'crate',tier:tierIndex};
 if(a==='open-crate'||a==='open-three')return {action:'open',tier:tierIndex,count:a==='open-three'?3:1};
 if(a==='finish-opening')return {action:'finish',receipt:data.opening?.receipt};
 if(a.startsWith('confirm-buy-')){const [listing,price]=a.slice(12).split('@');return {action:'buy',listing,price:Number(price)};}
 if(a.startsWith('confirm-sell-'))return {action:'list',asset:a.slice(13),price:Number($('#sellPrice').value)};
}
let firstViewRead=null,waitingForView=false;
function readFirstView(){
 if(!firstViewRead){
  const request=loadExchange().finally(()=>{if(firstViewRead===request)firstViewRead=null;});
  firstViewRead=request;
 }
 return firstViewRead;
}
async function settleEmbeddedNow(command,button,pendingOpening=null){
 if(waitingForView||(marketBusy&&!firstViewRead)||!roomActive())return;
 const startedIn=visit;
 pendingOpening ||= command.action==='open'?showOpeningPending(command.tier,command.count):null;
 try{
 if(!shared||firstViewRead){
  waitingForView=true;
  button.disabled=true;
  button.setAttribute('aria-busy','true');
  try{
   if(!await readFirstView()||startedIn!==visit||!roomActive()||!shared||data.crateInventoryError)return;
   if(data.opening && (command.action!=='finish'||command.receipt!==data.opening.receipt))return;
   if(command.action==='finish'&&!data.opening)return;
  }finally{if(startedIn===visit)waitingForView=false;}
 }
 return await settle(command,button,pendingOpening);
 }finally{pendingOpening?.finish();}
}
// Reserve the display immediately; only server replies change confirmed balances.
const purchaseQueue=[];
window.BBCratePurchases=purchaseQueue;
let purchaseRun=null,waitingPurchaseAction=false,purchaseSucceeded=true;
async function drainPurchases(){
 const startedIn=visit;
 purchaseSucceeded=true;
 try{
  while(purchaseQueue.length&&startedIn===visit&&roomActive()){
   const item=purchaseQueue[0];
   const button=document.createElement('button');
   const confirmed=await settleEmbeddedNow({action:'crate',tier:item.tier},button);
   if(startedIn!==visit||!roomActive())return;
   purchaseQueue.shift();
   if(!confirmed){purchaseSucceeded=false;purchaseQueue.length=0;return;}
   render();
  }
 }finally{
  if(startedIn===visit&&roomActive())render();
 }
}
function queueCratePurchase(command){
 if(!roomActive()||waitingPurchaseAction||data.opening||data.crateInventoryError||
    (marketBusy&&!purchaseRun&&!firstViewRead))return;
 const cost=tiers[command.tier]?.[1];
 if(!cost||crateVoucherBalance()<cost)return;
 purchaseQueue.push({tier:command.tier,cost});
 render();
 if(!purchaseRun){
  const run=drainPurchases().finally(()=>{if(purchaseRun===run)purchaseRun=null;});
  purchaseRun=run;
 }
 return purchaseRun;
}
async function settleEmbedded(command,button){
 if(command.action==='crate')return queueCratePurchase(command);
 if(!purchaseRun)return settleEmbeddedNow(command,button);
 if(waitingPurchaseAction||!roomActive())return;
 const startedIn=visit;
 waitingPurchaseAction=true;
 const pending=command.action==='open'?showOpeningPending(command.tier,command.count):null;
 try{
  await purchaseRun;
  if(startedIn!==visit||!roomActive()||!purchaseSucceeded)return;
  return await settleEmbeddedNow(command,button,pending);
 }finally{
  pending?.finish();
  if(startedIn===visit)waitingPurchaseAction=false;
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||(!shared&&!embeddedCrates))return;
 if(embeddedCrates&&storageReadNeeded&&b.dataset.page==='storage'&&roomActive())void readFirstView();
 if(b.dataset.claim||b.dataset.replace||['shop-3','boost-demo'].includes(b.dataset.action)){
  e.stopImmediatePropagation();toast('Open your city to use this action.');return;
 }
 const cmd=sharedRoutes(b);
 if(cmd){
  e.stopImmediatePropagation();
  if(cmd.action==='crate' && $('#modalRoot').children.length)return;
  if(!b.disabled){
   if(embeddedCrates||cmd.action==='crate'||purchaseRun)void settleEmbedded(cmd,b);
   else if(!marketBusy)void settle(cmd,b);
  }
 }
},true);
window.addEventListener('focus',()=>{if(!embeddedCrates&&shared&&!data.opening&&!$('#modalRoot').children.length)loadExchange(true);});

if(globalThis.BBStage){
 setInterval(()=>{
  if(roomActive() && shared && !document.hidden && !marketBusy && !animation && !$('#modalRoot').children.length &&
     data.featured && Date.now()>=data.bullEndsAt)loadExchange(true);
 },5000);
}

function wakeCrates(){
 if(awake||!roomActive())return;
 awake=true;
 embeddedCrates=window.BBCityRoom.snapshot();
 const next=crateRoomData(embeddedCrates);
 const sameVault=page==='vault'&&tierIndex===0&&!data.opening&&!next.opening&&
  data.rewardCpm===next.rewardCpm&&data.wallet.crateVouchers===next.wallet.crateVouchers&&data.stock[0]===next.stock[0]&&
  data.crateInventoryError===next.crateInventoryError;
 data=next;
 requestedCity=embeddedCrates.cityName;
 shared=Boolean(data.accountRef&&Number.isSafeInteger(data.crateRevision));
 storageReadNeeded=Boolean(embeddedCrates.needsStorageRead);
 accountBar.textContent=data.crateInventoryError||'';
 showExchangeControls(true);
 page='vault';tierIndex=0;
 if(redrawOnWake||!sameVault)render();
 redrawOnWake=false;
 // A lost response (including one from before a city rename) must be reconciled on return.
 const pending=embeddedCrates.accountRef ? sessionStorage.getItem(pendingKey(embeddedCrates.accountRef))
  : Object.keys(sessionStorage).some(key=>key.startsWith(pendingKey('')));
 if(!Array.isArray(embeddedCrates.stock)||pending)void readFirstView();
}
function sleepCrates(){
 redrawOnWake=waitingForView||marketBusy;
 awake=false;
 visit++;viewGeneration++;
 firstViewRead=null;waitingForView=false;marketBusy=false;refreshing=false;
 purchaseQueue.length=0;purchaseRun=null;waitingPurchaseAction=false;purchaseSucceeded=false;
 clearTimeout(animation?.timer);animation?.runs?.forEach(run=>run.cancel());animation=null;
 recovered();
 closeModal();
}
if(!embeddedCrates)loadExchange();
else{
 window.addEventListener('bb-room-open',wakeCrates);
 window.addEventListener('bb-room-close',sleepCrates);
 wakeCrates();
}
