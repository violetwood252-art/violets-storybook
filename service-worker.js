/* Release-specific request URLs keep a freshly loaded HTML document from
   accidentally executing an older cached application script. */
const RELEASE='15',CACHE_NAME='violet-storybook-shell-v'+RELEASE;
const VERSIONED=['styles.css','access.css','library-upgrade.css','access.js','app.js','music-polish.js','storybook-guide.js','library-upgrade.js','backup-zip.js','collection-storage.js'];
const SHELL=['./','./index.html',...VERSIONED.map(file=>'./'+file+'?v='+RELEASE),'./book-worker.js','./manifest.webmanifest','./celestial-book-icon.jpg','./Hurricane-Regular.ttf'];
const SHELL_URLS=new Set(SHELL.map(s=>new URL(s,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE_NAME)
  .then(c=>c.addAll(SHELL.map(s=>new Request(new URL(s,self.registration.scope),{cache:'reload'}))))
  .then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('violet-storybook-shell-')&&k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||new URL(r.url).origin!==self.location.origin)return;
 if(r.mode==='navigate'){
   e.respondWith(fetch(r,{cache:'no-cache'}).catch(async()=>{const c=await caches.open(CACHE_NAME);return await c.match('./index.html')||Response.error()}));
   return;
 }
 if(SHELL_URLS.has(r.url))e.respondWith(caches.open(CACHE_NAME).then(async c=>await c.match(r)||fetch(r,{cache:'no-cache'})));
});
