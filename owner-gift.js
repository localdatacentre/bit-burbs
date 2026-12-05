(() => {
  'use strict';
  const classic={
    cash:['Coins','cash'], stars:['Dosh','dosh'], crateVouchers:['Crate vouchers','crateVoucher'],
    tickets:['Wheel tickets','ticket'], restockVouchers:['Restock vouchers','voucher'], deeds:['Deeds','deed'],
    xp:['XP','xp'],coinBoost10:['10-minute double coin boosts','boost']
  };
  function linesFor(receipt){
    if(Array.isArray(receipt.lines)&&receipt.lines.length)return receipt.lines;
    return Object.entries(classic).flatMap(([id,[label,icon]])=>{
      const quantity=receipt.amounts?.[id];
      return Number.isSafeInteger(quantity)&&quantity>0?[{id,quantity,label,icon}]:[];
    });
  }
  function unseen(record){
    return Object.values(record.ownerGifts||{}).filter(g=>g&&typeof g.id==='string'&&!record.ownerGiftSeen?.[g.id])
      .sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
  }
  // Only replay a transition the authenticated server has identified as entirely
  // made up of owner grants since our exact revision. Ordinary device edits
  // still go through the game's existing conflict handling.
  function merge(local,remote,base,award){
    const proof=remote.ownerGiftRebase;
    if(!remote.city||!remote.revision||!proof||proof.baseRevision!==base||
       proof.revision!==remote.revision||remote.revision===base||!Array.isArray(proof.receipts))return null;
    const city={...local}, buildings=new Map(),ids=new Set();
    const count=(old,n)=>{
      const value=(old??0)+n;
      if(!Number.isFinite(value)||value<0||value>Number.MAX_SAFE_INTEGER)throw Error('Gift amount exceeds the city limit.');
      return value;
    };
    // Core.award may update unconverted crate inventories when a level changes.
    if(city.crates)city.crates={...city.crates};
    for(const receipt of proof.receipts){
      if(!receipt?.id||ids.has(receipt.id)||!receipt.amounts)return null;
      ids.add(receipt.id);
      for(const [key,n] of Object.entries(receipt.appliedAmounts||receipt.amounts)){
        if(!n)continue;
        if(!Number.isSafeInteger(n)||n<0)return null;
        if(key==='xp')award(city,n);
        else if(key==='coinBoost10')city.coinBoostTokens={...city.coinBoostTokens,10:count(city.coinBoostTokens?.[10],n)};
        else if(Object.hasOwn(classic,key))city[key]=count(city[key],n);
        else if(key.startsWith('decoration.')){
          const model=key.slice(11);
          city.items={...city.items,[model]:count(city.items?.[model],n)};
          city.shopItems={...city.shopItems,[model]:count(city.shopItems?.[model],n)};
          city.bagUnread=true;
        }else if(key.startsWith('building.')){
          const model=key.slice(9);
          buildings.set(model,count(buildings.get(model),n));
        }else if(!key.startsWith('crate.'))return null;
        // Modern crate stock is authoritative in the Exchange envelope.
      }
    }
    let quantity=0;
    for(const n of buildings.values())quantity+=n;
    if(quantity){
      const bag=remote.city.storedBuildings;
      if(!Array.isArray(bag)||bag.length<quantity)return null;
      const added=bag.slice(-quantity);
      for(const entry of added){
        const id=entry?.building?.id,n=buildings.get(id);
        if(!n)return null;
        buildings.set(id,n-1);
      }
      const localBag=city.storedBuildings||[];
      const usable=added.filter(entry=>{
        const id=entry.building.id;
        return !['hall','school'].includes(id)||
          !localBag.some(b=>b?.building?.id===id)&&!(city.tiles||[]).some(t=>t?.id===id);
      });
      if(usable.length){city.storedBuildings=[...localBag,...usable];city.bagUnread=true;}
    }
    return city;
  }
  function writeMerged(storage,slot,city,base,revision){
    // Both keys survive interrupted writes: if the city landed but its revision
    // did not, readRevision recovers the paired revision before the next replay.
    const value=JSON.stringify({...city,_ownerGiftSync:{base,revision}},(k,v)=>k==='_'?undefined:v);
    storage.setItem(slot,value);
    storage.setItem(slot+':cloud-revision',revision);
  }
  function readRevision(storage,slot){
    const rev=storage.getItem(slot+':cloud-revision');
    try{
      const marker=JSON.parse(storage.getItem(slot))?._ownerGiftSync;
      if(marker&&marker.base===rev&&typeof marker.revision==='string')return marker.revision;
    }catch{}
    return rev;
  }
  function show(receipt,iconCanvas,acknowledge){
    const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
    const dialog=el('dialog','mayor-gift');
    dialog.setAttribute('aria-labelledby','ownerGiftTitle');
    const head=el('header'),title=el('h2',null,'A gift for the mayor');
    title.id='ownerGiftTitle';head.append(title);
    const lines=linesFor(receipt);
    const sent=lines.filter(line=>line.quantity>0).length;
    head.append(el('p',null,sent===1?'1 reward type delivered':sent+' reward types delivered'));
    const scroll=el('div','mayor-gift-scroll');
    scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Gift contents');
    if(receipt.message)scroll.append(el('p','mayor-gift-message',receipt.message));
    const list=el('ul');
    for(const line of lines){
      const item=el('li');
      const qty=el('b',null,line.quantity>0?'+'+Number(line.quantity).toLocaleString():line.note||'Already owned');
      const kind=line.id.startsWith('crate.')?'crate':classic[line.id]?.[1]||'item';
      let icon;
      if(kind==='crate'&&/^crate\.(silver|gold|emerald|ruby|diamond)$/.test(line.id)){
        icon=el('img');icon.src='./exchange-art/'+line.id.slice(6)+'.png';
        icon.alt='';icon.width=24;icon.height=24;icon.style.objectFit='contain';
      }else icon=iconCanvas(kind,null,24);
      item.append(icon,el('span',null,line.label),qty);list.append(item);
    }
    scroll.append(list);
    const footer=el('footer'),status=el('p'),done=el('button','pixel-btn pb','Done');
    done.type='button';status.setAttribute('role','status');
    done.onclick=async()=>{
      if(done.disabled)return;
      done.disabled=true;status.textContent='Saving receipt…';
      try{await acknowledge();dialog.close();dialog.remove();}
      catch{status.textContent='Could not sync the receipt. Tap Done to retry.';done.disabled=false;}
    };
    footer.append(status,done);dialog.append(head,scroll,footer);
    dialog.addEventListener('cancel',event=>event.preventDefault());
    document.body.append(dialog);dialog.showModal();scroll.focus({preventScroll:true});
    return dialog;
  }
  const api={linesFor,unseen,merge,writeMerged,readRevision,show};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else globalThis.BBOwnerGifts=api;
})();
