const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.ttf':'font/ttf','.mp3':'audio/mpeg'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname,file=path.join(root,pathname==='/'?'index.html':pathname);
 if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res)
});
const token=fs.readFileSync(path.join(root,'access.js'),'utf8').match(/const VERIFIER='([0-9a-f]{64})'/)[1];
const tone=fs.readFileSync(path.join(__dirname,'fixtures/test-tone.mp3'));
const themes=[
 ['默认',''],
 ['黑白测试主题',`
  :root{--ink:#121212;--paper:#fff;--paper2:#fff;--line:#333}
  .modal,.player-panel{background:#fff;color:#121212;border:2px solid #121212;border-radius:2px}
  button,select,input{border-color:#333}
  .player-panel{box-shadow:5px 5px #2224}
  .player-panel select{border-radius:2px}
 `],
 ['深色测试主题',`
 :root{--paper:#181818;--paper2:#181818;--ink:#e9dfd1;--line:#524033}
 .player-panel,.modal{background:#181818;color:#e9dfd1}
 select,input{color:#e9dfd1;background-color:#222;border-color:#524033}
 #playerPanel .player-panel-selectors select{padding:7px 10px;min-height:36px;border-radius:4px}
 `]
];
async function regression(browser,url,viewport,[theme,css]){
 const ctx=await browser.newContext({viewport,hasTouch:true,serviceWorkers:'block'});
 try{
  await ctx.addInitScript(t=>{if(window===window.top)localStorage.setItem('violet-storybook-gate-v1','unlocked:'+t)},token.slice(0,24));
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('https://**',r=>r.abort());
  await p.goto(url);
  await p.waitForFunction(()=>typeof state!=='undefined'&&state.series.length===1&&state.stories[0].body.includes('本馆仅接受女性 U'));
  await p.locator('[data-page=music]').tap();
  await p.locator('[data-action=new-music]').tap();
  const form=p.locator('#musicForm');
  await form.locator('#audioFile').setInputFiles({name:'Layout test.mp3',mimeType:'audio/mpeg',buffer:tone});
  // Check ordinary import forms retain their original spacing.
  const formMetric=await form.locator('[name=kind]').evaluate(e=>({padding:getComputedStyle(e).paddingTop,labelMargin:getComputedStyle(e.closest('label')).marginTop}));
  assert.equal(formMetric.padding,'11px');assert.equal(formMetric.labelMargin,'14px');
  await form.locator('button[type=submit]').tap();
  await p.locator('#musicDialog').waitFor({state:'hidden'});
  await p.evaluate(css=>{if(css){const t=getActiveTheme();t.css=css;applyActiveTheme(t)}},css);
  const panel=p.locator('#playerPanel'),dialog=p.locator('#readerDialog'),fab=p.locator('#playerFab');
  const openPanel=async()=>{if(!await panel.isVisible())await fab.tap();await panel.waitFor({state:'visible'})};
  const closePanel=async()=>{await panel.locator('[data-player=close]').tap();await panel.waitFor({state:'hidden'})};
  const snapshot=()=>panel.evaluate(el=>{
   const rect=(e)=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
   const r=rect(el),controls=['.player-panel-head','.muted','.player-panel-selectors','.player-panel-selectors label:first-child','.player-panel-selectors label:last-child','[data-player=playlist]','[data-player=track]','.player-controls','.player-repeat','#playerSeek','.audio-status','#closePlayer'];
   const items=Object.fromEntries(controls.map(s=>{const e=el.querySelector(s),b=rect(e),c=getComputedStyle(e);return [s,{x:b.x-r.x,y:b.y-r.y+el.scrollTop,w:b.w,h:b.h,padding:c.padding,margin:c.margin,font:c.fontSize,color:c.color,background:c.backgroundColor}]}));
   const exit=el.querySelector('#exitReaderFromPlayer'),extra=exit?rect(exit).h+parseFloat(getComputedStyle(exit).marginTop)+parseFloat(getComputedStyle(exit).marginBottom):0;
   return {width:r.w,height:r.h,scrollHeight:el.scrollHeight,extra,items,exit:!!exit};
  });
  function compare(normal,reader,name){
   assert.equal(reader.exit,true,name+' exit button');assert.ok(Math.abs(normal.width-reader.width)<=1,name+' width');
   for(const [s,a] of Object.entries(normal.items)){
    const b=reader.items[s],adjust=s==='#closePlayer'?reader.extra:0;
    for(const k of ['x','y','w','h']){
     assert.ok(Math.abs(a[k]-(b[k]-(k==='y'?adjust:0)))<=1.1,`${name} ${s} ${k}: ${a[k]} vs ${b[k]} (extra ${adjust})`);
    }
    for(const k of ['padding','margin','font','color','background'])assert.equal(b[k],a[k],name+' '+s+' '+k);
   }
   assert.ok(reader.scrollHeight-normal.scrollHeight<=reader.extra+2,name+' only reading exit increases content height');
  }
  await openPanel();
  await panel.locator('[data-player=toggle]').tap();
  await p.waitForFunction(()=>!audio.paused&&audio.currentTime>.05);
  if(!await p.evaluate(()=>audio.loop))await panel.locator('[data-player=repeat]').tap();
  const playback=await p.evaluate(()=>({source:audio.currentSrc,id:state.player.trackId}));
  await panel.locator('[data-player=toggle]').tap();await p.waitForFunction(()=>audio.paused);
  const normal=await snapshot();assert.equal(normal.exit,false);
  await closePanel();
  await p.evaluate(()=>openReader(state.stories[0]));
  await openPanel();compare(normal,await snapshot(),'番外');
  await closePanel();assert(await dialog.isVisible());
  await openPanel();
  // Verify actual playback, collapse, then exit the story without stopping music.
  await panel.locator('[data-player=toggle]').tap();await p.waitForFunction(()=>!audio.paused);
  await closePanel();assert(await p.evaluate(()=>!audio.paused));
  await openPanel();await panel.locator('#exitReaderFromPlayer').tap();await dialog.waitFor({state:'hidden'});
  await p.waitForFunction(()=>document.querySelector('#playerPanel').parentNode===document.body);
  assert(await p.evaluate(before=>!audio.paused&&audio.currentSrc===before.source&&state.player.trackId===before.id,playback));
  await openPanel();await panel.locator('[data-player=toggle]').tap();await p.waitForFunction(()=>audio.paused);await closePanel();
  await p.locator('[data-page=books]').tap();
  await p.locator('[data-vl=read-guide]').tap();
  await p.locator('#vlBody h1').waitFor({state:'attached'});
  await openPanel();compare(normal,await snapshot(),'长篇');
  await panel.locator('#closePlayer').tap();assert(await dialog.isVisible());
  await openPanel();await panel.locator('#exitReaderFromPlayer').tap();await dialog.waitFor({state:'hidden'});
  await p.waitForFunction(()=>document.querySelector('#vlReader')?.hidden===true&&document.querySelector('#playerPanel').parentNode===document.body);
  await openPanel();const after=await snapshot();assert.equal(after.exit,false);assert.deepEqual(after.items,normal.items);
  assert.deepEqual(errors,[]);
  console.log('PASS',viewport.width+'x'+viewport.height,theme,'默认/番外/长篇布局一致、表单保留、收起与退出区分、音乐不中断');
 }finally{await ctx.close()}
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 try{
  for(const v of [{width:1160,height:810},{width:810,height:1160},{width:390,height:780}])for(const theme of themes)await regression(browser,'http://127.0.0.1:'+server.address().port+'/',v,theme);
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
