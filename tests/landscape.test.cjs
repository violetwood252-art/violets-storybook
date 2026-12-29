const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf'};
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),file=path.join(root,u.pathname==='/'?'index.html':u.pathname);
 if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');fs.createReadStream(file).pipe(res)
});
const token=read('access.js').match(/const VERIFIER='([0-9a-f]{64})'/)[1];
const cover='https://violet196.x02.me/i/m5D2tAh.jpg';
const check=s=>console.log('PASS',s);
const paragraphs=Array.from({length:42},(_,i)=>'<p>第 '+i+' 段。'+('测试正文包含独立的段落，以便模拟较长的故事并检查不同屏幕下的分页。'.repeat(7))+'</p>').join('');
const heading='<h1>横竖屏阅读测试</h1>';
const fixture=[
 {character_name:'Example'},
 {name:'Example',is_user:false,mes:heading+paragraphs+'<widget-test>交互面板</widget-test><details open><summary>原始折叠块</summary>'+Array.from({length:25},(_,i)=>'<p>折叠内容 '+i+'</p>').join('')+'</details><pre>'+Array.from({length:40},(_,i)=>'代码行 '+i).join('\n')+'</pre><table>'+Array.from({length:35},(_,i)=>'<tr><td>表格 '+i+'</td><td>保留可读</td></tr>').join('')+'</table>'+paragraphs},
 {name:'Example',is_user:false,mes:'<h1>第二章</h1>'+paragraphs}
];
async function tapNav(p){await p.locator('[data-page=books]').tap()}
async function pageInfo(p){return p.locator('#vlProgress').innerText()}
async function closeReader(p){if(await p.locator('#vlTools').isHidden())await p.locator('[data-vl=tools]').tap();await p.locator('[data-vl=close-reader]').tap();await p.locator('#readerDialog').waitFor({state:'hidden'});await p.waitForFunction(()=>document.querySelector('#vlReader')?.hidden===true)}
async function bookPrefs(p,mode){if(await p.locator('#vlTools').isHidden())await p.locator('[data-vl=tools]').tap();await p.locator('[data-vl=prefs]').tap();await p.locator('#bookPrefs [name=mode]').selectOption(mode);await p.locator('#bookPrefs button[type=submit],#bookPrefs form .button.primary').tap();await p.locator('#bookPrefs').waitFor({state:'detached'});await p.locator('#vlBody h1').waitFor({state:'attached'});if(await p.locator('#vlTools').isVisible())await p.locator('[data-vl=tools]').tap()}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});const ctx=await browser.newContext({viewport:{width:810,height:1160},hasTouch:true,serviceWorkers:'block'});
 try{
  await ctx.addInitScript(t=>{if(window===window.top)localStorage.setItem('violet-storybook-gate-v1','unlocked:'+t)},token.slice(0,24));
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());
  // The exact user-supplied URL is asserted; do not download external art in tests.
  await p.route(cover,r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jc1sAAAAASUVORK5CYII=','base64')}));
  await p.goto(url);await p.locator('#accessGate').waitFor({state:'hidden'});await tapNav(p);
  await p.locator('[data-vl=read-guide]').tap();await p.locator('#vlBody h1').waitFor({state:'attached'});assert.equal(await p.evaluate(()=>state.books[0].coverUrl),cover);await closeReader(p);
  const guideCard=p.locator('.vl-book-card');assert.equal(await guideCard.locator('img').getAttribute('src'),cover);
  await p.evaluate(()=>{const g=state.books.find(b=>b.builtInGuide===1);g.coverUrl='';g.cover='';g.position={chapter:2,page:0,ratio:0};if(!persist(null))throw Error('fixture save')});
  await p.reload();await p.locator('#accessGate').waitFor({state:'hidden'});await tapNav(p);assert.equal(await guideCard.locator('img').getAttribute('src'),cover);assert.equal(await p.evaluate(()=>state.books[0].position.chapter),2);
  check('新建和旧版已导入的指南固定封面，保留已读位置');
  await p.locator('[data-vl=import]').tap();const form=p.locator('#bookImport form');await form.locator('[name=file]').setInputFiles({name:'landscape-test.jsonl',mimeType:'application/jsonl',buffer:Buffer.from(fixture.map(JSON.stringify).join('\n'))});await form.locator('button[type=submit]').tap();await p.locator('#bookImport').waitFor({state:'detached'});
  const bookId=await p.evaluate(()=>{const b=state.books.find(b=>!b.builtInGuide);b.coverUrl='https://example.test/other-cover.png';state.settings.bookLayout='list';
   // A real rich regex widget, sized to fit portrait but exceed the landscape page.
   state.regexRules.push({id:'rotation-widget',name:'旋转测试',scope:'books',storyIds:[b.id],enabled:true,findRegex:'/<widget-test>(.*?)<\\/widget-test>/g',replaceString:`<div style="height:790px;position:relative;background:#242426;color:white">
     <details id="widgetDetails"><summary id="widgetSummary" style="padding:12px;text-align:right;cursor:pointer">$1</summary>
     <div style="display:flex;justify-content:flex-end;gap:8px"><button id="widgetStart" onclick="this.textContent='已操作'">操作</button><div id="widgetCustom" style="cursor:pointer;padding:8px" onclick="this.textContent='自定义已操作'">自定义控件</div></div>
     <p id="widgetText" style="padding:8px">可以选取的测试文字。</p></details>
     <button id="widgetEnd" style="position:absolute;top:735px;left:0" onclick="this.textContent='页内底部已操作'">底部</button>
     </div><style>button{padding:8px}</style>`});
   const t=getActiveTheme();t.css='.reader-body{color:#e7d5b2;font-family:serif}.reader-body p{margin:0 0 1.1em}.reader-body table{width:100%;border-collapse:collapse;margin:1em 0}.reader-body td{padding:6px;border:1px solid #54463c}:root{--paper:#171719;--ink:#e7d5b2}';writeActiveThemeSnapshot(t);applyActiveTheme(t);
   if(!persist(null))throw Error('fixture save');render();return b.id});
  await p.route('https://example.test/**',r=>r.abort());assert.equal(await p.locator('.vl-book-card[data-book-id="'+bookId+'"] img').getAttribute('src'),'https://example.test/other-cover.png');assert.equal(await p.locator('.vl-book-card').filter({hasText:'使用指南'}).locator('img').getAttribute('src'),cover);
  check('普通藏书的自定义封面与指南封面互不影响，列表布局正常');
  await p.locator('.vl-book-card[data-book-id="'+bookId+'"] .vl-book-title').tap();
  const frame=p.locator('#vlBody .violet-rich-widget iframe');await frame.waitFor({state:'attached'});await p.frameLocator('#vlBody iframe').locator('#widgetEnd').waitFor({state:'attached'});
  await p.waitForFunction(()=>parseInt(document.querySelector('#vlBody iframe').style.height)>750);
  assert.match(await pageInfo(p),/1 \/ \d+ 页/);
  // Turn a portrait page, then rotate the open book; no page or mode reset.
  await p.keyboard.press('ArrowRight');await p.waitForFunction(()=>document.querySelector('#vlCurl').hidden);assert.match(await pageInfo(p),/2 \/ \d+ 页/);
  await p.setViewportSize({width:1160,height:810});await p.waitForTimeout(350);
  assert(await p.locator('#vlViewport').evaluate(el=>el.classList.contains('vl-paged')));assert.match(await pageInfo(p),/页/);
  assert.equal(await p.evaluate(id=>state.books.find(b=>b.id===id).mode,bookId),'curl');
  assert(await frame.evaluate(el=>el.getBoundingClientRect().height<parseInt(el.style.height)));assert.equal(await frame.getAttribute('scrolling'),'auto');
  assert(await p.locator('#vlBody .vl-scroll-block').count()>=2);
  check('横屏遇到超高真实正则组件、折叠块与表格仍保持仿真分页');
  // Reset to first page and perform a real touch gesture away from the widget.
  await p.locator('[data-vl=tools]').tap();await p.locator('#vlJump').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}))});await p.locator('[data-vl=tools]').tap();
  const cdp=await ctx.newCDPSession(p),v=await p.locator('#vlViewport').boundingBox(),x=v.x+v.width*.63,y=v.y+v.height*.40;
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:Math.round(x),y:Math.round(y),id:1}]});
  await touch('touchStart',x,y);await touch('touchMove',x-30,y);await touch('touchMove',x-110,y);await p.locator('#vlCurl').waitFor({state:'visible'});await touch('touchEnd',x-110,y);await p.waitForFunction(()=>document.querySelector('#vlCurl').hidden);assert.match(await pageInfo(p),/2 \/ \d+ 页/);
  check('横屏真实触控拖动可触发纸质翻页并正确更新页码');
  // A collapsed template can occupy an entire transparent iframe rectangle.
  // Use real touch events and verify the target is the iframe, not the gutter.
  const fi=p.frames().find(f=>f!==p.mainFrame()&&f.url()==='about:srcdoc');assert(fi);
  const jumpWidget=async()=>{
    await p.locator('#vlJump').evaluate(el=>{const vp=document.querySelector('#vlViewport'),fr=document.querySelector('#vlBody iframe');el.value=String(Math.floor((fr.getBoundingClientRect().left-vp.getBoundingClientRect().left+vp.scrollLeft)/vp.clientWidth));el.dispatchEvent(new Event('input',{bubbles:true}))});
    await fi.evaluate(()=>window.scrollTo(0,0));await p.waitForTimeout(380);
  };
  const pageNumber=()=>p.locator('#vlJump').evaluate(el=>+el.value);
  const point=async(fx=.8,fy=.48)=>{
    const pt=await p.evaluate(({fx,fy})=>{const vp=document.querySelector('#vlViewport').getBoundingClientRect(),f=document.querySelector('#vlBody iframe'),r=f.getBoundingClientRect(),x=vp.left+vp.width*fx,y=Math.max(vp.top,r.top)+Math.min(vp.height,r.height)*fy;return {x,y,hit:document.elementFromPoint(x,y)===f}},{fx,fy});
    assert(pt.hit,'gesture must hit actual iframe');return pt;
  };
  const changedPage=async(expected)=>{
    await p.waitForFunction(n=>+document.querySelector('#vlJump').value===n,expected,{timeout:3000});await p.waitForFunction(()=>document.querySelector('#vlCurl').hidden);await p.waitForTimeout(390);
    assert.equal(await pageNumber(),expected,'exactly one page turn');
  };
  const swipe=async(pt,dx,dy=0)=>{
    await touch('touchStart',pt.x,pt.y);
    for(let i=1;i<=4;i++){await p.waitForTimeout(24);await touch('touchMove',pt.x+dx*i/4,pt.y+dy*i/4)}
    await touch('touchEnd',pt.x+dx,pt.y+dy);
  };
  await jumpWidget();assert.equal(await fi.locator('#widgetDetails').getAttribute('open'),null);
  assert(await frame.evaluate(el=>el.srcdoc.includes('violet-storybook-page-gesture-v1')));
  assert.equal(await frame.getAttribute('sandbox'),'allow-scripts');
  let old=await pageNumber(),pt=await point();await p.touchscreen.tap(pt.x,pt.y);await changedPage(old+1);
  await jumpWidget();old=await pageNumber();pt=await point(.2);await p.touchscreen.tap(pt.x,pt.y);await changedPage(old-1);
  check('折叠状态美化内部空白处左右触控翻页，保留沙盒隔离');
  await jumpWidget();old=await pageNumber();await fi.locator('#widgetSummary').tap();await p.waitForTimeout(450);
  // Expansion can repaginate; jump back to the same card before other tests.
  assert(await fi.locator('#widgetDetails').evaluate(el=>el.open));await jumpWidget();old=await pageNumber();
  await fi.locator('#widgetStart').tap();assert.equal(await fi.locator('#widgetStart').innerText(),'已操作');
  await fi.locator('#widgetCustom').tap();assert.equal(await fi.locator('#widgetCustom').innerText(),'自定义已操作');await p.waitForTimeout(400);
  assert.equal(await pageNumber(),old);check('折叠标题、原生按钮和自定义点击控件不误翻页');
  pt=await point(.78,.48);await swipe(pt,-120);await changedPage(old+1);
  await jumpWidget();old=await pageNumber();pt=await point(.25,.48);await swipe(pt,120);await changedPage(old-1);
  check('展开美化内部实际左右触控滑动，完成仿真翻页');
  await jumpWidget();old=await pageNumber();pt=await point(.78,.7);await swipe(pt,0,-220);await p.waitForTimeout(500);
  assert(await fi.evaluate(()=>window.scrollY>0),'vertical touch scrolls tall sandbox');assert.equal(await pageNumber(),old);
  await fi.locator('#widgetEnd').click();assert.equal(await fi.locator('#widgetEnd').innerText(),'页内底部已操作');
  check('美化纵向触控滚动和底部操作保留，不触发翻页');
  await jumpWidget();old=await pageNumber();
  await fi.evaluate(()=>{const r=document.createRange();r.selectNodeContents(document.querySelector('#widgetText'));const sel=getSelection();sel.removeAllRanges();sel.addRange(r)});
  // A selected range must not be interpreted as a page gesture. Mouse/touch
  // may clear the selection natively; a plain short tap still must not turn.
  pt=await point();await p.touchscreen.tap(pt.x,pt.y);await p.waitForTimeout(400);assert.equal(await pageNumber(),old);
  await fi.evaluate(()=>getSelection().removeAllRanges());
  check('文字选择时不会误触翻页');
  // Unknown or out-of-frame synthetic messages must not turn pages.
  await p.evaluate(()=>window.postMessage({channel:'violet-storybook-page-gesture-v1',token:'not-a-frame-token',kind:'swipe',x:.8,y:.5,dx:-100},'*'));
  await p.waitForTimeout(350);assert.equal(await pageNumber(),old);check('拒绝无关窗口伪造的翻页消息');
  // With the same document open, narrow mobile layout can also turn within
  // the iframe. No separate fixtures or private story material are required.
  await p.setViewportSize({width:390,height:780});await p.waitForTimeout(400);await jumpWidget();old=await pageNumber();pt=await point();await p.touchscreen.tap(pt.x,pt.y);await changedPage(old+1);
  check('手机窄屏的美化内触控翻页正常');
  await p.setViewportSize({width:810,height:1160});await p.waitForTimeout(350);assert.match(await pageInfo(p),/页/);
  assert(await frame.evaluate(el=>Math.abs(el.getBoundingClientRect().height-parseInt(el.style.height))<3));check('转回竖屏正常重新分页并恢复组件完整高度');
  await bookPrefs(p,'scroll');assert(await p.locator('#vlViewport').evaluate(el=>el.classList.contains('vl-scroll')));assert.equal(await frame.getAttribute('scrolling'),'no');assert.equal(await frame.evaluate(el=>el.srcdoc.includes('violet-storybook-page-gesture-v1')),false);
  await p.setViewportSize({width:1160,height:810});await p.waitForTimeout(350);assert(await p.locator('#vlViewport').evaluate(el=>el.classList.contains('vl-scroll')));assert.equal(await p.locator('#vlBody .vl-scroll-block').count(),0);
  await bookPrefs(p,'curl');await p.waitForTimeout(350);assert.match(await pageInfo(p),/页/);assert.deepEqual(errors,[]);
  check('主动滚动模式在横竖屏均保留，可再切回仿真翻页，无 JS 错误');
 }finally{await ctx.close();await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
