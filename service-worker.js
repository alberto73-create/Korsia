const CACHE='speed-guard-v5';
const ASSETS=['/','/index.html','/manifest.json','/downloads/release.json','/src/css/styles.css','/src/js/app.js','/src/js/gps.js','/src/js/alerts.js','/src/js/database.js','/src/js/settings.js','/src/js/speech.js','/src/js/vibration.js','/src/js/offline.js','/data/packages/index.v1.json','/data/packages/it-sample/2026-07-01.json','/src/assets/icon.svg','/favicon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  // Cross-origin CDN assets and map tiles must bypass the application cache.
  // Caching opaque responses can make valid stylesheets fail in the browser.
  if(url.origin!==self.location.origin)return;
  event.respondWith(caches.match(event.request).then(async cached=>{
    if(cached)return cached;
    try{
      const response=await fetch(event.request);
      if(response.ok){
        const cache=await caches.open(CACHE);
        await cache.put(event.request,response.clone());
      }
      return response;
    }catch(error){
      if(event.request.mode==='navigate')return caches.match('/index.html');
      throw error;
    }
  }));
});
