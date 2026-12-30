const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),file=path.join(root,url.pathname==='/'?'index.html':url.pathname);if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
const check=name=>console.log('PASS',name);
const verifier=fs.readFileSync(path.join(root,'access.js'),'utf8').match(/const VERIFIER='([0-9a-f]{64})'/)[1];
const seed=vm.runInNewContext(fs.readFileSync(path.join(root,'app.js'),'utf8').split('\n')[5]+';seed');
const guideSrc=fs.readFileSync(path.join(root,'storybook-guide.js'),'utf8');
const oldGuide=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/guide-v1.json'),'utf8'));
async function core(){
 assert.equal(seed.characters[0].name,'Violet');assert.deepEqual(Array.from(seed.series,s=>s.name),['收藏馆示例','灵感札记']);assert.equal(seed.demoNamesVersion,undefined);
 const cx={window:{},document:{documentElement:{hasAttribute:()=>true}},MutationObserver:class{observe(){}},crypto:crypto.webcrypto,TextEncoder,Uint8Array,File,console};
 vm.createContext(cx);vm.runInContext(guideSrc,cx);const g=cx.window.VioletStorybookGuide;
 const data={characters:[{id:'demo',name:'old name',description:'old desc',avatar:'cover',storyIds:['original']},{id:'real',name:'old name'}],series:[{id:'demo',name:'customized'}],stories:[{id:'original',characterIds:['demo']}],books:[{id:'book',seriesId:'demo'}]};
 const rules=[{collection:'characters',id:'demo',field:'name',fingerprint:crypto.createHash('sha256').update('old name').digest('hex'),value:'Violet'},{collection:'series',id:'demo',field:'name',fingerprint:crypto.createHash('sha256').update('old series').digest('hex'),value:'示例'}];
 const before=structuredClone(data),changes=await g.planNames(data,rules);assert.equal(changes.length,1);assert.equal(changes[0].record,data.characters[0]);assert.deepEqual(data,before);assert.equal((await g.planNames({...data,demoNamesVersion:1},rules)).length,0);
 const file=g.makeFile(),lines=(await file.text()).trim().split('\n').map(JSON.parse);assert.equal(lines.length,10);assert(lines.slice(1).every(x=>x.mes.startsWith('# ')&&!x.is_user));assert.equal(g.contentVersion,3);assert.match(lines[1].mes,/厉害的小 C/);assert.match(lines[1].mes,/仅允许收藏女性 U 的乙女向聊天记录/);
 assert.match(lines[3].mes,/润色版 JSONL/);assert.match(lines[3].mes,/瘦身版原始 JSONL/);assert.match(lines[4].mes,/编辑本章正文/);assert.match(lines[9].mes,/长篇正文历史版本/);assert.match(lines[8].mes,/批量导出美化 ZIP/);assert.match(lines[8].mes,/正则默认不勾选/);
 const v2=fs.readFileSync(path.join(root,'tests/fixtures/guide-v2-theme.md'),'utf8');assert(await g.isLegacyChapter(8,v2));assert(!(await g.isLegacyChapter(8,v2+'私改')));
 for(let i=0;i<oldGuide.length;i++){assert(await g.isLegacyChapter(i+1,oldGuide[i]));assert(!(await g.isLegacyChapter(i+1,oldGuide[i]+'修改')))}
 assert.equal(g.planDemoContent(seed).series.id,'ser-finn');assert.equal(g.planDemoContent(seed).story.id,'story-welcome');
 const linked=structuredClone(seed);linked.books=[{id:'real-book',seriesId:'ser-finn'}];assert.equal(g.planDemoContent(linked).series,null);
 linked.books=[];linked.series[1].description='自定义';assert.equal(g.planDemoContent(linked).series,null);
 linked.stories[0].body+='我的正文';assert.equal(g.planDemoContent(linked).story,null);assert.equal(g.planDemoContent(seed,true).story,null);
 check('九章新版指南与九章旧版指纹、开篇署名、乙女声明、编辑/导出/清理说明、空系列和用户正文保护');
}
async function setup(browser,url,viewport,legacy=false){
 const ctx=await browser.newContext({viewport,hasTouch:true,serviceWorkers:'block'});
 const errors=[];await ctx.addInitScript(({token,legacy,fixture})=>{
   if(top!==window)return;localStorage.setItem('violet-storybook-gate-v1',token);
   // Synthetic legacy labels mapped to the production fingerprints, not real historical labels.
   if(legacy&&!localStorage.getItem('violets-storybook-v1')){
     localStorage.setItem('violets-storybook-v1',JSON.stringify(fixture));
     const real=crypto.subtle.digest.bind(crypto.subtle),mapping={'synthetic old series':'cc6fbadb5bd1443ae629c866fbb82fb3e62f33528689360e57a4101b0286fd91','synthetic old role':'1494de706d4c72fc82ee60682b688dbf5b611e509b0d2147b719f4761d1f51e4','synthetic old description':'158a1d4df33115096a37c91ed35921653d1849d39c8ae74071ad1e11da56a00b'};
     crypto.subtle.digest=(algorithm,value)=>{const match=mapping[new TextDecoder().decode(value)];return match?Promise.resolve(Uint8Array.from(match.match(/../g),x=>parseInt(x,16)).buffer):real(algorithm,value)};
   }
 },{token:'unlocked:'+verifier.slice(0,24),legacy,fixture:legacy});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await p.goto(url);await p.locator('#accessGate').waitFor({state:'hidden'});return {ctx,p,errors};
}
async function migration(browser,url){
 const fixture=JSON.parse(JSON.stringify(seed));delete fixture.demoNamesVersion;fixture.series[0].name='synthetic old series';fixture.series[1].name='用户自定义系列';fixture.characters[0].name='synthetic old role';fixture.characters[0].description='synthetic old description';fixture.characters.push({id:'user-role',name:'synthetic old role',description:'自定义',storyIds:[]});fixture.stories[0].summary='用户自己的简介';fixture.stories[0].readProgress=38;fixture.series[0].themeId='theme-default';
 const {ctx,p,errors}=await setup(browser,url,{width:390,height:860},fixture);
 try{
  await p.waitForFunction(()=>state.demoNamesVersion===1);
  const actual=await p.evaluate(()=>({series:state.series,characters:state.characters,stories:state.stories,version:state.demoNamesVersion}));
  assert.equal(actual.series[0].name,'收藏馆示例');assert.equal(actual.series[0].themeId,'theme-default');assert.equal(actual.series[1].name,'用户自定义系列');
  assert.equal(actual.characters[0].name,'Violet');assert.equal(actual.characters[0].description,seed.characters[0].description);assert.equal(actual.characters[1].name,'synthetic old role');
  assert.match(actual.stories[0].body,/本馆仅接受女性 U 的乙女向聊天记录/);assert.equal(actual.stories[0].summary,'用户自己的简介');assert.equal(actual.stories[0].readProgress,38);assert.deepEqual(actual.stories[0].characterIds,fixture.stories[0].characterIds);assert.equal(actual.stories[0].seriesId,fixture.stories[0].seriesId);
  await p.reload();await p.locator('#accessGate').waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>state.characters[0].name),'Violet');assert.deepEqual(errors,[]);check('旧浏览器仅定向迁移原始示例名称、保留自定义内容和原 ID/引用，刷新仍有效');
 }finally{await ctx.close()}
}
async function guide(browser,url,width){
 const {ctx,p,errors}=await setup(browser,url,{width,height:900});
 try{
  await p.waitForFunction(()=>state.series.length===1&&state.stories[0].body.includes('本馆仅接受女性 U'));
  assert.equal(await p.evaluate(()=>state.series[0].name),'收藏馆示例');
  await p.locator('[data-page=books]').tap();
  const card=p.locator('#vlGuideCard'),button=card.locator('[data-vl=read-guide]');assert(await card.isVisible());assert.equal(await p.evaluate(()=>state.books.length),0);
  await p.locator('#bookQuery').fill('没有此书的名称');assert(!(await card.isVisible()));await p.locator('#bookQuery').fill('');
  await p.locator('#bookSeriesFilter').selectOption('ser-hogwarts');assert(!(await card.isVisible()));await p.locator('#bookSeriesFilter').selectOption('');
  // Failure is transactional: no chapter residue or second book.
  if(width===390){
   await p.evaluate(()=>{window.realGuideSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException('quota','QuotaExceededError');return realGuideSet.call(this,k,v)}});
   await button.tap();await p.waitForFunction(()=>!document.querySelector('[data-vl=read-guide]').disabled);
   assert.equal(await p.evaluate(()=>state.books.length),0);
   assert.equal(await p.evaluate(async()=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('violet-storybook-books-v1');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});const n=await new Promise(ok=>{const r=db.transaction('chapters').objectStore('chapters').count();r.onsuccess=()=>ok(r.result)});db.close();return n}),0);
   await p.evaluate(()=>Storage.prototype.setItem=realGuideSet);check('保存失败后未留下示例藏书或章节，可重试');
  }
  await button.tap();await p.locator('#vlBody h1').waitFor({state:'attached'});assert.equal(await p.locator('#vlBody h1').first().textContent(),'欢迎来到收藏馆');assert(await p.locator('#vlBody blockquote').count());
  assert.equal(await p.evaluate(()=>state.books[0].chapterCount),9);assert.equal(await p.evaluate(()=>state.books[0].builtInGuide),1);assert.equal(await p.evaluate(()=>state.books[0].guideContentVersion),3);assert.match(await p.locator('#vlBody').textContent(),/聪明又厉害的小 C/);
  await p.locator('[data-vl=tools]').tap();await p.locator('[data-vl=toc]').tap();await p.locator('#dirQuery').fill('沉浸阅读');await p.locator('.vl-dir-row[data-number="4"]').tap();await p.waitForFunction(()=>document.querySelector('#vlBody h1')?.textContent.includes('沉浸阅读'));
  assert.match(await p.locator('#vlBody').textContent(),/退出正文，返回收藏馆/);
  await p.locator('#playerFab').tap();await p.locator('#exitReaderFromPlayer').tap();await p.locator('#readerDialog').waitFor({state:'hidden'});
  assert.equal(await p.locator('#vlGuideCard').count(),0);assert.equal(await p.locator('.vl-book-card').count(),1);
  await p.reload();await p.locator('[data-page=books]').tap();assert.equal(await p.locator('.vl-book-card').count(),1);assert.equal(await p.locator('#vlGuideCard').count(),0);assert.equal(await p.evaluate(()=>state.books.length),1);
  assert.equal(await p.evaluate(()=>state.books[0].position.chapter),4);assert.deepEqual(errors,[]);
  check(width+'px 阅读指南真正导入成书、Markdown/目录跳转、音乐面板退出、位置恢复与不重复');
 }finally{await ctx.close()}
}
async function oldGuideUpgrade(browser,url){
 const fixture=JSON.parse(JSON.stringify(seed));fixture.demoNamesVersion=1;
 // A linked default series and a personally edited example must survive.
 fixture.stories[0].seriesId='ser-finn';fixture.stories[0].body='用户亲自写过的示例内容';
 const {ctx,p,errors}=await setup(browser,url,{width:390,height:860},fixture);
 const rows=()=>p.evaluate(async()=>{
   const b=state.books[0],db=await new Promise((ok,no)=>{const r=indexedDB.open('violet-storybook-books-v1');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
   const rs=await new Promise(ok=>{const r=db.transaction('chapters').objectStore('chapters').index('bookId').getAll(b.chapterStorageId||b.id);r.onsuccess=()=>ok(r.result)});db.close();return rs;
 });
 const open=async()=>{await p.locator('[data-page=books]').tap();await p.locator('.vl-book-cover').first().tap();await p.locator('#readerDialog').waitFor({state:'visible'});await p.locator('#vlBody h1').waitFor({state:'attached'})};
 const close=async()=>{await p.locator('[data-vl=tools]').tap();await p.locator('[data-vl=close-reader]').tap();await p.locator('#readerDialog').waitFor({state:'hidden'});await p.waitForFunction(()=>document.querySelector('#vlReader')?.hidden===true)};
 try{
   assert.equal(await p.evaluate(()=>state.series.length),2);assert.equal(await p.evaluate(()=>state.stories[0].body),'用户亲自写过的示例内容');
   await p.locator('[data-page=books]').tap();await p.locator('[data-vl=import]').tap();
   const chat=[{user_name:'Reader',character_name:'Storybook Guide'},...oldGuide.map(mes=>({name:'Storybook Guide',is_user:false,is_system:false,mes}))];
   await p.locator('#bookImport [name=file]').setInputFiles({name:'storybook-guide.jsonl',mimeType:'application/jsonl',buffer:Buffer.from(chat.map(JSON.stringify).join('\n')+'\n')});
   await p.locator('#bookImport [name=thinking]').selectOption('hide');await p.locator('#bookImport [type=submit]').tap();await p.locator('#bookImport').waitFor({state:'detached'});
   const id=await p.evaluate(async()=>{
     const b=state.books[0];Object.assign(b,{title:'Violet’s Storybook 使用指南',builtInGuide:1,coverUrl:'https://violet196.x02.me/i/m5D2tAh.jpg',summary:'我的指南简介',position:{chapter:1,page:0,ratio:0}});
     state.stars=[{id:'old-guide-bookmark',kind:'book',type:'bookmark',sourceId:b.id,chapter:3,ratio:.25,text:'旧书签'}];
     const db=await new Promise(ok=>{const r=indexedDB.open('violet-storybook-books-v1');r.onsuccess=()=>ok(r.result)});
     await new Promise((ok,no)=>{const tx=db.transaction('chapters','readwrite'),store=tx.objectStore('chapters');
       const r=store.get([b.id,2]);r.onsuccess=()=>store.put({...r.result,revisedText:'我的第二章润色',previousText:'我的历史',draftText:'我的草稿'});
       tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});db.close();
     if(!persist(null))throw Error('fixture save');return b.id;
   });
   await p.reload();await p.locator('#accessGate').waitFor({state:'hidden'});
   const before=await rows();
   // Simulate quota failure at the metadata publish step. The old generation must remain.
   await p.evaluate(()=>{window.guideSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY&&JSON.parse(v).books?.some(b=>b.guideContentVersion===3))throw new DOMException('quota','QuotaExceededError');return guideSet.call(this,k,v)}});
   await open();assert.match(await p.locator('#vlBody').textContent(),/A little universe of stories/);assert.deepEqual(await rows(),before);
   assert.equal(await p.evaluate(()=>state.books[0].guideContentVersion),undefined);
   await close();await p.evaluate(()=>{Storage.prototype.setItem=guideSet;delete window.guideSet});
   await open();await p.waitForFunction(()=>document.querySelector('#vlBody')?.textContent.includes('聪明又厉害的小 C'));
   const actual=await p.evaluate(()=>({book:state.books[0],count:state.books.length,stars:state.stars,retired:state.retiredBookData}));
   assert.equal(actual.book.id,id);assert.equal(actual.book.guideContentVersion,3);assert.equal(actual.book.summary,'我的指南简介');assert.equal(actual.count,1);assert.equal(actual.book.coverUrl,'https://violet196.x02.me/i/m5D2tAh.jpg');
   assert.equal(actual.stars[0].sourceId,id);assert.equal(actual.stars[0].chapter,3);assert.equal(actual.retired[0].id,id);
   const after=await rows();assert.match(after[0].message.mes,/仅允许收藏女性 U/);assert.match(after[2].message.mes,/润色版 JSONL/);
   assert.deepEqual({...after[1],bookId:id},before[1]);assert.equal(after.length,9);
   await close();await p.reload();await p.locator('#accessGate').waitFor({state:'hidden'});await open();assert.deepEqual(await rows(),after);assert.equal(await p.evaluate(()=>state.retiredBookData.length),1);assert.deepEqual(errors,[]);
   check('真实旧版指南：失败回滚、原 ID 与书签/封面/自定义简介保留、润色历史草稿不覆盖、刷新不重复');
 }finally{await ctx.close()}
}
(async()=>{await core();await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{await migration(browser,url);await oldGuideUpgrade(browser,url);await guide(browser,url,390);await guide(browser,url,1000)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
