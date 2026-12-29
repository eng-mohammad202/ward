const version='ward-3.1';
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll('./ index.html app.js style.css logo.svg flowers.svg manifest.webmanifest 192.png 512.png Regular.ttf Bold.ttf'.split(' '))).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ward-')&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim()));
self.onfetch=e=>{let u=new URL(e.request.url);if(u.origin===location.origin&&e.request.method==='GET') e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))}
