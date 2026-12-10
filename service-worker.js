const CACHE='bit-burbs-icons-fresh2-menu9-render4-wordmarks1-gifts1-driveways1-footpaths2-roadworks7-presence2-verified1-legacy-water-repair1-grid-display1-link-reminder1-beta3-player-keys1-water-demand10-utility-tasks-task-rewards-layout-business-balance7-city-rewards1-orbital-gym-20261118-v1-daily1-earnings2075-cats4-yard1-concepts1-release3-jobs1-shell1-instantrooms1-home-nav1-bag2-shop-size2-mobile-polish1-passwords1-build-categories1-home-cpm1-shop-compact1-city-services1-placed-label1-task-payout2-junctions17-notices3-home-buttons15-fps-size1-username-only1-restock1-starter4-instant-open1-smalltasks7-species-crate-random1-adaptive6-unlimited-stops1-rewards34-size-order1-tower-housing2-workforce4-vertex120-smooth-pan1-battery1-direct-canvas2-needs1-depth-strips1-walkers4-quiet-sync2-perf1-dec8-feedback2-parcel11-wheel1-jobs-warning1-email-code1-hunt-rewards6-no-small-tasks1-task-colours1-streak15-day6-hide-collect1-rows-c1-five-crates1-buttons1-bubblegum1-title1-home-a1-dock-art1-buttons2-coastal1-dock-seven1-menu2-leaf1-beta1-home-blue1-restock-mint1-feed-updates1-supply2-stock-buttons1-weather1-rush-menu1-reset6am1-feed-fresh1';
const GAME_PAGE='./index.html?v=feed-fresh1';
const ASSETS=['./menu-city-panorama.webp','./title-menu.css?v=menu4','./updates.json?v=feed3','./sprites/localdatacentre.svg','./sprites/settings.png','./owner-gift.js?v=1','./road-art.js?v=9','./road-roundabout.js?v=6','./road-signals.js?v=3','./legacy-water-repair.js?v=1','./grid-display.js?v=1','./player-account.js?v=codes2','./studio-presence.js?v=3','./city-reward-core.js?v=parcel11','./city-sprites.js?v=2','./sprites/cats-v1.png','./sprites/wildlife-v2.png','./sprites/items-v1.png','./sprites/kangaroo-v1.png','./dosh-shop-schedule.js?v=notices1','./exchange-room.js?v=reset6am1','./page-shell.css?v=reset6am1','./fonts/vt323-400.woff2','./fonts/silkscreen-400.woff2','./fonts/silkscreen-700.woff2','./residential-cats.js?v=atlas4','./cats/lot-maps.json?v=1','./cats/megatron-day.png','./cats/megatron-night.png','./cats/sweetie-day.png','./cats/sweetie-night.png',GAME_PAGE,'./economy-core.js?v=supply3','./daily-task-core.js?v=reset6am1','./exchange-art/silver.png?v=freight-face-v2','./manifest.webmanifest?v=menu2','./bitburbs-icon.svg?v=fresh1','./icons/bit-burbs-180.png?v=fresh2','./icon-192.png?v=fresh1','./icon-512.png?v=fresh1','./binlink-streets.png?v=truck1'];

for(const icon of ['build','tasks','wheel','bag','shop']){
  ASSETS.push(`./sprites/dock/${icon}.png`);
}

for(let dir=0;dir<4;dir++){
  ASSETS.push(`./model-viewer/facilities/parcel-depth-${dir}.png?v=yard3`);
  for(let night=0;night<=1;night++){
    const view=`${dir}-${night}.webp`;
    ASSETS.push(`./model-viewer/sprites/busShelter-${view}?v=footpaths2`,
      `./model-viewer/sprites/warehouse-${view}?v=wordmarks1`,`./model-viewer/facilities/parcel-${view}?v=wordmarks1`);
  }
}

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(ASSETS.map(path=>new Request(path,{cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('bit-burbs-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;

  if(url.pathname.endsWith('/banksia-exchange.html'))return;

  // Hand the response stream to the browser while its copy is written to disk.
  function cacheInBackground(key,response){
    const copy=response.clone();
    event.waitUntil(caches.open(CACHE).then(cache=>cache.put(key,copy)).catch(()=>{}));
  }
  const gameRoot=new URL('./',self.location.href);
  const isPage=url.pathname===gameRoot.pathname||url.pathname===new URL('index.html',gameRoot).pathname;
  if(request.mode==='navigate'&&!isPage)return;
  // The updates feed always comes from the network, so removed or edited
  // entries disappear straight away; the saved copy is only for offline.
  if(url.pathname.endsWith('/updates.json')){
    event.respondWith((async()=>{
      try{
        const fresh=await fetch(new Request(request,{cache:'no-cache'}));
        if(fresh&&fresh.ok)cacheInBackground(request,fresh);
        return fresh;
      }catch(error){
        return (await caches.match(request))||Response.error();
      }
    })());
    return;
  }
  if(isPage){
    event.respondWith((async()=>{
      try{
        const fresh=await fetch(new Request(request,{cache:'no-cache'}));
        if(fresh&&fresh.ok)cacheInBackground(GAME_PAGE,fresh);
        return fresh;
      }catch(error){
        return (await caches.match(GAME_PAGE))||Response.error();
      }
    })());
    return;
  }

  event.respondWith((async()=>{
    const cached=await caches.match(request);
    if(cached)return cached;
    try{
      const response=await fetch(request);
      if(response&&response.ok)cacheInBackground(request,response);
      return response;
    }catch(error){
      return cached||Response.error();
    }
  })());
});





