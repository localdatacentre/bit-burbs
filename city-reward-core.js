(function(root){
'use strict';
// Normal staffed income after the 12% restock allowance, independent of boosts,
// stock timers and temporary service outages. Only placed businesses contribute.
const profiles={"red-ibis":{"jobs":88,"rates":[510,637.5,816.0000000000001,1045.5,1326]},"bakery":{"jobs":3,"rates":[24.3915,30.489375,39.0264,50.00257499999999,63.4179]},"coffee":{"jobs":76,"rates":[420,525,672.0000000000001,860.9999999999999,1092.0000000000002]},"grocery":{"jobs":11,"rates":[56.7525,70.940625,90.804,116.342625,147.5565]},"orbital-gym":{"jobs":44,"rates":[240.21750000000003,300.271875,384.34800000000007,492.445875,624.5655]},"gym":{"jobs":13,"rates":[79.09125,99.86025000000002,127.27050000000001,163.254,206.96550000000005]},"hardware":{"jobs":69,"rates":[360,450,576.0000000000001,738,936]},"cinema":{"jobs":38,"rates":[234.2175,292.771875,374.74800000000005,480.14587499999993,608.9655]},"workshop":{"jobs":57,"rates":[270,337.5,432.00000000000006,553.5,702.0000000000001]},"factory":{"jobs":30,"rates":[228.2175,285.271875,365.148,467.845875,593.3655]},"police":{"jobs":20,"rates":[96,119.99999999999999,153.6,196.79999999999998,249.6]},"fire":{"jobs":15,"rates":[72.4125,90.51562499999999,115.85999999999999,148.44562499999998,188.27249999999998]},"clinic":{"jobs":25,"rates":[120,150,192.00000000000003,245.99999999999997,312]},"gas":{"jobs":63,"rates":[300,375,480,615,780]},"warehouse":{"jobs":277,"rates":[1800,2250.0000000000005,2880,3689.9999999999995,4680]},"skyscraper":{"jobs":151,"rates":[900.19125,1125.2390625,1440.306,1845.3920624999998,2340.49725]},"spindleCycles":{"jobs":13,"rates":[66.41249999999998,83.01562499999999,106.26,136.14562499999997,172.6725]},"sundrop":{"jobs":126,"rates":[906.19125,1132.7390625,1449.9060000000002,1857.6920624999998,2356.0972500000003]},"record":{"jobs":50,"rates":[246.2175,307.77187499999997,393.948,504.74587499999996,640.1655]},"books":{"jobs":6,"rates":[43.10775,53.8846875,68.97240000000001,88.37088750000001,112.08015000000002]},"fishchips":{"jobs":7,"rates":[49.10775,61.3846875,78.5724,100.67088749999999,127.68015000000001]},"space":{"jobs":227,"rates":[1500,1875,2400,3075,3900.0000000000005]}};
const crateMinutes=[[10,20],[30,50],[75,120],[180,300],[480,720]];
function cityRate(city){
 let rate=0;
 for(const t of city?.tiles||[]){const p=profiles[t?.id];if(!p)continue;
  const lvl=Math.max(1,Math.min(5,Math.floor(Number(t.lvl)||1)));
  const hired=Math.max(0,Math.min(p.jobs,Number(t.hired)||0));
  rate+=p.rates[lvl-1]*hired/p.jobs;
 }
 return Number.isFinite(rate)?Math.min(1e10,rate*.75*.88):0;
}
function crateRange(tier,low,high,cpm){
 const minutes=crateMinutes[tier];if(!minutes)return [low,high];
 const rate=Number.isFinite(cpm)?Math.max(0,cpm):0;
 return [Math.max(low,Math.round(rate*minutes[0])),Math.max(high,Math.round(rate*minutes[1]))];
}
function wheelAmount(tier,floor,cpm){return Math.max(floor,Math.round(Math.max(0,Number.isFinite(cpm)?cpm:0)*[10,30,90][tier]));}
const api={cityRate,crateRange,wheelAmount,crateMinutes};root.BBCityRewards=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
