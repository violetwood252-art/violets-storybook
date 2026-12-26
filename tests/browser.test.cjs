const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.join(root,pathname==='/'?'index.html':pathname);if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
const check=(name)=>console.log('PASS',name);
const accessVerifier=fs.readFileSync(path.join(root,'access.js'),'utf8').match(/const VERIFIER='([0-9a-f]{64})'/)[1];
async function rememberTestDevice(context){await context.addInitScript(value=>{if(window===window.top)localStorage.setItem('violet-storybook-gate-v1',value)},'unlocked:'+accessVerifier.slice(0,24))}


async function musicRegression(browser,url,viewport){
 const context=await browser.newContext({viewport,hasTouch:true,serviceWorkers:'block'});
 try{
  await rememberTestDevice(context);const p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());
  const tone=fs.readFileSync(path.join(__dirname,'fixtures','test-tone.mp3'));
  const form=p.locator('#musicForm'),title=form.locator('[name=title]'),file=form.locator('#audioFile');
  const open=async()=>{await p.locator('[data-page=music]').tap();await p.locator('[data-action=new-music]').tap()};
  const choose=async(name)=>file.setInputFiles({name,mimeType:'audio/mpeg',buffer:tone});
  const save=async()=>{await form.locator('button[type=submit]').tap();await p.locator('#musicDialog').waitFor({state:'hidden'})};
  const player=p.locator('#playerPanel'),toggle=player.locator('[data-player=toggle]');
  const playing=async(id)=>p.waitForFunction(id=>state.player.trackId===id&&!audio.paused&&audio.readyState>=2&&audio.currentTime>.12,id,{timeout:10000});
  await p.goto(url);await open();await title.fill('播放回归测试');await choose('本地曲.mp3');await save();
  const id=await p.evaluate(()=>state.tracks[0].id);assert.equal(await p.evaluate(()=>state.tracks[0].title),'播放回归测试');
  await p.locator('#playerFab').tap();await toggle.tap();await playing(id);
  assert.equal(await toggle.textContent(),'Ⅱ');assert.match(await player.locator('.muted').innerText(),/正在播放/);
  check(viewport.width+'px 触屏首次悬浮播放真实 MP3 解码与时间推进');
  await player.locator('[data-player=repeat]').tap();
  if(!await p.evaluate(()=>audio.loop))await player.locator('[data-player=repeat]').tap();
  assert.equal(await p.evaluate(()=>audio.loop),true);
  await p.evaluate(()=>{audio.currentTime=audio.duration-.15});
  await p.waitForFunction(()=>!audio.paused&&audio.currentTime<.9&&audio.currentTime>.05);
  check('单曲循环真实跨越音轨结尾');
  await p.reload();await p.locator('#accessGate').waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>audio.getAttribute('src')),null);
  await context.setOffline(true);
  await p.locator('#playerFab').tap();await toggle.tap();await playing(id);assert.equal(await p.evaluate(()=>audio.loop),true);
  assert.equal(await p.evaluate(()=>audio.getAttribute('src').startsWith('blob:')),true);
  check('刷新后已有曲目不依赖下一首，首次点击即播放');
  check('已打开页面断网后仍能从 IndexedDB 播放 MP3');
  await context.setOffline(false);
  await toggle.tap();await p.waitForFunction(()=>audio.paused);assert.equal(await toggle.textContent(),'▶');const pausedAt=await p.evaluate(()=>audio.currentTime);
  await p.waitForTimeout(180);assert(Math.abs(await p.evaluate(()=>audio.currentTime)-pausedAt)<.05);
  await toggle.tap();await p.waitForFunction(t=>!audio.paused&&audio.currentTime>t+.08,pausedAt);
  check('暂停及原位置继续播放');
  await p.evaluate(()=>{audio.currentTime=1.5});await player.locator('[data-player=next]').tap();await playing(id);assert.equal(await p.evaluate(()=>audio.loop),true);assert(await p.evaluate(()=>audio.currentTime<1));
  check('只有一首歌时下一首及单曲循环仍可用');
  await player.locator('[data-player=close]').tap();await open();
  assert.equal(await title.inputValue(),'');await choose('雨夜.钢琴.MP3');assert.equal(await title.inputValue(),'雨夜.钢琴');
  await choose('第二首.mp3');assert.equal(await title.inputValue(),'第二首');
  await title.fill('我的手动歌名');await choose('第三首.mp3');assert.equal(await title.inputValue(),'我的手动歌名');
  await save();assert.equal(await p.evaluate(()=>state.tracks[1].title),'我的手动歌名');
  check('音频文件名自动填充、只去末尾扩展名、手动命名不被覆盖并可保存');
  await open();await choose('临时文件.mp3');assert.equal(await title.inputValue(),'临时文件');
  await form.locator('[name=kind]').selectOption('url');assert.equal(await title.inputValue(),'');
  await title.fill('网络音频测试');await form.locator('[name=url]').fill('https://audio.test/test-tone.mp3');
  await p.route('https://audio.test/test-tone.mp3',r=>r.fulfill({status:200,contentType:'audio/mpeg',body:tone}));
  await save();const remoteID=await p.evaluate(()=>state.tracks[2].id);
  if(!await p.locator('#violet-fold-music').isVisible())await p.locator('[data-action=violet-fold-music]').tap();
  await p.locator('[data-action=play-track][data-id="'+remoteID+'"]').tap();await playing(remoteID);
  check('网络直链正常播放，切换来源不携带自动填入的旧歌名');
  await p.reload();await p.locator('#playerFab').tap();await toggle.tap();await playing(remoteID);
  check('刷新后网络直链首次播放也正常');
  await player.locator('[data-player=track]').selectOption(id);await playing(id);
  check('播放器选曲切回本地 MP3 正常');
  await player.locator('[data-player=playlist]').selectOption('pl-rain');
  assert.equal(await p.evaluate(()=>audio.paused),true);assert.equal(await toggle.isDisabled(),true);
  await player.locator('[data-player=playlist]').selectOption('');await playing(id);
  check('空歌单停止，回到有歌的列表可以重新播放');
  await player.locator('[data-player=close]').tap();await open();
  await choose('第四首.mp3');assert.equal(await title.inputValue(),'第四首');await save();
  assert.equal(await p.evaluate(()=>state.tracks.at(-1).title),'第四首');
  assert.equal(await p.evaluate(()=>state.tracks.at(-1).audioStored),true);
  check('切换来源后可连续添加并保存自动命名的本地音频');
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
}


