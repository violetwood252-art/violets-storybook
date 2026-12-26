const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const html=read('index.html'),bare=html.replace(/\?v=15(?=")/g,'');
const staleHTML=bare.replace('<script src="storybook-guide.js" defer></script>','');
const staleAccess=read('access.js').replace('const url=new URL(src,document.baseURI);url.searchParams.set(\'v\',shellRelease);script.src=url.href;','script.src=src;');
const staleLibrary=read('library-upgrade.js').replace('${guideCard()}','');
assert(!staleLibrary.includes('${guideCard()}'));
const priorShell=['./','./index.html','./styles.css','./app.js','./access.js','./music-polish.js','./access.css','./library-upgrade.js','./library-upgrade.css','./book-worker.js','./backup-zip.js','./collection-storage.js','./manifest.webmanifest','./celestial-book-icon.jpg','./Hurricane-Regular.ttf'];
const staleSW=`const NAME='violet-storybook-shell-v13',SHELL=${JSON.stringify(priorShell)};self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==self.location.origin)return;if(r.mode==='navigate'){e.respondWith(fetch(r).catch(()=>caches.match('./index.html')));return}if(SHELL.some(s=>new URL(s,self.registration.scope).href===r.url))e.respondWith(caches.open(NAME).then(async c=>await c.match(r)||fetch(r)));});`;
let phase='old';const requests=[];
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),f=u.pathname==='/'?'index.html':u.pathname.slice(1),file=path.join(root,f);
 requests.push({phase,path:f,version:u.searchParams.get('v')});
 if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');
 if(f==='index.html')return res.end(phase==='old'?staleHTML:phase==='mixed'?bare:html);
 if(f==='service-worker.js'&&phase!=='activate')return res.end(staleSW);
 if(f==='access.js'&&phase==='old')return res.end(staleAccess);
 if(f==='library-upgrade.js'&&phase==='old')return res.end(staleLibrary);
 fs.createReadStream(file).pipe(res);
});
const token=read('access.js').match(/const VERIFIER='([0-9a-f]{64})'/)[1];
const check=s=>console.log('PASS',s);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true,serviceWorkers:'allow'});
 try{
  await ctx.addInitScript(t=>{if(window===window.top)localStorage.setItem('violet-storybook-gate-v1','unlocked:'+t)},token.slice(0,24));
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await p.goto(url);await p.locator('#accessGate').waitFor({state:'hidden'});
  await p.locator('[data-page=books]').tap();await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>navigator.serviceWorker.controller);
  // Ordinary existing library, a saved story and dark theme, plus list layout.
  await p.locator('[data-vl=import]').tap();const form=p.locator('#bookImport form');
  await form.locator('[name=file]').setInputFiles({name:'existing-fixture.jsonl',mimeType:'application/jsonl',buffer:Buffer.from(JSON.stringify({character_name:'Example'})+'\n'+JSON.stringify({name:'Example',is_user:false,mes:'# Existing book\n\nExisting private fixture text.'}))});
  await form.locator('button[type=submit]').tap();await p.locator('#bookImport').waitFor({state:'detached'});
  await p.evaluate(()=>{state.settings.bookLayout='list';state.stories[0].summary='Existing user summary';const theme=getActiveTheme();theme.css='.panel{background:#1c1d1f;color:#e7d5b2}.list-row{border-color:#54463c}';if(!writeActiveThemeSnapshot(theme))throw Error('fixture theme save failed');applyActiveTheme(theme);if(!persist(null))throw Error('fixture save failed');render()});
  const snapshot=()=>p.evaluate(()=>structuredClone({books:state.books,series:state.series,characters:state.characters,stories:state.stories,settings:state.settings,themes:state.themes}));
  const before=await snapshot();assert.equal(before.books.length,1);
  // New HTML with an old controller and unversioned scripts reproduces the reported symptom.
  phase='mixed';await p.reload();await p.locator('#accessGate').waitFor({state:'hidden'});await p.locator('[data-page=books]').tap();assert(await p.evaluate(()=>!!window.VioletStorybookGuide));
  assert.equal(await p.locator('#vlGuideCard').count(),0);assert.equal(await p.locator('.vl-book-card').count(),1);assert.deepEqual(await snapshot(),before);
  check('复现旧缓存：新版指南模块已加载，但旧藏书脚本导致指南入口消失');
  // Still keep the old worker pinned deliberately; all v=15 requests must bypass it.
  phase='fixed';await p.reload();await p.locator('#accessGate').waitFor({state:'hidden'});await p.locator('[data-page=books]').tap();assert(await p.locator('#vlGuideCard').isVisible());assert.equal(await p.locator('.vl-book-card').count(),1);
  assert.deepEqual(await snapshot(),before);
  for(const f of ['access.js','app.js','library-upgrade.js','collection-storage.js','backup-zip.js','storybook-guide.js','music-polish.js'])assert(requests.some(r=>r.phase==='fixed'&&r.path===f&&r.version==='15'),f);
  check('旧 Service Worker 仍控制页面时，新版 URL 确保指南出现，原藏书、主题与设置不变');
  await p.setViewportSize({width:390,height:780});assert(await p.locator('#vlGuideCard').isVisible());assert(await p.locator('[data-vl=read-guide]').isVisible());
  const bounds=await p.locator('#vlGuideCard').boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=391);check('窄屏切换后指南入口仍可见且无溢出');
  phase='activate';await p.evaluate(async()=>{window.preUpgradeController=navigator.serviceWorker.controller;const r=await navigator.serviceWorker.getRegistration();await r.update()});await p.waitForFunction(async()=>{const keys=await caches.keys();const c=await caches.open('violet-storybook-shell-v15');const reg=await navigator.serviceWorker.getRegistration();return keys.includes('violet-storybook-shell-v15')&&!keys.includes('violet-storybook-shell-v13')&&reg?.active?.state==='activated'&&navigator.serviceWorker.controller!==window.preUpgradeController&&navigator.serviceWorker.controller===reg.active&&!!await c.match('./library-upgrade.js?v=15')});
  assert.match(await p.evaluate(async()=>{const c=await caches.open('violet-storybook-shell-v15');return (await c.match('./index.html')).text()}),/storybook-guide\.js\?v=15/);
  await ctx.setOffline(true);await p.reload();await p.locator('#accessGate').waitFor({state:'hidden'});await p.locator('[data-page=books]').tap();
  try{await p.locator('#vlGuideCard').waitFor({state:'visible',timeout:2500})}
  catch(error){console.error('offline fixture diagnostics',await p.evaluate(()=>({page:typeof currentPage==='string'?currentPage:null,guideModule:!!window.VioletStorybookGuide,guideCard:!!document.querySelector('#vlGuideCard'),scripts:[...document.scripts].map(s=>new URL(s.src,location.href).pathname.split('/').pop()+new URL(s.src,location.href).search),worker:navigator.serviceWorker.controller?.state,viewport:innerWidth,books:typeof state==='object'?state.books?.length:null})));throw error}
  assert.deepEqual(await snapshot(),before);
  await p.locator('[data-vl=read-guide]').tap();await p.locator('#vlBody h1').waitFor({state:'attached'});assert.equal(await p.evaluate(()=>state.books.length),2);assert.deepEqual(errors,[]);
  check('更新后断网重开并实际生成指南，保留原藏书且无 JS 错误');
 }finally{await ctx.close();await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
