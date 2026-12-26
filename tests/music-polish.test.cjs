const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.join(root,pathname==='/'?'index.html':pathname);if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
const check=(name)=>console.log('PASS',name);
const accessVerifier=fs.readFileSync(path.join(root,'access.js'),'utf8').match(/const VERIFIER='([0-9a-f]{64})'/)[1];
async function rememberTestDevice(context){await context.addInitScript(value=>{if(window===window.top)localStorage.setItem('violet-storybook-gate-v1',value)},'unlocked:'+accessVerifier.slice(0,24))}



function renameCore(){
 const code=fs.readFileSync(path.join(root,'music-polish.js'),'utf8');
 const fn=code.slice(code.indexOf('  function saveTrackTitle('),code.indexOf('  function openTrackRename('));
 const local={id:'a',title:'旧名',kind:'file',fileName:'fixture.mp3',audioStored:true,tags:['分类']},remote={id:'b',title:'原直链',kind:'url',url:'https://example.test/audio.mp3'},state={tracks:[local,remote],playlists:[{id:'p',trackIds:['a','b']}],player:{trackId:'a',position:15,isPlaying:true}};
 const old=structuredClone(state);let writes=0,success=true;const cx={state,persist:()=>{writes++;return success}};vm.createContext(cx);vm.runInContext(fn,cx);
 assert.equal(cx.saveTrackTitle('missing','新名'),false);assert.equal(cx.saveTrackTitle('a','  '),false);assert.equal(cx.saveTrackTitle('a',' 旧名 '),true);assert.equal(writes,0);assert.deepEqual(state,old);check('改名核心：无效 ID、空白和相同名称均不写入');
 success=false;assert.equal(cx.saveTrackTitle('a','失败名称'),false);assert.deepEqual(state,old);assert.equal(state.tracks[0],local);check('改名核心：存储失败完整回滚并保留音乐对象');
 success=true;assert(cx.saveTrackTitle('a',' 新名 '));assert(cx.saveTrackTitle('b','直链改名'));assert(cx.saveTrackTitle('a','再次修改'));old.tracks[0].title='再次修改';old.tracks[1].title='直链改名';assert.deepEqual(state,old);assert.equal(state.tracks[0],local);assert.equal(state.tracks[1],remote);check('改名核心：本地音频与 URL 仅修改 title');
}
async function musicRenameRegression(browser,url,viewport){
 const ctx=await browser.newContext({viewport,hasTouch:true,serviceWorkers:'block'});
 try{
  await rememberTestDevice(ctx);const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());
  const tone=fs.readFileSync(path.join(__dirname,'fixtures','test-tone.mp3')),remoteUrl='https://audio.test/rename-test.mp3';
  await p.route(remoteUrl,r=>r.fulfill({status:200,contentType:'audio/mpeg',body:tone}));
  await p.goto(url);await p.locator('[data-page=music]').tap();
  const form=p.locator('#musicForm');
  const add=()=>p.locator('[data-action=new-music]').tap(),saveImport=async()=>{await form.locator('button[type=submit]').tap();await p.locator('#musicDialog').waitFor({state:'hidden'})};
  await add();await form.locator('#audioFile').setInputFiles({name:'原来歌名.mp3',mimeType:'audio/mpeg',buffer:tone});await form.locator('[name=tags]').fill('标签,配乐');await saveImport();
  await add();await form.locator('[name=kind]').selectOption('url');await form.locator('[name=title]').fill('网络原名称');await form.locator('[name=url]').fill(remoteUrl);await saveImport();
  const ids=await p.evaluate(()=>state.tracks.map(t=>t.id)),[localId,remoteId]=ids;
  await p.evaluate(ids=>{state.playlists[0].trackIds=ids;state.stories[0].music.trackIds=ids;state.stories[0].music.playlistId=state.playlists[0].id;state.stories[0].music.mode='fixed';if(!persist(null))throw Error('fixture save failed')},ids);
  const snapshot=()=>p.evaluate(()=>structuredClone({tracks:state.tracks,playlists:state.playlists,music:state.stories[0].music}));
  const before=await snapshot();
  const bytes=()=>p.evaluate(async id=>{const r=await getAudioRecord(id);return {keys:await getAudioRecordKeys(),bytes:[...new Uint8Array(await r.blob.arrayBuffer())]}},localId);
  const originalAudio=await bytes();assert.deepEqual(originalAudio.bytes,[...tone]);
  const fold=p.locator('#violet-fold-music');if(!await fold.isVisible())await p.locator('[data-action=violet-fold-music]').tap();
  const row=id=>p.locator('.list-row[data-track="'+id+'"]'),rename=id=>row(id).locator('[data-action=violet-rename-track]'),search=p.locator('#musicSearch');
  const dialog=p.locator('#violetTrackRenameDialog'),name=dialog.locator('[name=title]'),submit=dialog.locator('[type=submit]');
  await search.fill('原来歌名');assert(await row(localId).isVisible());assert(!await row(remoteId).isVisible());
  await rename(localId).tap();assert.equal(await name.inputValue(),'原来歌名');
  await name.fill('不应保存');await dialog.locator('button[aria-label=关闭]').tap();await dialog.waitFor({state:'detached'});assert.deepEqual(await snapshot(),before);
  await rename(localId).tap();await name.fill('   ');await submit.tap();assert(await dialog.isVisible());assert.equal(await name.evaluate(el=>el.validity.valid),false);assert.deepEqual(await snapshot(),before);
  await dialog.locator('button[data-violet-cancel]').last().tap();await dialog.waitFor({state:'detached'});assert.equal(await search.inputValue(),'原来歌名');check(viewport.width+'px 本地音乐预填原名、空白拒绝及取消不改数据');
  await search.fill('');
  const player=p.locator('#playerPanel');
  await row(localId).locator('[data-action=play-track]').tap();await p.waitForFunction(id=>state.player.trackId===id&&!audio.paused&&audio.currentTime>.05,localId);
  if(!await p.evaluate(()=>audio.loop))await player.locator('[data-player=repeat]').tap();
  assert.equal(await p.evaluate(()=>audio.loop),true);await player.locator('[data-player=close]').tap();
  const playbackBefore=await p.evaluate(()=>{window.renameEvents=[];for(const e of ['pause','emptied','loadstart','seeking'])audio.addEventListener(e,()=>renameEvents.push(e));audio.currentTime=.1;renameEvents.length=0;window.renameTrackObject=loadedAudioTrack;window.renamePanel=document.querySelector('#playerPanel');return {source:audio.currentSrc,request:audioPlayRequest,repeat:audio.loop}});
  await search.fill('原来歌名');await rename(localId).tap();await name.fill('  新歌名 <&>  ');await submit.tap();await dialog.waitFor({state:'detached'});
  const active=await p.evaluate(()=>({source:audio.currentSrc,request:audioPlayRequest,repeat:audio.loop,paused:audio.paused,sameTrack:loadedAudioTrack===renameTrackObject&&state.tracks.includes(renameTrackObject),samePanel:document.querySelector('#playerPanel')===renamePanel,events:renameEvents.filter(e=>e!=='seeking')}));
  assert.equal(active.source,playbackBefore.source);assert.equal(active.request,playbackBefore.request);assert.equal(active.repeat,true);assert.equal(active.paused,false);assert.equal(active.sameTrack,true);assert.equal(active.samePanel,true);assert.deepEqual(active.events,[]);
  const expected=structuredClone(before);expected.tracks[0].title='新歌名 <&>';assert.deepEqual(await snapshot(),expected);assert.equal(await search.inputValue(),'原来歌名');assert(!await row(localId).isVisible());
  await search.fill('新歌名');assert(await row(localId).isVisible());assert.equal(await row(localId).locator('.list-main strong').innerText(),'新歌名 <&>');assert.equal(await row(localId).locator('.list-main strong').locator('*').count(),0);
  assert(!(await player.isVisible()));assert.equal(await player.locator('.player-panel-head h3').textContent(),'新歌名 <&>');assert.equal(await player.locator('[data-player=track] option[value="'+localId+'"]').textContent(),'新歌名 <&>');check(viewport.width+'px 真正播放中改名不重载、不暂停，与播放器和实时搜索同步');
  const storageBefore=await p.evaluate(()=>localStorage.getItem(KEY));
  await rename(localId).tap();await name.fill('第二次改名');
  await p.evaluate(()=>{window.renameRealSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===KEY)throw new DOMException('test quota','QuotaExceededError');return window.renameRealSet.call(this,k,v)}});
  await submit.tap();assert(await dialog.isVisible());assert.match(await dialog.locator('[role=status]').innerText(),/空间不足/);assert.equal(await p.evaluate(()=>localStorage.getItem(KEY)),storageBefore);assert.deepEqual(await snapshot(),expected);assert.equal(await row(localId).locator('.list-main strong').innerText(),'新歌名 <&>');
  await p.evaluate(()=>{Storage.prototype.setItem=window.renameRealSet;delete window.renameRealSet});
  await submit.tap();await dialog.waitFor({state:'detached'});expected.tracks[0].title='第二次改名';assert.deepEqual(await snapshot(),expected);assert.deepEqual(await bytes(),originalAudio);check(viewport.width+'px 改名存储失败回滚、原音频字节不变且可立即重试');
  await search.fill('');await rename(remoteId).tap();assert.equal(await name.inputValue(),'网络原名称');await name.fill('网络新名称');await submit.tap();await dialog.waitFor({state:'detached'});expected.tracks[1].title='网络新名称';assert.deepEqual(await snapshot(),expected);
  assert.equal(await player.locator('[data-player=track] option[value="'+remoteId+'"]').textContent(),'网络新名称');
  await row(remoteId).locator('[data-action=play-track]').tap();await p.waitForFunction(id=>state.player.trackId===id&&!audio.paused&&audio.currentTime>.05,remoteId);assert.equal(await p.evaluate(()=>audio.currentSrc),remoteUrl);check(viewport.width+'px URL 歌曲改名不改变音频地址，仍可实际播放');
  await p.reload();await p.locator('[data-page=music]').tap();if(!await fold.isVisible())await p.locator('[data-action=violet-fold-music]').tap();assert.deepEqual(await snapshot(),expected);assert.deepEqual(await bytes(),originalAudio);
  assert.equal(await row(localId).locator('.list-main strong').innerText(),'第二次改名');assert.equal(await row(remoteId).locator('.list-main strong').innerText(),'网络新名称');
  const geometry=await row(localId).evaluate(r=>{const c=r.closest('.panel').getBoundingClientRect(),buttons=[...r.querySelectorAll('button')].map(b=>{const g=b.getBoundingClientRect();return {left:g.left,right:g.right,width:g.width,height:g.height}});return {cardLeft:c.left,cardRight:c.right,buttons,scroll:document.documentElement.scrollWidth,view:innerWidth}});
  assert.equal(geometry.buttons.length,4);assert(geometry.scroll<=geometry.view+1,JSON.stringify(geometry));assert(geometry.buttons.every(b=>b.left>=geometry.cardLeft-1&&b.right<=geometry.cardRight+1&&b.width>0&&b.height>0),JSON.stringify(geometry));
  assert.deepEqual(errors,[]);check(viewport.width+'px 刷新后各曲目名称、原始文件、歌单配乐关联及四按钮均正常');
 }finally{await ctx.close()}
}