async function storyCoverProgressRegression(browser,url,viewport){
 const context=await browser.newContext({viewport,hasTouch:true,serviceWorkers:'block'});
 try{
  await rememberTestDevice(context);const p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=','base64');
  const remote='https://cover.test/story.png',remoteBook='https://cover.test/book.png';
  await p.route('https://cover.test/**',r=>r.fulfill({status:200,contentType:'image/png',body:png}));
  await p.goto(url);await p.locator('[data-page=stories]').tap();
  const longBody=Array.from({length:100},(_,i)=>'第'+(i+1)+'段。阅读进度测试：雨夜与窗边的微光。'.repeat(5)).join('\n\n');
  const storyForm=p.locator('#storyForm'),edit=p.locator('#editForm');
  const card=id=>p.locator('#pageContent .story-card').filter({has:p.locator('[data-action=read][data-id="'+id+'"]')});
  const saved=async(id)=>p.evaluate(id=>JSON.parse(localStorage.getItem(KEY)).stories.find(s=>s.id===id),id);
  const saveEdit=async()=>{await p.locator('#saveEdit').tap();await p.locator('#editDialog').waitFor({state:'hidden'})};
  const preview=async(form)=>{await form.locator('[data-cover-preview-image]').waitFor({state:'visible'});await p.waitForFunction(()=>[...document.querySelectorAll('dialog[open] [data-cover-preview-image]')].some(img=>!img.hidden&&img.naturalWidth>0),null,{timeout:10000});assert(await form.locator('[data-cover-preview-image]').evaluate(img=>img.naturalWidth>0));};
  const create=async(name,summary,body,setCover)=>{
   await p.locator('[data-action=new-story]').tap();await storyForm.locator('[name=title]').fill(name);await storyForm.locator('[name=summary]').fill(summary);await storyForm.locator('[name=body]').fill(body);
   await setCover(storyForm);await preview(storyForm);await p.locator('#saveStory').tap();await p.locator('#storyDialog').waitFor({state:'hidden'});return p.evaluate(name=>state.stories.find(s=>s.title===name).id,name)
  };
  const editStory=async(id)=>{await card(id).locator('[data-action=edit]').tap();await p.locator('#editDialog').waitFor({state:'visible'})};
  const urlId=await create('网络封面·读进度','初始网络简介',longBody,f=>f.locator('[name=coverUrl]').fill(remote));
  await editStory(urlId);assert.equal(await edit.locator('[name=coverUrl]').inputValue(),remote);await preview(edit);
  await edit.locator('[name=coverUrl]').fill('');assert.match(await edit.locator('[data-cover-preview-status]').innerText(),/移除/);
  assert.equal((await saved(urlId)).coverUrl,remote);await p.locator('#editDialog [data-close-dialog=editDialog]').last().tap();await p.locator('#editDialog').waitFor({state:'hidden'});
  assert.equal((await saved(urlId)).coverUrl,remote);
  await editStory(urlId);await edit.locator('[name=coverUrl]').fill('');await edit.locator('[name=summary]').fill('保存后重开验证的中文简介');await saveEdit();
  assert.equal((await saved(urlId)).cover,'');assert.equal((await saved(urlId)).coverUrl,'');assert.equal(await card(urlId).locator('.story-cover-image').count(),0);
  await p.reload();await p.locator('[data-page=stories]').tap();
  assert.equal(await card(urlId).locator('.story-cover-image').count(),0);assert.match(await card(urlId).locator('.summary').innerText(),/保存后重开验证的中文简介/);
  check(viewport.width+'px 网络封面清空 URL、取消不保存、刷新保留简介');
  const localId=await create('本地图源','本地简介',longBody,f=>f.locator('[name=coverFile]').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:png}));
  const copyId=await create('复用图片','复用简介','正常正文。',f=>f.locator('[name=reuseCover]').selectOption(localId));
  await p.reload();await p.locator('[data-page=stories]').tap();
  const shared=(await saved(localId)).cover;assert(shared.startsWith('cover-ref:'));assert.equal((await saved(copyId)).cover,shared);
  await editStory(copyId);assert.equal(await edit.locator('[name=coverUrl]').inputValue(),'');await preview(edit);
  await edit.locator('[name=summary]').fill('保留共享封面的简介');await saveEdit();assert.equal((await saved(copyId)).cover,shared);
  await editStory(copyId);await edit.locator('[data-remove-cover]').tap();assert.match(await edit.locator('[data-cover-preview-status]').innerText(),/移除/);
  await p.locator('#editDialog [data-close-dialog=editDialog]').last().tap();await p.locator('#editDialog').waitFor({state:'hidden'});assert.equal((await saved(copyId)).cover,shared);
  await editStory(copyId);await preview(edit);await edit.locator('[data-remove-cover]').tap();await saveEdit();
  assert.equal((await saved(copyId)).cover,'');assert.equal((await saved(copyId)).coverUrl,'');assert.equal((await saved(localId)).cover,shared);
  assert(await p.evaluate(id=>!!JSON.parse(localStorage.getItem(KEY)).coverAssets[id.slice(10)],shared));assert.equal(await card(localId).locator('.story-cover-image').count(),1);
  check('本地/共享图片预览、仅修改简介保留图片、移除不删除原图');
  // Outer dialog is genuinely scrollable; the article itself is not.
  await card(urlId).locator('[data-action=read]').tap();const dialog=p.locator('#readerDialog');
  const ratioInfo=await dialog.evaluate(d=>({max:d.scrollHeight-d.clientHeight,bodyMax:document.getElementById('readerBody').scrollHeight-document.getElementById('readerBody').clientHeight}));
  assert(ratioInfo.max>500);assert(ratioInfo.bodyMax<5);assert.equal((await saved(urlId)).readProgress,0);
  // Real Chromium touch events, rather than only setting the scroll offset.
  const cdp=await context.newCDPSession(p),box=await dialog.boundingBox();
  const x=Math.floor(box.x+box.width*.5),y1=Math.floor(box.y+box.height*.78),y2=Math.floor(box.y+box.height*.40);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:y1}]});
  for(let k=1;k<=12;k++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(y1+(y2-y1)*k/12)}]});await p.waitForTimeout(23)}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
  await p.waitForFunction(id=>document.querySelector('#readerDialog').scrollTop>10&&state.stories.find(s=>s.id===id).readProgress>0,urlId,{timeout:10000});
  await p.waitForTimeout(300);check(viewport.width+'px 真实触屏滑动推动番外进度');
  await dialog.evaluate(d=>{d.scrollTop=Math.round((d.scrollHeight-d.clientHeight)*.28)});
  await p.waitForFunction(id=>{const n=state.stories.find(s=>s.id===id).readProgress;return n>10&&n<65},urlId);
  const first=await p.evaluate(id=>state.stories.find(s=>s.id===id).readProgress,urlId);
  await dialog.evaluate(d=>d.scrollTop=0);await p.waitForTimeout(120);
  assert.equal(await p.evaluate(id=>state.stories.find(s=>s.id===id).readProgress,urlId),first);
  // Close in the same task as the new scroll, before debounced persistence.
  await dialog.evaluate(d=>{d.scrollTop=Math.round((d.scrollHeight-d.clientHeight)*.58);document.getElementById('closeReader').click()});
  await dialog.waitFor({state:'hidden'});const middle=(await saved(urlId)).readProgress;assert(middle>first&&middle<100);
  assert.match(await card(urlId).locator('[data-story-progress]').innerText(),new RegExp(middle+'%'));
  await p.reload();await p.locator('[data-page=stories]').tap();assert.equal((await saved(urlId)).readProgress,middle);
  await card(urlId).locator('[data-action=read]').tap();assert.match(await p.locator('#readProgress').innerText(),new RegExp(middle+'%'));
  await dialog.evaluate(d=>{d.scrollTop=Math.round((d.scrollHeight-d.clientHeight)*.74)});
  await p.reload();await p.locator('[data-page=stories]').tap();const afterRefresh=(await saved(urlId)).readProgress;assert(afterRefresh>middle&&afterRefresh<100);
  check('阅读中直接刷新也会保存最新进度');
  await card(urlId).locator('[data-action=read]').tap();assert.match(await p.locator('#readProgress').innerText(),new RegExp(afterRefresh+'%'));
  await dialog.evaluate(d=>{d.scrollTop=d.scrollHeight});await p.waitForFunction(id=>state.stories.find(s=>s.id===id).readProgress===100,urlId);
  await p.locator('#readerDone').tap();await dialog.waitFor({state:'hidden'});assert.equal((await saved(urlId)).readProgress,100);
  check(viewport.width+'px 弹窗真实滚动中间进度、回看不退、立即关闭保存、重开及读完');
  // A theme may make the article a scroll container in its own right.
  await card(localId).locator('[data-action=read]').tap();
  const body=p.locator('#readerBody');
  await body.evaluate(el=>{el.style.setProperty('height','240px','important');el.style.setProperty('overflow-y','auto','important');el.scrollTop=Math.round((el.scrollHeight-el.clientHeight)*.42)});
  await p.waitForFunction(id=>{const n=state.stories.find(s=>s.id===id).readProgress;return n>=39&&n<=45},localId);
  await p.locator('#markRead').tap();assert.equal((await saved(localId)).readProgress,100);await body.evaluate(el=>{el.style.removeProperty('height');el.style.removeProperty('overflow-y')});await p.locator('#readerDone').tap();
  check('自定义正文内层滚动与手动标记读完');
  await card(copyId).locator('[data-action=read]').tap();await p.locator('#closeReader').tap();await dialog.waitFor({state:'hidden'});assert.equal((await saved(copyId)).readProgress,0);
  check('短篇仅打开关闭不自动标记读完，原有已读记录保留');
  // Use the normal import and manage editor for long books, with an independent chapter store.
  await p.locator('[data-page=books]').tap();await p.locator('[data-vl=import]').tap();
  const rows=[{user_name:'U',character_name:'C',chat_metadata:{}},{name:'C',is_user:false,mes:'一章原文，封面测试。'}].map(x=>JSON.stringify(x)).join('\n');
  await p.locator('#bookImport [name=file]').setInputFiles({name:'封面藏书测试.jsonl',mimeType:'text/plain',buffer:Buffer.from(rows)});
  await p.locator('#bookImport button[type=submit]').tap();await p.waitForFunction(()=>state.books?.length===1);
  const bookId=await p.evaluate(()=>state.books[0].id);const book=()=>p.evaluate(id=>JSON.parse(localStorage.getItem(KEY)).books.find(b=>b.id===id),bookId);
  const openBook=async()=>{await p.locator('[data-vl=manage][data-id="'+bookId+'"]').tap();await p.locator('[data-vl=edit-book]').tap();await p.locator('#bookManage').waitFor({state:'visible'})};
  const bf=p.locator('#bookManage form');const saveBook=async()=>{await bf.locator('button[type=submit]').tap();await p.locator('#bookManage').waitFor({state:'detached'})};
  await openBook();await bf.locator('[name=summary]').fill('藏书简介保留');await bf.locator('[name=coverUrl]').fill(remoteBook);await preview(bf);await saveBook();assert.equal((await book()).coverUrl,remoteBook);
  await openBook();await preview(bf);await bf.locator('[name=coverUrl]').fill('');await saveBook();assert.equal((await book()).cover,'');assert.equal((await book()).coverUrl,'');
  await openBook();await bf.locator('[name=reuseCover]').selectOption(localId);await preview(bf);await saveBook();assert.equal((await book()).cover,shared);
  await openBook();await bf.locator('[data-remove-cover]').tap();await saveBook();assert.equal((await book()).cover,'');assert.equal((await saved(localId)).cover,shared);
  await p.reload();await p.locator('[data-page=books]').tap();assert.equal((await book()).coverUrl,'');assert.equal((await book()).summary,'藏书简介保留');assert.equal((await book()).chapterCount,1);assert.equal(await p.locator('.vl-book-cover img').count(),0);
  await openBook();assert.equal(await bf.locator('[name=summary]').inputValue(),'藏书简介保留');assert.equal(await bf.locator('[data-cover-preview-image]').isVisible(),false);
  assert.deepEqual(errors,[]);check(viewport.width+'px 长篇藏书 URL/共享图片移除、反复重开简介及原章节保留');
 }finally{await context.close()}
}

