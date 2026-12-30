const CACHE_NAME='violet-storybook-shell-v19';
const SHELL=['./','./index.html','./styles.css','./app.js','./access.js','./music-polish.js','./storybook-guide.js','./beauty-pack.js','./access.css','./library-upgrade.js','./library-upgrade.css','./book-worker.js','./backup-zip.js','./collection-storage.js','./manifest.webmanifest','./celestial-book-icon.jpg','./Hurricane-Regular.ttf'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('violet-storybook-shell-')&&k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==self.location.origin)return;
 if(r.mode==='navigate'){e.respondWith(fetch(r).catch(()=>caches.match('./index.html')));return}
 if(SHELL.some(s=>new URL(s,self.registration.scope).href===r.url))e.respondWith(caches.open(CACHE_NAME).then(async c=>await c.match(r)||fetch(r)));
});
