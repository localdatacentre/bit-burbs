(function(root){
'use strict';
const targetVersion=10, lastLevel=5;
// First public v10 deployment (GitHub Pages run 47308367890).
const firstV10=Date.parse('2026-12-04T09:38:50Z');

// Within one utility model each successive level adds more water. For any
// given number of upgrades, starting with the highest level maximises supply.
function upgradeSchedule(group){
  group.sort((a,b)=>b.level-a.level||a.index-b.index);
  const steps=[],gains=[0];
  for(const site of group)for(let to=site.level+1;to<=lastLevel;to++){
    steps.push({index:site.index,from:to-1,to});
    gains.push(gains[gains.length-1]+site.output[to]-site.output[to-1]);
  }
  return {steps,gains};
}
function firstCover(gains,needed){
  let lo=0,hi=gains.length;
  while(lo<hi){
    const mid=lo+Math.floor((hi-lo)/2);
    if(gains[mid]<needed)lo=mid+1;else hi=mid;
  }
  return lo;
}
function plan({version,oldDemand,oldSupply,baselineDemand=oldDemand,baselineSupply=oldSupply,demand,supply,producers,storedSupply,pumpSupply}){
  if(demand<=supply||!Number.isSafeInteger(pumpSupply)||pumpSupply<=0)return null;
  const byModel=new Map();
  for(const site of producers){
    if(site.level>=lastLevel)continue;
    const key=site.output.join(',');
    if(!byModel.has(key))byModel.set(key,[]);
    byModel.get(key).push(site);
  }
  // Compare every allocation of upgrade counts between the tower and pump.
  // Binary search the longest schedule, so a city with many producers stays cheap.
  const schedules=[...byModel.values()].map(upgradeSchedule).sort((a,b)=>a.steps.length-b.steps.length);
  const deficit=demand-supply;
  const maximum=schedules.reduce((sum,s)=>sum+s.gains[s.steps.length],0);
  let counts=schedules.map(s=>s.steps.length),bestSupply=maximum,bestSteps=counts.reduce((a,b)=>a+b,0);
  if(maximum>deficit){
    function search(i,chosen,added,levels){
      const schedule=schedules[i];
      const limit=Math.min(schedule.steps.length,bestSteps-levels);
      const last=i===schedules.length-1;
      const start=last?firstCover(schedule.gains,deficit-added):0;
      for(let n=start;n<=limit;n++){
        const total=added+schedule.gains[n],steps=levels+n;
        if(total>=deficit){
          if(steps<bestSteps||steps===bestSteps&&total<bestSupply){
            counts=[...chosen,n,...Array(schedules.length-i-1).fill(0)];
            bestSteps=steps;bestSupply=total;
          }
          break;
        }
        if(!last)search(i+1,[...chosen,n],total,steps);
      }
    }
    search(0,[],0,0);
  }
  const upgradesByIndex=new Map();
  schedules.forEach((s,i)=>{
    for(const step of s.steps.slice(0,counts[i])){
      const previous=upgradesByIndex.get(step.index);
      if(previous)previous.to=step.to;
      else upgradesByIndex.set(step.index,{...step});
    }
  });
  const shortfall=Math.max(0,deficit-bestSupply);
  return {version:1,sourceCatalogue:version,oldDemand,oldSupply,baselineDemand,baselineSupply,historicalShortage:oldDemand>oldSupply,demand,supply,
    upgrades:[...upgradesByIndex.values()].sort((a,b)=>a.index-b.index),
    addedSupply:bestSupply,shortfall,storedSupply,
    stockPumps:Math.ceil(Math.max(0,shortfall-storedSupply)/pumpSupply),pumpSupply};
}
function forCity(city,list,size,defs,resourceDemand,resourceSupply,explain){
  function skip(reason,grid){
    if(explain)explain(reason,grid);
    return null;
  }
  const version=city.economyLab?.sizeCatalogueVersion??0;
  if(city.economyLab?.legacyWaterRepair)return skip('already-repaired');
  if(version>=targetVersion)return skip('current-catalogue');
  if(!Number.isInteger(version)||version<0||!Number.isFinite(city.saved)||city.saved<=0
    ||version===0&&city.saved>=firstV10)return skip('unverified-legacy');
  const connected=list.filter(b=>b.ok);
  function grid(at){
    let demand=0,supply=0;
    for(const {t,d} of connected){
      demand+=resourceDemand(t,d,at).wa;
      if(d.type==='util')supply+=resourceSupply(t,d,at).water;
    }
    return {demand,supply};
  }
  const old=grid(version);
  if(!old.demand)return skip('no-connected-demand',old);
  if(!old.supply)return skip('no-historical-supply',old);
  if(version>=8&&old.demand>old.supply)return skip('historical-shortage',old);
  const baseline=version<8?grid(8):old;
  if(baseline.demand>baseline.supply)return skip('v8-shortage',baseline);
  const current=grid(targetVersion);
  if(current.demand<=current.supply)return skip('water-adequate',current);
  if(!current.supply)return skip('no-connected-supply',current);
  // Earlier catalogues used much smaller water plants. A previously short
  // city qualifies only when v8 supported its layout and v10 worsens its
  // requested load even relative to the historical plants it actually owned.
  if(old.demand>old.supply&&BigInt(current.demand)*BigInt(old.supply)<=BigInt(old.demand)*BigInt(current.supply))
    return skip('load-not-worse',current);
  const producers=[];
  for(const {i,j,t,d} of connected){
    if(d.type!=='util'||!resourceSupply(t,d,targetVersion).water)continue;
    const level=t.lvl||1;
    if(!Number.isInteger(level)||level<1||level>=lastLevel)continue;
    const output=[0];
    for(let lvl=1;lvl<=lastLevel;lvl++)output.push(resourceSupply({...t,lvl},d,targetVersion).water);
    producers.push({index:j*size+i,level,output});
  }
  // Stored building cards are restorable for free at their saved level. The
  // separate shop items inventory only places decorations, never water plants.
  let storedSupply=0;
  for(const entry of city.storedBuildings||[]){
    const t=entry?.building,d=defs[t?.id];
    if(d?.type==='util')storedSupply+=resourceSupply(t,d,targetVersion).water;
  }
  const pumpSupply=resourceSupply({id:'pump',lvl:lastLevel},defs.pump,targetVersion).water;
  return plan({version,oldDemand:old.demand,oldSupply:old.supply,baselineDemand:baseline.demand,baselineSupply:baseline.supply,
    ...current,producers,storedSupply,pumpSupply});
}
const api={forCity,plan};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.LegacyWaterRepair=api;
})(globalThis);