async function seriesDeleteRegression(browser,url,viewport){
 const ctx=await browser.newContext({viewport,hasTouch:true,serviceWorkers:'block'});
 try{
  await rememberTestDevice(ctx);const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());
  let accept=false,messages=[];p.on('dialog',async d=>{messages.push(d.message());if(accept)await d.accept();else await d.dismiss()});
  await p.goto(url);await p.locator('[data-page=books]').tap();await p.locator('[data-vl=import]').tap();
  const fixture=[{user_name:'U',character_name:'C',chat_metadata:{}},{name:'U',is_user:true,mes:'用户原文'},{name:'C',is_user:false,mes:'第一章原文'},{name:'C',is_user:false,mes:'第二章原文'}].map(x=>JSON.stringify(x)).join('\n');
  await p.locator('#bookImport [name=file]').setInputFiles({name:'series-test.jsonl',mimeType:'text/plain',buffer:Buffer.from(fixture)});await p.locator('#bookImport button[type=submit]').tap();await p.waitForFunction(()=>state.books?.length===1);await p.locator('#bookImport').waitFor({state:'detached'});
  await p.evaluate(async()=>{
   const s=state.stories[0],b=state.books[0],series=state.series.find(x=>x.id==='ser-hogwarts');
   series.name='需要删除的超长系列名称用于检查窄屏不会溢出';series.description='系列简介';series.avatarStoryId=s.id;series.themeId=state.themes[0].id;
   const picture='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=';
   Object.assign(s,{seriesId:series.id,summary:'独立简介',body:'当前正文',raw:'原始正文',history:[{body:'历史正文'}],cover:picture,coverUrl:'',readProgress:61,themeId:state.themes[0].id,characterIds:[state.characters[0].id]});
   Object.assign(b,{seriesId:series.id,summary:'藏书简介',cover:picture,coverUrl:'',characterIds:[state.characters[0].id],themeId:state.themes[0].id,playlistId:state.playlists[0].id,position:{chapter:2,page:0,ratio:.25}});
   state.stars=[{id:'series-test-bm',kind:'book',type:'bookmark',sourceId:b.id,chapter:2,ratio:.25,text:'书签',title:b.title},{id:'series-test-star',kind:'story',sourceId:s.id,chapter:0,text:'当前正文',note:'批注',title:s.title}];
   state.regexRules=[{id:'series-test-rule',name:'保留正则',enabled:true,scope:'books',storyIds:[b.id],findRegex:'原文',replaceString:'<span>$&</span>'}];
   // Exercise the same local media storage as the library without playing audio.
   await saveAudioRecord('series-test-media',new File([Uint8Array.from([4,8,12])],'fixture.bin',{type:'application/octet-stream'}));
   state.tracks.push({id:'series-test-media',title:'保留本地文件',kind:'file',audioStored:true});
   state.playlists[0].trackIds=['series-test-media'];s.music.trackIds=['series-test-media'];
   if(!await persistLarge(null))throw Error('fixture storage failed');
  });
  const snapshot=()=>p.evaluate(()=>structuredClone({series:state.series,stories:state.stories,books:state.books,characters:state.characters,stars:state.stars,regexRules:state.regexRules,coverAssets:state.coverAssets,tracks:state.tracks,playlists:state.playlists,themes:state.themes}));
  const chapters=()=>p.evaluate(async()=>{const b=state.books[0],db=await new Promise(ok=>{const r=indexedDB.open('violet-storybook-books-v1');r.onsuccess=()=>ok(r.result)});const result=await new Promise(ok=>{const r=db.transaction('chapters').objectStore('chapters').getAll();r.onsuccess=()=>ok(r.result)});db.close();return result});
  const before=await snapshot(),beforeChapters=await chapters();assert.equal(beforeChapters.length,2);
  await p.locator('[data-page=series]').tap();
  const del=p.locator('[data-action=violet-delete-series][data-id=ser-hogwarts]'),empty=p.locator('[data-action=violet-delete-series][data-id=ser-finn]');
  const panel=del.locator('xpath=ancestor::*[contains(@class,"panel")][1]');
  const controls=panel.locator('.violet-series-actions');
  assert.equal(await controls.locator('button').count(),4);
  const checkGeometry=async()=>{const geometry=await controls.evaluate(el=>{const r=el.getBoundingClientRect(),card=el.closest('.panel').getBoundingClientRect(),buttons=[...el.querySelectorAll('button')].map(b=>{const x=b.getBoundingClientRect();return {left:x.left,right:x.right,top:x.top,bottom:x.bottom,height:x.height,width:x.width}});return {left:r.left,right:r.right,cardLeft:card.left,cardRight:card.right,buttons,scroll:document.documentElement.scrollWidth,view:innerWidth}});
   assert(geometry.left>=geometry.cardLeft-1&&geometry.right<=geometry.cardRight+1);assert(geometry.scroll<=geometry.view+1,JSON.stringify(geometry));for(const b of geometry.buttons)assert(b.left>=geometry.cardLeft-1&&b.right<=geometry.cardRight+1&&b.width>=43&&b.height>=43,JSON.stringify(geometry));for(let i=0;i<geometry.buttons.length;i++)for(let j=i+1;j<geometry.buttons.length;j++){const a=geometry.buttons[i],b=geometry.buttons[j];assert(a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1,JSON.stringify(geometry))}};
  await checkGeometry();check(viewport.width+'px 系列四个操作真正可触控、长名称换行无溢出重叠');
  await panel.locator('.violet-series-toggle').tap();assert(await panel.locator('.vl-series-book').isVisible());assert.equal(await panel.locator('[data-action=read]').count(),1);
  await del.tap();assert.match(messages.at(-1),/1 篇番外、1 本藏书/);assert.deepEqual(await snapshot(),before);assert(await del.isVisible());check(viewport.width+'px 删除确认取消保留关联与展开');
  const indexBefore=await p.evaluate(()=>localStorage.getItem(KEY));
  accept=true;await p.evaluate(()=>{window.seriesRealSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException('test quota','QuotaExceededError');return window.seriesRealSet.call(this,k,v)}});
  await del.tap();assert.deepEqual(await snapshot(),before);assert.equal(await p.evaluate(()=>localStorage.getItem(KEY)),indexBefore);assert(await del.isVisible());await p.evaluate(()=>{Storage.prototype.setItem=window.seriesRealSet;delete window.seriesRealSet});check(viewport.width+'px 保存空间不足真实回滚，原持久索引不变');
  await del.tap();await del.waitFor({state:'detached'});const expected=structuredClone(before);expected.series=expected.series.filter(s=>s.id!=='ser-hogwarts');expected.stories[0].seriesId='';expected.books[0].seriesId='';
  assert.deepEqual(await snapshot(),expected);assert.deepEqual(await chapters(),beforeChapters);check(viewport.width+'px 确认删除仅改变分类，真实 IndexedDB 章节不变');
  accept=false;await empty.tap();assert.match(messages.at(-1),/0 篇番外、0 本藏书/);assert(await empty.isVisible());
  accept=true;await empty.tap();await empty.waitFor({state:'detached'});expected.series=expected.series.filter(s=>s.id!=='ser-finn');assert.deepEqual(await snapshot(),expected);
  await p.reload();await p.locator('#accessGate').waitFor({state:'hidden'});await p.locator('[data-page=stories]').tap();assert.match(await p.locator('.story-card').first().innerText(),/未分类/);
  await p.locator('[data-page=books]').tap();assert.equal(await p.locator('.vl-book-card').count(),1);assert.equal(await p.locator('#bookSeriesFilter option[value=ser-hogwarts]').count(),0);assert.deepEqual(await snapshot(),expected);assert.deepEqual(await chapters(),beforeChapters);
  const media=await p.evaluate(async()=>[...new Uint8Array(await (await getAudioRecord('series-test-media')).blob.arrayBuffer())]);assert.deepEqual(media,[4,8,12]);await p.locator('[data-page=series]').tap();assert.equal(await p.locator('[data-action=violet-delete-series]').count(),0);assert.deepEqual(errors,[]);check(viewport.width+'px 空系列删除、刷新后原文封面角色书签摘星配乐和进度完整');
 }finally{await ctx.close()}
}