async function seriesLayout(browser,url){
 const ctx=await browser.newContext({viewport:{width:900,height:900},hasTouch:true,serviceWorkers:'block'});
 try{
  await rememberTestDevice(ctx);const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());await p.goto(url);await p.locator('[data-page=series]').tap();
  await p.evaluate(()=>{state.series[0].name='超长系列名称用于回归测试不应该遮挡展开控件和其他按钮';render()});
  const header=p.locator('.violet-series-header').first(),controls=header.locator('.violet-series-actions'),toggle=header.locator('.violet-series-toggle');
  await p.evaluate(()=>{const s=document.createElement('style');s.id='testDark';s.textContent='.panel{background:#191a1c;color:#eee3d2}.list-row button{background:#202123;color:#cdbd9f;border-color:#4b3c30}';document.head.append(s)});
  const inspect=()=>controls.evaluate(el=>{
   const rect=n=>{const x=n.getBoundingClientRect();return {left:x.left,right:x.right,top:x.top,bottom:x.bottom,height:x.height,width:x.width}};
   const h=el.closest('.violet-series-header'),card=rect(el.closest('.panel')),buttons=[...el.querySelectorAll('button')].map(b=>({...rect(b),action:b.dataset.action,background:getComputedStyle(b).backgroundColor,position:getComputedStyle(b).position}));
   return {header:rect(h),info:rect(h.querySelector('.list-main')),icon:rect(h.querySelector('.list-icon')),group:rect(el),justify:getComputedStyle(el).justifyContent,card,buttons,scroll:document.documentElement.scrollWidth,view:innerWidth};
  });
  await toggle.tap();assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  for(const width of [320,390,720,760,761,900,1280,390,900]){
   await p.setViewportSize({width,height:900});
   const g=await inspect(),{header,info,icon,group,justify,card,buttons,view}=g;
   assert.equal(buttons.length,4);assert(g.scroll<=view+1,JSON.stringify(g));
   for(const b of buttons){assert(b.left>=card.left-1&&b.right<=card.right+1&&b.width>=43&&b.height>=43,JSON.stringify(g));assert.equal(b.background,'rgb(32, 33, 35)')}
   for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++){const a=buttons[i],b=buttons[j];assert(a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1,JSON.stringify(g))}
   const [avatar,arrow,edit,del]=buttons;
   if(view<=760){
    assert(['flex-start','flow-start','start'].includes(justify),JSON.stringify(g));assert.equal(arrow.position,'absolute');
    assert(Math.abs(arrow.right-header.right)<2&&Math.abs(arrow.top-header.top-13)<3,JSON.stringify(g));
    assert(info.right<=arrow.left-5,JSON.stringify(g));
    assert(Math.abs(avatar.left-header.left)<2&&avatar.top>=Math.max(arrow.bottom,info.bottom,icon.bottom)+6,JSON.stringify(g));
    assert(Math.abs(avatar.top-edit.top)<2&&Math.abs(edit.top-del.top)<2&&avatar.right<=edit.left&&edit.right<=del.left,JSON.stringify(g));
   }else{
    assert(['flex-end','flow-end','end'].includes(justify),JSON.stringify(g));assert.notEqual(arrow.position,'absolute');assert(group.left>=card.left-1&&group.right<=card.right+1);
    assert(avatar.left<=arrow.left&&arrow.left<=edit.left&&edit.left<=del.left,JSON.stringify(g));
   }
   assert.equal(await toggle.getAttribute('aria-expanded'),'true');
   check(width+'px 系列布局、长名称、主题颜色、触控区域与折叠状态');
  }
  await toggle.tap();assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.deepEqual(errors,[]);check('动态分屏与恢复宽屏不重建系列、不丢失展开状态');
 }finally{await ctx.close()}
}
async function offlineModule(browser,url){
 const ctx=await browser.newContext({viewport:{width:390,height:780},hasTouch:true,serviceWorkers:'allow'});
 try{
  await rememberTestDevice(ctx);const p=await ctx.newPage();await p.route('https://fontsapi.zeoseven.com/**',r=>r.abort());
  await p.goto(url);await p.locator('#violetMusicPolishStyles').waitFor({state:'attached'});
  await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>navigator.serviceWorker.controller);
  await ctx.setOffline(true);await p.reload();await p.locator('[data-page=series]').tap();assert(await p.locator('#violetMusicPolishStyles').count());assert(['flex-start','flow-start','start'].includes(await p.locator('.violet-series-actions').first().evaluate(el=>getComputedStyle(el).justifyContent)));check('新增模块随静态外壳缓存，断网重开后仍生效');
 }finally{await ctx.close()}
}
(async()=>{
 renameCore();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  await seriesLayout(browser,url);
  for(const width of [320,390,900])await musicRenameRegression(browser,url,{width,height:900});
  await offlineModule(browser,url);
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
