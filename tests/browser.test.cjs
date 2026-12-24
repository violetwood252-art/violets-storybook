const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.join(root,pathname==='/'?'index.html':pathname);if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
const check=(name)=>console.log('PASS',name);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});let ctx=await browser.newContext({viewport:{width:720,height:1000},acceptDownloads:true,serviceWorkers:'block'});let page=await ctx.newPage();const errors=[];
 page.on('pageerror',e=>{errors.push(String(e));console.error('PAGE',e)});page.on('dialog',d=>d.accept());await page.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await page.goto(url);
 try{
  await page.locator('[data-page=stories]').click();assert(await page.locator('.story-card').count()>0);check('旧番外首页可用');
  const html=await page.evaluate(body=>bodyHTML({body}),'### 测试标题\n\n段落 <span style="color: #C88A78; font-style: italic">美化</span>\n\n<!-- 不展示 -->');
  assert.match(html,/<h3>测试标题<\/h3>/);assert.match(html,/<span[^>]*>/);assert(!html.includes('不展示'));check('Markdown + span + 隐藏注释');
  await page.locator('[data-action=new-story]').click();assert.equal(await page.locator('#storyForm input[type=file][name=coverFile]').count(),1);
  await page.locator('#storyForm [name=title]').fill('测试番外');await page.locator('#storyForm [name=body]').fill('### 标题\n\n正文');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=','base64');
  await page.locator('#storyForm [name=coverFile]').setInputFiles({name:'a.png',mimeType:'image/png',buffer:png});
  await page.locator('#saveStory').click();await page.waitForFunction(()=>state.stories.some(s=>s.title==='测试番外'));
  await page.locator('[data-action=new-story]').click();await page.locator('#storyForm [name=title]').fill('复用封面');await page.locator('#storyForm [name=body]').fill('复用正文');
  await page.locator('#storyForm [name=reuseCover]').selectOption({label:'测试番外'});await page.locator('#saveStory').click();await page.waitForFunction(()=>state.stories.some(s=>s.title==='复用封面'));
  const covers=await page.evaluate(()=>{const data=JSON.parse(localStorage.getItem(KEY));return [data.stories.filter(s=>['测试番外','复用封面'].includes(s.title)).map(x=>x.cover),Object.keys(data.coverAssets).length]});
  assert.equal(covers[0][0],covers[0][1]);assert.equal(covers[1],1);check('封面上传和真实去重');
  await page.locator('[data-action=edit]').first().click();assert.equal(await page.locator('#editForm input[type=file]').count(),1);await page.locator('#editForm [name=body]').fill('修改后正文');await page.locator('#saveEdit').click();
  assert.equal(await page.evaluate(()=>state.stories.find(s=>s.title==='复用封面').raw),'复用正文');check('编辑后原稿独立保留');
  await page.locator('[data-page=characters]').click();await page.locator('[data-action=character-stories]').first().click();assert.equal(await page.locator('#storyGrid .story-card').count(),1);await page.locator('[data-page=stories]').click();assert.equal(await page.locator('#storyGrid .story-card').count(),3);check('角色关联精确筛选、清除筛选');
  await page.locator('[data-page=books]').click();await page.locator('[data-vl=import]').click();
  const body='### 章标题\n\n<span style="color: red">红色美化</span>\n\n'+('这是一段用于检查自动分页的正文。'.repeat(28)+'\n\n').repeat(25)+'<时间栏>日期</时间栏>';
  const rows=[JSON.stringify({user_name:'U',character_name:'C',chat_metadata:{}})];for(let i=1;i<=1000;i++){rows.push(JSON.stringify({name:'U',is_user:true,mes:'用户输入隐藏 '+i}),JSON.stringify({name:'C',is_user:false,mes:i===1?'<thinking>秘密思考</thinking>\n'+body:'### 章节 '+i+'\n\n正文 '+i}))}
  await page.locator('#bookImport [name=file]').setInputFiles({name:'1000.jsonl',mimeType:'text/plain',buffer:Buffer.from(rows.join('\n'))});
  await page.locator('#bookImport button[type=submit]').click();await page.waitForFunction(()=>state.books?.length===1,{},{timeout:60000});assert.equal(await page.evaluate(()=>state.books[0].chapterCount),1000);check('1000 章真实 IndexedDB 导入');
  await page.evaluate(()=>{state.regexRules.push({id:'rx-test',name:'时间栏',scope:'all-books',enabled:true,findRegex:'/<时间栏>(.*?)<\\/时间栏>/g',replaceString:'<div style="color:red">$1</div>'});persist(null)});
  await page.locator('.vl-book-cover').click();await page.waitForFunction(()=>document.querySelector('#vlBody h3'),{},{timeout:20000});
  assert(!(await page.locator('#vlBody').innerText()).includes('秘密思考'));assert(!(await page.locator('#vlBody').innerText()).includes('用户输入隐藏'));assert(await page.locator('#vlBody .violet-rich-widget').count()===1);check('阅读时 Markdown、思考清理、U 隐藏、复杂美化');
  const before=await page.locator('#vlProgress').innerText();await page.keyboard.press('ArrowRight');await page.waitForTimeout(650);const after=await page.locator('#vlProgress').innerText();assert.notEqual(before,after);check('真实分页与翻页进度');
  await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=toc]').click();await page.waitForFunction(()=>document.querySelectorAll('.vl-dir-row').length>0);
  assert((await page.locator('.vl-dir-row').count())<40);await page.locator('#dirQuery').fill('999');await page.waitForFunction(()=>document.querySelector('[data-number="999"]'));await page.locator('[data-number="999"]').click();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('999'));check('千章虚拟目录及跳转');
  await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=close-reader]').click();await page.locator('[data-page=settings]').click();
  await page.locator('[data-vl=backup]').click();const dl=page.waitForEvent('download');await page.locator('#fullBackup form button').click();const download=await dl;const zip=path.join(os.tmpdir(),'violet-test-'+Date.now()+'.zip');await download.saveAs(zip);assert(fs.statSync(zip).size>1000);check('完整 ZIP 导出');
  await ctx.close();ctx=await browser.newContext({viewport:{width:390,height:780},acceptDownloads:true,serviceWorkers:'block'});page=await ctx.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>d.accept());await page.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await page.goto(url);await page.locator('[data-page=settings]').click();await page.locator('[data-vl=restore]').click();await page.locator('#fullRestore [name=file]').setInputFiles(zip);await page.locator('#fullRestore [name=mode]').selectOption('replace');await page.locator('#fullRestore form button').click();await page.waitForFunction(()=>state.books?.length===1,{},{timeout:60000});assert.equal(await page.evaluate(()=>state.books[0].chapterCount),1000);assert.equal(await page.evaluate(()=>state.stories.length),3);
  await page.locator('[data-page=books]').click();await page.locator('.vl-book-cover').click();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('999'));check('新设备 ZIP 恢复和章节续读');
  await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=close-reader]').click();await page.locator('[data-page=settings]').click();await page.locator('[data-vl=storage]').click();assert(await page.locator('#storageManage').isVisible());check('安全清理面板');
  assert.deepEqual(errors,[]);fs.unlinkSync(zip);check('浏览器无未处理 JS 错误');
 }finally{await ctx.close();await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
