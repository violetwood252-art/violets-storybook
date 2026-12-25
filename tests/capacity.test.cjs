const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.join(root,pathname==='/'?'index.html':pathname);if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
const verifier=fs.readFileSync(path.join(root,'access.js'),'utf8').match(/const VERIFIER='([0-9a-f]{64})'/)[1];
const check=name=>console.log('PASS',name);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});const ctx=await browser.newContext({viewport:{width:390,height:780},hasTouch:true,serviceWorkers:'block'});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('dialog',d=>d.accept());await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());
 await ctx.addInitScript(value=>{localStorage.setItem('violet-storybook-gate-v1',value);
   const add=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(...args){if(this.name==='payloads'&&sessionStorage.getItem('fail-payload'))throw new DOMException('test database failure','QuotaExceededError');return add.apply(this,args)};
 },'unlocked:'+verifier.slice(0,24));
 const ready=async()=>{await p.locator('#accessGate').waitFor({state:'hidden',timeout:30000});await p.waitForFunction(()=>typeof state!=='undefined'&&typeof VioletCollection!=='undefined')};
 const main=()=>p.evaluate(()=>localStorage.getItem(KEY));
 const image=await (async()=>{await p.goto(url);await ready();return p.evaluate(()=>{const c=document.createElement('canvas');c.width=1448;c.height=1086;const x=c.getContext('2d'),d=x.createImageData(c.width,c.height);let v=41;for(let i=0;i<d.data.length;i+=4){v=(v*1664525+1013904223)|0;const n=v>>>24;d.data[i]=d.data[i+1]=d.data[i+2]=n;d.data[i+3]=255}x.putImageData(d,0,0);return c.toDataURL('image/png')})})();
 try{
  // Seed a genuine legacy shape. Full readback after new startup verifies all fields.
  const legacy=await p.evaluate(()=>{const old=stateForStorage(),s=old.stories[0];s.body='B'.repeat(800000);s.raw='R'.repeat(800000);s.history=[{title:'旧版',body:'H'.repeat(400000)}];s.summary='迁移验收';old.coverAssets={'old-cover':'data:image/png;base64,iVBORw0KGgo='};s.cover='cover-ref:old-cover';const raw=JSON.stringify(old);localStorage.setItem(KEY,raw);sessionStorage.setItem('fail-payload','1');return raw});
  await p.reload();await ready();assert.equal(await main(),legacy);assert.equal(await p.evaluate(()=>state.stories[0].body.length),800000);assert.match(await p.evaluate(()=>VioletCollection.warning),/旧收藏仍保留/);check('迁移数据库写入失败：完整旧索引与正文留存');
  await p.evaluate(()=>sessionStorage.removeItem('fail-payload'));await p.reload();await ready();
  const migrated=JSON.parse(await main());assert(migrated._vlPayloads);assert(migrated.coverAssets['old-cover'].startsWith('idb:'));assert(!Object.hasOwn(migrated.stories[0],'body'));assert((await main()).length<30000);
  assert.equal(await p.evaluate(()=>state.stories[0].body),'B'.repeat(800000));assert.equal(await p.evaluate(()=>state.stories[0].raw),'R'.repeat(800000));assert.equal(await p.evaluate(()=>state.stories[0].history[0].body),'H'.repeat(400000));assert.equal(await p.evaluate(()=>state.coverAssets['old-cover']),'data:image/png;base64,iVBORw0KGgo=');check('旧正文、原文、历史、封面逐项迁移且索引缩小');
  await p.evaluate(async()=>{const s=state.stories[0];s.body='Z'.repeat(6*1024*1024);s.raw='原文保留';if(!await persistLarge(null))throw Error(lastStorageError)});
  await p.reload();await ready();assert.equal(await p.evaluate(()=>state.stories[0].body.length),6*1024*1024);assert((await main()).length<30000);check('超过 localStorage 容量的 6 MiB 正文真实 IndexedDB 保存与刷新');
  // Reduce editor fixture to avoid rendering megabytes in the textarea; data path was verified above.
  await p.evaluate(async()=>{const s=state.stories[0];s.body='正文保留';s.raw='原文保留';await persistLarge(null)});
  await p.locator('[data-page=stories]').click();await p.locator('[data-action=edit]').first().click();
  const form=p.locator('#editForm'),save=p.locator('#saveEdit'),file=form.locator('[name=coverFile]');
  await file.setInputFiles({name:'fake-extension.jpg',mimeType:'image/jpeg',buffer:Buffer.from(image.split(',')[1],'base64')});
  await form.locator('[name=summary]').fill('新简介不应丢失');
  const before=await main();
  await p.evaluate(()=>{window.realContext=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=()=>null});
  await save.click();await form.locator('[data-save-status][role=alert]').waitFor({timeout:10000});assert.match(await form.locator('[data-save-status]').innerText(),/处理失败/);assert.equal(await save.isEnabled(),true);assert.equal(await form.locator('[name=summary]').inputValue(),'新简介不应丢失');assert.equal(await main(),before);check('画布失败不挂起，编辑内容与旧收藏均保留');
  await p.evaluate(()=>{HTMLCanvasElement.prototype.getContext=window.realContext;window.realSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException('simulated quota','QuotaExceededError');return realSet.call(this,k,v)}});
  await save.click();await p.waitForFunction(()=>document.querySelector('#editForm [data-save-status]')?.textContent.includes('空间不足'));assert.equal(await save.isEnabled(),true);assert.equal(await main(),before);assert.equal(await p.evaluate(()=>state.stories[0].summary),'迁移验收');assert.equal(await form.locator('[name=summary]').inputValue(),'新简介不应丢失');check('索引提交配额失败：计算中的新封面不覆盖旧正文，可重试');
  await p.evaluate(()=>{Storage.prototype.setItem=window.realSet});await save.click();await p.locator('#editDialog').waitFor({state:'hidden',timeout:15000});
  assert.equal(await p.evaluate(()=>state.stories[0].summary),'新简介不应丢失');assert.match(await p.evaluate(()=>safeImageSource(state.stories[0].cover)),/^data:image\/jpeg;base64,/);
  const savedCover=await p.evaluate(()=>state.stories[0].cover);await p.reload();await ready();assert.equal(await p.evaluate(()=>state.stories[0].cover),savedCover);assert.equal(await p.evaluate(()=>state.stories[0].raw),'原文保留');assert.equal(await p.evaluate(()=>state.stories[0].summary),'新简介不应丢失');check('高纹理 1448×1086 PNG 内容的 .jpg 成功重试并刷新');
  const packed=await p.evaluate(()=>stateForStorage());assert.equal(packed.stories[0].body,'正文保留');assert.match(packed.coverAssets[savedCover.slice(10)],/^data:image\/jpeg;base64,/);assert(!packed._vlPayloads);check('导出数据完整、不携带机器专属 IndexedDB 指针');
  const stale=await ctx.newPage();await stale.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await stale.goto(url);await stale.locator('#accessGate').waitFor({state:'hidden'});
  await p.evaluate(()=>{state.stories[0].summary='设备当前新版';if(!persist(null))throw Error(lastStorageError)});assert.equal(await stale.evaluate(()=>{state.stories[0].summary='旧标签';return persist(null)}),false);assert.equal(JSON.parse(await main()).stories[0].summary,'设备当前新版');await stale.close();check('旧页面不能覆盖当前索引');
  assert.deepEqual(errors,[]);check('无未捕获浏览器错误');
 }finally{await ctx.close();await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
