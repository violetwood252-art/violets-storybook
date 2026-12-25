const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf'};
const source=fs.readFileSync(path.join(root,'access.js'),'utf8');
// Use a test-only password and override the verifier only in the test server response.
// Never reveal the production password in the repository or CI logs.
const fixture='ci-fixture-only-4826',salt=Buffer.alloc(16,7),hash=crypto.pbkdf2Sync(fixture,salt,600000,32,'sha256').toString('hex');
assert.match(source,/const VERIFIER='[0-9a-f]{64}'/);
const testSource=source.replace(/const SALT='[0-9a-f]+'/,"const SALT='"+salt.toString('hex')+"'").replace(/const VERIFIER='[0-9a-f]+'/,"const VERIFIER='"+hash+"'");
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname,f=path.join(root,p==='/'?'index.html':p);if(!f.startsWith(root)||!fs.existsSync(f)){res.writeHead(404);res.end();return}res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');if(p==='/access.js')res.end(testSource);else fs.createReadStream(f).pipe(res)});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:390,height:780},serviceWorkers:'block'});
 let page=await ctx.newPage(),errors=[],appRequests=0;
 page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(new URL(r.url()).pathname==='/app.js')appRequests++});
 page.on('dialog',d=>d.accept());await page.route('https://fontsapi.zeoseven.com/**',r=>r.abort());
 try{
   await page.goto(url);await page.locator('#accessPassword').waitFor({state:'visible'});
   assert.equal(await page.locator('.app-shell').isVisible(),false);assert.equal(appRequests,0);
   assert.equal(await page.evaluate(()=>typeof state),'undefined');console.log('PASS 新访客只见登录页，未加载应用');
   await page.locator('#accessPassword').fill('incorrect-test');await page.locator('#accessSubmit').click();
   await page.waitForFunction(()=>document.querySelector('#accessStatus').textContent.includes('不正确'));assert.equal(appRequests,0);
   assert.equal(await page.evaluate(()=>localStorage.getItem('violet-storybook-gate-v1')),null);console.log('PASS 错误密码不进入、不保存登录状态');
   await page.locator('#accessPassword').fill(fixture);await page.locator('#accessToggle').click();assert.equal(await page.locator('#accessPassword').getAttribute('type'),'text');await page.locator('#accessToggle').click();
   await page.locator('#accessSubmit').click();await page.locator('#pageContent .hero').waitFor({state:'visible'});
   assert.equal(await page.locator('#accessGate').isVisible(),false);assert.equal(appRequests,1);
   assert.equal(await page.evaluate(()=>localStorage.getItem('violet-storybook-gate-v1')),'unlocked:'+hash.slice(0,24));console.log('PASS 正确密码、显示隐藏及记住设备');
   await page.evaluate(()=>{state.settings.signature='gate-test-retained';persist(null)});
   const contentBefore=await page.evaluate(()=>JSON.stringify(stateForStorage()));
   await page.reload();await page.locator('#pageContent .hero').waitFor({state:'visible'});assert.equal(await page.locator('#accessGate').isVisible(),false);assert.equal(await page.evaluate(()=>JSON.stringify(stateForStorage())),contentBefore);const data=await page.evaluate(()=>localStorage.getItem('violets-storybook-v1'));console.log('PASS 刷新后自动进入');
   const other=await ctx.newPage();await other.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await other.goto(url);await other.locator('#pageContent .hero').waitFor({state:'visible'});
   await page.locator('[data-page=settings]').click();await page.locator('[data-lock-access]').click();await page.locator('#accessPassword').waitFor({state:'visible'});
   await other.locator('#accessPassword').waitFor({state:'visible'});
   assert.equal(await page.evaluate(()=>localStorage.getItem('violet-storybook-gate-v1')),null);
   assert.equal(await page.evaluate(()=>localStorage.getItem('violets-storybook-v1')),data);console.log('PASS 主动退出、同设备其他标签页锁定、收藏数据不变');
   await other.close();
   const fresh=await browser.newContext({viewport:{width:390,height:780},serviceWorkers:'block'});const visitor=await fresh.newPage();
   await visitor.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await visitor.goto(url);await visitor.locator('#accessPassword').waitFor({state:'visible'});
   assert.equal(await visitor.evaluate(()=>localStorage.getItem('violet-storybook-gate-v1')),null);
   console.log('PASS 新浏览器仍需验证');
   for(let i=0;i<5;i++){await visitor.locator('#accessPassword').fill('wrong-'+i);await visitor.locator('#accessSubmit').click();await visitor.waitForFunction(()=>/不正确|秒/.test(document.querySelector('#accessStatus').textContent))}
   assert(await visitor.locator('#accessSubmit').isDisabled());await visitor.reload();await visitor.waitForFunction(()=>document.querySelector('#accessStatus').textContent.includes('秒'));assert(await visitor.locator('#accessSubmit').isDisabled());console.log('PASS 五次错误后的本地冷却及刷新恢复');
   await fresh.close();assert.deepEqual(errors,[]);
 }finally{await ctx.close();await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