(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});let ctx=await browser.newContext({viewport:{width:720,height:1000},hasTouch:true,acceptDownloads:true,serviceWorkers:'block'});await rememberTestDevice(ctx);let page=await ctx.newPage();const errors=[];
 page.on('pageerror',e=>{errors.push(String(e));console.error('PAGE',e)});page.on('dialog',d=>d.accept());await page.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await page.goto(url);
 try{
  for(const width of [320,390,900])await seriesDeleteRegression(browser,url,{width,height:900});
  await storyCoverProgressRegression(browser,url,{width:390,height:780});
  await storyCoverProgressRegression(browser,url,{width:720,height:1000});
  await musicRegression(browser,url,{width:390,height:780});
  await musicRegression(browser,url,{width:720,height:1000});
  await page.locator('[data-page=stories]').click();assert(await page.locator('.story-card').count()>0);check('旧番外首页可用');
  const html=await page.evaluate(body=>bodyHTML({body}),'### 测试标题\n\n段落 <span style="color: #C88A78; font-style: italic">美化</span>\n\n<!-- 不展示 -->');
  assert.match(html,/<h3>测试标题<\/h3>/);assert.match(html,/<span[^>]*>/);assert(!html.includes('不展示'));check('Markdown + span + 隐藏注释');
  const literal=await page.evaluate(body=>bodyHTML({body}),"### 标题\n\n```html\n<span>代码示例</span>\n```\n\n<span style=\"color:red\">正文</span>");
  assert(literal.includes('&lt;span&gt;代码示例&lt;/span&gt;'));assert(literal.includes('<span style="color:red">正文</span>'));check('HTML 和 Markdown 代码围栏保持字面值');
  await page.locator('[data-action=new-story]').click();assert.equal(await page.locator('#storyForm input[type=file][name=coverFile]').count(),1);
  await page.locator('#storyForm [name=title]').fill('测试番外');await page.locator('#storyForm [name=body]').fill('### 标题\n\n正文');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=','base64');
  await page.locator('#storyForm [name=coverFile]').setInputFiles({name:'a.png',mimeType:'image/png',buffer:png});
  await page.locator('#saveStory').click();await page.locator('#storyDialog').waitFor({state:'hidden'});assert(await page.evaluate(()=>state.stories.some(s=>s.title==='测试番外')));
  await page.locator('[data-action=new-story]').click();await page.locator('#storyForm [name=title]').fill('复用封面');await page.locator('#storyForm [name=body]').fill('复用正文');
  await page.locator('#storyForm [name=reuseCover]').selectOption({label:'测试番外'});await page.locator('#saveStory').click();await page.locator('#storyDialog').waitFor({state:'hidden'});assert(await page.evaluate(()=>state.stories.some(s=>s.title==='复用封面')));
  const covers=await page.evaluate(()=>{const data=JSON.parse(localStorage.getItem(KEY));return [data.stories.filter(s=>['测试番外','复用封面'].includes(s.title)).map(x=>x.cover),Object.keys(data.coverAssets).length]});
  assert.equal(covers[0][0],covers[0][1]);assert.equal(covers[1],1);check('封面上传和真实去重');
  await page.locator('[data-action=edit]').first().click();assert.equal(await page.locator('#editForm input[type=file]').count(),1);await page.locator('#editForm [name=body]').fill('修改后正文');await page.locator('#saveEdit').click();await page.locator('#editDialog').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>state.stories.find(s=>s.title==='复用封面').raw),'复用正文');check('编辑后原稿独立保留');
  await page.locator('[data-page=characters]').click();await page.locator('[data-action=character-stories]').first().click();assert.equal(await page.locator('#storyGrid .story-card').count(),1);await page.locator('[data-page=stories]').click();assert.equal(await page.locator('#storyGrid .story-card').count(),3);check('角色关联精确筛选、清除筛选');
  await page.locator('[data-page=themes]').click();
  const themeData={format:'violets-storybook-css-theme',version:1,theme:{name:'回归主题',type:'reading',css:'.reader-body { color: #345; }'}};
  await page.locator('#violetThemeJsonFile').setInputFiles({name:'theme.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(themeData))});
  await page.waitForFunction(()=>state.themes.some(t=>t.name==='回归主题'));assert.equal(await page.evaluate(()=>state.themes.find(t=>t.name==='回归主题').css),themeData.theme.css);
  const themeDL=page.waitForEvent('download');await page.locator('[data-action=violet-theme-json-export]').click();const themeFile=await themeDL;assert(themeFile.suggestedFilename().endsWith('.json'));check('原有主题 JSON 导入和导出');
  if(!(await page.locator('#violet-fold-theme').isVisible()))await page.locator('[data-action=violet-fold-theme]').click();const themeCss=page.locator('#themeCSS'),themeBefore=await themeCss.inputValue(),selectedTheme=await page.locator('#themeSelect').inputValue(),activeThemeBefore=await page.evaluate(()=>state.activeThemeId||'');await themeCss.fill(themeBefore+'\n/* 未保存搜索测试 */');await page.locator('#vlArchiveQuery').fill('回归主题');assert.equal(await page.locator('#violet-fold-theme .list-row:visible').count(),1);assert.match(await page.locator('#violet-fold-theme .list-row:visible').innerText(),/回归主题/);await page.locator('#vlArchiveQuery').fill('绝不存在的主题');assert.equal(await page.locator('#violet-fold-theme .list-row:visible').count(),0);await page.locator('[data-action=violet-fold-theme]').click();await page.locator('[data-action=violet-fold-theme]').click();assert.equal(await page.locator('#vlArchiveQuery').inputValue(),'绝不存在的主题');await page.locator('#vlArchiveClear').click();assert.equal(await page.locator('#themeSelect').inputValue(),selectedTheme);assert.equal(await page.evaluate(()=>state.activeThemeId||''),activeThemeBefore);assert.equal(await themeCss.inputValue(),themeBefore+'\n/* 未保存搜索测试 */');await themeCss.fill(themeBefore);check('主题搜索与折叠不重建 CSS 编辑器或应用主题');

  await page.evaluate(async()=>{const fixture=new File([Uint8Array.from([1,9,8,4])],'storage-fixture.bin',{type:'application/octet-stream'});await saveAudioRecord('test-local-asset',fixture);state.tracks.push({id:'test-local-asset',title:'备份二进制测试',kind:'file',audioStored:true});persist(null)});
  await page.locator('[data-page=books]').click();await page.locator('[data-vl=import]').click();
  const body='### 章标题\n\n<span style="color: red">红色美化</span>\n\n'+('这是一段用于检查自动分页的正文。'.repeat(28)+'\n\n').repeat(25)+'<时间栏>日期</时间栏><archive>旧书待清理内容</archive><details data-x="a > b"><summary>追踪</summary><details>内层</details>原文折叠</details><memory>原文记忆</memory>';
  const rows=[JSON.stringify({user_name:'U',character_name:'C',chat_metadata:{}})];for(let i=1;i<=5000;i++){rows.push(JSON.stringify({name:'U',is_user:true,mes:'用户输入隐藏 '+i+(i===1?'<details>U 追踪</details><archive>U 等待清理</archive>':'')}),JSON.stringify({name:'C',is_user:false,mes:i===1?'<thinking>秘密思考</thinking>\n'+body:i===4999?'正文 '+i:'### 章节 '+i+'\n\n正文 '+i,...(i===2?{swipes:['备用回复<details>备用追踪</details><archive>备用待清理</archive>','### 章节 2\n\n正文 2<details>当前追踪</details><memory>当前记忆</memory>'],swipe_id:1}:{})}))}
  await page.locator('#bookImport [name=file]').setInputFiles({name:'5000.jsonl',mimeType:'text/plain',buffer:Buffer.from(rows.join('\n'))});
  assert.equal(await page.locator('#bookImport [name=trimDetails]').isChecked(),false);await page.locator('#bookImport [name=trimDetails]').check();await page.locator('#bookImport [name=cleanTags]').fill('memory');
  await page.locator('#bookImport button[type=submit]').click();await page.waitForFunction(()=>state.books?.length===1,{},{timeout:60000});assert.equal(await page.evaluate(()=>state.books[0].chapterCount),5000);check('5000 章真实 IndexedDB 导入');
  const readStored=async(n)=>page.evaluate(async n=>{const b=state.books[0],db=await new Promise(ok=>{const q=indexedDB.open('violet-storybook-books-v1');q.onsuccess=()=>ok(q.result)});const row=await new Promise(ok=>{const q=db.transaction('chapters').objectStore('chapters').get([b.chapterStorageId||b.id,n]);q.onsuccess=()=>ok(q.result)});db.close();return row},n);
  const firstStored=await readStored(1),secondStored=await readStored(2);assert.deepEqual(await page.evaluate(()=>state.books[0].cleanTags),['details','memory']);assert(!firstStored.message.mes.includes('原文折叠'));assert(!firstStored.message.mes.includes('原文记忆'));assert(firstStored.message.mes.includes('<archive>旧书待清理内容</archive>'));assert(!firstStored.before[0].mes.includes('U 追踪'));assert(!secondStored.message.swipes[0].includes('备用追踪'));assert(!secondStored.message.mes.includes('当前追踪'));assert(secondStored.message.swipes[0].includes('备用待清理'));check('原文 details 与自定义标签入库瘦身，U、备用 Swipe、未选标签分离');

  const binding=await page.evaluate(()=>{const b=state.books[0];b.characterName='unused';state.characters.push({id:'role-vl-second',name:'关联角色乙'},{id:'role-vl-other',name:'5000'});state.series.push({id:'series-vl-books',name:'藏书系列测试'});state.themes.push({id:'rel-theme',name:'进度测试主题',type:'reading',css:'#readerBody { color: rgb(120,90,150)!important; }'});persist(null);render();return {id:b.id,role:state.characters[0].id,name:state.characters[0].name}});
  await page.locator('[data-vl=manage]').click();await page.locator('[data-vl=edit-book]').click();await page.locator('#bookManage [name=seriesId]').selectOption('series-vl-books');
  await page.locator('#bookManage [name=characters]').first().check();await page.locator('#bookManage [name=characters][value=role-vl-second]').check();await page.locator('#bookManage [name=themeId]').selectOption('rel-theme');await page.locator('#bookManage button[type=submit]').click();
  await page.locator('#bookManage').waitFor({state:'detached'});await page.reload();await page.locator('[data-page=books]').click();
  assert.deepEqual(await page.evaluate(()=>state.books[0].characterIds),[binding.role,'role-vl-second']);assert.equal(await page.evaluate(()=>state.books[0].seriesId),'series-vl-books');
  assert((await page.locator('.vl-book-roles').innerText()).includes('关联角色乙'));assert(!(await page.locator('.vl-book-roles').innerText()).includes('unused'));await page.locator('#bookQuery').fill('关联角色乙');assert.equal(await page.locator('.vl-book-card').count(),1);await page.locator('#bookQuery').fill('');await page.locator('#bookSeriesFilter').selectOption('series-vl-books');assert.equal(await page.locator('.vl-book-card').count(),1);await page.locator('#bookSeriesFilter').selectOption('ser-hogwarts');assert.equal(await page.locator('.vl-book-card').count(),0);await page.locator('#bookSeriesFilter').selectOption('');check('藏书实际多角色及系列保存、重载与搜索');
  await page.locator('[data-page=series]').click();const seriesPanel=page.locator('#pageContent .panel').filter({has:page.locator('[data-action=edit-series][data-id=series-vl-books]')});await seriesPanel.locator('.violet-series-title').click();assert.equal(await seriesPanel.locator('.vl-series-book').count(),1);assert.equal(await page.locator('.vl-series-book').count(),1);assert((await seriesPanel.innerText()).includes('0 篇番外 · 1 本藏书'));check('系列精确关联藏书并独立展示');
  await page.locator('#vlArchiveQuery').fill('藏书系列');assert.equal(await page.locator('[data-action=edit-series]:visible').count(),1);assert.equal(await seriesPanel.locator('.violet-series-title').getAttribute('aria-expanded'),'true');await page.locator('#vlArchiveQuery').fill('无符合系列123');assert.equal(await page.locator('[data-action=edit-series]:visible').count(),0);assert(await page.locator('.vl-archive-empty').isVisible());await page.locator('#vlArchiveClear').click();assert.equal(await page.locator('[data-action=edit-series]:visible').count(),3);assert.equal(await seriesPanel.locator('.violet-series-title').getAttribute('aria-expanded'),'true');check('系列实时搜索、无结果、清空恢复及折叠状态');

  await page.locator('[data-page=characters]').click();await page.locator('#vlArchiveQuery').fill('示例角色');assert.equal(await page.locator('[data-action=character-stories]:visible').count(),1);assert.equal(await page.locator('[data-action=character-stories]:visible').getAttribute('data-id'),binding.role);await page.locator('#vlArchiveQuery').fill('关联角色乙');assert.equal(await page.locator('[data-action=character-stories]:visible').count(),1);await page.locator('#vlArchiveClear').click();assert.equal(await page.locator('[data-action=character-stories]:visible').count(),3);check('角色搜索姓名与简介，清空恢复精确关联入口');await page.locator('[data-vl=character-books][data-id=role-vl-other]').click();assert.equal(await page.locator('.vl-book-card').count(),0);await page.locator('[data-vl=all-books]').click();assert.equal(await page.locator('.vl-book-card').count(),1);
  await page.locator('[data-page=characters]').click();await page.locator('[data-vl=character-books][data-id=role-vl-second]').click();assert.equal(await page.locator('.vl-book-card').count(),1);await page.locator('[data-page=characters]').click();await page.locator('[data-action=violet-delete-character][data-id=role-vl-second]').click();
  assert.deepEqual(await page.evaluate(()=>state.books[0].characterIds),[binding.role]);assert.equal(await page.evaluate(()=>state.books[0].chapterCount),5000);assert.equal(await page.evaluate(()=>state.stories.length),3);await page.locator('[data-page=books]').click();assert.equal(await page.locator('.vl-book-card').count(),1);check('角色精确筛选、删除仅解绑、保留藏书与番外');
  await page.evaluate(()=>{state.regexRules.push({id:'rx-test',name:'时间栏',scope:'all-books',enabled:true,findRegex:'/<时间栏>(.*?)<\\/时间栏>/g',replaceString:'<details open><summary>正则生成折叠</summary><div style="color:red">$1</div></details>'});persist(null)});
  await page.locator('.vl-book-cover').click();await page.waitForFunction(()=>document.querySelector('#vlBody h3'),{},{timeout:20000});
  assert(!(await page.locator('#vlBody').innerText()).includes('秘密思考'));assert(!(await page.locator('#vlBody').innerText()).includes('用户输入隐藏'));assert(await page.locator('#vlBody .violet-rich-widget').count()===1);check('阅读时 Markdown、思考清理、U 隐藏、复杂美化');
  await page.frameLocator('#vlBody iframe').locator('details').waitFor({state:'attached'});assert.match(await page.frameLocator('#vlBody iframe').locator('summary').innerText(),/正则生成折叠/);assert(!(await page.locator('#vlBody').innerText()).includes('原文折叠'));check('原文 details 清除但正则生成 details 完整渲染');

  await page.locator('#vlReader [data-vl=tools]').click();const jump=page.locator('#vlJump');const sliderStyle=await jump.evaluate(el=>({appearance:getComputedStyle(el).appearance,height:el.clientHeight,ink:el.style.getPropertyValue('--vl-jump-ink'),body:getComputedStyle(document.querySelector('#vlBody')).color,max:Number(el.max)}));assert.equal(sliderStyle.appearance,'none');assert(sliderStyle.height>=36);assert.equal(sliderStyle.ink,sliderStyle.body);assert.equal(sliderStyle.ink,'rgb(120, 90, 150)');assert(sliderStyle.max>1);
  assert.match(await page.locator('#vlJumpValue').innerText(),/1 \/ \d+ 页/);await page.locator('[data-vl=more]').click();await page.locator('#vlBookmark').click();
  await jump.evaluate(el=>{el.value='1';el.dispatchEvent(new Event('input',{bubbles:true}))});assert.match(await page.locator('#vlJumpValue').innerText(),/2 \/ \d+ 页/);assert(parseFloat(await jump.evaluate(el=>el.style.getPropertyValue('--vl-jump-fill')))>0);await page.locator('[data-vl=more]').click();await page.locator('#vlBookmark').click();assert.equal(await page.evaluate(()=>state.stars.length),2);assert.notEqual(await page.evaluate(()=>state.stars[0].ratio),await page.evaluate(()=>state.stars[1].ratio));check('主题自适应进度条、标签同步及同章多位置书签');
  await page.locator('[data-vl=toc]').click();await page.locator('#dirBookmarkTab').click();assert.equal(await page.locator('[data-bookmark-id]').count(),2);await page.locator('[data-bookmark-delete]').first().click();await page.locator('[data-bookmark-delete]').first().click();assert.equal(await page.evaluate(()=>state.stars.length),0);await page.locator('#dirChapterTab').click();await page.locator('#bookDirectory .modal-head button').click();await jump.evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}))});await page.locator('#vlReader [data-vl=tools]').click();check('目录书签删除、切换目录不影响原文');
  const before=await page.locator('#vlProgress').innerText();await page.keyboard.press('ArrowRight');await page.waitForTimeout(650);const after=await page.locator('#vlProgress').innerText();assert.notEqual(before,after);check('真实分页与翻页进度');
  // A genuine Chromium touch stream starting near the middle, not at an edge.
  const cdp=await ctx.newCDPSession(page),vp=await page.locator('#vlViewport').boundingBox();
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x:Math.round(x),y:Math.round(y),id:1}]});
  const x=vp.x+vp.width*.60,y=vp.y+vp.height*.45;
  await touch('touchStart',x,y);await touch('touchMove',x+28,y);await touch('touchMove',x+90,y);
  await page.locator('#vlCurl').waitFor({state:'visible'});
  const paper=await page.locator('.vl-curl-fold').evaluate(el=>getComputedStyle(el).backgroundColor);assert.match(paper,/^rgb\(/);await touch('touchEnd',x+90,y);
  await page.waitForFunction(()=>document.querySelector('#vlCurl').hidden);assert.equal(await page.locator('#vlProgress').innerText(),before);check('中间开始右滑、实色纸张、上一页');
  await touch('touchStart',x,y);await touch('touchMove',x-25,y);await touch('touchMove',x-90,y);await touch('touchEnd',x-90,y);
  await page.waitForFunction(()=>document.querySelector('#vlCurl').hidden);assert.equal(await page.locator('#vlProgress').innerText(),after);check('中间偏右左滑、下一页');
  await touch('touchStart',x,y);await touch('touchMove',x-17,y);await touch('touchEnd',x-17,y);await page.waitForTimeout(320);assert.equal(await page.locator('#vlProgress').innerText(),after);check('短距离拖动取消翻页');
  await touch('touchStart',x,y);await touch('touchMove',x-5,y+45);await touch('touchEnd',x-5,y+45);await page.waitForTimeout(300);assert.equal(await page.locator('#vlProgress').innerText(),after);check('纵向滑动不误翻页');
  await touch('touchStart',x,y);await page.waitForTimeout(500);await touch('touchMove',x-90,y);await touch('touchEnd',x-90,y);await page.waitForTimeout(280);assert.equal(await page.locator('#vlProgress').innerText(),after);await page.evaluate(()=>getSelection()?.removeAllRanges());check('长按后拖动不误翻页');await page.evaluate(()=>document.querySelector('#vlTools').hidden=true);
  await page.touchscreen.tap(vp.x+vp.width*.29,y);await page.waitForFunction(()=>document.querySelector('#vlCurl').hidden);assert.equal(await page.locator('#vlProgress').innerText(),before);check('左右点击热区扩大');
  await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=toc]').click();await page.waitForFunction(()=>document.querySelectorAll('.vl-dir-row').length>0);
  assert((await page.locator('.vl-dir-row').count())<40);await page.locator('#dirQuery').fill('4999');await page.waitForFunction(()=>document.querySelector('[data-number="4999"]'));assert.equal(await page.locator('[data-number="4999"] span').innerText(),'第 4999 章');await page.locator('[data-number="4999"]').click();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('4999'));check('千章虚拟目录及跳转');
  await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=more]').click();await page.locator('#vlBookmark').click();await page.waitForFunction(()=>state.stars?.some(s=>s.type==='bookmark'));check('书签写入摘星集');
  await page.locator('[data-vl=more]').click();await page.locator('#vlBookmark').click();assert.equal(await page.evaluate(()=>state.stars.length),1);
  await page.evaluate(()=>{const mark=state.stars[0];state.stars.push({id:'old-bookmark',kind:'book',type:'bookmark',sourceId:mark.sourceId,chapter:4998,ratio:0,text:'旧书签',createdAt:1},{id:'other-bookmark',kind:'book',type:'bookmark',sourceId:'unrelated-book',chapter:1,ratio:0,text:'其他书签'});persist(null)});
  await page.locator('[data-vl=toc]').click();await page.locator('#dirBookmarkTab').click();assert.equal(await page.locator('[data-bookmark-id]').count(),2);assert.equal(await page.locator('[data-bookmark-open]').first().locator('strong').innerText(),'第 4999 章');check('目录和书签默认章节名只出现一次');await page.locator('[data-bookmark-open=old-bookmark]').click();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('4998'));await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=toc]').click();await page.locator('#dirBookmarkTab').click();await page.locator('[data-bookmark-delete=old-bookmark]').click();assert.equal(await page.locator('[data-bookmark-id]').count(),1);await page.locator('[data-bookmark-open]').click();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('4999'));await page.evaluate(()=>{state.stars=state.stars.filter(s=>s.id!=='other-bookmark');persist(null)});await page.locator('#vlReader [data-vl=tools]').click();check('书签避免重复、本书独立列表、旧书签定位与删除');
  await page.evaluate(()=>{const body=document.querySelector('#vlBody');const n=body.querySelector('p').firstChild;const r=document.createRange();r.selectNodeContents(n);const sel=getSelection();sel.removeAllRanges();sel.addRange(r)});
  await page.locator('[data-vl=star]').click();await page.locator('#starAdd [name=note]').fill('测试批注');await page.locator('#starAdd button[type=submit],#starAdd form button').click();await page.waitForFunction(()=>state.stars?.length===2);check('正文摘录及批注');
  // Close the tools before the original close action below so the toggle opens it.
  await page.locator('#vlReader [data-vl=tools]').click();
  await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=close-reader]').click();
  // Keep logical identity, existing settings, chapter title, position and stars through a real 5000-chapter update.
  const original=await page.evaluate(async()=>{const b=state.books[0];Object.assign(b,{title:'续更测试',summary:'保留简介',seriesId:state.series[0].id,characterIds:[state.characters[0].id],tags:['收藏'],fontSize:19,lineHeight:1.8,cover:state.stories.find(x=>x.title==='测试番外').cover});persist(null);
    const db=await new Promise((ok,no)=>{const r=indexedDB.open('violet-storybook-books-v1');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    await new Promise((ok,no)=>{const tx=db.transaction(['chapters','toc'],'readwrite'),store=tx.objectStore('chapters'),r=store.get([b.id,1]);r.onsuccess=()=>{const row=r.result;row.title='手动章名';store.put(row);const {bookId,number,title,words,date,excerpt}=row;tx.objectStore('toc').put({bookId,number,title,words,date,excerpt})};tx.oncomplete=ok;tx.onerror=no});db.close();
    return JSON.parse(localStorage.getItem(KEY)).books[0]});
  // Reload to ensure the manual title cache is not stale.
  await page.reload();await page.locator('[data-page=books]').click();
  await page.locator('[data-page=series]').click();const mixedSeries=page.locator('#pageContent .panel').filter({has:page.locator('[data-action=edit-series][data-id=ser-hogwarts]')});await mixedSeries.locator('.violet-series-title').click();assert.equal(await mixedSeries.locator('.vl-series-book').count(),1);assert.equal(await mixedSeries.locator('[data-action=read]').count(),1);await mixedSeries.locator('[data-vl=read]').click();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('4999'));await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=close-reader]').click();await page.locator('[data-page=books]').click();check('同一系列番外和藏书分区及直接打开藏书');
  const totalRecords=()=>page.evaluate(async()=>{const db=await new Promise(ok=>{const r=indexedDB.open('violet-storybook-books-v1');r.onsuccess=()=>ok(r.result)});const count=await new Promise(ok=>{const r=db.transaction('chapters').objectStore('chapters').count();r.onsuccess=()=>ok(r.result)});db.close();return count});
  const startUpdate=async(arr,name='continued.jsonl')=>{await page.locator('[data-vl=manage]').click();await page.locator('[data-vl=update-book]').click();await page.locator('#bookUpdate [name=file]').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(arr.join('\n'))});await page.locator('#bookUpdate button[type=submit]').click()};
  const closeUpdate=async()=>{await page.locator('#bookUpdate .modal-head button').click();await page.locator('#bookUpdate').waitFor({state:'detached'})};
  await startUpdate(rows);await page.waitForFunction(()=>document.querySelector('#vlUpdateStatus')?.textContent.includes('无需更新'),{},{timeout:60000});assert.equal(await totalRecords(),5000);await closeUpdate();check('重复 JSONL 不重复建书或保留临时数据');
  await startUpdate(rows.slice(0,7),'short.jsonl');await page.waitForFunction(()=>document.querySelector('#vlUpdateStatus')?.textContent.includes('比当前'));assert.equal(await totalRecords(),5000);await closeUpdate();check('较短 JSONL 不截断旧藏书');
  const shuffled=[...rows];[shuffled[3],shuffled[4],shuffled[5],shuffled[6]]=[shuffled[5],shuffled[6],shuffled[3],shuffled[4]];
  await startUpdate(shuffled,'reordered.jsonl');await page.waitForFunction(()=>document.querySelector('#vlUpdateStatus')?.textContent.includes('顺序发生移动'),{},{timeout:60000});assert.equal(await totalRecords(),5000);await closeUpdate();check('章节位置变化拒绝续更，避免摘星错位');
  await startUpdate([...rows.slice(0,120),'INVALID'],'bad.jsonl');await page.waitForFunction(()=>document.querySelector('#vlUpdateStatus')?.textContent.includes('格式错误'));assert.equal(await totalRecords(),5000);await closeUpdate();check('损坏续更文件回滚');
  const newer=[...rows,JSON.stringify({name:'U',is_user:true,mes:'新用户回复'}),JSON.stringify({name:'C',mes:'### 新章 5001\n\n续写一'}),JSON.stringify({name:'C',mes:'### 新章 5002\n\n续写二'})];
  await startUpdate(newer);await page.waitForFunction(()=>!document.querySelector('#vlUpdatePreview')?.hidden,{},{timeout:60000});assert.match(await page.locator('#vlUpdatePreview').innerText(),/5002/);assert.equal(await page.evaluate(()=>state.books[0].chapterCount),5000);await closeUpdate();await page.waitForFunction(async()=>{const db=await new Promise(r=>{const x=indexedDB.open('violet-storybook-books-v1');x.onsuccess=()=>r(x.result)});const n=await new Promise(r=>{const x=db.transaction('chapters').objectStore('chapters').count();x.onsuccess=()=>r(x.result)});db.close();return n===5000});check('预览取消不改变藏书或保留临时章节');
  await startUpdate(newer);await page.waitForFunction(()=>!document.querySelector('#vlUpdatePreview')?.hidden,{},{timeout:60000});
  await page.evaluate(()=>{window.__originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY&&JSON.parse(v).books?.[0]?.chapterStorageId)throw new DOMException('test quota','QuotaExceededError');return window.__originalSetItem.call(this,k,v)}});
  await page.locator('#bookUpdate button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#vlUpdateStatus')?.textContent.includes('保存失败'),{},{timeout:60000});
  await page.evaluate(()=>{Storage.prototype.setItem=window.__originalSetItem;delete window.__originalSetItem});assert.equal(await totalRecords(),5000);assert.equal(await page.evaluate(()=>state.books[0].chapterCount),5000);await closeUpdate();check('元数据写入空间不足时完整回滚');
  const stale=await ctx.newPage();await stale.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await stale.goto(url);await stale.locator('#pageContent .hero').waitFor({state:'visible'});assert.equal(await stale.evaluate(()=>state.books[0].chapterCount),5000);
  const starsBefore=await page.evaluate(()=>JSON.stringify(state.stars));
  await startUpdate(newer);await page.waitForFunction(()=>!document.querySelector('#vlUpdatePreview')?.hidden,{},{timeout:60000});await page.locator('#bookUpdate button[type=submit]').click();await page.waitForFunction(()=>state.books[0].chapterCount===5002);
  const updated=await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).books[0]);for(const key of ['id','title','summary','seriesId','characterIds','tags','fontSize','lineHeight','cover','position','themeId','playlistId','showUser','thinking','cleanTags'])assert.deepEqual(updated[key],original[key],key);
  assert.equal(await page.evaluate(()=>state.books.length),1);assert.equal(await page.evaluate(()=>JSON.stringify(state.stars)),starsBefore);assert(updated.chapterStorageId&&updated.chapterStorageId!==updated.id);check('5000 章真实续更后保留书籍 ID、全部元数据与摘星');
  assert.equal(await stale.evaluate(()=>persist(null)),false);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).books[0].chapterStorageId),updated.chapterStorageId);await stale.close();check('旧标签页无法覆盖已续更的藏书索引');
  const changed=[...newer];changed[changed.length-2]=JSON.stringify({name:'C',mes:'### 新章 5001\n\n改写已有章节'});
  await startUpdate(changed);await page.locator('#bookUpdate [name=acceptChanges]').waitFor({state:'visible',timeout:60000});assert.match(await page.locator('#vlUpdatePreview').innerText(),/第 5001 章/);
  await page.locator('#bookUpdate button[type=submit]').click();assert.equal(await page.evaluate(()=>state.books[0].chapterStorageId),updated.chapterStorageId);await page.locator('#bookUpdate [name=acceptChanges]').check();await page.locator('#bookUpdate button[type=submit]').click();await page.waitForFunction(v=>state.books[0].chapterStorageId!==v,updated.chapterStorageId);check('原章节变化需要独立确认');
  const stored=await page.evaluate(async()=>{const b=state.books[0];const db=await new Promise(ok=>{const r=indexedDB.open('violet-storybook-books-v1');r.onsuccess=()=>ok(r.result)});const get=n=>new Promise(ok=>{const r=db.transaction('chapters').objectStore('chapters').get([b.chapterStorageId,n]);r.onsuccess=()=>ok(r.result)});const result=[await get(1),await get(5001),await get(5002)];db.close();return result});
  assert.equal(stored[0].title,'手动章名');assert(stored[1].message.mes.includes('改写已有章节'));assert(stored[2].message.mes.includes('续写二'));check('手动章节标题和修改后的正文准确保留');
  const slimOriginal=await page.evaluate(()=>({book:structuredClone(state.books[0]),stars:JSON.stringify(state.stars),rules:JSON.stringify(state.regexRules)})),oldRecordTotal=await totalRecords();
  const startSlim=async(tag='archive')=>{await page.locator('[data-page=books]').click();await page.locator('[data-vl=manage]').click();await page.locator('[data-vl=slim-book]').click();assert(await page.locator('#bookSlim [name=trimDetails]').isChecked());assert(await page.locator('#bookSlim [name=trimDetails]').isDisabled());await page.locator('#bookSlim [name=cleanTags]').fill(tag);await page.locator('#bookSlim button[type=submit]').click();await page.locator('#vlSlimPreview').waitFor({state:'visible',timeout:60000})};
  await startSlim();assert.match(await page.locator('#vlSlimPreview').innerText(),/受影响章节/);assert.match(await page.locator('#vlSlimPreview').textContent(),/旧书待清理内容/);assert.equal(await page.evaluate(()=>state.books[0].chapterStorageId),slimOriginal.book.chapterStorageId);assert((await readStored(1)).message.mes.includes('旧书待清理内容'));await page.locator('#bookSlim .modal-head button').click();await page.waitForFunction(async expected=>{const db=await new Promise(ok=>{const q=indexedDB.open('violet-storybook-books-v1');q.onsuccess=()=>ok(q.result)});const n=await new Promise(ok=>{const q=db.transaction('chapters').objectStore('chapters').count();q.onsuccess=()=>ok(q.result)});db.close();return n===expected},oldRecordTotal);check('已有藏书预览取消不损伤原文或遗留临时章节');
  await startSlim();await page.locator('#bookSlim [name=acceptSlim]').check();await page.evaluate(()=>{window.__originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY&&JSON.parse(v).books?.[0]?.cleanTags?.includes('archive'))throw new DOMException('test quota','QuotaExceededError');return window.__originalSetItem.call(this,k,v)}});await page.locator('#bookSlim button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#vlSlimStatus')?.textContent.includes('保存失败'),{},{timeout:60000});await page.evaluate(()=>{Storage.prototype.setItem=window.__originalSetItem;delete window.__originalSetItem});assert.equal(await totalRecords(),oldRecordTotal);assert.equal(await page.evaluate(()=>state.books[0].chapterStorageId),slimOriginal.book.chapterStorageId);await page.locator('#bookSlim .modal-head button').click();check('已有藏书瘦身提交失败自动回滚');
  await startSlim();await page.locator('#bookSlim button[type=submit]').click();assert.equal(await page.evaluate(()=>state.books[0].chapterStorageId),slimOriginal.book.chapterStorageId);await page.locator('#bookSlim [name=acceptSlim]').check();await page.locator('#bookSlim button[type=submit]').click();await page.locator('#bookSlim').waitFor({state:'detached',timeout:60000});
  const slimmed=await page.evaluate(()=>({book:structuredClone(state.books[0]),stars:JSON.stringify(state.stars),rules:JSON.stringify(state.regexRules)}));for(const key of ['id','title','summary','seriesId','characterIds','tags','cover','chapterCount','position','themeId','playlistId','showUser','thinking'])assert.deepEqual(slimmed.book[key],slimOriginal.book[key],key);assert.notEqual(slimmed.book.chapterStorageId,slimOriginal.book.chapterStorageId);assert.equal(slimmed.stars,slimOriginal.stars);assert.equal(slimmed.rules,slimOriginal.rules);assert.deepEqual(slimmed.book.cleanTags,['details','memory','archive']);assert(slimmed.book.words<slimOriginal.book.words);const cleanFirst=await readStored(1),cleanSecond=await readStored(2);assert.equal(cleanFirst.title,'手动章名');assert(!cleanFirst.message.mes.includes('旧书待清理内容'));assert(!cleanFirst.before[0].mes.includes('U 等待清理'));assert(!cleanSecond.message.swipes[0].includes('备用待清理'));check('已有藏书正式瘦身保留身份、章名、关联、阅读进度、摘星和正则');
  await startUpdate(changed);await page.waitForFunction(()=>document.querySelector('#vlUpdateStatus')?.textContent.includes('无需更新'),{},{timeout:60000});await closeUpdate();assert.equal(await page.evaluate(()=>state.books[0].chapterStorageId),slimmed.book.chapterStorageId);check('续更继承原书标签瘦身设置且不恢复已删除内容');
  const policyStale=await ctx.newPage();await policyStale.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await policyStale.goto(url);await policyStale.locator('#pageContent .hero').waitFor({state:'visible'});const beforeNoMatch=await totalRecords();
  await startSlim('future-tracking');assert.match(await page.locator('#vlSlimPreview').innerText(),/未匹配/);assert.equal(await totalRecords(),beforeNoMatch);await page.locator('#bookSlim [name=acceptSlim]').check();await page.locator('#bookSlim button[type=submit]').click();await page.locator('#bookSlim').waitFor({state:'detached',timeout:60000});assert.equal(await page.evaluate(()=>state.books[0].chapterStorageId),slimmed.book.chapterStorageId);assert.equal(await totalRecords(),beforeNoMatch);assert.equal(await policyStale.evaluate(()=>persist(null)),false);await policyStale.locator('[data-page=books]').click();await policyStale.locator('[data-vl=manage]').click();await policyStale.locator('[data-vl=slim-book]').click();await policyStale.locator('#bookSlim [name=cleanTags]').fill('another');await policyStale.locator('#bookSlim button[type=submit]').click();await policyStale.waitForFunction(()=>document.querySelector('#vlSlimStatus')?.textContent.includes('刷新'));await policyStale.close();check('未匹配只保存规则、不生成冗余章节，旧标签页无法覆盖规则');
  const continued=[...changed,JSON.stringify({name:'C',mes:'### 新章 5003\n\n新正文<details>新追踪</details><archive>新旧记录</archive><future-tracking>新辅助内容</future-tracking><memory>新记忆</memory>'})];await startUpdate(continued);await page.waitForFunction(()=>!document.querySelector('#vlUpdatePreview')?.hidden,{},{timeout:60000});assert.equal(await page.locator('#bookUpdate [name=acceptChanges]').count(),0);await page.locator('#bookUpdate button[type=submit]').click();await page.waitForFunction(()=>state.books[0].chapterCount===5003);assert.equal((await readStored(5003)).message.mes,'### 新章 5003\n\n新正文');check('续更新增章节继承全部清理标签');


  await page.locator('[data-page=stars]').click();
  await page.evaluate(()=>{state.stars.push({id:'long-fixture-star',kind:'book',sourceId:state.books[0].id,chapter:1,title:'旧书名',text:'第一段\n\n'+('摘录长句。'.repeat(160)),note:''},{id:'story-fixture-star',kind:'story',sourceId:state.stories[0].id,text:'番外摘录',title:state.stories[0].title,note:''});persist(null);render()});
  const card=page.locator('[data-star-id=long-fixture-star]'),quote=card.locator('.vl-star-text');assert.equal(await card.locator('.vl-star-source').count(),1);assert.equal(await card.locator('blockquote,.vl-star-note').count(),0);assert((await card.locator('.vl-star-source').innerText()).includes('续更测试'));assert.equal(await quote.evaluate(el=>el.textContent.startsWith('第一段\n\n')),true);
  const geometry=await quote.evaluate(el=>({width:el.clientWidth,parent:el.parentElement.clientWidth,line:parseFloat(getComputedStyle(el).lineHeight)/parseFloat(getComputedStyle(el).fontSize)}));assert(geometry.width/geometry.parent>.82);assert(Math.abs(geometry.line-1.6)<.02);assert(await quote.evaluate(el=>el.scrollHeight>el.clientHeight));await card.locator('[data-star-expand]').click();assert.equal(await card.locator('[data-star-expand]').getAttribute('aria-expanded'),'true');assert(await quote.evaluate(el=>el.scrollHeight===el.clientHeight));await card.locator('[data-star-expand]').click();check('文学摘录宽幅、1.6 行距、段落与展开收起');
  await page.locator('[data-star-kind=bookmark]').click();assert.equal(await page.locator('.vl-star-card').count(),1);assert.equal(await page.locator('.vl-star-bookmark').count(),1);await page.locator('[data-star-kind=excerpt]').click();assert.equal(await page.locator('.vl-star-bookmark').count(),0);assert.equal(await page.locator('.vl-star-card').count(),3);await page.locator('[data-star-kind=""]').click();check('摘星集书签与摘录分类');
  await page.locator('#starSource').selectOption('book:'+original.id);assert.equal(await page.locator('[data-star-id=story-fixture-star]').count(),0);await page.locator('#starSource').selectOption('');assert.equal(await page.locator('[data-star-id=story-fixture-star]').count(),1);check('按来源作品筛选');
  await card.locator('summary').click();await card.locator('[data-vl=star-delete]').click();const sc=page.locator('[data-star-id=story-fixture-star]');await sc.locator('summary').click();await sc.locator('[data-vl=star-delete]').click();assert.equal(await page.evaluate(()=>state.stars.length),2);
  await page.locator('[data-page=settings]').click();await page.locator('[data-vl=storage]').click();await page.locator('#storageManage [name=retiredBooks]').check();await page.locator('#storageManage form button').click();await page.waitForFunction(()=>state.retiredBookData?.length===0);assert.equal(await totalRecords(),5003);await page.locator('#storageManage .modal-head button').click();check('安全清理旧章节版本，不伤害在用藏书');
  await page.locator('[data-vl=backup]').click();const dl=page.waitForEvent('download');await page.locator('#fullBackup form button').click();const download=await dl;const zip=path.join(os.tmpdir(),'violet-test-'+Date.now()+'.zip');await download.saveAs(zip);assert(fs.statSync(zip).size>5000);check('完整 ZIP 导出');
  await ctx.close();ctx=await browser.newContext({viewport:{width:390,height:780},hasTouch:true,acceptDownloads:true,serviceWorkers:'block'});await rememberTestDevice(ctx);page=await ctx.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>d.accept());await page.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await page.goto(url);await page.locator('[data-page=settings]').click();await page.locator('[data-vl=restore]').click();await page.locator('#fullRestore [name=file]').setInputFiles(zip);await page.locator('#fullRestore [name=mode]').selectOption('replace');await page.locator('#fullRestore form button').click();await page.waitForFunction(()=>state.books?.length===1,{},{timeout:60000});assert.equal(await page.evaluate(()=>state.books[0].chapterCount),5003);assert.equal(await page.evaluate(()=>state.stories.length),3);assert.equal(await page.evaluate(()=>state.stars.length),2);assert.deepEqual(await page.evaluate(()=>state.books[0].cleanTags),['details','memory','archive','future-tracking']);assert(!(await readStored(1)).message.mes.includes('旧书待清理内容'));check('ZIP 恢复自定义标签配置及瘦身后的正式原文');
  const binary=await page.evaluate(async()=>{const track=state.tracks.find(t=>t.title==='备份二进制测试');return [...new Uint8Array(await (await getAudioRecord(track.id)).blob.arrayBuffer())]});assert.deepEqual(binary,[1,9,8,4]);check('本地二进制媒体真实备份与恢复');
  for(const [section,keyword,action] of [['characters','示例角色','character-stories'],['series','收藏馆示例','edit-series'],['themes','回归主题','edit-theme']]){await page.locator('[data-page='+section+']').tap();if(section==='themes'&&!(await page.locator('#violet-fold-theme').isVisible()))await page.locator('[data-action=violet-fold-theme]').tap();const search=page.locator('#vlArchiveQuery');await search.fill(keyword);assert.equal(await page.locator('[data-action='+action+']:visible').count(),1);const geometry=await search.evaluate(el=>({width:el.getBoundingClientRect().width,container:el.parentElement.clientWidth,scroll:el.parentElement.scrollWidth}));assert(geometry.width>100&&geometry.scroll<=geometry.container+1);await page.locator('#vlArchiveClear').tap();assert.equal(await search.inputValue(),'');}
  check('390px 手机三处搜索真实操作与无横向溢出');

  await page.locator('[data-page=books]').click();await page.locator('.vl-book-cover').click();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('4999'));check('新设备 ZIP 恢复和章节续读');
  await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=toc]').click();await page.locator('#dirBookmarkTab').click();assert.equal(await page.locator('[data-bookmark-id]').count(),1);assert(await page.locator('#dirBookmarks').evaluate(el=>el.scrollWidth<=el.clientWidth+1));await page.locator('[data-bookmark-open]').click();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('4999'));check('390px 手机目录书签恢复与跳转无横向溢出');
  await page.locator('#vlReader [data-vl=tools]').tap();await page.locator('[data-vl=toc]').tap();await page.locator('#dirQuery').fill('1');await page.locator('[data-number="1"]').tap();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.startsWith('第 1 章'));await page.locator('#vlReader [data-vl=tools]').tap();const mobileRange=page.locator('#vlJump');const mobileBox=await mobileRange.boundingBox();assert(mobileBox.height>=36&&mobileBox.width>200);const firstPage=await mobileRange.inputValue();await page.touchscreen.tap(mobileBox.x+mobileBox.width*.70,mobileBox.y+mobileBox.height*.50);await page.waitForFunction(v=>document.querySelector('#vlJump').value!==v,firstPage);assert.match(await page.locator('#vlJumpValue').innerText(),/页/);assert(await mobileRange.evaluate(el=>parseFloat(el.style.getPropertyValue('--vl-jump-fill'))>0));
  await page.locator('[data-vl=toc]').tap();await page.locator('#dirBookmarkTab').tap();await page.locator('[data-bookmark-open]').tap();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('4999'));check('390px 手机真实触屏进度跳转及返回书签');

  await page.locator('#vlReader [data-vl=tools]').tap();await page.locator('[data-vl=close-reader]').tap();await page.locator('[data-vl=manage]').tap();await page.locator('[data-vl=edit-book]').tap();const mobileRole=page.locator('#bookManage [name=characters][value=role-vl-other]');assert.equal(await mobileRole.isChecked(),false);const roleLabel=mobileRole.locator('..');assert((await roleLabel.boundingBox()).height>=38);await roleLabel.locator('span').tap();assert.equal(await mobileRole.isChecked(),true);await roleLabel.locator('span').tap();assert.equal(await mobileRole.isChecked(),false);assert(await page.locator('#bookManage .vl-role-options').evaluate(el=>el.scrollWidth<=el.clientWidth+1));await page.locator('#bookManage .modal-head button').tap();assert.deepEqual(await page.evaluate(()=>state.books[0].characterIds),[binding.role]);check('390px 手机角色名称直接勾选、触控区域及取消不改数据');await page.locator('[data-page=settings]').click();

  await page.locator('[data-vl=restore]').click();await page.locator('#fullRestore [name=file]').setInputFiles(zip);await page.locator('#fullRestore [name=mode]').selectOption('merge');await page.locator('#fullRestore form button').click();await page.locator('#fullRestore').waitFor({state:'detached',timeout:60000});
  assert.equal(await page.evaluate(()=>state.books.length),1);assert.equal(await page.evaluate(()=>state.tracks.length),1);check('重复 ZIP 合并不重复创建藏书或音频');
  const broken=Buffer.from(fs.readFileSync(zip));broken[45]^=255;
  await page.locator('[data-vl=restore]').click();await page.locator('#fullRestore [name=file]').setInputFiles({name:'broken.zip',mimeType:'application/zip',buffer:broken});
  await page.locator('#fullRestore form button').click();await page.waitForFunction(()=>document.querySelector('#vlRestoreStatus')?.textContent.includes('校验失败'),{},{timeout:60000});
  assert.equal(await page.evaluate(()=>state.books.length),1);assert.equal(await page.evaluate(()=>state.stories.length),3);await page.locator('#fullRestore .modal-head button').click();check('损坏备份拒绝导入，原数据不变');
  await page.locator('[data-page=books]').click();await page.locator('.vl-book-cover').click();await page.waitForFunction(()=>document.querySelector('#vlProgress').textContent.includes('4999'));
  await page.locator('#vlReader [data-vl=tools]').click();await page.locator('[data-vl=close-reader]').click();await page.locator('[data-page=settings]').click();await page.locator('[data-vl=storage]').click();await page.locator('#storageManage').waitFor({state:'visible'});check('安全清理面板');await page.locator('#storageManage .modal-head button').click();
  await page.evaluate(()=>{const s=state.stories[0];s.history=[{title:'旧版本',body:'暂时历史'}];localStorage.setItem(KEY+'-draft-'+s.id,'未保存');persist(null)});
  await page.locator('[data-vl=storage]').click();await page.locator('#storageManage [name=history]').check();await page.locator('#storageManage [name=drafts]').check();await page.locator('#storageManage form button').click();
  await page.waitForFunction(()=>!VioletCollection.busy&&state.stories.every(s=>!s.history?.length)&&!Object.keys(localStorage).some(k=>k.startsWith(KEY+'-draft-')));assert.equal(await page.evaluate(()=>state.stories.length),3);assert.equal(await page.evaluate(()=>state.books.length),1);check('真实历史/草稿删除，正式收藏完好');
  assert.deepEqual(errors,[]);fs.unlinkSync(zip);check('浏览器无未处理 JS 错误');
  const offline=await browser.newContext({viewport:{width:390,height:780},serviceWorkers:'allow'});await rememberTestDevice(offline);const op=await offline.newPage();await op.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await op.goto(url);
  await op.evaluate(()=>navigator.serviceWorker.ready);await op.waitForFunction(()=>navigator.serviceWorker.controller);await offline.setOffline(true);
  await op.reload({waitUntil:'domcontentloaded'});await op.locator('[data-page=books]').click();await op.locator('#bookGrid').waitFor();check('离线静态外壳可启动');await offline.close();
 }finally{await ctx.close();await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
