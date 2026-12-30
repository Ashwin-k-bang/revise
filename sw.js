/* offline: own files network-first, libraries cache-first, GitHub API never cached */
self.addEventListener('install',e=>e.waitUntil(caches.open('recall6').then(c=>c.addAll(['./','index.html','app.js','dash.js','deck.js','manifest.webmanifest','icon-32.png','icon-180.png','icon-192.png','icon-512.png','icon-maskable-512.png']))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!='GET'||u.hostname=='api.github.com')return;
 const net=()=>fetch(e.request).then(r=>{if(r.ok||r.type=='opaque'){const x=r.clone();caches.open('recall6').then(c=>c.put(e.request,x))}return r});
 e.respondWith(u.origin==location.origin?net().catch(()=>caches.match(e.request,{ignoreSearch:true})):caches.match(e.request).then(h=>h||net()))});
